---
title: "부가 기능 가이드"
description: "NFS Quota Agent의 사용량 상태 판정, orphan 정리, 사용량 이력, advisory 정책 뷰, 감사 로그와 CLI 명령 가이드"
project: "NFS Quota Agent"
path: nfs-quota-agent/features
order: 1305
lastModified: 2026-12-28
---

# 부가 기능 가이드

> 기준 버전: nfs-quota-agent v0.7.0 (2026-12-23 릴리스) · 2026-12-28 확인

quota 적용 자체와 별개로, 운영에 쓰는 선택 기능들입니다. 모두 기본 비활성이며 플래그(또는 Helm 값)로 켭니다. Web UI에서의 화면은 [웹 UI](/oss/nfs-quota-agent/web-ui) 문서를 참고하세요.

| 기능 | 플래그 | Helm |
|---|---|---|
| Orphan 자동 정리 | `--enable-auto-cleanup` | `cleanup.enabled` |
| 사용량 이력 | `--enable-history` | `history.enabled` |
| Advisory namespace 정책 | `--enable-policy` | `policy.enabled` |
| 감사 로그 | `--enable-audit` | `audit.enabled` |

## 사용량 상태 판정

`--nfs-base-path` 아래 디렉터리마다 사용률을 계산해 상태를 붙입니다. 이 기준은 메트릭, Web UI, `report` 명령이 공통으로 사용합니다.

| 상태 | 조건 |
|---|---|
| **OK** | quota의 90% 미만 |
| **Warning** | 90% 이상 100% 미만 |
| **Exceeded** | 100% 이상 |
| **No Quota** | quota가 없는 디렉터리 |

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
- dry-run을 끄면 project 파일 항목을 지우고 **디렉터리 자체를 삭제**합니다(파일시스템의 project limit 값은 따로 해제하지 않습니다). 삭제 대상은 먼저 `.nqa-delete-<id>`로 이름을 바꾸며, 중단된 잔여물은 다음 실삭제 정리에서 지웁니다. 데이터가 지워지므로 처음에는 dry-run으로 결과를 관찰합니다.
- HA standby 인스턴스는 삭제를 거부합니다.

### CLI `cleanup` 명령

```bash
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config"                  # dry-run (기본)
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config" --dry-run=false  # 확인 프롬프트 후 삭제
nfs-quota-agent cleanup --path=/data --kubeconfig="$HOME/.kube/config" --dry-run=false --force
```

- 위의 v0.7.0 보호 규칙은 에이전트 자동 정리와 Web UI에 해당합니다. CLI `cleanup` 코드는 v0.7.0에서 바뀌지 않았습니다.
- 클러스터의 NFS PV와 `--path` 아래의 `projects`·`projid` 파일(예: `/data/projects`)을 비교해, 대응하는 PV가 없는 **quota 항목**을 제거합니다. 에이전트가 쓰는 `/etc/projects`·`/etc/projid`를 읽는 것이 아니므로 호스트에서 실행할 때 파일 위치를 확인합니다. 디렉터리는 지우지 않으며, 출력에 `dir missing` 또는 `dir exists (크기)`로 상태를 보여줍니다.
- 실제 삭제는 `--dry-run=false`일 때만 일어납니다. dry-run 출력의 "Run with --force" 안내와 달리 `--force`는 확인 프롬프트만 건너뜁니다.
- 여러 PV에 걸친 모호한 경로나 `--path` 밖으로 해석되는 경로는 `[SKIP]`으로 건너뛰고, 삭제 직전에 PV를 다시 조회해 그사이 활성화된 항목을 제외합니다.
- 활성 PV 목록을 확인할 수 없으면 아무것도 지우지 않습니다(fail-closed).
- Btrfs는 project 파일을 쓰지 않으므로 이 정리 경로를 지원하지 않습니다.

## 사용량 이력 (Trends)

`--enable-history`를 켜면 `--history-interval`(기본 5m)마다 디렉터리 사용량 스냅샷을 `--history-path`(기본 `/var/lib/nfs-quota-agent/history.json`)에 기록하고, `--history-retention`(기본 720h, 30일)이 지난 데이터는 버립니다. Web UI Trends 탭에서 24시간·7일·30일 변화량과 증감 방향(↑, →, ↓)을 보여줍니다.

