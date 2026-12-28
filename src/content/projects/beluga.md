---
title: "Beluga"
description: "로컬 Kubernetes에서 Kafka·CDC·Flink·Iceberg·Trino·Superset·Airflow를 통합하는 데이터 플랫폼. 통합 control plane(manager/)을 같은 저장소에 포함"
github: "https://github.com/dasomel/beluga"
tags: ["Kubernetes", "k3s", "Data Platform", "Kafka", "Debezium", "Flink", "Iceberg", "Trino", "Airflow", "dbt", "GitOps", "Control Plane"]
order: 10
type: "own"
featured: true
problem: "모던 데이터 플랫폼의 핵심 컴포넌트는 각각 쉽게 설치할 수 있지만 CDC, streaming, lakehouse, query, BI, orchestration의 경계를 로컬 환경에서 일관되게 연결하고 검증하기가 어려움"
solution: "Vagrant와 k3s 위에 Helm·Argo CD GitOps로 전체 데이터 플랫폼을 재현하고, synthetic clickstream과 PostgreSQL CDC 두 가지 end-to-end 시나리오로 실제 동작을 검증"
---

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

## 프로젝트 소개

**Beluga**는 개인 개발 환경에서 현대적인 데이터 플랫폼의 전체 흐름을 재현하기 위한 Kubernetes 기반 self-hosted data platform입니다.

핵심은 개별 OSS를 모아 놓는 것이 아니라 다음과 같은 **데이터 lifecycle을 하나의 재현 가능한 환경에서 검증하는 것**입니다.

<Mermaid chart={`flowchart TB
  SRC["Source / PostgreSQL"] -->|"Debezium CDC"| KAFKA["Kafka"]
  GEN["Clickstream generator"] --> KAFKA
  KAFKA --> FLINK["Flink"]
  FLINK --> ICEBERG["Iceberg Lakehouse"]
  ICEBERG --> DBT["dbt (Airflow DAG)"]
  DBT --> ICEBERG
  ICEBERG --> TRINO["Trino"]
  TRINO --> SUPERSET["Superset"]`} />

Beluga는 “프로덕션 규모 데이터 플랫폼”을 표방하지 않습니다. 로컬에서 데이터 플랫폼의 통합 동작, 권한 모델, storage/query 경계와 GitOps 운영 패턴을 실험하기 위한 **개인/학습 스케일 reference platform**입니다.

## 플랫폼 구성

| 영역 | 컴포넌트 | 역할 |
|---|---|---|
| Cluster | k3s + Cilium + MetalLB | 로컬 Kubernetes 실행 기반 |
| Gateway | APISIX(standalone) + Ingress Controller, cert-manager | 플랫폼 UI 및 API entrypoint, 내부 CA |
| GitOps | Argo CD | app-of-apps 기반 선언적 배포 |
| Identity | Keycloak + OpenLDAP | 인증 및 그룹 기반 접근 제어, 게이트웨이·앱 SSO |
| Policy | OPA + OpenFGA | Trino 접근 정책과 lakehouse 인가 |
| Streaming | Strimzi Kafka + Debezium | Event streaming / CDC |
| Processing | Flink Kubernetes Operator | Stateful stream processing (Kubernetes HA) |
| Catalog | Lakekeeper | Iceberg REST catalog |
| Storage | SeaweedFS | S3-compatible object storage |
| Database | CloudNativePG | PostgreSQL source / metadata DB |
| Query | Trino | Iceberg distributed SQL |
| BI | Superset | Interactive analytics / dashboards |
| Transformation | dbt Core | silver/gold medallion 변환 |
| Orchestration | Airflow 3 | dbt 실행, Iceberg 유지보수 DAG |
| Optional Governance | OpenMetadata + OpenSearch | metadata / lineage |
| Observability | VictoriaMetrics + Grafana, vmalert + Alertmanager, VictoriaLogs + Fluent Bit | 메트릭, SSO 대시보드, 경보, 감사 로그 |

