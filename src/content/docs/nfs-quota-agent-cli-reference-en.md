---
title: CLI Reference
description: Every command and flag of the nfs-quota-agent binary, with defaults and output formats, taken from the code.
project: NFS Quota Agent
path: nfs-quota-agent/cli-reference
order: 1307
lastModified: 2026-12-27
---

# CLI Reference

> Based on nfs-quota-agent v0.7.0 (released 2026-12-23) · checked 2026-12-27

`nfs-quota-agent` ships the agent daemon and the operator commands in one binary. This page lists flags and output formats from `cmd/nfs-quota-agent/main.go` and each command's implementation. For what the features do, see the [Optional Features Guide](/oss/en/nfs-quota-agent/features).

## Command Dispatch

| Input | Behavior |
|---|---|
| no arguments | runs `run` with no flags |
| `run [flags]` | runs the agent |
| first argument starts with `-` | treated as `run` flags (e.g. `nfs-quota-agent --sync-interval=1m`) |
| `version`, `--version`, `-v` | prints `nfs-quota-agent version <version>` |
| `help`, `--help`, `-h` | prints the full usage |
| any other unknown command | prints usage and exits with code 1 |

`nfs-quota-agent <command> --help` lists each command's flags. Flags are parsed with Go's standard `flag` package, so both `--flag=value` and `-flag value` work. Durations use Go duration syntax (`30s`, `5m`, `720h`).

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
| `--sync-interval` | `30s` | periodic full sync interval |
| `--metrics-addr` | `:9090` | metrics and health server address; no server when empty |
| `--state-dir` | `/var/lib/nfs-quota-agent` | host directory for backups taken before rewriting `/etc/projects` / `/etc/projid`; empty disables the backup |

If `--kube-api-qps` / `--kube-api-burst` fail validation, the agent exits with code 1 at startup. The startup log records the effective `kube_api_qps` and `kube_api_burst`.

### Optional Features

| Flag | Default | Description |
|---|---|---|
| `--enable-ui` / `--ui-addr` | `false` / `:8080` | built-in Web UI |
| `--enable-audit` / `--audit-log-path` | `false` / `/var/log/nfs-quota-agent/audit.log` | audit log; startup fails if the file cannot be opened |
| `--enable-auto-cleanup` | `false` | automatic orphan directory cleanup |
| `--cleanup-interval` | `1h` | cleanup interval |
| `--orphan-grace-period` | `24h` | grace period after first detection before deletion |
| `--cleanup-dry-run` | `true` | log only, no deletion |
| `--enable-history` | `false` | usage history; if the store cannot be created, the agent logs an error and keeps running without history |
| `--history-path` | `/var/lib/nfs-quota-agent/history.json` | history file |
| `--history-interval` | `5m` | snapshot interval |
| `--history-retention` | `720h` | retention period |
| `--enable-policy` | `false` | advisory namespace policy and violation views in the Web UI |
| `--enable-quota-policy` | `false` | `QuotaPolicy` CRD-based enforcement; if the dynamic client cannot be built, only QuotaPolicy handling is skipped |
| `--quota-policy-single-writer` | `false` | this instance writes `QuotaPolicy` status |
| `--enable-events` | `false` | emit `events.k8s.io/v1` Events; the dedup window is twice `--sync-interval` |
| `--ha-active-file` | `""` | act as active only while a file exists at this path; empty disables the HA gate |

The `--default-quota` and `--enforce-max-quota` flags from older docs had no reader and do not exist in v0.7.0. Passing them is treated as an unknown flag.

The agent stops on `SIGINT` / `SIGTERM`; the audit log file and the Event broadcaster are closed on shutdown.

### Environment Variables

| Variable | Effect |
|---|---|
| `NFS_QUOTA_DISABLE_MAPPING_CACHE=1` | disables the parse cache for `/etc/projects` / `/etc/projid` |
| `NFS_QUOTA_UI_AUTH_TOKEN` | requires `Authorization: Bearer <token>` on the Web UI's `/api/*` (v0.7.0; applies to `run --enable-ui` and `ui`). Surrounding whitespace is trimmed; set but blank exits with code 1. There is no flag |

These are the two environment variables the code reads.

## status

```bash
nfs-quota-agent status --path=/data [--all]
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `--all` | `false` | show every directory (top 20 by usage otherwise) |

It prints the filesystem type and the disk total, used and available space, then a `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `STATUS` table sorted by usage. Quota mappings are read from `/etc/projects` / `/etc/projid`. Directories without a quota are listed too, as `no quota`; `No project quotas configured.` is printed only when no directory is found at all. The closing Summary shows the directory count, total used and total quota, plus `Warnings (>90% used)` and `Exceeded (>100% used)` counts when there are any.

Row status values are `OK`, `WARNING` (90% or more), `EXCEEDED` (100% or more, shown since v0.7.0) and `no quota`; directory names longer than 40 characters are truncated.

## top

