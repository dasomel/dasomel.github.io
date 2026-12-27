---
title: 기능 및 CRD 가이드
description: QuotaPolicy CRD 사양과 우선순위, PV annotation, Kubernetes Events, Prometheus 메트릭 정리.
project: NFS Quota Agent
path: nfs-quota-agent/feature-guide
order: 1302
lastModified: 2026-12-28
---

# 기능 및 CRD 가이드

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

에이전트의 기본 동작은 **PV capacity를 그대로 파일시스템 hard limit으로 적용**하는 것입니다. 이 문서는 그 위에 얹히는 선언적 정책(`QuotaPolicy`), 결과를 확인하는 수단(PV annotation, Events, 메트릭)을 정리합니다.

## QuotaPolicy CRD

`QuotaPolicy`는 PVC가 요청한 용량만 따르지 않고 네임스페이스 단위로 quota의 기본값·최소·최대를 선언하는 CRD입니다. 기본 비활성이며 API는 아직 `v1alpha1`이라 v1.0 전에 호환되지 않게 바뀔 수 있습니다.

| 항목 | 값 |
|---|---|
| API | `quota.nfs.io/v1alpha1`, kind `QuotaPolicy` |
| 범위 | Namespaced, shortName `qp` |
| 활성화 | `--enable-quota-policy` / Helm `quotaPolicy.enabled=true` |
| CRD 설치 | chart의 `crds/`로 설치됨 — `helm upgrade`로 갱신되지 않고 `helm uninstall`로 삭제되지도 않음 |

### Spec

```yaml
apiVersion: quota.nfs.io/v1alpha1
kind: QuotaPolicy
metadata:
  name: team-a-default
  namespace: team-a
spec:
  selector: {}          # 비어 있으면 네임스페이스의 모든 PVC
  priority: 100         # 기본 100, 낮을수록 우선
  defaultQuota: 5Gi     # PV에 요청 용량이 없을 때 사용
  minQuota: 1Gi         # 이보다 작으면 올림
  maxQuota: 20Gi        # 이보다 크면 enforceMax에 따라 처리
  enforceMax: true      # 기본 true: maxQuota로 잘라냄 / false: 기록만
```

| 필드 | 설명 |
|---|---|
| `selector.pvcName` | 특정 PVC 이름 하나 |
| `selector.labelSelector` | PVC 라벨 셀렉터 (`pvcName`과 동시에 쓸 수 없음) |
| `selector.storageClassNames` | 추가 AND 조건. 바인딩된 PV의 `spec.storageClassName`에서만 읽으며 StorageClass 객체 조회나 추가 RBAC는 없음 |
| `priority` | 같은 구체성끼리의 우선순위, 0 이상 |
| `defaultQuota` / `minQuota` / `maxQuota` | quantity 값, 음수 불가 |
| `enforceMax` | `maxQuota`를 강제 상한으로 쓸지 여부 |

API 서버가 CEL 규칙으로 `minQuota <= maxQuota`, `minQuota <= defaultQuota <= maxQuota`를 검사하므로 뒤집힌 spec은 apply 단계에서 거부됩니다.

### 우선순위 결정

한 PVC에 여러 정책이 매칭되면 다음 순서로 하나를 고릅니다.

1. 셀렉터 구체성: `PVCName` > `LabelSelector` > `NamespaceWide`(빈 셀렉터)
2. 같은 구체성이면 `priority` 값이 **낮은** 정책
3. 그래도 같으면 이름이 사전순으로 가장 앞선 정책

### 유효 quota 계산

선택된 정책으로 실제 적용할 크기를 정하는 순서입니다.

1. PV capacity에서 시작합니다. capacity가 0 이하이고 `defaultQuota`가 있으면 그 값을 씁니다.
2. `minQuota`보다 작으면 `minQuota`로 올립니다.
3. `maxQuota`보다 크고 `enforceMax: true`면 `maxQuota`로 줄입니다. `enforceMax: false`면 값은 그대로 두고 초과 사실만 기록합니다.

적용된 결정은 PV의 `nfs.io/policy-decision` annotation에 `정책이름/generation/결과/결정ID` 형식으로 남습니다.

### Status

```bash
kubectl get quotapolicy -n team-a
kubectl get qp team-a-default -n team-a -o yaml
```

- `status.conditions`: `Ready`, `Applied`, `Degraded`, `Drifted`, `LimitRangeConflict`, 그리고 `storageClassNames`를 쓰는 정책의 `StorageClassBinding`
- 카운터: `matchedClaims`, `appliedClaims`, `shadowedClaims`(다른 정책에 밀린 수)
- 목록: `failingClaims`, `driftedClaims`, `matchedClaimSample` — 개수가 제한된 최근 샘플만 유지