정확한 버전/이미지/라이선스의 단일 원천은 저장소의 [`VERSIONS.md`](https://github.com/dasomel/beluga/blob/v0.3.0/VERSIONS.md)이다. v0.3.0 기준 주요 핀: Kubernetes v1.36.7(k3s v1.36.7+k3s1), Cilium 1.20.5, MetalLB 0.16.2, cert-manager 1.21.3, Argo CD 3.6.4, APISIX 3.21.0(Ingress Controller 2.2.0), Strimzi 1.3.1(Kafka 4.3.2), Debezium 3.7.1.Final, Flink Kubernetes Operator 1.16.1(런타임 Flink 2.3.1), Lakekeeper v0.15.1, SeaweedFS 4.57, CloudNativePG 1.30.2(PostgreSQL 18.7), Trino 484, Airflow 3.4.0, Superset 6.1.0, Keycloak 26.8.2, OPA 1.23.0, OpenFGA v1.23.0, VictoriaMetrics v1.158.0, VictoriaLogs v1.57.0, Fluent Bit 5.2.1, Alertmanager v0.35.1, Grafana 13.3.2, OpenMetadata 2.1.1 / OpenSearch 3.10.1(기본 꺼짐).

## 핵심 설계 포인트

### 1. Kubernetes가 데이터 플랫폼의 공통 운영 경계

각 데이터 컴포넌트가 서로 다른 설치 방법을 사용하지 않도록 Helm과 Operator를 중심으로 Kubernetes 리소스에 맞춥니다. Beluga의 주요 차트는 `beluga-platform`과 `beluga-data`로 계층화되어 있습니다.

### 2. GitOps가 실제 deployment contract

Argo CD App-of-Apps를 통해 플랫폼과 데이터 레이어를 선언적으로 배포하고, 두 Application은 `selfHeal`로 동작합니다. 따라서 “로컬에서 한 번 잘 동작했다”가 아니라 Git 상태와 실제 cluster 상태를 비교할 수 있습니다. hook만 바뀐 커밋도 drift로 잡히도록 차트가 hook 해시를 함께 렌더합니다.

### 3. 데이터 경로를 두 개의 시나리오로 검증

- **Clickstream demo** — synthetic events → Kafka → Flink → Iceberg → Trino/Superset
- **PostgreSQL CDC** — PostgreSQL → Debezium → Kafka → Flink → Iceberg → dbt silver/gold

이는 단순 chart install 성공보다 실제 데이터가 경계를 통과하는지를 검증합니다.

### 4. 서비스 identity는 필요한 권한만

dbt(`svc-dbt`), Iceberg 유지보수(`maintenance`), Manager의 카탈로그 조회(`manager-catalog-reader`)·쿼리 이력(`manager-query-history`)·dbt 결과 조회(`svc-manager-quality-reader`)는 각자 전용 Keycloak 클라이언트와 최소 권한을 가집니다. 권한은 `policies/`의 선언에서 컴파일됩니다.

## 아키텍처

<Mermaid chart={`flowchart TB
  subgraph CLUSTER["Beluga local cluster"]
    EDGE["Gateway · Identity · Policy"]
    KAFKA["Kafka / CDC"]
    PLATFORM["Platform Services · Observability"]
    FLINK["Flink"]
    LAKE["Lakekeeper + SeaweedFS"]
    TRINO["Trino"]
    SUPERSET["Superset"]
    AIRFLOW["Airflow · dbt"]
    MANAGER["Beluga Manager"]
    EDGE --> KAFKA
    EDGE --> PLATFORM
    KAFKA --> FLINK
    FLINK --> LAKE
    LAKE --> TRINO
    TRINO --> SUPERSET
    AIRFLOW -.-> LAKE
    MANAGER -.-> FLINK
    MANAGER -.-> LAKE
  end`} />

## 로컬 리소스 모델

Beluga는 VM 4대와 전체 데이터 스택을 함께 구동하므로 가벼운 demo가 아닙니다.

- 최소 호스트 RAM: **32GB**
- 48GB 이상: OpenMetadata 및 Trino worker 등 확장 profile 사용 가능
- 64GB 이상: worker memory 추가 확장
- VMware Fusion(ARM64) 또는 VirtualBox(AMD64) 지원
- 저장소 기본 profile은 32이며 `configs/cluster.env`가 값을 고정해 호스트 RAM 자동 선택과 `BELUGA_PROFILE` 환경 변수는 적용되지 않음. 다른 profile은 이 파일을 고쳐 선택
- Vagrant 외에 Kakao Cloud 배포 경로와 Colima 단일 노드 실습 가이드가 있음

따라서 Kube-Ready-Box처럼 “노드 baseline”을 제공하는 프로젝트와 달리 Beluga는 **전체 data platform 통합 비용을 한 번에 보여주는 상위 reference environment**입니다.

## 검증 구조

Beluga는 렌더링 성공과 실제 동작을 구분합니다. `make validate`는 클러스터 없이 렌더·정적 계약을 확인하고, `make test`는 56개 검증 스크립트를 순서대로 실행하며, 일부는 조건이 없으면 건너뜁니다.

<Mermaid chart={`flowchart TB
  TEST["make test"] --> CORE["01-05 · cluster, Kafka+CDC, Flink+Iceberg, Trino, Airflow"]
  CORE --> AUTHZ["06-17 · authz, gateway, TLS, Flink SQL, policy compiler seam, netpol"]
  AUTHZ --> SSO["18-26 · profiles, Kakao, SSO, Manager audit/SSO change"]
  SSO --> DATA["27-31 · dbt, Iceberg maintenance, CDC WAL, Manager assets, alerting"]
  DATA --> OPS["32-38 · clock, pipeline E2E, backup/restore, DNS, remote logging"]
  OPS --> SEC["39-56 · default-deny, Kafka TLS, audit logs, CA, query latency"]`} />

각 단계는 “서비스가 설치되었는가”가 아니라 실제 API와 데이터 흐름이 기대한 상태인지 확인합니다.

## 보안 및 자격증명

Beluga는 repository에 비밀번호를 커밋하지 않고 bootstrap 시점에 credential을 생성합니다. Kubernetes Secret에 저장하고 Helm에는 값 자체가 아니라 필요한 참조만 넘기는 구조를 사용합니다. `scripts/credentials.sh`는 기본으로 이름·계정·Secret 위치만 보여 주고, 비밀값은 `--show`나 `--show-all`, `--raw`로 요청해야 출력합니다.

또한 `policies/`를 별도 source of truth로 두어 Keycloak, Rego, PostgreSQL 권한 산출물 사이의 일관성을 관리합니다. Dockerfile 베이스 이미지는 digest로 고정하고, Trivy HIGH 발견은 차단 조건입니다.

## Operations Agent (읽기 전용 PoC)

이슈 #108의 첫 안전 실행 슬라이스로, `scripts/agent/operations_agent.py`가 클러스터를 관찰하고 장애 신호를 수집해 **mutation 없이 remediation 제안만** 만드는 read-only PoC입니다.

- 실행 경로는 OpenForge Agent Execution Security 원칙을 따릅니다: 요청 → 고정 tool/target 해석 → canonical invocation digest → risk 분류 → 요청측 인가 → 고정 argv executor(읽기 전용만) → 결과 해싱/findings → evidence 기록.
- `configs/operations-agent-policy.json`이 tool별 risk class를 선언합니다 — `cluster.nodes`/`cluster.pods`/`cluster.events`/`gitops.applications`는 `read-only-diagnostic`으로 실행 가능하고, `data.mutate`/`external.http`/`platform.privileged`는 `approvalRequired: true`이면서 PoC 단계에서는 `executable: false`로 원천 차단됩니다. approval 플래그가 비활성 class를 실행 가능하게 만들지는 않습니다.
- 안전 불변식: model이 생성한 자유 형식 shell/kubectl 인자를 실행하지 않고 code-owned argv만 subprocess에 도달, 공유 `~/.kube/config` 대신 격리된 kubeconfig 강제, Kubernetes context는 항상 `beluga`, evidence에는 원본 출력 대신 해시/바이트 수/상태만 저장.
- cluster-inspector·data-service-inspector·identity-inspector·storage-inspector·observability-inspector·hypothesis-agent·verifier로 역할이 설계되어 있으나, 현재 구현은 공용 read-only 검사 경계뿐이고 role별 그래프 오케스트레이션은 아직 future work입니다.
- `make test-agent`로 라이브 클러스터 없이 정책/보안 스위트를 검증하며, 이 계약을 지키는 CI(`operations-agent-security.yml`)가 상시 구동됩니다.

## 현재 상태

Beluga는 개인/학습 스케일의 reference implementation입니다.

- 최신 릴리스는 v0.3.0(2026-12-28)입니다. k3s를 포함한 전체 컴포넌트를 갱신하고, 게이트웨이의 etcd를 없애고(APISIX standalone), Kubernetes API 상태를 내장 etcd로 옮겼습니다.
- 네임스페이스별 default-deny NetworkPolicy, Kafka 평문 리스너 제거와 SCRAM-over-TLS, CNPG Barman Cloud Plugin 백업, 감사 로그 90일 중앙 보관, Manager의 거버넌스·dbt 결과·쿼리 이력·플랫폼 경보 화면이 들어갔습니다.
- v0.2.0에서 올릴 때는 PostgreSQL 17 → 18의 제자리 업그레이드가 불가하고(데이터가 필요한 클러스터에 동기화 금지), 제자리 업그레이드는 시험하지 않았으며, SQLite 클러스터는 `K3S_DATASTORE=sqlite`가 필요하고, Flink CRD와 일부 Secret을 먼저 만들어야 합니다. 절차는 [운영 가이드](/oss/beluga/operations)에 있습니다.
- Operations Agent는 read-only 진단 프로파일만 실행 가능하며, data mutation/외부 egress/privileged 작업 실행은 계약상 비활성화된 상태입니다.

### 알려진 한계

- 라이브 증거는 2026-12-28에 삭제 후 재구축한 4노드 Vagrant 랩(32GB 프로필) 한 대뿐이며, 태그한 커밋의 인수 결과는 업스트림 #757에 기록됩니다. 기존 클러스터의 제자리 업그레이드는 시험하지 않았습니다.
- Airflow 컨테이너는 이전보다 메모리를 더 씁니다(limit 3072Mi, 피크 2.39GiB 실측). 원인은 증명되지 않았고 request(1024Mi)가 실사용보다 낮아 노드 메모리 압박 시 먼저 축출될 수 있습니다.
- `master-1`은 할당 가능량의 약 111~123%를 씁니다(2026-12-28).
- Kafka는 TLS와 SCRAM을 쓰지만 브로커 권한 검사가 꺼져 있어 인증된 클라이언트는 모든 토픽에 접근할 수 있고(#6), 토픽 복제본은 하나입니다.
- etcd 스냅숏은 `master-1` 디스크에만 있고 복원은 시험하지 않았습니다. PostgreSQL 백업의 노드 밖 사본에서의 복원도 실행하지 않았습니다.
- OpenMetadata와 OpenSearch는 기본 꺼짐이라 갱신한 버전은 렌더와 리뷰만 거쳤고 라이브에서 실행하지 않았습니다.
- Alertmanager 경보는 Manager 포털에 보이지만 외부 수신자는 기본 꺼짐입니다.
- 실행하지 않은 것: 수동 UI 호환성 확인, `tests/25`의 PR 단계(GitHub App Secret 없음), 업그레이드·롤백·부하 시험.

## Beluga Manager (`manager/`)

**Beluga Manager**는 Beluga 데이터 플랫폼의 통합 Control Plane입니다. 별도 저장소 `dasomel/beluga-manager`였으나 2026-10-15 [ADR-0005](https://github.com/dasomel/beluga/blob/main/docs/adr/0005-consolidate-beluga-manager-into-monorepo-ko.md)에 따라 이 저장소의 `manager/` 디렉터리로 통합(전체 히스토리 보존)되었고, 이전 저장소는 아카이브되었습니다.

Kafka, Flink, Iceberg, Trino, Airflow는 계속 자신의 리소스에 대한 authoritative system이고, Manager는 OSS UI를 복제하지 않고 이들의 API를 adapter로 연결해 플랫폼 수준의 질문(어떤 Job이 어떤 Table로 이어지는가, 어느 서비스가 degraded인가)에 답합니다.

| 도메인 | 역할 |
|---|---|
| Pipeline | Kafka → Flink → Iceberg → Trino 데이터 흐름의 cross-service 상관 |
| Data Asset | catalog, schema, table과 query context |
| Service | 개별 OSS를 platform capability로 표현 (identity, version, health, dependency) |
| Operations | health, event, resource, dependency를 하나의 context로 묶음 |

<Mermaid chart={`flowchart TB
  UI["Manager Web · PKCE 로그인"] --> API["Domain API · JWT 검증"]
  API --> K8S["Kubernetes API"]
  API --> FLINK["Flink REST"]
  API --> LK["Lakekeeper"]
  API --> GH["GitHub PR · SSO 변경"]
  API --> DB["감사 DB"]`} />

**저장소 구성** — `manager/`는 자체 `package.json`과 lockfile을 가진 npm workspace(`packages/domain-api`, `packages/policy-compiler`, `packages/web`)입니다. `manager-ci.yml`이 `manager/**` 변경에만 CI를 실행하고, `manager-images.yml`이 main 병합 시 이미지를 GHCR에 게시합니다. Manager 변경은 플랫폼 릴리스 CHANGELOG에 함께 기록됩니다.

**Policy compiler seam** — `policies/`의 YAML은 `manager/packages/policy-compiler`가 Keycloak, Trino OPA Rego(`trino.rego`), PostgreSQL DDL(`db-roles.sql`)로 컴파일합니다. 통합 전에는 두 워크플로가 서로 다른 SHA로 고정한 외부 체크아웃을 썼지만, 지금은 테스트 14와 `ci.yml`/`release.yml`이 같은 트리의 `manager/`에서 컴파일러를 실행합니다. 컴파일러 변경과 재생성된 산출물은 한 PR로 들어갑니다.

**현재 성숙도 (v0.3.0)** — `beluga-platform` 차트가 Manager를 `manager.<baseDomain>`에 배포합니다. Keycloak PKCE 로그인과 Bearer JWT 검증이 들어갔고, 서비스 헬스·이벤트·리소스는 Kubernetes API, 파이프라인은 Flink REST, 데이터 자산 이름은 Lakekeeper에서 실제로 읽습니다. v0.3.0에서는 데이터 카탈로그의 선언된 거버넌스와 마지막 dbt 검사 결과, 자기 쿼리 이력, 싱크 테이블 신선도, Superset SQL Lab 연결, 플랫폼 경보 화면이 더해졌습니다. 관리자는 SSO 엔드포인트의 `allowedGroups` 변경을 GitHub PR로 제출하고, reconciler가 병합과 Argo CD 반영까지 추적하며 감사 DB에 기록합니다. Kafka·Debezium·Airflow 어댑터, 노드 단위 데이터 자산 인가, 범용 mutating 작업은 아직 없습니다.

열려 있던 beluga-manager 이슈 22건은 이 저장소의 #239–#260(`area:manager` 라벨)으로 이전되었습니다. 자세한 내용은 [매니저 개요](/oss/beluga/manager-overview), [아키텍처](/oss/beluga/manager-architecture), [개발](/oss/beluga/manager-development), [운영](/oss/beluga/manager-operations)을 참고하세요. 통합 배경은 블로그 글 [beluga-manager를 beluga 모노레포로 통합한 이유](/ko/posts/beluga-manager-monorepo-consolidation)에 정리했습니다.

## 시작하기

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga
make up
make status
make test
```

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [플랫폼 개요](/oss/beluga/overview) | 범위, v0.3.0 변경점, 한계 |
| Architecture | [데이터 파이프라인 구조](/oss/beluga/architecture) | 데이터 흐름과 게이트웨이·identity·정책·GitOps 경계 |
| Getting Started | [설치 가이드](/oss/beluga/getting-started) | VM → k3s → GitOps bootstrap, DNS·TLS, 검증 |
| Operations | [운영 가이드](/oss/beluga/operations) | DAG 운영, 관측성·경보, GitOps 동기화 |
| Troubleshooting | [장애 대응](/oss/beluga/troubleshooting) | CDC WAL, Flink HA, hook 변경, Colima, SQLite |
| Manager | [매니저 개요](/oss/beluga/manager-overview) | `manager/` control plane 범위와 v0.3.0 구현 상태 |
| Manager Architecture | [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture) | 데이터 소스, 인증, SSO 변경 흐름, policy seam |
| Manager Development | [개발 가이드](/oss/beluga/manager-development) | `cd manager && npm install` |
| Manager Operations | [배포 및 운영](/oss/beluga/manager-operations) | 차트 구성, Secret, 라이브 테스트 |

## 프로젝트 관계

<Mermaid chart={`flowchart TB
  READY["kube-ready-box"] --> K8S["Beluga local Kubernetes"]
  K8S --> FLOW["Kafka → Flink → Iceberg → Trino → Superset"]
  FLOW --> MANAGER["manager/\nunified control plane · live read + SSO change PR"]`} />
