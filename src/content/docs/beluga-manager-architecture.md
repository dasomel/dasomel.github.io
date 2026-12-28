---
title: 컨트롤 플레인 아키텍처
description: Domain API와 웹 콘솔, OIDC 인증, Kubernetes·Flink·Lakekeeper·GitHub 데이터 소스, Git PR 기반 SSO 변경 흐름과 policy compiler seam.
project: Beluga
path: beluga/manager-architecture
order: 1506
lastModified: 2026-12-28
---

# 컨트롤 플레인 아키텍처

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

<Mermaid chart={`flowchart TB
  USER["브라우저"] --> GW["APISIX · manager 호스트"]
  USER -.->|"PKCE 로그인"| KC["Keycloak"]
  GW -->|"/"| WEB["web · React SPA (nginx)"]
  GW -->|"/api/*"| API["domain-api · Hono"]
  API -.->|"JWKS로 JWT 검증"| KC
  API --> K8S["Kubernetes API · 워크로드·이벤트·Argo CD"]
  API --> FLINK["Flink REST"]
  API --> LK["Lakekeeper · 이름 전용 reader"]
  API --> GH["GitHub · sso.yaml 읽기 · PR 생성"]
  API --> DB["manager-db · CNPG 감사·경보 DB"]
  API --> TRINO["Trino · 쿼리 이력 · dbt 검사 결과"]
  AM["Alertmanager"] -->|"webhook"| API`} />

## 원칙

- 각 OSS가 자기 상태를 소유합니다. Manager는 원본을 복제하지 않고 읽어서 상관시킵니다.
- 프런트엔드는 upstream API가 아니라 Beluga 도메인 API(`/api/v1/services`, `/pipelines`, `/data-assets`, `/events`, `/resources`, `/sso` 등)만 부릅니다. 웹과 API가 같은 origin이라 클러스터에서는 CORS가 필요 없습니다.
- 어댑터는 버전·capability 차이를 도메인 API 밖으로 격리합니다. 모든 어댑터는 환경변수로 켜는 opt-in이고, 켠 어댑터의 설정이 잘못되면 기동이 실패합니다.
- 불확실한 관계는 확정 사실처럼 보이지 않게 confidence와 evidence를 함께 둡니다. 예를 들어 Flink 잡 → Iceberg 싱크 테이블 연결은 이름 규칙 기반이라 confidence 0.6입니다.

## 인증과 인가

- `AUTH_MODE=oidc`에서 domain-api는 `Authorization: Bearer` 헤더의 JWT만 신뢰합니다. 쿠키나 전달된 identity 헤더는 읽지 않습니다.
- 인증 없이 열린 경로는 `/api/v1/health`, `/api/v1/openapi.json`, `/api/v1/docs`뿐입니다. `POST /api/v1/alerts/alertmanager`는 콘솔 JWT 대신 Alertmanager 전용 토큰으로 인증합니다. JWKS를 가져오지 못하는 등 판단할 수 없을 때는 503으로 닫힙니다.
- `NODE_ENV=production`에서 `AUTH_MODE=disabled`를 주면 기동을 거부합니다. 로컬 개발만 인증을 끕니다.
- SSO 변경 요청과 감사 기록 기반 decision 조회는 토큰의 `groups`에 `admins`가 있어야 합니다.

## 데이터 소스

| 소스 | 클러스터 기본값 | 내용 |
|---|---|---|
| Kubernetes API | 켜짐 | `analytics`·`orchestration`·`lakehouse`·`streaming`의 워크로드·이벤트 목록, `platform-system`은 Grafana·VictoriaMetrics 워크로드 get만(Role `manager-live-reader`, secret·watch·쓰기 없음), Argo CD Application 읽기 |
| Flink REST | 켜짐 | 잡을 Pipeline으로 매핑, 서비스 헬스 |
| Lakekeeper(Iceberg REST) | 켜짐 | 전용 클라이언트 `manager-catalog-reader`로 이름 조회(ADR-0010). Flink 싱크 테이블은 현재 스냅숏 시각·연산만 추가로 읽어 신선도를 표시 |
| GitHub | 켜짐 | `gitops/values/sso.yaml` 읽기, GitHub App으로 PR 생성 |
| 감사 DB | 켜짐 | CNPG 클러스터 `manager-db`의 SSO 변경 이벤트와 경보 |
| Trino 쿼리 이력 | 켜짐 | 전용 신원 `manager-query-history`(ADR-0012). 자기 쿼리만 보이며 SQL 리터럴은 가림 |
| dbt 검사 결과 | 켜짐 | 신원 `svc-manager-quality-reader`가 `gold_shop.dbt_run_audit` 조회(ADR-0015) |
| 선언 거버넌스 | 켜짐 | `policies/data-standards.yaml`에서 빌드 시 생성한 파일 |
| Alertmanager 수신 | 켜짐 | webhook으로 받은 경보를 `manager-db`에 저장 |
| Kafka, Debezium, Airflow | 없음 | 미구현 |

