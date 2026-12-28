---
title: Manager Web Console Guide
description: Sign-in to the Manager SPA, what its ten views (Overview, Services, Pipelines, Architecture, Operations, Alerts, Data Catalog, Query, Policy, SSO) show and let you do, and the runtime config.json.
project: Beluga
path: beluga/manager-console
order: 1515
lastModified: 2026-12-28
---

# Manager Web Console Guide

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

The web console (`manager/packages/web`) is a React 19 + Vite SPA. In the cluster it opens at `https://manager.<baseDomain>/` and reads all data from the [Domain API](/oss/en/beluga/manager-api). It does not replace the OSS UIs, and views link out to the original UIs. The only write action is the change request in the SSO view.

## Sign-in and common elements

- When `config.json` has an `oidc` section, signed-out users are sent straight to Keycloak PKCE sign-in. The user menu shows the name and groups from `GET /api/v1/me`. If the callback's state is not in the tab (browser Back, a reloaded callback URL and so on), sign-in restarts once automatically; a second time within 5 minutes shows a notice and a sign-in button.
- The sidebar switches between Korean and English and between light and dark themes. The choices persist in the browser's `localStorage` as `beluga_locale` and `beluga_theme`.
- When the API health reports components that serve fixture data, views get a fixture badge; hovering shows which parts are fixtures. The badge disappears once every source is live.
- When a list partially fails, a warnings badge shows the `warnings` content.

## Views

| View | Shows | You can |
|---|---|---|
| Overview | Service count, active pipelines, catalog table count, active workloads, resource summary, cluster health, pipeline flow, recent events, a security summary (Keycloak, policyctl, gateway boundary) | Open OSS consoles behind APISIX via Quick Launch, jump to other views, go from an event to its related resource |
| Services | OSS service catalog (name, category, status, version, endpoint, namespace and workload, `Compatibility` metric) | Search by name, filter by category (streaming, processing, lakehouse, query, bi, orchestration, storage, observability), open the UI. Internal-only services are shown without a link. On the cluster, services other than Flink report no version, so compatibility is `unknown` |
| Pipelines | Correlated topology across CDC ingest → processing → Iceberg → Trino, a correlation graph, and Flink sink table freshness | See the method of each cross-service link (declared, inferred from name, ambiguous name inference) with confidence and evidence. Inferred links are marked "not a fact" |
| Architecture | Three perspectives: data pipeline, infrastructure and current composition. Lines in the composition are the declared design; only status is observed from registered services and Kubernetes workloads | Click a node for details, jump to Services, Pipelines or Operations. The infrastructure view links resources only to their owning namespace and does not draw relations without a backing field. The composition marks namespaces it does not read as "not observed" |
| Operations | Event timeline, Kubernetes resources (CPU and memory, PVC capacity and StorageClass), diagnostic decisions and audit history | Filter resources by kind, jump to related services, pipelines and resources. Audit history is shown to `admins` only and marked as not a diagnosis. The log column of the resource table offers `View logs` only when a link exists, and live resources have none (Manager keeps no log store) |
| Alerts | Alerts delivered by Alertmanager (severity, state, summary, runbook link) and the `Watchdog` heartbeat, refreshed every minute | Filter by state and severity. Read-only; silences and routing stay in Alertmanager |
| Data Catalog | Lakekeeper catalog → schema → table tree; a table's declared governance (owner, steward, classification, freshness target, retention, lineage, column descriptions) and dbt test results | Expand the tree, copy the Trino query template, hand the table over to the Query view |
| Query Workspace | The selected table's `catalog.schema.table` with a read-only starter SQL (`LIMIT 20`), and Trino query history | Copy the SQL, open it in Superset SQL Lab (never auto-run), open the Trino status page and your own SQL Lab history. Manager does not run queries. History shows only Manager's identity and is normally empty. Running in SQL Lab needs the Superset role of `analysts`, `engineers` or `admins` |
| Policy | How the declarative YAML compiles to Keycloak, Trino OPA Rego and PostgreSQL GRANTs, role and group summaries, read-only permissions | Review permissions per role (read-only) |
| SSO | Per-endpoint authentication modes and path rules from `gitops/values/sso.yaml`, with the source (Git file and read time) | `admins` edit an endpoint's allowed groups → preview the Git change → submit a PR, and follow or cancel open requests from the banner |

In the default cluster setup Data Catalog reads Lakekeeper through a names-only identity, so live columns, location and snapshots are empty. The column descriptions shown are **declared** values; only the dbt test results are **measured values recorded** by the last run. Tests are defined for `silver_shop.orders` and `gold_shop.daily_revenue`, and other tables show "Unknown".

On the cluster the other views read live state (Kubernetes, Flink, manager-db, GitHub), but Policy and the policy summary in Overview come from a file generated from `policies/`, and the lines in Architecture's current composition are the declared design. Local development without adapters shows fixtures (sample data).

## SSO change flow

<Mermaid chart={`flowchart LR
  E["Edit allowed groups"] --> P["Preview · diff"]
  P --> S["Submit · PR created"]
  S --> B["Open requests banner"]
  B -->|"Cancel"| C["PR closed"]
  B -->|"Merged and synced"| A["applied"]`} />

The edit form offers only the endpoints and groups the `contract` API returns, and `admins` is shown as a required group that cannot be removed. Users without `admins` in their token groups see the read-only view only. Merging is done by a person on GitHub. The full flow is in [Control Plane Architecture](/oss/en/beluga/manager-architecture).

## Runtime config.json

Instead of build-time environment variables, the SPA reads `/config.json` at boot, so the API address and sign-in settings can change without a rebuild.

| Key | Required | Constraint |
|---|---|---|
| `apiBaseUrl` | yes | Local default `http://localhost:8787`; same origin in the cluster |
| `oidc.issuer` | when `oidc` is present | https URL |
| `oidc.clientId` | no | Non-empty string |
| `oidc.redirectPath` | no | Starts with `/` |
| `oidc.scope` | no | Non-empty string |

If `oidc` is present but invalid, the app shows a configuration error screen rather than silently running without sign-in. Without `oidc`, sign-in is off (local development) and API calls carry no credentials. In the cluster the ConfigMap `manager-web-config` provides this file.
