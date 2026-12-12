---
title: Domain API 레퍼런스
description: Beluga Manager Domain API의 엔드포인트, 목록 봉투·페이지네이션·오류 코드, SSO 변경 요청 API, 헬스 컴포넌트와 환경변수 설정 키.
project: Beluga
path: beluga/manager-api
order: 1514
lastModified: 2026-12-11
---

# Domain API 레퍼런스

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-11 확인

`manager/packages/domain-api`는 Hono와 `@hono/zod-openapi`로 만든 읽기 중심 API입니다. 실행 중인 서버는 OpenAPI 3.1 문서를 `/api/v1/openapi.json`, 문서 화면을 `/api/v1/docs`로 제공합니다. 클러스터에서는 `https://manager.<baseDomain>/api/`로, 로컬 개발에서는 `http://127.0.0.1:8787`로 접근합니다.

## 인증

`/api/v1/health`, `/api/v1/openapi.json`, `/api/v1/docs`를 뺀 모든 경로는 `Authorization: Bearer` 헤더의 Keycloak 액세스 토큰(realm `beluga`, RS256)이 필요합니다. 토큰이 없거나 틀리면 401 `UNAUTHENTICATED`, 그룹이 부족하면 403 `FORBIDDEN`입니다. `GET /api/v1/decisions`(감사 DB 소스일 때)와 SSO 변경 요청 API는 `admins` 그룹이 필요합니다.

## 엔드포인트

| 메서드·경로 | 내용 | 쿼리 |
|---|---|---|
| `GET /api/v1/health` | API 프로세스 자신의 헬스와 선택 의존성 상태. upstream 헬스를 모으지 않음 | |
| `GET /api/v1/me` | 토큰의 `sub`, `name`, `groups` | |
| `GET /api/v1/services`, `/services/{id}` | OSS 서비스 통합 뷰 | `status`, `type`, 페이지 |
| `GET /api/v1/pipelines`, `/pipelines/{id}` | 서비스 사이를 상관시킨 파이프라인 | `status`, 페이지 |
| `GET /api/v1/data-assets`, `/data-assets/{id}` | 카탈로그·스키마·테이블·토픽 자산, 테이블이면 상세 포함 | `status`, `kind`, `parentId`, 페이지 |
| `GET /api/v1/data-assets/{id}/query-context` | 테이블의 `catalog.schema.table`과 읽기 전용 시작 SQL(`SELECT * … LIMIT 20`) | |
| `GET /api/v1/query-history` | 설정된 Trino 어댑터의 최근 쿼리 스냅숏 | 페이지 |
| `GET /api/v1/events` | 플랫폼 이벤트 | `severity`(`info`·`warning`·`error`), 페이지 |
| `GET /api/v1/resources`, `/resources/{id}` | Kubernetes 리소스 | `namespace`, `kind`, 페이지 |
| `GET /api/v1/decisions`, `/decisions/{id}` | 진단 결정 투영. 감사 DB가 연결되면 SSO 감사 기록 | `decision`, 페이지 |
| `GET /api/v1/policies`, `/policies/{id}` | 정책 요약 투영 | `role`, 페이지 |
| `GET /api/v1/sso` | 선언된 GitOps SSO 구성(읽기 전용) | |
| `GET /api/v1/sso/change-requests/contract` | 편집 가능한 엔드포인트, 선택 가능한 그룹, 현재 값 | |
| `GET /api/v1/sso/change-requests?status=open` | 열린 요청(`submitted`, `pr_open`, `unknown_recovering`, `merged`) 최신순 최대 20건 | `status=open` 필수 |
| `POST /api/v1/sso/change-requests` | 한 엔드포인트의 `allowedGroups` 변경 미리보기(`dryRun=true`) 또는 제출 | `dryRun` |
| `GET /api/v1/sso/change-requests/{id}` | 요청 하나의 현재 단계 | |
| `POST /api/v1/sso/change-requests/{id}/cancel` | 열린 PR을 닫고 잠금 해제 | |

값 범위는 코드의 스키마에서 확인한 것입니다. `status`는 `healthy`·`degraded`·`stale`·`unknown`·`unavailable`, 서비스 `type`은 `kafka`·`flink`·`iceberg`·`trino`·`airflow`·`superset`·`kubernetes`·`observability`, 자산 `kind`는 `catalog`·`schema`·`table`·`topic`, 리소스 `kind`는 `Namespace`·`Workload`·`Pod`·`Service`·`Endpoint`·`Job`·`PersistentVolumeClaim`입니다. `parentId`를 주면 그 자산의 자식만 돌려주고, 생략하면 전체 평면 목록입니다. 결정 값은 `NORMAL`, `COMPUTE_BOUND`, `MEMORY_BOUND`, `STORAGE_BOUND`, `NETWORK_BOUND`, `QUERY_PROBLEM`, `ESCALATE`, `ABSTAIN`이고, 감사 기록은 진단 평가가 아니므로 `ABSTAIN`으로 표시됩니다.

