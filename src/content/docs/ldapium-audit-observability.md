---
title: 감사 로그와 관측성
description: auditlog·accesslog 감사, 통합 NDJSON export와 해시 체인 검증, SIEM 전송, Prometheus exporter와 알림 규칙·Grafana 대시보드, cn=config·항목 drift 감지, 장애 증거 번들.
project: ldapium
path: ldapium/audit-observability
order: 1709
lastModified: 2026-12-28
---

# 감사 로그와 관측성

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

ldapium의 감사·관측 기능은 모두 기본으로 꺼져 있습니다. 기록이 쌓이면 로그와 디스크 사용량이 실제로 늘어나므로, 감사를 읽지 않는 디렉터리가 그 비용을 치르지 않게 하려는 선택입니다. 이 문서는 `charts/ldapium/README.md`의 Audit·Observability 절과 `docs/audit-event-schema.md`, `docs/incident-evidence.md`를 바탕으로 합니다.

## 감사 로그

### 쓰기: auditlog

`audit.enabled=true`(이미지 `LDAP_AUDIT_ENABLED`)는 `auditlog` overlay를 켭니다. add, modify, modrdn, delete마다 bind한 신원, 출발 주소, 연결 번호가 담긴 LDIF 기록이 남습니다.

```text
# modify 1787326667 dc=example,dc=org cn=admin,dc=example,dc=org IP=10.244.0.7:51220 conn=1001
dn: uid=alice,ou=people,dc=example,dc=org
changetype: modify
replace: sn
sn: Audited
```

기록은 기본으로 `/dev/stdout`(`audit.file`)에 남아 컨테이너 로그 수집기가 보관·회전·전송을 맡습니다. overlay에는 회전 기능이 없고, data PVC는 `ReadWriteOnce`이며 emptyDir은 pod와 함께 사라지므로 파일로 바꿀 때는 회전 방안을 먼저 정해야 합니다.

### 읽기와 bind: accesslog

`audit.accessLog.enabled=true`(이미지 `LDAP_ACCESSLOG_ENABLED`)는 `cn=accesslog`라는 두 번째 mdb 데이터베이스를 data PVC에 만들고 검색과 bind를 기록합니다. 실패한 bind도 기록합니다(`olcAccessLogSuccess: FALSE`).

