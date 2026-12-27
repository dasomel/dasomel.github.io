---
title: CLI 레퍼런스
description: nfs-quota-agent 바이너리의 모든 명령과 플래그, 기본값, 출력 형식을 코드 기준으로 정리한 레퍼런스.
project: NFS Quota Agent
path: nfs-quota-agent/cli-reference
order: 1307
lastModified: 2026-12-28
---

# CLI 레퍼런스

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

`nfs-quota-agent`는 하나의 바이너리에 에이전트 데몬과 운영용 명령을 함께 담고 있습니다. 이 문서는 `cmd/nfs-quota-agent/main.go`와 각 명령 구현을 기준으로 플래그와 출력 형식을 정리합니다. 기능 자체의 설명은 [부가 기능 가이드](/oss/nfs-quota-agent/features)를 참고하세요.

## 명령 해석 규칙

| 입력 | 동작 |
|---|---|
| 인자 없음 | 플래그 없이 `run` 실행 |
| `run [flags]` | 에이전트 실행 |
| 첫 인자가 `-`로 시작 | `run`의 플래그로 간주 (예: `nfs-quota-agent --sync-interval=1m`) |
| `version`, `--version`, `-v` | `nfs-quota-agent version <버전>` 출력 |
| `help`, `--help`, `-h` | 전체 사용법 출력. `help <command>`는 그 명령의 `--help`를 출력 |
| 그 밖의 알 수 없는 명령 | 사용법 출력 후 종료 코드 1 |

각 명령은 `nfs-quota-agent <command> --help`로 플래그 목록을 볼 수 있습니다. 플래그는 Go 표준 `flag` 패키지로 파싱하므로 `--flag=value`와 `-flag value` 형식을 모두 받지만, boolean 플래그는 `--flag=true`·`--flag=false`로 씁니다. 기간 값은 Go duration 형식(`30s`, `5m`, `720h`)입니다.

v0.7.1부터 잘못된 입력은 조용히 무시하지 않고 거부합니다(아래 '종료 코드' 참고).

- 플래그가 아닌 인자는 거부합니다. 이전에는 `--dry-run false`나 `--process-all-nfs true`처럼 쓰면 값과 그 뒤의 모든 플래그가 버려졌습니다.
- 알 수 없는 `audit --action`·`audit --format`·`report --format` 값, 음수 `top -n`·`audit --limit`은 거부합니다. 업그레이드 전에 스크립트와 unit 파일을 확인합니다.

### 종료 코드

| 코드 | 의미 |
|---|---|
| `0` | 완료. 필터에 일치하는 항목이 없어도 0. `status`·`top`은 PV 목록이나 quota 리포트를 읽지 못해도 0 |
| `1` | 명령 실패(파일시스템 감지 실패, 감사 로그를 읽을 수 없음, 잘못된 `--start`·`--end`·주기, 알 수 없는 명령, `cleanup` 삭제 실패·거부, `doctor`의 `fail` 항목) |
| `2` | 알 수 없는 플래그, 허용되지 않는 값, 예상하지 못한 인자(`completion`의 셸, `help`의 명령만 예외). `version`·`help`는 알 수 없는 플래그를 무시하고 0 |

## run

NFS 서버 노드에서 PV를 감시해 quota를 적용하는 데몬입니다. Helm chart는 이 명령을 컨테이너 인자로 실행합니다(대응 값은 [Helm 값 레퍼런스](/oss/nfs-quota-agent/helm-values) 참고).

