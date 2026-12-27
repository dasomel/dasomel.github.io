---
title: 운영 및 모니터링
description: 헬스 체크, 기본 알림 규칙과 Grafana 대시보드, API 한도 튜닝, HA 운영, 파일시스템별 장애 대응.
project: NFS Quota Agent
path: nfs-quota-agent/operations
order: 1304
lastModified: 2026-12-28
---

# 운영 및 모니터링

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

NFS Quota Agent를 운영할 때 보는 지표, 알림, 튜닝 포인트, 장애 대응 절차입니다. 메트릭 목록은 [기능 및 CRD 가이드](/oss/nfs-quota-agent/feature-guide)를 참고하세요.

## 헬스 체크

메트릭 서버(기본 `:9090`)가 세 엔드포인트를 제공하며, Helm chart는 이를 startup·liveness·readiness probe로 사용합니다.

| Endpoint | 용도 | 실패 조건 |
|---|---|---|
| `/metrics` | Prometheus scrape | — |
| `/health` | startup·liveness | 주기 sync의 heartbeat가 `--sync-interval`의 4배 넘게 멈춤(최초 sync가 끝날 때까지는 최소 5분 허용). heartbeat는 PV마다 갱신 |
| `/ready` | readiness | 파일시스템 미감지, quota 기능 사용 불가, limit이 강제되지 않음(HA active일 때), export 경로 접근 불가, 최초 sync 미완료, sync 3회 연속 실패 |

startup probe는 기본 약 5분(10s × 30회)의 여유를 두어 에이전트가 `/health`를 제공하기 시작할 때까지 기다립니다. 실패 사유는 응답 본문에 텍스트로 나옵니다.

`config.metricsAddr`를 비우면(`false`·`0`·`null` 포함) v0.7.1부터 메트릭 endpoint가 꺼집니다. `/ready`, probe 세 개(멈춘 에이전트가 재시작되지 않음), 사용량 표본, 사용량 Event도 함께 없어집니다. ServiceMonitor·PrometheusRule과는 함께 쓸 수 없어 렌더가 실패합니다.

## 알림과 대시보드

`metrics.prometheusRule.enabled=true`로 다음 기본 규칙이 배포됩니다.

| Alert | 조건 | 심각도 |
|---|---|---|
| `NFSQuotaUsageHigh` | `nfs_quota_used_percent > 90`, 5분 지속 | warning |
| `NFSQuotaUsageExceeded` | `nfs_quota_used_percent >= 100`, 5분 지속 | critical |
| `NFSQuotaAgentDown` | `absent(nfs_quota_agent_info) == 1`, 1분 지속 | critical |
| `NFSQuotaPVFailed` | `failed` PV가 있음(사유별), 동기화 2주기 또는 최소 300초 지속 | warning |
| `NFSQuotaLimitsNotEnforced` | `nfs_quota_agent_limits_enforced == 0`, 5분 지속 | critical |
| `NFSQuotaEnforcementUnknown` | active인데 강제 여부를 판정하지 못함, 2주기 또는 최소 300초 지속 | warning |
| `NFSQuotaSyncStale` | 마지막 full sync가 `syncInterval`의 10배보다 오래됨(또는 성공한 적 없음), 5분 지속 | warning |
| `NFSQuotaUsageSampleStale` | 사용량 표본이 같은 기준 이상 갱신되지 않음, 5분 지속 | warning |
| `NFSQuotaVerificationFailing` | 15분 안에 read-back 검증 실패 증가, 1분 지속 | warning |
| `NFSQuotaLimitsUnknown` | active에서 `nfs_quota_report_available == 0`, 15분 지속 | warning |

`NFSQuotaUsageHigh`·`NFSQuotaUsageExceeded`·`NFSQuotaAgentDown` 외의 일곱 개는 v0.7.1에서 추가됐으니 Alertmanager 라우팅을 확인합니다. 릴리스 노트는 새 알림 대부분이 실제 클러스터에서 발화하는 것까지는 검증하지 않았다고 밝힙니다. 동기화 관련 알림의 시간은 `config.syncInterval`에서 계산합니다. `1.5m`·`500ms`처럼 정수 h/m/s가 아닌 값은 렌더가 실패하므로 `90s`처럼 쓰거나 `metrics.prometheusRule.syncStaleSeconds`를 지정합니다. 같은 규칙 파일에는 claim namespace별 합계 recording rule(`namespace:nfs_quota_used_bytes:sum`, `namespace:nfs_quota_limit_bytes:sum`)도 있습니다.

