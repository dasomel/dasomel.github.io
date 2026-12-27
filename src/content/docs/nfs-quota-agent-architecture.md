---
title: 스토리지 아키텍처
description: PV watch와 reconcile 큐, 파일시스템 quota 백엔드, project 파일 관리와 HA 게이트까지 nfs-quota-agent의 내부 구조.
project: NFS Quota Agent
path: nfs-quota-agent/architecture
order: 1301
lastModified: 2026-12-28
---

# 스토리지 아키텍처

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

NFS Quota Agent는 Go로 작성된 단일 바이너리(`cmd/nfs-quota-agent`)입니다. Kubernetes API에서 PV 상태를 읽고, NFS 서버 노드의 로컬 파일시스템에 quota 명령을 실행합니다. 별도의 gRPC/CSI 인터페이스는 없으며, 외부와의 접점은 Kubernetes API, Prometheus 메트릭 HTTP 서버, 선택적 Web UI HTTP 서버입니다.

## 시스템 컨텍스트

<Mermaid chart={`flowchart LR
  K["Kubernetes API\nPV · QuotaPolicy · Events"] --> A["nfs-quota-agent\nDaemonSet on NFS server"]
  A --> R["경로 · 정책 resolver"]
  R --> Q["quota 엔진\nxfs_quota · setquota · btrfs"]
  Q --> F["NFS backing filesystem\nhostPath export"]
  A -->|"annotation · Event · status"| K
  A --> M[":9090 metrics · health"]
  A --> U[":8080 Web UI (선택)"]`} />

| 경계 | 책임 |
|---|---|
| Kubernetes | PV 용량, annotation, Events, 선택적 `QuotaPolicy` 리소스 |
| Agent reconcile | 경로 변환, project ID 할당, 재시도, drift 감지, 상태 기록 |
| 파일시스템 | XFS/ext4 project quota, Btrfs qgroup limit의 실제 강제 |
| Advisory 정책 뷰 | namespace 정책을 보여줄 뿐 quota 크기를 정하지 않음 |
| 운영자 | export 구성, 마운트 옵션, 복구, 파괴적 cleanup 승인 |

## 패키지 구성

| 패키지 | 역할 |
|---|---|
| `internal/agent` | PV watch, reconcile 큐, `ensureQuota`, 주기 full sync, 강제 상태 확인, PV 경로 안전·겹침 검사, 경로 재사용 인계, orphan 탐지, 백그라운드 사용량 표본, HA 게이트, 단계별 타이밍 |
| `internal/quota` | 파일시스템 감지, XFS/ext4/Btrfs 적용, `/etc/projects`·`/etc/projid` 관리와 매핑 캐시, 리포트 파싱 |
| `internal/pvpath` | PV → 로컬 경로 변환 |
| `internal/quotapolicy` | `QuotaPolicy` 조회·우선순위 결정·유효 quota 계산·status 기록 |
| `internal/apis/quota/v1alpha1` | `QuotaPolicy` API 타입 |
| `internal/policy` | LimitRange/annotation 기반 advisory namespace 정책 |
| `internal/events` | `events.k8s.io/v1` Event 발행(중복 억제 포함) |
| `internal/metrics` | `/metrics`, `/health`, `/ready` |
| `internal/ui` | 내장 대시보드와 `/api/*` |
| `internal/audit`, `internal/history`, `internal/cleanup`, `internal/status` | 감사 로그, 사용량 이력, CLI cleanup, 사용량 조회·리포트 |
| `internal/doctor` | 읽기 전용 `doctor` 점검(v0.7.1) |

## Reconcile 흐름

