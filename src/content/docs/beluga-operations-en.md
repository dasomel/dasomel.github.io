---
title: Data Operations Guide
description: Running the dbt and Iceberg maintenance DAGs, VictoriaMetrics/Grafana observability and vmalert alerts, GitOps sync and resource bounds.
project: Beluga
path: beluga/operations
order: 1503
lastModified: 2026-12-28
---

# Data Operations Guide

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Guidance for day-to-day operation of the Beluga data platform. The repository's rule (`AGENTS.md`) is to run cluster commands with an isolated copy of the repo-local kubeconfig, never the shared `~/.kube/config`.

## Upgrade notes: v0.2.0 → v0.3.0

**An in-place upgrade of an existing cluster was not tested.** The only live evidence for v0.3.0 is one four-node Vagrant lab (32GB profile) destroyed and rebuilt on 2026-12-28. Argo CD tracks the default branch, so an existing cluster gets the new images as soon as it syncs.

- **PostgreSQL 17 → 18 cannot be upgraded in place.** PostgreSQL 18 cannot start on version 17 data. Do not sync this release onto a cluster holding PostgreSQL 17 data you need. Rebuild the cluster (`make down`, then `make up`; data is deleted) or dump and restore the data yourself; there is no migration runbook. The operator's in-place upgrade Job ended in `Error` the one time it was observed.
- **k3s datastore**: on an existing SQLite cluster `make up` stops until `configs/cluster.env` sets `K3S_DATASTORE=sqlite`. To move to etcd, rebuild or convert it yourself (ADR-0017).
- **Flink operator CRDs**: Helm does not update `crds/`. Apply the 1.16.1 CRDs yourself with `kubectl apply --server-side` before the operator moves off 1.15.0 (otherwise `flinkVersion: v2_3` is rejected). The operator itself changes when bootstrap is rerun.
- **Flink jobs**: `flink-sql-submit` skips submission while the pipeline jobs are active, so cancel the running jobs once for the new catalog option (`token-exchange-enabled=false`) to apply.
- **What must exist before syncing** (`make up` handles all of it):

```bash
bash scripts/gitops/install-barman-cloud-plugin.sh                        # Barman Cloud Plugin
bash scripts/gitops/01-argocd-bootstrap.sh --manager-db-secrets-only      # manager-db accounts and backup S3 credential
bash scripts/gitops/01-argocd-bootstrap.sh --airflow-log-secrets-only     # Airflow remote log credential
bash scripts/gitops/01-argocd-bootstrap.sh --alert-receiver-secrets-only  # Alertmanager portal receiver
bash scripts/gitops/01-argocd-bootstrap.sh --shop-generator-secrets-only  # shop CDC generator on the lab
```

  `keycloak-manager-quality-reader-secret` has no dedicated option: rerun the full bootstrap or turn off `managerQualityReader.enabled`. Without it the new Manager pod cannot start and the whole `beluga-platform` sync stops there.

- **Kafka**: the plaintext listener (9092) and the optional external listener (9094, NodePort 30094) are gone. Clients use 9095 with TLS and SCRAM, and `externalListenerEnabled: true` fails the render.
- **Gateway**: APISIX runs standalone without etcd, and the controller pushes routes and certificates again in a one-minute sync loop. The delay after an APISIX restart was not measured.
- **Other behavior changes**: `scripts/credentials.sh` no longer prints values by default, the `admins` role cannot create schemas, publications or extensions in `shop`, and `dbt build` deletes `dbt_run_audit` rows older than 90 days (irreversible once older snapshots expire after 7 days). The Airflow triggerer is off by default, so the UI showing it as unhealthy is expected.
- **Clusters with OpenMetadata on**: the 1.13 → 2.1 database migration and the OpenSearch 2 → 3 data directory path were not tested. Recreate the index PVC and the `openmetadata` database.

## Airflow DAGs

Airflow 3.4.0 in v0.3.0 runs on the LocalExecutor (parallelism 4), and both DAGs are **created active**. Clusters where they were registered earlier keep them paused, so turn them on yourself. Task logs are kept in the SeaweedFS bucket `airflow-logs`.

