---
title: Deployment & Operations
description: Manager's cluster deployment in v0.3.0 — the beluga-platform chart layout, manager-db and its backup, read identities, upgrade cautions, Secrets, how to turn things off and the live tests.
project: Beluga
path: beluga/manager-operations
order: 1508
lastModified: 2026-12-28
---

# Deployment & Operations

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Up to v0.1.0 Manager had no cluster deployment chart. Since v0.2.0 there is still no separate chart: the `beluga-platform` chart (`manager.yaml`, `manager-db.yaml`, `manager-db-backup.yaml`, `manager-live-reader.yaml`) deploys Manager into the `platform-system` namespace, and Argo CD syncs it with the rest of the platform.

## Components

| Resource | Content |
|---|---|
| Deployment `manager-domain-api` | GHCR image pinned by digest. Readiness and liveness on `/api/v1/health`. Adds the internal CA through `NODE_EXTRA_CA_CERTS` |
| Deployment `manager-web` | Unprivileged nginx with a read-only root. ConfigMap `manager-web-config` carries the OIDC issuer and the client `beluga-manager`. CSP `connect-src` allows only its own origin and the `sso` host |
| APISIX route `manager` | On `manager.<baseDomain>`, `/api/*` goes to domain-api and the rest to web. Both paths use `limit-req` (API 20 rps, burst 40; web 50 rps, burst 100) |
| CNPG `manager-db` | One instance, PostgreSQL 18.7, TLS. A hook Job applies `files/manager-db/migrations/` as the owner role, and Manager connects only as the writer role. The Barman Cloud Plugin ships WAL and a daily 02:30 base backup to the `beluga-manager-db-backups` bucket (30-day retention, `managerDb.backup.enabled`) |
| RBAC | Role `manager-live-reader` (list, plus `get` on named objects) in the four data namespaces; a Role of the same name in `platform-system` (`get` on `grafana` and `victoria-metrics` only); `manager-argocd-app-reader` in `argocd` (get on the `beluga-platform`/`beluga-data` Applications only) |

`VERSIONS.md` is the single source of truth for the image digests. v0.3.0 uses a build of main `08eb92b` for domain-api and main `a107bb7` for web. The web access log records neither query strings nor the Referer, but the nginx error log can still contain request lines.

## Upgrade cautions

- **PostgreSQL 17 → 18 cannot be upgraded in place.** `manager-db` and `postgres-main` cannot start 18.7 on 17 data. Do not sync v0.3.0 to a cluster whose data you need; rebuild it, or dump and restore yourself. There is no migration runbook, and an in-place upgrade was not tested.
- Clusters that are not rebuilt create the Secrets before syncing. `keycloak-manager-quality-reader-secret` and `keycloak-manager-query-history-secret` come from rerunning the full bootstrap. Without the quality reader Secret the new Manager pod cannot start and the `beluga-platform` sync stops there (or set `managerQualityReader.enabled: false`).
- The audit DB backup first needs `scripts/gitops/install-barman-cloud-plugin.sh` and `01-argocd-bootstrap.sh --manager-db-secrets-only`; alert intake needs `--alert-receiver-secrets-only`.

## Authentication boundary

No gateway OIDC is attached (`manager` is `app-oidc` in `sso.yaml`). The SPA logs in through Keycloak PKCE, domain-api verifies the Bearer JWT, and authorization uses `admins` in the `groups` claim. With `NODE_ENV=production`, it will not start with authentication disabled.

## Secrets and credentials

- `manager-db-owner`, `manager-db-writer`: created by bootstrap (`scripts/gitops/01-argocd-bootstrap.sh`; `--manager-db-secrets-only` recreates just these). No password is in Git or rendered values.
- `keycloak-manager-catalog-reader-secret`: the secret of the names-only Lakekeeper client. The credential stays inside domain-api and never reaches the UI.
- `keycloak-manager-query-history-secret`: the dedicated Trino query history identity `manager-query-history`.
- `keycloak-manager-quality-reader-secret`: for the identity `svc-manager-quality-reader` (LDAP group `quality_readers`), which can query only `gold_shop.dbt_run_audit`. The LDAP entry and OPA rule always ship; the Keycloak client exists only with `managerQualityReader.enabled`.
- `alertmanager-portal-receiver` (`url`, `token`): the intake token shared by Alertmanager and Manager.
- `manager-db-backup-s3-credential`: S3 credential for the backup bucket only.
- `manager-github-app` (`app-id`, `installation-id`, `private-key.pem`): a Secret the **owner creates by hand**; bootstrap does not create it. Without it, SSO change writes answer 503 (`GIT_WRITER_UNCONFIGURED`) and the reconciler does not run. The GitHub App has Contents and Pull requests write and Metadata read permissions, and never calls merge.

## Turning things off

| Feature | How | Result |
|---|---|---|
| Flink pipelines | Remove `BELUGA_FLINK_REST_URL` | Pipelines fall back to fixtures |
| Lakekeeper data assets | `managerCatalogReader.enabled: false` in both charts | Data assets fall back to fixtures. Quality display needs Lakekeeper, so turn it off too |
| dbt test results | `managerQualityReader.enabled: false` | No quality section in the catalog |
| Trino query history | `managerQueryHistory.enabled: false` | The history API answers 503 |
| Alert intake | `observability.alertmanager.portal.enabled: false` | No alerts are sent to Manager |
| SQL editor link | Remove `BELUGA_SQL_EDITOR_URL` and `DB_ID` | No SQL Lab button |
| Kubernetes live state | Remove `KUBE_API_*` and the `manager-live-reader` bindings | Services, events and resources fall back to fixtures |
| SSO change writes | Remove `SSO_WRITE_ENABLED`, or no GitHub App Secret | Only the read-only SSO view remains |

## Known limitations (v0.3.0)

- `platform-system` is under a default-deny NetworkPolicy. domain-api's egress allows only DNS, `manager-db` 5432, gateway 443 (Keycloak JWKS), Flink 8081, per feature Keycloak 8080, Lakekeeper 8181 and Trino 8443, plus the Kubernetes API and `api.github.com` 443 (CiliumNetworkPolicy). On a non-Cilium cluster, `platformSystem.ciliumPolicies: false` drops every policy in that file, the default-deny included.
- The backup lives in SeaweedFS inside the cluster, and so does its off-node copy. The copy follows deletions, so it is neither delete protection nor an off-cluster backup.
- Trino query history shows only Manager's identity and is nearly empty. There is no node-level authorization filtering of data assets.
- The GitHub-side branch protection ruleset is still an owner task.
- The only live evidence is one Vagrant lab with the 32 GB profile. The PR step of `tests/25` (no GitHub App Secret), the manual UI compatibility check, and upgrade, rollback and load tests were not run.

## Live tests

| Test | Checks |
|---|---|
| `tests/23-manager-audit-db.sh` | Audit DB and role permissions |
| `tests/24-manager-sso-change.sh` | SSO change preview and submit |
| `tests/25-manager-sso-github.sh` | GitHub PR creation, replay and cancel (only with `--create-pr` and the Secret; otherwise those steps are skipped) |
| `tests/30-manager-lakekeeper-assets.sh` | Lakekeeper data assets (needs `MANAGER_LAKEKEEPER_LIVE=1`) |
| `tests/53-manager-quality-reader.sh` | Read-only. The quality reader can query only `dbt_run_audit`; everything else is `PERMISSION_DENIED` (SKIP when off) |

Static contracts are checked by `scripts/ci/check-manager-db.py`, `check-manager-github.py`, `tests/test_manager_live_rbac.py` and `test_manager_catalog_reader_render.py`.
