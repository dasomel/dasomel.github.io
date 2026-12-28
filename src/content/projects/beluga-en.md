---
title: "Beluga"
description: "A local Kubernetes data platform connecting Kafka, CDC, Flink, Iceberg, Trino, Superset, and Airflow, with its unified control plane (manager/) in the same repository"
github: "https://github.com/dasomel/beluga"
tags: ["Kubernetes", "k3s", "Data Platform", "Kafka", "Debezium", "Flink", "Iceberg", "Trino", "Airflow", "dbt", "GitOps", "Control Plane"]
order: 10
type: "own"
featured: true
problem: "Each modern data-platform component is easy to deploy in isolation, but reproducing CDC, streaming, lakehouse, query, BI, and orchestration boundaries consistently is difficult on a local machine"
solution: "A reproducible k3s-based reference platform using Vagrant, Helm, and Argo CD GitOps, validated through real end-to-end clickstream and PostgreSQL CDC flows"
---

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

## Project Overview

**Beluga** is a Kubernetes-based self-hosted data platform for reproducing the full flow of a modern data platform in a personal development environment.

The point is not collecting individual OSS but **verifying the following data lifecycle in one reproducible environment**.

<Mermaid chart={`flowchart TB
  SRC["Source / PostgreSQL"] -->|"Debezium CDC"| KAFKA["Kafka"]
  GEN["Clickstream generator"] --> KAFKA
  KAFKA --> FLINK["Flink"]
  FLINK --> ICEBERG["Iceberg Lakehouse"]
  ICEBERG --> DBT["dbt (Airflow DAG)"]
  DBT --> ICEBERG
  ICEBERG --> TRINO["Trino"]
  TRINO --> SUPERSET["Superset"]`} />

Beluga does not claim to be a "production-scale data platform". It is a **personal / learning-scale reference platform** for experimenting locally with how a data platform integrates, its permission model, its storage/query boundaries and GitOps operating patterns.

## Platform Components

| Area | Components | Role |
|---|---|---|
| Cluster | k3s + Cilium + MetalLB | Local Kubernetes base |
| Gateway | APISIX (standalone) + Ingress Controller, cert-manager | UI and API entrypoint, internal CA |
| GitOps | Argo CD | App-of-Apps declarative deployment |
| Identity | Keycloak + OpenLDAP | Authentication, group-based access, gateway and app SSO |
| Policy | OPA + OpenFGA | Trino access policy and lakehouse authorization |
| Streaming | Strimzi Kafka + Debezium | Event streaming / CDC |
| Processing | Flink Kubernetes Operator | Stateful stream processing (Kubernetes HA) |
| Catalog | Lakekeeper | Iceberg REST catalog |
| Storage | SeaweedFS | S3-compatible object storage |
| Database | CloudNativePG | PostgreSQL source / metadata DB |
| Query | Trino | Distributed SQL over Iceberg |
| BI | Superset | Analytics and dashboards |
| Transformation | dbt Core | Silver/gold medallion transformations |
| Orchestration | Airflow 3 | dbt runs, Iceberg maintenance DAG |
| Optional governance | OpenMetadata + OpenSearch | Metadata / lineage |
| Observability | VictoriaMetrics + Grafana, vmalert + Alertmanager, VictoriaLogs + Fluent Bit | Metrics, SSO dashboards, alerting, audit logs |

The single source of truth for exact versions/images/licenses is the repository's [`VERSIONS.md`](https://github.com/dasomel/beluga/blob/v0.3.0/VERSIONS.md). Notable pins at v0.3.0: Kubernetes v1.36.7 (k3s v1.36.7+k3s1), Cilium 1.20.5, MetalLB 0.16.2, cert-manager 1.21.3, Argo CD 3.6.4, APISIX 3.21.0 (Ingress Controller 2.2.0), Strimzi 1.3.1 (Kafka 4.3.2), Debezium 3.7.1.Final, Flink Kubernetes Operator 1.16.1 (runtime Flink 2.3.1), Lakekeeper v0.15.1, SeaweedFS 4.57, CloudNativePG 1.30.2 (PostgreSQL 18.7), Trino 484, Airflow 3.4.0, Superset 6.1.0, Keycloak 26.8.2, OPA 1.23.0, OpenFGA v1.23.0, VictoriaMetrics v1.158.0, VictoriaLogs v1.57.0, Fluent Bit 5.2.1, Alertmanager v0.35.1, Grafana 13.3.2, OpenMetadata 2.1.1 / OpenSearch 3.10.1 (off by default).

