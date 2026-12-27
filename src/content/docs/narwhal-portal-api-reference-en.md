---
title: API Reference
description: Methods, required roles, main parameters and response rules for the 89 Narwhal Portal server routes under src/app/api.
project: Narwhal Portal
path: narwhal-portal/api-reference
order: 1205
lastModified: 2026-12-28
---

# API Reference

> Based on Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal repo portal/) · checked 2026-12-28

All portal data goes through the Next.js server routes under `portal/src/app/api/`. At v1.2.2 there are 89 route files. This page lists each route's methods and the role the server checks, taken directly from the code. It is an internal API called with the browser session cookie and has no version prefix (such as `/v1`).

## Common rules

- **Authentication**: without a NextAuth session (Keycloak OIDC) a route returns 401. The exceptions are the health probes (`/api/health/live`, `/api/health/ready`), `/api/auth/*`, and `/api/events/ingest`, which authenticates with the `X-Ingest-Secret` header.
- **Role gates**: `requireRole(...)` returns 403 when the caller's role is not allowed. Gates that do not include `guest` check the effective scope first, so a non-admin with neither a team mapping nor a namespace ownership label gets a 403 `{ "error": "Forbidden", "code": "ACCESS_NOT_GRANTED" }` (see "Access Control & Multi-Cluster").
- **Scope filtering**: "scope" in the tables marks routes protected by `requireEffectiveScope`/`requireSessionAccess` instead of a role. They filter results to the namespaces and ArgoCD projects the caller may see, and answer 404 for an out-of-scope app name so its existence is not revealed (`/api/catalog/[name]` and others).
- **Multi-cluster**: routes that take `?cluster_id=` use the default (primary) cluster when it is absent. A malformed or unregistered id is 400; a cluster without configured credentials is 503.
- **Failure reporting**: when an upstream (ArgoCD, Prometheus, Loki, Keycloak and others) cannot be read, routes return 503 with `{ error, reason }` or an `unavailable`/`partial`/`null` state rather than an empty list, zero or sample values (partial responses are not cached). Exceptions: `/api/traces` returns 200 with an empty array when Tempo answers with an error status, and `/api/governance/dora` returns 200 with zero counts when the aggregation throws. Credential file problems are also 503 `{ error, reason }`, and when the namespace list cannot be read, namespace-filtered APIs return 503 `namespaces_unread` to restricted users who can still get in (`/api/hero`, `/api/my-apps` and `/api/status` answer and mark what was not read).
- **Change records**: mutations such as Sync, Rollback and namespace requests emit operation events (started/completed/failed) that appear in the live feed.

