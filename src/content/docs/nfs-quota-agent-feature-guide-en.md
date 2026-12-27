---
title: Features & CRD Guide
description: QuotaPolicy CRD spec and precedence, PV annotations, Kubernetes Events, and Prometheus metrics.
project: NFS Quota Agent
path: nfs-quota-agent/feature-guide
order: 1302
lastModified: 2026-12-28
---

# Features & CRD Guide

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

By default the agent **applies the PV capacity as the filesystem hard limit**. This page covers the declarative policy layered on top of that (`QuotaPolicy`) and the ways to observe results (PV annotations, Events, metrics).

## QuotaPolicy CRD

`QuotaPolicy` declares default, minimum and maximum quotas per namespace instead of relying only on each PVC's requested capacity. It is disabled by default, and the API is still `v1alpha1`, so it may change incompatibly before v1.0.

| Item | Value |
|---|---|
| API | `quota.nfs.io/v1alpha1`, kind `QuotaPolicy` |
| Scope | Namespaced, shortName `qp` |
| Enable | `--enable-quota-policy` / Helm `quotaPolicy.enabled=true` |
| CRD install | Installed from the chart's `crds/`; not updated by `helm upgrade` and not removed by `helm uninstall` |

### Spec

```yaml
apiVersion: quota.nfs.io/v1alpha1
kind: QuotaPolicy
metadata:
  name: team-a-default
  namespace: team-a
spec:
  selector: {}          # empty = every PVC in the namespace
  priority: 100         # default 100, lower wins
  defaultQuota: 5Gi     # used when the PV has no requested capacity
  minQuota: 1Gi         # raised to this if smaller
  maxQuota: 20Gi        # handled according to enforceMax if larger
  enforceMax: true      # default true: clamp to maxQuota / false: record only
```

| Field | Description |
|---|---|
| `selector.pvcName` | A single PVC by name |
| `selector.labelSelector` | PVC label selector (cannot be combined with `pvcName`) |
| `selector.storageClassNames` | Additional AND condition, read only from the bound PV's `spec.storageClassName`; no StorageClass lookup or extra RBAC |
| `priority` | Tie-breaker among equally specific matches, 0 or higher |
| `defaultQuota` / `minQuota` / `maxQuota` | Quantities, must not be negative |
| `enforceMax` | Whether `maxQuota` is a hard cap |

The API server checks `minQuota <= maxQuota` and `minQuota <= defaultQuota <= maxQuota` with CEL rules, so an inverted spec is rejected at apply time.

### Precedence

When several policies match one PVC, one is chosen in this order:

1. Selector specificity: `PVCName` > `LabelSelector` > `NamespaceWide` (empty selector)
2. Among equal specificity, the **lower** `priority` value
3. If still tied, the lexicographically smallest policy name

### Effective Quota

How the winning policy turns into the enforced size:

1. Start from the PV capacity. If it is 0 or less and `defaultQuota` is set, use that instead.
2. If below `minQuota`, raise to `minQuota`.
3. If above `maxQuota` and `enforceMax: true`, clamp to `maxQuota`. With `enforceMax: false`, the value is left unchanged and only the overage is recorded.

The applied decision is written to the PV's `nfs.io/policy-decision` annotation as `policy-name/generation/outcome/decision-id`.

### Status

```bash
kubectl get quotapolicy -n team-a
kubectl get qp team-a-default -n team-a -o yaml
```

- `status.conditions`: `Ready`, `Applied`, `Degraded`, `Drifted`, `LimitRangeConflict`, plus `StorageClassBinding` for policies that use `storageClassNames`
- Counters: `matchedClaims`, `appliedClaims`, `shadowedClaims` (claims won by another policy)
- Lists: `failingClaims`, `driftedClaims`, `matchedClaimSample`, kept as bounded recent samples

When the DaemonSet runs on several NFS server nodes, each node would overwrite the same policy's status with its own partial view. Status write-back is therefore done only by an instance with `--quota-policy-single-writer` (Helm `quotaPolicy.singleWriter=true`). Enable it only when exactly one QuotaPolicy-enabled agent runs in the cluster. Enforcement itself works regardless of this setting.

The Web UI's **Quota Policies** tab and `/api/quota-policies` only read the CRD. Policies are created and changed through `kubectl` or GitOps.

### Difference from the Advisory Namespace Policy

`--enable-policy` (Helm `policy.enabled`) reads LimitRange, ResourceQuota and namespace annotations (`nfs.io/default-quota`, `nfs.io/max-quota`) and **only displays** them in the Web UI's Policies/Violations views. That view does not affect quota size. To actually enforce bounds, use `QuotaPolicy`. The only place the agent consults LimitRange is when computing a `QuotaPolicy`'s `LimitRangeConflict` condition.

## PV Annotations

| Annotation | Written by | Meaning |
|---|---|---|
| `nfs.io/project-name` | User (optional) | Project name override. Values equal to `Project` or starting with `#` or `-` collide with `repquota -P` output and are rejected |
| `nfs.io/quota-status` | Agent | `applied` (limit set, read back, and enforced at the last check), `failed`. Absent means not processed |
| `nfs.io/quota-status-reason` | Agent | Cause, set only while `failed` (v0.7.0, table below; `UnsafePath` and `PathOverlap` since v0.7.1) |
| `nfs.io/enforced-limit-bytes` | Agent | Hard limit actually enforced on the filesystem, in bytes; may differ from PV capacity because of KiB flooring or a policy |
| `nfs.io/policy-decision` | Agent | The applied QuotaPolicy decision; removed when no policy applies |

```bash
kubectl get pv -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.annotations.nfs\.io/quota-status}{"\t"}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}{end}'
```

