---
title: Chart Values Reference
description: Values keys of the beluga-platform and beluga-data Helm charts, the profile and domain overlays, sso.yaml endpoint declarations and the Kafka security toggles.
project: Beluga
path: beluga/chart-values
order: 1509
lastModified: 2026-12-11
---

# Chart Values Reference

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

Beluga's cluster state is set by two Helm charts (`gitops/charts/beluga-platform`, `gitops/charts/beluga-data`) and the overlays in `gitops/values/`. Argo CD renders these values, so to change one you commit and push. The tables below come from the v0.2.0 `values.yaml` files and templates.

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
| `observability.enabled` | `true` | VictoriaMetrics, Grafana, vmalert and Alertmanager as a whole |
| `observability.victoriaMetrics.retention` / `storage` | `7d` / `5Gi` | Metric retention and PVC size |
| `observability.ciliumEntityEgress` | `true` | Allows scraping the API server and nodes through Cilium entities. Set `false` on a non-Cilium CNI |
| `observability.alertmanager.config` | null receiver | Alertmanager routing: `group_by: [alertname, namespace]`, `group_wait 30s`, `group_interval 5m`, `repeat_interval 4h` |
| `observability.alertmanager.extraEgress` | `[]` | Extra egress to allow Alertmanager once a notification channel is added |
| `observability.alertmanager.storage` / `grafana.storage` | `256Mi` / `1Gi` | PVC sizes |
| `managerCatalogReader.enabled` | `true` | Manager's name-only Lakekeeper identity. Off sends data assets back to fixtures |

The observability images (`victoriaMetrics.image`, `vmalert.image`, `alertmanager.image`, `grafana.image`) are pinned by tag and digest; `VERSIONS.md` is the version source.

## beluga-data

| Key | Default | Meaning |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | Must match the platform chart |
| `seaweedfs.image` | `chrislusf/seaweedfs:4.41` | S3 (8333) and filer (8888) |
| `seaweedfs.volumeMax` / `volumeSizeLimitMB` / `volumeGrowthCopy1` | `48` / `1024` / `1` | Volume count cap, volume size, volumes created at once per new bucket. Marked Proposed in the values comments; `check-seaweedfs-volume-limits.py` checks the arithmetic on the render |
| `cnpg.dbNameShop` | `shop` | CDC source database name |
| `strimzi.kafkaVersion` / `replicas` | `4.3.0` / `3` | Kafka brokers |
| `strimzi.externalListenerEnabled` | `false` | External NodePort listener (9094/30094). Even when on it has no TLS and no authentication |
| `strimzi.listenerTls` | `false` | TLS on the internal 9092 listener |
| `strimzi.oauthListener` | `false` | Keycloak OAuth 2.0 listener. Turning it on removes the internal 9092 listener and cuts off the existing plaintext clients |
| `strimzi.aclAuthorizer` | `false` | Strimzi Simple ACL authorizer and KafkaUser CRs |
| `strimzi.opaAuthorizer` | `false` | OPA authorizer. Assumes a custom Kafka image that contains the JAR |
| `lakekeeper.image` / `port` | `quay.io/lakekeeper/catalog:v0.13.1` / `8181` | Iceberg REST catalog |
| `lakekeeper.openfga.enabled` / `endpoint` | `true` / `openfga.iam` 8081 | Lakekeeper authorization backend |
| `openmetadata.enabled` | `false` | OpenMetadata + OpenSearch. The 48/64 GB profile overlay turns it on |
| `flink.sqlJobsEnabled` | `true` | Flink SQL submit hook. Skips submission when an active job with the same `pipeline.name` exists, so re-syncs do not pile up duplicates |
| `trino.image` / `port` | `trinodb/trino:483` / `8080` | Coordinator |
| `trino.workerEnabled` | `false` | Trino worker. The 48/64 GB profile overlay turns it on |
| `airflow.image` / `executor` | `apache/airflow:3.3.0-python3.11` / `LocalExecutor` | |
| `superset.image` / `uiPort` | `apache/superset:6.1.0` / `8088` | |
| `managerCatalogReader.enabled` | `true` | Must be changed **together** with the platform chart |

The v0.2.0 `values.yaml` files also carry keys that no template reads: `cnpg.image`, `cnpg.postgresVersion`, `cnpg.dbNameMeta`, `strimzi.operatorVersion`, `flink.operatorVersion` (1.10.0, while the installed operator is 1.15.0 per VERSIONS.md), `flink.jobManagerMemory`/`taskManagerMemory`/`uiPort`, `trino.heapSizeGB`, `airflow.uiPort`, and `certManager.version` in the platform chart. Changing them does not change the render.

## Overlays

| File | Content | Applied |
|---|---|---|
| `gitops/values/profile-full.yaml` | `openmetadata.enabled: true`, `trino.workerEnabled: true` | 48/64 GB profiles, through the `gitops/profiles/full` root Application |
| `gitops/values/domain-kakao.yaml` | `baseDomain: kakao.beluga.internal` | Kakao Cloud. `kakao-up.sh` stops before starting if OpenTofu's `base_domain` differs |
| `gitops/values/sso.yaml` | SSO endpoint declarations | Read by both charts |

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