```bash
nfs-quota-agent top --path=/data -n 10 [--watch]
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `-n` | `10` | number of directories to show |
| `--watch` | `false` | clear and redraw every 5 seconds (Ctrl+C to exit) |

Columns are `#`, `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `BAR`. `BAR` is a 20-cell progress bar followed by `!` at 90% usage or more.

## report

```bash
nfs-quota-agent report --path=/data --format=json --output=report.json
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path to inspect |
| `--format` | `table` | `table`, `json`, `yaml`, `csv`; any other value is treated as `table` |
| `--output` | `""` | output file; stdout when empty |

| Format | Content |
|---|---|
| `table` | generation time, path, filesystem, disk usage, directory table, Summary |
| `json` | `timestamp`, `path`, `filesystem`, `disk`, `quotas[]`, `summary` (2-space indent) |
| `yaml` | the same structure written directly; `quotas` entries carry only `directory`, `used`, `quota`, `used_pct`, `status` |
| `csv` | header `directory,path,used_bytes,used,quota_bytes,quota,used_pct,status` |

In JSON, `quotas[]` entries hold `directory`, `path`, `used_bytes`, `used`, `quota_bytes`, `quota`, `used_pct`, `status`, and `summary` holds `total_directories`, `total_used_bytes`, `total_used`, `total_quota_bytes`, `total_quota`, `warning_count`, `exceeded_count`. The `disk` object has no JSON tags, so its keys come out as `Total`, `Used`, `Available`, `UsedPct`.

`status` values are `ok`, `warning` (90% up to 100%), `exceeded` (100% or more) and `no_quota`.

## cleanup

```bash
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config" [--dry-run=false] [--force]
```

| Flag | Default | Description |
|---|---|---|
| `--path` | `/data` | export path |
| `--nfs-server-path` | `/data` | server-side prefix used to map PV paths to local paths |
| `--kubeconfig` | `""` | kubeconfig path |
| `--state-dir` | `/var/lib/nfs-quota-agent` | backup directory before rewriting project files; empty disables it |
| `--dry-run` | `true` | print targets without changes |
| `--force` | `false` | skip the confirmation prompt |

- Actual removal needs `--dry-run=false`. The hint at the end of the dry-run output says "Run with --force", but `--force` alone is still a dry-run; it only skips the confirmation prompt (`Remove orphaned quotas? [y/N]`).
- The project files compared are `projects` and `projid` under `--path` (for example `/data/projects`), not the agent's `/etc/projects` / `/etc/projid`. Check where the files are when running it on a host.
- Entries whose path is ambiguous across several PVs (including the basename fallback) or resolves outside `--path` are skipped as `[SKIP]`.
- Right before deleting, PVs are listed again to exclude paths that became active in the meantime; if that re-list fails, nothing is removed.
- Directories are not deleted; only quotas and project file entries are removed. On Btrfs it prints a notice and exits.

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
| `--action` | `""` | exact action match (`CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, `binding_rejected`, `decision_updated`). `DELETE` is defined but never recorded in v0.7.0 |
| `--pv` | `""` | exact PV name |
| `--namespace` | `""` | exact namespace |
| `--start` / `--end` | `""` | RFC3339 time range; a malformed value exits with code 1 |
| `--fails-only` | `false` | only `success=false` entries |
| `--format` | `table` | `table`, `json`; any other value prints one-line text |
| `--limit` | `100` | show only the **most recent** N matches |

- `table`: `TIMESTAMP`, `ACTION`, `PV_NAME`, `PATH`, `STATUS` (`OK`/`FAIL`), `QUOTA` (new quota) columns
- `json`: one JSON line per entry
- text (`text` and others): `[time] ACTION: PV -> path (success=true|false)`

A line with only a wrong field type is skipped, but in v0.7.0 a line with broken JSON syntax (for example one cut off mid-write) keeps the query from ever finishing. Point `--file` at a copy with that line removed. With no matches it prints `No audit entries found matching the filter.`

## completion

```bash
source <(nfs-quota-agent completion bash)
source <(nfs-quota-agent completion zsh)
nfs-quota-agent completion fish | source
```

Supports `bash`, `zsh` and `fish`; any other value exits with code 1. Without an argument it prints permanent install examples (`/etc/bash_completion.d/`, zsh `fpath`, `~/.config/fish/completions/`). The completion scripts carry only some flags: `run`'s optional feature flags (`--enable-*` and so on) are not offered, and the `--audit-log` candidate for `run` differs from the real flag name (`--audit-log-path`).

## version

`nfs-quota-agent version` prints the version injected at build time with `-ldflags -X main.version=...`, or `dev` when none was injected. The same value feeds the `nfs_quota_agent_info{version}` metric.

| Build path | Version injection |
|---|---|
| GitHub Release binaries (`nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7`) | tag name injected |
| `make build`, `make build-linux` | not injected → `dev` |
| container image (`Dockerfile`) | not injected → `dev` |

So a DaemonSet deployed from the v0.7.0 image reports `dev` both from `version` and in the `version` label of `nfs_quota_agent_info`. Check the running version through the image tag or digest.
