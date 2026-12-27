---
title: 운영 스크립트와 make 타깃
description: make 타깃, 자격 증명·백업·복원 스크립트 옵션, 전용 복제 신원 명령, 복제 점검, LDIF 마이그레이션 dry-run, 벤치마크와 저장소 점검 스크립트 정리.
project: ldapium
path: ldapium/operator-scripts
order: 1710
lastModified: 2026-12-28
---

# 운영 스크립트와 make 타깃

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

저장소의 `Makefile`과 `scripts/`에 있는 도구 중 운영자와 사용자를 위한 것을 정리했습니다. CI 전용 헬퍼(예: `e2e-ldaps-probe.sh`)와 테스트 픽스처는 뺐습니다. 모든 스크립트는 비밀번호를 명령줄 인자로 받지 않고 파일이나 환경 변수에서 읽는 것을 원칙으로 합니다.

## make 타깃

`make` 또는 `make help`가 목록을 보여 줍니다.

| 타깃 | 동작 |
|---|---|
| `local-init` | `.env`가 없으면 `LDAP_ROOT_DN=dc=example,dc=org`, 생성된 관리자 비밀번호(24바이트 base64), 세션 시크릿(48바이트 base64)으로 만듦(umask 077). 있으면 그대로 둠 |
| `local-up` / `local-down` / `local-logs` | Compose 기동(`--build -d`) / 중지(볼륨 유지) / `ldap`, `ui` 로그 추적 |
| `local-credentials` | `get-credentials.sh --local` |
| `frontend-dev` | Vite 개발 서버 `http://127.0.0.1:5173`(먼저 `local-up` 필요) |
| `k8s-credentials` | `get-credentials.sh`(`KUBE_NAMESPACE`, `KUBE_RELEASE` 지원) |
| `k8s-ui-forward` | 배포된 UI Service를 `127.0.0.1:8080`으로 port-forward |
| `k8s-audit-export` | `export-audit-log.sh` 결과를 stdout으로 |
| `ldap-replication-load` | 로컬 데모 3노드에 선택적 JMeter 읽기 부하(`JMETER_PROPERTIES`, `LDAP_LOAD_THREADS`, `LDAP_LOAD_LOOPS`) |
| `bench-profile` | 대규모 벤치마크 프로필(`BENCH_ENTRIES` 기본 1000000, `BENCH_OUT` 기본 `.omc/bench-results`, `BENCH_IMAGE` 기본 `ldapium:e2e`). `make check`에 포함되지 않음 |
| `check` | CI와 같은 순서로 lint·빌드·테스트·chart lint·버전/모듈/라이선스 점검(레지스트리 점검 제외) |
| `licenses` | `THIRD-PARTY-LICENSES.md` 재생성 |
| `sbom` | 로컬 이미지의 SPDX·CycloneDX SBOM을 `./sbom`에 생성(`syft` 필요) |

## 자격 증명

`scripts/get-credentials.sh`는 실행 중인 StatefulSet이 실제로 참조하는 `secretKeyRef`를 따라가므로, chart가 만든 Secret이든 `auth.existingSecret`이든 맞게 찾습니다.

| 옵션 | 동작 |
|---|---|
| `--local` | 실행 중인 compose 컨테이너에서 읽음. 서비스가 안 떠 있으면 `.env` 사용, 컨테이너를 읽을 수 없으면 `--allow-env` 없이는 실패 |
| `-n`, `-r` | namespace, release |
| `--password-only` | 개행 없이 비밀번호만(명령 치환용) |
| `--key NAME` | `LDAP_ADMIN_PASSWORD`(기본) 또는 `SESSION_SECRET` |
| `--ui-service` | 배포된 UI의 `<namespace>/<service>`만 출력 |

```bash
ldapwhoami -x -D cn=admin,dc=example,dc=org -y <(./scripts/get-credentials.sh --password-only)
```

0.4.0부터 `export-audit-log.sh`, `bench-replication.sh`, `detect-config-drift.sh`, `scripts/dev/keycloak-local.sh`는 LDAP 비밀번호를 `-w` 인자가 아니라 stdin으로 전달합니다. `export-audit-log.sh`는 `kubectl exec -i`를 쓰고, `detect-config-drift.sh`는 `sh -c` 없이 `kubectl exec -i`를 씁니다.

