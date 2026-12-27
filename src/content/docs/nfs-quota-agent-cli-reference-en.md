---
title: CLI Reference
description: Every command and flag of the nfs-quota-agent binary, with defaults and output formats, taken from the code.
project: NFS Quota Agent
path: nfs-quota-agent/cli-reference
order: 1307
lastModified: 2026-12-28
---

# CLI Reference

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

`nfs-quota-agent` ships the agent daemon and the operator commands in one binary. This page lists flags and output formats from `cmd/nfs-quota-agent/main.go` and each command's implementation. For what the features do, see the [Optional Features Guide](/oss/en/nfs-quota-agent/features).

## Command Dispatch

| Input | Behavior |
|---|---|
| no arguments | runs `run` with no flags |
| `run [flags]` | runs the agent |
| first argument starts with `-` | treated as `run` flags (e.g. `nfs-quota-agent --sync-interval=1m`) |
| `version`, `--version`, `-v` | prints `nfs-quota-agent version <version>` |
| `help`, `--help`, `-h` | prints the full usage; `help <command>` prints that command's `--help` |
| any other unknown command | prints usage and exits with code 1 |

`nfs-quota-agent <command> --help` lists each command's flags. Flags are parsed with Go's standard `flag` package, so both `--flag=value` and `-flag value` work, but write boolean flags as `--flag=true` / `--flag=false`. Durations use Go duration syntax (`30s`, `5m`, `720h`).

Since v0.7.1 wrong input is refused instead of silently ignored (see Exit Codes below).

- An argument that is not a flag is refused. Before, writing `--dry-run false` or `--process-all-nfs true` dropped the value and every flag after it.
- Unknown `audit --action`, `audit --format` and `report --format` values, and a negative `top -n` or `audit --limit`, are refused. Check scripts and unit files before upgrading.

### Exit Codes

| Code | Meaning |
|---|---|
| `0` | done, also when a filter matches nothing; `status` and `top` also exit 0 when the PV list or the quota report cannot be read |
| `1` | the command failed (filesystem not detected, unreadable audit log, invalid `--start`, `--end` or interval, unknown command, a failed or refused `cleanup` removal, a `fail` check in `doctor`) |
| `2` | unknown flag, value not accepted, or unexpected argument (only the shell of `completion` and the command of `help` are taken); `version` and `help` ignore unknown flags and exit 0 |

## run

The daemon that watches PVs on the NFS server node and applies quotas. The Helm chart runs this command as the container arguments (for the matching values, see the [Helm Values Reference](/oss/en/nfs-quota-agent/helm-values)).

### Core and Connection

| Flag | Default | Description |
|---|---|---|
| `--kubeconfig` | `""` | kubeconfig path; in-cluster config when empty |
| `--kube-api-qps` | `50` | Kubernetes API client QPS; must be positive, finite and representable as float32 |
| `--kube-api-burst` | `100` | API client burst; at least 1 |
| `--nfs-base-path` | `/export` | local mount path of the export as the agent sees it |
| `--nfs-server-path` | `/data` | path the NFS server exports (prefix of the paths recorded in PVs) |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | provisioner of the PVs to process; the Helm default is `nfs.csi.k8s.io` |
| `--process-all-nfs` | `false` | process every NFS PV regardless of provisioner (a CSI PV still needs a driver equal to `--provisioner-name`) |
| `--sync-interval` | `30s` | periodic full sync interval; zero or less exits with code 1 at startup (v0.7.1) |
| `--metrics-addr` | `:9090` | metrics and health server address; when empty there is no server, no usage sampling and no usage Events |
| `--state-dir` | `/var/lib/nfs-quota-agent` | host directory for backups taken before rewriting `/etc/projects` / `/etc/projid`; empty disables the backup |

If `--kube-api-qps` / `--kube-api-burst` fail validation, the agent exits with code 1 at startup. The startup log records the effective `kube_api_qps` and `kube_api_burst`.