<Mermaid chart={`sequenceDiagram
  autonumber
  participant K as Kubernetes API
  participant W as PV watch
  participant Q as reconcile queue
  participant E as ensureQuota
  participant FS as quota backend
  K->>W: PV add / update event
  W->>Q: PV key enqueue (중복 합치기)
  Q->>E: worker가 처리
  E->>E: 전역 mutex 획득, HA active 확인
  E->>E: 경로 · limit 강제 여부 · project ID · 크기 결정
  E->>FS: project 파일 갱신 + limit 적용
  FS-->>E: 완료
  E->>FS: read-back 검증
  E->>K: nfs.io/quota-status 등 annotation 갱신
  Note over Q,E: 실패 시 rate-limited 재시도 (최대 30s backoff)`} />

- **필터링**: `Bound` 상태, NFS 소스(native NFS 또는 CSI), provisioner 일치(또는 `--process-all-nfs`)인 PV만 처리합니다. CSI PV는 driver 이름이 `--provisioner-name`(chart 기본 `nfs.csi.k8s.io`)과 같아야 하며, `--process-all-nfs`를 켜도 이 조건은 남습니다.
- **경로 매핑**: native NFS PV는 `spec.nfs.path`, CSI PV는 `volumeAttributes`의 `share`와 `subDir`(소문자 `subdir`도 인정)을 이어 붙입니다. `subDir`가 없으면 `share/<PV 이름>`을 씁니다. 이 경로가 `--nfs-server-path` 자체이거나 그 아래(경로 요소 단위)이면 그 접두사를 `--nfs-base-path`로 바꾸고, 그렇지 않으면 `--nfs-base-path/<마지막 경로 요소>`로 대체(fallback)하면서 경고 로그를 남깁니다. fallback은 다른 PV와 경로가 겹칠 수 있으므로, `storageClassNames`를 쓰는 `QuotaPolicy`가 선택된 PV에서는 적용을 거부합니다(`StorageClassBindingPathFallbackRejected`).
- **경로 거부**(v0.7.1): export 전체, `..` 포함, export 아래 심볼릭 링크 경유, 디렉터리가 아닌 경로에는 quota를 적용하지 않습니다(`UnsafePath`). 다른 Bound PV의 디렉터리를 포함하는 PV와, basename 매핑이 다른 PV가 지정한 디렉터리나 그 상위에 떨어지는 PV도 거부합니다(`PathOverlap`). 이전에 걸린 limit은 남습니다.
- **reconcile 큐**: watch 이벤트와 파일시스템 작업을 분리합니다. 같은 PV에 대한 중복 이벤트는 하나로 합쳐지고, 실패한 항목은 5ms에서 시작해 최대 30초까지 늘어나는 backoff로 재시도합니다. 재시도 사유는 `apply_error`(적용 실패), `verify_failed`(read-back 불일치), `policy_snapshot_pending`(QuotaPolicy 스냅샷 준비 전)으로 구분되어 `nfs_quota_agent_reconcile_retries_total{reason}`에 집계됩니다.
- **전역 mutex**: `ensureQuota`는 실행 내내 하나의 lock을 잡습니다. 같은 노드에서 `/etc/projects`·`/etc/projid`를 쓰는 주체가 하나라는 단일 writer 전제를 지키기 위해서입니다.
- **주기 full sync**: `--sync-interval`(기본 30s)마다 전체 PV를 다시 조회해 놓친 이벤트를 보정합니다. 이미 적용해 캐시에 있는 limit은 다시 쓰지 않으며, 디스크 값이 달라진 것(drift)은 `QuotaPolicy`가 적용된 claim에 대해서만 감지해 status와 Event로 알립니다. `QuotaPolicy`도 이 주기에서 다시 해석됩니다.
- **검증**: 적용 후 quota 도구의 리포트를 다시 읽어 설정된 limit을 확인합니다. 불일치는 `nfs_quota_agent_verification_failures_total`로 집계됩니다. 이 검증은 도구의 기록을 확인하는 것이며, 디렉터리 inode가 실제로 해당 project에 묶였는지까지 증명하지는 않습니다.
- **축소 가드**: 새 limit이 현재 사용량보다 작아지는 변경은 거부되고 이전 limit이 유지됩니다. 사용량을 확인할 수 없을 때도 거부합니다(fail-closed). limit이 없던 디렉터리의 기존 데이터는 에이전트 시작 시 관측한 것이 새 limit보다 클 때 거부합니다. 시작 뒤에 쌓인 데이터라면 limit을 적용하고 `UsageAboveLimit`으로 알립니다(v0.7.1, Event·WARN 로그·카운터). 지웠다가 다시 만든 디렉터리가 재시작 전까지 `UnsafeShrinkRejected`에 머물거나, 비워진 경로의 새 볼륨이 이전 볼륨의 limit으로 판정되던 문제는 v0.7.1에서 해결됐습니다.
- **강제 상태 확인**(v0.7.0): 시작 시와 매 full sync마다 커널에 강제 여부를 묻습니다(XFS/ext4는 `xfs_quota -x -f -c 'state -p'`, Btrfs는 qgroup 활성 여부). 강제되지 않는 동안에는 quota를 적용하지 않고 PV를 `failed`(`LimitsNotEnforced`)로 표시하며, 켜지면 스스로 복구합니다. HA standby는 확인하지 않습니다.
- **정책을 읽지 못할 때**(v0.7.0): `QuotaPolicy`나 PVC 라벨 조회가 실패하면 마지막으로 읽은 값을 씁니다. 판단에 필요한 값을 한 번도 읽지 못했으면 이미 걸린 limit은 올리지도 내리지도 않고, 그 값이 요청 크기와 다르거나 읽을 수 없으면 `failed`(`PolicyUnavailable`)로 둡니다.
- **백그라운드 사용량 표본**(v0.7.1): 메트릭 서버가 켜져 있으면 `--sync-interval`마다 한 번에 하나씩 디스크·quota report·디렉터리 사용량을 수집하고, scrape는 마지막 표본을 출력만 합니다. 읽지 못한 limit은 "quota 없음"이 아니라 `unknown`으로 다룹니다. `events.enabled`면 이 표본으로 `QuotaNearLimit`·`QuotaExceeded` Event를 냅니다.