DaemonSet이 여러 NFS 서버 노드에서 돌면 각 노드가 같은 정책의 status를 서로 다른 일부 시야로 덮어쓰게 됩니다. 그래서 status write-back은 `--quota-policy-single-writer`(Helm `quotaPolicy.singleWriter=true`)를 켠 인스턴스만 수행합니다. 클러스터에서 QuotaPolicy를 켠 에이전트가 정확히 하나일 때만 켭니다. quota 강제 자체는 이 설정과 무관하게 동작합니다.

Web UI의 **Quota Policies** 탭과 `/api/quota-policies`는 CRD를 읽기만 하는 화면입니다. 정책 생성·수정은 `kubectl`이나 GitOps로만 합니다.

### Advisory namespace 정책과의 차이

`--enable-policy`(Helm `policy.enabled`)는 LimitRange, ResourceQuota, namespace annotation(`nfs.io/default-quota`, `nfs.io/max-quota`)을 읽어 Web UI의 Policies/Violations 화면에 **보여주기만** 합니다. 이 뷰는 quota 크기에 영향을 주지 않습니다. 실제로 상한·하한을 강제하려면 `QuotaPolicy`를 사용합니다. 에이전트가 LimitRange를 참조하는 경우는 `QuotaPolicy`의 `LimitRangeConflict` 조건을 계산할 때뿐입니다.

## PV annotation

| Annotation | 기록 주체 | 의미 |
|---|---|---|
| `nfs.io/project-name` | 사용자(선택) | project 이름 지정. `Project`, `#` 또는 `-`로 시작하는 값은 `repquota -P` 출력과 충돌하므로 거부 |
| `nfs.io/quota-status` | 에이전트 | `applied`(limit을 설정·read-back했고 마지막 확인 때 강제됨), `failed`. 없으면 미처리 |
| `nfs.io/quota-status-reason` | 에이전트 | `failed`일 때만 설정되는 원인 값(v0.7.0, 아래 표. `UnsafePath`·`PathOverlap`은 v0.7.1) |
| `nfs.io/enforced-limit-bytes` | 에이전트 | 파일시스템에 실제 적용된 hard limit(바이트). KiB 내림이나 정책 적용으로 PV capacity와 다를 수 있음 |
| `nfs.io/policy-decision` | 에이전트 | 적용된 QuotaPolicy 결정. 정책이 없으면 제거 |

```bash
kubectl get pv -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.annotations.nfs\.io/quota-status}{"\t"}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}{end}'
```

`failed`의 원인 값은 다음과 같습니다. 모르는 값이나 값이 없는 경우는 `EnforcementFailed`처럼 다룹니다.

| Reason | 원인 | limit 적용 여부 |
|---|---|---|
| `LimitsNotEnforced` | 파일시스템에 quota가 없거나 강제하지 않음 | 없음 |
| `UnsafeShrinkRejected` | 새 limit이 사용량보다 작거나 사용량을 읽지 못함 | 이전 limit(있었다면) |
| `EnforcementFailed` | 설정 또는 read-back 실패 | 알 수 없음 |
| `FilesystemUnavailable` | 볼륨 디렉터리가 사라짐 | 없음 |
| `UnsafePath` | PV 경로에 `..`·심볼릭 링크가 있거나 export 전체·바깥, 디렉터리가 아님 | 이 거부로는 설정하지 않음(이전 limit은 유지) |
| `PathOverlap` | 디렉터리가 다른 Bound PV의 디렉터리를 포함하거나, basename 매핑이 다른 PV의 디렉터리나 그 상위에 떨어짐 | 이 거부로는 설정하지 않음(이전 limit은 유지, 거부 중에는 크기 변경 불가) |
| `PolicyUnavailable` | 정책·PVC 라벨을 읽지 못해 요청할 크기가 걸린 limit과 다르거나, limit을 읽지 못함 | 기존 값 유지(읽지 못하면 알 수 없음) |
| `ProjectIDExhausted` | 빈 project ID가 없음 | 이전 limit(있었다면) |
| `StorageClassBindingPathFallbackRejected` | StorageClass 조건 정책이 걸리는데 PV 경로가 `--nfs-server-path` 밖 | 이전 limit(있었다면) |

## Kubernetes Events

`--enable-events`(Helm `events.enabled=true`)를 켜면 PV를 대상으로 `events.k8s.io/v1` Event를 발행합니다. reporting controller는 `nfs-quota-agent`이며, 같은 메시지는 일정 시간(sync 주기의 두 배) 안에서 중복 억제됩니다.

