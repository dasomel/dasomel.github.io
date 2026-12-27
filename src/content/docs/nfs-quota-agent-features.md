---
title: "부가 기능 가이드"
description: "NFS Quota Agent의 사용량 상태 판정, orphan 정리, 사용량 이력, advisory 정책 뷰, 감사 로그와 CLI 명령 가이드"
project: "NFS Quota Agent"
path: nfs-quota-agent/features
order: 1305
lastModified: 2026-12-28
---

# 부가 기능 가이드

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

quota 적용 자체와 별개로, 운영에 쓰는 선택 기능들입니다. 모두 기본 비활성이며 플래그(또는 Helm 값)로 켭니다. Web UI에서의 화면은 [웹 UI](/oss/nfs-quota-agent/web-ui) 문서를 참고하세요.

| 기능 | 플래그 | Helm |
|---|---|---|
| Orphan 자동 정리 | `--enable-auto-cleanup` | `cleanup.enabled` |
| 사용량 이력 | `--enable-history` | `history.enabled` |
| Advisory namespace 정책 | `--enable-policy` | `policy.enabled` |
| 감사 로그 | `--enable-audit` | `audit.enabled` |

## 사용량 상태 판정

`--nfs-base-path` 아래 볼륨 디렉터리마다 사용률을 계산해 상태를 붙입니다. v0.7.1부터 볼륨 디렉터리 안의 하위 디렉터리는 별도 행이 아닙니다. 이 기준은 메트릭, Web UI, `report` 명령이 공통으로 사용합니다.

| 상태 | 조건 |
|---|---|
| **OK** | quota의 90% 미만 |
| **Warning** | 90% 이상 100% 미만 |
| **Exceeded** | 100% 이상 |
| **No Quota** | quota가 없는 디렉터리 |
| **Unknown** | limit을 읽지 못함(v0.7.1) — quota가 없다는 뜻이 아니며 사용량은 파일 겉보기 크기 |

v0.7.0부터 `status` CLI 명령의 행별 표시도 같은 기준을 따라 100% 이상을 `EXCEEDED`로 보여줍니다.

## Orphan 정리

PV는 삭제되었지만 export에 남아 있는 디렉터리·quota 항목을 다룹니다. 두 가지 경로가 있고 삭제 범위가 다르므로 구분해서 씁니다.

### 에이전트 자동 정리 (`--enable-auto-cleanup`)

- 탐색 범위는 `--nfs-base-path` 바로 아래 디렉터리와 그 한 단계 아래 디렉터리(예: `<namespace>/<pvc>`)입니다. 클러스터의 어떤 PV 경로와도 일치하지 않으면 orphan으로 봅니다. 최상위 디렉터리는 하위 디렉터리가 없을 때만 대상이 되고, `.`으로 시작하는 이름과 `projects`, `projid`는 제외합니다.
- PV 목록 조회에 실패하면 orphan을 하나도 보고하지 않습니다.
- v0.7.0부터 PV의 디렉터리이거나 그 안에 있거나 그것을 포함하는 디렉터리는 PV phase와 관계없이 목록에 올리지도 지우지도 않습니다. `lost+found`도 건너뛰며, 삭제 직전에 PV를 다시 확인합니다.
- 어떤 PV가 export 기준 경로 전체나 그 상위를 덮거나, PV 위치를 확실히 알 수 없으면(경로에 심볼릭 링크·`..`, `share` 없는 대상 CSI 볼륨) 아무것도 보고·삭제하지 않고 경고를 남깁니다. 다른 서버·노드의 NFS·`local`·`hostPath` PV 경로도 보호 대상에 넣으므로, 이름이 겹치는 orphan은 남을 수 있습니다.
- 에이전트는 자기 클러스터의 PV만 압니다. dry-run을 끄기 전에 `--nfs-server-path`가 정확한지, export를 다른 클러스터·PV 없는 Pod·bind mount·다른 CSI 드라이버 PV가 쓰지 않는지 확인합니다.
- `--cleanup-interval`(기본 1h)마다 대응하는 PV가 없는 디렉터리를 찾습니다.
- 처음 발견한 시점부터 `--orphan-grace-period`(기본 24h)가 지나야 삭제 대상이 됩니다.
- `--cleanup-dry-run`(기본 `true`)이면 로그만 남깁니다.
- dry-run을 끄면 project 파일 항목을 지우고 **디렉터리 자체를 삭제**합니다(파일시스템의 project limit 값은 따로 해제하지 않습니다). 삭제 대상은 먼저 `.nqa-delete-<id>`로 이름을 바꾸며, 중단된 잔여물은 다음 실삭제 정리에서 지웁니다(v0.7.1부터 `.nqa-delete-` 뒤에 16진수 32자리인 디렉터리만 잔여물로 봅니다). 데이터가 지워지므로 처음에는 dry-run으로 결과를 관찰합니다.
- HA standby 인스턴스는 삭제를 거부합니다.
- 감사 로그가 켜져 있으면 orphan의 매핑 제거는 `DELETE`(`orphan_removed`), 디렉터리 삭제와 실패는 `CLEANUP`으로 기록됩니다(v0.7.1).

