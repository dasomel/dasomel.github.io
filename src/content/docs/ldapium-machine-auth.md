---
title: 머신 bearer 인증
description: Keycloak 서비스 계정 토큰으로 /api를 호출하는 opt-in 머신 인증의 읽기 scope 8개, 쓰기 오퍼레이션 10개, 토큰 검증과 한도, LDAP 실행 신원, 토큰 폐기(revocation), 긴급 차단.
project: ldapium
path: ldapium/machine-auth
order: 1708
lastModified: 2026-12-28
---

# 머신 bearer 인증

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

관리 UI backend는 기본적으로 세션 쿠키만 받습니다. `MACHINE_AUTH_ENABLED=true`(chart `ui.machineAuth.enabled`)를 켜면 Keycloak 서비스 계정의 access token(`client_credentials`)을 `Authorization: Bearer`로 받아 정해진 오퍼레이션만 실행합니다. 꺼져 있으면 `Authorization` 헤더는 무시되고 어떤 응답도 달라지지 않으며, chart도 아무것도 렌더하지 않습니다. 정본은 저장소의 `docs/api.md`("머신 bearer 인증"), `docs/machine-keycloak-client.md`, `docs/machine-ldap-account.md`, `docs/machine-write-account.md`, `docs/machine-auth-operations.md`입니다.

## 구조

<Mermaid chart={`flowchart LR
  K["Keycloak client_credentials"] -->|"access token"| S["Service client"]
  S -->|"Authorization: Bearer"| U["ldapium-ui backend"]
  U -->|"JWKS"| K
  U -->|"bind per request"| M["Read identity M"]
  U -->|"bind per request"| W["Write identities W_data / W_lock / W_cred"]
  M --> L["OpenLDAP ACL"]
  W --> L`} />

유효 권한은 **토큰의 scope와 서버의 client 상한(`MACHINE_ALLOWED_CLIENTS`)의 교집합**입니다. 실행은 요청마다 전용 LDAP 계정으로 bind했다가 닫으며, 읽기 전용 여부는 LDAP ACL이 강제합니다. ACL은 모든 LDAP 노드에 적용하고 확인해야 합니다. 0.4.0은 서버 이미지의 self-service 읽기 전용 규칙에 POSIX·shadow·`authzTo`/`authzFrom` 속성을 추가했습니다. 기존 볼륨은 업그레이드만으로 바뀌지 않으며, 머신 ACL 조각을 앞에 넣은 디렉터리는 교체할 규칙의 인덱스가 밀려 있으므로 조회한 인덱스를 씁니다([설정 레퍼런스](/oss/ldapium/configuration)).

## 읽기 오퍼레이션 (8개, 모두 GET)

| 오퍼레이션 | 경로 | scope |
|---|---|---|
| `listUsers` | `GET /api/users` | `directory.users.read` |
| `listGroups` | `GET /api/groups` | `directory.groups.read` |
| `listTree` | `GET /api/tree` | `directory.tree.read` |
| `getEntry` | `GET /api/entry` | `directory.entry.read` |
| `listPasswordPolicies` | `GET /api/password-policies` | `directory.policies.read` |
| `getMonitor` | `GET /api/monitor` | `server.monitor.read` |
| `listAuditActions` | `GET /api/audit/actions` | `audit.read` |
| `getServerSettings` | `GET /api/server-settings` | `server.settings.read` |

- `getEntry`·`listTree`는 `LDAP_BASE_DN` 밖의 DN(`cn=accesslog`, `cn=config`, `cn=Monitor` 포함)을 LDAP 연결 전에 403 `scope_denied`로 거부합니다. `listTree`는 자식이 1000개를 넘으면 422 `size_limit_exceeded`입니다.
- `getMonitor`는 유효 scope에 `audit.read`가 없으면 accesslog를 읽지 않습니다.
- 머신 주체의 커서는 issuer+client id에 묶여 토큰을 갱신해도 이어서 조회할 수 있고, 다른 client나 사람 세션에서 재생하면 400입니다.
- 잠금 해제, 백업, 앱 프로필, `PUT`, `entry/move`, `getMe`는 어떤 scope로도 403 `scope_denied`입니다.

