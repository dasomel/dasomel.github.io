---
title: 문제 해결
description: PV 상태 사유, 증상, 알림, Event별 원인과 확인 명령, 조치 요약.
project: NFS Quota Agent
path: nfs-quota-agent/troubleshooting
order: 1310
lastModified: 2026-12-28
---

# 문제 해결

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

PV의 상태 사유나 증상에서 원인, 확인 명령, 조치를 찾는 요약입니다. 전체 명령과 배경은 v0.7.1 원문([한국어](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting_ko.md), [English](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting.md))을 보세요. 설치 직후 Pod이 없거나 파일시스템별 점검, 업그레이드 유의점은 [운영 및 모니터링](/oss/nfs-quota-agent/operations)에 있습니다. 아래 확인 명령은 읽기만 하며, 조치는 클러스터나 호스트를 바꿀 수 있습니다. 이 사이트에서 명령을 직접 실행해 검증하지는 않았습니다.

## 먼저 확인할 것

읽기 전용 점검인 `nfs-quota-agent doctor`를 먼저 실행합니다([CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)). 그 다음 PV의 상태와 사유를 읽습니다. 아래 명령의 이름은 `nfs-quota-agent` 릴리스 기준이며, NFS 서버 노드가 여럿이면 해당 볼륨이 있는 노드의 Pod을 고릅니다.

```bash
NS=nfs-quota-agent
POD=$(kubectl -n $NS get pod -l app.kubernetes.io/name=nfs-quota-agent -o jsonpath='{.items[0].metadata.name}')
PV=<pv-name>
kubectl get pv $PV -o jsonpath='{.metadata.annotations.nfs\.io/quota-status}{"\t"}{.metadata.annotations.nfs\.io/quota-status-reason}{"\t"}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}'
kubectl -n $NS logs $POD | grep -F "$PV"
```

```bash
# NFS 서버 노드에서
EXPORT=<export-directory-on-the-node>      # chart 값 nfsExport.hostPath, 기본 /data
MNT=$(findmnt -no TARGET -T "$EXPORT")
DIR=$EXPORT/<directory-of-the-volume>
```

사유는 `failed`일 때만 설정됩니다. 모르는 값이나 빈 값은 `EnforcementFailed`처럼 다룹니다. 실패한 적용은 `config.syncInterval`(기본 30초)마다 도는 full sync가 다시 보며, 성공하면 사유가 지워집니다. 에이전트를 내리거나 삭제해도 annotation은 남습니다.

## 상태 사유

`nfs.io/quota-status-reason`의 값 10개 전부입니다. 각 사유에서 limit이 걸려 있는지는 [기능 및 CRD 가이드](/oss/nfs-quota-agent/feature-guide)의 표를 보세요. 같은 값이 `status`의 `FAILED <사유>`, 메트릭 `nfs_quota_agent_pv_status{reason}`, `NFSQuotaPVFailed` 알림, `QuotaPolicy`의 `failingClaims`에 나옵니다.

### LimitsNotEnforced

**원인**: 파일시스템에 quota가 없거나 limit을 강제하지 않습니다. `prjquota` 없는 XFS/ext4 마운트, 강제 OFF, btrfs quota 미활성, 실행 중인 Pod이 붙잡은 옛 마운트, ext4의 `quota_tree`/`quota_v2` 모듈 누락이 흔한 원인입니다. 이 상태에서는 아무것도 적용하지 않고 Ready가 되지 않습니다.

**확인**

```bash
findmnt -T "$EXPORT" -o TARGET,FSTYPE,OPTIONS
sudo xfs_quota -x -f -c 'state -p' "$MNT"   # XFS / ext4: "Enforcement: ON"
sudo btrfs qgroup show "$MNT"               # btrfs
modinfo quota_tree && modinfo quota_v2      # ext4만
```

