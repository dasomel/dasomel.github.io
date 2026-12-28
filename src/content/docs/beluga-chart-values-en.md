---
title: Chart Values Reference
description: Values keys of the beluga-platform and beluga-data Helm charts, the profile and domain overlays, sso.yaml endpoint declarations and the Kafka security toggles.
project: Beluga
path: beluga/chart-values
order: 1509
lastModified: 2026-12-28
---

# Chart Values Reference

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Beluga's cluster state is set by two Helm charts (`gitops/charts/beluga-platform`, `gitops/charts/beluga-data`) and the overlays in `gitops/values/`. Argo CD renders these values, so to change one you commit and push. The tables below come from the v0.3.0 `values.yaml` files and templates.

## Credentials are not in values

Neither chart has a `credentials.*` block. Passwords and client secrets are read via `secretKeyRef` from Secrets that the bootstrap script (`scripts/gitops/01-argocd-bootstrap.sh`) creates directly in each namespace. Argo CD does not manage those Secrets, so selfHeal does not revert them.

## beluga-platform

| Key | Default | Meaning |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | Suffix of every host name |
| `apisix.loadBalancerIP` | `192.168.77.200` | IP MetalLB assigns to the gateway Service |
| `apisix.service.type` | `LoadBalancer` | The cloud overlay overrides it with NodePort and a fixed clusterIP |
| `apisix.service.clusterIP`, `apisix.service.nodePorts.http`/`https` | empty | Used for NodePort exposure |
| `certManager.enabled` | `true` | Internal CA and certificate issuance |
| `certManager.ciliumEntityPolicies` | `true` | CiliumNetworkPolicies needed by the cert-manager default deny. `false` on a non-Cilium cluster renders no cert-manager policy at all, default deny included |
| `argocd.ciliumPolicies` | `true` | Default deny and allow policies of `argocd`. `false` renders none of them |
| `platformSystem.ciliumPolicies` | `true` | Default deny and allow policies of `platform-system`. `false` renders none of them |
| `observability.enabled` | `true` | VictoriaMetrics, Grafana, vmalert and Alertmanager as a whole |
| `observability.victoriaMetrics.retention` / `storage` | `7d` / `5Gi` | Metric retention and PVC size |
| `observability.ciliumEntityEgress` | `true` | Allows scraping the API server and nodes through Cilium entities. Set `false` on a non-Cilium CNI |
| `observability.alertmanager.config` | default receiver `null` | Alertmanager routing: `group_by: [alertname, namespace]`, `group_wait 30s`, `group_interval 5m`, `repeat_interval 4h`, plus node-memory, certificate and Kafka broker inhibit rules |
| `observability.alertmanager.portal.enabled` / `name` / `secretName` | `true` / `manager-portal` / `alertmanager-portal-receiver` | Sends all alerts and the Watchdog heartbeat to Manager. Needs the bootstrap Secret |
| `observability.alertmanager.receiver.enabled` | `false` | External webhook or Slack receiver (`type`, `name`, `secretName`, `secretKey`, `sendResolved`, `slackChannel`, `criticalGroupWait`, `criticalRepeatInterval`). Enabling it without `secretName` and `extraEgress` fails the render |
| `observability.seaweedfsBackupSync.enabled` / `port` / `paths` | `true` / `9327` / the two backup buckets | Scrapes the off-node backup copy follower. Must match `seaweedfs.backupCopy` in the data chart |
| `observability.logStore.enabled` / `retention` / `storage` / `maxDiskUsage` / `port` | `true` / `90d` / `20Gi` / `16GiB` / `9428` | Central audit log store (VictoriaLogs). Off removes the store, collector and log alerts; the PVC stays |
| `observability.logStore.collector.port` / `sources` | `2020` / OPA, APISIX, Lakekeeper, Keycloak | Container logs and filters that Fluent Bit collects |
| `observability.alertmanager.extraEgress` | `[]` | Extra egress to allow Alertmanager once a notification channel is added |
| `observability.alertmanager.storage` / `grafana.storage` | `256Mi` / `1Gi` | PVC sizes |
| `managerCatalogReader.enabled` | `true` | Manager's name-only Lakekeeper identity. Off sends data assets back to fixtures |
| `managerQueryHistory.enabled` | `true` | Manager's Trino query history identity |
| `managerQualityReader.enabled` | `true` | Identity that shows the last dbt test results in the Manager catalog. The Secret `keycloak-manager-quality-reader-secret` must exist before it is enabled |
| `managerDb.backup.enabled` / `schedule` / `retentionPolicy` / `scheduled` | `true` / `0 30 2 * * *` / `30d` / `true` | Barman Cloud Plugin backups of `manager-db`. `scheduled: false` is for the bootstrap's own render |