## 쓰기 오퍼레이션 (10개, `MACHINE_WRITE_ENABLED` 필요)

쓰기는 별도 스위치 `MACHINE_WRITE_ENABLED`(기본 꺼짐)가 켜진 서버에서만 열리며, 꺼져 있으면 아래 10개도 403입니다.

| 오퍼레이션 | 경로 | scope | 신원 | 비고 |
|---|---|---|---|---|
| `createUser` | `POST /api/users` | `directory.users.create` | `W_data` | 비밀번호 없이만. `credentialPending: true`로 대기 계정 생성 가능 |
| `patchUser` | `PATCH /api/users` | `directory.users.update` | `W_data` | |
| `deleteUser` | `DELETE /api/users` | `directory.users.delete` | `W_data` | 리프 사용자만 |
| `addGroupMember` / `removeGroupMember` | `POST`/`DELETE /api/groups/members` | `directory.groups.members.add` / `.remove` | `W_data` | `MACHINE_WRITE_GROUPS`의 그룹만 |
| `createGroup` | `POST /api/groups` | `directory.groups.create` | `W_data` | 첫 멤버는 고정 placeholder `MACHINE_WRITE_GROUP_SEED_DN` |
| `patchGroup` | `PATCH /api/groups` | `directory.groups.update` | `W_data` | `description`만 |
| `deleteGroup` | `DELETE /api/groups` | `directory.groups.delete` | `W_data` | 허용 목록의 그룹 |
| `lockUser` | `POST /api/users/lock` | `directory.users.lock` | `W_lock` | `MACHINE_WRITE_LOCK_ENABLED` 필요. 특권 그룹 멤버는 잠그지 않음 |
| `setPassword` | `POST /api/users/password` | `directory.users.password.write` | `W_cred` | `MACHINE_WRITE_CRED_ENABLED` 필요. 같은 client가 대기 상태로 만든 신규 계정의 초기 비밀번호만 |

공통 규칙:

- 모두 단건이며 client별 `MACHINE_WRITE_SUBTREES`의 엄격한 하위만 쓸 수 있습니다. 보호 DN(읽기·쓰기 계정, 관리자, 서비스 계정, rootdn, 복제 신원, 특권 그룹)은 연결 전에 403입니다.
- `Idempotency-Key`가 필수입니다(없으면 428). `createUser`, `createGroup`, `setPassword`를 뺀 7개는 강한 `entryCSN` `If-Match`도 필수입니다.
- 쓰기 예산은 읽기와 분리됩니다: client별 `MACHINE_WRITE_RATE_LIMIT_RPS`/`_BURST`(기본 `1`/`2`), 전역 `MACHINE_WRITE_GLOBAL_SLOTS`(기본 `2`), client당 동시 쓰기 1.
- 잠금 **해제**는 사람 전용이며 머신으로는 항상 403입니다.
- 멱등 저장소가 메모리에 있으므로 쓰기는 UI replica 1개, `UI_IDEMPOTENCY_ENABLED=true`에서만 기동합니다.

`setPassword`를 켜는 v2c 구획(`W_cred`)은 기동 시·요청마다·60초마다 디렉터리 전제(ACL 원문, 정책, accesslog 비노출, 카나리)를 검사하고, 실패하면 기동을 거부하거나 503을 돌려줍니다. `audit.enabled=true` 또는 `extended`/`all`을 포함한 accesslog ops와는 함께 켤 수 없습니다. v2c를 켜면 머신 `deleteUser`가 `W_data`가 만든 항목으로 좁혀집니다. 프로젝트 문서는 v2c에서 유출된 쓰기 자격 증명으로 기존 사용자의 `mail`·`uid`를 바꾼 뒤 그 옛 값으로 대기 계정을 만들 수 있는 위험을 수용한 위험으로 적고, 로그인 이름을 `mail`·`uid`로 해석하는 앱은 `entryUUID` 같은 불변 식별자로 묶거나 그 변경을 경보하라고 안내합니다.