**조치**: `prjquota`를 켭니다. 언마운트가 필요하면 먼저 에이전트 Pod을 노드에서 내립니다(`remount`로는 켜지지 않음, [원문 절차](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/README.md#enabling-project-quota)). ext4는 `sudo modprobe -a quota_tree quota_v2`, feature가 이미 있으면 `sudo quotaon -P "$MNT"`, btrfs는 `sudo btrfs quota enable "$MNT"`를 씁니다. 다음 full sync에서 적용됩니다.

### UnsafeShrinkRejected

**원인**: 새 limit이 사용량보다 작거나 사용량을 읽지 못했습니다. PV 용량이나 `maxQuota`를 낮춘 경우, 데이터가 남은 경로에 더 작은 PVC를 다시 만든 경우, report 실패, 디렉터리 측정 실패가 여기에 듭니다. 로그에 `not measured yet`이 있으면 초과가 아니라 아직 측정 전입니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -E "current usage is unsafe or unknown|not measured yet|already holds .* requested for PV"
kubectl get pv $PV -o jsonpath='{.spec.capacity.storage}{"\n"}'
sudo du -sh "$DIR"
```

**조치**: `not measured yet`이면 기다립니다. 그 외에는 공간을 비우거나 PV 용량 또는 `QuotaPolicy` 상한을 올립니다. 공간을 비우려고 파일을 지우면 복구할 수 없으니 볼륨 소유자에게 확인하고 백업한 뒤 지웁니다. report가 실패하면 그 오류를 먼저 고칩니다. 거부된 디렉터리는 30초에서 5분 뒤에 다시 측정됩니다.

### EnforcementFailed

**원인**: limit 설정이나 read-back이 실패했거나 다른 사유에 해당하지 않는 오류입니다. 로그로 구분합니다: `project identity conflict`, `failed to add project`, `failed to set quota limit`/`failed to initialize project`, btrfs의 `is not a btrfs subvolume`, `invalid path`/`invalid projectName`, `read-back verification failed`, `check path`.

**확인**

```bash
ls -ld "$DIR"
sudo cat /etc/projects /etc/projid
sudo xfs_quota -x -c 'report -p -h' "$MNT"   # XFS
sudo repquota -P -s "$MNT"                   # ext4
sudo btrfs subvolume show "$DIR"             # btrfs
```

**조치**: 로그가 지목한 것을 고칩니다. btrfs는 볼륨을 subvolume으로 만듭니다. `project identity conflict`는 `(not taking over:` 뒤의 설명을 따릅니다. **매핑 파일의 줄은 누구 것인지 확인하기 전에 지우지 마세요.** 살아 있는 볼륨이나 관리자의 project일 수 있습니다. `still uses the mapping`이면 매핑 파일은 두고 겹치는 PV 중 하나를 다른 경로나 project 이름으로 다시 만듭니다. PV/PVC 삭제는 reclaimPolicy에 따라 데이터까지 지울 수 있으니 먼저 확인합니다. `was not derived by this agent`와 형식이 다른 줄은 소유자에게 묻습니다. 직접 편집해야 하면 프로비저닝이 없는 때에 파일을 백업하고 제자리에서 고칩니다(`sed -i`·`mv` 금지, [원문](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting_ko.md#enforcementfailed)).

### FilesystemUnavailable

**원인**: limit을 걸었던 볼륨 디렉터리가 NFS 서버에서 삭제, 이름 변경, 이동되었습니다. `QuotaPolicy` status에서만 보인다면 그 디렉터리가 이 노드에 없는 경우입니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -F "Directory does not exist"
ls -ld "$DIR"; findmnt -T "$EXPORT"
```

**조치**: 디렉터리를 복구합니다(btrfs는 subvolume으로). 볼륨이 더는 필요 없으면 PV와 PVC를 삭제할 수 있지만, **삭제는 되돌릴 수 없고 reclaimPolicy에 따라 남은 데이터도 지워질 수 있으니** 먼저 확인합니다.

### UnsafePath

**원인**: PV 경로에 `..`나 export 아래의 심볼릭 링크가 있거나, 경로가 export 자체 또는 바깥이거나, 디렉터리가 아닙니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -F "PV path refused"
namei -l "$DIR"
```

**조치**: export 안의 실제 디렉터리를 가리키게 합니다. 링크를 실제 디렉터리로 바꾸거나 올바른 경로의 PV를 만듭니다. 이전에 걸린 limit은 남습니다.

### PathOverlap

**원인**: 디렉터리가 다른 Bound PV의 디렉터리를 포함하거나(삭제 중인 PV, 같은 노드의 `hostPath`/`local` PV 포함), `config.nfsServerPath` 밖의 경로가 마지막 요소 매핑으로 다른 PV의 디렉터리에 떨어집니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -E "PV path refused|does not match server path prefix"
```

**조치**: 겹치지 않는 디렉터리를 주거나 `config.nfsServerPath`를 바로잡습니다. basename 매핑으로 이미 적용된 디렉터리를 직접 가리키는 PV는, XFS/ext4에서 basename PV를 삭제하거나 경로를 바꿀 때까지 `EnforcementFailed`로 남습니다(PV 삭제 전 reclaimPolicy 확인).

### PolicyUnavailable

**원인**: `QuotaPolicy`나 PVC 라벨을 읽지 못해, 정책 없이 적용할 크기가 걸린 limit과 달라 그대로 두었습니다. 일시적인 API 오류나 RBAC 누락이 원인입니다. CRD가 없는 것만으로는 생기지 않습니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -E "Cannot read QuotaPolicy|Failed to list PersistentVolumeClaims|governing policy is unknown"
kubectl auth can-i list quotapolicies.quota.nfs.io --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl auth can-i list persistentvolumeclaims --all-namespaces --as=system:serviceaccount:$NS:nfs-quota-agent
```

**조치**: API 접근을 복구하거나 `quotaPolicy.enabled=true`로 릴리스를 업그레이드해 RBAC를 다시 받습니다. `quotaPolicy.enabled`가 꺼져 있으면 `can-i`의 `no`는 정상입니다.

### ProjectIDExhausted

**원인**: project 이름의 빈 ID를 찾지 못했습니다(XFS/ext4, 해시 충돌 후 4096회 탐색). ID 공간이 찬 것보다 매핑 파일 손상 가능성이 높습니다. 이 사유는 Event를 내지 않습니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -E "Project ID collision|no available project ID"
sudo wc -l /etc/projects /etc/projid
```

**조치**: 매핑 파일을 고칩니다. **줄을 잘못 지우면 다른 볼륨의 limit 관계가 끊기니** 두 파일을 먼저 백업하고, 누구 것인지 확인하지 못한 줄은 바꾸지 않습니다.

### StorageClassBindingPathFallbackRejected

**원인**: `storageClassNames` 조건이 있는 `QuotaPolicy`가 걸리는데 PV 경로가 `config.nfsServerPath` 아래가 아닙니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -F "path mapping used basename fallback"
kubectl get pv $PV -o jsonpath='{.spec.storageClassName}{"\t"}{.spec.nfs.path}{.spec.csi.volumeAttributes}{"\n"}'
kubectl -n $NS get daemonset nfs-quota-agent -o jsonpath='{.spec.template.spec.containers[0].args}{"\n"}'
```

**조치**: `config.nfsServerPath`를 export의 서버 경로로 설정하고 릴리스를 업그레이드합니다. PV가 export 밖을 가리키는지도 확인합니다.

### HAStandby

**원인**: 이 인스턴스가 HA standby라 아무것도 바꾸지 않았습니다. 보통은 `QuotaPolicy` status에만 보입니다. 표시 파일이 없거나, `ha.activeFile`에 컨테이너에 없는 호스트 경로를 적은 경우입니다.

**확인**

```bash
kubectl -n $NS logs $POD | grep -E "HA standby|HA active marker"
kubectl -n $NS get daemonset nfs-quota-agent -o jsonpath='{.spec.template.spec.containers[0].args}{"\n"}'
```

**조치**: active 인스턴스를 확인합니다. 표시 파일은 HA 도구로만 만들거나 지우고, 경로는 `state.path` 아래로 둡니다([운영 및 모니터링](/oss/nfs-quota-agent/operations)의 HA 절).

## QuotaPolicy 조건 사유

PV 사유와 별개로 `QuotaPolicy`의 `status.conditions[].reason`에는 다음 값이 옵니다. `failingClaims`의 사유는 위 상태 사유를 따릅니다.

| 조건 | 사유 | 볼 것 |
|---|---|---|
| `Ready` | `SelectorValid`, `SelectorInvalid` | `SelectorInvalid`면 셀렉터를 고침 |
| `Applied`, `Degraded` | `AllClaimsApplied`, `PartiallyApplied`, `NoMatchingClaims` (`NotYetReconciled`는 정의만 있고 v0.7.1 코드는 설정하지 않음) | `PartiallyApplied`면 `failingClaims`, `NoMatchingClaims`면 셀렉터 |
| `Drifted` | `QuotaDriftDetected`, `NoDrift`, `DriftCheckUnavailable` | `DriftCheckUnavailable`은 report를 못 읽은 것(정상 아님) |
| `LimitRangeConflict` | `ExceedsLimitRangeMax`, `BelowLimitRangeMin`, `MinQuotaBelowLimitRangeMin`, `WithinLimitRange`, `NoLimitRange` | 정책 값과 namespace LimitRange를 맞춤 |
| `StorageClassBinding` | `StorageClassBindingBound`, `StorageClassBindingNoMatchingPV`, `StorageClassBindingPathFallbackRejected` | PV의 `storageClassName`과 경로 |

## 상태 사유 없이 나타나는 증상

### limit이 `unknown`으로 보임

대시보드 **Limit unknown**, CLI `unknown`, `nfs_quota_report_available 0`은 “quota 없음”이 아니라 읽지 못했다는 뜻입니다. 이 동안 해당 볼륨의 사용량 알림은 발화하지 못하고, 이미 발화 중이던 알림은 해제됩니다. 원인은 report 명령 실패, 권한 부족(`report_denied`, 호스트에서는 root로 실행), 강제 꺼짐(`not_enforced`), 다른 경로로 기록된 limit(`path_mismatch`, Pod 안에서 실행), `/etc/projects`·`/etc/projid` 읽기 실패, 파일시스템 미감지입니다. 원인을 고치면 다음 갱신 때 사라집니다.

```bash
kubectl exec -n $NS $POD -- /nfs-quota-agent status --path=/export --all
kubectl logs -n $NS $POD | grep 'Quota limits'
ls -l /etc/projects /etc/projid
```

### PV 정보나 정책을 읽지 못함

`PV unknown`, `cannot list PersistentVolumes`, `/api/policies`·`/api/violations`의 `500`은 “없음”이 아니라 조회 실패입니다. RBAC, API 서버 접근, 시간 초과(PV 목록은 5초)를 확인합니다. PV 목록을 읽지 못해 `scan_failed`로 거부된 삭제는 아무것도 지우지 않았습니다.

```bash
kubectl auth can-i list persistentvolumes --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl auth can-i list limitranges --all-namespaces --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl get --raw=/readyz
```

### 그 밖의 증상

| 증상 | 원인과 확인 | 조치 |
|---|---|---|
| PV에 상태가 없음 | 에이전트가 해당 노드에 없음, PV가 `Bound`가 아니거나 provisioner 불일치, 디렉터리가 이 노드에 없음, standby, 측정 대기, 경로나 용량 없음. `kubectl get pv $PV -o yaml`과 로그 | 원인에 맞게 배치·설정을 고침. 상태 없음은 강제 중이라는 뜻이 아님 |
| 한도를 넘는 쓰기가 성공 | ext4는 root(`CAP_SYS_RESOURCE`)에 hard limit을 적용하지 않음. `sudo exportfs -v` | `root_squash` 유지, non-root 실행. 아니면 `LimitsNotEnforced` 확인 |
| chart가 values를 거부 | 값 타입·형식 검증 실패. 오류가 지목한 키 | `false`는 따옴표 없이, host 경로는 절대 경로, duration은 `30s` 형식 |

## 알림

조건과 심각도는 [운영 및 모니터링](/oss/nfs-quota-agent/operations)에 있습니다. 여기서는 알림이 왔을 때 볼 곳만 적습니다.

| 알림 | 볼 것 |
|---|---|
| `NFSQuotaUsageHigh`, `NFSQuotaUsageExceeded` | 공간을 비우거나 용량을 올림. 파일 삭제는 되돌릴 수 없으니 소유자 확인과 백업 먼저 |
| `NFSQuotaAgentDown` | Pod 상태와 `/ready` 응답 본문 |
| `NFSQuotaPVFailed` | `reason` 라벨의 상태 사유 절 |
| `NFSQuotaLimitsNotEnforced` | `LimitsNotEnforced` |
| `NFSQuotaEnforcementUnknown` | 로그 `Could not determine whether quota limits are enforced`, `state -p` |
| `NFSQuotaSyncStale` | 로그 `quota sync failed`, `/ready` |
| `NFSQuotaUsageSampleStale` | report나 디렉터리 순회가 멈췄거나 느림. 멈춘 명령은 에이전트 재시작까지 표본 수집을 막음 |
| `NFSQuotaVerificationFailing` | 로그 `read-back verification failed`, `EnforcementFailed` |
| `NFSQuotaLimitsUnknown` | 위의 `unknown` 증상 |

## Events

`events.enabled`일 때 `default` 네임스페이스에 만들어지고 시간이 지나면 만료됩니다. 발행 조건은 [기능 및 CRD 가이드](/oss/nfs-quota-agent/feature-guide)를 보세요.

| Event | 조치 |
|---|---|
| `QuotaApplied` | 없음 |
| `QuotaApplyFailed` | PV의 상태 사유 확인 |
| `QuotaVerificationFailed` | `EnforcementFailed` |
| `QuotaShrinkRejected` | `UnsafeShrinkRejected` |
| `PolicyClamped` | `maxQuota`로 줄인 것. 원치 않으면 정책 수정 |
| `PolicyRejected` | `StorageClassBindingPathFallbackRejected` |
| `QuotaDrifted` | quota report와 비교하고 누가 바꿨는지 확인. 다시 적용하려면 에이전트 재시작 |
| `UsageAboveLimit` | 적용 시점에 이미 초과. 용량을 올리거나 소유자 확인 후 정리 |
| `QuotaNearLimit`, `QuotaExceeded` | 사용량 알림과 같음 |

## v0.7.1의 알려진 문제

### 매핑 파일이 백업으로 되돌아감 ([#359](https://github.com/dasomel/nfs-quota-agent/issues/359))

시작 시 복구가 `/etc/projects`나 `/etc/projid`가 비어 있거나 형식이 깨졌으면 state 디렉터리의 `.bak`로 되돌립니다. 그래서 정리(`cleanup` 등)로 마지막 줄을 지워 파일이 비면 재시작 때 지운 줄이 되살아나고, 한참 뒤 깨진 줄이 생기면 오래된 백업으로 파일 전체가 바뀌어 이후 추가된 줄이 사라질 수 있습니다. 로그에는 `Detected truncated/corrupt project file, restoring from backup`이 남습니다. 수정([PR #360](https://github.com/dasomel/nfs-quota-agent/pull/360))은 main에만 있고 릴리스되지 않았습니다.

**매핑 파일을 손대기 전에는 두 파일을 따로 복사해 두고**, 정리 후 재시작했다면 내용을 다시 확인합니다.

```bash
kubectl -n $NS logs $POD | grep -F "restoring from backup"
sudo cat /etc/projects /etc/projid
```

### 열린 이슈

- [#340](https://github.com/dasomel/nfs-quota-agent/issues/340): 일부 경우(중간에 끊긴 report, 번역된 `repquota` 출력, `prjquota` 없는 호스트 CLI 등)에 limit을 읽지 못했는데 “quota 없음”으로 읽힐 수 있습니다. 보고 표시의 문제이며 에이전트가 강제하는 limit은 바뀌지 않습니다.
- [#316](https://github.com/dasomel/nfs-quota-agent/issues/316): `cleanup` 후속 과제입니다. ext4 read-back의 빈틈, 적용된 PV가 없을 때 잘못 준 `--path`를 잡지 못하는 점, 실행 중인 에이전트와의 lock 부재 등이 있습니다. **`cleanup --dry-run=false`는 limit과 매핑 줄을 지우므로** dry-run 출력과 `--path`를 먼저 확인합니다([부가 기능 가이드](/oss/nfs-quota-agent/features)).
