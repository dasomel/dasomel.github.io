---
title: Pipeline Architecture
description: The CDC/clickstream → Kafka → Flink → Iceberg → dbt/Trino/Superset data flow and the gateway, identity, policy, GitOps and observability boundaries.
project: Beluga
path: beluga/architecture
order: 1501
lastModified: 2026-12-11
---

# Pipeline Architecture

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

Beluga combines Kafka-based streaming with an Iceberg lakehouse. The table and topic names below were checked against the `beluga-data` chart's Flink SQL (`files/flink-sql/`) and the `dbt/` project.

## Data path

<Mermaid chart={`flowchart TB
  GEN["clickstream-gen"] -->|"events.clickstream"| KAFKA["Kafka (Strimzi, KRaft)"]
  PG["CNPG PostgreSQL · shop DB"] -->|"Debezium CDC · cdc.shop.public.*"| KAFKA
  KAFKA --> FLINK["Flink SQL jobs · session cluster"]
  FLINK -->|"Iceberg REST"| LK["Lakekeeper"]
  LK --> S3["SeaweedFS S3"]
  FLINK --> LAKE["lake.events_enriched · lake.orders · lake.customers"]
  LAKE --> DBT["dbt Core · Airflow DAG"]
  DBT --> MED["silver_shop.orders · gold_shop.daily_revenue"]
  LAKE --> TRINO["Trino"]
  MED --> TRINO
  TRINO --> SUPERSET["Superset"]`} />

- **Ingestion**: Debezium Kafka Connect sends `orders` and `customers` from the `shop` DB to the `cdc.shop.public.*` topics, and the synthetic clickstream generator writes to `events.clickstream`. In v0.2.0 Debezium writes a 10 s heartbeat and CNPG caps the WAL a slot can retain with `max_slot_wal_keep_size=1GB`.
- **Stream processing**: a Helm hook Job submits three Flink SQL files (`events_sessionization`, `cdc_orders`, `cdc_customers`) to a Flink session cluster. The Beluga Flink image has the Kafka and Iceberg connector JARs built in, so pods no longer download them from Maven Central at start. Kubernetes HA with checkpoints on SeaweedFS lets jobs resume from committed offsets after a JobManager restart.
- **Lakehouse**: the Iceberg catalog is Lakekeeper (REST) and the data lives in SeaweedFS S3. OpenFGA handles Lakekeeper authorization.
- **Transformation**: the `dbt_shop_medallion` DAG runs the dbt image with a KubernetesPodOperator and builds `silver_shop.orders` from `lake.orders`, then `gold_shop.daily_revenue`. Its identity `svc-dbt` can write only those two schemas, and per-node run results go to `gold_shop.dbt_run_audit`.
- **Query and BI**: Trino (Iceberg connector) queries the tables and Superset shows the dashboards. OPA policy decides Trino access.

Airflow is not on the data path; it is the **orchestration plane** that runs dbt and Iceberg maintenance. Flink jobs are submitted by a GitOps hook, not by Airflow.

## Platform planes

<Mermaid chart={`flowchart LR
  USER["User · operator"] --> GW["APISIX gateway · HTTPS 443"]
  GW --> SSO["Keycloak + OpenLDAP"]
  GW --> UI["Trino · Superset · Airflow · Flink UI · Grafana · Manager"]
  POL["policies/*.yaml"] --> COMP["policy-compiler"]
  COMP --> OUT["Keycloak config · trino.rego · db-roles.sql"]
  ARGO["Argo CD"] -.->|"selfHeal"| PLAT["beluga-platform chart"]
  ARGO -.->|"selfHeal"| DATA["beluga-data chart"]`} />

- **Gateway**: every HTTP UI is served under `*.local.beluga.internal` (chart value `baseDomain`) over HTTPS 443. Port 80 redirects to 443 with a 301, and certificates come from the cluster's internal CA.
- **SSO**: the declarative source is `gitops/values/sso.yaml`. UIs without their own login (Flink UI, SeaweedFS filer, Lakekeeper UI) are protected by APISIX `openid-connect` (Flink and the filer admit only the `admins`/`engineers` groups); Argo CD, Trino, Superset, Airflow, OpenMetadata, Grafana and Manager handle OIDC themselves.
- **Policy**: `manager/packages/policy-compiler` compiles the group, role and resource YAML in `policies/` into Keycloak configuration, Trino OPA Rego and PostgreSQL grant DDL. dbt (`svc-dbt`), Iceberg maintenance (`maintenance`) and the Manager catalog reader (`manager-catalog-reader`) are service identities with only the grants they need.
- **GitOps**: both Argo CD Applications run with `selfHeal: true`, so a `kubectl apply` without a commit is reverted. Each chart renders a `*-hook-revision` ConfigMap with a hash per hook, so a commit that changes only hooks still makes the Application OutOfSync.
- **Observability**: VictoriaMetrics (single-node, 7-day retention) collects metrics with its built-in scraper, and Grafana is SSO-only with roles mapped from groups. vmalert and Alertmanager evaluate node filesystem, PVC and CDC WAL alerts.

## Control plane

Since v0.2.0 Beluga Manager (`manager/`) is deployed into the `platform-system` namespace by the `beluga-platform` chart. Each OSS stays the source of its own state; Manager reads the Kubernetes API, Flink REST and Lakekeeper to show service health, pipelines and data assets in one place. See [Control Plane Architecture](/oss/en/beluga/manager-architecture).

## Decision records

Platform ADRs live in `docs/adr/` in the repository. At v0.2.0 they are 0001 (Vagrant, k3s, GitOps), 0002 (bootstrap-time random credentials), 0003 (data platform plane), 0004 (DuckDB as a complementary analytics engine), 0005 (consolidating beluga-manager into the monorepo), 0006 (gateway SSO and OIDC), 0007 (dbt Core transformation layer), 0008 (Iceberg maintenance service identity), 0010 (Manager Lakekeeper read identity) and 0011 (vmalert and Alertmanager alerting).