| Reason | 상황 |
|---|---|
| `QuotaApplied` / `QuotaApplyFailed` | quota 적용 성공 / 실패(limit이 강제되지 않거나 경로를 거부한 경우 포함) |
| `QuotaVerificationFailed` | 적용 후 read-back 불일치 |
| `PolicyClamped` / `PolicyRejected` | QuotaPolicy가 `maxQuota`로 크기를 줄임 / StorageClass 바인딩 경로에서 적용 거부 |
| `QuotaShrinkRejected` | 현재 사용량보다 작은 limit으로의 축소 거부(전환 시 한 번) |
| `QuotaDrifted` | 디스크의 limit이 에이전트가 적용한 값과 달라짐(`QuotaPolicy`가 적용된 PV만 검사) |
| `QuotaNearLimit` | 표본 사용량이 limit의 90% 초과 100% 미만(v0.7.1) |
| `QuotaExceeded` | 표본 사용량이 limit 이상(v0.7.1) |
| `UsageAboveLimit` | 적용한 limit보다 많은 데이터가 이미 있음. 적용할 때만 판정(v0.7.1) |

`QuotaNearLimit`·`QuotaExceeded`는 v0.7.0까지는 발행되지 않았고 v0.7.1에서 발행됩니다. 백그라운드 사용량 표본을 쓰므로 메트릭 endpoint가 켜져 있어야 합니다. 같은 볼륨은 하루에 한 번까지만 다시 알리고(사용률이 85% 아래로 내려가면 초기화), 표본 하나당 최대 50개입니다. 상태는 메모리에만 있어 재시작·failover 후 다시 한 번 알립니다.

Helm에서 켜면 ClusterRole에 `events.k8s.io` create/patch 권한이 추가됩니다. PV는 클러스터 범위 객체라서 Event는 에이전트를 설치한 곳과 무관하게 `default` 네임스페이스에 만들어집니다. `default` 네임스페이스나 클러스터 전체의 events를 읽을 수 있는 사용자는 모든 PV의 quota Event를 볼 수 있습니다. 멀티테넌트 클러스터에서는 이 점을 검토한 뒤 켭니다.

## Prometheus 메트릭

메트릭 서버(`--metrics-addr`, 기본 `:9090`)의 `/metrics`에서 노출합니다.

| 분류 | 메트릭 |
|---|---|
| 디스크 | `nfs_disk_total_bytes`, `nfs_disk_used_bytes`, `nfs_disk_available_bytes`, `nfs_disk_used_percent` (label `path`) |
| 디렉터리별 | `nfs_quota_used_bytes`, `nfs_quota_limit_bytes`, `nfs_quota_used_percent` (label `directory`, `pv`, `pvc`, `namespace`(v0.7.1)) |
| 요약 | `nfs_quota_directories_total`, `nfs_quota_warning_count`(90% 이상 100% 미만), `nfs_quota_exceeded_count`(100% 이상), `nfs_quota_applied_total` |
| 상태·강제(v0.7.1) | `nfs_quota_agent_pv_status{status,reason}`, `nfs_quota_agent_limits_enforced`, `nfs_quota_agent_limits_enforcement_checked`, `nfs_quota_report_available`, `nfs_quota_usage_sample_timestamp_seconds`, `nfs_quota_agent_usage_above_limit_total` |
| 에이전트 | `nfs_quota_agent_info{version}`, `nfs_quota_agent_ha_active`, `nfs_quota_agent_last_full_sync_timestamp_seconds` |
| reconcile | `nfs_quota_agent_reconcile_total`, `_errors_total`, `_queue_depth`, `_duration_seconds_sum`, `_retries_total{reason}`, `_backoff_seconds`(히스토그램), `_phase_duration_seconds{phase}`(v0.6.0, 히스토그램) |
| 검증·가드 | `nfs_quota_agent_verification_failures_total`, `nfs_quota_agent_shrink_guard_primed`, `nfs_quota_agent_shrink_guard_prime_failures_total`, `nfs_quota_agent_storage_class_binding_rejections_total` |

`_phase_duration_seconds`의 `phase`는 `lock_wait`, `apply`, `verify`, `status_update`, `other`입니다. 이 히스토그램은 scrape마다 새로 계산되고, 에이전트 상태 메트릭은 30초 캐시를 씁니다. 디스크·사용량 메트릭은 v0.7.1부터 `--sync-interval`마다 백그라운드에서 수집한 마지막 표본이며 첫 표본 전에는 없습니다.

- limit을 읽지 못한 볼륨은 `limit_bytes`·`used_percent` 표본이 없고 `warning_count`·`exceeded_count`도 내지 않습니다. "0"이 아니라 알 수 없음입니다(`nfs_quota_report_available 0`).
- `namespace`를 claim의 것으로 유지하려면 `honor_labels: true`(chart ServiceMonitor의 `honorLabels` 기본값)로 scrape합니다.
- PV가 없고 basename이 같은 디렉터리들은 시리즈 하나(limit이 있는 것, 그다음 사용률이 높은 것)로만 나옵니다.

알림 규칙과 대시보드는 [운영 및 모니터링](/oss/nfs-quota-agent/operations)을 참고하세요.
