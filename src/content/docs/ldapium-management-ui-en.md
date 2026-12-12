---
title: Management UI and HTTP API
description: Management UI screens and auth modes, environment variables and ui.* Helm values, /api endpoints, cursor pagination, error envelope, ETag/If-Match, Idempotency-Key, CORS, /metrics, app SSO permission profiles and UI-managed backups.
project: ldapium
path: ldapium/management-ui
order: 1707
lastModified: 2026-12-11
---

# Management UI and HTTP API

> Based on ldapium v0.3.2 (released 2026-11-13, OpenLDAP 2.6.16) · checked 2026-12-11

The management UI (`ghcr.io/dasomel/ldapium-ui`) is an optional component that bundles a Go backend and a React frontend into one binary. It has no user database of its own; every directory operation goes over LDAP. The same backend serves the web console's `/api` JSON API to scripts and agents. The source documents are `ui/README.md`, `docs/api.md` and `docs/ui-operations.md` in the repository, and the OpenAPI 3.1 spec is available from a running server at `GET /api/v1/openapi.json`.

## Screens

| Path | Screen | Contents |
|---|---|---|
| `/login` | Login | LDAP bind or Keycloak SSO |
| `/tree` | DIT tree | Lazy-loaded tree with attribute view and entry move (ModifyDN). `/` redirects here |
| `/users` | Users | Create, edit, delete, lock/unlock, set password (omit it for a server-generated initial password), organization metadata (`department`, `organization`, `organizationalUnit`), list backed by the server cursor |
| `/groups` | Groups | Create, edit, delete `groupOfNames`; add/remove members |
| `/change-password` | Change my password | RFC 3062 Password Modify. In SSO mode, a reset by the service account |
| `/history` | Activity history | Operator activity from `cn=accesslog`, actor/op filters, cursor paging |
| `/health` | Health | From `cn=Monitor`: connections, per-operation counters, threads, LMDB page usage, replication CSN, recent accesslog, last backup |
| `/server-settings` | Server settings | Declared deployment metadata such as OpenLDAP version, hash scheme, modules/overlays |
| `/backups` | Backups | UI-managed backups (opt-in, see below) |
| `/applications` | App SSO permissions | Application permission profiles (opt-in, see below) |
| `/api-docs` | API docs | Built-in OpenAPI docs |

The UI text exists in Korean and English (`lib/i18n/ko.ts`, `en.ts`). A schema editor, an ACL editor, replication management and self-service password recovery without login are stated as out of scope.

Because `groupOfNames` needs at least one `member`, a new group is created with the creator's DN as its first member. Add the real members, then remove yourself if needed.

### ACLs needed for the health and history screens

The default ACLs on `cn=Monitor` and `cn=accesslog` let only their own dedicated bind identities read them (`by * none`), so even the directory admin cannot read them.

- Without access, the Health screen shows nothing (`cn=Monitor` answers `32 No such object`).
- The History screen, `GET /api/audit/actions` and the recent-log part of `GET /api/monitor` return 403 for every identity.

To give read access to the admin DN (LDAP mode) or the SSO service account, look up the monitor/accesslog database numbers in `cn=config` first, then add `by dn.exact="<DN>" read` to `olcAccess`. The numbers depend on which databases are enabled, so do not assume fixed values. For History to show write operations, accesslog must also log writes; with `ui.enabled=true` the chart changes the `audit.accessLog.ops` default to `writes reads bind`.

## Auth modes

The two modes are mutually exclusive and are chosen at startup by `SSO_ENABLED`. If one provider goes down, the UI does not fall back to the other.

**LDAP login (default)**: the UI does a real LDAP bind with the credentials entered, keeps that connection on the server for the session, and runs every later operation on it. Directory ACLs decide permissions. The login identifier is a full DN or a uid. A uid is resolved to a DN by an anonymous search with `LDAP_USER_SEARCH_FILTER`, so to avoid anonymous search, leave the filter empty and use full-DN login only. The browser holds only a signed session ID cookie (`ldapium_session`, HttpOnly), and the session expires after `SESSION_TTL` of inactivity (extended on each request).