> **v0.6.0·v0.7.0에서 이력을 켜면 `resources.limits.memory`를 `512Mi` 이상으로 올립니다.** 이 두 버전은 원시 샘플을 최대 10만 개까지 쌓고 간격마다 파일 전체를 다시 쓰므로, chart 기본값 `128Mi`에서는 메모리 부족으로 에이전트가 반복 종료될 수 있습니다([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)). 볼륨 19개·기본 간격이면 약 18일 만에 이 한도에 이릅니다. 수정은 main에 있고 아직 릴리스되지 않았습니다.

- 각 스냅샷 항목은 시각, 경로, 디렉터리 이름, 사용량, quota, 사용률을 담습니다.
- 보존 기간과 별개로 전체 항목 수는 최대 100,000개로 제한되며, 넘으면 오래된 항목부터 버립니다. 디렉터리가 많을수록 실제로 남는 기간이 짧아질 수 있습니다.
- 변화량은 기준 시점 직전의 스냅샷과 최신 스냅샷의 차이이며, 증감 방향은 24시간 변화량의 부호로 정합니다.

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

- 주요 action: `CREATE`, `UPDATE`, `CLEANUP`, `ALLOCATE`, `VERIFY_FAILED`, 그리고 QuotaPolicy 관련 `binding_rejected`, `decision_updated`. `DELETE`는 코드에 정의만 있고 v0.7.0에서는 기록되지 않습니다.
- 주요 필드: `timestamp`(UTC), `action`, `pv_name`, `pvc_name`, `namespace`, `path`, `project_id`, `project_name`, `old_quota_bytes`, `new_quota_bytes`, 실제 적용 바이트 `enforced_quota_bytes`, `fs_type`, `success`, `error`, `correlation_id`, 적용된 정책 정보 `policy`(`name`, `uid`, `generation`, `outcome`, `decision_id`)
- `correlation_id`는 한 번의 reconcile 시도에서 나온 감사 항목과 로그 줄을 묶습니다.
- 로그 디렉터리는 `0750`, 파일은 `0640` 권한으로 만들어집니다.
- 코드에는 100MB 크기 회전과 `node_name`·`agent_id` 필드가 정의되어 있지만, v0.7.0의 `run` 명령은 이 값들을 설정하지 않습니다. 그래서 감사 로그는 자동으로 회전되지 않고 두 필드도 기록되지 않습니다. 장기 운영 시 호스트에서 파일 크기를 관리해야 하며, 에이전트가 파일을 계속 열어 두므로 logrotate를 쓴다면 `copytruncate` 방식이 맞습니다.

```bash
nfs-quota-agent audit --file=/var/log/nfs-quota-agent/audit.log --action=CREATE --fails-only
nfs-quota-agent audit --pv=pvc-1234 --start=2026-12-01T00:00:00Z --format=json --limit=50
```

`audit` 명령의 출력 형식(`table`, `json`, 한 줄 텍스트)과 필터는 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)에 정리되어 있습니다.

## CLI 명령

| 명령 | 용도 |
|---|---|
| `run` | 에이전트 실행(인자 없이 실행해도 동일) |
| `status --path=/data [--all]` | 디스크·디렉터리별 사용량과 상태 |
| `top --path=/data -n 10 [--watch]` | 사용량 상위 디렉터리, `--watch`는 5초마다 갱신 |
| `report --path=/data --format=json --output=report.json` | 리포트 생성 (`--format`: table, json, yaml, csv) |
| `cleanup` | orphan quota 항목 정리 (위 참조) |
| `ui --path=/data --addr=:8080` | Kubernetes 연결 없이 단독 Web UI 실행 |
| `audit` | 감사 로그 조회·필터 |
| `completion bash` | 셸 자동완성 스크립트 (bash, zsh, fish) |
| `version` | 버전 출력 |

명령별 전체 플래그, 기본값, 출력 형식은 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)를 참고하세요.