### CLI `cleanup` 명령

```bash
# chart 설치: NFS 서버 노드의 에이전트 Pod 안에서 실행 (기본 dry-run)
kubectl exec -n nfs-quota-agent ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io

# 확인 프롬프트 후 limit 해제
kubectl exec -it -n nfs-quota-agent ds/nfs-quota-agent -- /nfs-quota-agent cleanup \
  --path=/export --nfs-server-path=/data --provisioner-name=nfs.csi.k8s.io --dry-run=false
```

v0.7.1에서 동작이 바뀌었습니다. 이전 버전은 `--path` 아래의 `projects`·`projid`를 읽어 chart 설치에서는 아무것도 찾지 못했습니다. 이제 **실제로 limit을 지울 수 있으므로** dry-run 결과를 먼저 읽습니다.

- 클러스터의 PV와 `/etc/projects`·`/etc/projid`(`--projects-file`, `--projid-file`)를 비교해, 어떤 PV도 쓰지 않는 project의 limit을 0으로 만들고 read-back으로 확인한 뒤 매핑 줄을 지웁니다. 디렉터리는 지우지 않으며 XFS·ext4 전용입니다(Btrfs 미지원).
- 에이전트가 만든 project(`pv_` 접두사, 이름에서 유도되는 ID)만 지웁니다. `nfs.io/project-name`을 지정한 project는 남깁니다.
- 애매하면 남깁니다. PV의 데이터가 그 경로나 상·하위에 있을 수 있거나, 경로 끝이 다른 base 아래의 PV 경로와 같거나, `share` 없는 대상 CSI PV가 있거나, limit 해제를 확인할 수 없는 경우입니다. 실패하면 0이 아닌 코드로 종료합니다.
- PV 목록이 비었거나 이 export의 볼륨이 하나도 보이지 않으면, 또는 `applied` PV의 기록 경로가 `--path`·`--nfs-server-path`와 어긋나면 실행 전체를 거부합니다. `--allow-empty-pv-list`는 앞의 경우만 해제합니다.
- chart의 mapping 파일에는 컨테이너 경로가 기록되므로 `--path`는 에이전트의 `--nfs-base-path`와 정확히 같아야 합니다. `--nfs-server-path`와 `--provisioner-name`도 에이전트와 맞춥니다(명령의 provisioner 기본값은 레거시 이름).
- 실제 삭제는 `--dry-run=false`일 때만 일어나며 `--force`는 확인 프롬프트만 건너뜁니다. `--audit-log`를 주면 `DELETE`(`cleanup_command`, `cleanup_leftover`)로 기록합니다.
- 에이전트와 lock을 공유하지 않으므로 PV 생성·확장·삭제가 없는 때에 실행하고 HA standby에서는 실행하지 않습니다.
- 남은 후속 과제는 [#316](https://github.com/dasomel/nfs-quota-agent/issues/316)에 열려 있습니다.

## 사용량 이력 (Trends)

`--enable-history`를 켜면 `--history-interval`(기본 5m)마다 디렉터리 사용량 스냅샷을 `--history-path`(기본 `/var/lib/nfs-quota-agent/history.json`)에 기록합니다. Web UI Trends 탭에서 24시간·7일·30일 변화량과 증감 방향(↑, →, ↓)을 보여줍니다.

v0.7.1부터 오래된 표본은 기간별 마지막 값만 남기고 솎아냅니다(평균이 아니라 실제 측정값).

| 표본 나이 | 보존 |
|---|---|
| 25시간 이하 | 모든 표본 |
| 8일 이하 | 1시간당 1개 |
| 30일 이하 | 6시간당 1개 |
| 그 이전 | 기본 `--history-retention`(720h) 이하에서는 디렉터리별 30일 비교 기준 표본만. 더 길게 잡으면 31일까지 6시간당, 이후 하루 1개 |

- 저장 상한은 400,000개입니다. 기본 설정에서는 약 700개 디렉터리까지 위 간격을 유지하고, 넘으면 간격을 최대 8배까지 늘립니다. 30일 기준은 5,000개 디렉터리까지 보장하며 그 이상은 일부가 버려집니다.
- 이력이 조회 기간보다 짧으면 가장 오래된 표본부터의 변화량이며, API의 `changeWindows`(`spanSeconds`, `complete: false`)가 실제 범위를 알려줍니다.
- limit을 읽지 못한 때에는 표본을 저장하지 않습니다. 내용을 해석할 수 없는 파일은 `.unreadable.<UTC 시각>`으로 옮겨 최신 3개를 보관하고, 열거나 읽지 못하는 파일은 덮어쓰지 않고 다음 주기에 다시 시도합니다.
- v0.7.0까지의 파일은 첫 스냅샷에서 새 형식으로 바뀌며 v0.7.0은 새 형식을 읽지 못합니다.

> **v0.6.0·v0.7.0에서 이력을 계속 쓰는 동안에는 `resources.limits.memory`를 `512Mi` 이상으로 둡니다.** 두 버전은 원시 샘플을 최대 10만 개 쌓고 간격마다 파일 전체를 다시 써서 chart 기본값 `128Mi`에서 OOM으로 반복 종료될 수 있습니다([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)). v0.7.1에서 해결됐습니다. 릴리스 노트의 측정(xfs, Linux arm64)에서 10만 항목 파일과 128 MiB 한도로 올렸을 때 최대 29~30 MiB였습니다. amd64 메모리 사용량과 Web UI·감사 로그를 켠 상태의 메모리는 검증하지 않았습니다.

## Advisory namespace 정책

`--enable-policy`는 네임스페이스별 PVC 용량 정책을 **보여주기만** 하는 기능입니다. 실제 quota 크기에는 영향이 없으며, 강제가 필요하면 [QuotaPolicy CRD](/oss/nfs-quota-agent/feature-guide)를 사용합니다.

<Mermaid chart={`flowchart TB
  START["네임스페이스 정책 조회"]
  CHK_LR{"PVC 대상 LimitRange가 있는가?"}
  VAL_LR["LimitRange 값 표시 (min · default · max)"]
  CHK_NS{"Namespace annotation이 있는가?"}
  VAL_NS["annotation 값 표시 (nfs.io/default-quota · nfs.io/max-quota)"]
  NONE["정책 없음 (Source: None)"]
  VIOL["PVC 요청과 비교해 위반 표시 (exceeds_max · below_min)"]

  START --> CHK_LR
  CHK_LR -->|"Yes"| VAL_LR
  CHK_LR -->|"No"| CHK_NS
  CHK_NS -->|"Yes"| VAL_NS
  CHK_NS -->|"No"| NONE
  VAL_LR --> VIOL
  VAL_NS --> VIOL`} />

- 우선순위는 `LimitRange > Namespace annotation`입니다. 예전 문서에 있던 전역 기본값(`--default-quota`) 단계는 현재 코드에 없습니다.
- ResourceQuota의 `requests.storage` 사용량도 함께 표시합니다.

## 감사 로그

`--enable-audit`를 켜면 quota 작업을 JSON 라인으로 `--audit-log-path`(기본 `/var/log/nfs-quota-agent/audit.log`)에 기록합니다. Helm은 호스트의 `/var/log/nfs-quota-agent`를 마운트해 로그를 보존합니다.

- 주요 action: `CREATE`, `UPDATE`, `DELETE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, 그리고 QuotaPolicy 관련 `binding_rejected`, `decision_updated`.
- `DELETE`는 v0.7.1부터 기록되며 `reason`으로 구분합니다(v0.7.0까지는 기록되지 않음). `pv_deleted`(PV가 삭제됨 — limit과 매핑은 남음), `path_taken_over`(`replaced_by_pv`), `orphan_removed`, `cleanup_command`, `cleanup_leftover`. 에이전트가 멈춘 동안 삭제된 PV는 기록되지 않습니다.
- 실패하거나 거부된 orphan 삭제는 성공이 아니라 실패로 기록합니다.
- 주요 필드: `timestamp`(UTC), `action`, `pv_name`, `pvc_name`, `namespace`, `path`, `project_id`, `project_name`, `old_quota_bytes`, `new_quota_bytes`, 실제 적용 바이트 `enforced_quota_bytes`, `fs_type`, `success`, `error`, `correlation_id`, 적용된 정책 정보 `policy`(`name`, `uid`, `generation`, `outcome`, `decision_id`)
- `correlation_id`는 한 번의 reconcile 시도에서 나온 감사 항목과 로그 줄을 묶습니다.
- 로그 디렉터리는 `0750`, 파일은 `0640` 권한으로 만들어집니다.
- 코드에는 100MB 크기 회전과 `node_name`·`agent_id` 필드가 정의되어 있지만, v0.7.1의 `run` 명령도 이 값들을 설정하지 않습니다. 그래서 감사 로그는 자동으로 회전되지 않고 두 필드도 기록되지 않습니다. 장기 운영 시 호스트에서 파일 크기를 관리해야 하며, 에이전트가 파일을 계속 열어 두므로 logrotate를 쓴다면 `copytruncate` 방식이 맞습니다.

```bash
nfs-quota-agent audit --file=/var/log/nfs-quota-agent/audit.log --action=CREATE --fails-only
nfs-quota-agent audit --pv=pvc-1234 --start=2026-12-01T00:00:00Z --format=json --limit=50
```

`audit` 명령의 출력 형식(`table`, `json`, 한 줄 텍스트)과 필터는 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)에 정리되어 있습니다.

JSON이 아닌 줄(쓰는 중인 마지막 줄 포함)은 건너뜁니다. CLI는 건너뛴 줄 수를 stderr에, `/api/audit`는 `skipped`로 알립니다. 이런 줄에서 무한 반복하던 문제는 v0.7.1에서 해결됐습니다. `--format=json`은 항목만 JSON Lines로 출력합니다.

## CLI 명령

| 명령 | 용도 |
|---|---|
| `run` | 에이전트 실행(인자 없이 실행해도 동일) |
| `status --path=/data [--all] [--format=json]` | 디스크·디렉터리별 사용량과 상태 |
| `top --path=/data -n 10 [--watch] [--format=json]` | 사용량 상위 디렉터리, `--watch`는 5초마다 갱신 |
| `report --path=/data --format=json --output=report.json` | 리포트 생성 (`--format`: table, json, yaml, csv) |
| `cleanup` | 쓰이지 않는 project의 limit 해제와 매핑 제거 (위 참조) |
| `ui --path=/data --addr=:8080` | Kubernetes 연결 없이 단독 Web UI 실행 |
| `audit` | 감사 로그 조회·필터 |
| `doctor` | 호스트와 설정의 읽기 전용 점검 (v0.7.1) |
| `completion bash` | 셸 자동완성 스크립트 (bash, zsh, fish) |
| `version` | 버전 출력 |

명령별 전체 플래그, 기본값, 출력 형식은 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)를 참고하세요.
