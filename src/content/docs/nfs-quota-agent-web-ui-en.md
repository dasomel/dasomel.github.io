---
title: "Web UI"
description: "How to enable the NFS Quota Agent's built-in dashboard, its tabs and conveniences, and the REST API behind it"
project: "NFS Quota Agent"
path: nfs-quota-agent/web-ui
order: 1306
lastModified: 2026-12-27
---

# Web UI

> Based on nfs-quota-agent v0.7.0 (released 2026-12-23) · checked 2026-12-27

The agent binary embeds a single-page HTML dashboard and the `/api/*` endpoints behind it. It runs in the same process as the agent, with no separate frontend deployment.

## Enabling

- **With the agent**: `nfs-quota-agent run --enable-ui --ui-addr=:8080`
- **Helm**: `webUI.enabled=true`, `webUI.addr=":8080"` — the UI port is added to the Service
- **Standalone**: `nfs-quota-agent ui --path=/data --addr=:8080` — no Kubernetes connection; shows only disk, quota and audit log data. Because the audit log path (`--audit-log`) is always set, the Audit Logs tab is on, while Orphans, Trends, Policies and Quota Policies are off

For the CLI, open `http://<host>:8080`. The chart uses no `hostNetwork` or `hostPort` and exposes the UI only through a `ClusterIP` Service, so port-forward it and open `http://localhost:8080`.

```bash
kubectl -n <namespace> port-forward svc/nfs-quota-agent 8080:8080
```

## Authentication

By default `/api/*` is unauthenticated and the agent logs a warning at startup. With a token set, every `/api/` request needs `Authorization: Bearer <token>` (the page `/` stays public). The token is read only from the `NFS_QUOTA_UI_AUTH_TOKEN` environment variable; there is no flag. Use printable ASCII.

```bash
openssl rand -hex 32 | tr -d '\n' > token
kubectl -n <namespace> create secret generic nfs-quota-agent-ui --from-file=token=token
rm token

helm upgrade --install nfs-quota-agent ./charts/nfs-quota-agent -n <namespace> \
  --set webUI.enabled=true \
  --set webUI.auth.existingSecret=nfs-quota-agent-ui
```

- If the Secret or key (`webUI.auth.secretKey`, default `token`) is missing, the container does not start. If the variable is set but blank, the process exits with an error; with `run --enable-ui` that stops the whole agent, quota enforcement included.
- The token is read at startup, so restart the DaemonSet after changing it.
- On `401` the page hides its content and shows a token form. After sign-in it repeats pending reads, but actions such as delete or cleanup must be run again. The token is kept only in that tab's `sessionStorage`.
- With or without a token, browser write requests from another origin (anything but `GET`, `HEAD`, `OPTIONS`) get 403. Clients without `Origin` / `Sec-Fetch-Site` headers, such as `curl`, are unaffected. A reverse proxy must preserve the `Host` header, and the page cannot be framed.
- The UI serves plain HTTP. Live mode can delete orphan directories, so narrow access with `networkPolicy.enabled` or port-forward, and put TLS in front of it on untrusted networks.

## Layout

Summary cards at the top (disk total, used, remaining capacity, number of directories with quotas) sit next to a per-namespace usage panel. A disk usage donut chart and a bar chart of the top 8 directories by usage (the rest folded into "Other") follow; clicking a bar filters the search to that directory.

Tabs appear according to the enabled features.

| Tab | Requires | Contents |
|---|---|---|
| Quotas | always | Per-directory PV/PVC, usage, quota, remaining, enforcement status (`Applied` / `Pending` / `Failed`), usage status |
| Orphans | `--enable-auto-cleanup` | Orphan list, grace-period state (Can Delete / In Grace Period), Scan Now, Clean Up |
| Trends | `--enable-history` | Usage trend chart (24h / 7d / 30d / custom range), 24h/7d/30d changes |
| Policies | `--enable-policy` | Advisory namespace policy (LimitRange, annotations, ResourceQuota) and violations |
| Quota Policies | `--enable-quota-policy` | `QuotaPolicy` list: priority, default/min/max, enforceMax, matched/applied/shadowed, conditions (read-only) |
| Audit Logs | `--enable-audit` | Audit log with action and failures-only filters, CSV export |

### Quotas tab

- Sort by clicking column headers (kept across refreshes); search by directory name or path
- Expand a row for a file browser showing subdirectories and file sizes
- **Export CSV** saves the current list as CSV in the browser

### Orphans tab

