---
title: Data Operations Guide
description: Running the dbt and Iceberg maintenance DAGs, VictoriaMetrics/Grafana observability and vmalert alerts, GitOps sync and resource bounds.
project: Beluga
path: beluga/operations
order: 1503
lastModified: 2026-12-11
---

# Data Operations Guide

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

Guidance for day-to-day operation of the Beluga data platform. The repository's rule (`AGENTS.md`) is to run cluster commands with an isolated copy of the repo-local kubeconfig, never the shared `~/.kube/config`.

## Airflow DAGs

Airflow 3 in v0.2.0 runs on the LocalExecutor, and both DAGs are **created paused**. They have to be turned on explicitly.

| DAG | Schedule | Identity | What it does |
|---|---|---|---|
| `dbt_shop_medallion` | daily | `svc-dbt` | Builds `silver_shop.orders` and `gold_shop.daily_revenue` with the dbt image and records per-node results in `gold_shop.dbt_run_audit` |
| `iceberg_table_maintenance` | hourly, one active run | `svc-maintenance` (Keycloak client `maintenance`) | Compacts a fixed set of Iceberg tables and expires snapshots |

```bash
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags unpause dbt_shop_medallion
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags trigger dbt_shop_medallion --run-id "$DBT_RUN_ID"
```

The live tests `tests/27` (dbt) and `tests/28` (maintenance) never trigger a DAG; they observe the run passed in `DBT_RUN_ID`/`MAINT_RUN_ID`.

## Iceberg table maintenance

The maintenance DAG gets a token with Keycloak client credentials, connects to Trino (8443, TLS verified) and runs these procedures on five tables in turn.

```sql
ALTER TABLE iceberg.lake.orders EXECUTE optimize;
ALTER TABLE iceberg.lake.orders EXECUTE expire_snapshots(retention_threshold => '7d');
```

The tables are `lake.orders`, `lake.customers`, `lake.events_enriched`, `silver_shop.orders` and `gold_shop.daily_revenue`. On a fresh cluster without dbt outputs yet, `TABLE_NOT_FOUND` is skipped. Through wildcard-free `procedureGrants` in the policy compiler, this identity may only run `optimize` and `expire_snapshots` on those five tables (ADR-0008). Adding a table means changing both the DAG's list and `policies/resources.yaml`.

## Observability and alerting

- **VictoriaMetrics**: single-node, 7-day retention, 5Gi PVC, using its built-in scraper (no vmagent). Admin endpoints (`delete_series`, `snapshot`, ...) require a random key generated at bootstrap.
- **Grafana**: `grafana.<baseDomain>`, SSO login only, with roles mapped from Keycloak groups. The AGPL-3.0 exception is recorded as a license review, conditional on using the unmodified upstream image.
- **Scrape targets**: VictoriaMetrics and Grafana themselves, Argo CD components, cert-manager, OPA, kubelet (volume stats), cAdvisor (node root filesystem) and resource metrics, and the CNPG exporter (`postgres-main`, `manager-db`). Kafka, Flink and Trino metrics are not collected in v0.2.0.

vmalert rules live in `files/observability/rules/` of the `beluga-platform` chart.

| Group | Alerts |
|---|---|
| Pipeline | `ScrapeTargetDown`, `Watchdog` (always firing, to prove evaluation and delivery) |
| Storage | `NodeRootFilesystemLow`, `DataFilesystemLow` (PVC headroom), `NodeRootFilesystemMetricAbsent` |
| CDC WAL | `ReplicationSlotRetainedWALHigh` (warning 512MiB, critical 900MiB), `ReplicationSlotInactive`, `PgWalDirectoryLarge`, `WalArchiveBacklog` |

Alertmanager is internal-only and its default receiver is null. Until you configure a notification channel, alerts are not delivered anywhere. `tests/31` checks that Watchdog fires and that Alertmanager receives it.

## GitOps sync

- Both Applications run with `selfHeal: true`. To change the cluster, commit and push; a `kubectl apply` without a commit is reverted.
- A commit that changes only hooks still turns the Application OutOfSync thanks to the `*-hook-revision` ConfigMap hashes, so a full automated sync re-runs the hooks. Do not patch an Application's `operation` while an automated sync may be running; that creates a partial sync that skips hooks.
- `make drift-live` checks GitOps drift on the live cluster read-only (needs `KUBECONFIG`). Its classes and exit codes are in the [Operations Tooling Reference](/oss/en/beluga/tooling).
- OpenMetadata and the Trino worker of the 48/64GB profiles are managed by Argo CD through `gitops/values/profile-full.yaml` and the `gitops/profiles/full` overlay. When the profile changes, bootstrap applies only the root Application.

## PostgreSQL backups

The CNPG cluster `postgres-main` of `beluga-data` (namespace `database`) keeps WAL and data, gzip-compressed, in the SeaweedFS bucket `beluga-postgres-backups` through the barman object store, with a retention policy of `30d`. The `ScheduledBackup` `postgres-main-backup` runs daily with cron `0 0 2 * * *` (six fields, seconds included). The bucket is created by a hook Job using a dedicated identity that has Admin rights on that bucket only; the backup identity itself has no Admin rights. The bucket is created without Object Lock.

`scripts/ci/check-postgres-backup-config.py` checks the backup settings (secretKeyRef, WAL archiving, retention) statically in `make validate`. The v0.2.0 repository has no script or manifest that automates a restore, and the Manager audit DB (`manager-db`) has no backup configured.

## Resource bounds

Since v0.2.0 every disk-backed `emptyDir` has a `sizeLimit`, every container has an ephemeral-storage request and limit, and chart-owned namespaces get a LimitRange default. LimitRange applies at pod creation, so operator-created pods that existed before the upgrade need a restart to get bounds. When this change syncs, both single-instance CNPG clusters restart.

## Release evidence

Pushing a SemVer tag (`vX.Y.Z`) starts the release workflow. After it checks main ancestry and passes vulnerability scans, `make lint` and `make validate` (including the license-change gate), it produces a CycloneDX SBOM, a license inventory, a platform asset inventory, a checksummed evidence bundle and GitHub build provenance. Locally, `make release-evidence` (needs `RELEASE_VERSION` and `RELEASE_COMMIT`) builds the same bundle, and `make release-evidence-verify` verifies it offline. The full list of gates is in [Validation & Security Gates](/oss/en/beluga/validation-gates).