개발용 로컬 Keycloak 도우미(`scripts/dev/keycloak-local.sh`)는 `up`을 실행할 때마다 `cn=keycloak-svc`에 새 무작위 비밀번호를 주고(`openssl` 필요), 비밀번호는 `kcadm.sh`에 stdin 요청 본문으로 보냅니다. 예전의 고정 비밀번호로 만든 계정은 다시 `up`하면 교체되며, 다시 실행하지 않을 디렉터리라면 그 항목을 삭제합니다. 도우미가 만들지 않은 같은 DN의 항목이 있으면 중단합니다.

## 백업·복원 스크립트 옵션

`scripts/backup.sh -b ROOT_DN [options]`

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `-H`, `--url` | `LDAP_URL` 또는 `ldap://localhost:389` | |
| `-D`, `--admin-dn` | `cn=admin,<root DN>` | |
| `--config-admin-dn` | `cn=admin,cn=config` | `cn=config` dump용 |
| `--password-file` / `--password-env` | `LDAP_ADMIN_PASSWORD` | |
| `-o`, `--output-dir` | `./ldap-backups` | 출력 디렉터리 |
| `-r`, `--retention-days` | `7` | 이보다 오래된 백업 정리 |
| `--no-config` | | `cn=config` dump 생략 |
| `--no-record` | | `cn=backup,ou=operations,<root DN>`에 성공 기록을 남기지 않음(기록 실패는 경고만 하고 백업은 성공으로 처리) |

`scripts/restore.sh --backup-dir DIR [--manifest FILE] --target-config DIR --target-data DIR --confirm-offline [--force-empty]`는 LDAP에 접속하거나 slapd를 띄우지 않고, 대상이 오프라인임을 `--confirm-offline`으로 확인해야 실행됩니다. 비ASCII DN의 Base64 인코딩을 보존하며, 지원하지 않는 인코딩 경로는 대상을 비우기 전에 거부합니다. `scripts/verify-backup.sh MANIFEST.sha256`은 manifest와 파일을 대조합니다. 절차는 [운영 및 백업/복구](/oss/ldapium/operations)에 있습니다.

0.4.0부터 `backup.sh`와 `export-incident-evidence.sh`는 `--password-file`을 쓰거나 비밀번호가 필요 없을 때도 `umask 077`로 출력을 만들고, chart의 백업 CronJob도 소유자 전용 파일을 만듭니다. 검증·전송·복원은 같은 사용자(CronJob 파일은 uid 999)나 root로 실행합니다. 다른 uid로 돌리던 복사 작업은 확인해야 합니다. 이미 있는 파일의 권한은 그대로이므로 보관 중인 이전 출력에는 `chmod -R go-rwx`를 한 번 실행합니다. `restore.sh`는 복원한 데이터를 완료 상태(`.first-sync`)로 표시합니다.

## session log 이전 (`scripts/replication-sessionlog.sh`)

