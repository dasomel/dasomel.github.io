---
title: Security & Release Verification
description: Privileges and host mounts nfs-quota-agent needs, Pod Security settings, input validation scope, release artifacts and signature verification tools.
project: NFS Quota Agent
path: nfs-quota-agent/security
order: 1309
lastModified: 2026-12-28
---

# Security & Release Verification

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

The agent changes filesystem quotas on the NFS server directly, so it is a high-privilege workload. This page covers which privileges it needs and why, what to open up when admitting it to a cluster, and how to verify a downloaded release, based on the repository's chart, code and `docs/security.md`. The RBAC rule table is in the [Helm Values Reference](/oss/en/nfs-quota-agent/helm-values).

## Privileges and Host Mounts

| Item | Used for | Without it |
|---|---|---|
| `privileged: true` | `xfs_quota`, `setquota`, `chattr`, `btrfs` issuing quota ioctls | quota commands fail with `EPERM` / `EACCES` |
| export hostPath (`nfsExport.hostPath`) | checking PV directories, setting ext4 project attributes, computing usage | no quota can be applied |
| `/dev` hostPath | quota tools resolving the mount path to its backing block device | tools cannot find the device |
| `/etc/projects`, `/etc/projid` hostPath | reading and writing XFS/ext4 project mappings | project ID allocation and mapping fail |
| state hostPath (`/var/lib/nfs-quota-agent`) | `.bak` backups before rewriting project files, usage history | nothing to recover from after a crash mid-rewrite |
| audit log hostPath (with `audit.enabled`) | keeping the audit log | log lost on restart |

- `hostPID` defaults to `false`. The code never looks at host processes, so there is no reason to enable it.
- The container image is based on Alpine 3.24 (pinned by digest) and includes `xfsprogs-extra`, `quota-tools`, `e2fsprogs`, `util-linux` and `btrfs-progs`.
- The repository docs evaluate the `SYS_ADMIN`, `DAC_OVERRIDE`, `FOWNER`, `SYS_RESOURCE` capability set as a candidate replacement for `privileged`, but record it as not verified on real hosts. The v0.7.1 chart default is `privileged: true`.

## Pod Security Admission

Because of the hostPath volumes and the privileged container, the pod cannot pass the `baseline` or `restricted` levels. Give a dedicated namespace the `privileged` level.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: nfs-quota-agent
  labels:
    pod-security.kubernetes.io/enforce: privileged
    pod-security.kubernetes.io/audit: privileged
    pod-security.kubernetes.io/warn: privileged
```

```bash
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged
```

- Without the label, `helm install` succeeds but the DaemonSet cannot create a single pod. The reason is recorded on the DaemonSet's events (`reason=FailedCreate`), not on a pod.
- Policy engines such as Kyverno or OPA Gatekeeper decide independently of the PSA label; if you run one, add an exemption there too.
- The repository recommends a dedicated namespace over lowering the level of a shared one.

## Placement Isolation

- The chart rejects an empty `nodeSelector`; that is the boundary keeping the privileged pod off nodes that are not NFS servers.
- The agent has no leader election and no file locking. The assumption that one instance per node writes `/etc/projects` / `/etc/projid` is held by the DaemonSet and the rejection of `maxSurge`. When running the binary directly on a host, do not start two on the same node either.
- The repository recommends tainting NFS server nodes (for example `nfs-server=true:NoSchedule`) so general workloads do not land there; add the matching toleration to the chart's `tolerations` in that case.

## Input Validation Scope

PVs are input that users can influence, so it helps to know what the agent validates and what it does not.

- **Command arguments**: all quota tools are executed without a shell, as `exec.Command(name, args...)`. Name and path arguments are rejected if empty or if they contain whitespace, quotes or control characters.
- **Project names** (`nfs.io/project-name`): on top of that, a name is rejected if it contains `:`, equals `Project`, or starts with `#` or `-`.
- **Path scope**: the reconcile path's missing check, present up to v0.7.0, is fixed in v0.7.1. Once the directory exists on the node, and before any quota command or mapping-file write, these PVs are refused as `failed` (`UnsafePath`): a `..` in the NFS path or CSI `share` / `subDir`, a local path that is the export itself or outside it, a symbolic link anywhere below the export (a volume directory that is a link included), or a path that is not a directory. `config.nfsServerPath` now matches whole path components only; a path that merely shares a string prefix is mapped by its last element.
- **Overlapping volumes**: a PV whose directory contains another PV's, or whose last-element mapping lands on or above a directory another PV names directly, is refused as `failed` (`PathOverlap`). Earlier limits and mapping lines stay; remove them yourself.
- **Remaining limits**: the repository records that a short race window between check and apply is not fully closed. Per the release notes, the path guards and overlap check were not run on ext4 or btrfs hosts. The CLI `cleanup` and the Web UI's file listing API also refuse paths that leave their base directory.
- **Other input**: a relative `--nfs-base-path` beginning with `-` is refused.
- **PV creation rights**: the repository recommends that regular users cannot create or modify PVs directly, leaving PV creation to CSI provisioners.

