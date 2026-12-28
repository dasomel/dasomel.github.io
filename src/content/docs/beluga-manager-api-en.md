---
title: Domain API Reference
description: Endpoints of the Beluga Manager Domain API, the list envelope, pagination and error codes, the SSO change-request API, health components and the environment configuration keys.
project: Beluga
path: beluga/manager-api
order: 1514
lastModified: 2026-12-28
---

# Domain API Reference

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

`manager/packages/domain-api` is a read-focused API built on Hono and `@hono/zod-openapi`. A running server serves its OpenAPI 3.1 document at `/api/v1/openapi.json` and a docs page at `/api/v1/docs`. In the cluster it is reached at `https://manager.<baseDomain>/api/`, and in local development at `http://127.0.0.1:8787`.

## Authentication

Every path except `/api/v1/health`, `/api/v1/openapi.json` and `/api/v1/docs` needs a Keycloak access token (realm `beluga`, RS256) in the `Authorization: Bearer` header. A missing or invalid token gets 401 `UNAUTHENTICATED`, insufficient groups 403 `FORBIDDEN`, and 503 when the JWKS cannot be fetched and no decision is possible. `GET /api/v1/decisions` (when backed by the audit DB) and the SSO change-request API need the `admins` group. The one exception is `POST /api/v1/alerts/alertmanager`, which authenticates with its own Bearer token shared with Alertmanager instead of a console JWT.

## Endpoints

| Method and path | Content | Query |
|---|---|---|
| `GET /api/v1/health` | The API process's own health and optional-dependency state; does not aggregate upstream health | |
| `GET /api/v1/me` | The token's `sub`, `name` and `groups` | |
| `GET /api/v1/services`, `/services/{id}` | Unified view of the OSS services | `status`, `type`, paging |
| `GET /api/v1/pipelines`, `/pipelines/{id}` | Pipelines correlated across services | `status`, paging |
| `GET /api/v1/data-assets`, `/data-assets/{id}` | Catalog, schema, table and topic assets, with details for tables (including declared `governance` and dbt test `quality`) | `status`, `kind`, `parentId`, paging |
| `GET /api/v1/data-assets/{id}/query-context` | A table's `catalog.schema.table`, a read-only starter SQL (`SELECT * … LIMIT 20`) and SQL editor links (`sqlEditorUrl`, `sqlHistoryUrl`) | |
| `GET /api/v1/query-history` | Recent query snapshot from the configured Trino adapter | paging |
| `GET /api/v1/events` | Platform events | `severity` (`info`, `warning`, `error`), paging |
| `GET /api/v1/resources`, `/resources/{id}` | Kubernetes resources | `namespace`, `kind`, paging |
| `GET /api/v1/decisions`, `/decisions/{id}` | Diagnostic decision projections; SSO audit records when the audit DB is wired | `decision`, paging |
| `GET /api/v1/policies`, `/policies/{id}` | Policy summary projections | `role`, paging |
| `GET /api/v1/sso` | Declared GitOps SSO configuration (read-only) | |
| `GET /api/v1/sso/change-requests/contract` | Editable endpoints, available groups, current values | |
| `GET /api/v1/sso/change-requests?status=open` | Open requests (`submitted`, `pr_open`, `unknown_recovering`, `merged`), newest first, at most 20 | `status=open` required |
| `POST /api/v1/sso/change-requests` | Preview (`dryRun=true`) or submit a change of one endpoint's `allowedGroups` | `dryRun` |
| `GET /api/v1/sso/change-requests/{id}` | Current stage of one request | |
| `POST /api/v1/sso/change-requests/{id}/cancel` | Close the open PR and release the lock | |
| `GET /api/v1/alerts` | Alerts delivered by Alertmanager; firing first, newest first | `state` (`active`, `resolved`, `all`; default `all`), `severity` (`critical`, `warning`, `info`, `unknown`), paging |
| `GET /api/v1/alerts/heartbeat` | State of the last `Watchdog` delivery (`ok`, `stale`, `never`; `stale` after 1800 s) | |
| `POST /api/v1/alerts/alertmanager` | Receives Alertmanager webhook v4 (cluster-internal only) | |

