---
title: 차트 값 레퍼런스
description: beluga-platform·beluga-data 두 Helm 차트의 values 키, 프로파일·도메인 오버레이, sso.yaml 엔드포인트 선언과 Kafka 보안 토글.
project: Beluga
path: beluga/chart-values
order: 1509
lastModified: 2026-12-28
---

# 차트 값 레퍼런스

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga 클러스터 상태는 두 Helm 차트(`gitops/charts/beluga-platform`, `gitops/charts/beluga-data`)와 `gitops/values/`의 오버레이로 정해집니다. Argo CD가 이 값을 렌더하므로 값을 바꾸려면 커밋하고 푸시합니다. 아래 표는 v0.3.0 `values.yaml`과 템플릿에서 확인한 내용입니다.

## 자격 증명은 values에 없다

두 차트 모두 `credentials.*` 블록이 없습니다. 비밀번호와 client secret은 부트스트랩 스크립트(`scripts/gitops/01-argocd-bootstrap.sh`)가 각 네임스페이스에 직접 만든 Secret에서 `secretKeyRef`로 읽습니다. 이 Secret은 Argo CD가 관리하지 않으므로 selfHeal이 되돌리지 않습니다.

## beluga-platform

| 키 | 기본값 | 의미 |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | 모든 호스트 이름의 접미사 |
| `apisix.loadBalancerIP` | `192.168.77.200` | MetalLB가 게이트웨이 Service에 주는 IP |
| `apisix.service.type` | `LoadBalancer` | 클라우드 오버레이는 NodePort와 고정 clusterIP로 덮어씀 |
| `apisix.service.clusterIP`, `apisix.service.nodePorts.http`·`https` | 빈 값 | NodePort 노출 시 사용 |
| `certManager.enabled` | `true` | 내부 CA와 인증서 발급 |
| `certManager.ciliumEntityPolicies` | `true` | cert-manager 네임스페이스 default-deny에 필요한 CiliumNetworkPolicy. 비 Cilium에서 `false`면 cert-manager 정책 전체(default-deny 포함)를 렌더하지 않음 |
| `argocd.ciliumPolicies` | `true` | `argocd` default-deny와 허용 정책. `false`면 전체를 렌더하지 않음 |
| `platformSystem.ciliumPolicies` | `true` | `platform-system` default-deny와 허용 정책. `false`면 전체를 렌더하지 않음 |
| `observability.enabled` | `true` | VictoriaMetrics·Grafana·vmalert·Alertmanager 전체 |
| `observability.victoriaMetrics.retention` / `storage` | `7d` / `5Gi` | 메트릭 보존 기간과 PVC 크기 |
| `observability.ciliumEntityEgress` | `true` | Cilium 엔티티로 API 서버·노드 스크레이프를 허용. Cilium이 아닌 CNI에서는 `false` |
| `observability.alertmanager.config` | 기본 수신자 `null` | Alertmanager 라우팅. `group_by: [alertname, namespace]`, `group_wait 30s`, `group_interval 5m`, `repeat_interval 4h`, 노드 메모리·인증서·Kafka 브로커 inhibit 규칙 |
| `observability.alertmanager.portal.enabled` / `name` / `secretName` | `true` / `manager-portal` / `alertmanager-portal-receiver` | 모든 경보와 Watchdog 하트비트를 Manager로 보냄. 부트스트랩 Secret이 필요 |
| `observability.alertmanager.receiver.enabled` | `false` | 외부 webhook·Slack 수신자(`type`, `name`, `secretName`, `secretKey`, `sendResolved`, `slackChannel`, `criticalGroupWait`, `criticalRepeatInterval`). 켤 때 `secretName`과 `extraEgress`가 없으면 렌더 실패 |
| `observability.seaweedfsBackupSync.enabled` / `port` / `paths` | `true` / `9327` / 백업 버킷 2개 | 노드 밖 백업 사본 팔로워 스크레이프. data 차트 `seaweedfs.backupCopy`와 맞춰야 함 |
| `observability.logStore.enabled` / `retention` / `storage` / `maxDiskUsage` / `port` | `true` / `90d` / `20Gi` / `16GiB` / `9428` | 감사 로그 중앙 저장소(VictoriaLogs). 끄면 저장소·수집기·로그 경보가 빠지고 PVC는 남음 |
| `observability.logStore.collector.port` / `sources` | `2020` / OPA·APISIX·Lakekeeper·Keycloak | Fluent Bit가 모으는 컨테이너 로그와 필터 |
| `observability.alertmanager.extraEgress` | `[]` | 알림 채널을 붙일 때 Alertmanager에 추가로 허용할 egress |
| `observability.alertmanager.storage` / `grafana.storage` | `256Mi` / `1Gi` | PVC 크기 |
| `managerCatalogReader.enabled` | `true` | Manager의 Lakekeeper 이름 조회 identity. 끄면 데이터 자산이 fixture로 돌아감 |
| `managerQueryHistory.enabled` | `true` | Manager의 Trino 쿼리 이력 identity |
| `managerQualityReader.enabled` | `true` | Manager 카탈로그에 마지막 dbt 검사 결과를 보여 주는 identity. 켜기 전에 Secret `keycloak-manager-quality-reader-secret`이 있어야 함 |
| `managerDb.backup.enabled` / `schedule` / `retentionPolicy` / `scheduled` | `true` / `0 30 2 * * *` / `30d` / `true` | `manager-db`의 Barman Cloud Plugin 백업. `scheduled: false`는 부트스트랩 자체 렌더용 |

