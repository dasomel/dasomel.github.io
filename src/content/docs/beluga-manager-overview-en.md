---
title: Manager Overview
description: The unified control plane in the manager/ directory of the beluga monorepo — its domain model and, as of v0.2.0, cluster deployment and live-state scope.
project: Beluga
path: beluga/manager-overview
order: 1505
lastModified: 2026-12-11
---

# Manager Overview

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

**Beluga Manager** is the unified control plane that connects the many OSS components of the Beluga data platform through one domain model. It started as the separate repository `dasomel/beluga-manager`; on 2026-10-15, under [ADR-0005](https://github.com/dasomel/beluga/blob/main/docs/adr/0005-consolidate-beluga-manager-into-monorepo.md), it moved with full history into the **`manager/` directory** of `dasomel/beluga`, and the old repository was archived the same day. Code, issues (label `area:manager`), CI and image publishing all continue in the [beluga repository](https://github.com/dasomel/beluga/tree/main/manager). Manager changes are recorded in the platform release CHANGELOG (v0.1.0, v0.2.0) rather than under a separate version.

Kafka, Flink, Iceberg, Trino and Airflow remain the source of truth for their own resources; Manager reads their APIs to answer platform-level questions. It is not a portal that replaces the OSS UIs.

## Domains

- **Service**: each OSS as a platform capability (identity, version, health, dependencies)
- **Pipeline**: cross-service correlation of the Kafka → Flink → Iceberg → Trino flow
- **Data Asset**: catalogs, namespaces, tables and their query context
- **Operations**: health, events, resources and dependencies in one context

## What changed in v0.2.0

At v0.1.0 Manager was a read-first slice that answered from repository fixtures, with no authentication middleware and no cluster deployment chart. In v0.2.0 the following actually works.

- **Cluster deployment**: the `beluga-platform` chart deploys domain-api and web into `platform-system`, and APISIX exposes both on the single host `manager.<baseDomain>`. Images are published to GHCR and pinned by digest in the chart.
- **Login and authorization**: the SPA logs in through PKCE with the public Keycloak client `beluga-manager`, and domain-api verifies the Bearer JWT itself. Unauthenticated users go straight to SSO sign-in, and the user menu shows the token's groups via `GET /api/v1/me`. Writes and audit-record reads are limited to the `admins` group.
- **Live state**: service health, events, workloads and resources come from the Kubernetes API, pipelines from Flink REST, and data-asset names from Lakekeeper. Grafana and VictoriaMetrics health are included.
- **SSO change requests**: the SSO view shows `gitops/values/sso.yaml` read-only, and admins can preview a change to an endpoint's `allowedGroups` and submit it as a GitHub pull request. Manager opens the PR but never merges it (ADR-0009).

The web console offers Overview, Services, Pipelines, Architecture, Operations, Data Catalog, Query Workspace, Policy and SSO views in English and Korean ([view-by-view guide](/oss/en/beluga/manager-console)).

## Not there yet

- Dedicated Kafka, Debezium (CDC) and Airflow adapters. The Kafka topic → Flink job link stays empty because Flink REST does not expose it.
- Trino query history on the cluster. The adapter exists but the chart does not enable it.
- Node-level authorization filtering of data assets. On the cluster, Lakekeeper is read through a service identity that sees names only.
- General mutating actions. Safe Actions, observability integration and Argo CD integration are still Proposed ADRs.

## Read next

- [Control Plane Architecture](/oss/en/beluga/manager-architecture) — data sources, authentication, SSO change flow
- [Local Development Guide](/oss/en/beluga/manager-development) — `cd manager && npm install`
- [Deployment & Operations](/oss/en/beluga/manager-operations) — chart layout and live tests
- [Domain API Reference](/oss/en/beluga/manager-api) — endpoints, error codes, environment variables
- [Manager Web Console Guide](/oss/en/beluga/manager-console) — what each view does, and `config.json`
