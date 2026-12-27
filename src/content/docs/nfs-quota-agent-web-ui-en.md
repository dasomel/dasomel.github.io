---
title: "Web UI"
description: "How to enable the NFS Quota Agent's built-in dashboard, its tabs and conveniences, and the REST API behind it"
project: "NFS Quota Agent"
path: nfs-quota-agent/web-ui
order: 1306
lastModified: 2026-12-28
---

# Web UI

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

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

In v0.7.1 the first Quotas screen leads with the volumes in trouble.

1. A one-line disk summary: total, used, remaining, and the number of directories with a quota.
2. State chips with counts: **Failed**, **Exceeded** (100% or more), **Warning** (90% or more), **OK** and **No quota**. Click a chip to filter the table, click again to clear. A **Limit unknown** chip appears when limits cannot be read.
3. **Needs attention**: failed, then exceeded, then warning volumes, with the reason in one sentence, the next step and a button copying the PV name.

The disk donut, usage by namespace and the top-8 directory chart (the rest folded into "Other"; clicking a bar applies the search) sit collapsed under **Charts** below the table.

Tabs appear according to the enabled features.

| Tab | Requires | Contents |
|---|---|---|
| Quotas | always | Per-directory PV/PVC, usage, quota, remaining, status badge (Failed, Exceeded, Warning, OK, No quota) |
| Orphans | `--enable-auto-cleanup` | Orphan list, grace-period state (Can Delete / In Grace Period), Scan Now, Clean Up, Delete Selected |
| Trends | `--enable-history` | Usage trend chart (24h / 7d / 30d / custom range), 24h/7d/30d changes |
| Policies | `--enable-policy` | Advisory namespace policy (LimitRange, annotations, ResourceQuota) and violations |
| Quota Policies | `--enable-quota-policy` | `QuotaPolicy` list: priority, default/min/max, enforceMax, matched/applied/shadowed, conditions (read-only) |
| Audit Logs | `--enable-audit` | Audit log with action and failures-only filters, CSV export |

### Quotas tab

- Which directories are rows: a directory up to two levels below the export with a project is one row and what is inside it is not looked at (same as `status`, `top`, `report`, metrics and history).
- When limits cannot be read, volumes read **Limit unknown**, not **No quota**, with the reason. When the PVs cannot be listed, PV fields are kept, marked with the time last read, or show **PV unknown**.
- Default sort is by severity. Column sort, search over directory, path, PV, PVC, namespace and failure reason, and the state filter survive refreshes.
- Expand a row (or its ▶ button) for the file browser; **Export CSV** saves every volume regardless of page, search or filter.

### Orphans tab

- **Scan Now**: run an orphan scan immediately
- **Clean Up**: opens a confirmation panel listing every orphan past its grace period (path, size, age) and, once confirmed, deletes **exactly those** in one request. A directory that becomes eligible while the panel is open is not deleted (up to v0.7.0 it deleted whatever was eligible when the request ran)
- **Delete Selected**: Live mode only (`--cleanup-dry-run=false`). The selection survives refreshes and page changes; orphans in their grace period cannot be selected
- Results report partial failures and unknown outcomes (network error and the like), after which the list is reloaded. If the server's scan fails (`scan_failed`), nothing is deleted. A directory whose name is not valid UTF-8 or contains U+FFFD cannot be deleted from the dashboard
- Delete requests are refused with 409 on an HA standby instance

> **Upgrade note**: up to v0.6.0, **Clean Up** ignored dry-run and the grace period and could list live data in some layouts. Do not use it on v0.6.0; upgrade first. For the orphan protections and their limits, see the [Optional Features Guide](/oss/en/nfs-quota-agent/features).

### Audit tab

- Newest first by default. It loads up to the chosen limit (50, 100, 200, 500, 1000), is not paged, and reads only the current log file (rotates at 100 MB).
- Filters are CREATE, UPDATE, DELETE, CLEANUP and failures only. Lines that cannot be parsed are counted and reported.

## Conveniences

- **Language toggle**: switch between English and Korean from the header; the choice is stored in `localStorage`
- **Dark mode**: toggle the theme with the moon icon
- **Auto-refresh**: pause/resume button and a 5s / 10s / 30s / 60s interval. It reloads status, the volume list and the open tab, and pauses while the page is hidden. Expanded rows, scroll, focus, typed text, selections, search and sort are kept
- **Pagination**: lists over 25 rows are paged, with **Rows per page** 25, 50 (default), 100 or 200 (saved in `localStorage`). Pages are cut after search, filter and sort, so search finds rows on every page; the server still reads everything
- **Load errors**: each source reports what failed (HTTP status or `no answer`) and the time of the data on screen, with **Retry**. Data never loaded is never shown as `0` or an empty list
- **HA standby badge**: when the instance is standby, the header shows a "quota mutations refused" badge
- **Links**: the open tab is kept in the URL fragment (`#orphans`, `#trends`, `#audit` and so on)

### Shortcuts

| Key | Action |
|---|---|
| `R` | refresh |
| `1`-`6` | switch among the shown tabs in order (all on: Quotas, Orphans, Trends, Policies, Quota Policies, Audit). Up to v0.7.0, `5` was Audit and Quota Policies had no number |
| `/` | focus the search on Quotas, the action filter on Audit |
| `?` | shortcut list |
| `Esc` | close the list; cancel a delete confirmation or preview |
| `←` `→`, `Home`, `End` | move on the tab bar |