## Platform status and health

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/health/live` | GET | none | Liveness. Checks only the process, no external dependencies |
| `/api/health/ready` | GET | none | Readiness. Config validation and a Valkey ping; 503 when not ready |
| `/api/health/status` | GET | cluster-admin | Config validation (`missingRequired`/`missingOptional`) and dependency connectivity diagnostics |
| `/api/health/dependencies` | GET | cluster-admin | Dependency health contract (up to 6 probes) and live event pipeline metrics |
| `/api/health/summary` | GET | every signed-in role (including guest) | Summary for the header status indicator |
| `/api/status` | GET | scope | Platform component status and impact (the `/status` screen). `nodes: null` when nodes cannot be read |
| `/api/hero` | GET | scope | Dashboard top summary. Unread sources are listed in `unavailable`; node and pod counts can be `null` |
| `/api/cluster` | GET | cluster-admin, developer, viewer | Node, control-plane and namespace inventory. `cluster_id`. Unread counts are `null` and listed in `unavailable`. Without full scope, `nodes` and `controlPlane` are empty and namespaces are filtered to the scope |
| `/api/metrics` | GET | cluster-admin, developer, viewer | Cluster- and node-level CPU/memory aggregates. `nodeMetrics: null` and `role: null` when unread |
| `/api/metrics/range` | GET | cluster-admin, developer, viewer | Time series. `metric` (default `cpu`, allowlist only), `minutes` (default 60, max 1440), `node`. 503 when the source cannot be read |
| `/api/tools` | GET | scope | Platform tool list based on role and group attributes |
| `/api/tools/health` | GET | scope | Tool endpoint reachability (no retry) |

## Applications and GitOps

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/argocd` | GET | scope | ArgoCD application status. Counts are `null` on failure |
| `/api/argocd/sync` | POST | cluster-admin, developer | Requests a sync, then re-reads the app and checks `operationState.phase` |
| `/api/catalog` | GET | scope | Service catalog, filtered to the caller's scope |
| `/api/catalog/[name]` | GET | scope | Service detail. 503 when ArgoCD is down, 404 when out of scope; includes `alertsState` |
| `/api/catalog/[name]/sync` | POST | cluster-admin, developer | Syncs a service. A developer needs an allowed project and an owned namespace |
| `/api/catalog/[name]/rollback` | POST | cluster-admin | Rolls back to a previous revision and re-checks the result; returns `outcome: "rejected"`, `code: "auto_sync_enabled"` for automated-sync apps |
| `/api/my-apps` | GET | scope | Apps in my team's scope and the resolved `scope.namespaces`. Unread sources are listed in `unavailable` |
| `/api/domain/services` | GET | scope | Service/Application domain objects (shared envelope) |
| `/api/templates` | GET | scope | Scaffolding templates (`nextjs-web`, `api-service`, `cronjob`) |
| `/api/templates` | POST | cluster-admin, developer | Validates a provisioning request. Only `mode: "preview"` is supported; it returns a preview of the Gitea repository, ArgoCD app and namespace that would be created |
| `/api/namespaces` | GET | scope | Namespaces the caller may see. `cluster_id`. 503 on read failure |
| `/api/namespaces` | POST | cluster-admin, developer | Opens a pull request in the GitOps repository (Gitea) requesting a `dev-` prefixed namespace. A malformed `team` is 400 `Invalid team name`, duplicate is 409, Gitea not configured is 503 |

## Workloads and observability

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/pods` | GET | scope | Pod list. `namespace`, `instance` (app label) |
| `/api/pods/[namespace]/[pod]/logs` | GET | scope + cluster-admin, developer, viewer | Log tail. `tailLines` (default 200), `container`, `previous`. Asks the API server for a 4 MiB limit |
| `/api/k8s/pods` | GET | scope | Pod detail in a namespace. `namespace`, `app`, `cluster_id` |
| `/api/k8s/resource` | GET | scope | Single resource. `kind`, `name`, `namespace`, `cluster_id` |
| `/api/k8s/events` | GET | scope | Resource events. `namespace`, `name`, `cluster_id` |
| `/api/nodes/[name]` | GET | cluster-admin, developer, viewer | Node detail and audit items; returns 503 `{ error, reason }` instead of 404 on read failure, and `null` for unread items |
| `/api/architecture` | GET | scope | Workload readiness and infrastructure view. `cluster_id` |
| `/api/service-graph` | GET | cluster-admin, developer, viewer | Service graph. `window` (default `7d`), `namespace`, `minRate` |
| `/api/service-graph/[svc]` | GET | cluster-admin, developer, viewer | Single service detail. `window` |
| `/api/service-graph/stream` | GET (SSE) | cluster-admin | Live stream of Hubble Relay flows aggregated into 2-second buckets. The connection is bounded by the access-token lifetime (5 minutes when unknown) |
| `/api/traces` | GET | scope | Tempo TraceQL query. `service` is up to 128 characters starting with a letter or digit (letters, digits, `.`, `_`, `-`) |
| `/api/events` | GET | scope | Deploy and alert timeline. `since` (ISO 8601). Sends `X-Alertmanager-State` when Alertmanager is unreadable; 503 if ArgoCD is unreadable too |
| `/api/events/stream` | GET (SSE) | scope | Live event stream. Resumes with `Last-Event-ID`, `cluster_id` filter |
| `/api/events/ingest` | POST | `X-Ingest-Secret` | Event intake from external producers (see below) |
| `/api/events/ingest` | GET | session or `X-Ingest-Secret` | Intake metrics (accepted/rejected/rate_limited) |

## Alerts

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/alerts` | GET | scope | Alert list. `severity`. 503 when Alertmanager cannot be read |
| `/api/alerts/firing` | GET | cluster-admin | Firing Alertmanager alerts (including silenced/inhibited), `Cache-Control: no-store` |
| `/api/alerts/silence` | POST, DELETE | cluster-admin, developer | Creates a silence (default 60 minutes, max `ALERT_SILENCE_MAX_HOURS`) or expires one (`?id=`) |
| `/api/alerts/test` | POST | cluster-admin | Sends the test alert `NarwhalNotificationTest` (info, expires after 5 minutes) |

