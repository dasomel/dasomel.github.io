---
title: Manager 웹 콘솔 가이드
description: Manager SPA의 로그인, 열 개 화면(Overview·Services·Pipelines·Architecture·Operations·Alerts·Data Catalog·Query·Policy·SSO)이 보여 주는 것과 할 수 있는 일, 런타임 config.json.
project: Beluga
path: beluga/manager-console
order: 1515
lastModified: 2026-12-28
---

# Manager 웹 콘솔 가이드

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

웹 콘솔(`manager/packages/web`)은 React 19 + Vite SPA입니다. 클러스터에서는 `https://manager.<baseDomain>/`로 열리고 모든 데이터를 [Domain API](/oss/beluga/manager-api)에서 읽습니다. 콘솔은 OSS UI를 대체하지 않고, 각 화면은 원본 UI로 가는 링크를 함께 둡니다. 쓰기 동작은 SSO 화면의 변경 요청 하나뿐입니다.

## 로그인과 공통 요소

- `config.json`에 `oidc`가 있으면 로그인하지 않은 사용자는 바로 Keycloak PKCE 로그인으로 이동합니다. 사용자 메뉴는 `GET /api/v1/me`의 이름과 그룹을 보여 줍니다. 콜백의 state가 탭에 없으면(뒤로 가기, 콜백 URL 새로고침 등) 로그인을 한 번 자동으로 다시 시작하고, 5분 안에 또 나면 안내 문구와 로그인 버튼을 보여 줍니다.
- 사이드바에서 한국어·영어를 바꾸고 라이트·다크 테마를 고를 수 있습니다. 선택은 브라우저 `localStorage`의 `beluga_locale`, `beluga_theme`에 남습니다.
- API 헬스가 fixture 데이터를 쓰는 구성 요소를 보고하면 화면에 fixture 배지가 붙고, 마우스를 올리면 어떤 부분이 fixture인지 나옵니다. 모든 소스가 실연동이면 배지가 사라집니다.
- 목록이 부분 실패하면 경고 배지로 `warnings` 내용을 보여 줍니다.

## 화면

| 화면 | 보여 주는 것 | 할 수 있는 일 |
|---|---|---|
| Overview | 서비스 수, 활성 파이프라인, 카탈로그 테이블 수, 활성 워크로드, 리소스 요약, 클러스터 헬스, 파이프라인 흐름, 최근 이벤트, 보안 요약(Keycloak, policyctl, 게이트웨이 경계) | Quick Launch로 APISIX 뒤의 OSS 콘솔 열기, 각 화면으로 이동, 이벤트에서 관련 리소스로 이동 |
| Services | OSS 서비스 카탈로그(이름, 분류, 상태, 버전, 엔드포인트, 네임스페이스·워크로드, `Compatibility` 지표) | 이름 검색, 분류(streaming, processing, lakehouse, query, bi, orchestration, storage, observability) 필터, UI 열기. 내부 전용 서비스는 링크 없이 표시. 클러스터에서는 Flink 외 서비스가 버전을 보고하지 않아 호환성은 `unknown` |
| Pipelines | CDC 수집 → 처리 → Iceberg → Trino 단계의 상관 토폴로지와 상관 그래프, Flink 싱크 테이블 신선도 | 서비스 간 연결마다 방법(선언, 이름 규칙 추론, 모호한 이름 추론)과 confidence·evidence 확인. 추론 연결은 "사실이 아님"으로 표시 |
| Architecture | 데이터 파이프라인, 인프라, 현재 구성의 세 관점. 현재 구성의 연결선은 설계상 흐름(선언)이고 상태만 등록 서비스·Kubernetes 워크로드에서 관측 | 노드를 눌러 상세 보기, Services·Pipelines·Operations로 이동. 인프라 관점은 리소스를 소유 네임스페이스에만 연결하고 근거 필드가 없는 관계는 그리지 않음. 현재 구성은 읽지 않는 네임스페이스를 "관측 안 됨"으로 표시 |
| Operations | 이벤트 타임라인, Kubernetes 리소스(CPU·메모리, PVC 용량·StorageClass), 진단 결정·감사 이력 | 리소스 종류 필터, 관련 서비스·파이프라인·리소스로 이동. 감사 이력은 `admins`만 보이고 진단이 아님을 표시. 리소스 표의 로그 열은 로그 링크가 있을 때만 `로그 보기`를 제공하며, 실상태 리소스에는 링크가 없음(Manager는 로그 저장소를 두지 않음) |
| Alerts(플랫폼 경보) | Alertmanager가 전달한 경보(심각도, 상태, 요약, 런북 링크)와 `Watchdog` 하트비트. 1분마다 갱신 | 상태·심각도 필터. 읽기 전용이며 침묵·라우팅은 Alertmanager가 담당 |
| Data Catalog | Lakekeeper 카탈로그 → 스키마 → 테이블 트리, 테이블의 선언 거버넌스(담당 팀, 데이터 관리 팀, 민감도, 신선도 목표, 보존 기간, 계보, 컬럼 설명)와 dbt 검사 결과 | 트리 펼치기, Trino 쿼리 템플릿 복사, Query 화면으로 넘기기 |
| Query Workspace | 선택한 테이블의 `catalog.schema.table`과 읽기 전용 시작 SQL(`LIMIT 20`), Trino 쿼리 이력 | SQL 복사, Superset SQL Lab에서 열기(자동 실행 안 함), Trino 상태 화면과 자기 SQL Lab 이력 열기. Manager는 쿼리를 실행하지 않음. 이력은 Manager 신원의 쿼리만 보여 보통 비어 있음. SQL Lab 실행은 `analysts`·`engineers`·`admins`의 Superset 역할이 필요 |
| Policy | 선언 YAML이 Keycloak·Trino OPA Rego·PostgreSQL GRANT로 컴파일되는 구조, 롤·그룹 요약, 읽기 전용 권한 | 롤별 권한 확인(읽기 전용) |
| SSO | `gitops/values/sso.yaml`의 엔드포인트별 인증 모드와 경로 규칙, 출처(Git 파일과 읽은 시각) | `admins`는 엔드포인트의 허용 그룹 편집 → Git 변경 미리보기 → PR 제출, 열린 요청 배너에서 단계 확인과 취소 |