## Key Design Points

### 1. Kubernetes as the common operating boundary

Helm and Operators keep every data component on Kubernetes resources instead of a different install method for each. Beluga's main charts are layered as `beluga-platform` and `beluga-data`.

### 2. GitOps as the real deployment contract

Argo CD App-of-Apps deploys the platform and data layers declaratively, and both Applications run with `selfHeal`. That makes it possible to compare Git state with real cluster state, rather than "it worked once locally". The charts also render hook hashes so that a commit changing only hooks still shows up as drift.

### 3. Two scenarios verify the data path

- **Clickstream demo** — synthetic events → Kafka → Flink → Iceberg → Trino/Superset
- **PostgreSQL CDC** — PostgreSQL → Debezium → Kafka → Flink → Iceberg → dbt silver/gold

This checks that real data crosses the boundaries, not just that charts install.

### 4. Service identities get only what they need

dbt (`svc-dbt`), Iceberg maintenance (`maintenance`) and Manager's catalog reader (`manager-catalog-reader`), query history (`manager-query-history`) and dbt result reader (`svc-manager-quality-reader`) each have a dedicated Keycloak client and minimal grants, compiled from the declarations in `policies/`.

## Architecture

<Mermaid chart={`flowchart TB
  subgraph CLUSTER["Beluga local cluster"]
    EDGE["Gateway · Identity · Policy"]
    KAFKA["Kafka / CDC"]
    PLATFORM["Platform Services · Observability"]
    FLINK["Flink"]
    LAKE["Lakekeeper + SeaweedFS"]
    TRINO["Trino"]
    SUPERSET["Superset"]
    AIRFLOW["Airflow · dbt"]
    MANAGER["Beluga Manager"]
    EDGE --> KAFKA
    EDGE --> PLATFORM
    KAFKA --> FLINK
    FLINK --> LAKE
    LAKE --> TRINO
    TRINO --> SUPERSET
    AIRFLOW -.-> LAKE
    MANAGER -.-> FLINK
    MANAGER -.-> LAKE
  end`} />

## Local Resource Model

Beluga is not a tiny demo. It runs four VMs and a full data stack together.

- 32GB host RAM minimum
- 48GB+: larger profile with OpenMetadata and Trino workers
- 64GB+: more worker memory
- VMware Fusion (ARM64) or VirtualBox (AMD64)
- The repository default is profile 32, and `configs/cluster.env` hard-codes it, so host RAM auto-selection and the `BELUGA_PROFILE` environment variable do not take effect; edit that file to pick another profile
- Besides Vagrant, there is a Kakao Cloud deployment path and a Colima single-node lab guide

This makes Beluga, unlike a project such as Kube-Ready-Box that provides a node baseline, a **higher-level reference environment that shows the integration cost of a complete data platform at once**.

## Verification

Beluga separates rendering success from real runtime behavior. `make validate` checks rendering and static contracts without a cluster, and `make test` runs 56 check scripts in order, some of which skip when a precondition is missing.

<Mermaid chart={`flowchart TB
  TEST["make test"] --> CORE["01-05 · cluster, Kafka+CDC, Flink+Iceberg, Trino, Airflow"]
  CORE --> AUTHZ["06-17 · authz, gateway, TLS, Flink SQL, policy compiler seam, netpol"]
  AUTHZ --> SSO["18-26 · profiles, Kakao, SSO, Manager audit/SSO change"]
  SSO --> DATA["27-31 · dbt, Iceberg maintenance, CDC WAL, Manager assets, alerting"]
  DATA --> OPS["32-38 · clock, pipeline E2E, backup/restore, DNS, remote logging"]
  OPS --> SEC["39-56 · default-deny, Kafka TLS, audit logs, CA, query latency"]`} />

Each step checks that real APIs and data flows are in the expected state, not merely that services are installed.

## Security and Credentials

Passwords are not committed to the repository. Bootstrap generates credentials into Kubernetes Secrets, and Helm receives references rather than the values themselves. By default `scripts/credentials.sh` shows only names, accounts and Secret locations; secret values are printed only with `--show`, `--show-all` or `--raw`.

