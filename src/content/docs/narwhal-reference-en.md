---
title: Operator Tooling Reference
description: Make targets, operations and maintenance scripts, key rotation, single-purpose verification scripts, and the narwhalctl event contract validator.
project: Narwhal
path: narwhal/reference
order: 1111
lastModified: 2026-12-28
---

# Operator Tooling Reference

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Besides the install scripts (the numbered steps in `scripts/cluster/`) and the regression suite, the repo has tools that operators run by hand. This page lists what they do and the arguments they take. See [Installation & Configuration](/oss/en/narwhal/installation) for the install order and [Regression & Chaos Testing](/oss/en/narwhal/testing) for the verification suites.

## 1. Make Targets

Each `Makefile` target either wraps a check or script that exists, or prints plainly that something is not implemented yet.

| Target | What it does |
|---|---|
| `make lint` | shellcheck (`--severity=warning`) over `scripts/` and yamllint over `gitops/apps` and `gitops/resources` |
| `make validate` | `ruby -c Vagrantfile`, and parses the GitOps YAML with `yq` |
| `make test` | Runs `regression-check-kakao.sh --static` with a JSON report and prints the live-cluster verification commands |
| `make e2e` | Full `regression-check-kakao.sh` (static + runtime, needs a cluster) |
| `make security` | A narrow grep for hardcoded `password:` values and private-key blocks in `scripts/` and `gitops/` (not a secret scanner) |
| `make license-offline` / `make license` | `license-offline` checks the license policy and SBOM inventory completeness without a network; `license` adds the upstream re-check of `component-licenses.tsv` (`--check`) |
| `make versions` | Regenerates the `VERSIONS.md` tables and the Portal OSS version JSON from `versions/*.yaml` |
| `make sbom BUNDLE=<dir>` | Generates the CycloneDX SBOM for an assembled air-gap bundle |
| `make clean` | Deletes local `narwhal-airgap-bundle-*` (does not touch running VMs) |
| `make build` / `package` / `release` / `attest` / `fmt` | Only print that there is no single build artifact, no automatic tag push, no signing or provenance, and no formatter |
| `make research-check` | Checks the research evidence records |

A release is cut by pushing a `v*` tag; the workflow uses the matching CHANGELOG section as release notes and fails if that section is empty. The v1.6.0 release carries `sbom.cdx.json`, `sbom.spdx.json`, `release-evidence.json`, and a `.sha256` for each. As `make attest` says, there is no signature or build provenance attestation.

## 2. Host and Node Checks

| Script | Purpose |
|---|---|
| `scripts/ops/check-vm-disk.sh [--strict]` | `[WARN]` when a VM disk (sparse linked clone) has grown far past guest usage or the host is low on space. Always exits 0 by default; `--strict` exits 1 on a warning. Thresholds `VM_DISK_WARN_GAP_GB` (30), `VM_DISK_WARN_ABS_GB` (120), `VM_DISK_MIN_FREE_GB` (40) |
| `scripts/test/preflight-host.sh` | On a macOS host, checks for a running kind cluster, the 1-minute load (`PREFLIGHT_MAX_LOAD`, default 10), free memory (`PREFLIGHT_MIN_MEMFREE`, default 20%), and `kubectl get nodes`. The k6 and chaos runners call it first |
| `scripts/cluster/patch-apiserver-memory.sh` | Adds a soft `GOMEMLIMIT` (default `2GiB`, `GOMEMLIMIT_VALUE`) and a memory request (default `1Gi`, `MEMORY_REQUEST`) to the kube-apiserver static pod. It deliberately sets no container memory limit. Called during cluster init and control-plane join, and does nothing if already applied |
| `scripts/cluster/harden-node-files.sh` | Tightens CIS node file permissions (1.1.9 CNI config, 1.1.12 etcd dir, 1.1.19-21 PKI directory, certificates and keys, 4.1.1 kubelet service, 4.1.7 CA, 4.1.9 kubelet config) to 600, `root:root`, or `etcd:etcd`. Idempotent; a failure on one item is not fatal |

