---
title: "Optional Features Guide"
description: "Guide to NFS Quota Agent's usage status rules, orphan cleanup, usage history, advisory policy view, audit log, and CLI commands"
project: "NFS Quota Agent"
path: nfs-quota-agent/features
order: 1305
lastModified: 2026-12-28
---

# Optional Features Guide

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

Separate from quota enforcement itself, these are optional features used in day-to-day operations. All are off by default and enabled with a flag (or Helm value). For their Web UI screens, see [Web UI](/oss/en/nfs-quota-agent/web-ui).

| Feature | Flag | Helm |
|---|---|---|
| Automatic orphan cleanup | `--enable-auto-cleanup` | `cleanup.enabled` |
| Usage history | `--enable-history` | `history.enabled` |
| Advisory namespace policy | `--enable-policy` | `policy.enabled` |
| Audit log | `--enable-audit` | `audit.enabled` |

## Usage Status Rules

For every volume directory under `--nfs-base-path`, the agent computes the usage ratio and assigns a status. Since v0.7.1, subdirectories inside a volume are not rows of their own. Metrics, the Web UI and the `report` command share these thresholds.

| Status | Condition |
|---|---|
| **OK** | below 90% of the quota |
| **Warning** | 90% up to 100% |
| **Exceeded** | 100% or more |
| **No Quota** | directory without a quota |
| **Unknown** | the limit could not be read (v0.7.1) — this is not "no quota"; usage is the apparent file size |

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
- With dry-run off, it removes the project file entries and **deletes the directory itself** (it does not separately lift the filesystem project limit). The directory is first renamed to `.nqa-delete-<id>`, and leftovers of an interrupted removal are deleted by the next real cleanup (since v0.7.1 only directories named `.nqa-delete-` plus 32 hex digits count as leftovers). That removes data, so observe the dry-run output first.
- An HA standby instance refuses deletion.
- With the audit log on, removing an orphan's mapping is recorded as `DELETE` (`orphan_removed`), and directory deletions and failures as `CLEANUP` (v0.7.1).

### CLI `cleanup` command

```bash
# chart install: run inside the agent pod on the NFS server node (dry run by default)
kubectl exec -n nfs-quota-agent ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io

# lift limits after a confirmation prompt
kubectl exec -it -n nfs-quota-agent ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io --dry-run=false
```

The behavior changed in v0.7.1. Earlier releases read `projects` / `projid` under `--path`, so on a chart install the command found nothing. It can now **actually remove limits**, so read the dry run first.

