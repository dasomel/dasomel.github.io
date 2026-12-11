---
title: 관리 UI와 HTTP API
description: 관리 UI의 화면과 인증 모드, 환경 변수와 ui.* Helm 값, /api 엔드포인트, 커서 페이지네이션, 오류 봉투, ETag/If-Match, Idempotency-Key, CORS, /metrics, 앱 SSO 권한 프로필과 UI 관리 백업.
project: ldapium
path: ldapium/management-ui
order: 1707
lastModified: 2026-12-11
---

# 관리 UI와 HTTP API

> 기준 버전: ldapium v0.3.2 (2026-11-13 릴리스, OpenLDAP 2.6.16) · 2026-12-11 확인

관리 UI(`ghcr.io/dasomel/ldapium-ui`)는 Go backend와 React frontend를 한 바이너리로 묶은 선택형 구성 요소입니다. 별도의 사용자 DB가 없고, 모든 디렉터리 작업은 LDAP로만 합니다. 같은 backend가 웹 콘솔용 `/api` JSON API를 스크립트와 에이전트에도 제공합니다. 정본 문서는 저장소의 `ui/README.md`, `docs/api.md`, `docs/ui-operations.md`이며 OpenAPI 3.1 명세는 실행 중인 서버의 `GET /api/v1/openapi.json`에서 받을 수 있습니다.

## 화면

| 경로 | 화면 | 내용 |
|---|---|---|
| `/login` | 로그인 | LDAP bind 또는 Keycloak SSO |
| `/tree` | DIT 트리 | 지연 로딩 트리와 속성 보기, 항목 이동(ModifyDN). `/`는 여기로 이동 |
| `/users` | 사용자 | 생성·수정·삭제, 잠금/해제, 비밀번호 설정(생략하면 서버 생성 초기 비밀번호), 조직 메타데이터(`department`, `organization`, `organizationalUnit`), 서버 커서 기반 목록 |
| `/groups` | 그룹 | `groupOfNames` 생성·수정·삭제, 멤버 추가/제거 |
| `/change-password` | 내 비밀번호 변경 | RFC 3062 Password Modify. SSO 모드에서는 서비스 계정에 의한 재설정 |
| `/history` | 작업 이력 | `cn=accesslog` 기반 운영자 작업 이력, actor/op 필터, 커서 페이지 |
| `/health` | 상태 | `cn=Monitor`의 연결 수, 작업 유형별 카운터, 스레드, LMDB 페이지 사용량, replication CSN, 최근 accesslog, 마지막 백업 |
| `/server-settings` | 서버 설정 | OpenLDAP 버전, 해시 방식, 모듈/overlay 등 선언된 배포 메타데이터 |
| `/backups` | 백업 | UI 관리 백업(opt-in, 아래 참고) |
| `/applications` | 앱 SSO 권한 | 애플리케이션 권한 프로필(opt-in, 아래 참고) |
| `/api-docs` | API 문서 | 내장 OpenAPI 문서 |

UI 문구는 한국어와 영어 두 벌(`lib/i18n/ko.ts`, `en.ts`)이 있습니다. 스키마 편집기, ACL 편집기, replication 관리, 로그인 없이 쓰는 비밀번호 찾기는 범위 밖으로 명시되어 있습니다.

새 그룹은 `groupOfNames`가 최소 한 명의 `member`를 요구하므로 만든 사람의 DN을 첫 멤버로 넣어 만들어집니다. 실제 멤버를 추가한 뒤 필요하면 자신을 빼면 됩니다.

### 상태·이력 화면에 필요한 ACL

`cn=Monitor`와 `cn=accesslog`의 기본 ACL은 각자 전용 bind 신원만 읽을 수 있게 되어 있어(`by * none`) 디렉터리 관리자도 읽지 못합니다.

- Health 화면은 권한이 없으면 아무것도 보여 주지 않습니다(`cn=Monitor`는 `32 No such object`로 응답).
- History 화면과 `GET /api/audit/actions`, `GET /api/monitor`의 최근 로그 부분은 모든 신원에 403을 돌려줍니다.