Value ranges come from the schemas in the code. `status` is `healthy`, `degraded`, `stale`, `unknown` or `unavailable`; service `type` is `kafka`, `flink`, `iceberg`, `trino`, `airflow`, `superset`, `kubernetes` or `observability`; asset `kind` is `catalog`, `schema`, `table` or `topic`; resource `kind` is `Namespace`, `Workload`, `Pod`, `Service`, `Endpoint`, `Job` or `PersistentVolumeClaim`. With `parentId` only that asset's children are returned. Without it, fixtures return the full flat list, while the Lakekeeper source traverses everything only for `kind=table` or `kind=schema` and otherwise returns the catalog roots. Decision values are `NORMAL`, `COMPUTE_BOUND`, `MEMORY_BOUND`, `STORAGE_BOUND`, `NETWORK_BOUND`, `QUERY_PROBLEM`, `ESCALATE` and `ABSTAIN`; audit records are not diagnostic evaluations, so they show as `ABSTAIN`.

`query-context` does not execute SQL. Execution and authorization stay with Trino and the SQL editor; an asset that is missing or not a table returns 404, and 503 when the Trino service or the catalog cannot be read. `sqlEditorUrl` is a Superset SQL Lab link prefilled with the starter SQL that never auto-runs, and is `null` when no editor is configured. `query-history` returns 503, with no fixture, when its adapter is off. Even when on, it reads as Manager's service identity, so it normally shows only that identity's queries and is nearly empty (ADR-0012).

The last `keyMetrics` entry of a service response, `Compatibility`, is a verdict against the versions pinned in `VERSIONS.md` (`supported`, `untested`, `unsupported`, `unknown`) and never changes `status`. The cluster's Kubernetes adapter does not report versions yet, so everything but Flink is `unknown`.

### Governance and quality in table details

`governance` is **declared** data (`basis: declared`) projected from `policies/data-standards.yaml` at build time: owner, steward, classification, freshness target, retention, column descriptions and upstream/downstream lineage. None of it is measured. Tables not in the registry have no such field.

`quality` is the result of the last dbt run recorded in `iceberg.gold_shop.dbt_run_audit` (`basis: measured`) and is absent when no reader is configured. `pass` requires every expected test to be in a recent run and pass; otherwise it is `fail`, or `unknown` with a reason (`no_tests`, `no_run`, `stale_run`, `future_run`, `tests_not_run`, `unexpected_tests`, `source_unavailable`). Tests are defined for `silver_shop.orders` and `gold_shop.daily_revenue`, and a run older than 36 hours is `stale_run`.

## Alert intake

`POST /api/v1/alerts/alertmanager` compares the token in `ALERT_INTAKE_TOKEN_FILE` (Secret `alertmanager-portal-receiver`), read on every request. A request with a proxy header (`X-Forwarded-For`, `Forwarded`, `X-Real-IP`), meaning one that came through the gateway, gets 404. The body is at most 1 MiB (413) with 1–200 alerts; without a token the answer is 503 `ALERT_INTAKE_UNCONFIGURED`, and with an unusable store 503 `ALERT_STORE_UNAVAILABLE`. Occurrences are stored idempotently by `fingerprint` and start time, and `Watchdog` is recorded only as a heartbeat. Any signed-in user can read the two GET paths, and a firing alert not re-delivered for 12 hours has `stale: true`.

## List envelope and pagination

```json
{
  "data": [ ... ],
  "meta": { "total": 12, "page": 1, "pageSize": 20 },
  "warnings": [ { "code": "DEGRADED", "message": "Service 'Kafka' status is degraded", "serviceId": "svc-kafka" } ]
}
```

`page` starts at 1 and `pageSize` is 1–100 (default 20). When one upstream is slow or failing, the request does not fail as a whole; `warnings` reports the partial failure, and the key is absent when there is nothing to report. Errors have the shape `{"error": {"code", "message"}}`, and a query validation failure is 400 `VALIDATION_ERROR`.

## SSO change requests

```bash
# Preview: no Idempotency-Key needed
curl -X POST "https://manager.<baseDomain>/api/v1/sso/change-requests?dryRun=true" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"endpoint":"flink","allowedGroups":["admins","engineers","analysts"],"reason":"..."}'
# Submit: needs the baseBlobSha from the preview and a 32-char lowercase hex Idempotency-Key
```