## 토큰 검증과 한도

- 검증 항목: 서명 `alg` allowlist(`MACHINE_OIDC_ALGS`), `typ`, `iss`, `aud` 정확 멤버십(`account`는 audience로 쓸 수 없음), `azp`가 `client_id`와 같을 것, 서비스 계정 판별, `scope`, `iat`/`exp`/`nbf`, 수명 상한.
- 실패는 401 `token_invalid`(순수 만료만 `token_expired`), JWKS 조회 장애는 503과 `Retry-After`입니다. 쿠키와 bearer를 함께 보내면 400이고, bearer 요청은 `Set-Cookie`를 받지 않습니다.
- 처리 순서와 한도(모두 replica별, 대기열 없이 즉시 거부): `Authorization` 문법 → IP 실패 throttle(서명 검증 전) → 전역 인증 동시성 → 토큰 검증 → 검증된 client의 token bucket과 동시 실행 → 전역 LDAP 슬롯.
- `Authorization`을 실은 모든 요청은 `event=machine_access` 감사 한 줄을 남깁니다.

## 설정

| 환경 변수 | 기본값 | chart 값 |
|---|---|---|
| `MACHINE_AUTH_ENABLED` | `false` | `ui.machineAuth.enabled` |
| `MACHINE_OIDC_ISSUER_URL` | 필수(https) | `ui.machineAuth.issuerURL`(비우고 SSO가 켜져 있으면 SSO issuer 상속) |
| `MACHINE_OIDC_AUDIENCE` | 필수 | `ui.machineAuth.audience` |
| `MACHINE_ALLOWED_CLIENTS` | 필수, `clientId=scope,scope;…` | `ui.machineAuth.allowedClients`(`- id:` + `scopes:`) |
| `MACHINE_LDAP_BIND_DN` / `_PASSWORD` | 필수 | `ui.machineAuth.ldapBindDN` / `existingSecret` / `existingSecretKey`(`machine-ldap-bind-password`) |
| `MACHINE_LDAP_ROOT_DNS` | 필수(`;` 구분) | 관리자 DN에서 파생 + `ui.machineAuth.extraRootDNs` |
| `MACHINE_TOKEN_MAX_TTL` / `MACHINE_CLOCK_SKEW` | `10m` / `30s` | `tokenMaxTTL` / `clockSkew` |
| `MACHINE_JWKS_CACHE_TTL` / `_MAX_STALE` / `_MIN_REFRESH` | `10m` / `1h` / `30s` | `jwks.cacheTTL` / `maxStale` / `minRefresh` |
| `MACHINE_AUTH_FAILURE_LIMIT` / `_WINDOW` | `10` / `1m` | `authFailureLimit` / `authFailureWindow` |
| `MACHINE_RATE_LIMIT_RPS` / `_BURST` | `5` / `10` | `rateLimit.rps` / `burst` |
| `MACHINE_CLIENT_CONCURRENCY` / `MACHINE_MAX_CONCURRENCY` / `MACHINE_MAX_AUTH_CONCURRENCY` | `4` / `8` / `16` | 같은 이름의 camelCase |
| `MACHINE_IP_LIMITER_MAX` | `10000` | `ipLimiterMax` |
| `MACHINE_REQUEST_TIMEOUT` | `10s` | `requestTimeoutSeconds`(1-300). 켜져 있으면 pod 종료 유예가 `max(30, 값+15)` |

기동 조건: issuer는 https만(로컬 테스트용 `MACHINE_OIDC_INSECURE_HTTP=true` 예외), 머신 bind DN이 관리자·서비스 계정·rootdn과 같으면 실패, `UI_TRUSTED_PROXIES`가 기본값 `private`이면 실패하므로 신뢰할 프록시 CIDR을 명시해야 합니다.

