---
title: Access Control & Multi-Cluster
description: Keycloak group roles, role-filter.json team mappings and narwhal.io/team namespace ownership labels, unmapped-user denial, the cluster registry and session security.
project: Narwhal Portal
path: narwhal-portal/access-control
order: 1207
lastModified: 2026-12-21
---

# Access Control & Multi-Cluster

> Based on Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal repo portal/) · checked 2026-12-21

Portal permissions have two axes. The **role** decides which features a user may use; the **effective scope** decides which namespaces and ArgoCD projects that user may see data from. Both are recomputed by the server routes on every request; hiding menu entries is only a convenience.

<Mermaid chart={`flowchart LR
  KC["Keycloak ID token\ngroups claim"] --> ROLE["Role\ncluster-admin · developer · viewer · guest"]
  KC --> TEAM["Teams\ngroup values that are not role names"]
  TEAM --> MAP["role-filter.json\nteamMappings"]
  TEAM --> LABEL["Namespace label\nnarwhal.io/team"]
  MAP --> SCOPE["Effective scope\nnamespaces · ArgoCD projects"]
  LABEL --> SCOPE
  ROLE --> GATE["Route role gate"]
  SCOPE --> FILTER["Response filter · 403 ACCESS_NOT_GRANTED"]`} />

## How the role is chosen

- From the ID token's `groups` claim, only the allowlisted `cluster-admin`, `developer`, `viewer` and `guest` remain as role candidates, and one is chosen in that order of precedence. If none remain, the role is `guest`.
- Values in the same `groups` claim that are not role names and match `^[a-zA-Z0-9_-]{1,64}$` (`TEAM_GROUP_RE`, moved to `src/lib/tenant-ids.ts` in 1.2.0) are treated as **teams**. Claim sanitising did not change in 1.2.0.
- Role-like values not on the allowlist (for example the typo `cluster-admins`) are dropped, logged as a server warning, and recorded on the session as `groupClaimStatus`. The effective permissions tab in Settings shows this state.
- When a token refresh fails, the session is lowered to `guest` with no teams and flagged with an error so the user signs in again.

## Effective scope and denial of unmapped users

Rules from `config/README.md` and `src/lib/scope.ts`:

1. `cluster-admin` sees every namespace and project.
2. Other roles see the union of namespaces matching `teamMappings` patterns in `config/role-filter.json` and namespaces their teams own through the `narwhal.io/team` label.
3. With neither, they see nothing (fail closed). Such users are redirected to `/access-denied` on navigation, and data APIs return 403 `{ "code": "ACCESS_NOT_GRANTED" }`. This covers `guest`, users without team claims and unknown groups.

Further rules:

- **The label is the source of truth**: namespace ownership comes from the `narwhal.io/team` label; `teamMappings[].namespaces` patterns are the migration path for namespaces created before labels. Label changes take effect within the 30-second `k8s:namespaces` Valkey cache window. If the namespace list cannot be read, teams scoped only by label are denied.
- **Pattern syntax**: a trailing `*` is a prefix match; `*` alone is everything. `argocdProjects` stay in the mapping because projects have no label equivalent.
- **`roleDefaults` grant nothing**: the shipped `developer`/`viewer` `namespaces: ["*"]` values remain only for compatibility and diagnostics and are not used to compute non-admin visibility.
- **Per-cluster mappings**: without `teamMappings[].clusters` (a list of cluster ids or `["*"]`) a mapping applies to the default cluster only. A malformed `clusters` value makes only that mapping primary-only and logs an error.
- **Writes are separate**: visibility is never reused as write permission. A `developer` ArgoCD sync needs an allowed project (`ARGOCD_DEVELOPER_PROJECTS` united with the team mapping's projects) and a target namespace in scope, and Rollback is `cluster-admin` only. For non-admins, a silence must use exact `namespace` matchers for namespaces in scope.
- **Owner team of a namespace request**: on `POST /api/namespaces` a non-admin may name only a team they belong to (otherwise 403), and the first team is used when none is named. A cluster-admin may name any team. Since 1.2.0 this team must pass the Kubernetes label-value rule (`[A-Za-z0-9]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?`, at most 63 characters, no `.`) for every role, or the request is 400 `Invalid team name`. The rule is narrower than the claim rule, so a 64-character team or one that starts or ends with `-`/`_` is accepted as a session team but cannot own a namespace.

### Migrating a team (`config/README.md`)

1. Label the team's namespaces `narwhal.io/team=<group>` in the GitOps repository (a label added with `kubectl` is reverted by ArgoCD selfHeal).
2. Check through `scope.namespaces` in the `/api/my-apps` response that the portal still sees them.
3. Delete that team's `namespaces` array from `role-filter.json`. Keep `argocdProjects`.

`GET /api/settings/role-mappings/preflight` (cluster-admin) finds patterns that match no existing namespace (currently namespace patterns only).

## Checking your own permissions

- **`/me/permissions` (My permissions)**: a read-only screen where a signed-in user sees their own role, teams, namespaces and ArgoCD projects. It uses `GET /api/domain/permissions`, which takes no user parameter, so nobody can read someone else's permissions.
- **Settings → effective permissions tab**: `GET /api/settings/effective-permissions` shows the resolved chain Keycloak group → role → team → namespace → ArgoCD project, and whether a role claim was rejected by the allowlist.

## Multi-cluster registry

Besides the default cluster, the portal can register more clusters and switch some views with `?cluster_id=` (portal#21, the 360 series).

- **Store**: `config/clusters.json`. The file in the repository contains a single `primary` cluster. Each entry has `id`, name, environment, provider, region, `capabilities` (argocd, metrics, events, storage, rbac, logs) and `credentialRef`.
- **Id rule**: lower-case letters, digits and hyphens, at most 63 characters (`CLUSTER_ID_RE`).
- **Credential references**: `credentialRef` holds references, never values. `apiServerEnvVar` and `tokenEnvVar` must start with `K8S_`, and the portal's own `K8S_SA_TOKEN`, `K8S_API_SERVER`, `K8S_SA_TOKEN_FILE` and `K8S_TOKEN_AUDIENCE` are not allowed except for `primary`. Alternatively give `tokenFile`/`caFile` paths; these files must live under `NARWHAL_CLUSTER_CREDENTIAL_ROOT` (default `/var/run/narwhal/clusters`) even after symlinks are resolved. They are re-read on every request (caps: token 64 KiB, CA 256 KiB).
- **Management API**: `GET/POST/DELETE /api/settings/clusters` (cluster-admin). Register and delete write directly to `config/clusters.json`; the code comment states this persists only for a single replica with a writable filesystem and does not survive a redeploy or propagate across pods.
- **Connectivity check**: `GET /api/settings/clusters/[id]/preflight` calls `GET /version` and `GET /api/v1/namespaces?limit=1` with that cluster's own credentials and returns `reachable`, `tlsOk`, `authOk`, the Kubernetes version, latency and a failure reason code. Token and CA content never appear in the response.
- **Routes that take cluster_id**: `/api/cluster`, `/api/architecture`, `/api/namespaces`, `/api/k8s/*`, `/api/governance/rbac`, `/api/settings/certs`, `/api/settings/policies`, `/api/domain/clusters`, `/api/domain/policies`, `/api/events/stream`. Scope is recomputed for that cluster, so a cluster the caller cannot access is 403.
- **Live events**: by default only the primary cluster's Kubernetes Events are watched; registered clusters listed in `LIVE_INFORMER_CLUSTERS` are watched as well.
- **Domain API**: `GET /api/domain/clusters` returns a Cluster/Fleet domain object with `health` (healthy/degraded/offline/unknown), per-capability state (supported/partial/unavailable/not-applicable) and `freshness` instead of Kubernetes field names (`portal/docs/domain-api-cluster-fleet.md`, pilot).

## Session and browser security

- **Page entry gate**: `src/proxy.ts` redirects requests without a session cookie to `/login?callbackUrl=...`. Token validity is checked again by `auth()` in every page and API.
- **Content-Security-Policy**: a nonce is generated per request for `script-src 'self' 'nonce-...' 'strict-dynamic'`, plus `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'` and, in production, `upgrade-insecure-requests`. `connect-src` is `'self'` plus the origins of the configured platform URLs.
- **ID token checks**: the OIDC profile's issuer and audience are compared with `KEYCLOAK_ISSUER` and `KEYCLOAK_CLIENT_ID`.
- **Federated logout**: `POST /api/auth/federated-logout` clears the portal session cookies (including chunked cookies) and returns the Keycloak logout URL (`<issuer>/protocol/openid-connect/logout` with `id_token_hint` and `post_logout_redirect_uri`). Redirect targets are limited to the `AUTH_URL` host, `localhost`/`127.0.0.1` and `.narwhal.internal` subdomains, and GET is answered with 405 so an image or link tag cannot trigger a logout.
