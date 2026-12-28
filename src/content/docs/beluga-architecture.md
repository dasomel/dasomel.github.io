---
title: 데이터 파이프라인 구조
description: CDC·클릭스트림 → Kafka → Flink → Iceberg → dbt/Trino/Superset 데이터 흐름과 게이트웨이·identity·정책·GitOps·관측성 경계.
project: Beluga
path: beluga/architecture
order: 1501
lastModified: 2026-12-28
---

# 데이터 파이프라인 구조

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga의 데이터 흐름은 Kafka 기반 스트리밍과 Iceberg 레이크하우스를 결합합니다. 아래 테이블·토픽 이름은 `beluga-data` 차트의 Flink SQL(`files/flink-sql/`)과 `dbt/` 프로젝트에서 확인한 값입니다.

## 데이터 경로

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

- **수집**: Debezium Kafka Connect(자체 이미지 `beluga-debezium-connect`, PostgreSQL 커넥터만 포함)가 `shop` DB의 `orders`·`customers`를 `cdc.shop.public.*` 토픽으로 보내고, 합성 클릭스트림 생성기가 `events.clickstream`에 이벤트를 씁니다. 세 소스 토픽은 7일 보존의 Strimzi `KafkaTopic`으로 선언합니다. Debezium은 10초 heartbeat를 쓰고, CNPG는 `max_slot_wal_keep_size=1GB`로 슬롯이 붙잡는 WAL을 제한합니다.
- **Kafka 리스너**: 브로커 3대의 배포 프로파일에는 내부 TLS 리스너(9095, SCRAM-SHA-512) 하나만 있습니다. 평문 9092는 명시적 비보안 개발 프로파일에만 남고, 외부 리스너(9094, NodePort 30094)는 없앴습니다. 브로커는 확인 응답 전에 매 추가 기록을 디스크에 flush합니다(`log.flush.interval.messages: 1`). 브로커 권한 검사는 꺼져 있어 인증된 클라이언트는 모든 토픽에 접근할 수 있고, 토픽 복제본은 하나입니다.
- **스트림 처리**: Flink SQL 세 개(`events_sessionization`, `cdc_orders`, `cdc_customers`)를 Helm hook Job이 Flink 2.3.1 세션 클러스터에 제출합니다. Beluga Flink 이미지에 Kafka·Iceberg 커넥터 JAR이 들어 있어 파드 시작 때 Maven Central에서 내려받지 않습니다. Kubernetes HA와 SeaweedFS에 둔 체크포인트로 JobManager 재시작 뒤에도 커밋된 오프셋에서 이어 읽고, JobManager init 컨테이너가 깨진 HA 체크포인트 핸들을 찾아 기본값(`repair`)으로 백업 후 제거합니다.
- **레이크하우스**: Iceberg 카탈로그는 Lakekeeper(REST), 데이터는 SeaweedFS S3에 있습니다. Lakekeeper 인가는 OpenFGA가 맡습니다. PostgreSQL 백업 버킷은 다른 워커 노드의 두 번째 SeaweedFS로 계속 복사합니다. 클러스터 밖 백업이나 삭제 보호는 아닙니다.
- **변환**: `dbt_shop_medallion` DAG가 dbt 이미지를 KubernetesPodOperator로 실행해 `lake.orders`에서 `silver_shop.orders`, 다시 `gold_shop.daily_revenue`를 만듭니다. 실행 identity `svc-dbt`는 이 두 스키마에만 쓸 수 있고, 노드별 실행 결과는 `gold_shop.dbt_run_audit`에 90일간 남습니다. `iceberg_table_maintenance` DAG는 매시 30분에 실행합니다.
- **조회·시각화**: Trino(Iceberg 커넥터)로 조회하고 Superset 대시보드로 봅니다. Trino 접근 제어는 OPA 정책이 결정합니다.

Airflow는 데이터가 지나가는 경로가 아니라 dbt 실행과 Iceberg 유지보수를 돌리는 **오케스트레이션 평면**입니다. Flink 잡 제출은 Airflow가 아니라 GitOps hook이 합니다.

## 플랫폼 평면

<Mermaid chart={`flowchart LR
  USER["사용자 · 운영자"] --> GW["APISIX 게이트웨이 · HTTPS 443"]
  GW --> SSO["Keycloak + OpenLDAP"]
  GW --> UI["Trino · Superset · Airflow · Flink UI · Grafana · Manager"]
  POL["policies/*.yaml"] --> COMP["policy-compiler"]
  COMP --> OUT["Keycloak 설정 · trino.rego · db-roles.sql"]
  ARGO["Argo CD"] -.->|"selfHeal"| PLAT["beluga-platform 차트"]
  ARGO -.->|"selfHeal"| DATA["beluga-data 차트"]`} />