### Optional Features

| Flag | Default | Description |
|---|---|---|
| `--enable-ui` / `--ui-addr` | `false` / `:8080` | built-in Web UI |
| `--enable-audit` / `--audit-log-path` | `false` / `/var/log/nfs-quota-agent/audit.log` | audit log; startup fails if the file cannot be opened |
| `--enable-auto-cleanup` | `false` | automatic orphan directory cleanup |
| `--cleanup-interval` | `1h` | cleanup interval; zero or less fails startup when auto-cleanup is on |
| `--orphan-grace-period` | `24h` | grace period after first detection before deletion |
| `--cleanup-dry-run` | `true` | log only, no deletion |
| `--enable-history` | `false` | usage history; if the store cannot be created, the agent logs an error and keeps running without history |
| `--history-path` | `/var/lib/nfs-quota-agent/history.json` | history file |
| `--history-interval` | `5m` | snapshot interval; zero or less fails startup when history is on |
| `--history-retention` | `720h` | retention period; v0.7.1 thins samples: all for 25 hours, one an hour up to 8 days, one per 6 hours up to 30 days |
| `--enable-policy` | `false` | advisory namespace policy and violation views in the Web UI |
| `--enable-quota-policy` | `false` | `QuotaPolicy` CRD-based enforcement; if the dynamic client cannot be built, only QuotaPolicy handling is skipped |
| `--quota-policy-single-writer` | `false` | this instance writes `QuotaPolicy` status |
| `--enable-events` | `false` | emit `events.k8s.io/v1` Events; the dedup window is twice `--sync-interval`. Since v0.7.1 also `QuotaNearLimit` / `QuotaExceeded` (at most 50 per sample; needs the metrics server) |
| `--ha-active-file` | `""` | act as active only while a file exists at this path; empty disables the HA gate |

The `--default-quota` and `--enforce-max-quota` flags from older docs had no reader and do not exist in v0.7.x. Passing them is treated as an unknown flag.

The agent stops on `SIGINT` / `SIGTERM`; the audit log file and the Event broadcaster are closed on shutdown.

### Environment Variables

| Variable | Effect |
|---|---|
| `NFS_QUOTA_DISABLE_MAPPING_CACHE=1` | disables the parse cache for `/etc/projects` / `/etc/projid` |
| `NFS_QUOTA_UI_AUTH_TOKEN` | requires `Authorization: Bearer <token>` on the Web UI's `/api/*` (v0.7.0; applies to `run --enable-ui` and `ui`). Surrounding whitespace is trimmed; set but blank exits with code 1. There is no flag |

These are the two environment variables the code reads.

## status

```bash
nfs-quota-agent status --path=/data [--all] [--format=json]
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `--all` | `false` | show every directory in the table (top 20 rows otherwise; JSON always has all) |
| `--format` | `table` | `table`, `json` (v0.7.1) |
| `--nfs-server-path` | `/data` | server-side prefix used to match PVs to directories |
| `--kubeconfig` | `""` | kubeconfig for PV apply status; in-cluster config when empty |

It prints the filesystem type and the disk total, used and available space, then a `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `STATUS` table sorted by usage. Quota mappings are read from `/etc/projects` / `/etc/projid`. Directories without a quota are listed too, as `no quota`; `No project quotas configured.` is printed only when no directory is found at all. The closing Summary shows the directory count, total used and total quota, plus `Warnings (>90% used)` and `Exceeded (>100% used)` counts when there are any.

- Row status values are `OK`, `WARNING` (90% or more), `EXCEEDED` (100% or more), `no quota` and `unknown` (the limit could not be read).
- When PVs can be listed, volumes whose apply failed come first as `FAILED <reason>`, and an `ENFORCED` column appears only when an enforced limit differs from `QUOTA`. If there is a cluster but the list fails, only a warning goes to stderr and the exit code stays 0; without a cluster the output has no PV data.
- Since v0.7.1 directories inside a volume are not rows (also in `top`, `report`, the dashboard, metrics and history), so directory counts and total used can be lower than before.