관리자 DN(LDAP 모드) 또는 SSO 서비스 계정에 읽기를 주려면 `cn=config`에서 monitor/accesslog 데이터베이스의 번호를 먼저 조회한 뒤 `olcAccess`에 `by dn.exact="<DN>" read`를 추가합니다. 번호는 켜진 데이터베이스에 따라 달라지므로 고정값으로 가정하지 않습니다. History가 쓰기 작업까지 보여 주려면 accesslog가 writes도 기록해야 하며, chart는 `ui.enabled=true`이면 `audit.accessLog.ops` 기본값을 `writes reads bind`로 바꿉니다.

## 인증 모드

두 모드는 서로 배타적이며 기동 시 `SSO_ENABLED`로 정해집니다. 한쪽 provider가 내려가도 다른 쪽으로 자동 전환하지 않습니다.

**LDAP 로그인(기본)**: 입력한 자격 증명으로 실제 LDAP bind를 하고, 그 연결을 세션 동안 서버 쪽에 보관해 이후 모든 작업을 같은 연결로 수행합니다. 권한 판단은 디렉터리 ACL이 합니다. 로그인 식별자는 전체 DN이나 uid입니다. uid는 `LDAP_USER_SEARCH_FILTER`로 익명 검색해 DN을 찾으므로, 익명 검색을 허용하지 않으려면 필터를 비워 전체 DN 로그인만 씁니다. 브라우저에는 서명된 세션 ID 쿠키(`ldapium_session`, HttpOnly)만 있고, 세션은 `SESSION_TTL` 동안 쓰지 않으면 만료됩니다(요청마다 연장).

**Keycloak SSO**: OIDC authorization code + PKCE(S256), 일회용 state, ID token nonce를 쓰고, `/api/sso/start`가 설정한 일회용 쿠키로 로그인을 시작한 브라우저에 묶습니다. Keycloak 주체는 `SSO_ADMIN_ROLE`(기본 `ldap-admin`)을 `roles` claim이나 `realm_access.roles`에 가져야 하고, `preferred_username`이 `LDAP_USER_SEARCH_BASE` 아래 정확히 하나의 `uid`로 해석되어야 합니다. LDAP 작업은 `LDAP_SERVICE_ACCOUNT_DN`으로 bind하므로 SSO 사용자 전원이 서비스 계정의 권한을 공유합니다. Keycloak이 `end_session_endpoint`를 알리면 로그아웃 시 RP-initiated logout을 보냅니다.

`GET /api/health/ldap`은 인증 없이 LDAP 도달 여부만 `{"reachable": true|false}`(200/503)로 알려 주는 엔드포인트입니다. pod의 readiness probe는 LDAP를 건드리지 않는 `/api/auth/config`를 씁니다.

**로그인·비밀번호 변경 제한**: 실패한 `POST /api/login`은 클라이언트 IP별로, 실패한 비밀번호 변경은 세션+대상 DN별로 세며 한도를 넘으면 429와 `Retry-After`를 돌려줍니다. 둘 다 pod별 메모리 상태이므로 여러 replica에서는 ppolicy 잠금이 최종 방어선입니다. 클라이언트 IP는 `UI_TRUSTED_PROXIES`로 정합니다.

| 값 | 동작 |
|---|---|
| `private`(기본) | loopback, link-local, 사설망 hop을 신뢰(클러스터 내부 ingress) |
| CIDR 목록 | 목록의 hop만 신뢰. `private`의 상위 집합이 아니므로 모든 프록시 CIDR을 나열 |
| `none` | `X-Forwarded-For`를 무시하고 TCP peer 사용(프록시가 없을 때만) |

## 환경 변수

