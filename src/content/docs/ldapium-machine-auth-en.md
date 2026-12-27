---
title: Machine Bearer Authentication
description: Opt-in machine auth that calls /api with Keycloak service account tokens - 8 read scopes, 10 write operations, token validation and limits, LDAP execution identities, token revocation and emergency blocking.
project: ldapium
path: ldapium/machine-auth
order: 1708
lastModified: 2026-12-28
---

# Machine Bearer Authentication

> Based on ldapium v0.4.0 (released 2026-12-27, OpenLDAP 2.6.16) · checked 2026-12-28

By default the management UI backend accepts only session cookies. With `MACHINE_AUTH_ENABLED=true` (chart `ui.machineAuth.enabled`), it accepts a Keycloak service account access token (`client_credentials`) as `Authorization: Bearer` and runs only a fixed set of operations. When off, the `Authorization` header is ignored, no response changes, and the chart renders nothing for it. The source documents are `docs/api.md` (machine bearer auth section), `docs/machine-keycloak-client.md`, `docs/machine-ldap-account.md`, `docs/machine-write-account.md` and `docs/machine-auth-operations.md` in the repository.

## Structure

<Mermaid chart={`flowchart LR
  K["Keycloak client_credentials"] -->|"access token"| S["Service client"]
  S -->|"Authorization: Bearer"| U["ldapium-ui backend"]
  U -->|"JWKS"| K
  U -->|"bind per request"| M["Read identity M"]
  U -->|"bind per request"| W["Write identities W_data / W_lock / W_cred"]
  M --> L["OpenLDAP ACL"]
  W --> L`} />

The effective permission is **the intersection of the token's scopes and the server's per-client ceiling (`MACHINE_ALLOWED_CLIENTS`)**. Each request binds as a dedicated LDAP account and closes the connection afterwards, and LDAP ACLs enforce read-only access. Apply and verify the ACLs on every LDAP node. 0.4.0 adds the POSIX, shadow and `authzTo`/`authzFrom` attributes to the server image's self-read rule. Upgrading does not change existing volumes, and where machine ACL fragments were prepended the index of the rule to replace has shifted, so use the index the search shows ([Configuration Reference](/oss/en/ldapium/configuration)).

## Read operations (8, all GET)

| Operation | Path | Scope |
|---|---|---|
| `listUsers` | `GET /api/users` | `directory.users.read` |
| `listGroups` | `GET /api/groups` | `directory.groups.read` |
| `listTree` | `GET /api/tree` | `directory.tree.read` |
| `getEntry` | `GET /api/entry` | `directory.entry.read` |
| `listPasswordPolicies` | `GET /api/password-policies` | `directory.policies.read` |
| `getMonitor` | `GET /api/monitor` | `server.monitor.read` |
| `listAuditActions` | `GET /api/audit/actions` | `audit.read` |
| `getServerSettings` | `GET /api/server-settings` | `server.settings.read` |

- `getEntry` and `listTree` reject DNs outside `LDAP_BASE_DN` (including `cn=accesslog`, `cn=config`, `cn=Monitor`) with 403 `scope_denied` before connecting to LDAP. `listTree` returns 422 `size_limit_exceeded` when there are more than 1000 children.
- `getMonitor` does not read accesslog unless `audit.read` is in the effective scopes.
- A machine principal's cursor is bound to issuer plus client id, so it keeps working after a token refresh; replaying it from another client or a human session returns 400.
- Unlock, backups, app profiles, `PUT`, `entry/move` and `getMe` return 403 `scope_denied` for any scope.

## Write operations (10, need `MACHINE_WRITE_ENABLED`)

Writes are open only on a server with the separate switch `MACHINE_WRITE_ENABLED` (off by default); when it is off, these 10 also return 403.

| Operation | Path | Scope | Identity | Notes |
|---|---|---|---|---|
| `createUser` | `POST /api/users` | `directory.users.create` | `W_data` | Without a password only. `credentialPending: true` can create a pending account |
| `patchUser` | `PATCH /api/users` | `directory.users.update` | `W_data` | |
| `deleteUser` | `DELETE /api/users` | `directory.users.delete` | `W_data` | Leaf users only |
| `addGroupMember` / `removeGroupMember` | `POST`/`DELETE /api/groups/members` | `directory.groups.members.add` / `.remove` | `W_data` | Only groups in `MACHINE_WRITE_GROUPS` |
| `createGroup` | `POST /api/groups` | `directory.groups.create` | `W_data` | The first member is the fixed placeholder `MACHINE_WRITE_GROUP_SEED_DN` |
| `patchGroup` | `PATCH /api/groups` | `directory.groups.update` | `W_data` | `description` only |
| `deleteGroup` | `DELETE /api/groups` | `directory.groups.delete` | `W_data` | Allow-listed groups |
| `lockUser` | `POST /api/users/lock` | `directory.users.lock` | `W_lock` | Needs `MACHINE_WRITE_LOCK_ENABLED`. Members of privileged groups are not locked |
| `setPassword` | `POST /api/users/password` | `directory.users.password.write` | `W_cred` | Needs `MACHINE_WRITE_CRED_ENABLED`. Only the initial password of a new account the same client created as pending |