**Keycloak SSO**: uses OIDC authorization code + PKCE (S256), a one-time state and an ID token nonce, and binds the login to the browser that started it with a one-time cookie set by `/api/sso/start`. The Keycloak subject must have `SSO_ADMIN_ROLE` (default `ldap-admin`) in the `roles` claim or `realm_access.roles`, and `preferred_username` must resolve to exactly one `uid` under `LDAP_USER_SEARCH_BASE`. LDAP operations bind as `LDAP_SERVICE_ACCOUNT_DN`, so every SSO user shares the service account's permissions. If Keycloak advertises `end_session_endpoint`, logout sends an RP-initiated logout.

`GET /api/health/ldap` is an unauthenticated endpoint that reports only whether LDAP is reachable, as `{"reachable": true|false}` (200/503). The pod's readiness probe uses `/api/auth/config`, which does not touch LDAP.

**Login and password-change throttling**: failed `POST /api/login` calls are counted per client IP, and failed password changes per session plus target DN; over the limit the UI returns 429 with `Retry-After`. Both are per-pod in-memory state, so with several replicas the ppolicy lockout is the final defence. The client IP is decided by `UI_TRUSTED_PROXIES`.

| Value | Behaviour |
|---|---|
| `private` (default) | Trusts loopback, link-local and private-network hops (in-cluster ingress) |
| CIDR list | Trusts only hops in the list. It is not a superset of `private`, so list every proxy CIDR |
| `none` | Ignores `X-Forwarded-For` and uses the TCP peer (only when there is no proxy) |

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `LDAP_URL` | required | `ldap://` or `ldaps://` |
| `LDAP_BASE_DN` | required | Base for tree and list searches |
| `LDAP_USER_SEARCH_BASE` / `LDAP_GROUP_SEARCH_BASE` | `LDAP_BASE_DN` | |
| `LDAP_USER_CREATE_BASE` / `LDAP_GROUP_CREATE_BASE` | `LDAP_BASE_DN` | Where new users and groups are created |
| `LDAP_USER_SEARCH_FILTER` | unset | A filter with one `%s`. Unset means full-DN login only |
| `LDAP_START_TLS` / `LDAP_TLS_CA_CERT` / `LDAP_TLS_INSECURE_SKIP_VERIFY` | `false` / system trust store / `false` | |
| `SESSION_SECRET` / `SESSION_SECRET_FILE` | generated | At least 32 bytes. Order: `_FILE`, value, generated value |
| `SESSION_SECRET_STORE` | `/var/lib/ldapium/secrets/session-secret` | Where a generated secret is kept. Refuses to start unless the directory is 0700 and the file 0600 |
| `SESSION_TTL` / `COOKIE_SECURE` | `30m` / `true` | |
| `LISTEN_ADDR` | `:8080` | |
| `APP_VERSION` | `development` | Shown in `/api/v1/meta` and on the server settings screen |
| `OPENLDAP_VERSION`, `OPENLDAP_PASSWORD_HASH`, `OPENLDAP_UNIQUE_ATTRIBUTES`, `OPENLDAP_MODULES`, `OPENLDAP_OVERLAYS`, `OPENLDAP_PASSWORD_POLICY_ENABLED` | unset (the last is `true`) | Declared metadata shown on the server settings screen; a UI session cannot read `cn=config`. The version reads the Root DSE first |
| `UI_LOGIN_FAILURE_LIMIT` / `_WINDOW` | `10` / `1m` | `0` disables |
| `UI_LOGIN_LIMITER_MAX_ENTRIES` | `10000` | Cap on tracked IPs (IPv6 per /64) |
| `UI_PASSWORD_CHANGE_FAILURE_LIMIT` / `_WINDOW` / `_LIMITER_MAX_ENTRIES` | `10` / `1m` / `10000` | |
| `UI_TRUSTED_PROXIES` | `private` | See the table above |
| `UI_BASE_PATH` | empty | Context path under a shared ingress (e.g. `/ldapium`). The backend handles the prefix itself, so the proxy forwards the path unchanged. Cookies are scoped to this path and the SSO redirect URI includes the prefix |
| `UI_IDEMPOTENCY_ENABLED` / `UI_IDEMPOTENCY_TTL` / `UI_IDEMPOTENCY_KEY_FILE` | `false` / `24h` / unset | See "Idempotency-Key" below |
| `METRICS_ADDR` | empty | Separate metrics listener. Must differ from `LISTEN_ADDR` |
| `CORS_ALLOWED_ORIGINS` | empty | Read-only CORS |
| `SSO_ENABLED`, `SSO_ISSUER_URL`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`, `SSO_ADMIN_ROLE`, `SSO_CALLBACK_ORIGINS` | SSO off | `SSO_CALLBACK_ORIGINS` are exact origins without a path |
| `LDAP_SERVICE_ACCOUNT_DN` / `_PASSWORD` | required with SSO | A UI-only LDAP service account. The project does not create it |

`MACHINE_*` variables are in [Machine Bearer Authentication](/oss/en/ldapium/machine-auth); backup, app profile and Keycloak admin variables are in the sections below.

## Helm values (`ui.*`)

| Value | Default | Description |
|---|---|---|
| `ui.enabled` / `ui.replicaCount` | `false` / `1` | |
| `ui.image.repository` / `tag` | `ghcr.io/dasomel/ldapium-ui` / `""` | An empty tag means the chart version |
| `ui.service.type` / `port` | `ClusterIP` / `8080` | |
| `ui.basePath` | `""` | `UI_BASE_PATH`. Probe paths move to `<basePath>/api/auth/config` too |
| `ui.ldap.url` / `baseDN` | this release's server Service / `ldap.rootDN` | With `tls.enabled` the default URL is `ldaps://` |
| `ui.ldap.userSearchBase` / `groupSearchBase` / `userCreateBase` / `groupCreateBase` | `""` | |
| `ui.ldap.userSearchFilter` | `(uid=%s)` | Empty means full-DN login |
| `ui.ldap.startTLS` / `tlsCACert` / `tlsInsecureSkipVerify` | `false` / `""` / `false` | |
| `ui.session.existingSecret` / `existingSecretKey` / `secret` | `""` / `session-secret` / `""` | A live install generates 48 bytes once and reuses them via `lookup`; offline rendering must set one |
| `ui.session.ttl` / `cookieSecure` | `30m` / `true` | |
| `ui.session.loginFailureLimit` / `loginFailureWindow` | `10` / `1m` | |
| `ui.session.passwordChangeFailureLimit` / `passwordChangeFailureWindow` | `10` / `1m` | |
| `ui.trustedProxies` | `private` | For several CIDRs a values file is recommended because of the `--set` comma problem |
| `ui.idempotency.enabled` | `false` | Turns the env on only with 1 replica, and uses `strategy: Recreate` |
| `ui.cors.allowedOrigins` | `[]` | |
| `ui.metrics.enabled` / `port` | `false` / `9331` | A separate `<release>-ldapium-ui-metrics` Service. Port `8080` fails to render |
| `ui.metrics.networkPolicy.from` | `[]` | Required when `ui.metrics.enabled` |
| `ui.metrics.serviceMonitor.enabled` / `ui.metrics.podMonitor.enabled` | `false` | Each with `interval` `30s`, `scrapeTimeout` `10s` |
| `ui.networkPolicy.httpFrom` | `[]` | Peers allowed on the HTTP port when a UI NetworkPolicy exists. Empty means any source |
| `ui.sso.enabled` / `issuerURL` / `clientID` / `adminRole` | `false` / example URL / `""` / `ldap-admin` | |
| `ui.sso.existingSecret` / `existingSecretKey` / `callbackOrigins` | `""` / `oidc-client-secret` / `[]` | Required with SSO |
| `ui.ldapServiceAccount.existingSecret` / `dnKey` / `passwordKey` | `""` / `ldap-service-account-dn` / `ldap-service-account-password` | Required with SSO |
| `ui.ingress.enabled` / `className` / `annotations` / `hosts` / `tls` | `false` etc. | Standard `networking.k8s.io/v1` Ingress |
| `ui.backups.*`, `ui.applicationProfiles.*`, `ui.keycloakAdmin.*` | all off | See the sections below |
| `ui.machineAuth.*` | off | [Machine Bearer Authentication](/oss/en/ldapium/machine-auth) |