- **Scan Now**: run an orphan scan immediately
- **Clean Up**: shows the dry-run result (scanned and orphan counts) first, then asks for confirmation before bulk cleanup. The button is shown in the tab whatever the mode, but a real deletion gets 403 when cleanup is disabled or in dry-run, and orphans in their grace period are skipped
- **Delete Selected**: shown with checkboxes only in Live mode (`--cleanup-dry-run=false`); deletes the selected directories after confirmation. Orphans in their grace period have a disabled checkbox, and the server refuses them with 403
- Delete requests are refused with 409 on an HA standby instance

> **Upgrade note**: up to v0.6.0, **Clean Up** ignored dry-run and the grace period and could list live data in some layouts. Do not use it on v0.6.0; upgrade first. For the orphan protections and their limits, see the [Optional Features Guide](/oss/en/nfs-quota-agent/features).

## Conveniences

- **Language toggle**: switch between English and Korean from the header; the choice is stored in `localStorage`
- **Dark mode**: toggle the theme with the moon icon
- **Auto-refresh**: pause/resume button and a 5s / 10s (default) / 30s / 60s interval; only the APIs needed by the current tab are polled
- **HA standby badge**: when the instance is standby, the header shows a "quota mutations refused" badge
- **Shortcuts**: `R` refresh, `/` focus search, `1`–`5` switch tabs (Quotas, Orphans, Trends, Policies, Audit; the Quota Policies tab has no number). Disabled while an input has focus

## REST API

| Endpoint | Method | Description |
|---|---|---|
| `/api/status` | GET | Disk and quota summary |
| `/api/quotas` | GET | Quota list with PV/PVC info |
| `/api/config` | GET | Enabled feature flags |
| `/api/files?path=...` | GET | Directory contents |
| `/api/audit` | GET | Audit log (filters `limit`, `action`, `fails_only`, `pv`, `namespace`, `path`, `start_time`, `end_time`) |
| `/api/orphans` | GET | Orphan list and cleanup settings |
| `/api/orphans/scan` | POST | Scan now |
| `/api/orphans/cleanup` | POST | Bulk cleanup (`dryRun` in body, dry-run by default) |
| `/api/orphans/delete` | POST | Delete a single orphan (Live mode only) |
| `/api/history?path=...` | GET | Usage history for a path |
| `/api/history/stats` | GET | History store statistics |
| `/api/trends` | GET | Usage trends |
| `/api/policies` | GET | Advisory namespace policies |
| `/api/violations` | GET | Policy violations |
| `/api/quota-policies` | GET | `QuotaPolicy` list (read-only) |

```bash
curl http://localhost:8080/api/status
curl "http://localhost:8080/api/audit?limit=100&action=CREATE"
curl http://localhost:8080/api/quota-policies
# with a token configured, add -H "Authorization: Bearer $TOKEN" to each command
```

## Endpoint Behavior Details

Based on `internal/ui/server.go` in v0.7.0. All responses are JSON, and errors take the form `{"error": "..."}`.

| Endpoint | Behavior |
|---|---|
| `/api/files` | `path` is required (400 otherwise). Both the path and its symlink-resolved target must stay inside the export base directory, otherwise 403. Subdirectory sizes are summed recursively; directories come first, then names in order |
| `/api/audit` | `limit` defaults to 100, capped at 1000, keeping the most recent matches. Times are RFC3339 |
| `/api/history` | `path` is required. Use `period=24h` (default), `7d` or `30d`, or RFC3339 `start` and `end` together (400 if only one is given or `start` is not before `end`) |
| `/api/history/stats` | Entry count, path count, and oldest/newest snapshot times, without a path |
| `/api/config` | `auditEnabled`, `cleanupEnabled`, `historyEnabled`, `policyEnabled`, `quotaPolicyEnabled` |
| `/api/orphans/scan` | POST only (405 otherwise). Returns the freshly scanned list and count |
| `/api/orphans/cleanup` | POST only. Body `{"dryRun": true}` (or `dry_run`); dry-run when omitted. Responds with `scanned`, `orphaned`, `eligible`, `skipped`, `cleaned`; orphans in their grace period are `skipped`. `dryRun: false` gets 403 when auto-cleanup is off or in dry-run, and 409 on standby |
| `/api/orphans/delete` | POST only. Body `{"path": "..."}`. 403 if auto-cleanup is off, in dry-run, or the orphan is in its grace period, 409 on standby, 404 if the path is not in the current orphan list |

- Orphan deletions done from the UI are recorded as `CLEANUP` entries when the audit log is on.
- Every `/api/*` path goes through the auth middleware. With a token set, a missing `Bearer ` scheme or wrong value gets `401` (`WWW-Authenticate: Bearer`); without one, requests pass.
- The UI server uses a 10s read, 5s header-read, 30s write and 120s idle timeout.