The observability images (`victoriaMetrics.image`, `vmalert.image`, `alertmanager.image`, `grafana.image`, `logStore.image`, `logStore.collector.image`) are pinned by tag and digest; `VERSIONS.md` is the version source. The v0.3.0 values are VictoriaMetrics and vmalert 1.158.0, Alertmanager 0.35.1, Grafana 13.3.2, VictoriaLogs 1.57.0 and Fluent Bit 5.2.1. No template reads `certManager.version` (1.21.3).

## beluga-data

| Key | Default | Meaning |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | Must match the platform chart |
| `seaweedfs.image` | `chrislusf/seaweedfs:4.57` (digest-pinned) | S3 (`s3Port` 8333) and filer (`filerPort` 8888) |
| `seaweedfs.syncWrites` / `fsyncPrefixes` | `true` / the Flink system path | Sets `chattr +S` on the data directory so acknowledged writes reach disk, and applies per-path fsync rules |
| `seaweedfs.volumeMax` / `volumeSizeLimitMB` / `volumeGrowthCopy1` | `48` / `1024` / `1` | Volume count cap, volume size, volumes created at once per new bucket. Marked Proposed in the values comments; `check-seaweedfs-volume-limits.py` checks the arithmetic on the render |
| `seaweedfs.backupCopy.enabled` / `path` / `extraPaths` / `volumeMax` / `metricsPort` | `true` / `beluga-postgres-backups` / `beluga-manager-db-backups` / `16` / `9327` | Copies the backup buckets to a second SeaweedFS on another node. Set `false` on a single node |
| `cnpg.dbNameShop` | `shop` | CDC source database name |
| `cnpg.scheduledBackup` | `true` | `false` only in the bootstrap's own render |
| `cnpg.ciliumEntityEgress` | `true` | CNPG's Kubernetes API access under the `database` default deny |
| `cnpg.restoreDrill.enabled` / `namespace` / `clusterName` | `true` / `beluga-restore-drill` / `restore-drill` | S3 ingress allowance for the restore drill (`tests/34`) |
| `strimzi.kafkaVersion` / `replicas` | `4.3.2` / `3` | Kafka brokers |
| `strimzi.scramTlsListener.enabled` / `port` | `true` / `9095` | SCRAM-SHA-512 TLS listener. `false` is the insecure development profile that renders plaintext 9092 |
| `strimzi.listenerTls` | `false` | TLS on 9092 in that development profile. No effect on the default deployment |
| `strimzi.oauthListener` | `false` | Leave it off. Meant for a Keycloak OAuth 2.0 listener, but in v0.3.0 Strimzi's `v1` CRD refuses the resource when this is `true` (option removed on main, [PR #888](https://github.com/dasomel/beluga/pull/888), not released) |
| `strimzi.aclAuthorizer` | `false` | Strimzi Simple ACL authorizer and KafkaUser CRs. Off, so any authenticated client can access every topic |
| `strimzi.opaAuthorizer` | `false` | OPA authorizer. Assumes a custom Kafka image that contains the JAR |
| `strimzi.ciliumEntityEgress` | `true` | Kubernetes API access of the operators and brokers under the `streaming` default deny |
| `clickstreamGen.ciliumFqdnEgress` | `true` | The generator's package index egress (FQDN) |
| `lakekeeper.image` / `port` | `quay.io/lakekeeper/catalog:v0.15.1` (digest-pinned) / `8181` | Iceberg REST catalog |
| `lakekeeper.pgPool.read` / `write` / `maxLifetimeSeconds` | `4` / `2` / `1800` | Connection pool to `postgres-main` |
| `lakekeeper.openfga.enabled` / `endpoint` | `true` / `openfga.iam` 8081 | Lakekeeper authorization backend |
| `openmetadata.enabled` / `avoidControlPlane` | `false` / `true` | OpenMetadata + OpenSearch. The 48/64 GB profile overlay turns it on. 2.1.1 with OpenSearch 3.10.1 has not been run live |
| `debezium.avoidControlPlane` | `true` | Keeps Connect off the control-plane node |
| `flink.sqlJobsEnabled` | `true` | Flink SQL submit hook. Skips submission when an active job with the same `pipeline.name` exists, so re-syncs do not pile up duplicates |
| `flink.avoidControlPlane` / `ciliumEntityEgress` | `true` / `true` | JobManager and TaskManager placement and Kubernetes API access |
| `flink.storage.bucket` / `systemPrefix` | `beluga-lake` / `flink-system` | Where checkpoints and HA data live |
| `flink.haHandleGuard.mode` / `graceSeconds` / `startupWaitSeconds` | `repair` / `300` / `600` | Handling of broken HA checkpoint handles (`repair`, `report`, `off`) |
| `trino.image` / `port` | `trinodb/trino:484` (digest-pinned) / `8080` | Coordinator |
| `trino.workerEnabled` | `false` | Trino worker. The 48/64 GB profile overlay turns it on |
| `airflow.image` / `executor` | `apache/airflow:3.4.0-python3.14` (digest-pinned) / `LocalExecutor` | |
| `airflow.parallelism` / `triggererEnabled` | `4` / `false` | Cap on concurrent tasks. A deferrable operator needs the triggerer enabled |
| `airflow.ciliumEntityEgress` | `true` | API access of the KubernetesPodOperator |
| `airflow.remoteLogging.enabled` / `bucket` / `connId` | `true` / `airflow-logs` / `beluga_s3_logs` | Uploads task logs to SeaweedFS S3 |
| `superset.image` / `uiPort` | `apache/superset:6.1.0` (digest-pinned) / `8088` | |
| `superset.ciliumFqdnEgress` | `true` | Package install egress at start-up (FQDN) |
| `shopGenerator.enabled` | `false` | Synthetic CDC traffic generator (`writeIntervalSeconds` 3, `maxOrders` 1000, `maxCustomers` 100, `logEvery` 20). The lab overlay turns it on |
| `managerCatalogReader.enabled` | `true` | Must be changed **together** with the platform chart |