`policies/` is kept as a separate source of truth so that Keycloak, Rego and PostgreSQL grant outputs stay consistent. Dockerfile base images are pinned by digest, and Trivy HIGH findings block.

## Operations Agent (read-only PoC)

As the first safe-execution slice for issue #108, `scripts/agent/operations_agent.py` inspects the cluster, collects failure signals, and produces remediation **proposals only, without mutating the cluster**.

- The execution path follows OpenForge Agent Execution Security principles: request → resolve fixed tool/target → canonical invocation digest → risk classification → request-side authorization → fixed argv executor (read-only only) → result hashing/findings → evidence record.
- `configs/operations-agent-policy.json` declares a risk class per tool — `cluster.nodes`/`cluster.pods`/`cluster.events`/`gitops.applications` are `read-only-diagnostic` and executable, while `data.mutate`/`external.http`/`platform.privileged` are `approvalRequired: true` and `executable: false` in the PoC. An approval flag does not make a disabled class executable.
- Safety invariants: no free-form shell/model-generated `kubectl` arguments reach execution — only code-owned argv defined in the script does; an isolated kubeconfig is required instead of the shared `~/.kube/config`; the Kubernetes context must always be `beluga`; evidence stores hashes/byte counts/status rather than raw output.
- The design has seven roles (cluster-inspector, data-service-inspector, identity-inspector, storage-inspector, observability-inspector, hypothesis-agent, verifier), but the current implementation covers only the shared read-only inspection boundary — per-role graph orchestration remains future work.
- `make test-agent` verifies the policy/security suite without a live cluster, backed by a permanent CI workflow (`operations-agent-security.yml`).

## Current Status

Beluga is a personal / learning-scale reference implementation.

- The latest release is v0.3.0 (2026-12-28). It updated every component including k3s, removed the gateway's etcd (APISIX standalone), and moved the Kubernetes API state to embedded etcd.
- It adds per-namespace default-deny NetworkPolicies, replaces the plaintext Kafka listener with SCRAM-over-TLS, moves backups to the CNPG Barman Cloud Plugin, keeps audit logs centrally for 90 days, and adds governance, dbt results, query history and platform alerts to Manager.
- When upgrading from v0.2.0: PostgreSQL 17 → 18 cannot be upgraded in place (do not sync a cluster whose data you need), in-place upgrade was not tested, a SQLite cluster needs `K3S_DATASTORE=sqlite`, and the Flink CRDs and some Secrets must be created first. See the [operations guide](/oss/en/beluga/operations).
- The Operations Agent only runs its read-only diagnostic profile; data-mutation, external-egress, and privileged-operation execution remain contractually disabled.

### Known limitations

