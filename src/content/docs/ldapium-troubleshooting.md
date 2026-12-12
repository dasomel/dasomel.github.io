---
title: 문제 해결
description: 증상별 ldapium 장애 대응. 서버 기동 거부 메시지, TLS, 복제, 백업·복원, UI 로그인과 SSO, API 오류, 머신 bearer 인증, Helm, 에어갭 설치.
project: ldapium
path: ldapium/troubleshooting
order: 1711
lastModified: 2026-12-12
---

# 문제 해결

> 기준 버전: ldapium v0.3.2 (2026-11-13 릴리스, OpenLDAP 2.6.16) · 2026-12-12 확인

저장소의 [docs/troubleshooting.md](https://github.com/dasomel/ldapium/blob/main/docs/troubleshooting.md)를 증상 → 원인 → 조치 순으로 요약했습니다. 원문은 v0.3.2 이후 main에 추가된 문서라, 여기에는 v0.3.2에 실제로 있는 메시지와 설정만 옮겼습니다. `<ns>`는 namespace, `<release>`는 Helm 릴리스 이름, `<fullname>`은 리소스 접두사(기본 `<release>-ldapium`)입니다.

## 먼저 확인할 것

```bash
kubectl -n <ns> get pods -l app.kubernetes.io/name=ldapium -o wide
kubectl -n <ns> logs <fullname>-0 -c openldap --previous   # crash loop의 종료 이유
kubectl -n <ns> logs deploy/<fullname>-ui -c ui              # UI 기동 거부와 요청 로그
helm test <release> --namespace <ns> --logs                  # 디렉터리 종단 점검
```

- 이미지의 기동 거부는 slapd를 띄우기 전에 `[entrypoint] ERROR: <이유>`를 찍고 종료 코드 1로 끝납니다.
- `helm test`는 임시 항목 쓰기·삭제, `memberof`·`unique` overlay 로드, 모든 pod로의 복제 도달을 확인합니다. 실패한 test pod는 로그를 보라고 남겨 둡니다.
- 이슈에 첨부할 상태 스냅샷은 `scripts/export-incident-evidence.sh`로 만듭니다.

## 서버 기동 거부

entrypoint는 볼륨을 건드리기 전에 환경 변수를 모두 검증하므로, 잘못된 설정은 대개 `ERROR:` 한 줄과 crash loop로 드러납니다. 변수 설명은 [설정 레퍼런스](/oss/ldapium/configuration)에 있습니다.

| 로그(요약) | 원인 | 조치 |
|---|---|---|
| `LDAP_ADMIN_DN must sit under LDAP_ROOT_DN ... escape the commas` | `helm --set`이 DN을 쉼표에서 쪼갬 | 쉼표를 `\,`로 escape하거나 values 파일 사용 |
| `LDAP_REPLICATION_ENABLED requires an explicit shared LDAP_ADMIN_PASSWORD` | 복제인데 관리자 비밀번호 미지정 | 모든 노드에 같은 비밀번호 지정 |
| `existing LDAP configuration requires its original admin password` | 기존 config 볼륨에 비밀번호 없음 | 원래 비밀번호 지정 |
| `LDAP_ACCESSLOG_OPS contains extended or all` | Password Modify 시 accesslog가 slapd를 중단시킴(#398) | `writes reads bind` 사용 |
| `LDAP_SERVER_ID (N) exceeds the number of entries in LDAP_REPLICATION_PEERS (M)` | serverID는 peer 목록에서 자기 위치 | 자신을 포함한 전체 노드를 ordinal 순으로 나열 |
| `... is non-empty but unmarked` | 수동 복원 중 bootstrap 마커가 지워짐 | chart README 복원 절차대로 마커 재생성 |
| `the configuration volume (...) is kept but the database directory ... is missing` | data 볼륨만 사라짐(#387) | 그 ordinal의 data·config PVC를 **둘 다** 삭제 후 peer에서 재동기화, 단독이면 복원 |

`ERROR:` 없이 나타나는 경우도 있습니다.

- **기존 볼륨에서 설정이 먹지 않음.** TLS, `LDAP_SIZE_LIMIT`, `LDAP_PASSWORD_HASH`, password policy, `LDAP_DB_MAX_SIZE`, 감사·accesslog 설정은 bootstrap 때만 기록됩니다. 이후에는 `cn=config`를 직접 고쳐야 합니다.
- **구버전 이미지로 롤백 후 `lt_dlopen(/usr/lib/openldap/ppm.so) failed`.** 신버전 이미지에서 `ldap.modules.ppmEnabled=false`(opt-in 모듈도 모두 끔)로 한 번 재시작한 뒤 롤백하거나 백업을 복원합니다.
- **쓰기가 실패하기 시작함.** `LDAPiumMDBUsageHigh`가 map 크기 80%에서 울립니다. `ldap.dbMaxSize`는 재시작해야 늘어납니다.

## TLS

- **handshake 실패.** 검증이 엄격(`LDAPTLS_REQCERT=demand`)해 알 수 없는 CA, 만료, 인증서에 없는 이름은 평문으로 낮아지지 않고 거부됩니다. Service 이름과 headless 이름(`*.<fullname>-headless.<ns>.svc.<clusterDomain>`)이 모두 있어야 합니다. `openssl x509 -in tls.crt -noout -subject -ext subjectAltName -dates`로 확인합니다.
- **기존 설치에 `tls.enabled=true`를 줬는데 변화 없음.** TLS 설정도 bootstrap 전용입니다. 새 볼륨으로 시작하거나 `olcTLS*`를 직접 고칩니다.
- **갱신한 인증서가 반영되지 않음.** slapd는 기동 시에만 키를 읽으므로 `rollout restart`가 필요합니다. CA를 한 번에 바꾸면 복제가 끊기니 [운영 및 백업/복구](/oss/ldapium/operations)의 2단계 교체를 따릅니다.
- **`ldap.hardening.requireTls`로 렌더 거부.** TLS를 먼저 켜야 하고, `metrics.enabled`와는 함께 쓸 수 없습니다(exporter가 평문 `ldap://127.0.0.1:389`로 붙음).
- **인증서 만료 알림이 없음.** `LDAPiumTLSCertificateExpiringSoon`은 `tlsCertificateExpirationExpr`을 지정해야 렌더됩니다.

## 복제

- **consumer가 `rc 49`로 조용히 멈춤.** 기본 admin 신원에서 복제 비밀번호가 관리자 비밀번호와 다를 때입니다. `WARNING: LDAP_REPLICATION_PASSWORD differs from the admin password ...`가 남지만 기동은 합니다. `dedicated` 신원이면 `cn=replicator` 비밀번호와 Secret이 어긋난 경우로, `scripts/replication-identity.sh reconcile`을 씁니다.
- **`LDAPiumReplicationLag`(30초) / `LDAPiumContextCSNDivergence`(300초).** TLS 불일치, DNS, 디스크, 시계, 네트워크 분할을 의심합니다. 노드마다 `ldapsearch -b <root DN> -s base contextCSN`을 비교하고, 원인을 고친 뒤 뒤처진 pod를 재시작합니다.
- **같은 항목이 provider마다 다른데 알림이 없음.** 같은 항목을 밀리초 차이로 두 provider에 쓰면 OpenLDAP 2.6.15/2.6.16 원본의 syncrepl 결함(ITS#10664)으로 한쪽에 잘못된 항목이 남을 수 있고, `contextCSN`은 같아 보입니다. v0.3.2 이미지는 이를 고치는 패치를 포함합니다. 로그의 `be_modify <dn> (122)`가 단서이며, 더 뒤의 `entryCSN`을 가진 쪽 기준으로 항목을 다시 써야 수렴합니다. 주기 감시는 `replication.check.divergence.enabled`입니다.
- **다른 노드에서 바꾼 비밀번호나 잠금이 되돌아감.** `ldap.lastBind.enabled`의 `pwdLastSuccess` 기록이 last-write-wins로 이길 수 있습니다. multi-provider에서는 끕니다.
- **복제 점검 CronJob이 렌더되지 않음.** `replication.identity=dedicated`와 `replication.check.image.repository`(python3 포함 파생 이미지)가 필요합니다. Job 종료 코드 1은 결함, 2는 판정 불가(노드 접근 불가 등)입니다.

## 백업과 복원

- **백업 확인.** 정상 Job 로그는 `wrote manifest-<ts>.sha256 and verified both dumps against it`으로 끝납니다. 파일은 `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256`으로 검증합니다. 즉시 실행은 `kubectl -n <ns> create job --from=cronjob/<fullname>-backup preflight-backup`입니다.
- **`LDAPiumBackupFailed`/`LDAPiumBackupStale`이 울리지 않음.** 두 규칙 모두 kube-state-metrics가 있어야 동작합니다.
- **새 chart의 백업 설정이 꺼져 있음.** `--reuse-values`는 새 키를 빈 값으로 보냅니다. 전체 values 파일로 업그레이드합니다.
- **복제 설치 복원이 되돌아감.** `-0`만 복원하면 다른 replica가 이깁니다. 0으로 줄이고 `-0` 외 PVC를 지운 뒤 `-0`만 복원·확인하고 늘립니다.
- **`scripts/restore.sh` 거부.** `--confirm-offline is required`는 slapd를 멈추고 옵션을 주라는 뜻이고, `target config/data is not empty`는 빈 디렉터리에 복원하라는 뜻입니다(`--force-empty`는 오프라인 확인 뒤에만). `backup manifest not found`면 `--backup-dir`나 `--manifest`를 확인합니다.

## UI 로그인과 SSO

- **UI가 기동하지 않음.** 로그가 거부한 변수를 알려 줍니다. 흔한 것은 32바이트 미만 `SESSION_SECRET`, 권한이 느슨한 비밀 파일 경로, 잘못된 `UI_BASE_PATH`입니다.
- **Ready인데 동작하지 않음.** readiness probe는 LDAP에 접속하지 않습니다. `GET /api/health/ldap`(200/503)로 확인합니다.
- **uid 로그인만 실패.** uid → DN 변환이 익명 검색이라 익명 접근을 막으면 실패합니다. 전체 DN으로 로그인하거나 익명 검색을 허용합니다.
- **여러 사용자가 동시에 429 `login_rate_limited`.** 제한이 IP 단위라, `UI_TRUSTED_PROXIES`에 없는 프록시 뒤에서는 모두가 한도를 나눠 씁니다.
- **저장 시 403 `origin_mismatch`.** 프록시가 `Host`를 보존하고 `X-Forwarded-Proto: https`를 보내야 합니다. 끄는 옵션은 없습니다.
- **`/login?sso_error=not_authorized`.** Keycloak 사용자에게 `SSO_ADMIN_ROLE`(기본 `ldap-admin`)이 없습니다. `directory_account_not_found`는 `preferred_username`이 LDAP `uid` 하나로 풀리지 않은 경우입니다.
- **`UI_BASE_PATH` 설정 후 404.** 프록시가 접두사를 제거하면 안 되고, IdP redirect URI에도 접두사를 넣습니다.

## API 오류와 머신 인증

`/api` 오류 봉투의 `requestId`로 UI 로그를 찾습니다. 412 `revision_conflict`는 다시 읽고 새 `etag`로 재시도, 422 `size_limit_exceeded`는 `q`로 좁히거나 `ldap.limits.pagedTotal` 설정, 409 `backup_busy`는 진행 중인 백업이 끝나길 기다립니다. 전체 코드는 [관리 UI와 HTTP API](/oss/ldapium/management-ui)에 있습니다.

머신 bearer 인증은 기본 꺼짐입니다([머신 bearer 인증](/oss/ldapium/machine-auth)). 켠 뒤 UI가 뜨지 않으면 대개 `UI_TRUSTED_PROXIES`가 기본값 `private`이거나 `MACHINE_OIDC_AUDIENCE`가 `account`인 경우입니다.

| 증상 | 원인과 조치 |
|---|---|
| 모든 호출이 401 `token_invalid` | audience mapper 누락, issuer URL 불일치(끝의 `/` 포함), `MACHINE_ALLOWED_CLIENTS` 누락. 감사 로그의 `reason` 확인 |
| 쓰기가 403 `scope_denied` | 머신 쓰기 스위치가 기본 꺼짐. 의도한 동작 |
| 503(`Retry-After`) | issuer의 JWKS/discovery 불통이나 머신 LDAP bind 실패. 쿠키 로그인은 영향 없음 |
| 비활성화한 클라이언트 토큰이 계속 통함 | 발급된 토큰은 만료까지 유효. `MACHINE_ALLOWED_CLIENTS`에서 빼고 모든 UI replica를 교체 |

## Helm과 에어갭

| 증상 | 조치 |
|---|---|
| `cannot generate the admin password in an offline render` | `helm template`, ArgoCD, `--dry-run=client`, 새 namespace에서는 `auth.existingSecret`이나 `auth.adminPassword` 지정 |
| `admin Secret not found on upgrade` | Secret을 복구하거나 **원래** 비밀번호 지정 |
| `backup.enabled=true`에서 `helm install --wait`가 멈춤 | 백업 PVC가 첫 실행 전까지 `Pending`. StatefulSet `rollout status`로 대기 |
| 다른 릴리스 이름으로 재설치 후 비밀번호 불일치 | 남은 Secret은 이전 릴리스 것. 원래 비밀번호 지정 |

**실패한 업그레이드 후 `helm rollback --wait`가 시간 초과**되면, `OrderedReady` 때문에 잘못된 이미지로 뜬 pod를 지워 줘야 합니다.

```bash
helm rollback <release> -n <ns> --timeout 5m
kubectl -n <ns> delete pod <잘못된-이미지로-남은-pod> --wait=false
kubectl -n <ns> rollout status statefulset/<fullname> --timeout=5m
```

에어갭에서는 `scripts/offline-install.sh --verify-only`가 실패한 번들을 설치하지 말고, 설치 후 이미지 오류가 나면 런타임 도구(`ctr -n k8s.io images import` 등)로 archive를 로드합니다. `imagePullPolicy=Never`라 pull로 넘어가지 않습니다. 자세한 절차는 [에어갭 배포 가이드](/oss/ldapium/air-gap)에 있습니다.