reconcile 에러는 기본 규칙에 없으므로 필요하면 직접 추가합니다(저장소 기본 규칙 아님).

```yaml
groups:
- name: nfs-quota-agent-extra
  rules:
  - alert: NFSQuotaReconcileErrors
    expr: increase(nfs_quota_agent_reconcile_errors_total[15m]) > 0
    labels:
      severity: warning
```

`dashboard.enabled=true`이면 Grafana 대시보드 JSON을 담은 ConfigMap이 `grafana_dashboard: "1"` 라벨과 함께 배포되어, Grafana sidecar가 자동으로 가져갈 수 있습니다. ServiceMonitor는 `metrics.serviceMonitor.enabled`로 켭니다.

### 기본 대시보드 구성

대시보드 이름은 "NFS Quota Agent"(uid `nfs-quota-agent`)이고, Prometheus 데이터소스를 `DS_PROMETHEUS` 변수로 받습니다.

| 행 | 패널 |
|---|---|
| Overview & Health | 노드별 에이전트 상태, 초과 quota 수, 80% 초과 quota 수, 전체 디렉터리 수 |
| PV Quota Usage | PV별 사용량 대 limit, PV별 사용률, 사용량·limit·사용률 표 |
| Reconcile & Controller Health | 평균 reconcile 시간, reconcile 에러·검증 실패 비율, 큐 깊이, 재시도(사유별)와 평균 backoff |
| Policy & Host Storage | 사유별 StorageClass 바인딩 거부, NFS 서버 디스크 사용량 |

- 노드별 에이전트 상태 패널은 ServiceMonitor가 붙이는 `node` 라벨을 사용합니다. ServiceMonitor 없이 scrape하면 이 패널이 노드별로 나뉘지 않습니다.
- "Near-Limit" 패널은 대시보드 쿼리에서 80% 초과·100% 미만으로 셉니다. 메트릭 `nfs_quota_warning_count`(90% 기준)와 기준이 다르므로 두 값이 다를 수 있습니다.
- 재시도 사유 라벨은 `apply_error`, `verify_failed`, `policy_snapshot_pending`입니다.
- 컨테이너 이미지의 바이너리에는 버전이 주입되지 않아 `nfs_quota_agent_info{version}`이 `dev`로 나옵니다. 버전은 이미지 태그·digest로 확인합니다.

## 성능 튜닝

PV 수가 많거나 PV가 한꺼번에 생성되는 환경에서 볼 지점입니다.

- **Kubernetes API 한도**: v0.6.0부터 기본 QPS/Burst가 50/100입니다. 클라이언트 측 rate limit 대기가 병목이면 `--kube-api-qps`/`--kube-api-burst`(Helm `kubeAPI.qps`/`kubeAPI.burst`)로 조정합니다. API 서버 부하를 줄여야 하면 `5`/`10`으로 client-go 기본값에 맞출 수 있습니다.
- **단계별 소요 시간**: `nfs_quota_agent_reconcile_phase_duration_seconds{phase}`로 시간이 어디서 쓰이는지 봅니다. `lock_wait`가 크면 전역 lock 대기, `apply`는 quota 명령과 project 파일 쓰기, `verify`는 read-back, `status_update`는 PV annotation 갱신(API 한도 대기 포함)입니다.
- **큐 상태**: `nfs_quota_agent_reconcile_queue_depth`, `_retries_total{reason}`, `_backoff_seconds`로 재시도 누적을 확인합니다.
- **사용량 수집**(v0.7.1): 디스크·디렉터리 사용량은 scrape가 아니라 `--sync-interval`마다 백그라운드에서 수집합니다(`df`와 quota report, 디렉터리 읽기). 시작 후 첫 표본이 끝날 때까지 사용량 시리즈는 없으며, 표본 시각은 `nfs_quota_usage_sample_timestamp_seconds`로 확인합니다.
- **매핑 캐시**: `/etc/projects`·`/etc/projid`를 외부에서 수정했는데 반영되지 않는 의심이 들면 `NFS_QUOTA_DISABLE_MAPPING_CACHE=1`로 캐시를 끄고 비교합니다.