- **게이트웨이**: 모든 HTTP UI는 `*.local.beluga.internal`(차트 값 `baseDomain`) 아래로 모이고 443 HTTPS로 서비스됩니다. 80은 443으로 301 리다이렉트되며, 인증서는 클러스터 내부 CA가 발급합니다. APISIX 3.21.0은 etcd 없이 API 기반 standalone으로 돌고, APISIX Ingress Controller 2.2.0(ADC 사이드카)이 라우트와 인증서를 메모리 설정으로 밀어 넣습니다(1분 주기 동기화). APISIX 재시작 뒤 정확한 지연은 측정하지 않았습니다. 게이트웨이 액세스 로그는 쿼리 문자열을 남기지 않고, 게이트웨이 OIDC 로그인 라우트는 PKCE(S256)를 씁니다.
- **SSO**: 선언 원천은 `gitops/values/sso.yaml`입니다. 자체 로그인이 없는 Flink UI·SeaweedFS filer·Lakekeeper UI는 APISIX `openid-connect`로 보호하고(Flink·filer는 `admins`/`engineers` 그룹만 통과), Argo CD·Trino·Superset·Airflow·OpenMetadata·Grafana·Manager는 앱이 직접 OIDC를 처리합니다.
- **정책**: `policies/`의 그룹·역할·리소스 YAML을 `manager/packages/policy-compiler`가 Keycloak 설정, Trino OPA Rego, PostgreSQL 권한 DDL로 컴파일합니다. dbt(`svc-dbt`), Iceberg 유지보수(`maintenance`), Manager 카탈로그 조회(`manager-catalog-reader`), Manager 품질 결과 조회(`svc-manager-quality-reader`)는 각자 필요한 권한만 가진 서비스 identity입니다. 다른 사용자의 Trino 쿼리 조회·종료는 `admins`에게만 있으며 쿼리 본문의 리터럴이 그대로 보입니다.
- **GitOps**: 두 Argo CD Application은 `selfHeal: true`라 커밋 없이 `kubectl apply`한 변경은 되돌아갑니다. 각 차트는 hook마다 해시를 담은 `*-hook-revision` ConfigMap을 렌더해 hook만 바뀐 커밋도 OutOfSync로 잡힙니다.
- **관측성**: VictoriaMetrics(single-node, 보존 7일)가 내장 스크레이프로 메트릭을 모으고, Grafana는 SSO 전용으로 그룹에 따라 역할을 줍니다. vmalert가 노드·PVC·CDC WAL, 서비스 다운·Kafka 브로커, CNPG 백업, 인증서 만료, ArgoCD 동기화, Flink 잡·체크포인트, 로그 수집 경보를 평가하고 Alertmanager가 Manager의 플랫폼 경보 화면으로 보냅니다. 외부 통지 수신자는 기본 꺼져 있고, 여러 경보는 라이브에서 발화를 확인하지 않았습니다.
- **감사 로그 저장소**: VictoriaLogs v1.57.0(보존 90일)과 `log-collection` 네임스페이스의 Fluent Bit 5.2.1 DaemonSet이 OPA 결정 로그, APISIX 액세스 로그, Lakekeeper 감사 이벤트, Keycloak 로그를 모읍니다. 분리된 장애 도메인도 Object Lock도 없어 변조에 견디는 감사 증거가 아니며, CHANGELOG는 이 저장소를 라이브 미검증으로 적습니다.
- **네트워크**: 차트의 워크로드 네임스페이스에는 ingress·egress default-deny와 필요한 흐름만 여는 허용 정책이 있습니다([검증·보안 게이트](/oss/beluga/validation-gates)).
- **클러스터**: k3s v1.36.7+k3s1이며 새 클러스터의 Kubernetes API 상태는 내장 etcd에 둡니다(서버는 1대). etcd 스냅숏은 `master-1` 디스크에만 있고 복원은 시험하지 않았습니다. 데이터베이스는 PostgreSQL 18(CNPG)입니다.

## 컨트롤 플레인

Beluga Manager(`manager/`)는 `beluga-platform` 차트로 `platform-system` 네임스페이스에 배포됩니다. 각 OSS가 자기 상태의 원천이고, Manager는 Kubernetes API·Flink REST·Lakekeeper를 읽어 서비스 상태와 파이프라인, 데이터 자산을 한 화면에서 보여 줍니다. 데이터 카탈로그는 선언된 거버넌스 정보(담당 팀, 분류, 보존, 계보)와 마지막 dbt 검사 결과도 보여 줍니다. 자세한 내용은 [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture)에 있습니다.

## 결정 기록

플랫폼 ADR은 저장소 `docs/adr/`에 있습니다. v0.3.0 기준 0001(Vagrant·k3s·GitOps), 0002(부트스트랩 시점 랜덤 자격증명), 0003(데이터 플랫폼 평면), 0004(DuckDB 보조 분석 엔진), 0005(beluga-manager 모노레포 통합), 0006(게이트웨이 SSO·OIDC), 0007(dbt Core 변환 계층), 0008(Iceberg 유지보수 서비스 identity), 0010(Manager Lakekeeper 조회 identity), 0011(vmalert·Alertmanager 경보), 0012(Manager 쿼리 이력 identity), 0013(PostgreSQL 권한 Epilogue 소유), 0014(Kubernetes 보안 기준선), 0015(Manager 카탈로그 거버넌스·품질), 0016(감사 로그 중앙 저장소), 0017(k3s 내장 etcd)이 있습니다.