## HTTP API

### Endpoints

Public: `GET /api/v1/meta`, `GET /api/v1/openapi.json`, `GET /api/auth/config`, `GET /api/health/ldap`, `POST /api/login`, `POST /api/logout`, `GET /api/sso/start`, `GET /api/sso/callback`, and the AI summary index `GET /llms.txt`. Everything else needs a session.

| Group | Endpoints |
|---|---|
| Discovery | `GET /api/v1/meta` (`name`, `apiVersion`, `version`, `authMode`, `openapi`), `GET /api/v1/openapi.json`, `GET /api/auth/config`, `GET /api/health/ldap` |
| Auth | `POST /api/login`, `POST /api/logout`, `GET /api/me`, `GET /api/sso/start`, `GET /api/sso/callback` |
| Server | `GET /api/server-settings`, `GET /api/monitor`, `GET /api/audit/actions` |
| Directory | `GET /api/tree`, `GET /api/entry`, `POST /api/entry/move`, `GET /api/password-policies` |
| Users | `GET`/`POST`/`PUT`/`PATCH`/`DELETE /api/users`, `POST /api/users/password`, `POST /api/users/lock`, `POST /api/users/unlock` |
| Groups | `GET`/`POST`/`PUT`/`PATCH`/`DELETE /api/groups`, `POST`/`DELETE /api/groups/members` |
| App profiles (admin DN) | `GET /api/v1/application-profile-types`, `GET /api/v1/applications`, integration methods, profiles, Keycloak roles, status and validation, config export, mapping preview |
| Backups (admin DN) | `GET /api/v1/backups`, `PUT /api/v1/backups/policies`, `PUT /api/v1/backups/connections`, `DELETE /api/v1/backups/connections/{id}`, `POST /api/v1/backups/jobs/{kind}`, `GET /api/v1/backups/jobs`, `GET /api/v1/backups/jobs/{id}`, `POST /api/v1/backups/jobs/{id}/cancel` |