## HA(active/standby) 운영

NFS 서버를 active/standby로 운영할 때는 외부 HA 도구(Pacemaker 리소스 에이전트, DRBD promote/demote 훅 등)가 active 노드에만 표시 파일을 만들게 하고, 에이전트는 `ha.activeFile`로 그 경로를 지정합니다.

```yaml
ha:
  activeFile: /var/lib/nfs-quota-agent/ha-active   # 컨테이너 안 경로(state.path 아래)
```

- 경로는 **컨테이너 안 경로**여야 합니다. 호스트 경로를 적으면 파일을 찾지 못해 조용히 standby로만 동작합니다.
- 에이전트는 2초마다 파일을 확인하고, standby에서 active로 바뀌면 sync 주기를 기다리지 않고 바로 reconcile을 실행합니다.
- `nfs_quota_agent_ha_active`(1=active, 0=standby)로 상태를 확인합니다. HA를 설정하지 않으면 항상 1입니다.
- 에이전트는 fencing이나 데이터 복제를 하지 않습니다. split-brain 방지는 HA 계층의 책임입니다.

## 장애 대응

상태 사유·증상·알림별 정리는 [문제 해결](/oss/nfs-quota-agent/troubleshooting)을 참고하세요.

### 설치 후 Pod이 0개

`helm install`은 성공했는데 Pod이 없다면 대부분 Pod Security Admission이 privileged Pod을 거부한 경우이거나, `nodeSelector`에 맞는 노드가 없는 경우입니다. 거부 사유는 Pod이 아니라 DaemonSet 이벤트에 남습니다.

```bash
kubectl -n nfs-quota-agent describe daemonset nfs-quota-agent
kubectl -n nfs-quota-agent get events --field-selector reason=FailedCreate
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged
kubectl get nodes -l nfs-server=true
```

자세한 권한 요구는 [보안 및 릴리스 검증](/oss/nfs-quota-agent/security)을 참고하세요.

### quota가 적용되지 않음 (`nfs.io/quota-status=failed` 또는 값 없음)

`failed`라면 `nfs.io/quota-status-reason`부터 확인합니다(값의 의미는 [기능 및 CRD 가이드](/oss/nfs-quota-agent/feature-guide)).

```bash
kubectl -n nfs-quota-agent logs -l app.kubernetes.io/name=nfs-quota-agent
kubectl get pv -o jsonpath='{range .items[*]}{.metadata.name}: {.metadata.annotations.nfs\.io/quota-status}{"\n"}{end}'

# 서버에서 quota 상태 확인
xfs_quota -x -f -c 'state -p' /data          # XFS·ext4: "Enforcement: ON" 확인
quotaon -p /data; tune2fs -l /dev/sdb1 | grep -i project   # ext4
btrfs qgroup show -re /data                   # Btrfs
```