`query-context`는 SQL을 실행하지 않습니다. 실행과 인가는 Trino에 남고, 테이블이 아니거나 없는 자산은 404입니다. `query-history`는 어댑터가 꺼져 있으면 fixture 없이 503을 돌려줍니다.

## 목록 봉투와 페이지네이션

```json
{
  "data": [ ... ],
  "meta": { "total": 12, "page": 1, "pageSize": 20 },
  "warnings": [ { "code": "DEGRADED", "message": "Service 'Kafka' status is degraded", "serviceId": "svc-kafka" } ]
}
```

`page`는 1부터, `pageSize`는 1~100(기본 20)입니다. 한 upstream이 느리거나 실패해도 요청 전체를 실패시키지 않고 `warnings`로 부분 실패를 알리며, 보고할 것이 없으면 `warnings` 키 자체가 없습니다. 오류 응답은 `{"error": {"code", "message"}}` 형태이고, 쿼리 검증 실패는 400 `VALIDATION_ERROR`입니다.

## SSO 변경 요청

```bash
# 미리보기: Idempotency-Key 불필요
curl -X POST "https://manager.<baseDomain>/api/v1/sso/change-requests?dryRun=true" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"endpoint":"flink","allowedGroups":["admins","engineers","analysts"],"reason":"..."}'
# 제출: 미리보기가 돌려준 baseBlobSha와 32자 소문자 hex Idempotency-Key 필요
```

요청 본문은 `endpoint`(최대 64자), `allowedGroups`(최대 64개), 선택 `reason`(최대 500자), 제출 시 필수인 `baseBlobSha`(40자 hex)만 허용합니다. 미리보기는 `before`·`after`·`diff`와 기준 커밋을 돌려줍니다. 단계는 `submitted`, `pr_open`, `unknown_recovering`, `merged`, `applied`, `rejected`, `failed`입니다.

검사 순서는 인증 401 → `admins` 403 → `SSO_WRITE_ENABLED` 503 → 감사 DB 준비 503 → 본문 400·422입니다. 관리자가 아닌 사용자의 거부도 감사 DB에 남기되, 같은 주체는 10초에 한 번으로 묶습니다.

| 코드 | 의미 |
|---|---|
| `CONSUMER_NOT_DEPLOYED` | 쓰기 스위치가 꺼져 있음 |
| `AUDIT_UNAVAILABLE` | 감사 DB가 없거나 준비되지 않음 |
| `GIT_WRITER_UNCONFIGURED` | GitHub App Secret이 없음 |
| `PATCH_REJECTED`, `NO_EFFECTIVE_CHANGE` | 허용되지 않는 패치, 바뀌는 것이 없음 |
| `STALE_BASE` | 미리보기 이후 `sso.yaml`이 바뀜 |
| `OPEN_REQUEST_EXISTS`, `REQUEST_IN_FLIGHT`, `REQUEST_NOT_ACTIVE` | 열린 요청이 이미 있음, 처리 중, 취소할 수 없는 단계 |
| `IDEMPOTENCY_MISMATCH`, `IDEMPOTENCY_KEY_COLLISION` | 같은 키로 다른 요청 |
| `GIT_WRITE_FAILED`, `GIT_WRITE_UNKNOWN`, `GITHUB_UNAVAILABLE` | GitHub 쓰기 실패, 결과 불명, GitHub 접근 불가 |

## 헬스 응답

`GET /api/v1/health`는 프로세스가 응답할 수 있으면 `status: healthy`와 패키지 버전을 돌려주고, `components`에 선택 의존성의 마지막 상태를 담습니다. 이 값은 liveness에 영향을 주지 않습니다.

| 컴포넌트 | 값 |
|---|---|
| `auditStore` | `ok`, `unavailable`, `unknown`, `not-configured` |
| `gitWriter`, `argocdReader` | `configured`, `unconfigured` |
| `flink`, `lakekeeper` | `stub`, `live` |
| `trinoQueryHistory` | `disabled`, `live` |
| `fixtures` | `stub`, `partial`, `live` (모든 소스가 실연동일 때만 `live`) |

웹 콘솔은 이 값으로 fixture 데이터를 쓰는 화면에 배지를 붙입니다.

## 환경변수

모든 upstream 연동은 기본 꺼짐이고, 잘못된 값은 요청 시점이 아니라 **기동 시점에** 실패합니다. 차트가 설정하는 키는 `beluga-platform`의 `manager.yaml`에 있습니다.