| 변수 | 기본값 | 설명 |
|---|---|---|
| `LDAP_URL` | 필수 | `ldap://` 또는 `ldaps://` |
| `LDAP_BASE_DN` | 필수 | 트리·목록 검색 base |
| `LDAP_USER_SEARCH_BASE` / `LDAP_GROUP_SEARCH_BASE` | `LDAP_BASE_DN` | |
| `LDAP_USER_CREATE_BASE` / `LDAP_GROUP_CREATE_BASE` | `LDAP_BASE_DN` | 새 사용자·그룹을 만들 위치 |
| `LDAP_USER_SEARCH_FILTER` | 미설정 | `%s` 하나를 갖는 필터. 미설정이면 전체 DN 로그인만 |
| `LDAP_START_TLS` / `LDAP_TLS_CA_CERT` / `LDAP_TLS_INSECURE_SKIP_VERIFY` | `false` / 시스템 trust store / `false` | |
| `SESSION_SECRET` / `SESSION_SECRET_FILE` | 생성 | 32바이트 이상. 순서는 `_FILE`, 값, 생성된 값 |
| `SESSION_SECRET_STORE` | `/var/lib/ldapium/secrets/session-secret` | 생성한 시크릿을 보존할 경로. 디렉터리 0700, 파일 0600이 아니면 기동 거부 |
| `SESSION_TTL` / `COOKIE_SECURE` | `30m` / `true` | |
| `LISTEN_ADDR` | `:8080` | |
| `APP_VERSION` | `development` | `/api/v1/meta`와 서버 설정 화면에 표시 |
| `OPENLDAP_VERSION`, `OPENLDAP_PASSWORD_HASH`, `OPENLDAP_UNIQUE_ATTRIBUTES`, `OPENLDAP_MODULES`, `OPENLDAP_OVERLAYS`, `OPENLDAP_PASSWORD_POLICY_ENABLED` | 미설정(마지막은 `true`) | 서버 설정 화면에 보여 줄 선언 메타데이터. UI 세션은 `cn=config`를 읽을 수 없음. 버전은 Root DSE를 먼저 읽음 |
| `UI_LOGIN_FAILURE_LIMIT` / `_WINDOW` | `10` / `1m` | `0`이면 끔 |
| `UI_LOGIN_LIMITER_MAX_ENTRIES` | `10000` | 추적 IP 수 상한(IPv6는 /64 단위) |
| `UI_PASSWORD_CHANGE_FAILURE_LIMIT` / `_WINDOW` / `_LIMITER_MAX_ENTRIES` | `10` / `1m` / `10000` | |
| `UI_TRUSTED_PROXIES` | `private` | 위 표 참고 |
| `UI_BASE_PATH` | 빈 값 | 공유 ingress 아래 context path(예: `/ldapium`). backend가 prefix를 직접 처리하므로 프록시는 경로를 고치지 않고 전달. 쿠키도 이 경로로 한정되고 SSO redirect URI에 prefix 포함 |
| `UI_IDEMPOTENCY_ENABLED` / `UI_IDEMPOTENCY_TTL` / `UI_IDEMPOTENCY_KEY_FILE` | `false` / `24h` / 미설정 | 아래 "Idempotency-Key" 참고 |
| `METRICS_ADDR` | 빈 값 | 별도 지표 리스너. `LISTEN_ADDR`와 달라야 함 |
| `CORS_ALLOWED_ORIGINS` | 빈 값 | 읽기 전용 CORS |
| `SSO_ENABLED`, `SSO_ISSUER_URL`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`, `SSO_ADMIN_ROLE`, `SSO_CALLBACK_ORIGINS` | SSO 끔 | `SSO_CALLBACK_ORIGINS`는 경로 없는 정확한 origin |
| `LDAP_SERVICE_ACCOUNT_DN` / `_PASSWORD` | SSO 시 필수 | UI 전용 LDAP 서비스 계정. 프로젝트가 만들지 않음 |

`MACHINE_*` 변수는 [머신 bearer 인증](/oss/ldapium/machine-auth)에, 백업·앱 프로필·Keycloak 관리 변수는 아래 해당 절에 있습니다.

## Helm 값 (`ui.*`)

| 값 | 기본값 | 설명 |
|---|---|---|
| `ui.enabled` / `ui.replicaCount` | `false` / `1` | |
| `ui.image.repository` / `tag` | `ghcr.io/dasomel/ldapium-ui` / `""` | 빈 tag는 chart 버전 |
| `ui.service.type` / `port` | `ClusterIP` / `8080` | |
| `ui.basePath` | `""` | `UI_BASE_PATH`. probe 경로도 `<basePath>/api/auth/config`로 이동 |
| `ui.ldap.url` / `baseDN` | 이 release의 서버 Service / `ldap.rootDN` | `tls.enabled`면 기본 URL이 `ldaps://` |
| `ui.ldap.userSearchBase` / `groupSearchBase` / `userCreateBase` / `groupCreateBase` | `""` | |
| `ui.ldap.userSearchFilter` | `(uid=%s)` | 비우면 전체 DN 로그인 |
| `ui.ldap.startTLS` / `tlsCACert` / `tlsInsecureSkipVerify` | `false` / `""` / `false` | |
| `ui.session.existingSecret` / `existingSecretKey` / `secret` | `""` / `session-secret` / `""` | 실제 설치는 48바이트를 한 번 생성해 `lookup`으로 재사용, 오프라인 렌더는 지정 필수 |
| `ui.session.ttl` / `cookieSecure` | `30m` / `true` | |
| `ui.session.loginFailureLimit` / `loginFailureWindow` | `10` / `1m` | |
| `ui.session.passwordChangeFailureLimit` / `passwordChangeFailureWindow` | `10` / `1m` | |
| `ui.trustedProxies` | `private` | CIDR 여러 개는 `--set` 쉼표 문제 때문에 values 파일 권장 |
| `ui.idempotency.enabled` | `false` | replica가 1일 때만 env를 켜고 `strategy: Recreate` |
| `ui.cors.allowedOrigins` | `[]` | |
| `ui.metrics.enabled` / `port` | `false` / `9331` | 별도 `<release>-ldapium-ui-metrics` Service. 포트 `8080`은 렌더 실패 |
| `ui.metrics.networkPolicy.from` | `[]` | `ui.metrics.enabled`이면 필수 |
| `ui.metrics.serviceMonitor.enabled` / `ui.metrics.podMonitor.enabled` | `false` | 각각 `interval` `30s`, `scrapeTimeout` `10s` |
| `ui.networkPolicy.httpFrom` | `[]` | UI NetworkPolicy가 있을 때 HTTP 포트 허용 peer. 비면 모든 출처 |
| `ui.sso.enabled` / `issuerURL` / `clientID` / `adminRole` | `false` / 예시 URL / `""` / `ldap-admin` | |
| `ui.sso.existingSecret` / `existingSecretKey` / `callbackOrigins` | `""` / `oidc-client-secret` / `[]` | SSO 시 필수 |
| `ui.ldapServiceAccount.existingSecret` / `dnKey` / `passwordKey` | `""` / `ldap-service-account-dn` / `ldap-service-account-password` | SSO 시 필수 |
| `ui.ingress.enabled` / `className` / `annotations` / `hosts` / `tls` | `false` 등 | 표준 `networking.k8s.io/v1` Ingress |
| `ui.backups.*`, `ui.applicationProfiles.*`, `ui.keycloakAdmin.*` | 모두 꺼짐 | 아래 절 참고 |
| `ui.machineAuth.*` | 꺼짐 | [머신 bearer 인증](/oss/ldapium/machine-auth) |

