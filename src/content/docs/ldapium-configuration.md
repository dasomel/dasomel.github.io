---
title: 설정 레퍼런스
description: 서버 이미지 환경 변수와 Helm chart 값(디렉터리, 한도, 하드닝, overlay 모듈, TLS, replication, seed, helm test, 스토리지, NetworkPolicy)을 코드 기준으로 정리한 표.
project: ldapium
path: ldapium/configuration
order: 1706
lastModified: 2026-12-28
---

# 설정 레퍼런스

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

이 문서는 서버 이미지(`image/entrypoint.sh`, `image/README.md`)와 Helm chart(`charts/ldapium/values.yaml`, `charts/ldapium/README.md`)가 받는 설정을 한곳에 모은 것입니다. 관리 UI와 머신 인증 설정은 [관리 UI와 HTTP API](/oss/ldapium/management-ui), [머신 bearer 인증](/oss/ldapium/machine-auth)에, 감사·지표 설정은 [감사 로그와 관측성](/oss/ldapium/audit-observability)에 따로 정리했습니다.

## 적용 시점

설정은 반영되는 시점이 둘로 나뉩니다. 이를 구분하지 않으면 values를 바꿨는데 아무 변화가 없는 상황이 생깁니다.

| 시점 | 해당 설정 |
|---|---|
| 첫 bootstrap에서만 적용 | `LDAP_SIZE_LIMIT`, `LDAP_TIME_LIMIT`, `LDAP_DB_MAX_SIZE`, `LDAP_PASSWORD_HASH`, `LDAP_UNIQUE_ATTRIBUTES`, `LDAP_PASSWORD_POLICY_ENABLED`, `LDAP_PASSWORD_FAILURE_INTERVAL`, `LDAP_ANONYMOUS_READ_BASE`, `LDAP_AUDIT_ENABLED`, `LDAP_ACCESSLOG_ENABLED`, seed LDIF |
| 매 기동 시 다시 맞춤(reconcile) | `ldap.limits.*`(idle/write timeout, pending, sockbuf, filter depth), `LDAP_TLS_EC_NAME`, 하드닝 3종(`LDAP_REQUIRE_TLS` 등), `LDAP_PPM_ENABLED`, overlay 모듈 토글, replication peer 목록 |

매 기동 시 맞추는 값을 끌 때는 이미지가 직접 쓴 값과 같을 때만 `cn=config`에서 제거하고, 운영자가 `ldapmodify`로 넣은 값은 그대로 둡니다. bootstrap 전용 값을 나중에 바꾸려면 `ldapmodify`로 직접 고치거나 새 볼륨에서 시작해야 합니다.

## 서버 이미지 환경 변수

Helm을 쓰면 아래 변수는 chart 값에서 자동으로 채워집니다(오른쪽 열). Docker Compose나 `docker run`에서는 직접 지정합니다.

### 디렉터리와 관리자

| 변수 | 기본값 | 설명 | chart 값 |
|---|---|---|---|
| `LDAP_ROOT_DN` | 필수 | `dc=`로 시작해야 하며 비어 있으면 기동 거부 | `ldap.rootDN` |
| `LDAP_ORG_NAME` | root DN의 첫 `dc=` | root 항목의 `o:` | `ldap.orgName` |
| `LDAP_ADMIN_DN` | `cn=admin,<root DN>` | RDN은 `cn=`이어야 함 | `ldap.adminDN` |
| `LDAP_ADMIN_PASSWORD` / `_FILE` | 생성 | `_FILE`이 우선. 둘 다 없으면 새 볼륨에서만 64자리 hex를 생성해 `.credentials/ldap-admin-password`(600)에 저장. replication이 켜졌거나 기존 설정이 원래 비밀번호를 요구하면 생성하지 않고 기동 거부. replication에서는 큰따옴표(`"`)를 넣지 않음(아래 Replication 참고) | `auth.*` |
| `LDAP_ANONYMOUS_READ_BASE` | 빈 값(DIT 전체) | 익명 읽기(`entry`/`uid`/`objectClass`)를 이 하위 트리로 좁힘 | `ldap.anonymousReadBase` |
| `LDAP_SEED_DIR` | `/opt/ldifs` | 이 디렉터리의 `*.ldif`를 정렬 순서로 `ldapadd`. base DIT를 만드는 노드의 첫 bootstrap에서 한 번만 실행하며, 실패하면 bootstrap 전체를 되돌리고 다음 기동에 재시도 | `seed.*` |
| `LDAP_LOG_LEVEL` | `stats` | `slapd -d`에 전달 | `ldap.logLevel` |