| 키 | 기본값·제약 |
|---|---|
| `PORT` / `LISTEN_HOST` | `8787` / 비우면 모든 인터페이스. `dev:api`는 `127.0.0.1` |
| `NODE_ENV` | `production`이면 아래 제약이 강해짐 |
| `AUTH_MODE` | `oidc`(기본) 또는 `disabled`. `production`에서 `disabled`는 거부 |
| `OIDC_ISSUER` | `oidc`에서 필수. https, 끝 슬래시·쿼리 금지. JWKS는 `issuer/protocol/openid-connect/certs` |
| `OIDC_AUDIENCE` | 기본 `beluga-manager` |
| `BASE_DOMAIN` | 없으면 production에서는 `https://sso.<도메인>/realms/<realm>` 모양의 `OIDC_ISSUER`에서 파생, 그 밖에는 `local.beluga.internal` |
| `SSO_SOURCE` | `github` 또는 `file`. production에서는 필수, 그 밖의 기본은 `file` |
| `SSO_CONFIG_FILE` | `file` 소스의 `sso.yaml` 경로. 개발 모드는 저장소의 `gitops/values/sso.yaml`을 자동으로 찾음 |
| `SSO_WRITE_ENABLED` | `true`·`false`만, 기본 `false` |
| `SSO_RECONCILE_INTERVAL_MS` | 기본 30000, 5000~3600000 |
| `MANAGER_DB_HOST`, `MANAGER_DB_PORT`(5432), `MANAGER_DB_NAME`, `MANAGER_DB_USER`, `MANAGER_DB_PASSWORD_FILE`, `MANAGER_DB_SSL_CA_FILE` | 호스트가 없으면 감사 DB 미설정. 호스트가 있으면 이름·비밀번호 파일·CA 파일이 필수이고 TLS는 verify-full로 끌 수 없음 |
| `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_FILE` | 두 ID가 숫자이고 키 파일 경로가 있을 때만 GitHub writer 연결. 아니면 오류 없이 미설정 |
| `KUBE_API_URL`, `KUBE_API_TOKEN_FILE`, `KUBE_API_CA_FILE` | 셋 다 있을 때만 Kubernetes·Argo CD 읽기. URL은 경로 없는 https origin |
| `BELUGA_FLINK_REST_URL` | 경로·자격 증명 없는 http(s) origin. 비우면 파이프라인 fixture |
| `BELUGA_FLINK_TIMEOUT_MS` / `CACHE_TTL_MS` / `SNAPSHOT_BUDGET_MS` / `MAX_CONCURRENCY` / `MAX_QUEUE` | 2000 / 5000(최소 1000) / 5000 / 8 / 64 |
| `BELUGA_FLINK_ALLOW_NO_CACHE` | `true`일 때만 캐시 TTL을 1000 미만(0 포함)으로 내릴 수 있음 |
| `BELUGA_FLINK_JOB_NAME_PREFIX` | 기본 `beluga-`. 이름 규칙 비교 전에 잡 이름에서 제거 |
| `BELUGA_LAKEKEEPER_ENABLED`, `BELUGA_LAKEKEEPER_BASE_URL`, `BELUGA_LAKEKEEPER_BASE_PATH`(기본 `/catalog`), `BELUGA_LAKEKEEPER_WAREHOUSES` | 웨어하우스는 `warehouse` 또는 `catalog=warehouse`를 쉼표로 구분, 하나 이상 필수 |
| `BELUGA_LAKEKEEPER_TOKEN_ENDPOINT` + `CLIENT_ID` + `CLIENT_SECRET`, 또는 `BELUGA_LAKEKEEPER_TOKEN_FILE`·`TOKEN` | client credentials와 정적 토큰은 함께 쓸 수 없음 |
| `BELUGA_LAKEKEEPER_NAMES_ONLY`, `BELUGA_LAKEKEEPER_CACHE_TTL_MS` | 이름만 조회, 캐시 TTL |
| `BELUGA_TRINO_ENABLED`, `BELUGA_TRINO_BASE_URL`, `BELUGA_TRINO_TOKEN_FILE`·`TOKEN`, `BELUGA_TRINO_USER` | 쿼리 이력 어댑터 |
| `BELUGA_TRINO_HISTORY_ACK` | `shared-service-credential` 필수. 호출자별 인가 없이 모두가 같은 이력을 본다는 확인 |
| `BELUGA_TRINO_HISTORY_SQL` | `literals`(기본, SQL 리터럴 가림) 또는 `none` |
| `BELUGA_UPSTREAM_TIMEOUT_MS` / `MAX_CONCURRENT` / `NEGATIVE_CACHE_TTL_MS` | Trino·Lakekeeper 공통. 기본 2500 / 8 / 2000 |
| `BELUGA_UPSTREAM_ALLOW_INSECURE_BEARER` | 평문 http로 Bearer 토큰을 보내는 것을 명시적으로 허용 |

클러스터 배포는 `NODE_ENV=production`, `AUTH_MODE=oidc`, `SSO_SOURCE=github`에 Flink·Lakekeeper(이름 전용, client credentials)·감사 DB·GitHub App·Kubernetes API를 연결하고, Trino 쿼리 이력은 켜지 않습니다. 클러스터 내부 Lakekeeper 주소가 http이므로 `BELUGA_UPSTREAM_ALLOW_INSECURE_BEARER=true`를 둡니다.