## HTTP API

### 엔드포인트

공개: `GET /api/v1/meta`, `GET /api/v1/openapi.json`, `GET /api/auth/config`, `GET /api/health/ldap`, `POST /api/login`, `POST /api/logout`, `GET /api/sso/start`, `GET /api/sso/callback`, 그리고 AI용 요약 인덱스 `GET /llms.txt`. 나머지는 세션이 필요합니다.

| 그룹 | 엔드포인트 |
|---|---|
| Discovery | `GET /api/v1/meta`(`name`, `apiVersion`, `version`, `authMode`, `openapi`), `GET /api/v1/openapi.json`, `GET /api/auth/config`, `GET /api/health/ldap` |
| Auth | `POST /api/login`, `POST /api/logout`, `GET /api/me`, `GET /api/sso/start`, `GET /api/sso/callback` |
| Server | `GET /api/server-settings`, `GET /api/monitor`, `GET /api/audit/actions` |
| Directory | `GET /api/tree`, `GET /api/entry`, `POST /api/entry/move`, `GET /api/password-policies` |
| Users | `GET`/`POST`/`PUT`/`PATCH`/`DELETE /api/users`, `POST /api/users/password`, `POST /api/users/lock`, `POST /api/users/unlock` |
| Groups | `GET`/`POST`/`PUT`/`PATCH`/`DELETE /api/groups`, `POST`/`DELETE /api/groups/members` |
| 앱 프로필(관리자 DN) | `GET /api/v1/application-profile-types`, `GET /api/v1/applications`, 통합 방식, 프로필, Keycloak 역할, 상태·검증, 설정 export, 매핑 미리보기 |
| 백업(관리자 DN) | `GET /api/v1/backups`, `PUT /api/v1/backups/policies`, `PUT /api/v1/backups/connections`, `DELETE /api/v1/backups/connections/{id}`, `POST /api/v1/backups/jobs/{kind}`, `GET /api/v1/backups/jobs`, `GET /api/v1/backups/jobs/{id}`, `POST /api/v1/backups/jobs/{id}/cancel` |

