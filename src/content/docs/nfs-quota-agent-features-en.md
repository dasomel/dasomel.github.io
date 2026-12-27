---
title: "Optional Features Guide"
description: "Guide to NFS Quota Agent's usage status rules, orphan cleanup, usage history, advisory policy view, audit log, and CLI commands"
project: "NFS Quota Agent"
path: nfs-quota-agent/features
order: 1305
lastModified: 2026-12-28
---

# Optional Features Guide

> Based on nfs-quota-agent v0.7.0 (released 2026-12-23) · checked 2026-12-28

Separate from quota enforcement itself, these are optional features used in day-to-day operations. All are off by default and enabled with a flag (or Helm value). For their Web UI screens, see [Web UI](/oss/en/nfs-quota-agent/web-ui).

| Feature | Flag | Helm |
|---|---|---|
| Automatic orphan cleanup | `--enable-auto-cleanup` | `cleanup.enabled` |
| Usage history | `--enable-history` | `history.enabled` |
| Advisory namespace policy | `--enable-policy` | `policy.enabled` |
| Audit log | `--enable-audit` | `audit.enabled` |

## Usage Status Rules

For every directory under `--nfs-base-path`, the agent computes the usage ratio and assigns a status. Metrics, the Web UI and the `report` command share these thresholds.

| Status | Condition |
|---|---|
| **OK** | below 90% of the quota |
| **Warning** | 90% up to 100% |
| **Exceeded** | 100% or more |
| **No Quota** | directory without a quota |

Since v0.7.0 the per-row display of the `status` CLI command follows the same thresholds and shows `EXCEEDED` at 100% or more.

## Orphan Cleanup

This handles directories and quota entries left on the export after their PV was deleted. There are two paths with different deletion scopes, so keep them apart.

### Agent auto-cleanup (`--enable-auto-cleanup`)

- The scan covers the directories directly under `--nfs-base-path` and one level below them (for example `<namespace>/<pvc>`). A directory that matches no PV path in the cluster is an orphan. A top-level directory qualifies only when it has no subdirectories, and names starting with `.` as well as `projects` and `projid` are skipped.
- If listing PVs fails, no orphans are reported.
- Since v0.7.0 a directory that is a PV's directory, lies inside one or contains one is never listed or deleted, whatever the PV's phase. `lost+found` is skipped too, and PVs are checked again right before deletion.
- If a PV covers the whole export base path or a parent of it, or a PV cannot be located with certainty (symlink or `..` in its path, a CSI volume of the configured provisioner without `share`), nothing is reported or deleted and a warning is logged. Paths of NFS, `local` and `hostPath` PVs on other servers or nodes are protected as well, so an orphan with a colliding name can be kept.
- The agent knows only its own cluster's PVs. Before turning dry-run off, confirm `--nfs-server-path` is correct and that no other cluster, PV-less Pod, bind mount or other CSI driver's PV uses the export.
- Every `--cleanup-interval` (default 1h), the agent looks for directories without a matching PV.
- A directory becomes eligible only after `--orphan-grace-period` (default 24h) from first detection.
- With `--cleanup-dry-run` (default `true`) it only logs.
- With dry-run off, it removes the project file entries and **deletes the directory itself** (it does not separately lift the filesystem project limit). The directory is first renamed to `.nqa-delete-<id>`, and leftovers of an interrupted removal are deleted by the next real cleanup. That removes data, so observe the dry-run output first.
- An HA standby instance refuses deletion.

### CLI `cleanup` command

```bash
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config"                  # dry-run (default)
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config" --dry-run=false  # delete after a prompt
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config" --dry-run=false --force
```

- The v0.7.0 protections above apply to the agent auto-cleanup and the Web UI. The CLI `cleanup` code did not change in v0.7.0.
- It compares the cluster's NFS PVs with the `projects` / `projid` files under `--path` (for example `/data/projects`) and removes **quota entries** with no matching PV. It does not read the agent's `/etc/projects` / `/etc/projid`, so check where the files are when running it on a host. It does not delete directories; the output shows each as `dir missing` or `dir exists (size)`.
- Removal happens only with `--dry-run=false`. Despite the "Run with --force" hint in the dry-run output, `--force` only skips the confirmation prompt.
- Ambiguous paths shared by several PVs, or paths that resolve outside `--path`, are skipped as `[SKIP]`, and PVs are listed again right before deletion to exclude anything that became active in the meantime.
- If the active PV list cannot be confirmed, nothing is removed (fail-closed).
- Btrfs does not use project files, so this cleanup path is not supported there.

## Usage History (Trends)