## 3. Recovery and Alignment

| Script | Purpose |
|---|---|
| `scripts/cluster/99-recover-mesh.sh` | Idempotent recovery for worker loss, istiod failure, ztunnel and istio-cni DaemonSet problems, stuck Terminating pods, and pods with broken ServiceAccount token auth. `WAIT_TIMEOUT` (180s), `GHOST_GRACE_MINUTES` (10) |
| `scripts/cluster/nfs-root-squash-align.sh [--apply]` | Run as root on master-1. Re-owns root-owned entries in each nfs-csi PV directory to the workload UID to fit a `root_squash` export. The default is a dry run that prints the plan; `/etc/exports` is never touched. Exit codes: 0 ok, 1 error, 3 PVs skipped, 4 unreadable PV |

The self-healing units that run after a reboot (boot-heal, cluster-heal) are covered in [Day-2 Operations & DR](/oss/en/narwhal/operations).

### Upgrade and Hardening (v1.6.0)

These bring an existing cluster in line with what the install scripts produce. Most default to a dry run; read the matching runbook before applying.

| Script (`scripts/ops/`) | Purpose |
|---|---|
| `upgrade-k8s.sh` | Gated Kubernetes upgrade; see [Compatibility Matrix & Upgrades](/oss/en/narwhal/upgrade-compatibility) |
| `reconcile-cilium-hardening.sh` | Aligns Cilium hardening and routing values on an existing cluster; a minor upgrade needs the preflight attestation arguments |
| `apply-control-plane-security-context.sh`, `apply-control-plane-flags.sh`, `apply-apiserver-admission.sh` | Apply control-plane static Pod security settings, flags, and admission configuration |
| `apply-kubelet-kernel-defaults.sh`, `apply-kubelet-serving-tls.sh` | Staged rollout of kubelet `protectKernelDefaults` and CA-signed serving certificates |
| `apisix-etcd-tls-rollout.sh` | Moves `apisix-etcd` to mTLS (fail closed, with backup and rollback) |
| `migrate-pv-ownership.sh` | Migrates NFS PV ownership when a workload UID changes |
| `move-system-addons.sh` | Moves `metrics-server` and `kubelet-csr-approver` to `platform-system` |
| `render-cis-benchmark.py`, `cis-benchmark-recorder.sh` | Generate and run the CronJobs that record kube-bench results |

`scripts/test/conformance/run-conformance.sh` is the CNCF conformance runner, but no run was executed or submitted for v1.38.0.

## 4. Key and Credential Rotation

| Script | Purpose |
|---|---|
| `scripts/cluster/rotate-apisix-admin-key.sh` | Replaces the APISIX Admin API admin and viewer keys with new random values, in the order Secret `apisix-admin-key` → APISIX config → APISIX restart → ingress controller restart → Portal Secret resync, then checks old key 401 and new key 200. A failure part-way restores the previous keys. Key values never reach argv or the terminal |
| `scripts/ops/rotate-etcd-encryption-key.sh [--dry-run] <master-ip>...` | Run with sudo on master-1. Rotates the etcd Secret encryption key (`/etc/kubernetes/enc/encryption-config.yaml`) in phases, recording only the completed phase and the new key name in `/var/lib/narwhal/etcd-encryption-rotation.state` so a re-run resumes. With `PROVIDER=kakao` the SSH user is `ubuntu` |
| `scripts/ops/openbao-backup-keygen.sh [--no-passphrase] <key-path> [cert-path]` | Generates an RSA-4096 self-signed certificate and private key locally for OpenBao snapshot encryption and applies only the certificate as ConfigMap `storage/openbao-backup-recipient`. The private key is written only to the given path and is passphrase-protected by default. Validity `DAYS` (default 3650); the backup Job refuses an expired certificate |

## 5. Configuration Checks and Generators