Common rules:

- Every write is a single entry and may touch only strict descendants of the client's `MACHINE_WRITE_SUBTREES`. Protected DNs (the read and write accounts, the admin, the service account, rootdn, the replication identity, privileged groups) get 403 before connecting.
- `Idempotency-Key` is required (428 without it). The 7 operations other than `createUser`, `createGroup` and `setPassword` also require a strong `entryCSN` `If-Match`.
- The write budget is separate from reads: per-client `MACHINE_WRITE_RATE_LIMIT_RPS`/`_BURST` (default `1`/`2`), global `MACHINE_WRITE_GLOBAL_SLOTS` (default `2`), and 1 concurrent write per client.
- **Unlock** is human-only and always 403 for machines.
- Because the idempotency store lives in memory, writes start only with 1 UI replica and `UI_IDEMPOTENCY_ENABLED=true`.

The v2c compartment (`W_cred`) that enables `setPassword` checks the directory preconditions (exact ACL text, policy, accesslog not exposing it, a canary) at startup, on each request and every 60 seconds, and refuses to start or returns 503 on failure. It cannot be combined with `audit.enabled=true` or with accesslog ops that include `extended`/`all`. With v2c on, machine `deleteUser` is narrowed to entries created by `W_data`. The project docs record as an accepted risk that, under v2c, a leaked write credential could change an existing user's `mail` or `uid` and then create a pending account with the old value; they advise apps that resolve login names by `mail` or `uid` to bind to an immutable identifier such as `entryUUID`, or to alert on such changes.

## Token validation and limits

- Checks: signature `alg` allow-list (`MACHINE_OIDC_ALGS`), `typ`, `iss`, exact `aud` membership (`account` cannot be used as an audience), `azp` equal to `client_id`, service account detection, `scope`, `iat`/`exp`/`nbf`, and a lifetime ceiling.
- Failures return 401 `token_invalid` (only plain expiry is `token_expired`); JWKS lookup failures return 503 with `Retry-After`. Sending both a cookie and a bearer token returns 400, and bearer requests never receive `Set-Cookie`.
- Order and limits (all per replica, rejected immediately with no queue): `Authorization` syntax, then IP failure throttle (before signature check), then global auth concurrency, then token validation, then the validated client's token bucket and concurrency, then the global LDAP slots.
- Every request carrying `Authorization` writes one `event=machine_access` audit line.

## Configuration

| Environment variable | Default | Chart value |
|---|---|---|
| `MACHINE_AUTH_ENABLED` | `false` | `ui.machineAuth.enabled` |
| `MACHINE_OIDC_ISSUER_URL` | required (https) | `ui.machineAuth.issuerURL` (if empty and SSO is on, inherits the SSO issuer) |
| `MACHINE_OIDC_AUDIENCE` | required | `ui.machineAuth.audience` |
| `MACHINE_ALLOWED_CLIENTS` | required, `clientId=scope,scope;…` | `ui.machineAuth.allowedClients` (`- id:` + `scopes:`) |
| `MACHINE_LDAP_BIND_DN` / `_PASSWORD` | required | `ui.machineAuth.ldapBindDN` / `existingSecret` / `existingSecretKey` (`machine-ldap-bind-password`) |
| `MACHINE_LDAP_ROOT_DNS` | required (`;`-separated) | Derived from the admin DN plus `ui.machineAuth.extraRootDNs` |
| `MACHINE_TOKEN_MAX_TTL` / `MACHINE_CLOCK_SKEW` | `10m` / `30s` | `tokenMaxTTL` / `clockSkew` |
| `MACHINE_JWKS_CACHE_TTL` / `_MAX_STALE` / `_MIN_REFRESH` | `10m` / `1h` / `30s` | `jwks.cacheTTL` / `maxStale` / `minRefresh` |
| `MACHINE_AUTH_FAILURE_LIMIT` / `_WINDOW` | `10` / `1m` | `authFailureLimit` / `authFailureWindow` |
| `MACHINE_RATE_LIMIT_RPS` / `_BURST` | `5` / `10` | `rateLimit.rps` / `burst` |
| `MACHINE_CLIENT_CONCURRENCY` / `MACHINE_MAX_CONCURRENCY` / `MACHINE_MAX_AUTH_CONCURRENCY` | `4` / `8` / `16` | camelCase of the same names |
| `MACHINE_IP_LIMITER_MAX` | `10000` | `ipLimiterMax` |
| `MACHINE_REQUEST_TIMEOUT` | `10s` | `requestTimeoutSeconds` (1-300). When on, the pod termination grace period is `max(30, value+15)` |