0.3.3까지 만든 multi-provider 클러스터의 syncprov session log를 제거하는 명령입니다(#524). `cn=config`만 쓰므로 업그레이드 전 실행 중인 release에 대해, `v0.4.0` 또는 `v0.4.1` checkout에서 실행합니다. Python 3와 `kubectl`, `docker`, OpenLDAP client 도구 중 대상에 맞는 것이 필요합니다. single-replica는 해당하지 않습니다.

| 하위 명령 | 동작 |
|---|---|
| `status` | 노드별 session log 설정. 섞여 있으면 `MIXED` 경고 |
| `check` | 모든 노드의 모든 항목(`entryCSN`과 사용자 속성)을 비교. 속성 이름만 출력하고 값은 출력하지 않음 |
| `disable` | 모든 노드가 떠 있고 동일할 때만 serverID가 낮은 노드부터 `olcSpSessionlog` 제거, 시험 항목 하나를 쓰고 지운 뒤 다시 비교. 다시 실행해도 안전 |

대상은 `-r <release>`(`-n`), `--statefulset`, `--container`(노드마다 반복), `--uri`(노드마다 반복) 중 하나를 고릅니다. 비밀번호는 노드 컨테이너 환경에서 읽거나 `--admin-password-file` 값을 stdin으로 넘기며 인자 목록에 나타나지 않습니다. `--uri`에는 `--admin-password-file`이 필수이고 `ldap://`는 `--allow-cleartext`가 있어야 합니다. `cn=config` 관리자 비밀번호가 다르면 `--config-password-file`을 씁니다.

```bash
scripts/replication-sessionlog.sh status -n <ns> -r <release>
scripts/replication-sessionlog.sh check  -n <ns> -r <release>
scripts/replication-sessionlog.sh disable -n <ns> -r <release>
```

`check`와 `disable` 중에는 쓰기를 멈추고 먼저 백업합니다. 데이터는 자동으로 고치지 않습니다. 중간에 멈추면 아무것도 재시작하지 말고 [업그레이드](/oss/ldapium/upgrading) 절차를 따르십시오.

## 전용 복제 신원 (`scripts/replication-identity.sh`)

`replication.identity=dedicated`로 옮기기 위한 운영자 명령입니다. 상태는 저장하지 않고 매번 디렉터리에서 다시 계산합니다.

| 하위 명령 | 동작 |
|---|---|
| `ensure --base DN --admin-password-file F --out F` | `cn=replication-policy,<base>`와 `cn=replicator,<base>`를 일반 복제 쓰기로 한 번 만들고, 생성한 자격 증명을 새 0600 파일로 넘김. 이미 있거나 rootDN과 겹치면 거부 |
| `reconcile ... --current-password-file F` | 복원 뒤 신원 항목의 자격 증명을 현재 값으로 맞추고 TLS bind로 확인. 신원이나 정책 항목이 없으면 만들지 않고 실패 |
| `rotate ... --new-password-file F --peer URI...` | 롤링 자격 증명 회전(R0-R4). 모든 노드의 consumer가 새 자격 증명을 갖기 전까지 종료 코드 3으로 대기를 알리고, 다시 실행하면 이어서 진행 |
| `rollback-admin ... --peer URI...` | 관리자 복제로 되돌리기 전 게이트 |
| `retire ... --yes` | 신원 항목 제거 |

공통 옵션은 `--uri`(기본 `ldaps://localhost:636`), `--admin-dn`, `--root-dn`(반복), `--config-dir`(기본 `/etc/openldap/slapd.d`)입니다. `--peer`에는 클러스터의 모든 노드를 나열합니다.

`scripts/check-replication-identity.sh`는 같은 점검의 단독 실행판입니다. `--uri`, `--base`, `--admin-password-file`, `--ca-file`이 필수이고, 데이터 비교에는 `--identity-password-file`, `--configuration-only`·`--dedicated`에는 `--config-password-file`이 더 필요합니다. 다른 노드는 `--peer`로 추가하며, `--require-converged`, `--dedicated`, `--configuration-only`, `--canary`, `--divergence`(`--divergence-window-minutes` 45, `--divergence-grace-seconds` 5, `--divergence-max-candidates` 500), `--container`를 받습니다. 관리자 시야와 전용 신원 시야의 stable-CSN 데이터를 비교하고, 신원 설정 조건과 consumer 자격 증명 fingerprint를 확인합니다.

## 마이그레이션 dry-run (`scripts/migration-dryrun.sh`)

```bash
scripts/migration-dryrun.sh external.ldif --base-dn dc=example,dc=org \
  [--image ldapium:e2e] [--unique-attributes uid,mail] -o report.json
```

외부 LDIF를 ldapium 이미지의 일회용 컨테이너 안에서 `slapadd -u`(쓰기를 남기지 않는 dry-run)로 검증하고, 결정적인 JSON 정합성 보고서를 만듭니다. objectClass, 알 수 없는 속성, `unique` overlay 충돌, structural objectClass 요구, base DN 경계를 분석하고, SCIM 브리지나 IdP 동기화 도구가 만든 LDIF에는 `ldapium-attribute-mapping-schema-version` 호환성 검사를 합니다. LDIF는 bind mount 대신 `docker cp`로 넣고 컨테이너는 uid 999로 실행합니다. 종료 코드는 0 깨끗함, 1 발견 사항 있음, 2 오류입니다. 단계별 이전 절차(평가 → 적재 → Keycloak 재구성 → 전환 → 롤백)는 저장소의 `docs/migration.md`에 있습니다.

## 감사·drift·증거 스크립트

| 스크립트 | 설명 |
|---|---|
| `export-audit-log.sh` | auditlog·accesslog·복제 진단 통합 NDJSON |
| `verify-audit-chain.py` | `--chain` export의 해시 체인 검증 |
| `ship-audit-log.sh` | NDJSON을 HTTPS 수신 지점으로 배치 전송 |
| `detect-config-drift.sh` | `cn=config` baseline 비교 |
| `detect-entry-drift.sh` | 항목 데이터 baseline 비교 |
| `export-incident-evidence.sh` | 장애 증거 번들 |
| `machine-revocation.sh` | 머신 토큰 폐기 항목 관리 |
| `check-machine-write-acl.sh` | 머신 쓰기 ACL 순서 점검(읽기 전용) |

0.4.0에서 달라진 점:

- `export-audit-log.sh`는 로그나 accesslog에 UTF-8이 아닌 바이트가 있어도 기록을 잃지 않습니다(macOS에서는 중간에 중단됐음). 그 바이트는 `\udc80`-`\udcff`로 나오므로 소비자는 lone surrogate를 받아들이거나 치환해야 합니다.
- 감사 export 파서는 base64 문자 밖의 문자가 든 값을 디코딩하지 않고 거부합니다. 정상 입력의 출력은 같습니다.
- `detect-config-drift.sh`와 `export-incident-evidence.sh`는 복제 비밀번호에 큰따옴표가 있으면 일부가, ASCII가 아니면 전체가 출력에 남을 수 있었습니다. **새 baseline을 만들고 예전 baseline은 삭제**하며, 이전 버전이 만든 증거 번들은 공유하기 전에 확인합니다.

옵션과 출력은 [감사 로그와 관측성](/oss/ldapium/audit-observability), [머신 bearer 인증](/oss/ldapium/machine-auth)에 있습니다.

## 벤치마크

| 스크립트 | 측정 |
|---|---|
| `bench-load.sh` | 실제 bootstrap된 `cn=config`에 합성 LDIF를 오프라인 `slapadd`로 적재하는 시간 |
| `bench-search.sh` | `bench-load.sh`가 만든 볼륨에서 검색 처리량과 지연 분포 |
| `bench-replication.sh` | 현재 Kubernetes context에 `replicaCount=3`으로 chart를 설치해 쓰기 처리량과 복제 수렴 측정 |
| `bench-lifecycle.sh` | N개 신원이 적재된 컨테이너에 대한 joiner/mover/leaver 작업 부하 |
| `bench-profile.sh` | 생성 → 적재 → 검색 → 단일 연결 쓰기 지연을 한 번에 실행해 JSON·Markdown 보고서 생성 |
| `bench-ldap-replication-load.sh` | 로컬 3노드 데모에 대한 JMeter 읽기 부하 |

측정 결과(1M/10M 프로필, 30M 이상 추정, SLO 판정 기준)는 저장소의 `docs/scale-benchmarks.md`와 `scripts/bench-results/`에 있습니다. 결과는 작성자의 로컬 VM 기준이므로 자신의 하드웨어에서 다시 측정해야 합니다.

## 저장소·공급망 점검

| 스크립트 | 설명 |
|---|---|
| `check-versions.sh` | release 버전(chart `version`, 기본 이미지 태그, compose 이미지)과 OpenLDAP 버전(chart `appVersion`, Dockerfile `OPENLDAP_VERSION`)이 각각 일치하는지 확인 |
| `check-modules.sh` | Dockerfile이 빌드하는 모듈, bootstrap LDIF가 로드하는 모듈, UI 배포 메타데이터의 일치 확인 |
| `check-base-images.sh` | 모든 `FROM`이 digest로 고정되고 그 digest가 배포하는 모든 아키텍처를 담은 manifest list인지 확인 |
| `verify-chart-schema.sh` | chart의 조건부 경로별 프로필을 렌더해 kubeconform으로 Kubernetes 1.32.0과 1.37.4 스키마 검증(`KUBERNETES_VERSIONS`로 목록 변경) |
| `licenses.sh [--check]` | 서드파티 라이선스 목록 재생성 또는 최신 여부·허용 목록 검사 |
| `govulncheck.sh` | Go 취약점 검사 |
| `bundle-go-modules.sh` | `ui/backend`의 Go module cache를 tarball로 묶어 폐쇄망에서도 소스 빌드 가능하게 함 |
| `rollback-dependency.sh --to REF` | 의존성이 오염됐을 때 `go.mod`/`go.sum`을 지정한 git ref로 되돌림 |
| `upstream-its-watch.sh` | OpenLDAP ITS#10664의 업스트림 상태를 주 단위로 확인(#471) |