The causes of `failed` are listed below. Treat an unknown or missing value like `EnforcementFailed`.

| Reason | Cause | Is a limit in force? |
|---|---|---|
| `LimitsNotEnforced` | The filesystem has no quota or does not enforce it | No |
| `UnsafeShrinkRejected` | The new limit is below usage, or usage could not be read | The previous one, if any |
| `EnforcementFailed` | Setting the limit or reading it back failed | Unknown |
| `FilesystemUnavailable` | The volume directory is gone | No |
| `UnsafePath` | The PV path has `..` or a symbolic link, is the whole export or outside it, or is not a directory | This refusal sets none (an earlier one stays) |
| `PathOverlap` | The directory contains another bound PV's, or a basename mapping lands on or above a directory another PV names | This refusal sets none (an earlier one stays and cannot be resized while refused) |
| `PolicyUnavailable` | Policies or PVC labels could not be read and the requested size differs from the limit in force, or that limit could not be read | The existing one (unknown if unreadable) |
| `ProjectIDExhausted` | No free project ID | The previous one, if any |
| `StorageClassBindingPathFallbackRejected` | A StorageClass-restricted policy applies but the PV path is outside `--nfs-server-path` | The previous one, if any |

## Kubernetes Events

With `--enable-events` (Helm `events.enabled=true`) the agent emits `events.k8s.io/v1` Events on PVs. The reporting controller is `nfs-quota-agent`, and identical messages are de-duplicated within a window of twice the sync interval.

| Reason | When |
|---|---|
| `QuotaApplied` / `QuotaApplyFailed` | Quota apply succeeded / failed (including limits not enforced and refused paths) |
| `QuotaVerificationFailed` | Read-back after apply did not match |
| `PolicyClamped` / `PolicyRejected` | A QuotaPolicy clamped the size to `maxQuota` / rejected on the StorageClass binding path |
| `QuotaShrinkRejected` | A shrink below current usage was refused (once per transition) |
| `QuotaDrifted` | The on-disk limit no longer matches what the agent applied (checked only for PVs governed by a `QuotaPolicy`) |
| `QuotaNearLimit` | Sampled usage above 90% of the limit and below 100% (v0.7.1) |
| `QuotaExceeded` | Sampled usage at or above the limit (v0.7.1) |
| `UsageAboveLimit` | The volume already holds more than the limit just applied; judged only at apply time (v0.7.1) |

`QuotaNearLimit` and `QuotaExceeded` were not emitted up to v0.7.0 and are since v0.7.1. They come from the background usage sample, so the metrics endpoint must be on. A volume is announced again at most daily (reset once usage falls below 85%), with at most 50 per sample. The state is in memory, so volumes are announced once more after a restart or failover.

Enabling this in Helm adds an `events.k8s.io` create/patch rule to the ClusterRole. Because PVs are cluster-scoped, these Events are created in the `default` namespace wherever the agent is installed. Anyone who can read events in `default`, or cluster-wide, can see quota Events for every PV. Review this before enabling it on a multi-tenant cluster.

## Prometheus Metrics

Served at `/metrics` on the metrics server (`--metrics-addr`, default `:9090`).

| Group | Metrics |
|---|---|
| Disk | `nfs_disk_total_bytes`, `nfs_disk_used_bytes`, `nfs_disk_available_bytes`, `nfs_disk_used_percent` (label `path`) |
| Per directory | `nfs_quota_used_bytes`, `nfs_quota_limit_bytes`, `nfs_quota_used_percent` (labels `directory`, `pv`, `pvc`, `namespace` (v0.7.1)) |
| Summary | `nfs_quota_directories_total`, `nfs_quota_warning_count` (90% up to 100%), `nfs_quota_exceeded_count` (100% or more), `nfs_quota_applied_total` |
| Status and enforcement (v0.7.1) | `nfs_quota_agent_pv_status{status,reason}`, `nfs_quota_agent_limits_enforced`, `nfs_quota_agent_limits_enforcement_checked`, `nfs_quota_report_available`, `nfs_quota_usage_sample_timestamp_seconds`, `nfs_quota_agent_usage_above_limit_total` |
| Agent | `nfs_quota_agent_info{version}`, `nfs_quota_agent_ha_active`, `nfs_quota_agent_last_full_sync_timestamp_seconds` |
| Reconcile | `nfs_quota_agent_reconcile_total`, `_errors_total`, `_queue_depth`, `_duration_seconds_sum`, `_retries_total{reason}`, `_backoff_seconds` (histogram), `_phase_duration_seconds{phase}` (v0.6.0, histogram) |
| Verification and guards | `nfs_quota_agent_verification_failures_total`, `nfs_quota_agent_shrink_guard_primed`, `nfs_quota_agent_shrink_guard_prime_failures_total`, `nfs_quota_agent_storage_class_binding_rejections_total` |

The `phase` label of `_phase_duration_seconds` is one of `lock_wait`, `apply`, `verify`, `status_update`, `other`. That histogram is computed fresh on every scrape, while the agent state metrics use a 30-second cache. Since v0.7.1 the disk and usage metrics are the last sample collected in the background every `--sync-interval`, and are absent before the first one.

- A volume whose limit was not read has no `limit_bytes` or `used_percent` sample, and `warning_count` and `exceeded_count` are not emitted. That is unknown, not zero (`nfs_quota_report_available 0`).
- Scrape with `honor_labels: true` (the chart ServiceMonitor's `honorLabels` default) to keep the claim's `namespace`.
- Directories with no PV and the same basename share one series (the one with a limit, then the highest percentage).

For alert rules and dashboards, see [Operations & Monitoring](/oss/en/nfs-quota-agent/operations).