If `authMode` in `GET /api/v1/meta` is `ldap`, scripted login works; if it is `sso`, only browser login does. HEAD works on every path with a GET handler, and OPTIONS returns 204 with `Allow`. Unknown `/api` paths return 404 and disallowed methods 405.

```bash
BASE=http://localhost:8080
LOGIN=$(umask 077; mktemp)
printf '{"identity":"cn=admin,dc=example,dc=org","password":%s}' \
  "$(printf %s "$LDAP_ADMIN_PASSWORD" | jq -Rs .)" > "$LOGIN"
curl -sS -c jar.txt -H 'Content-Type: application/json' -d @"$LOGIN" "$BASE/api/login"
rm -f "$LOGIN"
curl -sS -b jar.txt "$BASE/api/users?limit=50"
curl -sS -b jar.txt -c jar.txt -X POST "$BASE/api/logout"
```

A password written directly in a `-d` argument is visible in `ps`, so read it from a 0600 file.

### Safety rules

- `userPassword` never appears in any response, hashes included.
- If `password` is omitted from `POST /api/users/password`, the server returns a generated `generatedPassword` once.
- Write Origin gate: if a state-changing request carries an `Origin` header, it must equal the server's own origin, otherwise 403 `origin_mismatch`. curl and script requests without `Origin` are unaffected, and the gate cannot be turned off. A reverse proxy must pass `Host` through unchanged and add `X-Forwarded-Proto: https` when it terminates TLS.
- 4xx messages carry no DN or raw LDAP diagnostics, and 5xx messages are fixed per code.

### List cursor pagination

Called without parameters, `GET /api/users` and `GET /api/groups` return the old shape (`truncated`, up to 5000 entries). Sending any of `limit`, `cursor`, `q` or `sort` switches to cursor mode.

| Parameter | Meaning |
|---|---|
| `limit` | 1-200, default 50 |
| `cursor` | `nextCursor` from the previous response. Bound to the login session, resource and `q` |
| `q` | Substring of up to 64 characters (users: `uid`, `cn`, `mail`, `displayName`; groups: `cn`, `description`) |
| `sort` | Default key only (users `uid`, groups `cn`) |

Decide whether to continue only from `hasMore`. Each request is limited to 100000 candidates and a 30-second deadline, and a non-admin identity gets 422 `size_limit_exceeded` when candidates exceed `olcSizeLimit` (10000). Narrow with `q` then, or turn on `ldap.limits.pagedTotal` from the [Configuration Reference](/oss/en/ldapium/configuration). A non-admin identity needs read access to `entryUUID` (and `entryCSN` for ETags) on the listed entries.

### Error envelope