| DAG | Schedule | Identity | What it does |
|---|---|---|---|
| `dbt_shop_medallion` | daily | `svc-dbt` | Builds `silver_shop.orders` and `gold_shop.daily_revenue` with the dbt image and records per-node results in `gold_shop.dbt_run_audit` (90-day retention). Retries twice, 10 minutes apart |
| `iceberg_table_maintenance` | hourly at :30, one active run | `svc-maintenance` (Keycloak client `maintenance`) | Compacts a fixed set of Iceberg tables and expires snapshots |

```bash
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags unpause dbt_shop_medallion
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags trigger dbt_shop_medallion --run-id "$DBT_RUN_ID"
```

The live tests `tests/27` (dbt) and `tests/28` (maintenance) never trigger a DAG; they observe the run passed in `DBT_RUN_ID`/`MAINT_RUN_ID`.

## Iceberg table maintenance

The maintenance DAG gets a token with Keycloak client credentials, connects to Trino (8443, TLS verified) and runs these procedures on six tables in turn.

```sql
ALTER TABLE iceberg.lake.orders EXECUTE optimize;
ALTER TABLE iceberg.lake.orders EXECUTE expire_snapshots(retention_threshold => '7d');
```

The tables are `lake.orders`, `lake.customers`, `lake.events_enriched`, `silver_shop.orders`, `gold_shop.daily_revenue` and `gold_shop.dbt_run_audit`. On a fresh cluster without dbt outputs yet, `TABLE_NOT_FOUND` is skipped, and if one table fails with a Trino query error the others are still maintained before the task fails. Through wildcard-free `procedureGrants` in the policy compiler, this identity may only run `optimize` and `expire_snapshots` on those six tables (ADR-0008). Adding a table means changing both the DAG's list and `policies/resources.yaml`.

## Observability and alerting

- **VictoriaMetrics** v1.158.0: single-node, 7-day retention, 5Gi PVC, using its built-in scraper (no vmagent). Admin endpoints (`delete_series`, `snapshot`, ...) require a random key generated at bootstrap.
- **Grafana**: `grafana.<baseDomain>`, SSO login only, with roles mapped from Keycloak groups. The AGPL-3.0 exception is recorded as a license review, conditional on using the unmodified upstream image.
- **Scrape targets**: VictoriaMetrics and Grafana themselves, Argo CD components, cert-manager, OPA, Flink, kubelet, cAdvisor and resource metrics, the CNPG exporter (`postgres-main`, `manager-db`), the central log store and collector, and the backup copy followers. Kafka and Trino own metrics are not collected.
- **Central log store**: VictoriaLogs (90-day retention, 20Gi PVC, 16GiB data cap) and Fluent Bit collect OPA decision logs, APISIX access logs, Lakekeeper audit events and Keycloak logs. It has no separate failure domain and no Object Lock, so it is not tamper-resistant.

vmalert rules live in `files/observability/rules/` of the `beluga-platform` chart.

| Group | Alerts |
|---|---|
| Pipeline | `ScrapeTargetDown`, `Watchdog`, Flink job and checkpoint alerts (`FlinkNoRunningJobs`, `FlinkJobMissing`, `FlinkCheckpointsStalled` and others), node memory, container restarts, `ArgoCDAppOutOfSync`/`ArgoCDAppUnhealthy` |
| Services | `ServiceDown`, `KafkaBrokerMissing`, `KafkaQuorumLost`, `KafkaAllBrokersDown` |
| Storage | `NodeRootFilesystemLow`, `DataFilesystemLow` (PVC headroom), `KubeletPodEvictions`, `BackupCopySyncStalled` |
| CDC WAL | `ReplicationSlotRetainedWALHigh` (warning 512MiB, critical 900MiB), `ReplicationSlotInactive`, `PgWalDirectoryLarge`, `WalArchiveBacklog` |
| Database | `CNPGDatabaseDown`, base backup failed, older than 26 hours, never succeeded or metrics missing |
| Certificates | `CertificateNotReady`, `CertificateRenewalOverdue`, `CertificateExpiringSoon`, consumers started before a CA or leaf renewal |
| Logs | `LogStoreDown`, collection stopped, delivery failing, disk near its cap |

