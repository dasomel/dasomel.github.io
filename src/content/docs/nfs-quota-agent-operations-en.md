---
title: Operations & Monitoring
description: Health checks, built-in alert rules and Grafana dashboard, API limit tuning, HA operation, and per-filesystem troubleshooting.
project: NFS Quota Agent
path: nfs-quota-agent/operations
order: 1304
lastModified: 2026-12-27
---

# Operations & Monitoring

> Based on nfs-quota-agent v0.7.0 (released 2026-12-23) · checked 2026-12-27

Signals, alerts, tuning points and troubleshooting steps for running NFS Quota Agent. For the full metric list, see [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide).

## Health Checks

The metrics server (default `:9090`) serves three endpoints, and the Helm chart uses them for startup, liveness and readiness probes.

| Endpoint | Purpose | Fails when |
|---|---|---|
| `/metrics` | Prometheus scrape | — |
| `/health` | startup, liveness | The periodic sync heartbeat has stalled for more than 4× `--sync-interval` (at least 5 minutes is allowed until the first sync ends). The heartbeat is recorded per PV |
| `/ready` | readiness | Filesystem not detected, quota subsystem unavailable, limits not enforced (when HA active), export path not accessible, initial sync not done, or 3 consecutive sync failures |

The startup probe allows about 5 minutes by default (10s × 30) for the agent to start serving `/health`. The failure reason is returned as plain text in the response body.

## Alerts and Dashboard

`metrics.prometheusRule.enabled=true` deploys these built-in rules.

| Alert | Condition | Severity |
|---|---|---|
| `NFSQuotaUsageHigh` | `nfs_quota_used_percent > 90` for 5m | warning |
| `NFSQuotaUsageExceeded` | `nfs_quota_used_percent >= 100` for 5m | critical |
| `NFSQuotaAgentDown` | `absent(nfs_quota_agent_info) == 1` for 1m | critical |

Examples of additional operational rules (not shipped by the repository):

```yaml
groups:
- name: nfs-quota-agent-extra
  rules:
  - alert: NFSQuotaFullSyncStale
    expr: time() - nfs_quota_agent_last_full_sync_timestamp_seconds > 300
    for: 5m
    labels:
      severity: warning
  - alert: NFSQuotaVerificationFailures
    expr: increase(nfs_quota_agent_verification_failures_total[15m]) > 0
    labels:
      severity: warning
  - alert: NFSQuotaReconcileErrors
    expr: increase(nfs_quota_agent_reconcile_errors_total[15m]) > 0
    labels:
      severity: warning
```

With `dashboard.enabled=true`, a ConfigMap holding the Grafana dashboard JSON is deployed with the `grafana_dashboard: "1"` label so a Grafana sidecar can pick it up. Enable the ServiceMonitor with `metrics.serviceMonitor.enabled`.

### Default Dashboard Layout

The dashboard is titled "NFS Quota Agent" (uid `nfs-quota-agent`) and takes its Prometheus data source through the `DS_PROMETHEUS` variable.

| Row | Panels |
|---|---|
| Overview & Health | Agent status per node, exceeded quotas, quotas above 80%, total quota directories |
| PV Quota Usage | Per-PV used vs limit, per-PV usage %, table of used / limit / % |
| Reconcile & Controller Health | Average reconcile duration, reconcile error and verification failure rates, queue depth, retries by reason and average backoff |
| Policy & Host Storage | StorageClass binding rejections by reason, NFS server disk usage |

- The per-node agent status panel uses the `node` label added by the ServiceMonitor. When scraped without the ServiceMonitor, that panel is not split by node.
- The "Near-Limit" panel counts above 80% and below 100% in its own query. That differs from the `nfs_quota_warning_count` metric (90% threshold), so the two numbers can disagree.
- Retry reason labels are `apply_error`, `verify_failed` and `policy_snapshot_pending`.
- The binary in the container image has no version injected, so `nfs_quota_agent_info{version}` reads `dev`. Check the version through the image tag or digest.

## Performance Tuning

Points to check when there are many PVs or PVs are created in bursts.

- **Kubernetes API limits**: since v0.6.0 the default QPS/burst is 50/100. If client-side rate-limit waits are the bottleneck, adjust `--kube-api-qps` / `--kube-api-burst` (Helm `kubeAPI.qps` / `kubeAPI.burst`). To reduce API server load, `5` / `10` matches the client-go defaults.
- **Per-phase timing**: `nfs_quota_agent_reconcile_phase_duration_seconds{phase}` shows where time goes. A large `lock_wait` means waiting on the global lock; `apply` is quota commands and project-file writes; `verify` is the read-back; `status_update` is the PV annotation update (including API limiter waits).
- **Queue state**: watch retries with `nfs_quota_agent_reconcile_queue_depth`, `_retries_total{reason}` and `_backoff_seconds`.
- **Mapping cache**: if you suspect external edits to `/etc/projects` / `/etc/projid` are not picked up, set `NFS_QUOTA_DISABLE_MAPPING_CACHE=1` to turn the cache off and compare.

