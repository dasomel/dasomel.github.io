---
title: Control Plane Architecture
description: The Domain API and web console, OIDC authentication, Kubernetes/Flink/Lakekeeper/GitHub data sources, the Git-PR-based SSO change flow and the policy compiler seam.
project: Beluga
path: beluga/manager-architecture
order: 1506
lastModified: 2026-12-28
---

# Control Plane Architecture

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

<Mermaid chart={`flowchart TB
  USER["Browser"] --> GW["APISIX · manager host"]
  USER -.->|"PKCE login"| KC["Keycloak"]
  GW -->|"/"| WEB["web · React SPA (nginx)"]
  GW -->|"/api/*"| API["domain-api · Hono"]
  API -.->|"verify JWT via JWKS"| KC
  API --> K8S["Kubernetes API · workloads, events, Argo CD"]
  API --> FLINK["Flink REST"]
  API --> LK["Lakekeeper · names-only reader"]
  API --> GH["GitHub · read sso.yaml · open PRs"]
  API --> DB["manager-db · CNPG audit and alert DB"]
  API --> TRINO["Trino · query history · dbt test results"]
  AM["Alertmanager"] -->|"webhook"| API`} />

## Principles

- Each OSS owns its own state. Manager reads and correlates it instead of copying it.
- The frontend calls only the Beluga domain API (`/api/v1/services`, `/pipelines`, `/data-assets`, `/events`, `/resources`, `/sso`, ...), never upstream APIs. Web and API share one origin on the cluster, so no CORS is needed there.
- Adapters keep version and capability differences out of the domain API. Every adapter is opt-in through environment variables, and an enabled adapter with an invalid setting stops startup.
- Uncertain relationships carry confidence and evidence so they never look like facts. For example, the Flink job → Iceberg sink table link is name-convention based, with confidence 0.6.

## Authentication and authorization

- With `AUTH_MODE=oidc`, domain-api trusts only the JWT in the `Authorization: Bearer` header. Cookies and forwarded identity headers are never read.
- The only paths open without authentication are `/api/v1/health`, `/api/v1/openapi.json` and `/api/v1/docs`. `POST /api/v1/alerts/alertmanager` authenticates with an Alertmanager-only token instead of a console JWT. When it cannot decide, for example because JWKS cannot be fetched, it fails closed with 503.
- `AUTH_MODE=disabled` is refused under `NODE_ENV=production`; only local development turns authentication off.
- SSO change requests and audit-backed decision records require `admins` in the token's `groups`.

## Data sources

| Source | Cluster default | Content |
|---|---|---|
| Kubernetes API | on | Workload and event lists in `analytics`, `orchestration`, `lakehouse` and `streaming`; in `platform-system` only `get` on the Grafana and VictoriaMetrics workloads (Role `manager-live-reader`; no secrets, watch or writes), Argo CD Application reads |
| Flink REST | on | Jobs mapped to Pipelines, service health |
| Lakekeeper (Iceberg REST) | on | Names, through the dedicated client `manager-catalog-reader` (ADR-0010). For Flink sink tables it also reads the current snapshot time and operation to show freshness |
| GitHub | on | Reads `gitops/values/sso.yaml`, opens PRs through a GitHub App |
| Audit DB | on | SSO change events and alerts in the CNPG cluster `manager-db` |
| Trino query history | on | Dedicated identity `manager-query-history` (ADR-0012). Only its own queries are visible; SQL literals are masked |
| dbt test results | on | Identity `svc-manager-quality-reader` queries `gold_shop.dbt_run_audit` (ADR-0015) |
| Declared governance | on | A file generated at build time from `policies/data-standards.yaml` |
| Alertmanager intake | on | Alerts received by webhook are stored in `manager-db` |
| Kafka, Debezium, Airflow | none | Not implemented |

With no source configured, domain-api answers from the repository's stub fixtures; with some configured, fixtures fill the rest. The overview's policy summary uses a file generated from `policies/` (`overviewPolicy.generated.ts`).

## SSO change request flow (ADR-0009)

<Mermaid chart={`flowchart LR
  ADMIN["admins user"] -->|"dryRun preview"| API["domain-api"]
  ADMIN -->|"submit"| API
  API -->|"audit record"| DB["manager-db"]
  API -->|"PR editing sso.yaml"| GH["GitHub"]
  REC["reconciler · every 30 s"] --> GH
  REC --> ARGO["Argo CD sync state"]
  REC --> DB`} />

1. The client sends only a patch (the `allowedGroups` of one endpoint), never a document. The server edits `gitops/values/sso.yaml` itself.
2. On submit, the request is written to the audit DB and the GitHub App creates a branch and a PR. Manager never merges the PR.
3. An in-process reconciler asks GitHub and Argo CD and moves the request through `submitted → pr_open → merged → applied`. Every transition is a compare-and-set, so a second replica or a concurrent cancel cannot transition twice. There are also rejected, failed and recovering states and a cancel API.
4. The audit DB writer role may only INSERT and SELECT on `sso_change_event`.

Without the audit DB or the GitHub App Secret, the write API answers 503 and the reconciler does not run. The write API also answers 503 when `SSO_WRITE_ENABLED` is off.

## Policy compiler seam

`manager/packages/policy-compiler` compiles the YAML policies in `policies/` into Keycloak configuration, Trino OPA Rego (`trino.rego`) and PostgreSQL grant DDL (`db-roles.sql`). Before consolidation, `ci.yml` and `release.yml` used beluga-manager checkouts pinned to different SHAs, and the `ci.yml` pin was 118 commits behind at consolidation time. Now `tests/14-policy-compiler-seam.sh` and both workflows run the compiler from `manager/` in the same tree, so a compiler change and its regenerated artifacts land in one PR. v0.2.0 added wildcard-free `procedureGrants` for dbt and Iceberg maintenance; v0.3.0 added `queryOwnerGrants`, which lets `admins` view and kill other users' Trino queries, and the `quality_readers` role.

## Decision records

Manager ADRs live in `manager/docs/adr/`. Per the index, 0001 frontend (React + Vite), 0002 backend (Hono + `@hono/zod-openapi`) and 0003 UI design system (shadcn/ui, WCAG 2.2 AA target) are Accepted; 0004 hierarchical Data Asset API is accepted as direction and partly implemented; 0005 (deployment and GitOps) is superseded by beluga ADR-0005. 0006 Safe Actions, 0007 Observability and 0008 Argo CD integration are Proposed, and 0009 SSO change requests via Git PR is implemented through rollout ④ (the owner-side ruleset is still open). The Lakekeeper read identity is platform ADR-0010, the Trino query history identity ADR-0012, and catalog governance and quality display ADR-0015.
