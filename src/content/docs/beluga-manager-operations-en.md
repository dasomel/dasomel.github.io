---
title: Deployment & Operations
description: Manager's cluster deployment in v0.2.0 — the beluga-platform chart layout, audit DB, read permissions, GitHub App Secret, how to turn things off and the live tests.
project: Beluga
path: beluga/manager-operations
order: 1508
lastModified: 2026-12-27
---

# Deployment & Operations

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

Up to v0.1.0 Manager had no cluster deployment chart. In v0.2.0 there is still no separate chart: the `beluga-platform` chart (`manager.yaml`, `manager-db.yaml`, `manager-live-reader.yaml`) deploys Manager into the `platform-system` namespace, and Argo CD syncs it with the rest of the platform.

## Components

| Resource | Content |
|---|---|
| Deployment `manager-domain-api` | GHCR image pinned by digest. Readiness and liveness on `/api/v1/health`. Adds the internal CA through `NODE_EXTRA_CA_CERTS` |
| Deployment `manager-web` | Unprivileged nginx with a read-only root. ConfigMap `manager-web-config` carries the OIDC issuer and the client `beluga-manager`. CSP `connect-src` allows only its own origin and the `sso` host |
| APISIX route `manager` | On `manager.<baseDomain>`, `/api/*` goes to domain-api and the rest to web. Both paths use `limit-req` (API 20 rps, burst 40; web 50 rps, burst 100) |
| CNPG `manager-db` | One instance, PostgreSQL 17.6, TLS. A hook Job applies `files/manager-db/migrations/` as the owner role, and Manager connects only as the writer role |
| RBAC | Role `manager-live-reader` (list, plus `get` on named objects) in the four data namespaces; a Role of the same name in `platform-system` (`get` on `grafana` and `victoria-metrics` only); `manager-argocd-app-reader` in `argocd` (get on the `beluga-platform`/`beluga-data` Applications only) |

`VERSIONS.md` is the single source of truth for the image digests. v0.2.0 uses images built from main `492b7ef`.

## Authentication boundary

No gateway OIDC is attached (`manager` is `app-oidc` in `sso.yaml`). The SPA logs in through Keycloak PKCE, domain-api verifies the Bearer JWT, and authorization uses `admins` in the `groups` claim. With `NODE_ENV=production`, it will not start with authentication disabled.

## Secrets and credentials

- `manager-db-owner`, `manager-db-writer`: created by bootstrap (`scripts/gitops/01-argocd-bootstrap.sh`; `--manager-db-secrets-only` recreates just these). No password is in Git or rendered values.
- `keycloak-manager-catalog-reader-secret`: the secret of the names-only Lakekeeper client. The credential stays inside domain-api and never reaches the UI.
- `manager-github-app` (`app-id`, `installation-id`, `private-key.pem`): a Secret the **owner creates by hand**; bootstrap does not create it. Without it, SSO change writes answer 503 (`GIT_WRITER_UNCONFIGURED`) and the reconciler does not run. The GitHub App has Contents and Pull requests write and Metadata read permissions, and never calls merge.

## Turning things off

| Feature | How | Result |
|---|---|---|
| Flink pipelines | Remove `BELUGA_FLINK_REST_URL` | Pipelines fall back to fixtures |
| Lakekeeper data assets | `managerCatalogReader.enabled: false` in both charts | Data assets fall back to fixtures |
| Kubernetes live state | Remove `KUBE_API_*` and the `manager-live-reader` bindings | Services, events and resources fall back to fixtures |
| SSO change writes | Remove `SSO_WRITE_ENABLED`, or no GitHub App Secret | Only the read-only SSO view remains |

## Known limitations (v0.2.0)

- `platform-system` has no default-deny NetworkPolicy, so domain-api's access to the GitHub API, Keycloak JWKS and the Kubernetes API is open without explicit allows. Introducing default-deny later must allow these paths (main has since added it, unreleased).
- There is no audit DB backup (barman) yet.
- Trino query history is off on the cluster.
- The GitHub-side branch protection ruleset is still an owner task.

## Live tests

| Test | Checks |
|---|---|
| `tests/23-manager-audit-db.sh` | Audit DB and role permissions |
| `tests/24-manager-sso-change.sh` | SSO change preview and submit |
| `tests/25-manager-sso-github.sh` | GitHub PR creation, replay and cancel (only with `--create-pr` and the Secret; otherwise those steps are skipped) |
| `tests/30-manager-lakekeeper-assets.sh` | Lakekeeper data assets (needs `MANAGER_LAKEKEEPER_LIVE=1`) |

Static contracts are checked by `scripts/ci/check-manager-db.py`, `check-manager-github.py`, `tests/test_manager_live_rbac.py` and `test_manager_catalog_reader_render.py`.