## HA (Active/Standby) Operation

For an active/standby NFS server pair, have the external HA tool (a Pacemaker resource agent, DRBD promote/demote hooks, etc.) create a marker file only on the active node, and point the agent at it with `ha.activeFile`.

```yaml
ha:
  activeFile: /var/lib/nfs-quota-agent/ha-active   # container-side path (under state.path)
```

- The path must be the **container-side path**. A host path will never be found, and the agent silently stays standby.
- The agent checks the file every 2 seconds and, on a standby-to-active transition, reconciles immediately instead of waiting for the next sync tick.
- Check the state with `nfs_quota_agent_ha_active` (1 = active, 0 = standby); it is always 1 when HA is not configured.
- The agent does no fencing or data replication; preventing split-brain is the HA layer's job.

## Troubleshooting

### Zero pods after install

If `helm install` succeeded but there are no pods, Pod Security Admission most likely rejected the privileged pod, or no node matches `nodeSelector`. The rejection reason is recorded on the DaemonSet's events, not on a pod.

```bash
kubectl -n nfs-quota-agent describe daemonset nfs-quota-agent
kubectl -n nfs-quota-agent get events --field-selector reason=FailedCreate
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged
kubectl get nodes -l nfs-server=true
```

For the full privilege requirements, see [Security & Release Verification](/oss/en/nfs-quota-agent/security).

### Quota not applied (`nfs.io/quota-status=failed` or absent)

For `failed`, check `nfs.io/quota-status-reason` first (values are explained in the [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide)).

```bash
kubectl -n nfs-quota-agent logs -l app.kubernetes.io/name=nfs-quota-agent
kubectl get pv -o jsonpath='{range .items[*]}{.metadata.name}: {.metadata.annotations.nfs\.io/quota-status}{"\n"}{end}'

# Check quota state on the server
xfs_quota -x -f -c 'state -p' /data          # XFS and ext4: expect "Enforcement: ON"
quotaon -p /data; tune2fs -l /dev/sdb1 | grep -i project   # ext4
btrfs qgroup show -re /data                   # Btrfs
```

- Confirm the provisioner name matches the PV (`--provisioner-name`), and for static PVs that `--process-all-nfs` is on.
- Confirm the PV path is under `--nfs-server-path` and the translated path under `--nfs-base-path` exists in the container.
- The `/ready` response body shows the failure reason directly.
- A "NFS path does not match server path prefix" warning in the logs means the PV path does not start with `--nfs-server-path` and was handled with the basename fallback. Different PVs can then map to the same directory, so fix `--nfs-server-path`.
- "Inconsistent project identity files detected" at startup means a project ID is present in only one of `/etc/projects` and `/etc/projid`. The agent does not repair this; reconcile the two files manually.

### Per-filesystem checks

- **XFS**: without a `prjquota` mount limits are not enforced and the agent does not become Ready (`LimitsNotEnforced`). A remount does not turn it on; stop the agent first, then unmount and mount again ([Installation & Setup](/oss/en/nfs-quota-agent/getting-started)).
- **ext4**: `tune2fs -l` features must include `project`, and a `prjquota` mount is required. On minimal kernels check the `quota_tree` / `quota_v2` modules. Root workloads bypass the hard limit, so confirm `root_squash`.
- **Btrfs**: `btrfs quota enable` must be done and each PV directory must be a subvolume.

### Verification failures and rejected shrinks

- A `QuotaVerificationFailed` Event or a rising `verification_failures_total`: the apply command succeeded, but the quota tool reports a different value. Compare the server's quota report with the contents of `/etc/projects` / `/etc/projid`.
- `QuotaShrinkRejected`: the new limit was below current usage, so the previous limit stays. It clears on the next reconcile once data is reduced or the limit is raised again.

### Upgrade notes

- Upgrade the chart and the image together.
- Before moving from v0.6.0 to v0.7.0, confirm limits are enforced on every NFS server node; otherwise the agent will not become Ready after the upgrade.
- Dashboard write requests from another origin get 403. A reverse proxy in front of the UI must preserve the `Host` header.
- `helm upgrade` does not update the `QuotaPolicy` CRD under `crds/`. When moving to a release that changes the CRD schema, apply the CRD separately.
- The DaemonSet is replaced node by node with RollingUpdate; quota application on that node pauses briefly during the swap. Limits already set on the filesystem stay in place.