| Script | Purpose |
|---|---|
| `scripts/cluster/validate-keycloak-clients.sh [realm]` | Checks that no unexpected client has ROPC (`directAccessGrantsEnabled`) or wildcard/relative `webOrigins`. `--input <json>` checks offline |
| `scripts/cluster/preflight-keycloak-oidc-tls.sh [--live]` | Checks from the manifests the TLS verification and CA trust-chain preconditions for Argo CD and APISIX Keycloak OIDC |
| `scripts/cluster/preflight-cert-manager-upgrade.sh` | Checks only the GitOps declarations (desired state) before a cert-manager upgrade. Live state must be checked separately |
| `scripts/cluster/capture-cert-manager-upgrade-checkpoint.sh --output <dir>` | Saves the GitOps rollback inputs to a new directory (refused if it already exists) before changing the cert-manager chart. It never rolls back automatically |
| `scripts/ops/gen-velero-rbac.py <snapshot> [-o out] [--check]` | Generates the Velero server RBAC from `kubectl api-resources --verbs=list -o wide` output. Resources such as events, leases, and token/access reviews are on a deny list with the reason |
| `scripts/gitops/apply-topology.sh` | Applies the single profile's reduced replicas to a GitOps copy (or the CNPG bootstrap manifest). On HA it changes nothing byte for byte |

## 6. Single-Purpose Checks (`scripts/verify/`)

| Script | What it checks |
|---|---|
| `etcd-encryption-check.sh [--strict]` | The first provider in the EncryptionConfiguration is not `identity`, the key file state, and that the raw Secret value stored in etcd carries a `k8s:enc:` prefix |
| `kubelet-authz-check.sh` | Run with sudo on a control-plane node. Anonymous requests get 401 and the `NodeRestriction` admission plugin is on (`--self-test` available) |
| `ambient-netpol-check.sh` | `CiliumClusterwideNetworkPolicy allow-ambient-kubelet-probes` allows probes from `169.254.7.127/32` |
| `pod-cidr-consistency-check.sh` | `POD_NETWORK_CIDR` (default `10.244.0.0/16`) matches the kubeadm `podSubnet` and CiliumNode allocations |
| `nfs-nonroot-write-check.sh` | A non-root (UID 26) pod can write to an nfs-csi PVC, plus the share-root mode |
| `nfs-client-statd-check.sh` | NFS client statd on each node (`NODE_DEBUG_IMAGE`, default `ubuntu:24.04`) |
| `static-pod-manifest-check.sh --expected FILE` | Compares kubelet static pod inputs with a SHA-256 inventory |
| `s3-client-check.py` | Per-client SeaweedFS S3 put, multipart (11MiB), get, delete, and denial of writes to another bucket and anonymous list |
| `security-db-bundle-check.sh --root DIR` | An offline security DB bundle and its provenance manifest |
| `tempo-block-version-audit.py` | Read-only audit of block formats (vParquet2 and others) in the `tempo` bucket before moving to Tempo 3.x |
| `upgrade-bundle-check.py --root DIR` | Upgrade bundle contents, dependencies, and supported versions from `docs/common/compatibility-matrix.json` |

## 7. narwhalctl (Event Contract Validator)

`scripts/narwhalctl.py` is an offline CLI with one command today. It sends the event nowhere and only validates it against JSON Schema Draft 2020-12. It needs the Python `jsonschema` package.

```bash
python3 scripts/narwhalctl.py events emit --file examples/event-envelope.operation.started.json
python3 scripts/narwhalctl.py events emit --file my-event.json --schema schemas/event-envelope-1.0.schema.json
```

The default schema is `schemas/event-envelope-1.0.schema.json` (the Narwhal canonical event envelope), which requires 21 fields including `event_id`, `event_type`, `occurred_at`, `correlation_id`, `actor`, `resource`, `idempotency_key`, and `data`. It prints `VALID:` and exits 0 on success, exits 1 with the JSON path of the first error on a validation failure, and exits 2 on a file or schema error. The same directory also holds the SBOM correlation (`sbom-correlation-1.0`) and upgrade bundle (`upgrade-bundle-1.0`) schemas.
