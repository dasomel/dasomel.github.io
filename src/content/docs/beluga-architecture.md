---
title: 데이터 파이프라인 구조
description: CDC·클릭스트림 → Kafka → Flink → Iceberg → dbt/Trino/Superset 데이터 흐름과 게이트웨이·identity·정책·GitOps·관측성 경계.
project: Beluga
path: beluga/architecture
order: 1501
lastModified: 2026-12-11
---

# 데이터 파이프라인 구조

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-11 확인

Beluga의 데이터 흐름은 Kafka 기반 스트리밍과 Iceberg 레이크하우스를 결합합니다. 아래 테이블·토픽 이름은 `beluga-data` 차트의 Flink SQL(`files/flink-sql/`)과 `dbt/` 프로젝트에서 확인한 값입니다.

## 데이터 경로

<Mermaid chart={`flowchart TB
  GEN["clickstream-gen"] -->|"events.clickstream"| KAFKA["Kafka (Strimzi, KRaft)"]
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

- **수집**: Debezium Kafka Connect가 `shop` DB의 `orders`·`customers`를 `cdc.shop.public.*` 토픽으로 보내고, 합성 클릭스트림 생성기가 `events.clickstream`에 이벤트를 씁니다. v0.2.0에서 Debezium은 10초 heartbeat를 쓰고, CNPG는 `max_slot_wal_keep_size=1GB`로 슬롯이 붙잡는 WAL을 제한합니다.
- **스트림 처리**: Flink SQL 세 개(`events_sessionization`, `cdc_orders`, `cdc_customers`)를 Helm hook Job이 Flink 세션 클러스터에 제출합니다. Beluga Flink 이미지에 Kafka·Iceberg 커넥터 JAR이 들어 있어 파드 시작 때 Maven Central에서 내려받지 않습니다. Kubernetes HA와 SeaweedFS에 둔 체크포인트로 JobManager 재시작 뒤에도 커밋된 오프셋에서 이어 읽습니다.
- **레이크하우스**: Iceberg 카탈로그는 Lakekeeper(REST), 데이터는 SeaweedFS S3에 있습니다. Lakekeeper 인가는 OpenFGA가 맡습니다.
- **변환**: `dbt_shop_medallion` DAG가 dbt 이미지를 KubernetesPodOperator로 실행해 `lake.orders`에서 `silver_shop.orders`, 다시 `gold_shop.daily_revenue`를 만듭니다. 실행 identity `svc-dbt`는 이 두 스키마에만 쓸 수 있고, 노드별 실행 결과는 `gold_shop.dbt_run_audit`에 남습니다.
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

- **게이트웨이**: 모든 HTTP UI는 `*.local.beluga.internal`(차트 값 `baseDomain`) 아래로 모이고 443 HTTPS로 서비스됩니다. 80은 443으로 301 리다이렉트되며, 인증서는 클러스터 내부 CA가 발급합니다.
- **SSO**: 선언 원천은 `gitops/values/sso.yaml`입니다. 자체 로그인이 없는 Flink UI·SeaweedFS filer·Lakekeeper UI는 APISIX `openid-connect`로 보호하고(Flink·filer는 `admins`/`engineers` 그룹만 통과), Argo CD·Trino·Superset·Airflow·OpenMetadata·Grafana·Manager는 앱이 직접 OIDC를 처리합니다.
- **정책**: `policies/`의 그룹·역할·리소스 YAML을 `manager/packages/policy-compiler`가 Keycloak 설정, Trino OPA Rego, PostgreSQL 권한 DDL로 컴파일합니다. dbt(`svc-dbt`), Iceberg 유지보수(`maintenance`), Manager 카탈로그 조회(`manager-catalog-reader`)는 각자 필요한 권한만 가진 서비스 identity입니다.
- **GitOps**: 두 Argo CD Application은 `selfHeal: true`라 커밋 없이 `kubectl apply`한 변경은 되돌아갑니다. 각 차트는 hook마다 해시를 담은 `*-hook-revision` ConfigMap을 렌더해 hook만 바뀐 커밋도 OutOfSync로 잡힙니다.
- **관측성**: VictoriaMetrics(single-node, 보존 7일)가 내장 스크레이프로 메트릭을 모으고, Grafana는 SSO 전용으로 그룹에 따라 역할을 줍니다. vmalert와 Alertmanager가 노드 파일시스템·PVC·CDC WAL 경보를 평가합니다.

## 컨트롤 플레인

Beluga Manager(`manager/`)는 v0.2.0부터 `beluga-platform` 차트로 `platform-system` 네임스페이스에 배포됩니다. 각 OSS가 자기 상태의 원천이고, Manager는 Kubernetes API·Flink REST·Lakekeeper를 읽어 서비스 상태와 파이프라인, 데이터 자산을 한 화면에서 보여 줍니다. 자세한 내용은 [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture)에 있습니다.

## 결정 기록

플랫폼 ADR은 저장소 `docs/adr/`에 있습니다. v0.2.0 기준 0001(Vagrant·k3s·GitOps), 0002(부트스트랩 시점 랜덤 자격증명), 0003(데이터 플랫폼 평면), 0004(DuckDB 보조 분석 엔진), 0005(beluga-manager 모노레포 통합), 0006(게이트웨이 SSO·OIDC), 0007(dbt Core 변환 계층), 0008(Iceberg 유지보수 서비스 identity), 0010(Manager Lakekeeper 조회 identity), 0011(vmalert·Alertmanager 경보)이 있습니다.
