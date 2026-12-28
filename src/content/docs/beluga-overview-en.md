---
title: Platform Overview
description: Scope and v0.3.0 state of Beluga, which deploys a Kafka (+CDC) → Flink → Iceberg → Trino/Superset → Airflow data platform on local k3s with IaC and GitOps.
project: Beluga
path: beluga/overview
order: 1500
lastModified: 2026-12-28
---

# Platform Overview

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

**Beluga** is a personal / learning-scale project that builds its own k3s cluster on local VMs and deploys a Kafka (+CDC) → Flink → Iceberg lakehouse → Trino/Superset → Airflow data platform on it as IaC (Vagrantfile + Helm + Argo CD GitOps). Upstream components are not built or vendored; each is pulled from its own registry at deploy time. The exceptions are a few images this repository publishes to GHCR and pins by digest (Beluga Flink with connector JARs built in, Beluga Debezium Connect with only the PostgreSQL connector, the dbt runtime, and Manager).

It does not claim to be production-ready. Known limitations are recorded as they are in the repository's CHANGELOG and `docs/mistakes-log.md`.

## What it verifies

The goal is not installing individual OSS but proving that **data actually crosses the boundaries**. Two demos are deployed by default.

- **Clickstream**: synthetic event generator → Kafka `events.clickstream` → Flink sessionization → Iceberg `lake.events_enriched`
- **PostgreSQL CDC**: CNPG `shop` DB → Debezium → Kafka `cdc.shop.public.orders`/`customers` → Flink upsert mirroring → Iceberg `lake.orders`/`lake.customers`

Since v0.2.0 a dbt Core transformation layer (`silver_shop.orders`, `gold_shop.daily_revenue`) follows as an Airflow DAG.

## Components at a glance

| Layer | Components |
|---|---|
| Cluster | k3s v1.36.7 (embedded etcd), Cilium, MetalLB |
| Gateway and certificates | APISIX (standalone) + Ingress Controller, cert-manager (internal CA) |
| GitOps | Argo CD app-of-apps, two charts `beluga-platform`/`beluga-data` |
| SSO and accounts | Keycloak + OpenLDAP (ldapium image) |
| Policy | OPA (Trino access control), OpenFGA (Lakekeeper authorization) |
| Ingestion and processing | Strimzi Kafka (KRaft) + Debezium, Flink Kubernetes Operator |
| Lakehouse | Lakekeeper (Iceberg REST), SeaweedFS (S3), CloudNativePG |
| Analytics and transformation | Trino, Superset, Airflow 3 (LocalExecutor), dbt Core |
| Observability | VictoriaMetrics, Grafana, vmalert, Alertmanager, VictoriaLogs + Fluent Bit |
| Optional | OpenMetadata + OpenSearch, Trino worker (48GB+ profiles) |
| Control plane | Beluga Manager (`manager/`) |

`VERSIONS.md` at the repository root is the single source of truth for versions, images and licenses. Notable v0.3.0 pins: Kubernetes v1.36.7 (k3s v1.36.7+k3s1), Cilium 1.20.5, MetalLB 0.16.2, cert-manager 1.21.3, Argo CD 3.6.4, APISIX 3.21.0 (Ingress Controller 2.2.0), Strimzi 1.3.1 (Kafka 4.3.2), Debezium 3.7.1.Final, Flink Kubernetes Operator 1.16.1 (runtime Flink 2.3.1), Lakekeeper v0.15.1, SeaweedFS 4.57, CloudNativePG 1.30.2 (PostgreSQL 18.7), Trino 484, Airflow 3.4.0, Superset 6.1.0, Keycloak 26.8.2, OPA 1.23.0, OpenFGA v1.23.0, VictoriaMetrics v1.158.0, VictoriaLogs v1.57.0, Fluent Bit 5.2.1, Alertmanager v0.35.1, Grafana 13.3.2, OpenMetadata 2.1.1 / OpenSearch 3.10.1 (off by default).

## What changed in v0.3.0

v0.1.0 (2026-10-15) was the first tag, and v0.2.0 (2026-11-14) added Manager on the cluster, gateway and app SSO, the dbt transformation layer, Iceberg maintenance, and observability with alerting. The main changes in v0.3.0:

- **Every component updated**: k3s v1.36.7+k3s1, PostgreSQL 18 (needs a rebuild), Flink 2.3.1, Trino 484 and more
- **Gateway and datastore**: APISIX runs standalone so etcd is gone, and the Kubernetes API state moved from SQLite to embedded etcd
- **Network and transport security**: per-namespace default-deny, the plaintext Kafka listener replaced by SCRAM-over-TLS, PKCE (S256) on the gateway
- **Backups and observability**: CNPG Barman Cloud Plugin, `manager-db` backups and an off-node copy, service, database and certificate alerts, a central audit log store
- **Credentials**: `scripts/credentials.sh` no longer prints secret values by default
- **Manager**: declared governance and dbt test results in the data catalog, query history, a platform alerts screen

Before upgrading, read the [upgrade notes from v0.2.0 to v0.3.0 in the operations guide](/oss/en/beluga/operations).

## Current limitations (v0.3.0)

- The only live evidence is one four-node Vagrant lab (32GB profile) destroyed and rebuilt on 2026-12-28; acceptance results for the tagged commit are recorded in upstream #757. An in-place upgrade of an existing cluster was not tested.
- The Airflow container uses more memory than before (3072Mi limit, 2.39GiB peak measured). The cause is unproven, and its request (1024Mi) is below real use, so it may be evicted first under node memory pressure.
- `master-1` uses about 111 to 123% of its allocatable memory (2026-12-28).
- Kafka uses TLS and SCRAM, but broker authorization is off, so any authenticated client can access every topic (#6), and topics have a single replica.
- etcd snapshots exist only on the `master-1` disk and restoring them was not tested. Restoring PostgreSQL from the off-node backup copy was never run either.
- OpenMetadata and OpenSearch are off by default, so their new versions were only rendered and reviewed, never run live.
- Alertmanager alerts show up in the Manager portal, but external receivers are off by default.
- Not run: manual UI compatibility checks, the PR steps of `tests/25` (no GitHub App Secret), and upgrade, rollback and load tests.

## Read next

- [Pipeline Architecture](/oss/en/beluga/architecture)
- [Cluster Setup Guide](/oss/en/beluga/getting-started)
- [Data Operations Guide](/oss/en/beluga/operations)
- [Troubleshooting Guide](/oss/en/beluga/troubleshooting)
- [Chart Values Reference](/oss/en/beluga/chart-values)
- [Policy Declarations & Compiler](/oss/en/beluga/policy)
- [Data Governance & Quality Checks](/oss/en/beluga/data-governance)
- [Operations Tooling Reference](/oss/en/beluga/tooling)
- [Validation & Security Gates](/oss/en/beluga/validation-gates)
- [Manager Overview](/oss/en/beluga/manager-overview)