### 데이터베이스와 연결 한도

| 변수 | 기본값 | 설명 | chart 값 |
|---|---|---|---|
| `LDAP_SIZE_LIMIT` | `10000` | `olcSizeLimit`. 숫자 또는 `unlimited` | 없음 |
| `LDAP_TIME_LIMIT` | `3600` | `olcTimeLimit`(초) | 없음 |
| `LDAP_DB_MAX_SIZE` | `1073741824` | `olcDbMaxSize`(바이트). chart는 비워 두면 `persistence.data.size`에서 계산 | `ldap.dbMaxSize` |
| `LDAP_MAX_OPEN_FILES` | `4096` | `exec slapd` 전에 적용하는 soft open-file 한도. 연결 테이블이 fd당 약 680바이트를 예약하므로 메모리 한도와 같이 올림 | `ldap.maxOpenFiles` |
| `LDAP_IDLE_TIMEOUT` / `LDAP_WRITE_TIMEOUT` | `600` / `30` | `olcIdleTimeout` / `olcWriteTimeout`(초, `0`은 끔) | `ldap.limits.idleTimeout` / `writeTimeout` |
| `LDAP_CONN_MAX_PENDING` / `_AUTH` | `100` / `1000` | 연결당 대기 요청 수(익명/인증) | `ldap.limits.connMaxPending` / `connMaxPendingAuth` |
| `LDAP_SOCKBUF_MAX_INCOMING` / `_AUTH` | `262143` / `4194303` | 최대 수신 PDU 크기(익명/인증) | `ldap.limits.sockbufMaxIncoming` / `sockbufMaxIncomingAuth` |
| `LDAP_MAX_FILTER_DEPTH` | `20` | 너무 깊게 중첩된 검색 필터 거부 | `ldap.limits.maxFilterDepth` |
| `LDAP_PAGED_TOTAL_LIMIT` | 미설정 | 아래 "paged search 전체 한도" 참고 | `ldap.limits.pagedTotal` |

`connMaxPending*`와 `sockbufMaxIncoming*`는 slapd의 컴파일 기본값을 명시적으로 고정할 뿐 새로 제한하지 않습니다. 반면 업그레이드한 기존 설치에서는 600초 넘게 쉬는 연결이 닫히고 깊이 20을 넘는 필터가 거부되므로, 헬스 체크를 하지 않는 연결 풀 클라이언트는 한 번 실패를 볼 수 있습니다.

**paged search 전체 한도**: `olcSizeLimit`는 페이지 크기가 아니라 paged search 전체에 적용됩니다. `LDAP_PAGED_TOTAL_LIMIT`는 상태를 갖지 않는 opt-in 설정입니다.

- 미설정: `olcLimits`를 읽지도 바꾸지도 않습니다.
- 양의 정수(최대 `2147483647`) 또는 `unlimited`: 운영자 규칙 뒤에 `users size.prtotal=<값>` 규칙 하나를 붙여, 인증된 비관리자 신원이 `LDAP_SIZE_LIMIT`를 넘어 페이징할 수 있게 합니다. 켜져 있는 동안 `users` selector는 예약됩니다.
- `off`: 그 규칙만 제거합니다.

적용·검증에 실패하면 기동이 중단되고, `0`, 앞자리 0, 음수, 범위 초과 값은 거부됩니다. 켜면 인증된 모든 사용자가 ACL이 허용하는 범위를 끝까지 페이징할 수 있으므로, API 클라이언트가 비관리자 신원으로 전체 목록을 받아야 할 때만 켭니다.

### 비밀번호 해시와 정책

