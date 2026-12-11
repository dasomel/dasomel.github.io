---
title: Security & Release Verification
description: Privileges and host mounts nfs-quota-agent needs, Pod Security settings, input validation scope, release artifacts and signature verification tools.
project: NFS Quota Agent
path: nfs-quota-agent/security
order: 1309
lastModified: 2026-12-11
---

# Security & Release Verification

> Based on nfs-quota-agent v0.6.0 (released 2026-11-14) · checked 2026-12-11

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
- The repository docs evaluate the `SYS_ADMIN`, `DAC_OVERRIDE`, `FOWNER`, `SYS_RESOURCE` capability set as a candidate replacement for `privileged`, but record it as not verified on real hosts. The v0.6.0 chart default is `privileged: true`.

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
- **Path scope**: the v0.6.0 reconcile path does not separately check that the local path derived from a PV stays inside `--nfs-base-path`. The repository's `docs/security.md` records this as a known gap and recommends blocking PVs whose `spec.nfs.path` or CSI `subDir` contain `..` with an admission policy (webhook, Kyverno and the like). The CLI `cleanup` and the Web UI's file listing API refuse paths that leave their base directory.
- **PV creation rights**: the repository recommends that regular users cannot create or modify PVs directly, leaving PV creation to CSI provisioners.

## Web UI and Logs

- The v0.6.0 Web UI has no authentication wired in. The code contains a Bearer token check (constant-time comparison), but no flag or Helm value sets the token, so it always passes. The orphan deletion APIs are open too, so restrict exposure with a NetworkPolicy or port-forward. For per-endpoint behavior, see [Web UI](/oss/en/nfs-quota-agent/web-ui).
- The UI and metrics HTTP servers use a 10s read, 5s header-read, 30s write and 120s idle timeout.
- The audit log directory is created with `0750` and the file with `0640`, so other users cannot read it.
- The repository recommends watching `/etc/projects` / `/etc/projid` for out-of-band changes with host `auditd`.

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

The container image `ghcr.io/dasomel/nfs-quota-agent` is built multi-arch for linux/amd64, linux/arm64 and linux/arm/v7, with a keyless cosign signature and buildx SBOM and provenance attestations. The offline bundle file name contains the tag as is, so for v0.6.0 it is `nfs-quota-agent-v0.6.0-offline.tar.gz`.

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
git clone --depth 1 --branch v0.6.0 https://github.com/dasomel/nfs-quota-agent.git /tmp/nqa-verify

# verify a release directory (Makefile wrapper: make verify-release RELEASE_DIR=...)
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --require-signatures

# also check source provenance
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --source /tmp/nqa-verify
```

- By default, signature checks that cannot run are shown as `SKIP` and do not affect the exit code. Use `--require-signatures` when authenticity must be guaranteed.
- Verifying the image itself needs registry access, so the script only prints the command for it. To compare the registry digests with the manifest, run `make verify-published-digests TAG=v0.6.0` (needs the GitHub CLI) where network is available.
- Verify a bundle with the script from a separately obtained checkout, not the one inside the bundle: whoever can swap the bundle can swap its verifier too.

## Compatibility Record

`hack/compatibility-matrix.json` records what was actually observed, not what should work. Status values are `verified` (confirmed on a real cluster or host, with evidence links), `build-verified` (build and stubbed unit tests only), `unverified` and `known-gap`.

| Area | v0.6.0 record |
|---|---|
| Filesystems | XFS, ext4, Btrfs: `verified` |
| Architectures | linux/amd64, linux/arm64: `verified` / linux/arm/v7: `build-verified` |
| Kubernetes | k3s 1.35, 1.36 (v1.36.3+k3s1): `verified` |
| Known limitation | DaemonSet-backed PDB blocking all Eviction API calls (k3s v1.36.3) |

## Make Targets for Operators

Targets in a repository checkout related to building, deploying and verifying (`make help` lists everything).

| Target | Purpose |
|---|---|
| `build`, `build-linux` | binary for the current platform / linux amd64, arm64, armv7 (no version injected) |
| `docker-build`, `docker-buildx`, `docker-buildx-local` | image build (`PLATFORMS` defaults to amd64, arm64, arm/v7) |
| `helm-lint`, `helm-package`, `helm-install`, `helm-uninstall` | chart lint, packaging, install, uninstall |
| `helm-rbac-check` | ensure the rendered chart has no StorageClass RBAC |
| `update-chart-digest` | pin `image.digest` in values (`DIGEST=` or `IMAGE=`) |
| `sbom` | SPDX and CycloneDX SBOM via trivy (`sbom/`) |
| `compat-matrix`, `compat-matrix-validate` | schema checks for the compatibility record |
| `verify-release`, `verify-published-digests` | offline release verification / registry digest comparison |
| `release-bundle` | build an offline bundle from an already-built image and chart (`IMAGE_REF`, `CHART_TGZ` required, needs skopeo) |
| `release-manifest-local` | build a schemaVersion 4 manifest from the local tree to check its shape (unsigned) |
| `verify` | `fmt-check` + `vet` + `test` + `ci-selftest` |

`release-bundle` writes the tar with a fixed member order and zeroed mtime and ownership, so the same inputs and `SOURCE_DATE_EPOCH` produce a byte-identical bundle.