클러스터 기본 구성에서 Data Catalog는 이름 전용 identity로 Lakekeeper를 읽으므로 실제 컬럼·위치·스냅숏은 비어 있습니다. 화면에 보이는 컬럼 설명은 **선언값**이고, dbt 검사 결과만 마지막 실행에서 **기록된 실측값**입니다. 검사가 정의된 테이블은 `silver_shop.orders`와 `gold_shop.daily_revenue`이며 나머지는 "확인 불가"로 보입니다.

클러스터의 다른 화면은 실상태(Kubernetes, Flink, manager-db, GitHub)를 읽지만, Policy와 Overview의 정책 요약은 `policies/`에서 생성한 파일이고 Architecture "현재 구성"의 연결선은 선언된 설계입니다. 어댑터를 설정하지 않은 로컬 개발은 fixture(샘플)를 보여 줍니다.

## SSO 변경 흐름

<Mermaid chart={`flowchart LR
  E["허용 그룹 편집"] --> P["미리보기 · diff"]
  P --> S["제출 · PR 생성"]
  S --> B["열린 요청 배너"]
  B -->|"취소"| C["PR 닫힘"]
  B -->|"병합 후 동기화"| A["applied"]`} />

편집 양식은 `contract` API가 알려 준 엔드포인트와 그룹만 제시하고, `admins`는 지울 수 없는 필수 그룹으로 표시됩니다. 토큰 그룹에 `admins`가 없으면 읽기 전용 화면만 보입니다. 병합은 GitHub에서 사람이 합니다. 흐름 전체는 [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture)에 있습니다.

## 런타임 config.json

SPA는 빌드 타임 환경변수 대신 부팅 시 `/config.json`을 읽어, 재빌드 없이 API 주소와 로그인 설정을 바꿀 수 있습니다.

| 키 | 필수 | 제약 |
|---|---|---|
| `apiBaseUrl` | 예 | 로컬 기본 `http://localhost:8787`. 클러스터는 같은 origin |
| `oidc.issuer` | `oidc`가 있으면 | https URL |
| `oidc.clientId` | 아니오 | 비어 있지 않은 문자열 |
| `oidc.redirectPath` | 아니오 | `/`로 시작 |
| `oidc.scope` | 아니오 | 비어 있지 않은 문자열 |

`oidc` 키가 있는데 값이 틀리면 로그인 없이 넘어가지 않고 설정 오류 화면을 띄웁니다. `oidc`가 없으면 로그인이 꺼지고(로컬 개발) API 호출에 자격 증명을 싣지 않습니다. 클러스터에서는 ConfigMap `manager-web-config`가 이 파일을 제공합니다.