| 변수 | 기본값 | 설명 | chart 값 |
|---|---|---|---|
| `LDAP_PASSWORD_HASH` | `{ARGON2}` | frontend DB의 `olcPasswordHash`이자 bootstrap 관리자 해시 방식. `{SSHA}` 등 slapd가 지원하는 값 | `ldap.passwordHash` |
| `LDAP_PASSWORD_POLICY_ENABLED` | `true` | `cn=default,ou=policies,<root DN>` 정책 항목과 `olcPPolicyDefault`를 함께 만들거나 함께 생략 | `ldap.passwordPolicyEnabled` |
| `LDAP_PASSWORD_MIN_LENGTH` | `8` | `pwdMinLength` | 없음 |
| `LDAP_PASSWORD_MAX_FAILURE` | `5` | 잠금 전 실패 bind 횟수(`pwdMaxFailure`) | 없음 |
| `LDAP_PASSWORD_LOCKOUT_DURATION` | `900` | 잠금 유지 시간(초) | 없음 |
| `LDAP_PASSWORD_FAILURE_INTERVAL` | `900` | 실패 bind를 세는 기간(초) | `ldap.passwordFailureInterval` |
| `LDAP_LASTBIND_ENABLED` / `_PRECISION` | `false` / `3600` | 성공 bind 시 `pwdLastSuccess` 기록, 항목당 최소 갱신 간격(초) | `ldap.lastBind.enabled` / `precision` |

- `ppolicy`는 `olcPPolicyHashCleartext: TRUE`로 켜져 있어 평문 `userPassword` 쓰기도 저장 시 해시됩니다.
- 이 빌드의 Argon2 기본 비용은 `m=7168,t=5,p=1`(해시당 7 MiB, 5회 반복, 1 스레드)이므로 로그인 부하가 큰 환경에서는 CPU·메모리 산정에 반영합니다.
- chart는 replication과 `ldap.lastBind.enabled=true`를 함께 쓰면 `ldap.lastBind.allowWithReplication=true` 없이는 렌더를 거부합니다(분할 중 bind 기록이 다른 노드의 비밀번호 변경을 되돌린 사례 때문).

### 기본 ACL과 self-service 속성

0.4.0부터 새로 bootstrap한 디렉터리에서는 일반 사용자가 자기 항목의 다음 속성을 읽을 수만 있고 쓸 수 없습니다. 관리자만 바꿉니다.

- ppolicy 관련: `pwdPolicySubentry`, `pwdReset`, `pwdStartTime`, `pwdEndTime`, `pwdAccountLockedTime`
- POSIX 신원: `uidNumber`, `gidNumber`, `homeDirectory`, `loginShell` (LDAP을 통한 self-service `chsh`는 동작하지 않음)
- shadow 만료: `shadowMin`, `shadowMax`, `shadowWarning`, `shadowInactive`, `shadowExpire`, `shadowFlag` (`shadowLastChange`는 계속 본인이 씀)
- proxy authorization: `authzTo`, `authzFrom`

`mail`, `gecos`, `displayName` 같은 프로필 속성은 의도적으로 본인이 쓸 수 있으므로 애플리케이션은 이 값으로 권한을 판단하지 말고 그룹 멤버십을 써야 합니다.

> **기존 볼륨은 업그레이드만으로 ACL이 바뀌지 않습니다.** ACL은 bootstrap 때만 기록되므로 standalone을 포함한 모든 기존 볼륨에서, `cn=config`가 복제되지 않으니 **모든 노드에** `cn=admin,cn=config`로 직접 교체해야 합니다. 교체하기 전까지 예전 권한이 그대로 남습니다.

먼저 `olcDatabase={1}mdb,cn=config`의 `olcAccess`를 조회합니다. `to attrs=pwdPolicySubentry`로 시작하는 규칙(0.2.0 이후)이 있으면 그 인덱스 `N`을 그대로 써서 교체합니다. `N`은 보통 `{2}`이고 `LDAP_ANONYMOUS_READ_BASE`를 쓰면 `{4}`, `prepare`/`dedicated` 복제 신원이면 하나 더 밀리며 운영자가 앞에 넣은 규칙에 따라서도 달라지므로 조회 결과의 인덱스를 씁니다.