| 값 | 기본값 | 설명 |
|---|---|---|
| `audit.accessLog.ops` | 이미지 `reads bind`, `ui.enabled`면 `writes reads bind` | `extended`나 `all`을 넣으면 이미지가 기동을 거부함(OpenLDAP 2.6.15/2.6.16 accesslog가 첫 Password Modify에서 slapd를 중단시키는 문제, #398) |
| `audit.accessLog.purgeDays` | `30` | overlay가 1시간 주기로 오래된 기록을 정리 |

`cn=accesslog`는 `cn=admin,cn=accesslog`만 읽을 수 있습니다. 관리 UI의 History 화면에서 쓰려면 [관리 UI와 HTTP API](/oss/ldapium/management-ui)의 ACL 안내대로 읽기 권한을 추가합니다.

```bash
ldapsearch -x -D cn=admin,cn=accesslog -y <password-file> -b cn=accesslog \
  "(objectClass=auditBind)" reqStart reqDN reqResult
```

### 통합 export (`scripts/export-audit-log.sh`)

auditlog(모든 pod의 컨테이너 로그), accesslog(모든 pod에 LDAP bind), replication이 버린 CSN 진단 줄을 정규화한 NDJSON 한 줄씩으로 내보냅니다. replication 환경에서는 각 provider가 자신이 처리한 이벤트만 갖고 있으므로 StatefulSet의 모든 pod를 순회합니다.

```bash
./scripts/export-audit-log.sh -n <namespace> -r <release>
make k8s-audit-export KUBE_NAMESPACE=<namespace>
```

| 옵션 | 동작 |
|---|---|
| `-n`, `-r` | namespace, release(한 namespace에 설치가 여럿일 때만) |
| `--writes-only` / `--reads-only` | auditlog와 replication 진단만 / accesslog만(꺼진 pod는 경고 후 건너뜀) |
| `--legacy` | 공통 envelope 없이 #24 이전의 평탄한 형식 |
| `--chain` | 기록마다 SHA-256 `prevHash`·`hash`를 붙여 변조를 검출 가능하게 함 |

각 기록은 `schemaVersion`, `seq`, `time`(RFC3339 UTC), `actor`, `target`, `op`, `result`, `objectId`, `correlationId`, `privileged` envelope를 갖고, 원본 필드는 `raw` 아래에 남습니다. 검색 필터와 변경 속성 목록 중 민감한 값은 가리거나 정리합니다. `replication-conflict-raw`는 진짜 같은 항목 충돌과 N-way 중계에 따른 무해한 중복이 섞인 원본 진단이므로, 한 줄을 곧 데이터 손실로 해석하면 안 됩니다.

로그와 디렉터리의 UTF-8이 아닌 바이트는 `\udcNN`(`\udc80`-`\udcff`)로 기록되며, 잘 구성된 Unicode만 받는 파서는 그 줄을 거부할 수 있습니다. `--chain`을 쓰면 치환하기 전에 해시를 검증합니다. 또 `auditlog`와 `replication-conflict-raw` 기록은 slapd의 debug 텍스트(일부는 client가 만든 값)와 같은 컨테이너 로그에서 읽으므로, export는 위조된 줄에 대한 증명이 아닙니다. 중요한 기록은 디렉터리나 독립된 출처로 확인합니다(`accesslog` 기록은 `cn=accesslog`에서 읽음).

### 체인 검증과 SIEM 전송

```bash
./scripts/export-audit-log.sh --chain > audit.ndjson
python3 scripts/verify-audit-chain.py audit.ndjson [--expected-head <hash>]
./scripts/ship-audit-log.sh -f audit.ndjson --sink-url https://siem.example/ingest --token-file /etc/siem/token
```

- `verify-audit-chain.py`: 파일 또는 stdin을 읽어 체인을 검증하고, `--manifest-line`(기본 `export-audit-log:v1`)을 genesis로, `--expected-head`로 마지막 해시를 대조합니다.
- `ship-audit-log.sh`: NDJSON을 HTTPS 수신 지점으로 배치 전송합니다. 최소 한 번 전달, 커서 파일로 멱등 재전송(`--cursor-file`, 기본 `.audit-ship-cursor.json`), `X-Ldapium-Batch-Id` 헤더, 지수 backoff 재시도(`--max-retries` 3, `--initial-backoff` 0.5, `--max-backoff` 10, `--backoff-factor` 2), dead-letter 파일(`.audit-dead-letter.ndjson`)을 지원합니다. `--batch-size` 기본은 50이고, 평문 HTTP는 `--allow-insecure-http`가 있어야 합니다. 수신 지점은 `SIEM_SINK_URL` 또는 `AUDIT_SINK_URL` 환경 변수로도 줄 수 있습니다.
- 실시간 상시 전송 데몬은 제공하지 않으며 플랫폼 로그 forwarder의 몫으로 남겨 두었습니다.

UI backend도 로그인 결과마다 구조화된 `auth` 이벤트 줄과, 머신 요청마다 `event=machine_access` 줄을 남깁니다.

## 지표와 알림

### 활성화

`metrics.enabled=true`는 서버 pod에 exporter sidecar(포트 9330)를 추가합니다. sidecar는 서버 이미지를 그대로 쓰며 `cn=monitoring,cn=Monitor`로 loopback `ldap://`에 bind하므로 `ldap.hardening.requireTls`와 함께 쓸 수 없습니다. 0.4.0부터 서버 이미지는 `openldap_exporter` v2.9.32(이전 v2.9.18)를 담고 있습니다. replication에서 `ldaps://` peer는 `tls.caFile`로 검증합니다(설정하면 그 CA만, 비우면 이미지의 공개 root만 신뢰). sidecar는 CA 파일만 받고 `tls.key`는 받지 않으며, peer 인증서에는 SAN이 있어야 합니다(CN만으로는 거부). 이전에는 사설 CA면 peer에 접속하지 못해 replication 지표와 알림에 데이터가 없었습니다. CA를 바꾸면 pod를 재시작합니다. Prometheus Operator가 있으면 다음을 켤 수 있습니다.

| 값 | 생성물 |
|---|---|
| `metrics.serviceMonitor.enabled` | ServiceMonitor(`interval` `30s`, `scrapeTimeout` `10s`) |
| `metrics.prometheusRule.enabled` | PrometheusRule |
| `metrics.grafanaDashboard.enabled` | `grafana_dashboard: "1"` 라벨이 붙은 ConfigMap("LDAPium Overview": 스크랩, replication delta, Monitor 카운터, MDB 페이지 패널) |
| `metrics.resources` | sidecar 리소스 |

`metrics` 블록은 chart의 `values.yaml`에 기본값이 없고 `charts/ldapium/examples/metrics-values.yaml`에 동작하는 예시가 있습니다. 알림 임계값 일부는 템플릿에 기본값이 없으므로 이 예시 파일을 출발점으로 쓰는 편이 안전합니다.

```yaml
metrics:
  enabled: true
  serviceMonitor: { enabled: true, interval: 30s, scrapeTimeout: 10s }
  prometheusRule:
    enabled: true
    replicationLagThreshold: 30
    replicationLagFor: 5m
    replicationDivergenceThreshold: 300
    replicationDivergenceFor: 5m
    replicationPeerMissingFor: 15m
    replicationPeerUnreachableFor: 10m
    exporterDownFor: 5m
    connectionSaturationPercent: 80
    backupMaxAgeSeconds: 93600
    backupFailureFor: 5m
    tlsCertificateExpirationExpr: ""
    tlsExpiryWarningSeconds: 2592000
  grafanaDashboard: { enabled: true }
```

### 노출 지표

| 지표 | 의미 |
|---|---|
| `up{service=<fullname>-metrics}` | exporter 응답 여부 |
| `openldap_monitor_counter_object{dn="cn=Current,cn=Connections,cn=Monitor"}` | 현재 연결 수 |
| `openldap_monitor_counter_object{dn="cn=Max File Descriptors,cn=Connections,cn=Monitor"}` | 연결 상한 |
| `openldap_replication_delta{replica=...}` | 이 provider와 peer의 contextCSN 차이(초) |
| `openldap_pages_used` / `openldap_pages_max` | MDB 페이지 사용량과 map 크기 |
| `kube_job_status_failed` / `kube_job_status_completion_time` | 백업·점검 Job 결과(kube-state-metrics 제공, chart 밖) |

### 알림 규칙

| 알림 | 조건 | 렌더 조건 |
|---|---|---|
| `LDAPiumExporterDown` | `exporterDownFor`(기본 5m) 동안 스크랩 없음 | 항상 |
| `LDAPiumReplicationLag` | peer가 `replicationLagThreshold`초 넘게 뒤처진 상태가 `replicationLagFor` 지속 | 항상 |
| `LDAPiumContextCSNDivergence` | contextCSN 차이 절댓값이 `replicationDivergenceThreshold`(기본 300) 초과가 `replicationDivergenceFor` 지속 | 항상 |
| `LDAPiumReplicationPeerMissing` | provider에 자기 `contextCSN`이 있는데 설정된 peer의 replication delta가 `replicationPeerMissingFor`(기본 15m) 동안 없음(critical) | replication, serverID 1-9 |
| `LDAPiumReplicationPeerUnreachable` | exporter의 접속·bind 실패가 `replicationPeerUnreachableFor`(기본 10m) 지속(critical) | replication |
| `LDAPiumConnectionSaturation` | 연결이 fd 상한의 `connectionSaturationPercent`% 초과, 10분 지속 | 항상 |
| `LDAPiumMDBUsageHigh` | MDB 페이지 80% 초과, 15분 지속 | 항상 |
| `LDAPiumBackupFailed` | 백업 Job 실패가 `backupFailureFor` 지속 | `backup.enabled` |
| `LDAPiumBackupStale` | 마지막 성공 백업이 `backupMaxAgeSeconds`보다 오래됨, 10분 지속 | `backup.enabled` |
| `LDAPiumReplicationCheckFailed` | 최신 replication 점검 Job 실패가 `replicationCheckFailureFor`(기본 5m) 지속 | `replication.check.enabled` |
| `LDAPiumTLSCertificateExpiringSoon` | 만료까지 `tlsExpiryWarningSeconds` 미만 | `tlsCertificateExpirationExpr` 지정 시 |

- 두 replication peer 알림은 지연·발산 알림이 못 보는 경우를 덮습니다. 한 번도 받지 못한 peer는 exporter에 series가 없고, 네트워크 분할에서는 마지막 delta가 남습니다. `PeerMissing`은 `service`·`pod` target label(Prometheus Operator가 추가)이 필요하고, 한 번 읽은 뒤 지워지거나 응답을 멈춘 peer는 exporter가 재시작할 때까지 잡지 못합니다. `PeerUnreachable`은 상대 서버 이름을 알려 주지 않으므로 알림의 `pod`에서 peer를 하나씩 시험합니다. `serviceMonitor.interval`은 60s 이하로 두고, 다른 replica의 rolling restart가 약 7분을 넘으면 hold 시간을 늘립니다. 연결을 받고 멈춘 peer는 다루지 않습니다.
- 백업·점검 알림은 kube-state-metrics가 없는 클러스터에서는 발생하지 않습니다.
- 인증서 만료 지표는 내장되어 있지 않으므로 cert-manager 같은 컨트롤러의 지표를 PromQL로 지정해야 하며, 비워 두면 만료 알림이 없습니다.
- `LDAPiumMDBUsageHigh`가 뜨면 `ldap.dbMaxSize`(map 크기)는 slapd 실행 중에 늘릴 수 없으므로 재시작 계획을 먼저 세웁니다.
- 저장소의 `tests/prometheus/alerts_test.yaml`이 chart에서 렌더한 규칙을 `promtool`로 검증하며, `scripts/render-alert-rules.sh`가 PrometheusRule을 일반 Prometheus 규칙 파일로 바꿉니다.
- 규칙, 대시보드, 대응표가 모두 저장소 파일로 제공되므로 폐쇄망에서도 외부에서 받아 올 것이 없습니다.

### UI 지표

관리 UI 프로세스 지표(`ldapium_ui_*`)는 서버 exporter와 별개입니다. `ui.metrics.enabled`로 켜며 [관리 UI와 HTTP API](/oss/ldapium/management-ui)의 "CORS와 /metrics"에 정리했습니다.

## Drift 감지

### cn=config

`cn=config`는 각 pod의 entrypoint가 bootstrap 때 한 번 렌더하므로, 이후의 변경은 운영자가 직접 `ldapmodify`한 경우뿐입니다. `scripts/detect-config-drift.sh`는 모든 pod의 `cn=config` 스냅샷을 baseline과 비교합니다.

```bash
./scripts/detect-config-drift.sh -n <namespace> -r <release> --baseline > baseline.ldif
./scripts/detect-config-drift.sh -n <namespace> -r <release> --check baseline.ldif
```

`--check`의 종료 코드가 신호입니다(0 변화 없음, 1 drift 또는 pod 접근 불가). bootstrap마다 달라지는 `entryUUID`, `entryCSN`, 생성·수정자/시각과 매번 새 salt로 해시되는 `olcRootPW`는 제외하고, `olcSyncrepl`의 `credentials=`는 고정 문자열로 가립니다. 0.4.0부터 비ASCII라 base64로 나온 `olcSyncrepl`도 디코딩해 가립니다. 이전 버전 baseline과 증거는 비밀번호 일부나 전체가 남아 있을 수 있으므로 새 baseline을 만들고 예전 것은 삭제합니다. 업그레이드 후 추가되는 `keepalive=10:3:5`도 drift로 한 번 보고됩니다. 한 baseline에 모든 pod가 들어가므로 형제 pod와 달라진 pod도 잡습니다.

### 항목 데이터

`scripts/detect-entry-drift.sh`는 하위 트리를 LDIF로 받아 운영 속성(`entryCSN`, `entryUUID`, `modifyTimestamp`, `modifiersName`, `createTimestamp`, `creatorsName`, `contextCSN`, `structuralObjectClass`)을 빼고, `userPassword`를 `<redacted>`로 바꾸고, 속성과 항목을 정렬해 baseline과 비교합니다.

```bash
./scripts/detect-entry-drift.sh -n <namespace> -r <release> --baseline-out baseline.ldif
./scripts/detect-entry-drift.sh -n <namespace> -r <release> --check baseline.ldif
```

종료 코드는 0 변화 없음, 1 drift, 2 오류입니다.

## 장애 증거 번들

`scripts/export-incident-evidence.sh`는 사람이나 오프라인/로컬 LLM 분석 도구가 쓰기 권한이나 별도 bind 없이 읽을 수 있는, 가려지고 결정적인 스냅샷을 만듭니다. ChatOps 봇, AI 서비스, 자동 조치 실행기는 제공하지 않으며 이 스크립트와 결과물이 경계의 전부입니다.

```bash
./scripts/export-incident-evidence.sh -b dc=example,dc=org \
  --password-env LDAP_ADMIN_PASSWORD -o ./incident-evidence [--tar]
```

| 파일 | 내용 |
|---|---|
| `manifest.json` | `schemaVersion`, `generatedAt`, 섹션별 sha256, findings |
| `health.json` | 익명 bind/ping 결과와 지연 |
| `monitor.json` | `cn=Monitor` 카운터 |
| `replication.json` | provider별 contextCSN, `olcSyncrepl` 유무, 최대 지연 |
| `config-drift.txt` | `detect-config-drift.sh` 결과 또는 baseline 없음 |
| `backup.json` | 마지막 `backup.sh` manifest의 시각과 나이 |
| `audit-tail.ndjson` | `export-audit-log.sh`의 마지막 N건(기본 200) |
| `tls.json` | 서버 인증서 subject, issuer, notAfter, 남은 일수 |

연결 옵션은 `backup.sh`와 같습니다(`-H`, `-D`, `-b`, `--password-file`/`--password-env`). 0.4.0부터 번들 파일은 `umask 077`로 만들어지고, 복제 데이터를 가리지 못하면 해당 섹션은 가리지 않은 채 내보내지 않고 `unavailable`로 표시됩니다. `audit-tail.ndjson`에는 위 export의 위조 줄 한계가 그대로 적용됩니다. 섹션마다 `--monitor-ldif`, `--replication-ldif`, `--audit-log-file`, `--cert-file`, `--backup-dir`, `--config-drift-baseline` 같은 오프라인 입력을 줄 수 있고, `--fixed-time`을 주면 반복 실행 결과가 바이트 단위로 같아집니다.

| finding | 조건 | 기본값 |
|---|---|---|
| `replication-lag` | provider 간 contextCSN 최대 차이 | 30초 |
| `tls-cert-expiry` | 인증서 남은 일수 | 30일 |
| `backup-stale` | 마지막 백업 manifest 나이 | 93600초 |
| `auth-failure-burst` | 창 안의 실패 bind 수 | 300초 안에 5건 |
