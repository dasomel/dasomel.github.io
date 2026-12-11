---
title: Platform Overview
description: Scope and v0.2.0 state of Beluga, which deploys a Kafka (+CDC) → Flink → Iceberg → Trino/Superset → Airflow data platform on local k3s with IaC and GitOps.
project: Beluga
path: beluga/overview
order: 1500
lastModified: 2026-12-11
---

# Platform Overview

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

**Beluga** is a personal / learning-scale project that builds its own k3s cluster on local VMs and deploys a Kafka (+CDC) → Flink → Iceberg lakehouse → Trino/Superset → Airflow data platform on it as IaC (Vagrantfile + Helm + Argo CD GitOps). Upstream components are not built or vendored; each is pulled from its own registry at deploy time. The exceptions are a few images this repository publishes to GHCR and pins by digest (Beluga Flink with connector JARs built in, the dbt runtime, and Manager).

It does not claim to be production-ready. Known limitations are recorded as they are in the repository's CHANGELOG and `docs/mistakes-log.md`.

## What it verifies

The goal is not installing individual OSS but proving that **data actually crosses the boundaries**. Two demos are deployed by default.

- **Clickstream**: synthetic event generator → Kafka `events.clickstream` → Flink sessionization → Iceberg `lake.events_enriched`
- **PostgreSQL CDC**: CNPG `shop` DB → Debezium → Kafka `cdc.shop.public.orders`/`customers` → Flink upsert mirroring → Iceberg `lake.orders`/`lake.customers`

Since v0.2.0 a dbt Core transformation layer (`silver_shop.orders`, `gold_shop.daily_revenue`) follows as an Airflow DAG.

## Components at a glance

| Layer | Components |
|---|---|
| Cluster | k3s (v1.36 channel), Cilium, MetalLB |
| Gateway and certificates | APISIX + etcd, cert-manager (internal CA) |
| GitOps | Argo CD app-of-apps, two charts `beluga-platform`/`beluga-data` |
| SSO and accounts | Keycloak + OpenLDAP (ldapium image) |
| Policy | OPA (Trino access control), OpenFGA (Lakekeeper authorization) |
| Ingestion and processing | Strimzi Kafka (KRaft) + Debezium, Flink Kubernetes Operator |
| Lakehouse | Lakekeeper (Iceberg REST), SeaweedFS (S3), CloudNativePG |
| Analytics and transformation | Trino, Superset, Airflow 3 (LocalExecutor), dbt Core |
| Observability | VictoriaMetrics, Grafana, vmalert, Alertmanager |
| Optional | OpenMetadata + OpenSearch, Trino worker (48GB+ profiles) |
| Control plane | Beluga Manager (`manager/`) |

`VERSIONS.md` at the repository root is the single source of truth for versions, images and licenses. Notable pins: Strimzi 1.1.0 (Kafka 4.3.0), Debezium 3.6.1.Final, Flink Operator 1.15.0 (runtime Flink 1.20.0), Lakekeeper v0.13.1, Trino 483, Airflow 3.3.0, Superset 6.1.0, Keycloak 26.7.1, PostgreSQL 17.6, VictoriaMetrics v1.155.0, Grafana 13.3.0.

## What changed in v0.2.0

v0.1.0 (2026-10-15) was the first tag, with the core pipeline, the policy compiler and the release evidence pipeline. The main changes in v0.2.0:

- **Beluga Manager on the cluster**: Keycloak PKCE login at `manager.<baseDomain>`, live state from Kubernetes, Flink and Lakekeeper, and SSO change requests through GitHub pull requests
- **Gateway and application SSO**: OIDC at APISIX for UIs without their own login (Flink UI, SeaweedFS filer, Lakekeeper UI); app-level OIDC for Argo CD, Trino, Superset, Airflow, OpenMetadata and Grafana
- **dbt transformation layer** and **Iceberg maintenance DAG**, each running under a narrowly scoped service identity
- **Observability**: VictoriaMetrics + Grafana, alerting with vmalert + Alertmanager
- **Hardening**: a WAL cap for the CDC replication slot, Flink Kubernetes HA, ephemeral-storage bounds on every container, detection of ArgoCD hook-only changes
- **More deployment paths**: Kakao Cloud (`csp/kakao-cloud/`) and a Colima single-node lab guide

Since v0.2.0, main has accumulated unreleased work such as per-namespace default-deny NetworkPolicies, moving Kafka to SCRAM-over-TLS and stricter supply-chain pinning. These docs describe released v0.2.0 behavior only.

## Current limitations (v0.2.0)

- Changes since 0.1.0 were verified live on a single-node Colima k3s; re-validation on the four-node Vagrant reference environment is deferred.
- Alertmanager ships with a null receiver: alerts fire and are visible in Grafana and Alertmanager but are not delivered anywhere.
- Flink HA cannot recover automatically from an unreadable checkpoint handle after storage loss, and there is no Flink alert yet (#412).
- Kafka TLS and authentication (#6) and fail-closed build dependencies (#103) remain open as accepted risks.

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