```ldif
dn: olcDatabase={1}mdb,cn=config
changetype: modify
delete: olcAccess
olcAccess: {N}
-
add: olcAccess
olcAccess: {N}to attrs=pwdPolicySubentry,pwdReset,pwdStartTime,pwdEndTime,pwdAccountLockedTime,uidNumber,gidNumber,homeDirectory,loginShell,shadowMin,shadowMax,shadowWarning,shadowInactive,shadowExpire,shadowFlag,authzTo,authzFrom by self read by * break
```

그런 규칙이 없으면(0.1.x) 아무것도 지우지 말고 `to * by self write ...` catch-all 규칙 바로 앞에 같은 `add`만 합니다. 교체한 뒤에는 사용자가 이미 써 둔 값(특히 `modifiersName`이 본인인 POSIX·shadow 값)을 검토합니다. 저장된 `authzTo`/`authzFrom`은 규칙을 바꿔도 남으며, `prepare`/`dedicated` 복제 신원 노드는 그런 값이 하나라도 있으면 다음 기동에서 종료합니다. 검색·삭제·복구 명령은 저장소 `image/README.md`의 "Access control (ACL)"에 있습니다.

### 하드닝(opt-in, 기존 클라이언트를 깰 수 있음)

| 변수 | chart 값 | 동작 | 제약 |
|---|---|---|---|
| `LDAP_REQUIRE_TLS` | `ldap.hardening.requireTls` | `olcSecurity: ssf=128`로 평문 TCP bind·작업 거부, `olcLocalSSF: 128`로 `ldapi://`는 유지 | TLS 필요. peer 중 `ldaps://`가 아닌 것이 있으면 기동 거부. chart는 `metrics.enabled`와 함께 쓰면 렌더 실패(exporter가 loopback 평문으로 접속) |
| `LDAP_DISALLOW_ANON_BIND` | `ldap.hardening.disallowAnonBind` | `olcDisallows: bind_anon` | `ldap.anonymousReadBase`와 함께 쓸 수 없음. `ui.enabled`이고 `ui.ldap.userSearchFilter`가 비어 있지 않으면 렌더 실패 |
| `LDAP_REQUIRE_AUTHC` | `ldap.hardening.requireAuthc` | `olcRequires: authc` | 위와 같음 |

`disallowAnonBind`·`requireAuthc`는 SSSD, Keycloak federation, UI의 uid 로그인이 기대는 익명 uid→DN 조회를 막습니다. 이 클라이언트들을 bind DN 방식으로 옮기는 것은 운영자 몫입니다. `requireTls`를 켜고 `ui.ldap.url`을 평문 `ldap://`로 지정했다면 `ui.ldap.startTLS=true`(사설 CA면 `ui.ldap.tlsCACert`도)가 없을 때 chart가 렌더를 거부합니다.

### Overlay 모듈

| 변수 | 기본값 | chart 값 | 설명 |
|---|---|---|---|
| `LDAP_UNIQUE_ATTRIBUTES` | `uid,mail` | `ldap.uniqueAttributes` | `unique` overlay 대상. 빈 값이면 overlay 자체를 만들지 않음(bootstrap 전용) |
| `LDAP_PPM_ENABLED` / `LDAP_PPM_MIN_CLASSES` | `true` / `1` | `ldap.modules.ppmEnabled` / `ppmMinClasses` | 비밀번호 품질 검사(cracklib 없이 빌드). `0`-`4`, ASCII 문자군만 세므로 2 이상이면 한글만으로 된 암호는 거부됨. 이전 이미지로 내리기 전에는 `false`로 한 번 재기동 |
| `LDAP_DEREF_ENABLED` | `true` | `ldap.modules.derefEnabled` | 그룹 멤버 참조를 한 번의 검색으로 |
| `LDAP_CONSTRAINT_ENABLED` / `_MAIL_REGEX` | `true` / `^[^@[:space:]]+@[^@[:space:]]+$` | `ldap.modules.constraintEnabled` / `constraintMailRegex` | 형식이 틀린 `mail` 쓰기 거부. replication 갱신에는 적용되지 않음 |
| `LDAP_NESTGROUP_ENABLED` | `false` | `ldap.modules.nestgroupEnabled` | 중첩 그룹. `LDAP_NESTGROUP_BASE`, `LDAP_NESTGROUP_FLAGS`(기본 `member-filter memberof-filter`), `*-values` 플래그는 replication과 함께 거부 |
| `LDAP_DYNLIST_ENABLED` | `false` | `ldap.modules.dynlistEnabled` | 동적 그룹(`groupOfURLs`), `dyngroup` 스키마 로드. replication과 함께 거부 |
| `LDAP_SSSVLV_MAIN_ENABLED` | `false` | `ldap.modules.sssvlvMainEnabled` | 서버 측 정렬/VLV. `LDAP_SSSVLV_MAX`/`_MAX_KEYS`/`_MAX_PER_CONN` 기본 `10`/`5`/`5` |
| `LDAP_OTP_ENABLED` | `false` | `ldap.modules.otpEnabled` | TOTP overlay, 사용자별 등록 필요 |

