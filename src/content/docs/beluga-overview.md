---
title: 플랫폼 개요
description: 로컬 k3s 위에 Kafka(+CDC) → Flink → Iceberg → Trino/Superset → Airflow 데이터 플랫폼을 IaC와 GitOps로 배포하는 Beluga의 범위와 v0.2.0 상태.
project: Beluga
path: beluga/overview
order: 1500
lastModified: 2026-12-11
---

# 플랫폼 개요

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-11 확인

**Beluga**는 로컬 VM 위에 독립 k3s 클러스터를 만들고, 그 위에 Kafka(+CDC) → Flink → Iceberg 레이크하우스 → Trino/Superset → Airflow로 이어지는 데이터 플랫폼을 IaC(Vagrantfile + Helm + Argo CD GitOps)로 배포하는 개인/학습 스케일 프로젝트입니다. 업스트림 컴포넌트는 직접 빌드하거나 벤더링하지 않고 배포 시점에 각자의 레지스트리에서 받아옵니다. 예외는 이 저장소가 GHCR에 게시하고 digest로 고정하는 몇 개의 이미지(커넥터 JAR을 넣은 Beluga Flink, dbt 런타임, Manager)입니다.

"프로덕션 레디"를 표방하지 않습니다. 알려진 한계는 저장소의 CHANGELOG와 `docs/mistakes-log.md`에 그대로 적습니다.

## 무엇을 검증하는가

개별 OSS 설치가 아니라 **데이터가 경계를 실제로 통과하는지**가 목표입니다. 두 가지 데모가 기본으로 함께 배포됩니다.

- **클릭스트림**: 합성 이벤트 생성기 → Kafka `events.clickstream` → Flink 세션화 → Iceberg `lake.events_enriched`
- **PostgreSQL CDC**: CNPG `shop` DB → Debezium → Kafka `cdc.shop.public.orders`/`customers` → Flink upsert 미러링 → Iceberg `lake.orders`/`lake.customers`

v0.2.0부터는 그 뒤에 dbt Core 변환 계층(`silver_shop.orders`, `gold_shop.daily_revenue`)이 Airflow DAG로 붙습니다.

## 구성 요약

| 레이어 | 컴포넌트 |
|---|---|
| 클러스터 | k3s(v1.36 채널), Cilium, MetalLB |
| 게이트웨이·인증서 | APISIX + etcd, cert-manager(내부 CA) |
| GitOps | Argo CD app-of-apps, `beluga-platform`/`beluga-data` 두 차트 |
| SSO·계정 | Keycloak + OpenLDAP(ldapium 이미지) |
| 정책 | OPA(Trino 접근 제어), OpenFGA(Lakekeeper 인가) |
| 수집·처리 | Strimzi Kafka(KRaft) + Debezium, Flink Kubernetes Operator |
| 레이크하우스 | Lakekeeper(Iceberg REST), SeaweedFS(S3), CloudNativePG |
| 분석·변환 | Trino, Superset, Airflow 3(LocalExecutor), dbt Core |
| 관측성 | VictoriaMetrics, Grafana, vmalert, Alertmanager |
| 선택 | OpenMetadata + OpenSearch, Trino worker (48GB 이상 프로파일) |
| 컨트롤 플레인 | Beluga Manager(`manager/`) |

정확한 버전·이미지·라이선스의 단일 원천은 저장소 루트의 `VERSIONS.md`입니다. 대표 핀: Strimzi 1.1.0(Kafka 4.3.0), Debezium 3.6.1.Final, Flink Operator 1.15.0(런타임 Flink 1.20.0), Lakekeeper v0.13.1, Trino 483, Airflow 3.3.0, Superset 6.1.0, Keycloak 26.7.1, PostgreSQL 17.6, VictoriaMetrics v1.155.0, Grafana 13.3.0.

## v0.2.0에서 달라진 것

v0.1.0(2026-10-15)은 핵심 파이프라인, 정책 컴파일러, 릴리스 증적 파이프라인을 담은 첫 태그였습니다. v0.2.0의 주요 변화는 다음과 같습니다.

- **Beluga Manager 클러스터 배포**: `manager.<baseDomain>`에서 Keycloak PKCE 로그인, 실상태 조회(Kubernetes, Flink, Lakekeeper), GitHub PR 기반 SSO 변경 요청
- **게이트웨이·앱 SSO**: 자체 로그인이 없는 Flink UI·SeaweedFS filer·Lakekeeper UI는 APISIX에서 OIDC, Argo CD·Trino·Superset·Airflow·OpenMetadata·Grafana는 앱 수준 OIDC
- **dbt 변환 계층**과 **Iceberg 유지보수 DAG**: 각각 범위가 제한된 서비스 identity로 실행
- **관측성**: VictoriaMetrics + Grafana, vmalert + Alertmanager 경보
- **안정화**: CDC 복제 슬롯 WAL 상한, Flink Kubernetes HA, 모든 컨테이너의 ephemeral-storage 상한, ArgoCD hook 전용 변경 감지
- **배포 경로 추가**: Kakao Cloud(`csp/kakao-cloud/`), Colima 단일 노드 실습 가이드

v0.2.0 이후 main에는 네임스페이스별 default-deny NetworkPolicy, Kafka SCRAM-over-TLS 전환, 공급망 핀 강화 등 아직 릴리스되지 않은 작업이 쌓여 있습니다. 이 문서들은 릴리스된 v0.2.0 동작만 설명합니다.

## 현재 한계 (v0.2.0)

- 0.1.0 이후 변경은 Colima 단일 노드 k3s에서 라이브 검증했고, Vagrant 4노드 기준 환경의 재검증은 보류 상태입니다.
- Alertmanager는 null 수신자로 배포됩니다. 경보는 발생하고 Grafana·Alertmanager에서 보이지만 어디로도 전달되지 않습니다.
- 저장소 손실 뒤 읽을 수 없는 체크포인트 핸들은 Flink HA가 자동 복구하지 못하고, Flink 경보도 아직 없습니다(#412).
- Kafka TLS·인증(#6)과 빌드 의존성 fail-closed(#103)는 위험 수용 상태로 열려 있습니다.

## 이어 읽기

- [데이터 파이프라인 구조](/oss/beluga/architecture)
- [클러스터 설치 가이드](/oss/beluga/getting-started)
- [데이터 운영 가이드](/oss/beluga/operations)
- [장애 대응 가이드](/oss/beluga/troubleshooting)
- [차트 값 레퍼런스](/oss/beluga/chart-values)
- [정책 선언과 컴파일러](/oss/beluga/policy)
- [데이터 거버넌스와 품질 검사](/oss/beluga/data-governance)
- [운영 도구 레퍼런스](/oss/beluga/tooling)
- [검증·보안 게이트](/oss/beluga/validation-gates)
- [매니저 개요](/oss/beluga/manager-overview)