## Project ID와 project 파일

- project 이름은 `nfs.io/project-name` annotation 값, 없으면 `pv_` + PV 이름(하이픈은 밑줄, 최대 32자)입니다.
- project ID는 이름의 FNV 계열 해시에서 시작하고, 이미 다른 이름이 쓰는 ID면 다음 값을 탐색합니다. orphan으로 남은 기존 ID도 사용 중으로 취급합니다.
- XFS/ext4는 `/etc/projects`(ID:경로)와 `/etc/projid`(이름:ID)를 호스트에서 hostPath로 마운트해 사용합니다. 파일에서 줄을 지우며 고쳐 쓰기 전 `--state-dir`(기본 `/var/lib/nfs-quota-agent`)에 `.bak` 백업을 두고 fsync합니다. 에이전트가 다음에 시작할 때 파일이 비어 있거나 `키:값` 형식이 아닌 줄이 있어 잘린 것으로 보이면, 그 파일을 백업으로 복구합니다. 이어서 두 파일 중 한쪽에만 있는 project ID를 찾아 로그로 보고하며, 자동으로 고치지는 않습니다. `--state-dir`를 비우면 백업 없이 동작합니다.
- 삭제된 볼륨과 같은 경로를 새 PV가 쓰면(예: `<namespace>/<pvc>`로 PVC 재생성), XFS/ext4에서는 남아 있는 파일까지 새 PV의 project로 옮기고 새 limit을 겁니다(v0.7.0). 다른 Bound PV가 그 경로나 project를 쓰거나, 이전 project의 보고 사용량(보고에 행이 없으면 디렉터리 실측)이 새 limit보다 크거나, 기존 매핑이 에이전트가 만든 것으로 보이지 않으면(`nfs.io/project-name`을 지정했던 볼륨 포함) 거부하고 `failed`로 둡니다. 시작 뒤에 쓰인 보존 데이터는 limit 적용 전에 드러나지 않을 수 있으며, 이때는 적용 후 `UsageAboveLimit`으로 보고됩니다.
- project 이름은 공백·따옴표·제어 문자·`:`를 포함하거나, `Project`와 같거나, `#`·`-`로 시작하면 거부됩니다. quota 도구는 셸을 거치지 않고 인자 배열로 실행됩니다.
- v0.6.0부터 두 파일의 파싱 결과를 파일 메타데이터(device, inode, size, mtime, ctime) 기준으로 캐시합니다. PV 수가 늘수록 반복 읽기·파싱 비용이 커지던 부분을 줄이기 위한 것이며, `NFS_QUOTA_DISABLE_MAPPING_CACHE=1`로 비활성화할 수 있습니다.