The v0.3.0 `values.yaml` files also carry keys that no template reads: `cnpg.image`, `cnpg.postgresVersion`, `cnpg.dbNameMeta`, `strimzi.operatorVersion`, `flink.operatorVersion` (1.10.0, while the installed operator is 1.16.1 per VERSIONS.md), `flink.jobManagerMemory`/`taskManagerMemory`/`uiPort`, `trino.heapSizeGB`, `airflow.uiPort`, and `certManager.version` in the platform chart. Changing them does not change the render. The v0.2.0 keys `strimzi.externalListenerEnabled` and `externalPort` are gone, and a leftover `externalListenerEnabled: true` fails the render.

## Overlays

| File | Content | Applied |
|---|---|---|
| `gitops/values/profile-full.yaml` | `openmetadata.enabled: true`, `trino.workerEnabled: true` | 48/64 GB profiles, through the `gitops/profiles/full` root Application |
| `gitops/values/domain-kakao.yaml` | `baseDomain: kakao.beluga.internal` | Kakao Cloud. `kakao-up.sh` stops before starting if OpenTofu's `base_domain` differs |
| `gitops/values/sso.yaml` | SSO endpoint declarations | Read by both charts |
| `gitops/values/shop-generator-lab.yaml` | `shopGenerator.enabled: true` | The `beluga-data` Application (Vagrant and Colima labs). Kakao does not read it |