Some partial quota reports can still read as `no quota` (upstream #340, open).

### JSON Output

With `--format=json` stdout holds only JSON (warnings and errors go to stderr). Sizes are integer bytes, names are lowerCamelCase, and `null` means there is no such value.

- `status`: `timestamp`, `path`, `filesystem`, `disk{total,used,available,usedPct}`, `pvStatusAvailable`, `summary{totalDirectories,totalUsed,totalQuota,warningCount,exceededCount,failedCount}`, `quotas[]`, `warnings[]`. A row has `directory`, `path`, `used`, `quota`, `usedPct` (share of the quota), `status` (`ok`, `warning`, `exceeded`, `no_quota`, `unknown`), `pvName`, `quotaStatus` (`failed` or `null`), `quotaStatusReason`, `enforcedLimitBytes`.
- When limits cannot be read, `quotaReportAvailable: false` and row `limitKnown: false` appear (only as `false`), and `quota`, `usedPct` and the summary's `totalQuota`, `warningCount`, `exceededCount` are `null`. When the PVs cannot be listed: `pvStatusAvailable: false`, row `pvKnown: false`, `failedCount: null`.

## top

```bash
nfs-quota-agent top --path=/data -n 10 [--watch] [--format=json]
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `-n` | `10` | number of directories to show; a whole number, 0 or more |
| `--watch` | `false` | print again every 5 seconds (Ctrl+C to exit) |
| `--format` | `table` | `table`, `json` (v0.7.1) |

Columns are `#`, `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `BAR`. `BAR` is a 20-cell progress bar followed by `!` at 90% usage or more. JSON writes one line per snapshot (JSON Lines) with `timestamp`, `path`, `filesystem`, `disk`, `quotas[]` (the first six row fields of `status`) and `warnings[]`; with `--watch`, one line per refresh and no screen-clearing control sequences.

## report

```bash
nfs-quota-agent report --path=/data --format=json --output=report.json
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `--format` | `table` | `table`, `json`, `yaml`, `csv`; any other value exits with code 2 (v0.7.1) |
| `--output` | `""` | output file; stdout when empty |

| Format | Content |
|---|---|
| `table` | generation time, path, filesystem, disk usage, directory table, Summary |
| `json` | `timestamp`, `path`, `filesystem`, `disk`, `quotas[]`, `summary` (2-space indent) |
| `yaml` | the same structure written directly; `quotas` entries carry only `directory`, `used`, `quota`, `used_pct`, `status` |
| `csv` | header `directory,path,used_bytes,used,quota_bytes,quota,used_pct,status` |

In JSON, `quotas[]` entries hold `directory`, `path`, `used_bytes`, `used`, `quota_bytes`, `quota`, `used_pct`, `status`, and `summary` holds `total_directories`, `total_used_bytes`, `total_used`, `total_quota_bytes`, `total_quota`, `warning_count`, `exceeded_count`. The `disk` object has no JSON tags, so its keys come out as `Total`, `Used`, `Available`, `UsedPct`.

`status` values are `ok`, `warning` (90% up to 100%), `exceeded` (100% or more), `no_quota` and `unknown`. When limits cannot be read, `quota_report_available: false` and `warnings[]` are added, and the affected `quota_bytes`, `used_pct`, totals and counts are `null` (empty cells in CSV).

## cleanup

```bash
kubectl exec -n <namespace> ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io [--dry-run=false] [--force]
```

It lifts the limit of a project no PV uses and removes its `/etc/projects` and `/etc/projid` lines. It deletes no directory. XFS and ext4 only; on Btrfs it prints a notice and exits. On a chart install, running it inside the agent pod of the NFS server node is recommended.

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path, spelled as in the projects file, i.e. exactly the agent's `--nfs-base-path` (not a parent of it) |
| `--nfs-server-path` | `/data` | server-side prefix used to map PV paths to local paths |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | must equal the agent's value (the chart's default is `nfs.csi.k8s.io`) |
| `--kubeconfig` | `""` | kubeconfig path |
| `--projects-file` | `/etc/projects` | the projects file the agent writes |
| `--projid-file` | `/etc/projid` | the projid file the agent writes |
| `--audit-log` | `""` | file to record removals (or failures) in as `DELETE` audit entries; empty records nothing |
| `--state-dir` | `/var/lib/nfs-quota-agent` | backup directory before rewriting mapping files; empty disables it |
| `--dry-run` | `true` | print targets and skip reasons without changes |
| `--force` | `false` | skip the confirmation prompt (with `--dry-run=false`) |
| `--allow-empty-pv-list` | `false` | the export really has no PVs: remove although the PV list is empty or matches nothing |

- Since v0.7.1 it reads the `/etc/projects` / `/etc/projid` the agent writes (up to v0.7.0 it read `<path>/projects` and `<path>/projid`, so on a chart install it found nothing). `--dry-run=false` can therefore really lift limits now, so read the dry run, the default, first. Both files must exist or it stops with an error. A differing file in the old location only triggers a warning.
- Actual removal needs `--dry-run=false`, and it asks first (`Remove orphaned quotas? [y/N]`).
- Only projects the agent created are removed: a name starting with `pv_` and an ID derived from that name. Projects with a custom `nfs.io/project-name` are kept.
- When in doubt it keeps: a mapping spanning several PVs, a path outside `--path`, a PV whose data may be above or below the path, a path ending like a PV's path under another base, a CSI PV without `share` (of that provisioner or `nfs.csi.k8s.io`), a mapping line not written the way the agent writes it, or a PV still using the project name. For a real orphan that stays, check `--path` or remove it by hand.
- A leftover name line whose `/etc/projects` line is gone is removed only after reading back no limit for its ID.
- The whole run is refused, with a non-zero exit code, when the PV list does not look like this export's cluster (empty or nothing matches), or an `applied` PV's recorded path contradicts `--path` / `--nfs-server-path`. A dry run still lists and says it would be refused. `--allow-empty-pv-list` does not override the contradiction check.
- The limit is lifted first and read back before the lines are removed. If lifting or the read-back fails, the lines stay, the failure is reported and the exit code is non-zero. PVs are listed again right before each removal.
- There is no lock shared with the agent, so run it when no PV is being created, resized or deleted, and not on an HA standby.
- `cleanup` follow-ups are still open upstream (#316).

## ui

```bash
nfs-quota-agent ui --path=/data --addr=:8080
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path |
| `--addr` | `:8080` | listen address |
| `--audit-log` | `/var/log/nfs-quota-agent/audit.log` | audit log path |
| `--nfs-server-path` | `/data` | server-side prefix for path mapping |

A standalone mode without a Kubernetes client or the agent. With `NFS_QUOTA_UI_AUTH_TOKEN` set, its API requires the token too. Only disk and quota status and the audit log are available (the path is always set, so the Audit tab is on); Orphans, Trends, Policies and Quota Policies are off.

## audit

```bash
nfs-quota-agent audit --action=CREATE --fails-only --format=json --limit=50
```

| Flag | Default | Description |
|---|---|---|
| `--file` | `/var/log/nfs-quota-agent/audit.log` | audit log file |
| `--audit-log` | same as above | alias of `--file` (v0.7.1) |
| `--action` | `""` | exact action match (`CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, `binding_rejected`, `decision_updated`); any other value, wrong case included, is refused |
| `--pv` | `""` | exact PV name |
| `--namespace` | `""` | exact namespace |
| `--start` / `--end` | `""` | RFC3339 time range; a malformed value exits with code 1 |
| `--fails-only` | `false` | only `success=false` entries |
| `--format` | `table` | `table`, `json`, `text`; any other value is refused |
| `--limit` | `100` | show only the **most recent** N matches; negative is refused |

- `table`: `TIMESTAMP`, `ACTION`, `PV_NAME`, `PATH`, `STATUS` (`OK`/`FAIL`), `QUOTA` (new quota) columns. `DELETE` and `CLEANUP` entries also show `reason=` (and `replaced_by_pv=`).
- `json`: JSON Lines like the log file's lines, oldest first. Since v0.7.1 the `Found N audit entries:` line and the no-match notice are not printed, so no match writes nothing.
- `text`: `[time] ACTION: PV -> "path" (success=true|false)`
- `DELETE` is recorded since v0.7.1. `reason` is `pv_deleted` (the PV is gone; its limit and mapping stay on disk), `path_taken_over`, `orphan_removed`, `cleanup_command` or `cleanup_leftover`. A PV deleted while the agent was not running is not recorded.
- A line that is not JSON (for example cut off mid-write) is skipped, with a count warned on stderr. The v0.7.0 query that never finished is fixed in v0.7.1. Only the current log file is read (it rotates at 100 MB).
- For formats other than `json`, no match prints `No audit entries found matching the filter.`

## doctor

```bash
kubectl exec -n <namespace> ds/nfs-quota-agent -- /nfs-quota-agent doctor \
  --nfs-base-path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io
```

A read-only check command added in v0.7.1. It reports whether this host and configuration can enforce quotas and changes nothing. In the pod, pass the DaemonSet's arguments as they are; on the NFS server node, set `--nfs-base-path` to the export directory.

| Flag | Default | Description |
|---|---|---|
| `--nfs-base-path` | `/export` | export path as the agent sees it (absolute) |
| `--nfs-server-path` | `/data` | path the NFS server exports |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | the agent's value |
| `--process-all-nfs` | `false` | the agent's value |
| `--projects-file` | `/etc/projects` | the file the agent writes |
| `--projid-file` | `/etc/projid` | the file the agent writes |
| `--ha-active-file` | `""` | the agent's value; on standby the `enforcement` check is skipped |
| `--kubeconfig` | `""` | in-cluster config when empty |
| `--format` | `table` | `table`, `json` |

The other flags of `run` are accepted and not used; their names are reported on stderr. The API QPS/burst and interval values are validated as `run` validates them.

The checks are `flags`, `base-path`, `filesystem`, `tools`, `enforcement`, `kernel-modules`, `btrfs-subvolumes`, `export-options`, `server-path`, `mapping-files` and `node-label`, each `ok`, `warn`, `fail` or `skipped`. `skipped` means not checked. The exit code is 0 when nothing failed, 1 when something did and 2 for a usage error. Per the release notes, `doctor` was not run on ext4 or btrfs hosts.

## completion

```bash
source <(nfs-quota-agent completion bash)
source <(nfs-quota-agent completion zsh)
nfs-quota-agent completion fish | source
```

Supports `bash`, `zsh` and `fish`; any other value exits with code 1. Without an argument it prints permanent install examples (`/etc/bash_completion.d/`, zsh `fpath`, `~/.config/fish/completions/`). Since v0.7.1 the scripts are generated from the binary's own flags, which fixes the v0.7.0 gaps (`--enable-*` missing) and the wrong `run` name (`--audit-log`). Regenerate installed scripts after upgrading.

## version

`nfs-quota-agent version` prints the version injected at build time with `-ldflags -X main.version=...`, or `dev` when none was injected. The same value feeds the `nfs_quota_agent_info{version}` metric.

| Build path | Version injection |
|---|---|
| GitHub Release binaries (`nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7`) | tag name injected |
| `make build`, `make build-linux` | not injected → `dev` |
| container image (`Dockerfile`) | not injected → `dev` |

So a DaemonSet deployed from the v0.7.1 image reports `dev` both from `version` and in the `version` label of `nfs_quota_agent_info`. Check the running version through the image tag or digest.