Startup conditions: the issuer must be https (except `MACHINE_OIDC_INSECURE_HTTP=true` for local testing); startup fails if the machine bind DN equals the admin, the service account or rootdn; and it fails while `UI_TRUSTED_PROXIES` is the default `private`, so the trusted proxy CIDRs must be listed explicitly.

The chart's `values.schema.json` allows only the 8 read scopes in `allowedClients`. Write-related values (`ui.machineAuth.write.*`: the `data`/`lock`/`cred` identities, `subtrees`, `groups`, `privilegedGroups`, `groupSeedDN`, `limits`) exist in the chart, but write scopes themselves cannot be granted through the chart, so write clients are configured outside it. `ui.machineAuth.write.enabled` fails to render unless `ui.machineAuth.enabled`, `ui.idempotency.enabled` and `ui.replicaCount=1` all hold.

## Token revocation (opt-in)

By default tokens are not stored, so disabling the Keycloak client or rotating its secret still lets already-issued tokens through until they expire. The maximum exposure is the remaining token lifetime plus clock skew. With `MACHINE_REVOCATION_ENABLED=true` (chart `ui.machineAuth.revocation.enabled`), validated tokens are also checked against an LDAP revocation snapshot, so writing an entry is enough to make them 401 on every replica without a rollout.

| Chart value | Default | Range |
|---|---|---|
| `refreshSeconds` | `5` | 1-60 |
| `maxStaleSeconds` | `15` | refresh+5 to 600 |
| `sentinelMaxAgeSeconds` | `300` | 30-3600 |
| `baseDN` | `ou=revocations,ou=system,<rootDN>` | Only of the form `ou=revocations,<parent DN>` |
| `maxEntries` | `2000` | 1-2500 |

Revocation entries are written from an operator host with `scripts/machine-revocation.sh` (needs Python 3 and the OpenLDAP CLI; passwords only via `--password-file`).

| Command | Effect |
|---|---|
| `init` | Creates the sentinel once. Refuses if a sentinel or entries already exist |
| `add --kind jti --client C --id-file F` | Revokes one token's jti (the file holds only the jti, never a JWT) |
| `add --kind cutoff --client C` | Revokes that client's earlier tokens by a point in time |
| `remove --cn CN` | Reverts one revocation. Refuses to delete the sentinel |
| `heartbeat` / `prune` | Cleans up jtis past retention and reissues the sentinel |
| `retention` | Prints the minimum retention (4440 seconds). `--retention` can raise it up to 86400 seconds |

Run `heartbeat` at an interval of at most one third of `sentinelMaxAgeSeconds` (every minute with the defaults). If heartbeats stop, machine requests become 503 after about `SENTINEL_MAX_AGE + MAX_STALE` (about 5 minutes 15 seconds with the defaults); this is the intended fail-closed behaviour.

## Emergency block and rollback

Settings are read only at startup, so redeploying is the only way to apply them.

1. Block on the server: remove a single client from `allowedClients`, or turn the whole feature off with `ui.machineAuth.enabled=false`, and deploy. To block only writes, turn off `MACHINE_WRITE_ENABLED`; to block only the password compartment, turn off `MACHINE_WRITE_CRED_ENABLED`.
2. Confirm with `kubectl rollout status` that no pod with the old settings is left.
3. Then stop new token issuance in Keycloak by disabling the client or rotating its secret.

Doing step 3 without step 1 leaves already-issued tokens usable.

The write ACL order can be checked read-only with `scripts/check-machine-write-acl.sh`. It parses `olcAccess`, checks the order and protected attributes of the replication identity rule, the three read rules, the `W_data`/`W_lock` rules and the image rules, and exits non-zero on failure.