- provisioner 이름이 PV와 맞는지(`--provisioner-name`), static PV라면 `--process-all-nfs`가 켜져 있는지 확인합니다.
- PV 경로가 `--nfs-server-path` 아래인지, `--nfs-base-path`로 변환된 경로가 컨테이너에 존재하는지 확인합니다.
- 사유가 `UnsafePath`이면 PV를 export 안의 실제 디렉터리(심볼릭 링크·`..` 없음, export 전체 아님)로 바꿉니다. `PathOverlap`이면 볼륨마다 다른 볼륨을 포함하지 않는 디렉터리를 주고 `--nfs-server-path`를 확인합니다. 두 거부 모두 이전에 걸린 limit은 지우지 않습니다.
- 호스트와 설정은 읽기 전용 명령 `nfs-quota-agent doctor`(v0.7.1)로 점검할 수 있습니다. `--nfs-base-path`, `--nfs-server-path`, `--provisioner-name`, `--kubeconfig`를 에이전트와 같게 주며, 종료 코드는 실패 없음 `0`, 실패 있음 `1`, 사용법 오류 `2`입니다. `skipped`는 확인하지 못했다는 뜻입니다.
- 대시보드의 **Limit unknown**, CLI의 `unknown`, `nfs_quota_report_available 0`은 "quota 없음"이 아니라 limit을 읽지 못했다는 뜻입니다. 마운트 옵션(`prjquota`/qgroup), quota 도구와 권한(호스트에서는 root로 실행), mapping 파일 접근을 확인합니다. 이 동안 사용량 알림은 해당 볼륨에 발화하지 못하고 이력 표본도 남지 않습니다.
- `/ready` 응답 본문에서 실패 사유를 바로 확인할 수 있습니다.
- 로그에 "NFS path does not match server path prefix" 경고가 있으면 PV 경로가 `--nfs-server-path`로 시작하지 않아 basename fallback으로 처리된 것입니다. 서로 다른 PV가 같은 디렉터리로 매핑될 수 있으므로 `--nfs-server-path`를 고칩니다.
- 시작 로그의 "Inconsistent project identity files detected"는 `/etc/projects`와 `/etc/projid` 중 한쪽에만 있는 project ID가 있다는 뜻입니다. 에이전트는 자동으로 고치지 않으므로 두 파일을 직접 맞춥니다.

### 파일시스템별 확인 사항

- **XFS**: `prjquota` 없이 마운트되어 있으면 limit이 강제되지 않아 에이전트가 Ready가 되지 않습니다(`LimitsNotEnforced`). `remount`로는 켜지지 않으므로 에이전트를 먼저 내린 뒤 언마운트·재마운트합니다([설치 및 설정](/oss/nfs-quota-agent/getting-started)).
- **ext4**: `tune2fs -l`의 features에 `project`가 있어야 하고 `prjquota` 마운트가 필요합니다. 최소 커널에서는 `quota_tree`/`quota_v2` 모듈을 확인합니다. root 워크로드는 hard limit을 우회하므로 `root_squash`를 확인합니다.
- **Btrfs**: `btrfs quota enable`이 되어 있고 PV 디렉터리가 subvolume이어야 합니다.

### 검증 실패·축소 거부

- `QuotaVerificationFailed` Event 또는 `verification_failures_total` 증가: 적용 명령은 성공했지만 quota 도구가 보고한 값이 다릅니다. 서버의 quota 리포트와 `/etc/projects`·`/etc/projid` 내용을 비교합니다.
- `QuotaShrinkRejected`: 새 limit이 현재 사용량보다 작아 이전 limit이 유지된 상태입니다. 데이터를 줄이거나 limit을 다시 올리면 다음 reconcile에서 해소됩니다.
- `UsageAboveLimit`(v0.7.1): PV는 `applied`지만 디렉터리에 limit보다 많은 데이터가 이미 있습니다. limit을 적용할 때만 판정하므로 현재 상태는 사용량 메트릭이나 `status`로 확인합니다.

### 업그레이드 시 유의점

- chart와 이미지는 함께 올립니다.
- `helm upgrade`는 `crds/`의 `QuotaPolicy` CRD를 갱신하지 않습니다. v0.6.0에서 올 때는 CRD를 먼저 apply합니다. v0.7.0에서 v0.7.1로는 CRD의 필드 설명만 바뀌었습니다.
- DaemonSet은 노드 단위 RollingUpdate로 교체되며, 교체 중 해당 노드의 quota 적용은 잠시 멈춥니다. 이미 설정된 파일시스템 limit은 그대로 유지됩니다.

```bash
helm show crds oci://ghcr.io/dasomel/charts/nfs-quota-agent --version 0.7.1 | kubectl apply -f -
# values.yaml 그대로 넘겨 먼저 검증
helm upgrade nfs-quota-agent oci://ghcr.io/dasomel/charts/nfs-quota-agent \
  --version 0.7.1 --namespace nfs-quota-agent -f my-values.yaml --dry-run
```