관측성 이미지(`victoriaMetrics.image`, `vmalert.image`, `alertmanager.image`, `grafana.image`, `logStore.image`, `logStore.collector.image`)는 태그와 digest로 고정되어 있고, 버전 원천은 `VERSIONS.md`입니다. v0.3.0 값은 VictoriaMetrics·vmalert 1.158.0, Alertmanager 0.35.1, Grafana 13.3.2, VictoriaLogs 1.57.0, Fluent Bit 5.2.1입니다. `certManager.version`(1.21.3)은 템플릿이 읽지 않습니다.

## beluga-data

| 키 | 기본값 | 의미 |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | platform 차트와 같은 값이어야 함 |
| `seaweedfs.image` | `chrislusf/seaweedfs:4.57`(digest 고정) | S3(`s3Port` 8333)·filer(`filerPort` 8888) |
| `seaweedfs.syncWrites` / `fsyncPrefixes` | `true` / Flink 시스템 경로 | 데이터 디렉터리에 `chattr +S`를 걸어 응답한 쓰기를 디스크에 남기고, 경로별 fsync 규칙을 적용 |
| `seaweedfs.volumeMax` / `volumeSizeLimitMB` / `volumeGrowthCopy1` | `48` / `1024` / `1` | 볼륨 수 상한, 볼륨 크기, 새 버킷당 한 번에 만드는 볼륨 수. 값 주석에 Proposed로 표시되어 있고 `check-seaweedfs-volume-limits.py`가 렌더 결과로 검산 |
| `seaweedfs.backupCopy.enabled` / `path` / `extraPaths` / `volumeMax` / `metricsPort` | `true` / `beluga-postgres-backups` / `beluga-manager-db-backups` / `16` / `9327` | 백업 버킷을 다른 노드의 두 번째 SeaweedFS로 복사. 단일 노드는 `false` |
| `cnpg.dbNameShop` | `shop` | CDC 원천 DB 이름 |
| `cnpg.scheduledBackup` | `true` | `false`는 부트스트랩 자체 렌더에서만 |
| `cnpg.ciliumEntityEgress` | `true` | `database` default-deny 아래에서 CNPG의 Kubernetes API 접근 |
| `cnpg.restoreDrill.enabled` / `namespace` / `clusterName` | `true` / `beluga-restore-drill` / `restore-drill` | 복원 훈련(`tests/34`)용 S3 ingress 허용 |
| `strimzi.kafkaVersion` / `replicas` | `4.3.2` / `3` | Kafka 브로커 |
| `strimzi.scramTlsListener.enabled` / `port` | `true` / `9095` | SCRAM-SHA-512 TLS 리스너. `false`는 평문 9092가 렌더되는 비보안 개발 프로파일 |
| `strimzi.listenerTls` | `false` | 위 개발 프로파일의 9092 TLS. 기본 배포에는 영향 없음 |
| `strimzi.oauthListener` | `false` | 켜지 않음. Keycloak OAuth 2.0 리스너용이지만 v0.3.0에서 `true`로 두면 Strimzi의 `v1` CRD가 리소스를 거부함(main에서 옵션 제거, [PR #888](https://github.com/dasomel/beluga/pull/888), 미릴리스) |
| `strimzi.aclAuthorizer` | `false` | Strimzi Simple ACL authorizer와 KafkaUser CR. 꺼져 있어 인증된 클라이언트는 모든 토픽에 접근 |
| `strimzi.opaAuthorizer` | `false` | OPA authorizer. JAR가 든 커스텀 Kafka 이미지가 전제 |
| `strimzi.ciliumEntityEgress` | `true` | `streaming` default-deny 아래에서 오퍼레이터·브로커의 Kubernetes API 접근 |
| `clickstreamGen.ciliumFqdnEgress` | `true` | 생성기의 패키지 인덱스 egress(FQDN) |
| `lakekeeper.image` / `port` | `quay.io/lakekeeper/catalog:v0.15.1`(digest 고정) / `8181` | Iceberg REST 카탈로그 |
| `lakekeeper.pgPool.read` / `write` / `maxLifetimeSeconds` | `4` / `2` / `1800` | `postgres-main` 연결 풀 |
| `lakekeeper.openfga.enabled` / `endpoint` | `true` / `openfga.iam` 8081 | Lakekeeper 인가 백엔드 |
| `openmetadata.enabled` / `avoidControlPlane` | `false` / `true` | OpenMetadata + OpenSearch. 48·64GB 프로파일 오버레이가 켬. 2.1.1·OpenSearch 3.10.1은 라이브에서 실행해 보지 않음 |
| `debezium.avoidControlPlane` | `true` | Connect를 컨트롤 플레인 노드에 두지 않음 |
| `flink.sqlJobsEnabled` | `true` | Flink SQL 제출 hook. 같은 `pipeline.name`의 활성 잡이 있으면 건너뛰어 재동기화에도 중복 제출하지 않음 |
| `flink.avoidControlPlane` / `ciliumEntityEgress` | `true` / `true` | JobManager·TaskManager 배치와 Kubernetes API 접근 |
| `flink.storage.bucket` / `systemPrefix` | `beluga-lake` / `flink-system` | 체크포인트·HA 저장 위치 |
| `flink.haHandleGuard.mode` / `graceSeconds` / `startupWaitSeconds` | `repair` / `300` / `600` | 깨진 HA 체크포인트 핸들 처리(`repair`, `report`, `off`) |
| `trino.image` / `port` | `trinodb/trino:484`(digest 고정) / `8080` | coordinator |
| `trino.workerEnabled` | `false` | Trino worker. 48·64GB 프로파일 오버레이가 켬 |
| `airflow.image` / `executor` | `apache/airflow:3.4.0-python3.14`(digest 고정) / `LocalExecutor` | |
| `airflow.parallelism` / `triggererEnabled` | `4` / `false` | 동시 태스크 상한. deferrable 연산자를 쓰려면 triggerer를 켜야 함 |
| `airflow.ciliumEntityEgress` | `true` | KubernetesPodOperator의 API 접근 |
| `airflow.remoteLogging.enabled` / `bucket` / `connId` | `true` / `airflow-logs` / `beluga_s3_logs` | 태스크 로그를 SeaweedFS S3에 업로드 |
| `superset.image` / `uiPort` | `apache/superset:6.1.0`(digest 고정) / `8088` | |
| `superset.ciliumFqdnEgress` | `true` | 시작 때 패키지 설치 egress(FQDN) |
| `shopGenerator.enabled` | `false` | 합성 CDC 트래픽 생성기(`writeIntervalSeconds` 3, `maxOrders` 1000, `maxCustomers` 100, `logEvery` 20). 랩 오버레이가 켬 |
| `managerCatalogReader.enabled` | `true` | platform 차트와 **같이** 바꿔야 함 |

v0.3.0 `values.yaml`에는 템플릿이 읽지 않는 키도 남아 있습니다: `cnpg.image`, `cnpg.postgresVersion`, `cnpg.dbNameMeta`, `strimzi.operatorVersion`, `flink.operatorVersion`(1.10.0, 실제 설치는 VERSIONS.md의 1.16.1), `flink.jobManagerMemory`·`taskManagerMemory`·`uiPort`, `trino.heapSizeGB`, `airflow.uiPort`, 그리고 platform 차트의 `certManager.version`입니다. 이 값을 바꿔도 렌더 결과는 달라지지 않습니다. v0.2.0의 `strimzi.externalListenerEnabled`·`externalPort`는 없어졌고, `externalListenerEnabled: true`가 남아 있으면 렌더가 실패합니다.

## 오버레이

| 파일 | 내용 | 적용 |
|---|---|---|
| `gitops/values/profile-full.yaml` | `openmetadata.enabled: true`, `trino.workerEnabled: true` | 48·64GB 프로파일. `gitops/profiles/full` 루트 Application이 사용 |
| `gitops/values/domain-kakao.yaml` | `baseDomain: kakao.beluga.internal` | Kakao Cloud. OpenTofu의 `base_domain`과 다르면 `kakao-up.sh`가 시작 전에 멈춤 |
| `gitops/values/sso.yaml` | SSO 엔드포인트 선언 | 두 차트가 함께 읽음 |
| `gitops/values/shop-generator-lab.yaml` | `shopGenerator.enabled: true` | `beluga-data` Application(Vagrant·Colima 랩). Kakao는 읽지 않음 |

## v0.2.0 클러스터에서 올릴 때

제자리 업그레이드는 시험하지 않았습니다. 라이브 증거는 32GB 프로필 Vagrant 실습 환경 하나뿐입니다.

- **PostgreSQL 17 → 18은 제자리 업그레이드가 안 됩니다.** Argo CD는 동기화하는 즉시 기존 클러스터에도 새 이미지를 적용하므로, 필요한 PostgreSQL 17 데이터가 있는 클러스터에 v0.3.0을 동기화하지 마세요. 재구축하거나 직접 덤프·복원해야 하며 마이그레이션 런북은 없습니다.
- 기존 SQLite k3s 클러스터에서는 `configs/cluster.env`에 `K3S_DATASTORE=sqlite`를 둘 때까지 `make up`이 멈춥니다.
- Flink operator는 1.16.1 CRD를 직접 적용해야 합니다(`helm upgrade`는 `crds/`를 갱신하지 않음). 실행 중인 Flink 잡도 한 번 취소해야 새 카탈로그 옵션이 적용됩니다.
- 동기화 전에 Secret과 플러그인이 필요합니다: `01-argocd-bootstrap.sh`의 `--alert-receiver-secrets-only`, `--airflow-log-secrets-only`, `--manager-db-secrets-only`, `--shop-generator-secrets-only`, Barman Cloud Plugin(`install-barman-cloud-plugin.sh`), 옵션이 없는 항목(`keycloak-manager-quality-reader-secret` 등)은 전체 부트스트랩.

## sso.yaml 엔드포인트 선언

`sso.realm`은 `beluga`, `sso.issuerHost`는 `sso`입니다. 엔드포인트마다 `name`, `host`(도메인 앞 라벨), `mode`, `clientId`, `protectedPathPrefixes`, `bypassPathPrefixes`, `redirectPath`를 선언하고, gateway 모드는 `allowedGroups`와 `logoutPath`를 더 가질 수 있습니다.

| 이름 | 호스트 | mode | clientId | 비고 |
|---|---|---|---|---|
| `flink` | `flink` | `gateway-oidc` | `apisix-gateway` | `allowedGroups: admins, engineers` |
| `filer` | `filer` | `gateway-oidc` | `apisix-gateway` | `allowedGroups: admins, engineers` |
| `catalog-ui` | `catalog` | `gateway-oidc` | `apisix-gateway` | 그룹 제한 없음 |
| `catalog-api` | `catalog` | `none` | | `/catalog/*`, `/management/*`, `/health`, `/v1/*`는 게이트웨이 OIDC를 거치지 않음 |
| `argocd` | `argocd` | `app-oidc` | `argocd` | |
| `manager` | `manager` | `app-oidc` | `beluga-manager` | |
| `trino` | `trino` | `app-oidc` | `trino` | |
| `superset` | `superset` | `app-oidc` | `superset` | |
| `airflow` | `airflow` | `app-oidc` | `airflow` | |
| `openmetadata` | `metadata` | `app-oidc` | `openmetadata` | 48·64GB 프로파일 |
| `grafana` | `grafana` | `app-oidc` | `grafana` | Grafana `generic_oauth` |
| `s3` | `s3` | `none` | | SeaweedFS S3 API |

`gateway-oidc`는 APISIX `openid-connect` 플러그인이 게이트웨이에서 인증하고, `app-oidc`는 앱이 Keycloak 클라이언트로 직접 OIDC를 처리하며, `none`은 게이트웨이와 앱 어디에서도 인증을 강제하지 않습니다. FQDN은 `host` 라벨과 차트의 `baseDomain`을 이어 만들고, 점이 든 라벨은 차트와 Manager 스키마가 거부합니다.

`allowedGroups`는 `gateway-oidc`에서만 쓰는 선택 필드입니다. 있으면 토큰의 `groups`에 그중 하나가 없을 때 APISIX가 403으로 응답하고, 목록에는 잠금 방지를 위해 `admins`가 반드시 있어야 하며 모든 항목이 `policies/groups.yaml`에 있어야 합니다. 게이트웨이 세션이 userinfo를 캐시하므로 그룹에서 사용자를 빼도 세션이 끝날 때(`allowedGroups`가 있는 라우트는 `absolute_timeout` 3600초) 반영됩니다. Manager의 SSO 변경 요청은 이 파일의 `allowedGroups`만 고치는 PR을 엽니다([컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture)).
