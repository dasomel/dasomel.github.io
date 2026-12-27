---
title: Storage Architecture
description: Internals of nfs-quota-agent, from the PV watch and reconcile queue to filesystem quota backends, project files and the HA gate.
project: NFS Quota Agent
path: nfs-quota-agent/architecture
order: 1301
lastModified: 2026-12-28
---

# Storage Architecture

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

NFS Quota Agent is a single Go binary (`cmd/nfs-quota-agent`). It reads PV state from the Kubernetes API and runs quota commands against the local filesystem of the NFS server node. There is no separate gRPC/CSI interface: its external surfaces are the Kubernetes API, the Prometheus metrics HTTP server, and the optional Web UI HTTP server.

## System Context

<Mermaid chart={`flowchart LR
  K["Kubernetes API\nPV · QuotaPolicy · Events"] --> A["nfs-quota-agent\nDaemonSet on NFS server"]
  A --> R["Path and policy resolver"]
  R --> Q["Quota engine\nxfs_quota · setquota · btrfs"]
  Q --> F["NFS backing filesystem\nhostPath export"]
  A -->|"annotations · Events · status"| K
  A --> M[":9090 metrics · health"]
  A --> U[":8080 Web UI (optional)"]`} />

| Boundary | Responsibility |
|---|---|
| Kubernetes | PV capacity, annotations, Events, optional `QuotaPolicy` resources |
| Agent reconcile | Path translation, project-ID allocation, retries, drift detection, status |
| Filesystem | Actual enforcement through XFS/ext4 project quota or Btrfs qgroup limits |
| Advisory policy view | Shows namespace policy; never sizes a quota |
| Operator | Export layout, mount options, recovery, approval of destructive cleanup |

## Package Layout

| Package | Role |
|---|---|
| `internal/agent` | PV watch, reconcile queue, `ensureQuota`, periodic full sync, enforcement check, PV path safety and overlap checks, takeover of reused paths, orphan detection, background usage sampling, HA gate, phase timings |
| `internal/quota` | Filesystem detection, XFS/ext4/Btrfs apply, `/etc/projects` / `/etc/projid` handling and mapping cache, report parsing |
| `internal/pvpath` | PV to local path translation |
| `internal/quotapolicy` | `QuotaPolicy` listing, precedence, effective quota, status write-back |
| `internal/apis/quota/v1alpha1` | `QuotaPolicy` API types |
| `internal/policy` | Advisory namespace policy from LimitRange/annotations |
| `internal/events` | `events.k8s.io/v1` Event emission with de-duplication |
| `internal/metrics` | `/metrics`, `/health`, `/ready` |
| `internal/ui` | Built-in dashboard and `/api/*` |
| `internal/audit`, `internal/history`, `internal/cleanup`, `internal/status` | Audit log, usage history, CLI cleanup, usage queries and reports |
| `internal/doctor` | Read-only `doctor` checks (v0.7.1) |

## Reconcile Flow

<Mermaid chart={`sequenceDiagram
  autonumber
  participant K as Kubernetes API
  participant W as PV watch
  participant Q as reconcile queue
  participant E as ensureQuota
  participant FS as quota backend
  K->>W: PV add / update event
  W->>Q: enqueue PV key (duplicates coalesced)
  Q->>E: worker picks it up
  E->>E: take global mutex, check HA active
  E->>E: resolve path · limits enforced · project ID · size
  E->>FS: update project files + apply limit
  FS-->>E: done
  E->>FS: read-back verification
  E->>K: update nfs.io/quota-status and related annotations
  Note over Q,E: on failure, rate-limited retry (backoff up to 30s)`} />