- The only live evidence is one four-node Vagrant lab (32GB profile) destroyed and rebuilt on 2026-12-28; acceptance results for the tagged commit are recorded in upstream #757. An in-place upgrade of an existing cluster was not tested.
- The Airflow container uses more memory than before (3072Mi limit, 2.39GiB peak measured). The cause is unproven, and its request (1024Mi) is below real use, so it may be evicted first under node memory pressure.
- `master-1` uses about 111 to 123% of its allocatable memory (2026-12-28).
- Kafka uses TLS and SCRAM, but broker authorization is off, so any authenticated client can access every topic (#6), and topics have a single replica.
- etcd snapshots exist only on the `master-1` disk and restoring them was not tested. Restoring PostgreSQL from the off-node backup copy was never run either.
- OpenMetadata and OpenSearch are off by default, so their new versions were only rendered and reviewed, never run live.
- Alertmanager alerts show up in the Manager portal, but external receivers are off by default.
- Not run: manual UI compatibility checks, the PR steps of `tests/25` (no GitHub App Secret), and upgrade, rollback and load tests.

## Beluga Manager (`manager/`)

**Beluga Manager** is the unified control plane of the Beluga data platform. It used to be the separate repository `dasomel/beluga-manager`; on 2026-10-15, under [ADR-0005](https://github.com/dasomel/beluga/blob/main/docs/adr/0005-consolidate-beluga-manager-into-monorepo.md), it was consolidated with full history into the `manager/` directory of this repository, and the old repository was archived.

Kafka, Flink, Iceberg, Trino, and Airflow remain authoritative for their own resources. Manager does not clone their UIs; it connects their APIs through adapters to answer platform-level questions (which job leads to which table, which service is degraded).

| Domain | Role |
|---|---|
| Pipeline | Cross-service correlation of the Kafka → Flink → Iceberg → Trino flow |
| Data Asset | Catalog, schema, table, and query context |
| Service | Each OSS as a platform capability (identity, version, health, dependencies) |
| Operations | Health, events, resources, and dependencies in one context |

<Mermaid chart={`flowchart TB
  UI["Manager Web · PKCE login"] --> API["Domain API · JWT verification"]
  API --> K8S["Kubernetes API"]
  API --> FLINK["Flink REST"]
  API --> LK["Lakekeeper"]
  API --> GH["GitHub PR · SSO change"]
  API --> DB["Audit DB"]`} />

**Repository layout** — `manager/` is an npm workspace (`packages/domain-api`, `packages/policy-compiler`, `packages/web`) with its own `package.json` and lockfile. `manager-ci.yml` runs CI only for `manager/**` changes, and `manager-images.yml` publishes images to GHCR on merges to main. Manager changes are recorded in the platform release CHANGELOG.

**Policy compiler seam** — `manager/packages/policy-compiler` compiles the YAML in `policies/` into Keycloak configuration, Trino OPA Rego (`trino.rego`), and PostgreSQL DDL (`db-roles.sql`). Before consolidation, two workflows used external checkouts pinned to different SHAs; now test 14 and `ci.yml`/`release.yml` run the compiler from `manager/` in the same tree, so a compiler change and its regenerated artifacts land in one PR.

**Current maturity (v0.3.0)** — The `beluga-platform` chart deploys Manager at `manager.<baseDomain>`. Keycloak PKCE login and Bearer JWT verification are in place, and service health, events and resources come from the Kubernetes API, pipelines from Flink REST, and data-asset names from Lakekeeper. v0.3.0 added declared governance and the last dbt test results in the data catalog, your own query history, sink table freshness, the Superset SQL Lab handoff and a platform alerts screen. Admins can submit a change to an SSO endpoint's `allowedGroups` as a GitHub PR; a reconciler tracks it through merge and Argo CD rollout and records it in the audit DB. There are still no Kafka, Debezium or Airflow adapters, no node-level data-asset authorization and no general mutating actions.

The 22 open beluga-manager issues were transferred to #239-#260 in this repository (label `area:manager`). See the [overview](/oss/en/beluga/manager-overview), [architecture](/oss/en/beluga/manager-architecture), [development](/oss/en/beluga/manager-development), and [operations](/oss/en/beluga/manager-operations) docs. The background is covered in the blog post [Why we consolidated beluga-manager into the beluga monorepo](/en/posts/beluga-manager-monorepo-consolidation).

## Getting Started

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga
make up
make status
make test
```

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [Platform Overview](/oss/en/beluga/overview) | Scope, v0.3.0 changes, limitations |
| Architecture | [Pipeline Architecture](/oss/en/beluga/architecture) | Data flow and gateway, identity, policy, GitOps boundaries |
| Getting Started | [Cluster Setup](/oss/en/beluga/getting-started) | VM → k3s → GitOps bootstrap, DNS and TLS, verification |
| Operations | [Data Operations](/oss/en/beluga/operations) | DAG operation, observability and alerting, GitOps sync |
| Troubleshooting | [Troubleshooting](/oss/en/beluga/troubleshooting) | CDC WAL, Flink HA, hook changes, Colima, SQLite |
| Manager | [Manager Overview](/oss/en/beluga/manager-overview) | Scope and v0.3.0 state of the `manager/` control plane |
| Manager Architecture | [Control Plane Architecture](/oss/en/beluga/manager-architecture) | Data sources, authentication, SSO change flow, policy seam |
| Manager Development | [Local Development](/oss/en/beluga/manager-development) | `cd manager && npm install` |
| Manager Operations | [Deployment & Operations](/oss/en/beluga/manager-operations) | Chart layout, Secrets, live tests |

## Project Relationship

<Mermaid chart={`flowchart TB
  READY["kube-ready-box"] --> K8S["Beluga local Kubernetes"]
  K8S --> FLOW["Kafka → Flink → Iceberg → Trino → Superset"]
  FLOW --> MANAGER["manager/\nunified control plane · live read + SSO change PR"]`} />