`GET /api/v1/meta`의 `authMode`가 `ldap`이면 스크립트 로그인이 가능하고 `sso`면 브라우저 로그인만 됩니다. HEAD는 GET 핸들러가 있는 모든 경로에서 동작하고, OPTIONS는 204와 `Allow`를 돌려줍니다. 알 수 없는 `/api` 경로는 404, 허용되지 않은 메서드는 405입니다.

```bash
BASE=http://localhost:8080
LOGIN=$(umask 077; mktemp)
printf '{"identity":"cn=admin,dc=example,dc=org","password":%s}' \
  "$(printf %s "$LDAP_ADMIN_PASSWORD" | jq -Rs .)" > "$LOGIN"
curl -sS -c jar.txt -H 'Content-Type: application/json' -d @"$LOGIN" "$BASE/api/login"
rm -f "$LOGIN"
curl -sS -b jar.txt "$BASE/api/users?limit=50"
curl -sS -b jar.txt -c jar.txt -X POST "$BASE/api/logout"
```

비밀번호를 `-d` 인자에 직접 쓰면 `ps`로 보이므로 0600 파일에서 읽습니다.

### 안전 규칙

- `userPassword`는 해시를 포함해 어떤 응답에도 들어가지 않습니다.
- `POST /api/users/password`에서 `password`를 생략하면 서버가 만든 `generatedPassword`를 한 번 돌려줍니다.
- 쓰기 Origin 게이트: 상태를 바꾸는 요청에 `Origin` 헤더가 있으면 서버 자신의 origin과 같아야 하고, 아니면 403 `origin_mismatch`입니다. `Origin`이 없는 curl·스크립트 요청은 영향이 없고, 이 게이트는 끌 수 없습니다. 리버스 프록시는 `Host`를 그대로 전달하고 TLS 종단 시 `X-Forwarded-Proto: https`를 붙여야 합니다.
- 4xx 문구에는 DN이나 LDAP 진단 원문이 없고, 5xx는 코드별 고정 문구입니다.

### 목록 커서 페이지네이션

`GET /api/users`, `GET /api/groups`는 파라미터 없이 부르면 예전 형식(`truncated`, 최대 5000건)을 그대로 돌려줍니다. `limit`, `cursor`, `q`, `sort` 중 하나라도 보내면 커서 모드입니다.