Clearing **Single-key shortcuts** in the header turns the single-key shortcuts off. They do nothing while you type, or while the sign-in dialog or a delete confirmation is open.

### Accessibility

- Skip link, arrow-key tabs, sortable headers, expand buttons and focusable file lists. A refresh does not move focus, and focus is never put on the delete-confirm button.
- Screen-reader names, states and error announcements, status also written as text, and `prefers-reduced-motion` support.
- Known limits (no conformance claim): not tried with a real screen reader, wide tables scroll sideways on narrow screens, some information is only in mouse tooltips. Per the release notes the dashboard was checked only with headless Chromium and stubbed or fake data, not with other browsers.

## REST API

| Endpoint | Method | Description |
|---|---|---|
| `/api/status` | GET | Disk and quota summary |
| `/api/quotas` | GET | Quota list with PV/PVC info, apply status and failure reason |
| `/api/quota-reasons` | GET | Explanation and next step per failure reason (English and Korean) |
| `/api/config` | GET | Enabled feature flags |
| `/api/files?path=...` | GET | Directory contents |
| `/api/audit` | GET | Audit log (filters `limit`, `action`, `fails_only`, `pv`, `namespace`, `path`, `start_time`, `end_time`) |
| `/api/orphans` | GET | Orphan list and cleanup settings |
| `/api/orphans/scan` | POST | Scan now |
| `/api/orphans/cleanup` | POST | Clean up every orphan past its grace period (`dryRun` in body, dry-run by default) |
| `/api/orphans/delete` | POST | Delete a single orphan (Live mode only) |
| `/api/orphans/delete-listed` | POST | Delete only the listed orphans |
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

A `GET` with `Accept-Encoding: gzip` gets answers of 1 KiB or more gzipped (`Vary: Accept-Encoding`; `HEAD` and `POST` are not compressed). If a reverse proxy in front signs users in with a cookie, other sites' requests could measure compressed answer sizes, so have the proxy remove `Accept-Encoding`.

## Endpoint Behavior Details

Based on `internal/ui` in v0.7.1. All responses are JSON, and errors take the form `{"error": "..."}`. Scripts should check the status code: since v0.7.1 a failed read answers 500, not an empty success.

| Endpoint | Behavior |
|---|---|
| `/api/status` | 500 if the export cannot be listed. With unreadable limits it answers 200 with `quotaReportAvailable: false` and `null` totals; with unreadable PVs, `pvKnown: false` |
| `/api/quotas` | 500 if the listing fails. With unreadable PVs it answers 200 with rows marked `pvKnown: false`, and the header `X-NFS-Quota-PV-Known: false` |
| `/api/files` | `path` is required (400 otherwise). Both the path and its symlink-resolved target must stay inside the export base directory, otherwise 403 |
| `/api/audit` | `limit` defaults to 100, capped at 1000, keeping the most recent matches. Times are RFC3339. Unparsed lines are counted in `skipped` |
| `/api/history` | `path` is required. Use `period=24h` (default), `7d` or `30d`, or RFC3339 `start` and `end` together (400 if only one is given or `start` is not before `end`) |
| `/api/history/stats` | Entry count, path count, and oldest/newest snapshot times, without a path |
| `/api/config` | `auditEnabled`, `cleanupEnabled`, `historyEnabled`, `policyEnabled`, `quotaPolicyEnabled` |
| `/api/policies`, `/api/violations`, `/api/quota-policies` | 500 when the PVs, LimitRanges, ResourceQuotas, namespaces or `QuotaPolicy` objects cannot be read |
| `/api/orphans`, `/api/orphans/scan` | 500 when the scan fails. `scan` is POST only (405 otherwise) |
| `/api/orphans/cleanup` | POST only. Body `{"dryRun": true}` (or `dry_run`), dry-run when omitted (400 with no body, 413 above 64 KiB). Responds with `scanned`, `orphaned`, `eligible`, `skipped`, `cleaned`; orphans in their grace period are `skipped`. `dryRun: false` gets 403 when auto-cleanup is off or in dry-run, 409 on standby, 500 if the scan fails |
| `/api/orphans/delete` | POST only. Body `{"path": "..."}`. 403 if auto-cleanup is off, in dry-run, or in the grace period, 409 on standby, 404 if the path is not in the current orphan list, 500 if the scan fails |
| `/api/orphans/delete-listed` | POST only. Body `dryRun` (default true), `requestId` (16-64 chars of `A-Z a-z 0-9 _ -`, required), `paths` (at most 10000, 4096 bytes each). Per-path `code`: `deleted`, `would_delete`, `not_found`, `grace_period`, `failed`. A repeat of a `requestId` gets the first answer; a different content gets 422, the concurrency limits 429, too many paths or too large a body 413. Same 403/409 conditions as cleanup |

- An older agent without `delete-listed` answers it with the dashboard page (200) and deletes nothing. The `requestId` record is in memory only, so it does not apply across restarts or replicas.
- Orphan deletions done from the UI are recorded as `CLEANUP` entries when the audit log is on; when the project mapping is removed with it, a `DELETE` (`orphan_removed`) entry is written too.
- Every `/api/*` path goes through the auth middleware. With a token set, a missing `Bearer ` scheme or wrong value gets `401` (`WWW-Authenticate: Bearer`); without one, requests pass.
- The UI server uses a 10s read, 5s header-read, 30s write and 120s idle timeout. Only `delete-listed` extends the write deadline, up to 10 minutes.