### 기본·연결

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--kubeconfig` | `""` | kubeconfig 경로. 비우면 in-cluster 설정 사용 |
| `--kube-api-qps` | `50` | Kubernetes API 클라이언트 QPS. 0보다 크고 유한한 float32 범위여야 함 |
| `--kube-api-burst` | `100` | API 클라이언트 burst. 1 이상 |
| `--nfs-base-path` | `/export` | 에이전트가 보는 export의 로컬 마운트 경로 |
| `--nfs-server-path` | `/data` | NFS 서버가 export하는 경로(PV에 기록된 경로의 접두사) |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | 처리할 PV의 provisioner. Helm 기본값은 `nfs.csi.k8s.io` |
| `--process-all-nfs` | `false` | provisioner와 무관하게 모든 NFS PV 처리(CSI PV는 driver가 `--provisioner-name`과 같아야 함) |
| `--sync-interval` | `30s` | 주기 full sync 간격. 0 이하면 시작 시 종료 코드 1(v0.7.1) |
| `--metrics-addr` | `:9090` | 메트릭·헬스 서버 주소. 빈 값이면 서버를 띄우지 않고 사용량 샘플링과 사용량 Event도 없음 |
| `--state-dir` | `/var/lib/nfs-quota-agent` | `/etc/projects`·`/etc/projid` 재작성 전 백업을 두는 호스트 디렉터리. 빈 값이면 백업 비활성 |

`--kube-api-qps`/`--kube-api-burst` 검증에 실패하면 시작 단계에서 종료 코드 1로 끝납니다. 시작 로그에 실제 적용된 `kube_api_qps`, `kube_api_burst` 값이 남습니다.

### 선택 기능

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--enable-ui` / `--ui-addr` | `false` / `:8080` | 내장 Web UI |
| `--enable-audit` / `--audit-log-path` | `false` / `/var/log/nfs-quota-agent/audit.log` | 감사 로그. 로그 파일을 열 수 없으면 시작 실패 |
| `--enable-auto-cleanup` | `false` | orphan 디렉터리 자동 정리 |
| `--cleanup-interval` | `1h` | 정리 주기. 자동 정리를 켰을 때 0 이하면 시작 실패 |
| `--orphan-grace-period` | `24h` | 처음 발견 후 삭제 대상이 되기까지의 유예 |
| `--cleanup-dry-run` | `true` | 삭제 없이 로그만 남김 |
| `--enable-history` | `false` | 사용량 이력 수집. 저장소 생성에 실패하면 에러 로그만 남기고 이력 없이 계속 실행 |
| `--history-path` | `/var/lib/nfs-quota-agent/history.json` | 이력 파일 |
| `--history-interval` | `5m` | 스냅샷 간격. 이력을 켰을 때 0 이하면 시작 실패 |
| `--history-retention` | `720h` | 보존 기간. v0.7.1은 25시간 동안 모든 샘플, 8일까지 1시간당 하나, 30일까지 6시간당 하나로 솎음 |
| `--enable-policy` | `false` | Web UI의 advisory namespace 정책·위반 화면 |
| `--enable-quota-policy` | `false` | `QuotaPolicy` CRD 기반 quota 강제. dynamic client 생성에 실패하면 QuotaPolicy 처리만 건너뜀 |
| `--quota-policy-single-writer` | `false` | 이 인스턴스가 `QuotaPolicy` status를 기록 |
| `--enable-events` | `false` | `events.k8s.io/v1` Event 발행. 중복 억제 창은 `--sync-interval`의 2배. v0.7.1부터 `QuotaNearLimit`·`QuotaExceeded`도 발행(샘플당 최대 50건, 메트릭 서버가 켜져 있어야 함) |
| `--ha-active-file` | `""` | 이 경로에 파일이 있을 때만 active로 동작. 빈 값이면 HA 게이트 비활성 |

예전 문서에 있던 `--default-quota`, `--enforce-max-quota`는 읽는 코드가 없어 v0.7.x에는 존재하지 않습니다. 같은 이름의 플래그를 넘기면 알 수 없는 플래그로 처리됩니다.

종료는 `SIGINT`/`SIGTERM`으로 하며, 감사 로그 파일과 Event broadcaster는 종료 시 닫힙니다.

### 환경 변수

| 변수 | 효과 |
|---|---|
| `NFS_QUOTA_DISABLE_MAPPING_CACHE=1` | `/etc/projects`·`/etc/projid` 파싱 캐시 비활성 |
| `NFS_QUOTA_UI_AUTH_TOKEN` | Web UI `/api/*`에 `Authorization: Bearer <token>` 요구(v0.7.0, `run --enable-ui`와 `ui`에 적용). 앞뒤 공백은 잘라내며, 설정했는데 비어 있으면 종료 코드 1로 끝남. 플래그는 없음 |

코드에서 읽는 환경 변수는 이 둘입니다.

## status