## Upgrading a v0.2.0 cluster

An in-place upgrade has not been tested. The only live evidence is one Vagrant lab with the 32 GB profile.

- **PostgreSQL 17 → 18 cannot be upgraded in place.** Argo CD applies the new image to existing clusters as soon as it syncs, so do not sync v0.3.0 to a cluster whose PostgreSQL 17 data you need. Rebuild, or dump and restore yourself; there is no migration runbook.
- On an existing SQLite k3s cluster `make up` stops until `configs/cluster.env` sets `K3S_DATASTORE=sqlite`.
- Apply the Flink operator 1.16.1 CRDs yourself (`helm upgrade` does not update `crds/`). Cancel the running Flink jobs once so the new catalog option applies.
- Secrets and the plugin are needed before the sync: the `--alert-receiver-secrets-only`, `--airflow-log-secrets-only`, `--manager-db-secrets-only` and `--shop-generator-secrets-only` options of `01-argocd-bootstrap.sh`, the Barman Cloud Plugin (`install-barman-cloud-plugin.sh`), and the full bootstrap for items without an option (such as `keycloak-manager-quality-reader-secret`).

## sso.yaml endpoint declarations

`sso.realm` is `beluga` and `sso.issuerHost` is `sso`. Each endpoint declares `name`, `host` (the label in front of the domain), `mode`, `clientId`, `protectedPathPrefixes`, `bypassPathPrefixes` and `redirectPath`; gateway endpoints may also have `allowedGroups` and `logoutPath`.

| Name | Host | mode | clientId | Note |
|---|---|---|---|---|
| `flink` | `flink` | `gateway-oidc` | `apisix-gateway` | `allowedGroups: admins, engineers` |
| `filer` | `filer` | `gateway-oidc` | `apisix-gateway` | `allowedGroups: admins, engineers` |
| `catalog-ui` | `catalog` | `gateway-oidc` | `apisix-gateway` | No group restriction |
| `catalog-api` | `catalog` | `none` | | `/catalog/*`, `/management/*`, `/health`, `/v1/*` bypass gateway OIDC |
| `argocd` | `argocd` | `app-oidc` | `argocd` | |
| `manager` | `manager` | `app-oidc` | `beluga-manager` | |
| `trino` | `trino` | `app-oidc` | `trino` | |
| `superset` | `superset` | `app-oidc` | `superset` | |
| `airflow` | `airflow` | `app-oidc` | `airflow` | |
| `openmetadata` | `metadata` | `app-oidc` | `openmetadata` | 48/64 GB profiles |
| `grafana` | `grafana` | `app-oidc` | `grafana` | Grafana `generic_oauth` |
| `s3` | `s3` | `none` | | SeaweedFS S3 API |

With `gateway-oidc` the APISIX `openid-connect` plugin authenticates at the gateway, with `app-oidc` the application handles OIDC itself through its Keycloak client, and `none` enforces authentication at neither. The FQDN joins the `host` label with the chart's `baseDomain`; the charts and the Manager schema reject labels that contain a dot.

`allowedGroups` is an optional field for `gateway-oidc` only. When present, APISIX answers 403 unless the token's `groups` contains one of them; the list must include `admins` (anti lock-out) and every entry must exist in `policies/groups.yaml`. The gateway session caches userinfo, so removing a user from a group takes effect only when the session ends (`absolute_timeout` 3600 s on routes with `allowedGroups`). Manager's SSO change requests open a PR that edits only this file's `allowedGroups` ([Control Plane Architecture](/oss/en/beluga/manager-architecture)).
