---
title: "NFS Quota Agent"
description: "Kubernetes agent that enforces filesystem Project Quotas for NFS PersistentVolumes"
github: "https://github.com/dasomel/nfs-quota-agent"
tags: ["Kubernetes", "Go", "Storage", "NFS", "XFS", "ext4", "Btrfs", "Quota", "Prometheus"]
order: 8
type: "own"
featured: true
problem: "Kubernetes NFS PersistentVolumes can expose requested capacity without enforcing an equivalent filesystem-level limit on the shared NFS storage"
solution: "A node-local agent that watches NFS PVs and applies filesystem Project Quotas on the actual NFS server using XFS, ext4, or Btrfs quota mechanisms"
---

## Project Overview

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

**NFS Quota Agent** closes the gap between Kubernetes storage objects and the filesystem that actually stores NFS data.

A PVC may request `10Gi`, but a normal NFS provisioner does not automatically turn that request into a hard limit on the NFS server directory. The agent watches NFS PersistentVolumes, maps them to their local export paths, and applies the appropriate filesystem quota.

This makes it a **Kubernetes + Linux filesystem enforcement component**, not merely another storage controller.

## Core Flow

<Mermaid chart={`flowchart TB
  PVC["PVC"] --> PV["PersistentVolume"]
  PV --> NFS["NFS CSI / provisioner"]
  NFS --> EXPORT["NFS export + subdirectory"]
  EXPORT --> AGENT["NFS Quota Agent"]
  AGENT --> QUOTA["Filesystem Project Quota"]
  QUOTA --> LIMIT["Actual storage enforcement"]`} />

The agent supports native NFS PVs and CSI NFS PVs, including path mapping based on NFS share/subdirectory metadata.

### PV watching

The agent watches NFS PVs in the `Bound` state and can filter them by the configured provisioner. It handles both native NFS PVs and `nfs.csi.k8s.io` CSI PVs.

### Path mapping

The `share` and `subdir` of CSI NFS, or the `path` of native NFS, are converted into the local NFS export path to determine the directory the quota applies to.

### Project ID

A stable project ID is derived from the PV name, which keeps quota targets apart when many PVCs share one NFS server.

### Status tracking

A PV annotation reports whether the quota is `applied` or `failed` (with the cause in `nfs.io/quota-status-reason`), so the result is visible from the Kubernetes resource alone.

## Filesystem Support

| Filesystem | Mechanism | Mount option | Min kernel | Notes |
|---|---|---|---|---|
| XFS | `xfs_quota` / project quota | `prjquota` | 2.6+ | Primary use case |
| ext4 | `setquota` + project attribute | `prjquota` | 4.5+ (e2fsprogs 1.43+) | Linux project quota support |
| Btrfs | qgroup quota (`btrfs quota enable`) | not needed | 3.4+ | Target directory must be a subvolume — the agent errors out otherwise |

> **ext4 security limitation**: ext4 project quota hard limits are not enforced for a writer holding `CAP_SYS_RESOURCE` (root) — the kernel's `ignore_hardlimit()` (`fs/quota/dquot.c`) waives the limit outright. Over NFS with `no_root_squash`, `knfsd` writes with credentials mapped from the client, so a root-owned tenant workload can silently bypass its ext4 quota. XFS and Btrfs enforce their limits regardless of the writer's privilege. For ext4 exports, use `root_squash` (the default) and run tenant workloads as non-root, or prefer XFS/Btrfs where root-owned or untrusted workloads are expected.

## Kubernetes Deployment Model

The agent runs as a **DaemonSet on the NFS server node** because quota operations must target the local filesystem rather than an NFS client mount.

<Mermaid chart={`flowchart TB
  subgraph NODE["NFS Server Node"]
    AGENT["nfs-quota-agent DaemonSet"]
    API["Kubernetes API"]
    HOST["hostPath:/data · /dev · /etc/projects · /etc/projid"]
    FS["Local XFS / ext4 / Btrfs"]
    AGENT --> API
    AGENT --> HOST
    HOST --> FS
  end`} />

This creates a larger privilege boundary than a normal Kubernetes controller, so node placement and hostPath scope are part of the security design. The chart rejects an empty `nodeSelector`, and `hostPID` is off by default.

## Operational Features

The project includes optional operational capabilities around the core enforcement engine:

- Prometheus metrics / ServiceMonitor, Grafana dashboard ConfigMap
- PrometheusRule alerts
- `events.k8s.io/v1` Kubernetes Events + retry metrics (opt-in, comes with an RBAC widening)
- audit logging
- usage history
- a check that the filesystem actually enforces limits (not Ready otherwise)
- orphan cleanup with dry-run support
- a read-only `doctor` check command and JSON output for `status` / `top` / `audit`
- namespace quota policy (advisory) plus a `QuotaPolicy` CRD for declarative enforcement
- optional web UI (optional Bearer token authentication)
- optional NetworkPolicy template
- air-gapped (offline bundle) install with cosign signature verification
- configurable sync interval
- HA gate for active/standby NFS servers (`--ha-active-file`)
- tunable Kubernetes API client limits (`--kube-api-qps` / `--kube-api-burst`, default 50/100)
- Helm-based deployment and rolling upgrades

## Storage Policy

When policy support is enabled, the Web UI shows Kubernetes-native quota defaults and limits from LimitRange, namespace annotations (`nfs.io/default-quota`, `nfs.io/max-quota`) and ResourceQuota. This keeps storage governance close to the existing Kubernetes resource model instead of inventing a completely separate configuration language. This advisory policy view is informational only and does not change actual quota sizing — the `QuotaPolicy` CRD below is what actually enforces limits.

### Helm Values (selected)

| Key | Default | Description |
|---|---|---|
| `image.digest` | `""` | Pin the image by digest for air-gap installs (overrides `tag` when set) |
| `config.provisionerName` | `nfs.csi.k8s.io` | Provisioner to filter |
| `config.processAllNFS` | `false` | Process all NFS PVs regardless of provisioner |
| `config.syncInterval` | `30s` | Quota sync interval |
| `config.metricsAddr` | `:9090` | Metrics address; empty turns off the endpoint, probes and usage sampling (v0.7.1) |
| `kubeAPI.qps` / `kubeAPI.burst` | unset | Kubernetes API client limits; unset uses the binary defaults of 50/100 |
| `webUI.enabled` | `false` | Enable the web UI dashboard |
| `webUI.auth.existingSecret` | `""` | Existing Secret holding the dashboard API token; empty means no authentication |
| `cleanup.enabled` / `cleanup.dryRun` | `false` / `true` | Auto orphan cleanup, dry-run by default |
| `policy.enabled` | `false` | Advisory namespace quota policy/violations views in the web UI (informational only) |
| `quotaPolicy.enabled` / `quotaPolicy.singleWriter` | `false` / `false` | Enable `QuotaPolicy` CRD enforcement; designate the single writer responsible for status write-back |
| `ha.activeFile` | `""` | HA active marker file (container-side path); empty disables the HA gate |
| `events.enabled` | `false` | Emit per-PV quota outcomes as Kubernetes Events (widens RBAC — review before enabling on multi-tenant clusters) |
| `dashboard.enabled` | `false` | Deploy the Grafana dashboard ConfigMap |
| `networkPolicy.enabled` | `false` | Enable the NetworkPolicy template |
| `nodeSelector` | `nfs-server: "true"` | Must not be empty — rejected at render time |
| `updateStrategy.rollingUpdate.maxUnavailable` | `1` | Nodes updated concurrently during a rolling update |

See `charts/nfs-quota-agent/values.yaml` in the repository for the full list.

### QuotaPolicy CRD (declarative filesystem quota policy)

`QuotaPolicy` (`quota.nfs.io/v1alpha1`, disabled by default) declares filesystem quota bounds as a Kubernetes object instead of relying only on each PVC's requested capacity. It layers on top of `ResourceQuota`/`LimitRange` rather than replacing them.

```yaml
# Every PVC in "team-a" uses its requested size, hard-capped at 20Gi (defaultQuota applies only when the requested size is 0 or less)
apiVersion: quota.nfs.io/v1alpha1
kind: QuotaPolicy
metadata:
  name: team-a-default
  namespace: team-a
spec:
  selector: {}
  priority: 100
  defaultQuota: 5Gi
  maxQuota: 20Gi
  enforceMax: true
```