| 파라미터 | 의미 |
|---|---|
| `limit` | 1-200, 기본 50 |
| `cursor` | 직전 응답의 `nextCursor`. 로그인 세션·리소스·`q`에 묶임 |
| `q` | 64자 이하 부분 문자열(users는 `uid`·`cn`·`mail`·`displayName`, groups는 `cn`·`description`) |
| `sort` | 기본 키만(users `uid`, groups `cn`) |

계속 여부는 `hasMore`로만 판단합니다. 요청당 후보 100000건, deadline 30초 제한이 있고, 비관리자 신원은 후보가 `olcSizeLimit`(10000)를 넘으면 422 `size_limit_exceeded`를 받습니다. 이때는 `q`로 좁히거나 [설정 레퍼런스](/oss/ldapium/configuration)의 `ldap.limits.pagedTotal`을 켭니다. 비관리자 신원은 목록 대상 항목의 `entryUUID`(ETag에는 `entryCSN`도) 읽기 권한이 필요합니다.

### 오류 봉투

모든 `/api` 오류는 `error`, `message`(deprecated 사본), `code`, `requestId`(`X-Request-Id`와 같음), `retryable` 다섯 키를 가진 JSON입니다. `code`는 추가만 되는 닫힌 집합이며, `retryable`이 `true`인 429와 일시적 503에는 `Retry-After`가 있습니다. 대표 코드:

| 상태 | `code` 예 |
|---|---|
| 400 | `invalid_request`, `cursor_invalid`, `current_password_rejected` |
| 401 | `invalid_credentials`, `unauthenticated`, `session_expired`, `token_invalid`, `token_expired` |
| 403 | `forbidden`, `admin_required`, `origin_mismatch`, `scope_denied` |
| 404 / 405 | `not_found`, `feature_disabled`, `job_not_found` / `method_not_allowed` |
| 409 / 412 / 428 | `conflict`, `already_exists`, `backup_busy`, `idempotency_key_conflict` / `revision_conflict` / `if_match_required`, `idempotency_key_required` |
| 415 / 422 | `unsupported_media_type` / `validation_failed`, `size_limit_exceeded`, `scan_limit_exceeded`, `idempotency_key_reused`, `idempotency_unsupported` |
| 429 | `login_rate_limited`, `password_change_rate_limited`, `machine_rate_limited` |
| 500 / 502 / 503 | `internal`, `partial_failure` / `upstream_failed` / `unavailable`, `scan_timeout`, `keycloak_disabled`, `idempotency_capacity`, `persistence_unavailable` |

`partial_failure`는 비밀번호와 함께 만든 사용자가 비밀번호 단계에서 끝나지 않았을 때만 나오며, 예외적으로 `state`(`partial`, `unknown`, `identity_changed`)와 `dn`을 더 싣습니다. 비밀번호 단계가 실패하면 backend가 그 요청이 만든 항목인지 확인한 뒤 조건부 삭제로 되돌리고, 되돌림에 성공하면 평범한 오류를 돌려줍니다.

### ETag / If-Match

사용자·그룹 목록 항목의 `etag`와 `GET /api/entry`의 `ETag` 헤더는 항목의 `entryCSN`입니다. `PUT`/`PATCH`/`DELETE`(사용자·그룹), lock/unlock, 그룹 멤버 변경, `POST /api/entry/move`에 `If-Match`를 실으면 디렉터리가 LDAP Assertion Control(RFC 4528)로 쓰기 안에서 조건을 평가하므로, 같은 ETag로 동시에 쓰면 하나만 성공하고 나머지는 412입니다. 헤더가 없거나 `*`이면 예전처럼 무조건 적용합니다. `POST /api/users/password`는 `If-Match`를 받지 않습니다.

한계: `memberOf`나 refint 정리처럼 디렉터리가 CSN 없이 바꾸는 값은 ETag에 반영되지 않고, multi-provider에서는 쓰기를 받은 노드에서만 평가됩니다. 정확한 보장이 필요하면 단일 쓰기 노드로 라우팅합니다.