- It compares the cluster's PVs with `/etc/projects` and `/etc/projid` (`--projects-file`, `--projid-file`), sets the limit of each project no PV uses to zero, confirms it by read-back, then removes the mapping lines. It deletes no directory and is XFS/ext4 only (no Btrfs).
- Only projects the agent made are removed (`pv_` prefix, ID derived from the name). A project set with `nfs.io/project-name` is left alone.
- It keeps things when in doubt: a PV may have data at, above or below the path, the path ends like a PV path under another base, a relevant CSI PV has no `share`, or the lifted limit cannot be confirmed. A failed removal exits non-zero.
- The whole run is refused when the PV list is empty or shows none of this export's volumes, or an `applied` PV's recorded path contradicts `--path` / `--nfs-server-path`. `--allow-empty-pv-list` overrides only the former.
- On a chart install the mapping files hold container paths, so `--path` must equal the agent's `--nfs-base-path` exactly. Match `--nfs-server-path` and `--provisioner-name` to the agent too (the command's provisioner default is the legacy name).
- Removal happens only with `--dry-run=false`; `--force` only skips the prompt. `--audit-log` records `DELETE` entries (`cleanup_command`, `cleanup_leftover`).
- It shares no lock with the agent: run it when no PV is being created, resized or deleted, and not on an HA standby.
- Follow-up work remains open in [#316](https://github.com/dasomel/nfs-quota-agent/issues/316).

## Usage History (Trends)

With `--enable-history`, the agent writes a directory usage snapshot every `--history-interval` (default 5m) to `--history-path` (default `/var/lib/nfs-quota-agent/history.json`). The Web UI Trends tab shows 24-hour, 7-day and 30-day changes with a direction marker (↑, →, ↓).

Since v0.7.1 older samples are thinned to the last one of each period (a measured value, not an average).

| Sample age | Kept |
|---|---|
| up to 25 hours | every sample |
| up to 8 days | one an hour |
| up to 30 days | one every 6 hours |
| older | with the default `--history-retention` (720h) or shorter, only each directory's 30-day baseline sample. A longer retention keeps one every 6 hours up to 31 days and one a day beyond |

- The store holds at most 400,000 samples. At the defaults about 700 directories fit at the intervals above; beyond that the intervals grow up to 8 times. A 30-day baseline is guaranteed up to 5,000 directories; above that some samples are dropped.
- With less history than a window asks for, the change is measured from the oldest sample, and the API's `changeWindows` (`spanSeconds`, `complete: false`) gives the span really covered.
- No sample is stored while limits cannot be read. A file that cannot be understood is renamed to `.unreadable.<UTC time>` (newest 3 kept); a file that cannot be opened or read is not overwritten and is retried at the next interval.
- A file from v0.7.0 or earlier is converted at the first snapshot, and v0.7.0 cannot read the new layout.

> **While you still run v0.6.0 or v0.7.0 with history, keep `resources.limits.memory` at `512Mi` or more.** Those releases keep up to 100,000 raw samples and rewrite the whole file at every interval, so they can be OOM-killed repeatedly at the chart default of `128Mi` ([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)). Fixed in v0.7.1. In the release notes' measurement (xfs, Linux arm64), upgrading with a 100,000-entry file and a 128 MiB limit peaked at 29–30 MiB. amd64 memory use and memory use with the Web UI or audit log on were not verified.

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

- Main actions: `CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, plus the QuotaPolicy-related `binding_rejected` and `decision_updated`.
- `DELETE` is recorded since v0.7.1 and told apart by `reason` (never recorded up to v0.7.0): `pv_deleted` (the PV is gone; limit and mapping stay), `path_taken_over` (`replaced_by_pv`), `orphan_removed`, `cleanup_command`, `cleanup_leftover`. A PV deleted while the agent was not running is not recorded.
- A failed or refused orphan removal is recorded as failed, not as a success.
- Main fields: `timestamp` (UTC), `action`, `pv_name`, `pvc_name`, `namespace`, `path`, `project_id`, `project_name`, `old_quota_bytes`, `new_quota_bytes`, the actually enforced bytes `enforced_quota_bytes`, `fs_type`, `success`, `error`, `correlation_id`, and applied policy details `policy` (`name`, `uid`, `generation`, `outcome`, `decision_id`)
- `correlation_id` ties together the audit entries and log lines from one reconcile attempt.
- The log directory is created with `0750` and the file with `0640` permissions.
- The code defines 100MB size-based rotation and `node_name` / `agent_id` fields, but the v0.7.1 `run` command still does not set them. The audit log is therefore never rotated automatically and those two fields are not written. Manage the file size on the host for long-running setups; since the agent keeps the file open, `copytruncate` is the right mode if you use logrotate.

```bash
nfs-quota-agent audit --file=/var/log/nfs-quota-agent/audit.log --action=CREATE --fails-only
nfs-quota-agent audit --pv=pvc-1234 --start=2026-12-01T00:00:00Z --format=json --limit=50
```

The output formats (`table`, `json`, one-line text) and filters of the `audit` command are listed in the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).

Lines that are not JSON (including a last line still being written) are skipped; the CLI reports the count on stderr and `/api/audit` as `skipped`. The endless loop on such a line is fixed in v0.7.1. `--format=json` prints only the entries, as JSON Lines.

## CLI Commands

| Command | Purpose |
|---|---|
| `run` | Run the agent (same as running with no command) |
| `status --path=/data [--all] [--format=json]` | Disk and per-directory usage with status |
| `top --path=/data -n 10 [--watch] [--format=json]` | Top directories by usage; `--watch` refreshes every 5 seconds |
| `report --path=/data --format=json --output=report.json` | Generate a report (`--format`: table, json, yaml, csv) |
| `cleanup` | Lift limits and remove mappings of unused projects (see above) |
| `ui --path=/data --addr=:8080` | Standalone Web UI without a Kubernetes connection |
| `audit` | Query and filter the audit log |
| `doctor` | Read-only checks of a host and its configuration (v0.7.1) |
| `completion bash` | Shell completion script (bash, zsh, fish) |
| `version` | Print the version |

For every flag, default and output format per command, see the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).