### TLS와 mTLS

| 변수 | 기본값 | 설명 | chart 값 |
|---|---|---|---|
| `LDAP_TLS_ENABLED` | `false` | `ldaps:///` 리스너 | `tls.enabled` |
| `LDAP_TLS_CERT_FILE` / `_KEY_FILE` / `_CA_FILE` | 없음 | 인증서·키·CA 경로 | `tls.certFile` / `keyFile` / `caFile` |
| `LDAP_TLS_EC_NAME` | 미설정 | `olcTLSECName`. 기동 시 `openssl ecparam -list_curves`로 검증. 곡선 하나를 고정하면 X25519/P-256만 쓰는 클라이언트가 떨어질 수 있음 | `tls.ecName` |
| `LDAP_TLS_MUTUAL_AUTH` | `false` | 클라이언트 인증서 검증과 SASL `EXTERNAL`. `olcTLSVerifyClient: try`라 인증서를 요구하지는 않으며 비밀번호 bind도 계속 가능. TLS와 CA 파일 필요 | 없음 |
| `LDAP_TLS_AUTHZ_REGEXP` / `LDAP_TLS_AUTHZ_DN` | `^cn=([^,]+)$` / `uid=$1,<root DN>` | 인증서 subject DN을 디렉터리 DN으로 매핑하는 `olcAuthzRegexp` | 없음 |

chart에는 mTLS 설정 경로가 없습니다. 프로젝트 문서는 CA가 신뢰하지만 매핑되지 않은 인증서도 raw subject로 인증될 수 있으므로 CA 범위를 좁게 잡아야 한다고 경고합니다.

### Replication

| 변수 | 기본값 | 설명 | chart 값 |
|---|---|---|---|
| `LDAP_REPLICATION_ENABLED` | `false` | N-way multi-provider | `replication.enabled`(미설정이면 `replicaCount > 1`일 때 자동) |
| `LDAP_REPLICATION_PEERS` | replication 시 필수 | 자신을 포함한 모든 노드의 LDAP URL(쉼표 구분). 각 노드는 자기 `LDAP_SERVER_ID` 위치에 둠 | chart가 headless Service로 생성 |
| `LDAP_SERVER_ID` | 호스트 이름의 `-<N>` + 1 | `1`..`4095`. 호스트 이름이 `-<N>`로 끝나지 않으면 기동 거부 | StatefulSet ordinal |
| `LDAP_REPLICATION_BIND_DN` | 관리자 DN | peer bind 신원 | `replication.bindDN` |
| `LDAP_REPLICATION_PASSWORD` / `_FILE` | 관리자 비밀번호 | | `replication.existingSecret` / `existingSecretKey`(dedicated 전용) |
| `LDAP_REPLICATION_RETRY` | `5 10 30 +` | `olcSyncrepl retry=` | `replication.retry` |
| `LDAP_REPLICATION_INTERVAL` | `00:00:00:10` | `olcSyncrepl interval=` | `replication.interval` |
| `LDAP_REPLICATION_IDENTITY` | `admin` | `admin` / `prepare` / `dedicated`. [운영 및 백업/복구](/oss/ldapium/operations)의 "전용 복제 신원 전환" 참고 | `replication.identity` |
| `LDAP_REPLICATION_SESSIONLOG` | `0` | syncprov session log 크기(`olcSpSessionlog`). `0`은 없음, 그 외 `1`..`9999999`(앞자리 0 불가). 노드가 syncprov overlay를 **만들 때만** 쓰며 기존 값은 바꾸지 않음 | `replication.sessionlog`(기본 미설정) |
| `LDAP_REPLICATION_SESSIONLOG_PEER_CHECK` | `true` | `false`면 peer에게 묻지 않고 위 값을 씀(overlay 생성 때와 기동 시 `MIXED` 경고 모두). 모든 노드를 직접 확인한 뒤에만 | `replication.sessionlogPeerCheck`(기본 미설정) |
| `LDAP_REPLICATION_SESSIONLOG_WAIT` | `60` | overlay를 만들기 전 peer 응답을 기다리는 초. 넘기면 종료 | 없음 |
| `LDAP_BOOTSTRAP_HEALTH_SECONDS` | `3600` | peer를 기다렸던 serverID 1이 bootstrap·seed 중에도 health probe에 응답하는 시간(초) | 없음 |