프로필, 통합 방식, 백업 설정은 정수 `revision`을 따옴표로 감싼 ETag를 쓰며 새로 만들 때 `If-Match: "0"`입니다.

**PUT과 PATCH**: `PUT /api/users`는 본문에 없는 선택 필드(`givenName`, `mail`, `department`, `organization`, `organizationalUnit`)를 삭제하고, `PUT /api/groups`는 생략한 `description`을 삭제합니다. 일부만 바꾸려면 JSON Merge Patch(`PATCH`)를 씁니다. 키 없음은 유지, 문자열은 설정, `null`은 삭제입니다.

### Idempotency-Key

응답이 유실된 뒤 재시도가 두 번 실행되지 않게 하는 선택 헤더입니다. 사용자·그룹·멤버 쓰기, 비밀번호, lock/unlock, `entry/move`, 백업 시작에 적용됩니다.

- 키는 16-128자 `[A-Za-z0-9._~:-]`, 범위는 (요청한 신원, 키)입니다.
- 같은 키·같은 요청은 첫 응답을 `Idempotent-Replayed: true`와 함께 재생하고, 다른 요청에 같은 키를 쓰면 422, 처리 중이면 409입니다.
- 저장소는 프로세스 메모리(기본 TTL 24h, 1m-7d, 전체 10000건·신원당 1000건)라 재시작과 replica 사이에서 유지되지 않습니다. 그래서 `UI_IDEMPOTENCY_ENABLED`가 켜졌을 때만 동작하고, 꺼져 있으면 키가 붙은 쓰기를 422 `idempotency_unsupported`로 거부합니다. 활성 여부는 `GET /api/server-settings`의 `idempotencyEnabled`로 확인합니다.
- 백업 시작 키는 예외로 영속 job 기록에 남고, `UI_IDEMPOTENCY_KEY_FILE`(chart는 백업 PVC의 `.idempotency/key`)이 필요합니다.

### CORS와 /metrics

- `CORS_ALLOWED_ORIGINS`는 읽기 전용입니다. 목록의 origin에 `GET`/`HEAD` 응답만 credential과 함께 허용하고, 쓰기는 CORS로 열리지 않습니다. `*`, `null`, 경로, userinfo, 비 ASCII 항목은 기동을 거부하며 세션 쿠키는 `SameSite=Lax` 그대로라 같은 사이트의 다른 origin용입니다.
- `METRICS_ADDR`를 설정하면 별도 리스너가 `GET /metrics`만 제공합니다. 인증이 없으므로 NetworkPolicy로 보호합니다. 공개 포트의 `/metrics`는 404 JSON입니다. 지표는 `ldapium_ui_http_requests_total`, `ldapium_ui_http_request_duration_seconds`, `ldapium_ui_http_requests_in_flight`, `ldapium_ui_api_errors_total`, `ldapium_ui_login_failures_total`, `ldapium_ui_ldap_operations_total`, `ldapium_ui_ldap_operation_duration_seconds`, `ldapium_ui_sessions_active`, 머신 토큰 폐기 지표와 Go·프로세스 collector입니다. 라벨은 닫힌 집합이며 사용자, DN, IP, 원본 경로는 들어가지 않습니다.

### 제한

| 항목 | 값 |
|---|---|
| `GET /api/audit/actions` | `limit` 1-200(기본 50), `before`에 이전 응답의 `nextBefore` |
| 요청 본문 | 프로필 64KiB, 방식/연결 32KiB, 정책·역할 작업·미리보기 16KiB, 키가 붙은 쓰기 64KiB |
| 매핑 미리보기 | `claim_values` 최대 100개 |

## 앱 SSO 권한 프로필 (opt-in)

App SSO permissions 화면은 애플리케이션과 그 OIDC claim→앱 고유 역할 매핑을 등록합니다. Keycloak이 역할의 기준 저장소이며, 저장된 프로필은 `configured` 상태일 뿐 Keycloak, 앱 ACL, LDAP 멤버십을 바꾸지 않습니다.

