---
title: 업그레이드
description: ldapium 릴리스 간 업그레이드 절차. 사전 점검, helm upgrade와 확인, 롤백과 다운그레이드 규칙, Compose·에어갭 경로, 0.1.x → 0.2.0을 비롯한 릴리스별 조치 사항.
project: ldapium
path: ldapium/upgrading
order: 1712
lastModified: 2026-12-21
---

# 업그레이드

> 기준 버전: ldapium v0.3.3 (2026-12-15 릴리스, OpenLDAP 2.6.16) · 2026-12-21 확인

저장소의 [docs/upgrading.md](https://github.com/dasomel/ldapium/blob/v0.3.3/docs/upgrading.md)를 바탕으로 업그레이드 절차와 릴리스별 조치를 정리했습니다. 원문은 v0.3.3 릴리스에 함께 들어갔습니다. 기준 문서는 chart README의 Upgrades 절이며, 둘이 다르면 chart README를 따릅니다. `<ns>`는 namespace, `<release>`는 Helm 릴리스 이름, `<fullname>`은 리소스 접두사(기본 `<release>-ldapium`), `<new>`는 올릴 버전입니다.

## 버전 번호 읽는 법

- **git 태그 `vX.Y.Z` 하나가 chart와 이미지 두 개를 같은 번호로 냅니다.** `image.tag`와 `ui.image.tag`는 비워 두면 chart 버전을 따르므로 chart를 올리면 두 이미지도 함께 올라갑니다.
- **`appVersion`은 서버 이미지에 컴파일된 OpenLDAP 버전입니다**(chart 0.3.3에서 `2.6.16`). 이미지 태그로 쓰이지 않습니다.
- 0.x 동안은 minor 릴리스에서도 호환이 깨질 수 있고, 그럴 때는 CHANGELOG가 밝힙니다.

## 업그레이드 전 점검

`.github/workflows/upgrade-e2e.yml`이 관문으로 돌리는 순서 그대로입니다.

1. **백업을 받고 검증합니다.** 롤백으로 부족할 때 기댈 곳은 이것뿐입니다.

   ```bash
   kubectl -n <ns> create job --from=cronjob/<fullname>-backup pre-upgrade-backup
   kubectl -n <ns> wait --for=condition=complete job/pre-upgrade-backup --timeout=10m
   kubectl -n <ns> logs job/pre-upgrade-backup | grep 'verified both dumps against it'
   ```

   CronJob은 `backup.enabled=true`일 때만 있습니다. 없으면 `scripts/backup.sh` 후 `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256`이 `backup integrity verified`를 출력하는지 봅니다. 백업은 클러스터 밖에 둡니다.

2. **적용 전에 렌더링해 기대한 이미지 태그를 확인합니다.**

   ```bash
   helm upgrade <release> oci://ghcr.io/dasomel/charts/ldapium --version <new> \
     -n <ns> -f values.yaml --dry-run=client
   ```

   `cannot generate the admin password in an offline render`로 멈추면 자격 증명을 명시하거나 `--dry-run=server`를 씁니다.

3. **저장소 checkout에서 올린다면 `./scripts/check-versions.sh`.** chart 버전, 기본 이미지 태그, `docker-compose.yml`, `appVersion`이 어긋나면 실패합니다.
4. **사이에 낀 릴리스의 조치 사항을 모두 읽습니다**(아래 표).
5. **롤백 대상을 확인합니다.** `helm history <release> -n <ns>`로 보고, 실패하면 번호 없이 `helm rollback <release>`로 직전 revision에 돌아갑니다.

## Helm 업그레이드

```bash
helm upgrade <release> oci://ghcr.io/dasomel/charts/ldapium --version <new> \
  -n <ns> -f values.yaml
kubectl -n <ns> rollout status statefulset/<fullname>
helm test <release> -n <ns> --logs
```

- **`--reuse-values` 대신 전체 values 파일을 넘깁니다.** 설치 후 추가된 chart 키가 기본값이 아니라 빈 값으로 들어갑니다. 백업 CronJob에 `RECORD_TO_DIRECTORY=`가 비어 들어가 기능이 조용히 꺼진 사례가 있습니다.
- **`backup.enabled=true`면 `--wait` 대신 StatefulSet을 기다립니다.** `WaitForFirstConsumer` 스토리지 클래스에서는 CronJob이 처음 돌기 전까지 백업 PVC가 `Pending`이라 `--wait`가 타임아웃까지 멈춥니다.
- **중단 시간.** `replicaCount > 1`이면 PodDisruptionBudget 아래에서 pod를 하나씩 바꾸므로 쓰기 가능한 endpoint가 계속 남습니다. replica 하나면 재시작 한 번만큼 멈추니 작업 시간을 잡습니다.
- **검증 범위.** 2.6.x 안의 패치 업그레이드와 같은 OpenLDAP에서의 chart 상향은 매 CI에서 제자리로 확인합니다. 2.5.x → 2.6.x 같은 메이저 이동은 검증하지 않으니 복원으로 다룹니다. 살아 있는 `cn=config`가 참조하는 overlay·모듈을 빼면 slapd가 뜨지 못해 롤아웃이 멈춥니다.
- **따라오지 않는 설정.** TLS, size·time limit, 비밀번호 해시, unique 속성, password policy, `LDAP_DB_MAX_SIZE`, 감사·accesslog, 익명 읽기 base는 첫 bootstrap 때만 기록되므로 기존 볼륨에서 값을 바꿔도 소용없습니다. hardening과 ppm 같은 모듈 설정은 기동마다 맞춰집니다([설정 레퍼런스](/oss/ldapium/configuration)).

## Docker Compose

`docker-compose.yml`은 `OPENLDAP_IMAGE`와 `UI_IMAGE`로 이미지를 고정합니다(`.env`에서 덮어쓰기, `.env.example` 참고). 백업을 검증한 뒤 두 변수를 새 버전으로 바꾸고 `docker compose pull`, `docker compose up -d`를 실행합니다. named volume `ldap-config`, `ldap-data`는 그대로 남습니다. 릴리스별 조치는 chart 값 대신 해당 환경 변수로 똑같이 적용합니다.

## 에어갭

새 버전 번들을 만들어 같은 스크립트로 올립니다([에어갭 배포 가이드](/oss/ldapium/air-gap)).

```bash
scripts/offline-install.sh --bundle ./bundle-<new> --verify-only
scripts/offline-install.sh --bundle ./bundle-<new> --release <release> \
  --namespace <ns> --upgrade ...
```

직전 revision의 이미지가 노드에 남아 있으므로 롤백에도 네트워크가 필요 없습니다.

## 롤백과 다운그레이드

**실패한 업그레이드 되돌리기.** `helm rollback <release> -n <ns>`가 마지막 배포 revision으로 돌려놓습니다. 기본 `OrderedReady`에서는 잘못된 템플릿으로 뜬 pod를 StatefulSet이 계속 기다려 `helm rollback --wait`가 시간 초과가 나므로, 그 pod를 지워 다시 만들게 합니다. 명령은 [문제 해결](/oss/ldapium/troubleshooting)의 Helm 절에 있습니다. CI가 검증하는 롤백은 직전 revision으로의 복귀까지입니다.

**옛 릴리스로 내리기는 복원입니다.** 이미지 다운그레이드는 검증되지 않았습니다. 새 slapd가 쓴 데이터를 옛 slapd가 읽는다는 보장이 없고, 옛 이미지는 새 이미지가 `cn=config`에 쓴 속성을 무시하지 않습니다. 태그를 되돌리지 말고 업그레이드 전 백업을 복원합니다. 다음 두 경우는 **새** 이미지에서 먼저 한 단계를 거칩니다.

- **ppm과 opt-in 모듈.** `ldap.modules.ppmEnabled`(기본 `true`, `LDAP_PPM_ENABLED`)는 모듈 경로를 `cn=config`에 씁니다. 모듈이 없는 이미지는 `lt_dlopen ... file not found`로 crash loop에 빠지므로, `ppmEnabled`와 모든 opt-in 모듈(`LDAP_NESTGROUP_ENABLED` 등)을 `false`로 두고 새 이미지로 한 번 재시작한 뒤 내립니다.
- **`ldap.limits.pagedTotal`**(`LDAP_PAGED_TOTAL_LIMIT`, 0.2.0 추가)이 쓴 `olcLimits` 규칙은 옛 이미지가 지우지 않습니다. `off`로 한 번 재시작한 뒤 내립니다.

복원 절차(빈 볼륨에 오프라인 `slapadd`, 복제 설치는 한 노드만 복원)는 [운영 및 백업/복구](/oss/ldapium/operations)에 있습니다. `replication.identity=dedicated`면 복원 후 `scripts/replication-identity.sh reconcile`로 복제 자격 증명을 맞춥니다.

## 릴리스별 조치 사항

조치가 필요하거나 기존 동작이 깨지는 변경만 적었습니다. "없음"은 CHANGELOG가 버전만 올리면 된다고 밝힌 경우입니다.

| 구간 | 조치 | 비고 |
|---|---|---|
| 0.1.0 → 0.1.1 | 없음 | 동작·설정 변경 없음 |
| 0.1.x → 0.2.0 | **있음** | 호환이 깨지는 릴리스. 아래 참고 |
| 0.2.0 → 0.2.1 | 없음 | 동작·설정 변경 없음 |
| 0.2.1 → 0.3.0 | 없음 | syncrepl `retry_diff` 패치, `replication.check.divergence.enabled` opt-in |
| 0.3.0 → 0.3.1 | 없음 | `ui.basePath` opt-in |
| 0.3.1 → 0.3.2 | 없음 | OpenLDAP 2.6.15 → 2.6.16 |
| 0.3.2 → 0.3.3 | 없음 | 보안·유지보수 릴리스, `appVersion` `2.6.16` 그대로 |

### 0.1.x → 0.2.0

**서버와 디렉터리**

- **accesslog 연산.** accesslog가 켜져 있고 `LDAP_ACCESSLOG_OPS`에 `extended`나 `all`이 있으면 기동을 거부합니다(#398, Password Modify 때 slapd 중단). 올리기 전에 `audit.accessLog.ops`를 `writes reads bind`로 바꿉니다.
- **password policy ACL(#399, #400)은 bootstrap 전용.** 새 설치는 사용자가 자기 `pwdPolicySubentry`, `pwdReset`, `pwdStartTime`, `pwdEndTime`, `pwdAccountLockedTime`을 쓰지 못하게 합니다. 기존 볼륨은 노드마다 `ldapmodify`로 규칙을 직접 넣어야 하고(image/README.md의 Access control 절), 그 뒤 이 속성을 스스로 쓰던 사용자는 Insufficient access(50)를 받습니다.
- **config 볼륨만 남은 노드**는 모든 모드에서 기동을 거부합니다(#387). data·config PVC를 둘 다 지우면 peer에서 다시 채워집니다.
- **새 opt-in 설정**: `ldap.limits.pagedTotal`, `replication.identity`(기본 `admin`이면 변화 없음).
- **새 경고.** admin 복제 모드에서 `LDAP_REPLICATION_PASSWORD`가 관리자 비밀번호와 다르면 `WARNING:`을 남깁니다. peer가 rc 49로 거부해 복제가 멈춘 상태이니 변수를 지우거나 `LDAP_REPLICATION_BIND_DN`을 전용 계정으로 둡니다.

**웹 UI와 HTTP API**

- **Origin 검사.** `Origin`이 붙은 상태 변경 `/api` 요청(로그인·로그아웃 포함)은 서버 자신의 origin이 아니면 403 `origin_mismatch`입니다. `Origin`이 없는 curl·스크립트는 영향이 없으니, 라이브러리가 `Origin`을 붙인다면 빼야 합니다. 프록시는 `Host`를 보존하고 `X-Forwarded-Proto`를 넘겨야 하며, 끄는 스위치는 없습니다.
- **`UI_TRUSTED_PROXIES`에 CIDR 목록을 주면** 그 범위만 신뢰합니다. 사설망 등의 암묵적 신뢰가 사라졌으니 프록시 CIDR을 모두 적습니다(`private`, `none`은 그대로).
- **Users·Groups 목록**은 cursor로 넘기고, 검색은 서버 쪽에서 사용자 `uid`/`cn`/`mail`/`displayName`, 그룹 `cn`/`description`만 봅니다. 전체 건수는 표시하지 않습니다.
- **백업 API.** `states[kind].status`에 `cancelled`가 생겼고, 409 `backup_busy`에 `active_job_id`·`active_kind`가 붙으며, 시작·취소 기록 실패는 503 `persistence_unavailable`, `backup_started` 로그는 `actor_fp`를 씁니다. 클라이언트와 로그 파서를 고칩니다.
- **공개 포트의 `GET /metrics`는 404.** 메트릭은 opt-in `METRICS_ADDR`(chart `ui.metrics.enabled`)에서만 나옵니다. 켜면 UI pod를 ingress default-deny로 만드는 NetworkPolicy가 붙고(HTTP 포트는 `ui.networkPolicy.httpFrom`으로 좁히지 않는 한 열림), `ui.metrics.networkPolicy.from`은 비울 수 없습니다.

**머신 bearer 인증(쓰는 경우만)**

- **모든 노드에서 `W_data`·`W_lock` ACL 조각을 다시 적용합니다.** machine-write-account.md 7절대로 이전 조각부터 걷어내는데, 이전 `W_data`는 규칙이 8개라 `K=8`로 지웁니다. `scripts/check-machine-write-acl.sh`는 이전 조각을 불일치로 보고합니다.
- **v2c 규칙을 넣으면** 머신 `deleteUser`·modrdn은 `W_data`로 만든 항목에만 닿고 나머지는 403 `forbidden`입니다.
- **머신 `setPassword`(v2c)는 opt-in**(`MACHINE_WRITE_CRED_ENABLED`)이며 `LDAP_PASSWORD_MIN_LENGTH>=12`가 전제입니다. 개요는 [머신 bearer 인증](/oss/ldapium/machine-auth)에 있습니다.

### 0.2.1 → 0.3.0 이후

- **0.3.0**: multi-provider 데이터 유실 경쟁을 고치는 syncrepl `retry_diff` 패치가 들어가(#432, #434) 바이너리가 upstream과 다르고, `appVersion`은 `2.6.15` 그대로입니다. `replication.check.divergence.enabled`는 점검 CronJob(`replication.check.enabled`, `replication.identity=dedicated` 필요)이 있어야 동작합니다.
- **0.3.1**: `ui.basePath`(`UI_BASE_PATH`)를 켜면 프록시가 접두사를 지우지 않고 넘겨야 하고, SSO redirect URI에 접두사를 넣어야 하며, 쿠키도 접두사 범위로 바뀝니다.
- **0.3.2**: CI가 매번 검증하는 2.6.x 패치 이동입니다. #398 accesslog 문제는 2.6.16에도 남아 `extended`/`all`은 계속 거부됩니다.
- **0.3.3**: 설정 변경 없이 이미지와 chart 버전만 올리면 됩니다. UI 백엔드와 exporter를 Go `1.27.5`(`ui/backend`는 `go 1.26.12`)와 `golang.org/x/net` v0.64.0으로 빌드해, UI 백엔드에서 도달 가능한 표준 라이브러리 취약점 다섯 건을 고쳤습니다. 서버 이미지를 직접 빌드한다면 새 빌드 인자 `APPLY_RETRY_DIFF_PATCH`(기본 `true`)가 0.3.0의 `retry_diff` 패치 적용 여부를 정합니다. 기본값을 그대로 두면 이전과 같습니다.