#### v0.6.0에서 올 때

- 모든 NFS 서버 노드에서 limit 강제 여부를 먼저 확인합니다. 강제되지 않으면 업그레이드 후 Ready가 되지 않습니다.
- 다른 origin에서 오는 대시보드 쓰기 요청은 403입니다. UI 앞의 reverse proxy는 `Host` 헤더를 유지해야 합니다.

#### v0.7.0 → v0.7.1 확인 사항

v0.6.0에서 바로 올릴 때도 함께 확인합니다.

- **이력 백업**: `history.enabled=true`라면 되돌릴 가능성에 대비해 `history.json`(기본 `/var/lib/nfs-quota-agent/history.json`)을 백업합니다. 새 형식으로 다시 쓰이며 v0.7.0은 읽지 못해 빈 이력으로 시작합니다. 롤백은 릴리스에서 시험하지 않았습니다. 구버전을 이력과 함께 계속 쓰는 동안에는 `resources.limits.memory`를 `512Mi` 이상으로 둡니다([#355](https://github.com/dasomel/nfs-quota-agent/issues/355), v0.7.1에서 해결).
- **값 검증**: chart가 타입·duration·경로·주소·포트·enum을 검증합니다. `--set image.tag=306`(숫자)이나 on/off 키에 문자열 `"false"`를 준 값은 이제 거부되므로 `--dry-run`으로 먼저 확인하고 지목된 키를 고칩니다. 알 수 없는(오타) 키는 거부하지 않습니다.
- **`config.metricsAddr`**: 비어 있으면 이전에는 `:9090`이 계속 제공됐지만 이제 endpoint가 꺼집니다. 계속 scrape하려면 `config.metricsAddr=:9090`을 지정합니다.
- **경로 거부**: export를 벗어나거나 `..`·심볼릭 링크·디렉터리가 아닌 PV 경로는 `failed`(`UnsafePath`), 다른 볼륨을 포함하는 경로는 `failed`(`PathOverlap`)가 됩니다. 문자열 접두사만 같은 경로(`/data`에 대한 `/data-other/...`)는 마지막 요소로 매핑합니다. 업그레이드 후 `failed` PV를 확인합니다. 이전에 걸린 limit과 매핑은 남습니다. `-`로 시작하는 상대 `--nfs-base-path`도 거부됩니다.
- **`cleanup` 명령**: 이제 `/etc/projects`·`/etc/projid`를 읽으므로, 이전에는 chart 설치에서 아무것도 찾지 못하던 `--dry-run=false`가 실제로 limit을 지울 수 있습니다. 기본값인 dry-run 출력을 먼저 읽습니다([부가 기능 가이드](/oss/nfs-quota-agent/features)).
- **메트릭·알림**: 사용량 시리즈에 `pv`·`pvc`·`namespace` 라벨이 붙어 Prometheus에는 새 시리즈가 됩니다(이력이 끊기고 `for:` 타이머가 다시 시작). chart의 ServiceMonitor에서는 `namespace`가 claim의 namespace가 되므로 쿼리·대시보드·Alertmanager route를 확인합니다. `events.enabled=true`면 시작 후 `QuotaNearLimit`·`QuotaExceeded` Event가 주기당 최대 50개 나옵니다.
- **스크립트와 API**: 읽지 못한 limit은 `null` 또는 `unknown`이고, PV 목록을 읽지 못하면 `orphaned` 대신 `unknown`입니다. 볼륨 안의 하위 디렉터리는 `status`·`top`·`report`·대시보드·메트릭·이력의 행에서 빠집니다. 대시보드 API는 orphan 탐색·상태·정책 조회 실패에 500, 64 KiB를 넘는 `POST /api/orphans/cleanup` 본문에 413을 반환하고 응답을 압축합니다(cookie 로그인 proxy는 `Accept-Encoding`을 제거). CLI는 `--dry-run false` 같은 분리 표기를 거부하므로 `--flag=value`로 쓰고, `audit --format=json`은 `Found N audit entries:` 줄을 더 이상 출력하지 않습니다.