```bash
nfs-quota-agent status --path=/data [--all] [--format=json]
```

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--path` | `/data` | 확인할 export 경로 |
| `--all` | `false` | 표에 모든 디렉터리 표시(기본은 상위 20행, JSON은 항상 전체) |
| `--format` | `table` | `table`, `json` (v0.7.1) |
| `--nfs-server-path` | `/data` | PV를 디렉터리에 맞출 때 쓰는 서버 측 접두사 |
| `--kubeconfig` | `""` | PV 적용 상태를 읽을 kubeconfig. 비우면 in-cluster 설정 |

파일시스템 종류, 디스크 전체·사용·가용량을 출력한 뒤 `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `STATUS` 표를 사용량 내림차순으로 보여줍니다. quota 매핑은 `/etc/projects`·`/etc/projid`에서 읽습니다. quota가 없는 디렉터리도 `no quota`로 표에 포함되며, 디렉터리를 하나도 찾지 못하면 `No project quotas configured.`를 출력합니다. 마지막 Summary에는 디렉터리 수, 총 사용량, 총 quota가 나오고, 경고·초과가 있으면 `Warnings (>90% used)`, `Exceeded (>100% used)` 개수가 붙습니다.

- 행 상태 값은 `OK`, `WARNING`(90% 이상), `EXCEEDED`(100% 이상), `no quota`, `unknown`(limit을 읽지 못함)입니다.
- PV 목록을 읽을 수 있으면 적용에 실패한 볼륨이 `FAILED <reason>`으로 먼저 나오고, 적용된 limit이 `QUOTA`와 다를 때만 `ENFORCED` 열이 붙습니다. 클러스터는 있는데 목록을 읽지 못하면 stderr 경고만 남기고 종료 코드는 0이며, 클러스터가 없으면 PV 정보 없이 출력합니다.
- v0.7.1부터 볼륨 내부의 하위 디렉터리는 행이 아닙니다(`top`·`report`·대시보드·메트릭·이력 공통). 디렉터리 수와 총 사용량이 이전보다 줄 수 있습니다.