## Clean-up Safeguards

- `cleanup` (v0.7.1) removes only projects the agent created (`pv_` name, derived ID) and keeps what is in doubt. It lifts the limit and reads it back before removing mapping lines; if it cannot confirm, the lines stay and the exit code is non-zero. It refuses the whole run when the PV list does not look like this export's. Details in the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).
- The dashboard deletes only the orphaned directories it listed and reports partial or unknown results. Deletions are written to the audit log as `CLEANUP` / `DELETE`.
- Open items: some partial quota reports can read as `no quota` (#340), and `cleanup` follow-ups remain (#316).

## Web UI and Logs

- The Web UI API is unauthenticated by default and the agent logs a warning at startup. Since v0.7.0, setting `NFS_QUOTA_UI_AUTH_TOKEN` (Helm `webUI.auth.existingSecret`) requires a Bearer token on `/api/*` (constant-time comparison; rejections logged at most once per 10s). With or without a token, browser write requests from another origin get 403 and the page cannot be framed. The UI serves plain HTTP and has APIs that delete directories, so set the token, narrow access with a NetworkPolicy, and put TLS in front of it on untrusted networks. For per-endpoint behavior, see [Web UI](/oss/en/nfs-quota-agent/web-ui).
- Since v0.7.1 a `GET` sending `Accept-Encoding: gzip` gets compressed answers. If a reverse proxy in front signs users in with a cookie, have it remove `Accept-Encoding`.
- The UI and metrics HTTP servers use a 10s read, 5s header-read, 30s write and 120s idle timeout.
- The audit log directory is created with `0750` and the file with `0640`, so other users cannot read it.
- The repository recommends watching `/etc/projects` / `/etc/projid` for out-of-band changes with host `auditd`.

## NFS Host Exposure Check (`nfs-quota-security-check`)

Since v0.7.0 the source includes a read-only command that reports indicators of exposure to NFS2ROOT (CVE-2026-99362) in the Linux in-kernel NFS server (nfsd). It is not a flaw in the quota controller, and the tool changes no setting and patches no kernel. The release ships no binary or image for it, so build it from source and run it on the NFS server host.

```bash
go build -o nfs-quota-security-check ./cmd/nfs-quota-security-check
sudo ./nfs-quota-security-check          # --json; use --proc-root inside a container
```

It reports, among other things, whether NFSv4.1/4.2 is enabled and whether TCP/2049 is listening. The exit code does not reflect findings, and even `NO_INDICATOR` is not patch verification; check your distribution's advisory. See `docs/nfs2root-security.md` in the repository.

## Release Artifacts

Each tagged release publishes the following on GitHub Release.

| Artifact | Notes |
|---|---|
| `nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7` | static binaries (version injected) |
| `checksums.txt`, `checksums.txt.bundle` | binary sha256 and its cosign signature |
| `sbom.spdx.json` | binary SBOM |
| `nfs-quota-agent-<version>.tgz` (+`.sha256`, `.bundle`) | Helm chart and signature |
| `release-manifest.json`, `release-manifest.json.bundle` | digests of every artifact, build-input provenance, and signature |
| `compatibility-matrix.json` | verification status record |
| `nfs-quota-agent-<tag>-offline.tar.gz` (+`.sha256`, `.bundle`) | air-gapped install bundle and signature |

The container image `ghcr.io/dasomel/nfs-quota-agent` is built multi-arch for linux/amd64, linux/arm64 and linux/arm/v7, with a keyless cosign signature and buildx SBOM and provenance attestations. The offline bundle file name contains the tag as is, so for v0.7.1 it is `nfs-quota-agent-v0.7.1-offline.tar.gz`.

### verify-release.py

`hack/verify-release.py` is an offline verifier that uses only the Python standard library. The sha256 comparisons need no network; cosign signature checks use the `cosign` CLI and the Sigstore trust root pinned in the repository (`hack/sigstore-trusted-root.json`).

| Option | Description |
|---|---|
| `release_dir` (positional) | directory of downloaded release artifacts (default: current directory) |
| `--bundle PATH` | verify an offline bundle `.tar.gz` instead of a directory |
| `--manifest PATH` | `release-manifest.json` to check `--bundle` against; if omitted, the file next to the bundle is used, and the run is refused when there is none |
| `--trusted-root PATH` | Sigstore trust root path |
| `--source DIR` | source checkout of the release tag; also checks the manifest's `go.sum` / `go.mod` hashes and commit and tree hashes |
| `--require-signatures` | treat signature checks skipped because cosign or a signature is missing as failures |

```bash
git clone --depth 1 --branch v0.7.1 https://github.com/dasomel/nfs-quota-agent.git /tmp/nqa-verify

# verify a release directory (Makefile wrapper: make verify-release RELEASE_DIR=...)
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --require-signatures

# also check source provenance
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --source /tmp/nqa-verify
```

- By default, signature checks that cannot run are shown as `SKIP` and do not affect the exit code. Use `--require-signatures` when authenticity must be guaranteed.
- Verifying the image itself needs registry access, so the script only prints the command for it. To compare the registry digests with the manifest, run `make verify-published-digests TAG=v0.7.1` (needs the GitHub CLI) where network is available.
- Verify a bundle with the script from a separately obtained checkout, not the one inside the bundle: whoever can swap the bundle can swap its verifier too.

## Compatibility Record

`hack/compatibility-matrix.json` records what was actually observed, not what should work. Status values are `verified` (confirmed on a real cluster or host, with evidence links), `build-verified` (build and stubbed unit tests only), `unverified` and `known-gap`.

| Area | record at the v0.7.1 tag (unchanged since v0.7.0) |
|---|---|
| Filesystems | XFS, ext4, Btrfs: `verified` |
| Architectures | linux/amd64, linux/arm64: `verified` / linux/arm/v7: `build-verified` |
| Kubernetes | kind 1.32, kind 1.37 (XFS only), k3s 1.34, 1.35, 1.36 (v1.36.3+k3s1): `verified` |
| Known limitation | DaemonSet-backed PDB blocking all Eviction API calls (k3s v1.36.3) |

## Dependencies

`go.mod` and the `Dockerfile` are unchanged since v0.7.0. The container image uses Go builder 1.27.5 and `golang.org/x/net` 0.64.0. Release binaries record their own toolchain in provenance.

## Make Targets for Operators

Targets in a repository checkout related to building, deploying and verifying (`make help` lists everything).

| Target | Purpose |
|---|---|
| `build`, `build-linux` | binary for the current platform / linux amd64, arm64, armv7 (no version injected) |
| `docker-build`, `docker-buildx`, `docker-buildx-local` | image build (`PLATFORMS` defaults to amd64, arm64, arm/v7) |
| `helm-lint`, `helm-package`, `helm-install`, `helm-uninstall` | chart lint, packaging, install, uninstall |
| `helm-rbac-check` | ensure the rendered chart has no StorageClass RBAC |
| `helm-auth-check` | ensure the dashboard token env renders only when configured, and only as a `secretKeyRef` |
| `helm-alerts-check`, `helm-schema-test`, `helm-rules-test` | alert threshold derivation, what `values.schema.json` accepts and rejects, `promtool` unit tests of the alert rules (skipped without `promtool`) |
| `update-chart-digest` | pin `image.digest` in values (`DIGEST=` or `IMAGE=`) |
| `sbom` | SPDX and CycloneDX SBOM via trivy (`sbom/`) |
| `compat-matrix`, `compat-matrix-validate` | schema checks for the compatibility record |
| `verify-release`, `verify-published-digests` | offline release verification / registry digest comparison |
| `release-bundle` | build an offline bundle from an already-built image and chart (`IMAGE_REF`, `CHART_TGZ` required, needs skopeo) |
| `release-manifest-local` | build a schemaVersion 4 manifest from the local tree to check its shape (unsigned) |
| `verify` | `fmt-check` + `vet` + `test` + `ci-selftest` |

`release-bundle` writes the tar with a fixed member order, `SOURCE_DATE_EPOCH` (default: the last commit time) as mtime and zeroed ownership, so the same inputs and `SOURCE_DATE_EPOCH` produce a byte-identical bundle.
