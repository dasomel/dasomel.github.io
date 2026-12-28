---
title: 플랫폼 개요
description: 로컬 k3s 위에 Kafka(+CDC) → Flink → Iceberg → Trino/Superset → Airflow 데이터 플랫폼을 IaC와 GitOps로 배포하는 Beluga의 범위와 v0.3.0 상태.
project: Beluga
path: beluga/overview
order: 1500
lastModified: 2026-12-28
---

# 플랫폼 개요

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

**Beluga**는 로컬 VM 위에 독립 k3s 클러스터를 만들고, 그 위에 Kafka(+CDC) → Flink → Iceberg 레이크하우스 → Trino/Superset → Airflow로 이어지는 데이터 플랫폼을 IaC(Vagrantfile + Helm + Argo CD GitOps)로 배포하는 개인/학습 스케일 프로젝트입니다. 업스트림 컴포넌트는 직접 빌드하거나 벤더링하지 않고 배포 시점에 각자의 레지스트리에서 받아옵니다. 예외는 이 저장소가 GHCR에 게시하고 digest로 고정하는 몇 개의 이미지(커넥터 JAR을 넣은 Beluga Flink, PostgreSQL 커넥터만 담은 Beluga Debezium Connect, dbt 런타임, Manager)입니다.

"프로덕션 레디"를 표방하지 않습니다. 알려진 한계는 저장소의 CHANGELOG와 `docs/mistakes-log.md`에 그대로 적습니다.

## 무엇을 검증하는가

개별 OSS 설치가 아니라 **데이터가 경계를 실제로 통과하는지**가 목표입니다. 두 가지 데모가 기본으로 함께 배포됩니다.

- **클릭스트림**: 합성 이벤트 생성기 → Kafka `events.clickstream` → Flink 세션화 → Iceberg `lake.events_enriched`
- **PostgreSQL CDC**: CNPG `shop` DB → Debezium → Kafka `cdc.shop.public.orders`/`customers` → Flink upsert 미러링 → Iceberg `lake.orders`/`lake.customers`

v0.2.0부터는 그 뒤에 dbt Core 변환 계층(`silver_shop.orders`, `gold_shop.daily_revenue`)이 Airflow DAG로 붙습니다.

## 구성 요약

| 레이어 | 컴포넌트 |
|---|---|
| 클러스터 | k3s v1.36.7(내장 etcd), Cilium, MetalLB |
| 게이트웨이·인증서 | APISIX(standalone) + Ingress Controller, cert-manager(내부 CA) |
| GitOps | Argo CD app-of-apps, `beluga-platform`/`beluga-data` 두 차트 |
| SSO·계정 | Keycloak + OpenLDAP(ldapium 이미지) |
| 정책 | OPA(Trino 접근 제어), OpenFGA(Lakekeeper 인가) |
| 수집·처리 | Strimzi Kafka(KRaft) + Debezium, Flink Kubernetes Operator |
| 레이크하우스 | Lakekeeper(Iceberg REST), SeaweedFS(S3), CloudNativePG |
| 분석·변환 | Trino, Superset, Airflow 3(LocalExecutor), dbt Core |
| 관측성 | VictoriaMetrics, Grafana, vmalert, Alertmanager, VictoriaLogs + Fluent Bit |
| 선택 | OpenMetadata + OpenSearch, Trino worker (48GB 이상 프로파일) |
| 컨트롤 플레인 | Beluga Manager(`manager/`) |

정확한 버전·이미지·라이선스의 단일 원천은 저장소 루트의 `VERSIONS.md`입니다. v0.3.0 대표 핀: Kubernetes v1.36.7(k3s v1.36.7+k3s1), Cilium 1.20.5, MetalLB 0.16.2, cert-manager 1.21.3, Argo CD 3.6.4, APISIX 3.21.0(Ingress Controller 2.2.0), Strimzi 1.3.1(Kafka 4.3.2), Debezium 3.7.1.Final, Flink Kubernetes Operator 1.16.1(런타임 Flink 2.3.1), Lakekeeper v0.15.1, SeaweedFS 4.57, CloudNativePG 1.30.2(PostgreSQL 18.7), Trino 484, Airflow 3.4.0, Superset 6.1.0, Keycloak 26.8.2, OPA 1.23.0, OpenFGA v1.23.0, VictoriaMetrics v1.158.0, VictoriaLogs v1.57.0, Fluent Bit 5.2.1, Alertmanager v0.35.1, Grafana 13.3.2, OpenMetadata 2.1.1 / OpenSearch 3.10.1(기본 꺼짐).

## v0.3.0에서 달라진 것

v0.1.0(2026-10-15)이 첫 태그였고, v0.2.0(2026-11-14)은 Manager 클러스터 배포, 게이트웨이·앱 SSO, dbt 변환 계층, Iceberg 유지보수, 관측성과 경보를 더했습니다. v0.3.0의 주요 변화는 다음과 같습니다.

- **전체 컴포넌트 갱신**: k3s v1.36.7+k3s1, PostgreSQL 18(재구축 필요), Flink 2.3.1, Trino 484 등
- **게이트웨이와 datastore**: APISIX standalone으로 etcd 제거, Kubernetes API 상태는 SQLite 대신 내장 etcd
- **네트워크와 전송 보안**: 네임스페이스별 default-deny, Kafka 평문 리스너 제거와 SCRAM-over-TLS, 게이트웨이 PKCE(S256)
- **백업과 관측성**: CNPG Barman Cloud Plugin, `manager-db` 백업과 노드 밖 사본, 서비스·DB·인증서 경보, 감사 로그 중앙 저장소
- **자격 증명**: `scripts/credentials.sh`는 기본으로 비밀값을 출력하지 않음
- **Manager**: 데이터 카탈로그의 선언된 거버넌스와 dbt 검사 결과, 쿼리 이력, 플랫폼 경보 화면

업그레이드 전에 [운영 가이드의 v0.2.0 → v0.3.0 업그레이드 주의](/oss/beluga/operations)를 확인하세요.

## 현재 한계 (v0.3.0)

- 라이브 증거는 2026-12-28에 삭제 후 재구축한 4노드 Vagrant 랩(32GB 프로필) 한 대뿐이며, 태그한 커밋의 인수 결과는 업스트림 #757에 기록됩니다. 기존 클러스터의 제자리 업그레이드는 시험하지 않았습니다.
- Airflow 컨테이너는 이전보다 메모리를 더 씁니다(limit 3072Mi, 피크 2.39GiB 실측). 원인은 증명되지 않았고 request(1024Mi)가 실사용보다 낮아 노드 메모리 압박 시 먼저 축출될 수 있습니다.
- `master-1`은 할당 가능량의 약 111~123%를 씁니다(2026-12-28).
- Kafka는 TLS와 SCRAM을 쓰지만 브로커 권한 검사가 꺼져 있어 인증된 클라이언트는 모든 토픽에 접근할 수 있고(#6), 토픽 복제본은 하나입니다.
- etcd 스냅숏은 `master-1` 디스크에만 있고 복원은 시험하지 않았습니다. PostgreSQL 백업의 노드 밖 사본에서의 복원도 실행하지 않았습니다.
- OpenMetadata와 OpenSearch는 기본 꺼짐이라 갱신한 버전은 렌더와 리뷰만 거쳤고 라이브에서 실행하지 않았습니다.
- Alertmanager 경보는 Manager 포털에 보이지만 외부 수신자는 기본 꺼짐입니다.
- 실행하지 않은 것: 수동 UI 호환성 확인, `tests/25`의 PR 단계(GitHub App Secret 없음), 업그레이드·롤백·부하 시험.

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