어떤 소스도 설정하지 않으면 domain-api는 저장소의 stub fixture로 응답하고, 일부만 설정하면 나머지는 fixture로 채웁니다. 오버뷰의 정책 요약은 `policies/`에서 생성한 파일(`overviewPolicy.generated.ts`)을 씁니다.

## SSO 변경 요청 흐름 (ADR-0009)

<Mermaid chart={`flowchart LR
  ADMIN["admins 사용자"] -->|"dryRun 미리보기"| API["domain-api"]
  ADMIN -->|"제출"| API
  API -->|"감사 기록"| DB["manager-db"]
  API -->|"sso.yaml 수정 PR"| GH["GitHub"]
  REC["reconciler · 30초 주기"] --> GH
  REC --> ARGO["Argo CD 동기화 상태"]
  REC --> DB`} />

1. 클라이언트는 문서가 아니라 패치(한 엔드포인트의 `allowedGroups`)만 보냅니다. 서버가 `gitops/values/sso.yaml`을 직접 고칩니다.
2. 제출하면 감사 DB에 기록하고 GitHub App이 브랜치와 PR을 만듭니다. Manager는 PR을 병합하지 않습니다.
3. 프로세스 안의 reconciler가 GitHub와 Argo CD를 조회해 `submitted → pr_open → merged → applied`로 단계를 옮깁니다. 각 전이는 compare-and-set이라 두 번째 replica나 동시 취소가 있어도 두 번 전이되지 않습니다. 거절·실패·복구 중 상태와 취소 API도 있습니다.
4. 감사 DB의 writer 롤은 `sso_change_event`에 INSERT/SELECT만 할 수 있습니다.

감사 DB나 GitHub App Secret이 없으면 쓰기 API는 503으로 응답하고 reconciler도 돌지 않습니다. `SSO_WRITE_ENABLED`가 꺼져 있을 때도 쓰기 API는 503입니다.

## Policy compiler seam

`policies/`의 YAML 정책은 `manager/packages/policy-compiler`가 Keycloak 설정, Trino OPA Rego(`trino.rego`), PostgreSQL 권한 DDL(`db-roles.sql`)로 컴파일합니다. 통합 전에는 `ci.yml`과 `release.yml`이 서로 다른 SHA로 고정한 beluga-manager 체크아웃을 썼고, `ci.yml`의 핀은 통합 시점에 118 커밋 뒤처져 있었습니다. 지금은 `tests/14-policy-compiler-seam.sh`와 두 워크플로가 같은 트리의 `manager/`에서 컴파일러를 실행하므로, 컴파일러 변경과 재생성된 산출물이 한 PR로 들어갑니다. v0.2.0에서는 dbt·Iceberg 유지보수용 와일드카드 없는 `procedureGrants`가, v0.3.0에서는 `admins`의 다른 사용자 Trino 쿼리 조회·종료를 여는 `queryOwnerGrants`와 `quality_readers` 롤이 추가되었습니다.

## 결정 기록

Manager ADR은 `manager/docs/adr/`에 있습니다. 색인 기준으로 0001 프런트엔드(React + Vite), 0002 백엔드(Hono + `@hono/zod-openapi`), 0003 UI 디자인 시스템(shadcn/ui, WCAG 2.2 AA 목표)은 Accepted, 0004 계층형 Data Asset API는 방향 Accepted·부분 구현, 0005(배포·GitOps)는 beluga ADR-0005로 대체되었습니다. 0006 Safe Actions, 0007 Observability, 0008 Argo CD 연동은 Proposed이고, 0009 Git PR 기반 SSO 변경 요청은 롤아웃 ④까지 구현되었습니다(소유자 측 ruleset 설정은 남음). Lakekeeper 조회 identity는 플랫폼 ADR-0010, Trino 쿼리 이력 identity는 ADR-0012, 카탈로그 거버넌스·품질 표시는 ADR-0015에 있습니다.
