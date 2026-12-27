---
title: Manager Web Console Guide
description: Sign-in to the Manager SPA, what its nine views (Overview, Services, Pipelines, Architecture, Operations, Data Catalog, Query, Policy, SSO) show and let you do, and the runtime config.json.
project: Beluga
path: beluga/manager-console
order: 1515
lastModified: 2026-12-27
---

# Manager Web Console Guide

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

The web console (`manager/packages/web`) is a React 19 + Vite SPA. In the cluster it opens at `https://manager.<baseDomain>/` and reads all data from the [Domain API](/oss/en/beluga/manager-api). It does not replace the OSS UIs, and views link out to the original UIs. The only write action is the change request in the SSO view.

## Sign-in and common elements

- When `config.json` has an `oidc` section, signed-out users are sent straight to Keycloak PKCE sign-in. The user menu shows the name and groups from `GET /api/v1/me`.
- The sidebar switches between Korean and English and between light and dark themes. The choices persist in the browser's `localStorage` as `beluga_locale` and `beluga_theme`.
- When the API health reports components that serve fixture data, views get a fixture badge; hovering shows which parts are fixtures. The badge disappears once every source is live.
- When a list partially fails, a warnings badge shows the `warnings` content.

## Views

| View | Shows | You can |
|---|---|---|
| Overview | Service count, active pipelines, catalog table count, active workloads, resource summary, cluster health, pipeline flow, recent events, a security summary (Keycloak, policyctl, gateway boundary) | Open OSS consoles behind APISIX via Quick Launch, jump to other views, go from an event to its related resource |
| Services | OSS service catalog (name, category, status, version, endpoint, namespace and workload) | Search by name, filter by category (streaming, processing, lakehouse, query, bi, orchestration, storage, observability), open the UI. Internal-only services are shown without a link |
| Pipelines | Correlated topology across CDC ingest → processing → Iceberg → Trino, and a correlation graph | See the method of each cross-service link (declared, inferred from name, ambiguous name inference) with confidence and evidence. Inferred links are marked "not a fact" |
| Architecture | Two perspectives: data pipeline topology and infrastructure topology | Click a node for details, jump to Services, Pipelines or Operations. The infrastructure view links resources only to their owning namespace and does not draw relations without a backing field |
| Operations | Event timeline, Kubernetes resources (CPU and memory, PVC capacity and StorageClass), diagnostic decisions and audit history | Filter resources by kind, jump to related services, pipelines and resources. Audit history is shown to `admins` only and marked as not a diagnosis. The log column of the resource table offers `View logs` only when a link exists, and live resources in v0.2.0 have none (Manager keeps no log store) |
| Data Catalog | Lakekeeper catalog → schema → table tree; a table's columns, types, nullability, partitions, format, location and snapshots | Expand the tree, copy the Trino query template, hand the table over to the Query view |
| Query Workspace | The selected table's `catalog.schema.table` with a read-only starter SQL (`LIMIT 20`), and Trino query history | Copy the SQL. Manager does not run queries, so run it in Trino. Query history is empty when its adapter is off (the cluster default) |
| Policy | How the declarative YAML compiles to Keycloak, Trino OPA Rego and PostgreSQL GRANTs, role and group summaries, read-only permissions | Review permissions per role (read-only) |
| SSO | Per-endpoint authentication modes and path rules from `gitops/values/sso.yaml`, with the source (Git file and read time) | `admins` edit an endpoint's allowed groups → preview the Git change → submit a PR, and follow or cancel open requests from the banner |

In the default cluster setup Data Catalog reads Lakekeeper through a names-only identity, so parts of the table detail can be empty.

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