The body accepts only `endpoint` (max 64 characters), `allowedGroups` (max 64 entries), optional `reason` (max 500 characters) and `baseBlobSha` (40 hex characters, required on submit). The preview returns `before`, `after`, `diff` and the base commit. Stages are `submitted`, `pr_open`, `unknown_recovering`, `merged`, `applied`, `rejected` and `failed`.

Checks run in this order: authentication 401 → `admins` 403 → `SSO_WRITE_ENABLED` 503 → audit DB ready 503 → body 400/422. A successful preview is 200 and a successful submit is 201. Denials of non-admin users are also written to the audit DB, at most once per 10 seconds per subject.

| Code | HTTP | Meaning |
|---|---|---|
| `CONSUMER_NOT_DEPLOYED` | 503 | The write switch is off |
| `AUDIT_UNAVAILABLE` | 503 | The audit DB is absent or not ready |
| `GIT_WRITER_UNCONFIGURED` | 503 | The GitHub App Secret is missing |
| `PATCH_REJECTED`, `NO_EFFECTIVE_CHANGE` | 422 | Patch not allowed; nothing would change |
| `STALE_BASE` | 409 | `sso.yaml` changed since the preview |
| `OPEN_REQUEST_EXISTS`, `REQUEST_IN_FLIGHT`, `REQUEST_NOT_ACTIVE` | 409 | An open request already exists; in flight; stage cannot be cancelled |
| `IDEMPOTENCY_MISMATCH` / `IDEMPOTENCY_KEY_COLLISION` | 422 / 409 | Same key used for a different request |
| `GIT_WRITE_FAILED`, `GIT_WRITE_UNKNOWN`, `GITHUB_UNAVAILABLE` | 502 | GitHub write failed, outcome unknown, GitHub unreachable |

## Health response

`GET /api/v1/health` returns `status: healthy` and the package version whenever the process can answer, and carries the last known state of optional dependencies in `components`. These values never affect liveness.

| Component | Values |
|---|---|
| `auditStore` | `ok`, `unavailable`, `unknown`, `not-configured` |
| `gitWriter`, `argocdReader` | `configured`, `unconfigured` |
| `flink`, `lakekeeper` | `stub`, `live` |
| `trinoQueryHistory` | `disabled`, `live` |
| `fixtures` | `stub`, `partial`, `live` (`live` only when every source is wired) |
| `alertIntake` | `configured`, `unconfigured` |

The web console uses these values to badge views that show fixture data.

## Environment variables

All upstream integrations are off by default, and an invalid value fails **at startup**, not per request. The keys the chart sets live in the platform chart's `manager.yaml`.