- 환경 변수: `APP_PROFILES_PATH`(영속 저장소의 JSON 파일), `APP_PROFILES_ADMIN_DNS`(`;` 구분, 접근을 허용할 정확한 세션 DN, 기본 없음)
- 저장소는 단일 프로세스 전용이며 최대 1000개 프로필, 4 MiB입니다. 쓰기는 임시 파일 후 원자적 rename입니다.
- chart: `ui.applicationProfiles.enabled`, `existingClaim`(uid/gid 65532가 쓸 수 있는 PVC), `adminDNs`. 켜면 replica 1과 Recreate를 강제합니다.
- Keycloak read-through(선택): `KEYCLOAK_ADMIN_URL`(HTTPS), `KEYCLOAK_ADMIN_REALM`, `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET`, `KEYCLOAK_OBSERVE_CLIENTS`. chart는 `ui.keycloakAdmin.*`이고, `delegateClients`는 `isolatedRealm=true`가 필요하며 `managedGroupIDs`로 그룹 역할 변경 범위를 제한합니다. 전용 격리 realm과 서비스 계정을 쓰며 master realm은 쓰지 않습니다.
- 설정 export는 검토용 산출물이며 앱 권한을 자동으로 적용하지 않습니다.

## UI 관리 백업 (opt-in)

Backups 화면은 데이터와 로그를 따로 수동 실행하거나 정책(주기 분 단위, 보관 일수·개수, 대상)으로 예약합니다. 완료 시점 기준 간격 스케줄이며 wall-clock cron이 아닙니다. 기존 Helm `backup` CronJob과는 독립적으로 동작하므로 스케줄 주체를 하나만 고릅니다.

- 대상: 로컬, S3(호환 endpoint 포함), FTP/FTPS, SFTP. rclone으로 운영자가 등록한 대상은 읽기 전용이고, UI에서 추가한 연결은 쓰기 전용 자격 증명을 받습니다. 평문 FTP는 명시적 허용, SFTP는 `known_hosts`가 필요합니다.
- 실행 이미지: 기본 distroless 이미지에는 Python·rclone이 없으므로 `docker build --target backup-runtime -f ui/Dockerfile ui`로 만든 이미지를 씁니다.
- 환경 변수: `BACKUP_OPERATOR_CONFIG`, `BACKUP_POLICY_PATH`, `BACKUP_WORKER_PATH`, `BACKUP_PYTHON`, `BACKUP_ADMIN_DNS`, `BACKUP_JOB_TIMEOUT_DATA` / `_LOGS`(1m-24h, 기본 2h)
- chart: `ui.backups.enabled`, `runtimeConfirmed: true`(이미지 내용은 Helm이 확인할 수 없으므로 운영자 확인), `existingClaim`(`/var/lib/ldapium-backups`), `existingSecret`(`/etc/ldapium-backup`에 읽기 전용), `adminDNs`, `jobTimeout.data`/`logs`, 선택 `logExistingClaim`(`/var/log/ldapium-backup`, 로그 전용이며 live MDB 금지). replica 1과 Recreate를 강제합니다.
- job: 시작은 202와 `Location`, 동시에 하나만 실행(두 번째는 409 `backup_busy`), 취소 시 워커 프로세스 그룹에 SIGTERM 후 10초 뒤 SIGKILL. 기록은 `backup-jobs.json`(최대 200건·90일)에 남습니다.
- 각 아카이브에 SHA256 메타데이터가 있고, 데이터 백업은 기존 오프라인 복원 스크립트용 `manifest-*.sha256`도 유지합니다. 원격은 업로드 후 다시 내려받아 비교한 뒤 완료 표지를 씁니다.
- 백업 파일을 내려받는 HTTP 엔드포인트는 없습니다. 정책 파일(0600)에는 UI에서 넣은 연결 자격 증명이 암호화 없이 들어가므로 볼륨 암호화가 필요합니다.