`replication.clusterDomain`(기본 `cluster.local`)은 peer FQDN과 UI의 기본 `LDAP_URL`을 만드는 데 쓰입니다.

0.4.1의 복제 동작에서 설정할 때 알아야 할 것은 다음과 같습니다.

- **session log**: 0.3.3까지 만든 클러스터는 `olcSpSessionlog: 100`이라 내려갔던 provider가 변경을 영구히 놓칠 수 있습니다(#524). 새 클러스터는 session log를 만들지 않으며, 기존 multi-provider 클러스터는 **업그레이드 전에** [`replication-sessionlog.sh`](/oss/ldapium/operator-scripts)로 이전해야 합니다. 복제에 별도 bind DN/비밀번호를 `ldap://`로 쓰면 `replication.sessionlog: 0`을 명시해야 새 pod가 기동합니다. 세션 로그를 쓰면 따라잡는 중인 노드에서 한 삭제가 peer에 닿지 않을 수 있으므로(#557, 미해결) [제거](/oss/ldapium/upgrading)하십시오.
- **새 클러스터**: serverID 1은 모든 peer가 비어 있다고 확인될 때만 디렉터리를 만들고, 그 전에는 `WAITING` 상태로 bind를 거부합니다. 마지막 노드가 뜬 뒤에야 쓸 수 있습니다. 데이터가 어디에도 없는 새 클러스터인데 peer가 뜰 수 없을 때만 `touch /var/lib/openldap/run/confirm-new-cluster`로 한 번 확인합니다.
- **새로 만들거나 다시 만든 노드**: 전체 복사본을 받을 때까지 client와 peer에 닫혀 있고, 나열한 모든 peer가 응답해야 열립니다. `WAITING` 로그의 사유를 읽은 뒤에만 `confirm-first-sync`를 씁니다. 데이터를 오프라인으로 적재했다면 `echo done > .first-sync`로 표시합니다(`restore.sh`는 자동).
- 모든 `olcSyncrepl`에는 `keepalive=10:3:5`가 고정으로 붙습니다(설정 없음).
- **비밀번호의 큰따옴표**: 복제 신원이 `admin`(기본)이나 `prepare`일 때 관리자 또는 복제 비밀번호에 `"`가 있으면 복제 설정에 잘못 기록되어 노드가 복사본을 받지 못하거나 기동하지 않습니다(0.3.3도 동일). `dedicated`는 큰따옴표와 백슬래시를 거부합니다.
- 알려진 미해결 문제: 다른 노드에 쓰는 중에 노드를 재시작하면 항목이 조용히 사라지거나 삭제한 항목이 되살아날 수 있습니다(#545는 원인 하나만 0.4.1에서 수정, #536). 그 밖의 미해결 문제는 [문제 해결](/oss/ldapium/troubleshooting)에 있습니다. 재시작·업그레이드 전에 [업그레이드](/oss/ldapium/upgrading) 문서를 확인하십시오.

### 감사

| 변수 | 기본값 | chart 값 |
|---|---|---|
| `LDAP_AUDIT_ENABLED` / `LDAP_AUDIT_FILE` | `false` / `/dev/stdout` | `audit.enabled` / `audit.file` |
| `LDAP_ACCESSLOG_ENABLED` / `_OPS` / `_PURGE_DAYS` | `false` / `reads bind` / `30` | `audit.accessLog.enabled` / `ops` / `purgeDays` |

자세한 동작은 [감사 로그와 관측성](/oss/ldapium/audit-observability)에 있습니다.

## Helm chart 값 (서버 쪽)

위 표에 나온 `ldap.*`, `tls.*`, `replication.*`, `audit.*` 외의 chart 값입니다.

| 값 | 기본값 | 설명 |
|---|---|---|
| `replicaCount` | `1` | 1보다 크면 replication 자동 활성화 |
| `image.repository` / `tag` / `pullPolicy` | `ghcr.io/dasomel/ldapium` / `""` / `IfNotPresent` | 빈 tag는 chart 버전 |
| `imagePullSecrets`, `nameOverride`, `fullnameOverride` | 빈 값 | |
| `serviceAccount.create` / `name` / `annotations` | `true` / `""` / `{}` | `ui.enabled`일 때 UI ServiceAccount도 함께 제어 |
| `podAnnotations` / `podLabels` | `{}` | 서버 pod 전용 |
| `auth.adminPassword` / `existingSecret` / `existingSecretKey` | `""` / `""` / `admin-password` | 오프라인 렌더에는 둘 중 하나 필수 |
| `persistence.config.size` / `persistence.data.size` | `1Gi` / `2Gi` | `slapd.d`와 MDB 데이터 PVC. `storageClassName` `""`, `accessModes` `[ReadWriteOnce]` |
| `resources` | requests `100m`/`256Mi`, limits memory `256Mi` | CPU limit 없음 |
| `podSecurityContext` / `securityContext` | fsGroup `999`, uid/gid `999`, non-root, 모든 capability drop, read-only rootfs, `RuntimeDefault` seccomp | `/tmp`와 ldapi 실행 디렉터리는 emptyDir |
| `service.type` / `ldapPort` / `ldapsPort` | `ClusterIP` / `389` / `636` | `ldaps`는 `tls.enabled`일 때만 노출 |
| `pdb.enabled` / `minAvailable` | `true` / `1` | `replicaCount > 1`일 때만 렌더 |
| `topologySpreadConstraints` | `[]` | 비어 있고 `replicaCount > 1`이면 hostname 분산 기본값 주입 |
| `nodeSelector` / `tolerations` / `affinity` | 빈 값 | |
| `startupProbe` | period `5`, failure `60` | 세 probe 모두 ldapi 소켓의 `ldapwhoami`. replication에서 readiness는 첫 복사 중인 노드(모든 peer가 응답할 때)를 NotReady로 둠 |
| `livenessProbe` / `readinessProbe` | period `10`, timeout `5`, failure `3` | |
| `seed.enabled` / `seed.ldifs` | `false` / `{}` | 파일 이름→LDIF 맵을 ConfigMap으로 `LDAP_SEED_DIR`에 마운트. 프로젝트는 기본 샘플 데이터를 제공하지 않음 |
| `tests.enabled` / `write` / `timeoutSeconds` | `true` / `true` / `60` | `helm test` pod. `write=false`면 읽기 검사만. 시작할 때 Service와 모든 replica가 base DN에 응답할 때까지 `timeoutSeconds` 안에서 기다림 |
| `networkPolicy.enabled` | `false` | 아래 참고 |
| `networkPolicy.ingressFrom` | `[{podSelector: {}}]` | 389/636 허용 peer. 빈 목록은 allow-all이 되므로 렌더 실패 |
| `networkPolicy.monitoringNamespaceSelector` | `kubernetes.io/metadata.name: monitoring` | `metrics.enabled`일 때 9330 스크랩 허용 namespace |

**NetworkPolicy**: 켜면 서버 pod에 기본 거부 ingress가 적용되고 다음만 허용됩니다. `ingressFrom`(기본: 같은 namespace의 모든 pod)에서 389/636, chart 자신의 서버 pod(replication), `ui.enabled`일 때 UI pod, `backup.enabled`일 때 백업 pod, `replication.check.enabled`일 때 점검 pod(636), `metrics.enabled`일 때 모니터링 namespace에서 9330. egress는 제한하지 않으며, NetworkPolicy를 강제하지 않는 CNI에서는 효과가 없습니다. `ingressFrom`을 좁힐 때는 SSSD 게이트웨이나 Keycloak처럼 LDAP 클라이언트가 있는 namespace를 모두 넣어야 합니다.

### replication 점검 CronJob

| 값 | 기본값 | 설명 |
|---|---|---|
| `replication.check.enabled` | `false` | `replication.identity=dedicated`와 `replication.check.image.*`가 필요하며 없으면 렌더 실패 |
| `replication.check.schedule` | `*/30 * * * *` | |
| `replication.check.requireConverged` | `true` | 수렴 게이트. `false`면 경고만 |
| `replication.check.canary` | `false` | 실행마다 `cn=ridcheck-*` 항목 하나를 쓰고 복제 확인 후 삭제 |
| `replication.check.divergence.enabled` / `windowMinutes` / `graceSeconds` / `maxCandidates` | `false` / `45` / `5` / `500` | provider 간 상태 발산 감지(#434). `windowMinutes`는 스케줄 간격 + grace 이상 |
| `replication.check.image.repository` / `tag` | `""` / `""` | `python3`과 `ldapsearch`가 든 이미지. 서버 이미지에는 Python이 없음 |
| `replication.check.activeDeadlineSeconds` / `failedJobsHistoryLimit` | `600` / `3` | 실패 Job이 바로 정리되면 알림이 발생하지 않으므로 failed history 최소 1 |

이 CronJob은 관리자 Secret을 0400으로 마운트하므로 namespace의 RBAC를 좁혀야 합니다. 결과는 Job 종료 코드(0 통과, 1 결함, 2 증거 없음)와 pod 로그(개수와 고정 메시지만)로 확인합니다. 필요할 때 한 번 돌리려면 `kubectl create job --from=cronjob/<fullname>-replication-check manual-1`을 씁니다.

## chart가 렌더를 거부하는 조합

chart는 잘못된 조합을 설치 시점이 아니라 렌더 시점에 막습니다. 코드와 README에서 확인한 주요 조합은 다음과 같습니다.

- 오프라인 렌더(`helm template`, `--dry-run=client`, GitOps)에서 관리자 비밀번호나 `auth.existingSecret`, UI 세션 시크릿(`ui.session.secret` 또는 `existingSecret`)이 없음
- `ldap.hardening.requireTls`인데 `tls.enabled`가 꺼져 있거나 `metrics.enabled`가 켜져 있음
- `disallowAnonBind`/`requireAuthc`와 `ldap.anonymousReadBase`, 또는 UI uid 로그인 필터를 함께 사용
- replication에서 `ldap.lastBind.enabled`(허용 플래그 없이), `ldap.modules.dynlistEnabled`
- `networkPolicy.ingressFrom: []`
- `replication.check.enabled`인데 `replication.identity`가 `dedicated`가 아님
- `ui.metrics.enabled`인데 `ui.metrics.networkPolicy.from`이 비어 있거나 `ui.metrics.port`가 `8080`
- `ui.basePath` 형식 오류 또는 ingress 경로가 그 prefix로 시작하지 않음
- `ui.machineAuth.write.enabled`인데 `ui.machineAuth.enabled`, `ui.idempotency.enabled`, `ui.replicaCount=1` 중 하나라도 충족하지 않음
- replication과 `metrics.enabled`, `tls.enabled`를 함께 쓸 때 `tls.caFile`이 개인 키를 가리킴

저장소의 `values.schema.json`도 렌더 시점에 값 형식을 검사합니다(예: `ldap.limits.pagedTotal`의 `1.5`, `0`, 음수 거부).