- **Filtering**: only PVs that are `Bound`, have an NFS source (native NFS or CSI), and match the provisioner (or `--process-all-nfs`) are processed. A CSI PV needs a driver name equal to `--provisioner-name` (chart default `nfs.csi.k8s.io`), and `--process-all-nfs` does not lift that condition.
- **Path mapping**: a native NFS PV uses `spec.nfs.path`; a CSI PV joins `share` and `subDir` (lowercase `subdir` is also accepted) from `volumeAttributes`, and falls back to `share/<PV name>` when `subDir` is missing. If that path is `--nfs-server-path` or lies below it (by whole path elements), the prefix is replaced with `--nfs-base-path`; otherwise the agent falls back to `--nfs-base-path/<last path element>` and logs a warning. Because a fallback can collide with another PV, a PV selected by a `QuotaPolicy` that uses `storageClassNames` is rejected in that case (`StorageClassBindingPathFallbackRejected`).
- **Path refusals** (v0.7.1): no quota is applied to the whole export, a path with `..`, one that goes through a symbolic link below the export, or a non-directory (`UnsafePath`). A PV whose directory contains another bound PV's, or whose basename mapping lands on or above a directory another PV names, is refused too (`PathOverlap`). A limit set earlier stays.
- **Reconcile queue**: decouples watch events from filesystem work. Duplicate events for the same PV are coalesced, and failed items are retried with a backoff that starts at 5ms and is capped at 30 seconds. Retries are counted by reason in `nfs_quota_agent_reconcile_retries_total{reason}`: `apply_error` (apply failed), `verify_failed` (read-back mismatch) and `policy_snapshot_pending` (QuotaPolicy snapshot not ready yet).
- **Global mutex**: `ensureQuota` holds one lock for its whole body, preserving the single-writer assumption for `/etc/projects` and `/etc/projid` on a node.
- **Periodic full sync**: every `--sync-interval` (default 30s) all PVs are listed again to repair missed events. A limit already applied and cached is not written again, and a changed on-disk value (drift) is only detected for claims governed by a `QuotaPolicy`, and reported through status and an Event. `QuotaPolicy` objects are re-resolved on this cadence as well.
- **Verification**: after applying, the quota tool's report is read back to confirm the configured limit. Mismatches are counted in `nfs_quota_agent_verification_failures_total`. This confirms the tool's own bookkeeping; it does not prove that the directory's inode is bound to that project.
- **Shrink guard**: a change that would set a limit below current usage is refused and the previous limit stays in force. If usage cannot be read, the change is refused as well (fail-closed). Data already in a directory without a limit is refused when the agent saw it at startup and it exceeds the new limit. Data that arrived later gets the limit applied and is reported as `UsageAboveLimit` (v0.7.1: Event, WARN log, counter). A directory removed and recreated staying `UnsafeShrinkRejected` until a restart, and a new volume on a freed path being judged by the old volume's limit, are fixed in v0.7.1.
- **Enforcement check** (v0.7.0): at startup and on every full sync the agent asks the kernel whether limits are enforced (`xfs_quota -x -f -c 'state -p'` on XFS/ext4, qgroups enabled on Btrfs). While they are not, no quota is applied and PVs are marked `failed` (`LimitsNotEnforced`); it recovers by itself once enforcement is on. An HA standby does not check.
- **When policies cannot be read** (v0.7.0): if listing `QuotaPolicy` or PVC labels fails, the last values read are used. If what decides a claim was never read, a limit already in force is neither raised nor lowered, and the PV is `failed` (`PolicyUnavailable`) when that limit differs from the requested size or cannot be read.
- **Background usage sampling** (v0.7.1): while the metrics server is on, disk, quota report and directory usage are collected every `--sync-interval`, one collection at a time, and a scrape only prints the last sample. A limit that cannot be read is `unknown`, not "no quota". With `events.enabled`, this sample drives the `QuotaNearLimit` and `QuotaExceeded` Events.

## Project IDs and Project Files