chart의 `values.schema.json`은 `allowedClients`에 읽기 scope 8개만 허용합니다. 쓰기 관련 값(`ui.machineAuth.write.*`: `data`/`lock`/`cred` 신원, `subtrees`, `groups`, `privilegedGroups`, `groupSeedDN`, `limits`)은 chart에 있지만, 쓰기 scope 자체는 chart로 부여할 수 없어 쓰기 client는 chart 밖에서 구성합니다. `ui.machineAuth.write.enabled`는 `ui.machineAuth.enabled`, `ui.idempotency.enabled`, `ui.replicaCount=1`이 모두 맞지 않으면 렌더가 실패합니다.

## 토큰 폐기 (revocation, opt-in)

기본 상태에서는 토큰을 저장하지 않으므로 Keycloak client를 끄거나 secret을 바꿔도 이미 발급된 토큰은 만료까지 통과합니다. 최대 노출은 남은 토큰 수명과 clock skew입니다. `MACHINE_REVOCATION_ENABLED=true`(chart `ui.machineAuth.revocation.enabled`)를 켜면 검증된 토큰을 LDAP 폐기 스냅샷과 한 번 더 대조해, 항목을 기록하는 것만으로 롤아웃 없이 모든 replica에서 401이 됩니다.

| chart 값 | 기본값 | 범위 |
|---|---|---|
| `refreshSeconds` | `5` | 1-60 |
| `maxStaleSeconds` | `15` | refresh+5 ~ 600 |
| `sentinelMaxAgeSeconds` | `300` | 30-3600 |
| `baseDN` | `ou=revocations,ou=system,<rootDN>` | `ou=revocations,<parent DN>` 형태만 |
| `maxEntries` | `2000` | 1-2500 |

폐기 항목은 운영자 호스트에서 `scripts/machine-revocation.sh`로 씁니다(Python 3와 OpenLDAP CLI 필요, 비밀번호는 `--password-file`만).

| 명령 | 동작 |
|---|---|
| `init` | sentinel을 한 번 생성. 기존 sentinel이나 항목이 있으면 거부 |
| `add --kind jti --client C --id-file F` | 특정 토큰의 jti 폐기(파일에는 jti만, JWT 금지) |
| `add --kind cutoff --client C` | 그 client의 이전 토큰을 시점 기준으로 일괄 폐기 |
| `remove --cn CN` | 폐기 하나를 되돌림. sentinel 삭제는 거부 |
| `heartbeat` / `prune` | 보존 기간이 지난 jti 정리와 sentinel 재발행 |
| `retention` | 최소 보존 기간(4440초) 출력. `--retention`으로 86400초까지 늘릴 수 있음 |

`heartbeat`는 `sentinelMaxAgeSeconds`의 1/3 이하 간격(기본값이면 1분마다)으로 실행합니다. heartbeat가 멈추면 약 `SENTINEL_MAX_AGE + MAX_STALE`(기본 약 5분 15초) 뒤 머신 요청이 503이 되는데, 이는 의도한 fail-closed 동작입니다.

## 긴급 차단과 롤백

설정은 기동 시에만 읽으므로 재배포가 유일한 반영 수단입니다.

1. 서버에서 차단: 특정 client만 `allowedClients`에서 빼거나, 기능 전체를 `ui.machineAuth.enabled=false`로 끄고 배포합니다. 쓰기만 막으려면 `MACHINE_WRITE_ENABLED`, 비밀번호 구획만 막으려면 `MACHINE_WRITE_CRED_ENABLED`를 끕니다.
2. `kubectl rollout status`로 이전 설정의 pod가 하나도 남지 않았는지 확인합니다.
3. 그다음 Keycloak에서 client 비활성화나 secret 회전으로 새 토큰 발급을 막습니다.

1단계 전에 3단계만 하면 이미 발급된 토큰은 계속 쓸 수 있습니다.

쓰기 ACL 순서는 `scripts/check-machine-write-acl.sh`로 읽기 전용 점검할 수 있습니다. `olcAccess`를 파싱해 복제 신원 규칙, 읽기 규칙 3개, `W_data`/`W_lock` 규칙, 이미지 규칙의 순서와 보호 속성을 확인하고, 실패하면 0이 아닌 값으로 끝납니다.