## 파일시스템 백엔드

시작 시 export의 파일시스템 종류를 감지하고 해당 백엔드를 선택합니다.

| 백엔드 | 적용 명령 | 비고 |
|---|---|---|
| XFS | `xfs_quota -x -c 'limit -p bhard=<KiB>k <id>'` → `project -s -p <path> <id>` | `prjquota` 마운트 필요 |
| ext4 | `setquota -P ...` → `chattr -R +P -p <id> <path>` | 재귀 `chattr` 실패 시 디렉터리별로 재시도 |
| Btrfs | `btrfs qgroup limit <size> <path>` | 대상이 subvolume이 아니면 에러 |

v0.7.0부터는 ID에 limit을 먼저 걸고 디렉터리를 옮깁니다. 중간에 실패해도 limit 없는 디렉터리가 남지 않게 하기 위한 순서입니다.

XFS와 ext4는 도구가 KB 단위로 받기 때문에 요청 바이트를 1KiB 단위로 내림해 적용합니다. 실제 적용된 값은 PV의 `nfs.io/enforced-limit-bytes` annotation에서 확인할 수 있습니다.

```bash
# 예: XFS에서 project 101에 10GiB(=10485760KiB) hard limit
xfs_quota -x -c 'limit -p bhard=10485760k 101' /export
xfs_quota -x -c 'project -s -p /export/default/my-pvc 101' /export
```

한도를 넘는 쓰기는 커널이 거부합니다. ext4는 보통 `EDQUOT`(Disk quota exceeded), XFS는 `ENOSPC`(No space left on device)로 나타납니다.

## HA 게이트

`--ha-active-file`(Helm `ha.activeFile`)을 지정하면 그 경로에 파일이 있을 때만 active로 동작합니다. 파일이 없으면 standby로 보고 `ensureQuota`, orphan 삭제, Web UI의 orphan 삭제 요청까지 모든 quota 변경을 거부합니다. 에이전트는 파일을 읽기만 하며, 리더 선출·fencing·데이터 복제는 Pacemaker, DRBD 훅 같은 외부 도구의 몫입니다. 상태는 `nfs_quota_agent_ha_active` 메트릭과 Web UI의 standby 배지로 드러납니다.

## 배포 구조

<Mermaid chart={`flowchart TB
  subgraph NODE["NFS Server Node (nodeSelector nfs-server=true)"]
    POD["nfs-quota-agent Pod · privileged"]
    EXP["hostPath export → /export"]
    PRJ["/etc/projects · /etc/projid"]
    DEV["/dev"]
    ST["/var/lib/nfs-quota-agent (state)"]
    POD --> EXP
    POD --> PRJ
    POD --> DEV
    POD --> ST
  end
  POD --> API["Kubernetes API"]`} />

Helm chart는 DaemonSet으로 배포하며 `nodeSelector`를 비울 수 없습니다. 업데이트는 `RollingUpdate`(`maxUnavailable: 1`)이고, 같은 노드에서 두 에이전트가 겹치지 않도록 `maxSurge`는 렌더 단계에서 거부됩니다. `hostPID`는 기본 `false`입니다.