| Key | Default and constraints |
|---|---|
| `PORT` / `LISTEN_HOST` | `8787` / empty means all interfaces; `dev:api` uses `127.0.0.1` |
| `NODE_ENV` | `production` tightens the constraints below |
| `AUTH_MODE` | `oidc` (default) or `disabled`; `disabled` is refused in `production` |
| `OIDC_ISSUER` | Required for `oidc`. https, no trailing slash or query. JWKS is `issuer/protocol/openid-connect/certs` |
| `OIDC_AUDIENCE` | Default `beluga-manager` |
| `BASE_DOMAIN` | If unset, derived in production from an `OIDC_ISSUER` shaped `https://sso.<domain>/realms/<realm>`; otherwise `local.beluga.internal` |
| `SSO_SOURCE` | `github` or `file`. Required in production; defaults to `file` otherwise |
| `SSO_CONFIG_FILE` | `sso.yaml` path for the `file` source; development mode finds the repo's `gitops/values/sso.yaml` automatically |
| `SSO_WRITE_ENABLED` | Only `true` or `false`, default `false` |
| `SSO_RECONCILE_INTERVAL_MS` | Default 30000, range 5000–3600000 |
| `MANAGER_DB_HOST`, `MANAGER_DB_PORT` (5432), `MANAGER_DB_NAME`, `MANAGER_DB_USER`, `MANAGER_DB_PASSWORD_FILE`, `MANAGER_DB_SSL_CA_FILE` | No host means no audit DB. With a host, the name, password file and CA file are required, and TLS is verify-full and cannot be turned off |
| `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_FILE` | The GitHub writer is wired only when both IDs are digits and a key path is set; otherwise it is unconfigured, not an error |
| `KUBE_API_URL`, `KUBE_API_TOKEN_FILE`, `KUBE_API_CA_FILE` | Kubernetes and Argo CD reads only when all three are set. The URL must be a bare https origin |
| `BELUGA_FLINK_REST_URL` | Bare http(s) origin without path or credentials. Empty means pipeline fixtures |
| `BELUGA_FLINK_TIMEOUT_MS` / `CACHE_TTL_MS` / `SNAPSHOT_BUDGET_MS` / `MAX_CONCURRENCY` / `MAX_QUEUE` | 2000 / 5000 (min 1000) / 5000 / 8 / 64 |
| `BELUGA_FLINK_ALLOW_NO_CACHE` | Only with `true` can the cache TTL go below 1000 (including 0) |
| `BELUGA_FLINK_JOB_NAME_PREFIX` | Default `beluga-`; stripped from job names before name-convention matching |
| `BELUGA_LAKEKEEPER_ENABLED`, `BELUGA_LAKEKEEPER_BASE_URL`, `BELUGA_LAKEKEEPER_BASE_PATH` (default `/catalog`), `BELUGA_LAKEKEEPER_WAREHOUSES` | Warehouses are comma-separated `warehouse` or `catalog=warehouse`; at least one is required |
| `BELUGA_LAKEKEEPER_TOKEN_ENDPOINT` + `CLIENT_ID` + `CLIENT_SECRET`, or `BELUGA_LAKEKEEPER_TOKEN_FILE`/`TOKEN` | Client credentials and a static token are mutually exclusive |
| `BELUGA_LAKEKEEPER_NAMES_ONLY`, `BELUGA_LAKEKEEPER_CACHE_TTL_MS` | Names-only reads, cache TTL |
| `BELUGA_TRINO_ENABLED`, `BELUGA_TRINO_BASE_URL`, `BELUGA_TRINO_TOKEN_FILE`/`TOKEN`, or `BELUGA_TRINO_TOKEN_ENDPOINT` + `CLIENT_ID` + `CLIENT_SECRET`, `BELUGA_TRINO_USER` | Query history adapter. The two token methods are mutually exclusive |
| `BELUGA_TRINO_HISTORY_ACK` | Must be `shared-service-credential`: an acknowledgement that every caller sees the same history without per-caller authorization |
| `BELUGA_TRINO_HISTORY_SQL` | `literals` (default, masks SQL literals) or `none` |
| `BELUGA_UPSTREAM_TIMEOUT_MS` / `MAX_CONCURRENT` / `NEGATIVE_CACHE_TTL_MS` | Shared by Trino and Lakekeeper. Defaults 2500 / 8 / 2000 |
| `BELUGA_UPSTREAM_ALLOW_INSECURE_BEARER` | Explicitly allows sending a Bearer token over plain http |
| `BELUGA_DBT_QUALITY_ENABLED`, `BELUGA_DBT_QUALITY_BASE_URL`, `BELUGA_DBT_QUALITY_TOKEN_*`/`CLIENT_*` | dbt test results. Startup fails without the Lakekeeper source. Token settings have the same form as Trino's |
| `BELUGA_FLINK_SINK_WAREHOUSES`, `BELUGA_SINK_FRESHNESS_STALE_AFTER_MS` | With `flinkCatalog=warehouse`, shows the freshness of Flink sink tables. Threshold default 900000 (60000–86400000) |
| `BELUGA_SQL_EDITOR_URL`, `BELUGA_SQL_EDITOR_DB_ID` | An http(s) URL without credentials or fragment, and an optional positive integer. Empty means `sqlEditorUrl: null` |
| `ALERT_INTAKE_TOKEN_FILE`, `ALERT_RETENTION_DAYS` | Absolute path (empty means intake answers 503); retention days, default 30 (1–365) |

The cluster deployment sets `NODE_ENV=production`, `AUTH_MODE=oidc` and `SSO_SOURCE=github`, wires Flink (with sink freshness), Lakekeeper (names only), the audit DB, the GitHub App, the Kubernetes API and the SQL editor link, and turns on Trino query history and dbt test results through the chart values `managerQueryHistory.enabled` and `managerQualityReader.enabled` (both default `true`). Both use dedicated client-credentials identities. The alert intake token is mounted only when `observability.alertmanager.portal.enabled`. Because the in-cluster token address is http, it sets `BELUGA_UPSTREAM_ALLOW_INSECURE_BEARER=true`.