Every `/api` error is JSON with five keys: `error`, `message` (deprecated copy), `code`, `requestId` (same as `X-Request-Id`) and `retryable`. `code` is a closed, append-only set; 429 and transient 503 responses with `retryable` set to `true` carry `Retry-After`. Typical codes:

| Status | Example `code` |
|---|---|
| 400 | `invalid_request`, `cursor_invalid`, `current_password_rejected` |
| 401 | `invalid_credentials`, `unauthenticated`, `session_expired`, `token_invalid`, `token_expired` |
| 403 | `forbidden`, `admin_required`, `origin_mismatch`, `scope_denied` |
| 404 / 405 | `not_found`, `feature_disabled`, `job_not_found` / `method_not_allowed` |
| 409 / 412 / 428 | `conflict`, `already_exists`, `backup_busy`, `idempotency_key_conflict` / `revision_conflict` / `if_match_required`, `idempotency_key_required` |
| 415 / 422 | `unsupported_media_type` / `validation_failed`, `size_limit_exceeded`, `scan_limit_exceeded`, `idempotency_key_reused`, `idempotency_unsupported` |
| 429 | `login_rate_limited`, `password_change_rate_limited`, `machine_rate_limited` |
| 500 / 502 / 503 | `internal`, `partial_failure` / `upstream_failed` / `unavailable`, `scan_timeout`, `keycloak_disabled`, `idempotency_capacity`, `persistence_unavailable` |

`partial_failure` appears only when a user created together with a password did not finish the password step, and as an exception it also carries `state` (`partial`, `unknown`, `identity_changed`) and `dn`. If the password step fails, the backend checks that the entry was created by that request and rolls it back with a conditional delete; if the rollback succeeds, it returns an ordinary error.

### ETag / If-Match

The `etag` of user and group list items and the `ETag` header of `GET /api/entry` are the entry's `entryCSN`. When `If-Match` is sent with `PUT`/`PATCH`/`DELETE` (users and groups), lock/unlock, group member changes or `POST /api/entry/move`, the directory evaluates the condition inside the write using the LDAP Assertion Control (RFC 4528), so of concurrent writes with the same ETag only one succeeds and the rest get 412. Without the header, or with `*`, writes apply unconditionally as before. `POST /api/users/password` does not take `If-Match`.

Limits: values the directory changes without a CSN, such as `memberOf` or refint cleanup, are not reflected in the ETag, and with multi-provider the condition is evaluated only on the node that receives the write. Route writes to a single node when you need an exact guarantee.

Profiles, integration methods and backup settings use the integer `revision` in quotes as their ETag, and `If-Match: "0"` when creating.

**PUT and PATCH**: `PUT /api/users` deletes optional fields missing from the body (`givenName`, `mail`, `department`, `organization`, `organizationalUnit`), and `PUT /api/groups` deletes an omitted `description`. To change only some fields, use JSON Merge Patch (`PATCH`): a missing key keeps the value, a string sets it, `null` deletes it.

### Idempotency-Key

An optional header that stops a retry after a lost response from running twice. It applies to user, group and member writes, passwords, lock/unlock, `entry/move` and backup starts.

- Keys are 16-128 characters of `[A-Za-z0-9._~:-]`, scoped to (requesting identity, key).
- The same key with the same request replays the first response with `Idempotent-Replayed: true`; the same key on a different request returns 422, and 409 while in progress.
- The store is process memory (default TTL 24h, 1m-7d, 10000 entries in total and 1000 per identity), so it does not survive restarts or span replicas. It therefore works only when `UI_IDEMPOTENCY_ENABLED` is on; when off, keyed writes are rejected with 422 `idempotency_unsupported`. Check `idempotencyEnabled` in `GET /api/server-settings`.
- As an exception, backup start keys are kept in the persistent job record and need `UI_IDEMPOTENCY_KEY_FILE` (the chart uses `.idempotency/key` on the backup PVC).

### CORS and /metrics