Alertmanager is internal-only. In v0.3.0 the internal portal receiver is on, so alerts appear on the **platform alerts** screen of Beluga Manager (kept 30 days), with `Watchdog` kept as a heartbeat. External webhook or Slack receivers are off by default, so nothing leaves the cluster until you configure one. `tests/31` checks Watchdog and portal delivery. Some of the new rules (services, database, certificates and so on) have not been seen firing live.

## GitOps sync

- Both Applications run with `selfHeal: true`. To change the cluster, commit and push; a `kubectl apply` without a commit is reverted.
- A commit that changes only hooks still turns the Application OutOfSync thanks to the `*-hook-revision` ConfigMap hashes, so a full automated sync re-runs the hooks. Do not patch an Application's `operation` while an automated sync may be running; that creates a partial sync that skips hooks.
- `make drift-live` checks GitOps drift on the live cluster read-only (needs `KUBECONFIG`). Its classes and exit codes are in the [Operations Tooling Reference](/oss/en/beluga/tooling). There are also `ArgoCDAppOutOfSync` (30 min) and `ArgoCDAppUnhealthy` (15 min) alerts.
- OpenMetadata and the Trino worker of the 48/64GB profiles are managed by Argo CD through `gitops/values/profile-full.yaml` and the `gitops/profiles/full` overlay. When the profile changes, bootstrap applies only the root Application.

## PostgreSQL backups

Both CNPG clusters (PostgreSQL 18.7) keep WAL and base backups on SeaweedFS for 30 days through the Barman Cloud Plugin.

| Cluster | Bucket | Schedule |
|---|---|---|
| `database/postgres-main` | `beluga-postgres-backups` | daily 02:00 |
| `platform-system/manager-db` (audit DB) | `beluga-manager-db-backups` | daily 02:30 |

- A second small SeaweedFS (`seaweedfs-backup-copy`) follows both buckets on another node with `filer.sync`. Deletions are followed too, so it is only a second failure domain inside the cluster, not delete protection or an off-cluster backup. **Restoring from the copy has never been run.**
- A restore drill, `RESTORE_DRILL=1 bash tests/34-postgres-restore-verify.sh`, recovers a throwaway cluster in a separate namespace. `tests/35` checks, read-only, that sizes and MD5s of the copy match.
- etcd snapshots exist only on the `master-1` disk, and restoring them was not tested.

## Resource bounds

Since v0.2.0 every disk-backed `emptyDir` has a `sizeLimit`, every container has an ephemeral-storage request and limit, and chart-owned namespaces get a LimitRange default. LimitRange applies at pod creation, so operator-created pods that existed before the upgrade need a restart to get bounds. The v0.3.0 bootstrap also applies LimitRanges to the infrastructure namespaces (`argocd`, `metallb-system`, `cert-manager`, `cnpg-system`). Existing clusters run `scripts/gitops/apply-infra-limitranges.sh` and then restart the pods. The Airflow container has a 3072Mi memory limit, and its request (1024Mi) is below real use, so it may be evicted first under node memory pressure.

## Release evidence

Pushing a SemVer tag (`vX.Y.Z`) starts the release workflow. After it checks main ancestry and passes vulnerability scans, `make lint` and `make validate` (including the license-change gate), it produces a CycloneDX SBOM, license, platform asset and sizing reports, the list of data and API contracts, SAST results, a checksummed evidence bundle and GitHub build provenance. Since v0.3.0 `make release-evidence` only works inside GitHub Actions; locally use `make release-evidence-dryrun`, and verify a received bundle offline with `make release-evidence-verify`. The full list of gates is in [Validation & Security Gates](/oss/en/beluga/validation-gates).