## Cost, governance and scorecards

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/cost` | GET | cluster-admin, developer, viewer | Cost for `scope=cluster\|namespace\|service` |
| `/api/cost/[svc]` | GET | cluster-admin, developer, viewer | Service cost and its top 5 pods |
| `/api/cost/trend` | GET | cluster-admin, developer, viewer | `scope`, `id`, `days` (max 90; above that is 400) |
| `/api/scorecards` | GET | cluster-admin, developer, viewer | Per-service score and tier. `owner`, `tier` |
| `/api/scorecards/[svc]` | GET | cluster-admin, developer, viewer | Rule evaluation detail for one service |
| `/api/scorecards/rules` | GET | cluster-admin, developer, viewer | Rule definitions (ConfigMap `narwhal-scorecard-rules`) |
| `/api/governance/scorecard` | GET | scope | Governance scorecard. Flags a project/namespace owner-team mismatch. 503 on read failure |
| `/api/governance/dora` | GET | scope | DORA metrics (deploy frequency, lead time, failure rate, MTTR) |
| `/api/governance/resources` | GET | scope | Resource usage. Against node capacity for admins, against the sum of requests in visible namespaces for others. Unmeasured figures are `null`; 503 on read failure |
| `/api/governance/distribution` | GET | cluster-admin | Workload spread recommendations across nodes (static pods and DaemonSets excluded). 503 on read failure |
| `/api/governance/rbac` | GET | cluster-admin | RBAC binding risk classification. `cluster_id` |
| `/api/governance/events` | GET | cluster-admin | Kubernetes Events as operational signals `{ items, truncated, evidenceKind, freshness }` |
| `/api/governance/audit` | GET | cluster-admin | Same data as a bare array. Deprecated since 2026-09-28 (`Deprecation`, `Link: successor-version` headers) |
| `/api/governance/audit-evidence` | GET | cluster-admin | kube-apiserver audit log from Loki (`X-Scope-OrgID: audit`). `since` (`<n>m`/`<n>h`, default 1h, max 24h), `limit` (1-1000, default 200), chunked reads for large windows, `requestURI` secret masking (`maskedFields`), `truncatedFields`/`omittedFields`, never cached |

## Security and compliance

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/security/summary` | GET | cluster-admin | Vulnerability severity summary; omits `vulnDb` when there is neither a report nor `VULN_DB_LAST_SYNC`, 503 on read failure |
| `/api/security/vulnerabilities` | GET | cluster-admin | Trivy vulnerability reports. `image`, `namespace`, `severity`; 503 on read failure |
| `/api/security/trivy-db` | GET | cluster-admin | Trivy DB status (last sync, age in days, registry path); `unknown` state with `null` counts when unreadable, never triggers an update |
| `/api/security/runtime-events` | GET | cluster-admin | Falco runtime events stored in Loki (`X-Scope-OrgID: fake`). `priority`, `sinceMinutes`, `limit`; 503 on read failure |
| `/api/compliance/summary` | GET | cluster-admin | Compliance summary |
| `/api/compliance/frameworks` | GET | cluster-admin | Frameworks from Trivy `ClusterComplianceReport`. `id` |
| `/api/compliance/config-audit` | GET | cluster-admin | ConfigAudit reports. `scope`, `namespace`, `kind`, `name` |
| `/api/compliance/rbac-audit` | GET | cluster-admin | RBAC Assessment reports. `namespace`, `name` |
| `/api/compliance/infra-audit` | GET | cluster-admin | Node Infra Assessment. `node` |
| `/api/compliance/kisa` | GET | cluster-admin | KISA security control checks |
| `/api/secrets` | GET | cluster-admin | OpenBao secret metadata (no values). Logs the reader as a structured record |
| `/api/domain/policies` | GET | scope | Policy domain objects. Violation counts include CEL policy reports and `PolicyException` (`kyverno.io`, `policies.kyverno.io`). `cluster_id` |