일부 부분 quota 리포트는 여전히 `no quota`로 읽힐 수 있습니다(업스트림 #340, 열려 있음).

### JSON 출력

`--format=json`은 stdout에 JSON만 씁니다(경고·오류는 stderr). 크기는 바이트 정수이고 이름은 lowerCamelCase이며, 값이 없으면 `null`입니다.

- `status`: `timestamp`, `path`, `filesystem`, `disk{total,used,available,usedPct}`, `pvStatusAvailable`, `summary{totalDirectories,totalUsed,totalQuota,warningCount,exceededCount,failedCount}`, `quotas[]`, `warnings[]`. 행은 `directory`, `path`, `used`, `quota`, `usedPct`(quota 대비), `status`(`ok`, `warning`, `exceeded`, `no_quota`, `unknown`), `pvName`, `quotaStatus`(`failed` 또는 `null`), `quotaStatusReason`, `enforcedLimitBytes`입니다.
- limit을 읽지 못하면 `quotaReportAvailable: false`와 행의 `limitKnown: false`가 붙고(두 필드는 `false`일 때만 나타남), `quota`·`usedPct`와 요약의 `totalQuota`·`warningCount`·`exceededCount`가 `null`입니다. PV 목록을 읽지 못하면 `pvStatusAvailable: false`, 행의 `pvKnown: false`, `failedCount: null`입니다.

## top

```bash
nfs-quota-agent top --path=/data -n 10 [--watch] [--format=json]
```

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--path` | `/data` | 확인할 export 경로 |
| `-n` | `10` | 표시할 디렉터리 수. 0 이상의 정수 |
| `--watch` | `false` | 5초마다 다시 출력(Ctrl+C로 종료) |
| `--format` | `table` | `table`, `json` (v0.7.1) |

표 컬럼은 `#`, `DIRECTORY`, `USED`, `QUOTA`, `USED%`, `BAR`입니다. `BAR`는 20칸 진행 막대이며 사용률이 90% 이상이면 막대 뒤에 `!`가 붙습니다. JSON은 스냅샷 하나가 한 줄(JSON Lines)이며 `timestamp`, `path`, `filesystem`, `disk`, `quotas[]`(`status` 행의 앞 6개 필드), `warnings[]`를 담고, `--watch`면 갱신마다 한 줄을 씁니다(화면 지우기 제어 문자 없음).

## report

```bash
nfs-quota-agent report --path=/data --format=json --output=report.json
```

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--path` | `/data` | 확인할 export 경로 |
| `--format` | `table` | `table`, `json`, `yaml`, `csv`. 그 밖의 값은 종료 코드 2(v0.7.1) |
| `--output` | `""` | 출력 파일. 비우면 표준 출력 |

| 형식 | 내용 |
|---|---|
| `table` | 생성 시각, 경로, 파일시스템, 디스크 사용량, 디렉터리 표, Summary |
| `json` | `timestamp`, `path`, `filesystem`, `disk`, `quotas[]`, `summary` (들여쓰기 2칸) |
| `yaml` | 위와 같은 구조를 직접 출력. `quotas` 항목에는 `directory`, `used`, `quota`, `used_pct`, `status`만 포함 |
| `csv` | 헤더 `directory,path,used_bytes,used,quota_bytes,quota,used_pct,status` |

JSON의 `quotas[]` 항목은 `directory`, `path`, `used_bytes`, `used`, `quota_bytes`, `quota`, `used_pct`, `status`를, `summary`는 `total_directories`, `total_used_bytes`, `total_used`, `total_quota_bytes`, `total_quota`, `warning_count`, `exceeded_count`를 담습니다. `disk` 객체는 JSON 태그가 없어 키가 `Total`, `Used`, `Available`, `UsedPct`로 나옵니다.

`status` 값은 `ok`, `warning`(90% 이상 100% 미만), `exceeded`(100% 이상), `no_quota`, `unknown`입니다. limit을 읽지 못하면 `quota_report_available: false`와 `warnings[]`가 붙고, 해당 `quota_bytes`·`used_pct`·합계·개수는 `null`(CSV는 빈 칸)입니다.

## cleanup

```bash
kubectl exec -n <namespace> ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io [--dry-run=false] [--force]
```

PV가 쓰지 않는 project의 limit을 해제하고 `/etc/projects`·`/etc/projid` 줄을 지웁니다. 디렉터리는 지우지 않습니다. XFS·ext4 전용이며 Btrfs에서는 안내만 출력하고 끝납니다. chart 설치에서는 NFS 서버 노드의 에이전트 Pod 안에서 실행하는 것을 권장합니다.

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--path` | `/data` | export 경로. projects 파일에 적힌 그대로, 즉 에이전트의 `--nfs-base-path`와 정확히 같아야 함(상위 경로 불가) |
| `--nfs-server-path` | `/data` | PV 경로를 로컬 경로로 바꿀 때 쓰는 서버 측 접두사 |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | 에이전트 값과 같아야 함(chart 기본은 `nfs.csi.k8s.io`) |
| `--kubeconfig` | `""` | kubeconfig 경로 |
| `--projects-file` | `/etc/projects` | 에이전트가 쓰는 projects 파일 |
| `--projid-file` | `/etc/projid` | 에이전트가 쓰는 projid 파일 |
| `--audit-log` | `""` | 삭제(또는 실패)를 `DELETE` 감사 항목으로 기록할 파일. 비우면 기록 안 함 |
| `--state-dir` | `/var/lib/nfs-quota-agent` | 매핑 파일 재작성 전 백업 디렉터리. 빈 값이면 비활성 |
| `--dry-run` | `true` | 변경 없이 대상과 건너뛴 이유만 출력 |
| `--force` | `false` | 확인 프롬프트 생략(`--dry-run=false`와 함께) |
| `--allow-empty-pv-list` | `false` | 이 export에 PV가 정말 없을 때, PV 목록이 비었거나 일치하지 않아도 삭제 |

- v0.7.1부터 에이전트가 쓰는 `/etc/projects`·`/etc/projid`를 읽습니다(v0.7.0까지는 `<path>/projects`·`<path>/projid`를 읽어 chart 설치에서는 아무것도 찾지 못했습니다). 따라서 `--dry-run=false`가 이제 실제로 limit을 해제할 수 있으니, 기본값인 dry-run 결과를 먼저 확인합니다. 두 파일이 모두 있어야 하며 없으면 오류로 끝납니다. 옛 위치의 파일이 다르게 남아 있으면 경고만 출력합니다.
- 실제 삭제에는 `--dry-run=false`가 필요하고, 확인 프롬프트(`Remove orphaned quotas? [y/N]`)가 뜹니다.
- 에이전트가 만든 project만 지웁니다: 이름이 `pv_`로 시작하고 ID가 그 이름에서 유도된 것. 커스텀 `nfs.io/project-name` project는 남깁니다.
- 애매하면 보존합니다: 여러 PV에 걸친 매핑, `--path` 밖, PV 데이터가 그 경로의 위·아래에 있을 수 있는 경우, 경로 끝이 다른 base의 PV 경로처럼 보이는 경우, `share` 없는 CSI PV(해당 provisioner 또는 `nfs.csi.k8s.io`), 쓰인 형식이 다른 매핑 줄, PV가 같은 project 이름을 쓰는 경우. 진짜 orphan인데 남는 경우 `--path`를 확인하거나 직접 지웁니다.
- `/etc/projects` 줄만 사라진 잔여 이름 줄은, 그 ID에 limit이 없음을 읽어 확인한 뒤에만 지웁니다.
- PV 목록이 이 export의 클러스터로 보이지 않거나(비어 있거나 일치하는 항목이 없음), `applied` PV의 기록 경로가 `--path`·`--nfs-server-path`와 모순되면 0이 아닌 코드로 전체를 거부합니다. dry-run은 목록을 보여주고 거부될 것임을 알립니다. `--allow-empty-pv-list`는 모순 검사를 넘지 못합니다.
- limit을 먼저 해제하고 다시 읽어 확인한 뒤에 줄을 지웁니다. 해제나 확인에 실패하면 줄을 남기고 실패를 보고하며 0이 아닌 코드로 끝납니다. 삭제 직전에 PV 목록을 다시 조회합니다.
- 에이전트와 공유하는 잠금이 없으므로 PV를 생성·확장·삭제하지 않는 시점에, HA standby가 아닌 곳에서 실행합니다.
- `cleanup` 후속 작업은 업스트림 #316에 열려 있습니다.

## ui

```bash
nfs-quota-agent ui --path=/data --addr=:8080
```

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--path` | `/data` | export 경로 |
| `--addr` | `:8080` | 리슨 주소 |
| `--audit-log` | `/var/log/nfs-quota-agent/audit.log` | 감사 로그 경로 |
| `--nfs-server-path` | `/data` | 경로 매핑용 서버 측 접두사 |

Kubernetes 클라이언트와 에이전트 없이 뜨는 단독 모드입니다. `NFS_QUOTA_UI_AUTH_TOKEN`을 설정하면 이 모드의 API도 토큰을 요구합니다. 디스크·quota 현황과 감사 로그(경로가 항상 설정되므로 Audit 탭이 켜짐)만 볼 수 있고, Orphans·Trends·Policies·Quota Policies 기능은 비활성입니다.

## audit

```bash
nfs-quota-agent audit --action=CREATE --fails-only --format=json --limit=50
```

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--file` | `/var/log/nfs-quota-agent/audit.log` | 감사 로그 파일 |
| `--audit-log` | 위와 같음 | `--file`의 별칭(v0.7.1) |
| `--action` | `""` | action 일치 필터 (`CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, `binding_rejected`, `decision_updated`). 그 밖의 값(대소문자 틀림 포함)은 거부 |
| `--pv` | `""` | PV 이름 일치 |
| `--namespace` | `""` | 네임스페이스 일치 |
| `--start` / `--end` | `""` | RFC3339 시각 범위. 형식이 틀리면 종료 코드 1 |
| `--fails-only` | `false` | `success=false` 항목만 |
| `--format` | `table` | `table`, `json`, `text`. 그 밖의 값은 거부 |
| `--limit` | `100` | 조건에 맞는 항목 중 **가장 최근** N개만 표시. 음수는 거부 |

- `table`: `TIMESTAMP`, `ACTION`, `PV_NAME`, `PATH`, `STATUS`(`OK`/`FAIL`), `QUOTA`(새 quota) 컬럼. `DELETE`·`CLEANUP` 항목에는 `reason=`(와 `replaced_by_pv=`)가 붙습니다.
- `json`: 로그 파일의 줄과 같은 JSON Lines(오래된 것부터). v0.7.1부터 `Found N audit entries:` 줄과 일치 없음 안내를 출력하지 않아, 결과가 없으면 아무것도 쓰지 않습니다.
- `text`: `[시각] ACTION: PV -> "경로" (success=true|false)`
- `DELETE`는 v0.7.1부터 기록됩니다. `reason`은 `pv_deleted`(PV가 삭제됨, limit과 매핑은 디스크에 남음), `path_taken_over`, `orphan_removed`, `cleanup_command`, `cleanup_leftover`입니다. 에이전트가 꺼져 있던 동안 삭제된 PV는 기록되지 않습니다.
- JSON이 아닌 줄(예: 기록 중 끊긴 줄)은 건너뛰고 stderr에 건너뛴 줄 수를 경고합니다. v0.7.0의 조회가 끝나지 않던 문제는 v0.7.1에서 해결됐습니다. 현재 로그 파일만 읽습니다(100MB에서 회전).
- `json`이 아닌 형식에서 일치하는 항목이 없으면 `No audit entries found matching the filter.`를 출력합니다.

## doctor

```bash
kubectl exec -n <namespace> ds/nfs-quota-agent -- /nfs-quota-agent doctor \
  --nfs-base-path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io
```

v0.7.1에 추가된 읽기 전용 점검 명령입니다. 이 호스트와 설정이 quota를 강제할 수 있는지 확인하며 아무것도 바꾸지 않습니다. Pod 안에서는 DaemonSet 인자를 그대로 넘기고, NFS 서버 노드에서 직접 실행할 때는 `--nfs-base-path`를 export 디렉터리로 지정합니다.

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--nfs-base-path` | `/export` | 에이전트가 보는 export 경로(절대 경로) |
| `--nfs-server-path` | `/data` | NFS 서버의 export 경로 |
| `--provisioner-name` | `cluster.local/nfs-subdir-external-provisioner` | 에이전트의 값 |
| `--process-all-nfs` | `false` | 에이전트의 값 |
| `--projects-file` | `/etc/projects` | 에이전트가 쓰는 파일 |
| `--projid-file` | `/etc/projid` | 에이전트가 쓰는 파일 |
| `--ha-active-file` | `""` | 에이전트의 값. standby면 `enforcement` 점검을 건너뜀 |
| `--kubeconfig` | `""` | 비우면 in-cluster 설정 |
| `--format` | `table` | `table`, `json` |

`run`의 나머지 플래그는 받기만 하고 쓰지 않으며 stderr에 이름을 알려 줍니다. API QPS/burst와 주기 값은 `run`과 같은 규칙으로 검증합니다.

점검 항목은 `flags`, `base-path`, `filesystem`, `tools`, `enforcement`, `kernel-modules`, `btrfs-subvolumes`, `export-options`, `server-path`, `mapping-files`, `node-label`이며, 결과는 `ok`, `warn`, `fail`, `skipped`입니다. `skipped`는 점검하지 않았다는 뜻입니다. `fail`이 없으면 종료 코드 0, 하나라도 있으면 1, 사용법 오류는 2입니다. 릴리스 노트에 따르면 `doctor`는 ext4·btrfs 호스트에서는 실행해 보지 않았습니다.

## completion

```bash
source <(nfs-quota-agent completion bash)
source <(nfs-quota-agent completion zsh)
nfs-quota-agent completion fish | source
```

`bash`, `zsh`, `fish`를 지원하며 그 밖의 값은 종료 코드 1입니다. 인자 없이 실행하면 영구 설치 예시(`/etc/bash_completion.d/`, zsh `fpath`, `~/.config/fish/completions/`)를 출력합니다. v0.7.1부터 스크립트를 바이너리의 실제 플래그에서 생성하므로, v0.7.0에 있던 누락(`--enable-*`)과 잘못된 이름(`run`의 `--audit-log`)은 해결됐습니다. 업그레이드 후 설치한 스크립트를 다시 생성합니다.

## version

`nfs-quota-agent version`은 빌드 시 `-ldflags -X main.version=...`으로 주입된 버전을 출력하고, 주입하지 않았으면 `dev`를 출력합니다. 같은 값이 `nfs_quota_agent_info{version}` 메트릭에도 쓰입니다.

| 빌드 경로 | 버전 주입 |
|---|---|
| GitHub Release의 바이너리(`nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7`) | 태그 이름 주입 |
| `make build`, `make build-linux` | 주입 안 함 → `dev` |
| 컨테이너 이미지(`Dockerfile`) | 주입 안 함 → `dev` |

따라서 v0.7.1 이미지로 배포한 DaemonSet에서는 `version` 출력과 `nfs_quota_agent_info`의 `version` 라벨이 `dev`로 나옵니다. 실행 중인 버전은 이미지 태그나 digest로 확인합니다.