- `CORS_ALLOWED_ORIGINS` is read-only. It allows only `GET`/`HEAD` responses, with credentials, to the listed origins; writes are never opened through CORS. Entries with `*`, `null`, a path, userinfo or non-ASCII characters refuse to start, and the session cookie stays `SameSite=Lax`, so this is for other origins on the same site.
- With `METRICS_ADDR` set, a separate listener serves only `GET /metrics`. It has no authentication, so protect it with a NetworkPolicy. `/metrics` on the public port returns a 404 JSON. The metrics are `ldapium_ui_http_requests_total`, `ldapium_ui_http_request_duration_seconds`, `ldapium_ui_http_requests_in_flight`, `ldapium_ui_api_errors_total`, `ldapium_ui_login_failures_total`, `ldapium_ui_ldap_operations_total`, `ldapium_ui_ldap_operation_duration_seconds`, `ldapium_ui_sessions_active`, the machine token revocation metrics, and the Go and process collectors. Labels are a closed set and never include users, DNs, IPs or raw paths.

### Limits

| Item | Value |
|---|---|
| `GET /api/audit/actions` | `limit` 1-200 (default 50); `before` takes `nextBefore` from the previous response |
| Request bodies | profiles 64KiB, methods/connections 32KiB, policies, role operations and previews 16KiB, keyed writes 64KiB |
| Mapping preview | at most 100 `claim_values` |

## App SSO permission profiles (opt-in)

The App SSO permissions screen registers applications and their mapping from OIDC claims to app-specific roles. Keycloak is the source of truth for roles; a saved profile is only `configured` and does not change Keycloak, app ACLs or LDAP membership.

- Environment: `APP_PROFILES_PATH` (a JSON file on persistent storage), `APP_PROFILES_ADMIN_DNS` (`;`-separated exact session DNs allowed in; none by default)
- The store is single-process only, up to 1000 profiles and 4 MiB. Writes go to a temp file followed by an atomic rename.
- Chart: `ui.applicationProfiles.enabled`, `existingClaim` (a PVC writable by uid/gid 65532), `adminDNs`. When on, it forces 1 replica and Recreate.
- Keycloak read-through (optional): `KEYCLOAK_ADMIN_URL` (HTTPS), `KEYCLOAK_ADMIN_REALM`, `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET`, `KEYCLOAK_OBSERVE_CLIENTS`. In the chart this is `ui.keycloakAdmin.*`; `delegateClients` needs `isolatedRealm=true`, and `managedGroupIDs` limits which group role changes are allowed. It uses a dedicated isolated realm and service account, never the master realm.
- Config export is a review artifact and does not apply app permissions automatically.

## UI-managed backups (opt-in)

The Backups screen runs data and log backups separately, by hand or on a schedule from a policy (interval in minutes, retention in days and count, targets). The schedule is an interval measured from completion, not a wall-clock cron. It runs independently of the Helm `backup` CronJob, so pick a single scheduler.

- Targets: local, S3 (including compatible endpoints), FTP/FTPS, SFTP. Targets an operator registers through rclone are read-only; connections added in the UI get write-only credentials. Cleartext FTP needs explicit permission and SFTP needs `known_hosts`.
- Runtime image: the default distroless image has no Python or rclone, so use an image built with `docker build --target backup-runtime -f ui/Dockerfile ui`.
- Environment: `BACKUP_OPERATOR_CONFIG`, `BACKUP_POLICY_PATH`, `BACKUP_WORKER_PATH`, `BACKUP_PYTHON`, `BACKUP_ADMIN_DNS`, `BACKUP_JOB_TIMEOUT_DATA` / `_LOGS` (1m-24h, default 2h)
- Chart: `ui.backups.enabled`, `runtimeConfirmed: true` (Helm cannot inspect the image contents, so the operator confirms it), `existingClaim` (`/var/lib/ldapium-backups`), `existingSecret` (read-only at `/etc/ldapium-backup`), `adminDNs`, `jobTimeout.data`/`logs`, optional `logExistingClaim` (`/var/log/ldapium-backup`, logs only, never the live MDB). It forces 1 replica and Recreate.
- Jobs: a start returns 202 with `Location`; only one runs at a time (a second gets 409 `backup_busy`); cancel sends SIGTERM to the worker process group, then SIGKILL after 10 seconds. Records are kept in `backup-jobs.json` (up to 200 entries and 90 days).
- Every archive has SHA256 metadata, and data backups also keep a `manifest-*.sha256` for the existing offline restore script. Remote targets are downloaded again and compared after upload before the completion marker is written.
- There is no HTTP endpoint for downloading backup files. The policy file (0600) holds connection credentials entered in the UI without encryption, so volume encryption is needed.
