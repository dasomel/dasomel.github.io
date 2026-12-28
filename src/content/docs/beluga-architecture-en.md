---
title: Pipeline Architecture
description: The CDC/clickstream → Kafka → Flink → Iceberg → dbt/Trino/Superset data flow and the gateway, identity, policy, GitOps and observability boundaries.
project: Beluga
path: beluga/architecture
order: 1501
lastModified: 2026-12-28
---

# Pipeline Architecture

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Beluga combines Kafka-based streaming with an Iceberg lakehouse. The table and topic names below were checked against the `beluga-data` chart's Flink SQL (`files/flink-sql/`) and the `dbt/` project.

## Data path

<Mermaid chart={`flowchart TB
  GEN["clickstream-gen"] -->|"events.clickstream"| KAFKA["Kafka (Strimzi, KRaft) · TLS+SCRAM 9095"]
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

- **Ingestion**: Debezium Kafka Connect (Beluga's own `beluga-debezium-connect` image with only the PostgreSQL connector) sends `orders` and `customers` from the `shop` DB to the `cdc.shop.public.*` topics, and the synthetic clickstream generator writes to `events.clickstream`. The three source topics are declared as Strimzi `KafkaTopic`s with 7-day retention. Debezium writes a 10 s heartbeat and CNPG caps the WAL a slot can retain with `max_slot_wal_keep_size=1GB`.
- **Kafka listeners**: the deployed profiles of the 3 brokers have a single internal TLS listener (9095, SCRAM-SHA-512). Plaintext 9092 remains only in the explicit insecure development profile, and the external listener (9094, NodePort 30094) is gone. Brokers flush every append to disk before acknowledging (`log.flush.interval.messages: 1`). Broker authorization is off, so any authenticated client can access every topic, and topics have a single replica.
- **Stream processing**: a Helm hook Job submits three Flink SQL files (`events_sessionization`, `cdc_orders`, `cdc_customers`) to a Flink 2.3.1 session cluster. The Beluga Flink image has the Kafka and Iceberg connector JARs built in, so pods do not download them from Maven Central at start. Kubernetes HA with checkpoints on SeaweedFS lets jobs resume from committed offsets after a JobManager restart, and a JobManager init container finds broken HA checkpoint handles and by default (`repair`) backs them up and removes them.
- **Lakehouse**: the Iceberg catalog is Lakekeeper (REST) and the data lives in SeaweedFS S3. OpenFGA handles Lakekeeper authorization. The PostgreSQL backup buckets are continuously copied to a second SeaweedFS on another worker node. It is neither an off-cluster backup nor protection against deletion.
- **Transformation**: the `dbt_shop_medallion` DAG runs the dbt image with a KubernetesPodOperator and builds `silver_shop.orders` from `lake.orders`, then `gold_shop.daily_revenue`. Its identity `svc-dbt` can write only those two schemas, and per-node run results are kept in `gold_shop.dbt_run_audit` for 90 days. The `iceberg_table_maintenance` DAG runs hourly at minute 30.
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

- **Gateway**: every HTTP UI is served under `*.local.beluga.internal` (chart value `baseDomain`) over HTTPS 443. Port 80 redirects to 443 with a 301, and certificates come from the cluster's internal CA. APISIX 3.21.0 runs in API-driven standalone mode without etcd, and APISIX Ingress Controller 2.2.0 (with the ADC sidecar) pushes routes and certificates into its in-memory configuration (one-minute sync loop). The exact delay after an APISIX restart has not been measured. The gateway access log omits query strings, and the gateway OIDC login routes use PKCE (S256).
- **SSO**: the declarative source is `gitops/values/sso.yaml`. UIs without their own login (Flink UI, SeaweedFS filer, Lakekeeper UI) are protected by APISIX `openid-connect` (Flink and the filer admit only the `admins`/`engineers` groups); Argo CD, Trino, Superset, Airflow, OpenMetadata, Grafana and Manager handle OIDC themselves.
- **Policy**: `manager/packages/policy-compiler` compiles the group, role and resource YAML in `policies/` into Keycloak configuration, Trino OPA Rego and PostgreSQL grant DDL. dbt (`svc-dbt`), Iceberg maintenance (`maintenance`), the Manager catalog reader (`manager-catalog-reader`) and the Manager quality reader (`svc-manager-quality-reader`) are service identities with only the grants they need. Only `admins` can view and kill other users' Trino queries, which exposes literals in the query text.
- **GitOps**: both Argo CD Applications run with `selfHeal: true`, so a `kubectl apply` without a commit is reverted. Each chart renders a `*-hook-revision` ConfigMap with a hash per hook, so a commit that changes only hooks still makes the Application OutOfSync.
- **Observability**: VictoriaMetrics (single-node, 7-day retention) collects metrics with its built-in scraper, and Grafana is SSO-only with roles mapped from groups. vmalert evaluates alerts for node, PVC and CDC WAL, services down and Kafka brokers, CNPG backups, certificate expiry, ArgoCD sync, Flink jobs and checkpoints, and log collection; Alertmanager sends them to Manager's platform alerts view. The external notification receiver is off by default, and many alerts have not been seen firing live.
- **Audit log store**: VictoriaLogs v1.57.0 (90-day retention) and a Fluent Bit 5.2.1 DaemonSet in the `log-collection` namespace collect OPA decision logs, APISIX access logs, Lakekeeper audit events and Keycloak logs. It has neither a separate failure domain nor Object Lock, so it is not tamper-resistant audit evidence, and the CHANGELOG records this store as not verified live.
- **Network**: the charts' workload namespaces have ingress and egress default deny plus allow policies for the needed flows ([Validation & Security Gates](/oss/en/beluga/validation-gates)).
- **Cluster**: k3s v1.36.7+k3s1; a new cluster keeps Kubernetes API state in embedded etcd (still one server). etcd snapshots exist only on the `master-1` disk and restoring them has not been tested. The database is PostgreSQL 18 (CNPG).

## Control plane

Beluga Manager (`manager/`) is deployed into the `platform-system` namespace by the `beluga-platform` chart. Each OSS stays the source of its own state; Manager reads the Kubernetes API, Flink REST and Lakekeeper to show service health, pipelines and data assets in one place. The data catalog also shows declared governance information (owning team, classification, retention, lineage) and the last dbt test results. See [Control Plane Architecture](/oss/en/beluga/manager-architecture).

## Decision records

Platform ADRs live in `docs/adr/` in the repository. At v0.3.0 they are 0001 (Vagrant, k3s, GitOps), 0002 (bootstrap-time random credentials), 0003 (data platform plane), 0004 (DuckDB as a complementary analytics engine), 0005 (consolidating beluga-manager into the monorepo), 0006 (gateway SSO and OIDC), 0007 (dbt Core transformation layer), 0008 (Iceberg maintenance service identity), 0010 (Manager Lakekeeper read identity), 0011 (vmalert and Alertmanager alerting), 0012 (Manager query history identity), 0013 (PostgreSQL grants epilogue ownership), 0014 (Kubernetes security baseline), 0015 (Manager catalog governance and quality), 0016 (central audit log store) and 0017 (k3s embedded etcd).