- The project name is the `nfs.io/project-name` annotation value, or `pv_` plus the PV name (hyphens become underscores, max 32 characters).
- The project ID starts from an FNV-style hash of the name; if another name already owns that ID, the next value is probed. IDs left behind by orphans are treated as taken.
- XFS and ext4 use `/etc/projects` (ID:path) and `/etc/projid` (name:ID) mounted from the host via hostPath. Before rewriting them in place to remove a line, the agent keeps a `.bak` backup in `--state-dir` (default `/var/lib/nfs-quota-agent`) and fsyncs. On the next start, a file that looks truncated (empty, or with a line that is not `key:value`) is restored from its backup. It then reports, without auto-repairing, any project ID that appears in only one of the two files. An empty `--state-dir` runs without the backup.
- When a new PV takes the path of a deleted volume (for example a PVC recreated under `<namespace>/<pvc>`), on XFS and ext4 the agent moves the path, with any files still in it, to the new PV's project and applies the new limit (v0.7.0). It refuses and leaves the PV `failed` if another bound PV uses the path or project, the old project's reported usage (or the measured directory, when the report has no row) is larger than the new limit, or the existing mapping does not look agent-made (including volumes that set `nfs.io/project-name`). Retained data written after the agent started may not be seen before the limit is applied; it is then reported as `UsageAboveLimit`.
- A project name is rejected if it contains whitespace, quotes, control characters or `:`, equals `Project`, or starts with `#` or `-`. Quota tools are executed with an argument list, never through a shell.
- Since v0.6.0 the parsed contents of both files are cached and validated against file metadata (device, inode, size, mtime, ctime). This cuts the repeated read-and-parse cost that grew with the number of PVs; set `NFS_QUOTA_DISABLE_MAPPING_CACHE=1` to disable it.

## Filesystem Backends

The filesystem type of the export is detected at startup and the matching backend is selected.

| Backend | Commands | Notes |
|---|---|---|
| XFS | `xfs_quota -x -c 'limit -p bhard=<KiB>k <id>'` then `project -s -p <path> <id>` | Requires a `prjquota` mount |
| ext4 | `setquota -P ...` then `chattr -R +P -p <id> <path>` | Falls back to per-directory `chattr` if the recursive call fails |
| Btrfs | `btrfs qgroup limit <size> <path>` | Errors out if the target is not a subvolume |

Since v0.7.0 the limit is set on the ID before the directory is moved to it, so a failure in between never leaves a directory without a limit.

XFS and ext4 tools take KB values, so the requested bytes are floored to whole KiB. The value actually enforced is recorded in the PV's `nfs.io/enforced-limit-bytes` annotation.

```bash
# Example: 10GiB (=10485760KiB) hard limit for project 101 on XFS
xfs_quota -x -c 'limit -p bhard=10485760k 101' /export
xfs_quota -x -c 'project -s -p /export/default/my-pvc 101' /export
```

Writes beyond the limit are rejected by the kernel. On ext4 this usually surfaces as `EDQUOT` (Disk quota exceeded), on XFS as `ENOSPC` (No space left on device).

## HA Gate

With `--ha-active-file` (Helm `ha.activeFile`) set, the agent acts as active only while a file exists at that path. Without the file it is standby and refuses every quota mutation: `ensureQuota`, orphan removal, and Web UI orphan-delete requests. The agent only reads the file; leader election, fencing and data replication belong to external tools such as Pacemaker or DRBD hooks. The state is exposed through the `nfs_quota_agent_ha_active` metric and a standby badge in the Web UI.

## Deployment Layout

<Mermaid chart={`flowchart TB
  subgraph NODE["NFS Server Node (nodeSelector nfs-server=true)"]
    POD["nfs-quota-agent Pod · privileged"]
    EXP["hostPath export → /export"]
    PRJ["/etc/projects · /etc/projid"]
    DEV["/dev"]
    ST["/var/lib/nfs-quota-agent (state)"]
    POD --> EXP
    POD --> PRJ
    POD --> DEV
    POD --> ST
  end
  POD --> API["Kubernetes API"]`} />

The Helm chart deploys a DaemonSet, and `nodeSelector` may not be empty. Updates use `RollingUpdate` (`maxUnavailable: 1`); `maxSurge` is rejected at render time so two agents never overlap on one node. `hostPID` defaults to `false`.
