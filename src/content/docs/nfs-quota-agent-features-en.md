---
title: "Optional Features Guide"
description: "Guide to NFS Quota Agent's usage status rules, orphan cleanup, usage history, advisory policy view, audit log, and CLI commands"
project: "NFS Quota Agent"
path: nfs-quota-agent/features
order: 1305
lastModified: 2026-12-11
---

# Optional Features Guide

> Based on nfs-quota-agent v0.6.0 (released 2026-11-14) · checked 2026-12-11

Separate from quota enforcement itself, these are optional features used in day-to-day operations. All are off by default and enabled with a flag (or Helm value). For their Web UI screens, see [Web UI](/oss/en/nfs-quota-agent/web-ui).

| Feature | Flag | Helm |
|---|---|---|
| Automatic orphan cleanup | `--enable-auto-cleanup` | `cleanup.enabled` |
| Usage history | `--enable-history` | `history.enabled` |
| Advisory namespace policy | `--enable-policy` | `policy.enabled` |
| Audit log | `--enable-audit` | `audit.enabled` |

## Usage Status Rules

For every directory under `--nfs-base-path` that has a quota, the agent computes the usage ratio and assigns a status. Metrics, the Web UI and the `report` command share these thresholds.

| Status | Condition |
|---|---|
| **OK** | below 90% of the quota |
| **Warning** | 90% up to 100% |
| **Exceeded** | 100% or more |
| **No Quota** | directory without a quota |

## Orphan Cleanup

This handles directories and quota entries left on the export after their PV was deleted. There are two paths with different deletion scopes, so keep them apart.

### Agent auto-cleanup (`--enable-auto-cleanup`)

- Every `--cleanup-interval` (default 1h), the agent looks for directories without a matching PV.
- A directory becomes eligible only after `--orphan-grace-period` (default 24h) from first detection.
- With `--cleanup-dry-run` (default `true`) it only logs.
- With dry-run off, it clears the project file entries and quota and then **deletes the directory itself**. That removes data, so observe the dry-run output first.
- An HA standby instance refuses deletion.

### CLI `cleanup` command

```bash
nfs-quota-agent cleanup --path=/data --kubeconfig=~/.kube/config                  # dry-run (default)
nfs-quota-agent cleanup --path=/data --kubeconfig=~/.kube/config --dry-run=false  # delete after a prompt
nfs-quota-agent cleanup --path=/data --kubeconfig=~/.kube/config --dry-run=false --force
```

- It compares the cluster's NFS PVs with `/etc/projects` / `/etc/projid` and removes **quota entries** with no matching PV. It does not delete directories; the output shows each as `dir missing` or `dir exists (size)`.
- If the active PV list cannot be confirmed, nothing is removed (fail-closed).
- Btrfs does not use project files, so this cleanup path is not supported there.

## Usage History (Trends)

With `--enable-history`, the agent writes a directory usage snapshot every `--history-interval` (default 5m) to `--history-path` (default `/var/lib/nfs-quota-agent/history.json`) and drops data older than `--history-retention` (default 720h, 30 days). The Web UI Trends tab shows 24-hour, 7-day and 30-day changes with a direction marker (↑, →, ↓).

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

- Main actions: `CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, plus the QuotaPolicy-related `binding_rejected` and `decision_updated`
- Main fields: timestamp, PV/PVC/namespace, path, project ID/name, old and new quota, actually enforced bytes (`enforced_quota_bytes`), filesystem, success and error, node name, `correlation_id`, and applied policy details

```bash
nfs-quota-agent audit --file=/var/log/nfs-quota-agent/audit.log --action=CREATE --fails-only
nfs-quota-agent audit --pv=pvc-1234 --start=2026-12-01T00:00:00Z --format=json --limit=50
```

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