With `--enable-history`, the agent writes a directory usage snapshot every `--history-interval` (default 5m) to `--history-path` (default `/var/lib/nfs-quota-agent/history.json`) and drops data older than `--history-retention` (default 720h, 30 days). The Web UI Trends tab shows 24-hour, 7-day and 30-day changes with a direction marker (↑, →, ↓).

> **With history enabled on v0.6.0 or v0.7.0, raise `resources.limits.memory` to at least `512Mi`.** These releases keep up to 100,000 raw samples and rewrite the whole file at every interval, so the agent can be OOM-killed repeatedly at the chart default of `128Mi` ([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)). 19 volumes at the default interval reach that cap in about 18 days. The fix is on main and not released yet.

- Each snapshot entry holds the time, path, directory name, usage, quota and usage ratio.
- Independent of retention, the store keeps at most 100,000 entries and drops the oldest beyond that, so with many directories the effective history can be shorter.
- A change is the difference between the latest snapshot and the snapshot just before the reference time; the direction comes from the sign of the 24-hour change.

## Advisory Namespace Policy

`--enable-policy` **only displays** per-namespace PVC size policy. It does not affect quota size; for enforcement use the [QuotaPolicy CRD](/oss/en/nfs-quota-agent/feature-guide).

<Mermaid chart={`flowchart TB
  START["Look up namespace policy"]
  CHK_LR{"LimitRange for PVCs present?"}
  VAL_LR["Show LimitRange values (min · default · max)"]
  CHK_NS{"Namespace annotations present?"}
  VAL_NS["Show annotation values (nfs.io/default-quota · nfs.io/max-quota)"]
  NONE["No policy (Source: None)"]
  VIOL["Compare with PVC requests and flag violations (exceeds_max · below_min)"]

  START --> CHK_LR
  CHK_LR -->|"Yes"| VAL_LR
  CHK_LR -->|"No"| CHK_NS
  CHK_NS -->|"Yes"| VAL_NS
  CHK_NS -->|"No"| NONE
  VAL_LR --> VIOL
  VAL_NS --> VIOL`} />

- Precedence is `LimitRange > Namespace annotation`. The global default tier (`--default-quota`) described in older docs does not exist in the current code.
- ResourceQuota `requests.storage` usage is shown alongside.

## Audit Log

With `--enable-audit`, quota operations are written as JSON lines to `--audit-log-path` (default `/var/log/nfs-quota-agent/audit.log`). The Helm chart mounts the host's `/var/log/nfs-quota-agent` so the log survives restarts.

- Main actions: `CREATE`, `UPDATE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, plus the QuotaPolicy-related `binding_rejected` and `decision_updated`. `DELETE` is defined in the code but never recorded in v0.7.0.
- Main fields: `timestamp` (UTC), `action`, `pv_name`, `pvc_name`, `namespace`, `path`, `project_id`, `project_name`, `old_quota_bytes`, `new_quota_bytes`, the actually enforced bytes `enforced_quota_bytes`, `fs_type`, `success`, `error`, `correlation_id`, and applied policy details `policy` (`name`, `uid`, `generation`, `outcome`, `decision_id`)
- `correlation_id` ties together the audit entries and log lines from one reconcile attempt.
- The log directory is created with `0750` and the file with `0640` permissions.
- The code defines 100MB size-based rotation and `node_name` / `agent_id` fields, but the v0.7.0 `run` command does not set them. The audit log is therefore never rotated automatically and those two fields are not written. Manage the file size on the host for long-running setups; since the agent keeps the file open, `copytruncate` is the right mode if you use logrotate.

```bash
nfs-quota-agent audit --file=/var/log/nfs-quota-agent/audit.log --action=CREATE --fails-only
nfs-quota-agent audit --pv=pvc-1234 --start=2026-12-01T00:00:00Z --format=json --limit=50
```

The output formats (`table`, `json`, one-line text) and filters of the `audit` command are listed in the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).

## CLI Commands

| Command | Purpose |
|---|---|
| `run` | Run the agent (same as running with no command) |
| `status --path=/data [--all]` | Disk and per-directory usage with status |
| `top --path=/data -n 10 [--watch]` | Top directories by usage; `--watch` refreshes every 5 seconds |
| `report --path=/data --format=json --output=report.json` | Generate a report (`--format`: table, json, yaml, csv) |
| `cleanup` | Remove orphaned quota entries (see above) |
| `ui --path=/data --addr=:8080` | Standalone Web UI without a Kubernetes connection |
| `audit` | Query and filter the audit log |
| `completion bash` | Shell completion script (bash, zsh, fish) |
| `version` | Print the version |

For every flag, default and output format per command, see the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).