`selector` supports `pvcName` (most specific, wins regardless of priority), `labelSelector`, and `storageClassNames` (read only from the bound PV's spec, ANDed with other selectors). Among equally specific matches, the lower `priority` value wins. `status.conditions` reports `Ready`, `Applied`, `Degraded`, `Drifted`, `LimitRangeConflict`, and `StorageClassBinding`.

### CLI Commands

```bash
nfs-quota-agent run --nfs-base-path=/export --provisioner-name=nfs.csi.k8s.io   # run the agent (default)
nfs-quota-agent status --path=/data                                             # quota/usage status
nfs-quota-agent top --path=/data -n 10 --watch                                  # top directories by usage
nfs-quota-agent report --path=/data --format=json|yaml|csv                      # generate a report
nfs-quota-agent cleanup --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io [--dry-run=false] [--force]
nfs-quota-agent ui --path=/data --addr=:8080                                    # web UI
nfs-quota-agent audit --action=CREATE --fails-only                              # query the audit log
nfs-quota-agent doctor --nfs-base-path=/data --nfs-server-path=/data          # read-only host checks
source <(nfs-quota-agent completion bash)                                       # shell completion
```

### Prometheus Metrics

`:9090/metrics` exposes `nfs_disk_total_bytes`, `nfs_disk_used_bytes`, `nfs_disk_available_bytes`, per-directory `nfs_quota_used_bytes` / `nfs_quota_limit_bytes` / `nfs_quota_used_percent` (with `pv`, `pvc` and `namespace` labels since v0.7.1), and summary counters `nfs_quota_directories_total`, `nfs_quota_warning_count`, `nfs_quota_exceeded_count`. v0.7.1 adds PV status (`nfs_quota_agent_pv_status`), limit enforcement and unread limits (`nfs_quota_report_available`), and collects usage in the background every sync interval. For the agent itself it also exposes reconcile throughput, errors, retries and queue depth, read-back verification failures, HA active state, the last full-sync time, and the per-phase timing histogram added in v0.6.0 (`nfs_quota_agent_reconcile_phase_duration_seconds{phase}`).

## Safety Boundaries

Because the agent changes real filesystem state:

1. schedule only on intended NFS server nodes
2. restrict hostPath to the actual export
3. keep destructive cleanup disabled or dry-run by default
4. expose quota state through annotations and metrics
5. review host access changes during Helm upgrades

## Getting Started

```bash
git clone https://github.com/dasomel/nfs-quota-agent.git
cd nfs-quota-agent
make build
```

Deploy to Kubernetes:

```bash
kubectl label node <nfs-server-node> nfs-server=true
helm install nfs-quota-agent ./charts/nfs-quota-agent \
  --namespace nfs-quota-agent --create-namespace
```

Every tagged release also publishes `nfs-quota-agent-<version>-offline.tar.gz` for clusters with zero outbound network access (multi-arch image OCI archive + Helm chart + `hack/verify-release.py` + compatibility matrix), and both the manifest and the bundle are cosign-signed.

## Current Status

The latest release is **v0.7.1** (2026-12-27), and the project is at **Beta**. Core quota enforcement for XFS, ext4, and Btrfs is complete and exercised against real kernels in CI, and releases are signed and reproducible — but the `QuotaPolicy` CRD is still `v1alpha1` and may change incompatibly before v1.0, so production use should pin a chart version.

- **v0.7.1**: fixes the out-of-memory kills with usage history on ([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)); refuses PV paths that leave the export or overlap another volume (`UnsafePath`, `PathOverlap`); shows unread limits as `unknown`; adds PV status metrics, seven alerts, deletion records in the audit log, a read-only `doctor` and Helm value validation; `cleanup` now lifts limits from the agent's mapping files. It changes behavior, so read the [upgrade checks](/oss/en/nfs-quota-agent/operations).
- **v0.7.0**: accurate enforcement state and data safety — not Ready when limits are not enforced (`LimitsNotEnforced`), orphan cleanup that protects the data of live PVs, quotas for a new PV reusing a deleted volume's path, `nfs.io/quota-status-reason`, an optional dashboard token and refusal of cross-origin writes, and the Go 1.27.5 builder.
- **v0.6.0**: performance and observability for clusters with many PVs — cached parsing of `/etc/projects` / `/etc/projid` (disable with `NFS_QUOTA_DISABLE_MAPPING_CACHE=1`), XFS post-apply read-back narrowed to a single project, new `--kube-api-qps` / `--kube-api-burst` flags with defaults raised to 50/100, a per-phase reconcile timing histogram, and the Go 1.27.4 builder.
- **v0.5.1** (2026-11-08): `golang.org/x/net` and Go stdlib security updates plus CI/E2E stabilization (no functional changes).
- **v0.5.0** (2026-09-22): Grafana dashboard ConfigMap and a metric-name lint, `events.k8s.io/v1` Events plus retry metrics (`events.enabled`), an opt-in NetworkPolicy template, fixes to ext4 repquota project-selector resolution and validation, a real-kernel ext4/btrfs quota-enforcement E2E matrix, an OpenSSF Scorecard workflow, and Trivy image scanning.
- **v0.4.0–v0.4.3**: focused on stabilizing release signing — v0.4.0 shipped as a partial release because cosign failed to log in to GHCR when signing the Helm chart OCI artifact (the container image, binaries, and SBOMs published fine, but signatures, `release-manifest.json`, and the offline bundle did not), and v0.4.1–v0.4.3 fixed the login and stabilized egress-block mode into a complete release.

**Still open:** some partial quota reports can read as "no quota" ([#340](https://github.com/dasomel/nfs-quota-agent/issues/340)), and `cleanup` follow-ups remain ([#316](https://github.com/dasomel/nfs-quota-agent/issues/316)). HA or multi-node clusters and production soak were not verified for this release. If you keep running v0.6.0 or v0.7.0 with usage history (`history.enabled`), set `resources.limits.memory` to at least `512Mi` (#355, fixed in v0.7.1).

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [Agent Overview](/oss/en/nfs-quota-agent/overview) | Problem and enforcement model |
| Architecture | [Storage Architecture](/oss/en/nfs-quota-agent/architecture) | PV mapping and quota execution |
| Feature Guide | [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide) | QuotaPolicy, annotations, Events, metrics |
| Getting Started | [Installation & Setup](/oss/en/nfs-quota-agent/getting-started) | Helm and host preparation |
| Features | [Optional Features Guide](/oss/en/nfs-quota-agent/features) | Orphan cleanup, history, audit, CLI |
| Operations | [Operations & Monitoring](/oss/en/nfs-quota-agent/operations) | Health checks, alerts, tuning, HA, troubleshooting |
| Web UI | [Web UI](/oss/en/nfs-quota-agent/web-ui) | Storage administration surface |

## Project Relationship

<Mermaid chart={`flowchart TB
  READY["kube-ready-box / Linux filesystem"] --> SERVER["NFS Server"]
  SERVER --> AGENT["nfs-quota-agent"]
  AGENT --> PV["Kubernetes PV / PVC"]
  PV --> NARWHAL["Narwhal"]`} />

## Verification Scope and Filesystem Prerequisites

The core quota paths for XFS, ext4 and Btrfs are verified in CI scenarios that use a real Linux kernel, and general regressions are covered by Go unit tests and air-gapped E2E tests. Unit tests stub out the external quota commands, so they do not stand in for quota enforcement by a real host kernel.

Operating prerequisites also differ per filesystem.

| Filesystem | Mechanism | Prerequisites and cautions |
|---|---|---|
| XFS | project quota and `xfs_quota` | Export must be mounted with `pquota`/`prjquota` |
| ext4 | project quota and `setquota` | Needs the `project,quota` features and `prjquota`; some minimal kernels also need the `quota_tree` and `quota_v2` modules |
| Btrfs | qgroup quota and `btrfs` | `btrfs quota enable` must be run first and the quota target must be a subvolume |

Because of the KB granularity of `setquota`/`xfs_quota`, XFS and ext4 round the requested bytes down to 1 KiB when setting the hard limit, so account for this when comparing PV capacity with disk reports. On ext4 a root writer holding `CAP_SYS_RESOURCE` can also bypass the hard limit, so the default `root_squash` and non-root workloads are recommended for NFS exports.

## Pre-operation Checklist

1. Confirm the NFS export sits on a quota-capable XFS, ext4 or Btrfs filesystem.
2. Confirm the DaemonSet is scheduled only on NFS server nodes labelled `nfs-server=true`.
3. Review that the container hostPaths are limited to what is needed, such as the export, `/dev`, `/etc/projects` and `/etc/projid`.
4. For Btrfs check that each PV path is a subvolume; for ext4 check that the kernel quota modules and `root_squash` are in place.
5. Start with cleanup disabled or `dryRun=true`, and watch metrics and the audit log first. If you enable the Web UI, set a token and restrict access ([Web UI](/oss/en/nfs-quota-agent/web-ui)).
