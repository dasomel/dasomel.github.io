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

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-27 확인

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
| Gateway | APISIX + etcd, cert-manager | 플랫폼 UI 및 API entrypoint, 내부 CA |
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
| Observability | VictoriaMetrics + Grafana, vmalert + Alertmanager | 메트릭, SSO 대시보드, 경보 |

정확한 버전/이미지/라이선스의 단일 원천은 저장소의 [`VERSIONS.md`](https://github.com/dasomel/beluga/blob/v0.2.0/VERSIONS.md)이다. v0.2.0 기준 주요 핀: Kubernetes v1.36(k3s 채널), Strimzi Kafka Operator 1.1.0(KRaft, Kafka 4.3.0), Debezium 3.6.1.Final, Flink Kubernetes Operator 1.15.0(런타임 Flink 1.20.0), Lakekeeper v0.13.1, Trino 483, Airflow 3.3.0, Superset 6.1.0, Keycloak 26.7.1, CloudNativePG(PostgreSQL 17.6), VictoriaMetrics v1.155.0, Grafana 13.3.0.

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

dbt(`svc-dbt`), Iceberg 유지보수(`maintenance`), Manager 카탈로그 조회(`manager-catalog-reader`)는 각자 전용 Keycloak 클라이언트와 최소 권한을 가집니다. 권한은 `policies/`의 선언에서 컴파일됩니다.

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
- 호스트 메모리에 따라 profile을 자동 선택하고, `BELUGA_PROFILE`로 직접 지정 가능
- Vagrant 외에 Kakao Cloud 배포 경로와 Colima 단일 노드 실습 가이드가 있음

따라서 Kube-Ready-Box처럼 “노드 baseline”을 제공하는 프로젝트와 달리 Beluga는 **전체 data platform 통합 비용을 한 번에 보여주는 상위 reference environment**입니다.

## 검증 구조

Beluga는 렌더링 성공과 실제 동작을 구분합니다. `make validate`는 클러스터 없이 렌더·정적 계약을 확인하고, `make test`는 31개 라이브 스크립트를 순서대로 실행합니다.

<Mermaid chart={`flowchart TB
  TEST["make test"] --> CORE["01-05 · cluster, Kafka+CDC, Flink+Iceberg, Trino, Airflow"]
  CORE --> AUTHZ["06-17 · authz, gateway, TLS, Flink SQL, policy compiler seam, netpol"]
  AUTHZ --> SSO["18-26 · profiles, Kakao, SSO, Manager audit/SSO change"]
  SSO --> DATA["27-31 · dbt, Iceberg maintenance, CDC WAL, Manager assets, alerting"]`} />

각 단계는 “서비스가 설치되었는가”가 아니라 실제 API와 데이터 흐름이 기대한 상태인지 확인합니다.

## 보안 및 자격증명

Beluga는 repository에 비밀번호를 커밋하지 않고 bootstrap 시점에 credential을 생성합니다. Kubernetes Secret에 저장하고 Helm에는 값 자체가 아니라 필요한 참조만 넘기는 구조를 사용합니다.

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

- v0.1.0(2026-10-15)이 첫 태그, v0.2.0이 최신 릴리스입니다. v0.2.0은 Manager 클러스터 배포, 게이트웨이·앱 SSO, dbt 변환 계층, Iceberg 유지보수, VictoriaMetrics/Grafana 관측성과 경보, Kakao Cloud 배포 경로를 더했습니다.
- 0.1.0 이후 변경은 Colima 단일 노드 k3s에서 라이브 검증했고, Vagrant 4노드 기준 환경의 재검증은 보류 상태입니다.
- 실제 장애에서 나온 보강이 들어갔습니다: CDC 복제 슬롯 WAL 상한과 heartbeat(2026-11-12 디스크 압박 사고), Flink Kubernetes HA, 모든 컨테이너 ephemeral-storage 상한.
- 남은 한계: Alertmanager는 null 수신자라 경보가 외부로 전달되지 않음, 읽을 수 없는 Flink 체크포인트 핸들은 자동 복구 불가(#412), Kafka TLS·인증(#6)과 빌드 의존성 fail-closed(#103)는 위험 수용 상태.
- v0.2.0 이후 main에는 네임스페이스별 default-deny NetworkPolicy, Kafka 평문 리스너 제거와 SCRAM-over-TLS 전환, 게이트웨이 로그인 PKCE(S256) 적용 등 미릴리스 작업이 쌓여 있습니다.
- 같은 미릴리스 범위에는 Manager Data Catalog의 선언된 거버넌스(owner·steward·classification·freshness 목표)와 마지막 dbt 테스트 결과 표시도 있습니다.
- 핵심 서비스·Kafka 브로커 중단과 PostgreSQL(CNPG) 백업 경보, 데이터 계약의 분류 하향을 CI에서 거부하는 검사, PR의 컬럼 lineage 영향 보고도 아직 릴리스되지 않았습니다.
- Kafka가 확인 응답 전에 매 기록을 디스크에 쓰도록 바꾼 수정(모든 VM의 전원이 끊긴 뒤 최신 CDC 레코드가 사라진 사례 대응, 실제 전원 차단으로는 미시험)과 감사 로그 90일 중앙 보관(VictoriaLogs·Fluent Bit, 라이브 미검증)도 미릴리스입니다.
- 새 클러스터는 Kubernetes API 상태를 SQLite 대신 내장 etcd에 저장하도록 바뀌었습니다(미릴리스). 업스트림 시험에서 SQLite는 전원 차단 4회 모두 마지막 0.7~1.6초의 API 쓰기를 잃었고 etcd는 잃지 않았습니다. 기존 SQLite 클러스터에서는 `configs/cluster.env`에 `K3S_DATASTORE=sqlite`를 두기 전까지 `make up`이 멈춥니다.
- Operations Agent는 read-only 진단 프로파일만 실행 가능하며, data mutation/외부 egress/privileged 작업 실행은 계약상 비활성화된 상태입니다.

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

**현재 성숙도 (v0.2.0)** — `beluga-platform` 차트가 Manager를 `manager.<baseDomain>`에 배포합니다. Keycloak PKCE 로그인과 Bearer JWT 검증이 들어갔고, 서비스 헬스·이벤트·리소스는 Kubernetes API, 파이프라인은 Flink REST, 데이터 자산 이름은 Lakekeeper에서 실제로 읽습니다. 관리자는 SSO 엔드포인트의 `allowedGroups` 변경을 GitHub PR로 제출하고, reconciler가 병합과 Argo CD 반영까지 추적하며 감사 DB에 기록합니다. Kafka·Debezium·Airflow 어댑터, 클러스터의 Trino 쿼리 이력, 노드 단위 데이터 자산 인가, 범용 mutating 작업은 아직 없습니다.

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
| Overview | [플랫폼 개요](/oss/beluga/overview) | 범위, v0.2.0 변경점, 한계 |
| Architecture | [데이터 파이프라인 구조](/oss/beluga/architecture) | 데이터 흐름과 게이트웨이·identity·정책·GitOps 경계 |
| Getting Started | [설치 가이드](/oss/beluga/getting-started) | VM → k3s → GitOps bootstrap, DNS·TLS, 검증 |
| Operations | [운영 가이드](/oss/beluga/operations) | DAG 운영, 관측성·경보, GitOps 동기화 |
| Troubleshooting | [장애 대응](/oss/beluga/troubleshooting) | CDC WAL, Flink HA, hook 변경, Colima |
| Manager | [매니저 개요](/oss/beluga/manager-overview) | `manager/` control plane 범위와 v0.2.0 구현 상태 |
| Manager Architecture | [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture) | 데이터 소스, 인증, SSO 변경 흐름, policy seam |
| Manager Development | [개발 가이드](/oss/beluga/manager-development) | `cd manager && npm install` |
| Manager Operations | [배포 및 운영](/oss/beluga/manager-operations) | 차트 구성, Secret, 라이브 테스트 |

## 프로젝트 관계

<Mermaid chart={`flowchart TB
  READY["kube-ready-box"] --> K8S["Beluga local Kubernetes"]
  K8S --> FLOW["Kafka → Flink → Iceberg → Trino → Superset"]
  FLOW --> MANAGER["manager/\nunified control plane · live read + SSO change PR"]`} />
