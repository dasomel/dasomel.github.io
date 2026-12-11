---
title: 차트 값 레퍼런스
description: beluga-platform·beluga-data 두 Helm 차트의 values 키, 프로파일·도메인 오버레이, sso.yaml 엔드포인트 선언과 Kafka 보안 토글.
project: Beluga
path: beluga/chart-values
order: 1509
lastModified: 2026-12-11
---

# 차트 값 레퍼런스

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-11 확인

Beluga 클러스터 상태는 두 Helm 차트(`gitops/charts/beluga-platform`, `gitops/charts/beluga-data`)와 `gitops/values/`의 오버레이로 정해집니다. Argo CD가 이 값을 렌더하므로 값을 바꾸려면 커밋하고 푸시합니다. 아래 표는 v0.2.0 `values.yaml`과 템플릿에서 확인한 내용입니다.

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
| `observability.enabled` | `true` | VictoriaMetrics·Grafana·vmalert·Alertmanager 전체 |
| `observability.victoriaMetrics.retention` / `storage` | `7d` / `5Gi` | 메트릭 보존 기간과 PVC 크기 |
| `observability.ciliumEntityEgress` | `true` | Cilium 엔티티로 API 서버·노드 스크레이프를 허용. Cilium이 아닌 CNI에서는 `false` |
| `observability.alertmanager.config` | null 수신자 | Alertmanager 라우팅. `group_by: [alertname, namespace]`, `group_wait 30s`, `group_interval 5m`, `repeat_interval 4h` |
| `observability.alertmanager.extraEgress` | `[]` | 알림 채널을 붙일 때 Alertmanager에 추가로 허용할 egress |
| `observability.alertmanager.storage` / `grafana.storage` | `256Mi` / `1Gi` | PVC 크기 |
| `managerCatalogReader.enabled` | `true` | Manager의 Lakekeeper 이름 조회 identity. 끄면 데이터 자산이 fixture로 돌아감 |

관측성 이미지(`victoriaMetrics.image`, `vmalert.image`, `alertmanager.image`, `grafana.image`)는 태그와 digest로 고정되어 있고, 버전 원천은 `VERSIONS.md`입니다.

## beluga-data

| 키 | 기본값 | 의미 |
|---|---|---|
| `baseDomain` | `local.beluga.internal` | platform 차트와 같은 값이어야 함 |
| `seaweedfs.image` | `chrislusf/seaweedfs:4.41` | S3(8333)·filer(8888) |
| `seaweedfs.volumeMax` / `volumeSizeLimitMB` / `volumeGrowthCopy1` | `48` / `1024` / `1` | 볼륨 수 상한, 볼륨 크기, 새 버킷당 한 번에 만드는 볼륨 수. 값 주석에 Proposed로 표시되어 있고 `check-seaweedfs-volume-limits.py`가 렌더 결과로 검산 |
| `cnpg.dbNameShop` | `shop` | CDC 원천 DB 이름 |
| `strimzi.kafkaVersion` / `replicas` | `4.3.0` / `3` | Kafka 브로커 |
| `strimzi.externalListenerEnabled` | `false` | 외부 NodePort 리스너(9094/30094). 켜도 TLS·인증 없음 |
| `strimzi.listenerTls` | `false` | 내부 9092 리스너 TLS |
| `strimzi.oauthListener` | `false` | Keycloak OAuth 2.0 리스너. 켜면 내부 9092 리스너가 사라져 기존 평문 클라이언트가 끊김 |
| `strimzi.aclAuthorizer` | `false` | Strimzi Simple ACL authorizer와 KafkaUser CR |
| `strimzi.opaAuthorizer` | `false` | OPA authorizer. JAR가 든 커스텀 Kafka 이미지가 전제 |
| `lakekeeper.image` / `port` | `quay.io/lakekeeper/catalog:v0.13.1` / `8181` | Iceberg REST 카탈로그 |
| `lakekeeper.openfga.enabled` / `endpoint` | `true` / `openfga.iam` 8081 | Lakekeeper 인가 백엔드 |
| `openmetadata.enabled` | `false` | OpenMetadata + OpenSearch. 48·64GB 프로파일 오버레이가 켬 |
| `flink.sqlJobsEnabled` | `true` | Flink SQL 제출 hook. 같은 `pipeline.name`의 활성 잡이 있으면 건너뛰어 재동기화에도 중복 제출하지 않음 |
| `trino.image` / `port` | `trinodb/trino:483` / `8080` | coordinator |
| `trino.workerEnabled` | `false` | Trino worker. 48·64GB 프로파일 오버레이가 켬 |
| `airflow.image` / `executor` | `apache/airflow:3.3.0-python3.11` / `LocalExecutor` | |
| `superset.image` / `uiPort` | `apache/superset:6.1.0` / `8088` | |
| `managerCatalogReader.enabled` | `true` | platform 차트와 **같이** 바꿔야 함 |

v0.2.0 `values.yaml`에는 템플릿이 읽지 않는 키도 남아 있습니다: `cnpg.image`, `cnpg.postgresVersion`, `cnpg.dbNameMeta`, `strimzi.operatorVersion`, `flink.operatorVersion`(1.10.0, 실제 설치는 VERSIONS.md의 1.15.0), `flink.jobManagerMemory`·`taskManagerMemory`·`uiPort`, `trino.heapSizeGB`, `airflow.uiPort`, 그리고 platform 차트의 `certManager.version`입니다. 이 값을 바꿔도 렌더 결과는 달라지지 않습니다.

## 오버레이

| 파일 | 내용 | 적용 |
|---|---|---|
| `gitops/values/profile-full.yaml` | `openmetadata.enabled: true`, `trino.workerEnabled: true` | 48·64GB 프로파일. `gitops/profiles/full` 루트 Application이 사용 |
| `gitops/values/domain-kakao.yaml` | `baseDomain: kakao.beluga.internal` | Kakao Cloud. OpenTofu의 `base_domain`과 다르면 `kakao-up.sh`가 시작 전에 멈춤 |
| `gitops/values/sso.yaml` | SSO 엔드포인트 선언 | 두 차트가 함께 읽음 |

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