## Node tuning and preflights

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/nodes/[name]/tuning/approval` | POST | cluster-admin | The server resolves the tuning items and issues an invocation digest and a one-time approval (valid 2 minutes). Control-plane nodes are 403 |
| `/api/nodes/[name]/tuning/apply` | POST | cluster-admin | Runs the privileged Job with the approval envelope. `dryRun: true` returns only the planned script. Reuse is 409 `approval-replayed` (`approval-ledger-digest-mismatch` for another digest); 503 `approval-store-unavailable` when the Valkey ledger cannot be used |
| `/api/dr/restore-preflight` | POST | cluster-admin, developer | Restore preflight (see below) |
| `/api/storage/pvc-expansion-preflight` | POST | cluster-admin, developer | PVC expansion preflight (see below) |

## Settings and accounts

| Path | Method | Required role | Contents |
|---|---|---|---|
| `/api/settings/users` | GET, POST | cluster-admin | Keycloak users (with last login), user creation (`Idempotency-Key` supported, password at least 8 characters) |
| `/api/settings/users/[pk]` | PATCH | cluster-admin | Enables or disables with `is_active` |
| `/api/settings/groups` | GET, PATCH | cluster-admin | Groups, `action: add\|remove\|update-attributes` |
| `/api/settings/routes` | GET, PATCH | cluster-admin | APISIX routes, toggled with `{ id, enable }`. 503 when the list cannot be read |
| `/api/settings/certs` | GET | cluster-admin | cert-manager Certificates. `cluster_id` |
| `/api/settings/certs/renew` | POST | cluster-admin | Checks the certificate exists, then triggers renewal (duplicate requests deduplicated) |
| `/api/settings/policies` | GET | cluster-admin | Kyverno policy list (CEL `policies.kyverno.io` and legacy `kyverno.io` projected to one shape). `cluster_id` |
| `/api/settings/notification-channels` | GET, PUT | cluster-admin | Notification channel settings (returns per-key booleans, never values) |
| `/api/settings/oss-updates` | GET | cluster-admin | Declared, running and upstream versions of OSS components |
| `/api/settings/oss-updates/request` | POST | cluster-admin | Generates upgrade-request issue text (14-day dedup per component and target) |
| `/api/settings/clusters` | GET, POST, DELETE | cluster-admin | Cluster registry list, register, delete (`?id=`) |
| `/api/settings/clusters/[id]/preflight` | GET | cluster-admin | Probes the cluster with its own credentials |
| `/api/settings/role-mappings/preflight` | GET | cluster-admin | Reports `role-filter.json` namespace patterns that match nothing. 503 on read failure |
| `/api/settings/effective-permissions` | GET | signed in | Resolved chain group → role → team → namespace → ArgoCD project. 503 when namespaces cannot be read |
| `/api/domain/permissions` | GET | signed in | The same chain projected into the domain envelope. Own account only |
| `/api/domain/clusters` | GET | scope | Cluster/Fleet domain object (health, capabilities, freshness). `cluster_id` |
| `/api/onboarding/kubeconfig` | GET | scope | Downloads a kubeconfig YAML that uses the `kubectl oidc-login` exec plugin |
| `/api/auth/[...nextauth]` | GET, POST | none | NextAuth sign-in and callback |
| `/api/auth/federated-logout` | POST | none (same-origin check) | Federated logout that also ends the Keycloak session. Cross-site or cross-origin requests are 403, GET is 405 |

The `/api/domain/*` routes are a domain API pilot that can return a fixed sample response with `?fixture=true`. The shapes of the existing `/api/catalog`, `/api/cluster` and `/api/settings/policies` are unchanged.

## Event intake API (`POST /api/events/ingest`)

External producers such as Alertmanager and ArgoCD push events into the live feed through this route.

- **Authentication**: the `X-Ingest-Secret` header is compared in constant time. The producer comes from the `X-Producer-Id` (or `X-Ingest-Producer`) header or the body's source. Per-producer secrets (`LIVE_INGEST_SECRET_<PRODUCER>`) and the global secret (`LIVE_INGEST_SECRET`) are supported, each with an `_OLD` variable that keeps the previous value valid during rotation. Each variable takes comma-separated values.
- **Required fields**: `type`, `severity`, `title`, `source` (`alertmanager`, `argocd`, `kubernetes`, `manual`) and, for deduplication, either `idempotency_key` or `source_event_id`. Missing ones are 400; an already-seen key returns `duplicate: true` with the original id. A header/body producer mismatch is 403.
- **Size limits**: body 64 KB (413 above), title 256 characters, description 4096 characters, 10 links (2048 bytes in total).
- **Link host allowlist**: event links may only point at hosts in `LIVE_INGEST_LINK_HOSTS` (comma-separated). When empty, a default list such as `argocd.narwhal.local` and `alertmanager.narwhal.local` applies.
- **Rate limit**: a token bucket per producer and client IP (capacity `LIVE_INGEST_BURST_LIMIT`, default 30; refill `LIVE_INGEST_RATE_LIMIT` per second, default 10). Over the limit the route returns 429 with `Retry-After` and `X-RateLimit-Limit`.
- **Response**: `{ ok, id, producer, credential_scope }`.

## Preflight APIs

Both routes support only the default cluster today (another `cluster_id` is 403) and only namespaces the caller may see. Missing evidence is never promoted to a pass.

- **Restore preflight** `POST /api/dr/restore-preflight`: the body is `cluster_id`, `backup_id`, `source_namespace`, `target_namespace`. The tenant comes from the target namespace's `narwhal.io/team` owner label; without the label the answer is 403. v1.2.2 has no backup backend adapter, so `verdict` is always `needs-evidence` and all nine required checks come back in `missing_check_ids`. The approval and execution API exists only as a PROPOSED contract in `portal/docs/backup-restore-self-service-contract.md`.
- **PVC expansion preflight** `POST /api/storage/pvc-expansion-preflight`: the body is `cluster_id`, `namespace`, `pvc_name`, `requested_size`. It reads the PVC conditions, whether the StorageClass allows expansion, ResourceQuota headroom and the PVC `min.storage`/`max.storage` of the namespace's LimitRanges. A request above the max is `blocked` with `exceeds-limit-range-max`, below the min with `below-limit-range-min`, and the answer is `needs-evidence` instead of `allowed` when any of these could not be confirmed. `facts` carries `limit_range_max_bytes_text` and `limit_range_min_bytes_text`. PV backend limits are not read, so `allowed` means the admission-level preflight passed.

The two preflights, `/api/settings/clusters`, `/api/settings/role-mappings/preflight`, `/api/domain/clusters`/`services`/`policies`, `/api/secrets` and `POST /api/namespaces` have no screen calling them in the v1.2.2 UI; they are API-only.
