---
title: Helm Values Reference
description: Every value of the nfs-quota-agent Helm chart, the container arguments and resources it renders, render-time validation and RBAC rules.
project: NFS Quota Agent
path: nfs-quota-agent/helm-values
order: 1308
lastModified: 2026-12-28
---

# Helm Values Reference

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

This page lists each value's default and what actually gets rendered, based on `values.yaml`, `values.schema.json` and the templates of `charts/nfs-quota-agent` (version and appVersion 0.7.1). For the install procedure see [Installation & Setup](/oss/en/nfs-quota-agent/getting-started); for the binary flags themselves see the [CLI Reference](/oss/en/nfs-quota-agent/cli-reference).

## Rendered Resources

| Resource | Condition |
|---|---|
| DaemonSet | always |
| ServiceAccount | `serviceAccount.create: true` (default) |
| ClusterRole, ClusterRoleBinding | always (some rules are added by feature values) |
| Service | `service.enabled: true` (default) |
| PodDisruptionBudget | `podDisruptionBudget.enabled: true` (default) |
| NetworkPolicy | `networkPolicy.enabled: true` |
| ServiceMonitor, PrometheusRule | `metrics.serviceMonitor.enabled`, `metrics.prometheusRule.enabled` |
| Grafana dashboard ConfigMap | `dashboard.enabled: true` |
| `QuotaPolicy` CRD | once, from the chart's `crds/` on first install (untouched on upgrade and uninstall) |

`helm upgrade` does not update the CRD. Coming from v0.6.0, apply it before upgrading (coming from v0.7.0, only field descriptions changed).

```bash
helm show crds oci://ghcr.io/dasomel/charts/nfs-quota-agent --version 0.7.1 | kubectl apply -f -
```

## Settings Rejected at Render Time

These make `helm install` / `template` fail immediately through a template `fail`.

| Condition | Reason |
|---|---|
| empty `nodeSelector` | keeps the privileged, hostPath-backed DaemonSet off every other node |
| `updateStrategy.rollingUpdate.maxSurge` set | prevents two agents on one node writing `/etc/projects` / `/etc/projid` at once during a rollout |
| `image.digest` not matching `^sha256:[a-f0-9]{64}$` | prevents an invalid image reference |
| `metrics.serviceMonitor.enabled` or `metrics.prometheusRule.enabled` with an empty `config.metricsAddr` | there is no endpoint to scrape |
| `metrics.prometheusRule.enabled` with a `syncStaleSeconds` that is not a positive whole number, or no threshold derivable from `config.syncInterval` | the stale-sync alerts need a threshold |

### values.schema.json Validation (v0.7.1)

`values.schema.json` checks values at `install`, `upgrade`, `lint` and `template`. Unknown (misspelled) keys are not rejected. A feature's keys are checked only while it is on. Run the upgrade with `--dry-run` first and fix the named key.

| Target | Rule |
|---|---|
| on/off keys | strings such as `"false"`, `"0"`, `"no"`, `"off"` are rejected (they used to turn the feature on) |
| `image.repository` / `image.tag` / `image.pullPolicy` | non-empty string / a string when there is no digest (`--set image.tag=306` is rejected, use `--set-string`) / `Always`, `Never`, `IfNotPresent` |
| `config.nfsBasePath`, `state.path` | non-empty string; the agent refuses a relative path beginning with `-` |
| `config.syncInterval`, `cleanup.interval`, `history.interval` | positive Go duration (`30s`, `1h30m`, no `d` unit) |
| `cleanup.gracePeriod`, `history.retention` | Go duration; negative allowed |
| `config.metricsAddr` | `host:port` or `:port` (1-65535), or empty, `false`, `0`, `null` |
| `kubeAPI.qps` / `kubeAPI.burst` | number above 0 / integer of at least 1 |
| `webUI.addr` (when on), `service.port` / `service.uiPort` (when the Service is on) | a valid port |
| `audit.hostPath`, `state.hostPath`, `nfsExport.hostPath` | absolute path |
| `audit.logPath`, `history.path` | non-empty when a string |
| `service.type`, `updateStrategy.type` | allowed enum |
| `probes.*` (when rendered) | integers of 0 or more |
| `metrics.serviceMonitor.honorLabels` | boolean |

## Image and Common

| Key | Default | Description |
|---|---|---|
| `image.repository` | `ghcr.io/dasomel/nfs-quota-agent` | image repository |
| `image.tag` | `""` | chart `appVersion` (0.7.1) when empty; a string |
| `image.digest` | `""` | when set, rendered as `repository@sha256:...` and `tag` is ignored |
| `image.pullPolicy` | `IfNotPresent` | |
| `imagePullSecrets` | `[]` | |
| `nameOverride` / `fullnameOverride` | `""` | resource name overrides |

`make update-chart-digest DIGEST=sha256:...` or `IMAGE=<repo:tag>` writes `image.digest` into the values file. With `IMAGE`, `hack/update-chart-digest.py` resolves the digest with whichever of crane, skopeo or docker buildx is on PATH.

## Agent Settings

| Key | Default | Rendered argument |
|---|---|---|
| `config.nfsBasePath` | `/export` | `--nfs-base-path`, and the export volume's mount path |
| `config.nfsServerPath` | `/data` | `--nfs-server-path` |
| `config.provisionerName` | `nfs.csi.k8s.io` | `--provisioner-name` |
| `config.processAllNFS` | `false` | `--process-all-nfs` when `true` |
| `config.syncInterval` | `30s` | `--sync-interval` (positive); alert thresholds derive from it too |
| `config.metricsAddr` | `":9090"` | `--metrics-addr` (always rendered); when empty the endpoint, `/ready`, the `metrics` port, probes, usage sampling and usage Events are all off |
| `kubeAPI.qps` / `kubeAPI.burst` | `null` | `--kube-api-qps` / `--kube-api-burst` only when set (binary defaults 50/100 otherwise) |
| `nfsExport.hostPath` | `/data` | export hostPath volume (`type: Directory`, must already exist) |
| `state.hostPath` | `/var/lib/nfs-quota-agent` | state directory hostPath (`DirectoryOrCreate`), always mounted |
| `state.path` | `/var/lib/nfs-quota-agent` | in-container mount path, also the `--state-dir` value |
| `ha.activeFile` | `""` | `--ha-active-file` when set; must be an in-container path (under `state.path`) |

Up to v0.7.0 the agent still served `:9090` with an empty value. To keep scraping, keep `config.metricsAddr=:9090`. With it empty there are no probes, so a stuck agent is not restarted and reports Ready.

The `metrics` container port number is taken from the digits after `:` in `config.metricsAddr`, and the `http` port from `webUI.addr`. If no number can be read, 9090 and 8080 are used.

## Optional Features

| Key | Default | Rendered argument |
|---|---|---|
| `webUI.enabled` / `webUI.addr` | `false` / `":8080"` | `--enable-ui --ui-addr=...`, `http` container port, Service UI port |
| `webUI.auth.existingSecret` | `""` | only when set and `webUI.enabled`: injects env `NFS_QUOTA_UI_AUTH_TOKEN` through `secretKeyRef` (not a flag). The chart does not create the Secret; empty leaves the API unauthenticated |
| `webUI.auth.secretKey` | `token` | key in that Secret |
| `audit.enabled` | `false` | `--enable-audit --audit-log-path=...` |
| `audit.logPath` | `/var/log/nfs-quota-agent/audit.log` | in-container log file path |
| `audit.hostPath` | `/var/log/nfs-quota-agent` | hostPath mounted at the container's `/var/log/nfs-quota-agent` |
| `cleanup.enabled` | `false` | `--enable-auto-cleanup` plus the three arguments below |
| `cleanup.interval` / `cleanup.gracePeriod` | `1h` / `24h` | `--cleanup-interval`, `--orphan-grace-period` |
| `cleanup.dryRun` | `true` | `--cleanup-dry-run=true` or `--cleanup-dry-run=false` |
| `history.enabled` | `false` | `--enable-history` plus the three arguments below; see the memory note below |
| `history.path` | `/var/lib/nfs-quota-agent/history.json` | `--history-path` (inside the state volume) |
| `history.interval` / `history.retention` | `5m` / `720h` | `--history-interval`, `--history-retention`; all samples are kept for 25 hours, then one an hour up to 8 days and one per 6 hours up to 30 days (at most 400,000 samples) |
| `policy.enabled` | `false` | `--enable-policy` |
| `quotaPolicy.enabled` | `false` | `--enable-quota-policy`, extra RBAC rules |
| `quotaPolicy.singleWriter` | `false` | `--quota-policy-single-writer`, only with `quotaPolicy.enabled` |
| `events.enabled` | `false` | `--enable-events`, extra RBAC rule |

The history memory problem (#355) is fixed in v0.7.1: older samples are thinned and the file is read one sample at a time, so even the first start after the upgrade fits in the default `128Mi`. While you still run v0.6.0 or v0.7.0 with `history.enabled=true`, set `resources.limits.memory` to at least `512Mi`. The release notes say memory use on amd64 and with the Web UI or audit log enabled was not verified.

`history.json` is rewritten in a new layout in v0.7.1. v0.7.0 cannot read it and starts with an empty history, so back it up before upgrading if you may roll back.

`audit.hostPath` is always mounted at the container's `/var/log/nfs-quota-agent`. If `audit.logPath` points to another directory, the log lands outside the hostPath and is lost on restart, so it is safer to keep the directory and change only the file name.

## Pod Placement and Runtime

| Key | Default | Description |
|---|---|---|
| `nodeSelector` | `nfs-server: "true"` | must not be empty |
| `tolerations` | tolerates control-plane `NoSchedule` | key `node-role.kubernetes.io/control-plane`, `Exists` |
| `affinity` | `{}` | |
| `hostPID` | `false` | `hostPID: true` only when `true` |
| `securityContext` | `privileged: true` | container securityContext |
| `podSecurityContext` | `{}` | pod securityContext |
| `podAnnotations` / `podLabels` | `{}` | |
| `resources` | requests `50m`/`64Mi`, limits `100m`/`128Mi` | |
| `updateStrategy` | `RollingUpdate`, `maxUnavailable: 1` | `maxSurge` is rejected |
| `serviceAccount.create` / `.name` / `.annotations` | `true` / `""` / `{}` | |

The container mounts: the export (`config.nfsBasePath`), host `/dev`, `/etc/projects` and `/etc/projid` (`FileOrCreate`), the state directory, and the audit log directory when `audit.enabled`.

### Probes

All probes are rendered only when `config.metricsAddr` is set.

| Probe | Path | Defaults (initialDelay / period / timeout / failureThreshold) |
|---|---|---|
| `probes.startup` | `/health` | 0 / 10 / 5 / 30 (about 5 minutes) |
| `probes.liveness` | `/health` | 0 / 20 / 5 / 3 |
| `probes.readiness` | `/ready` | 0 / 10 / 5 / 3 |

Since v0.7.0 the startup probe uses `/health`: an agent whose limits are not enforced is not Ready but must keep running to report it and recover.

Each probe can be turned off with `enabled: false`. If an install on a non-enforcing node has to become Ready, set `probes.readiness.enabled=false` and accept that every PV is `failed` (`LimitsNotEnforced`).

## Service

| Key | Default | Description |
|---|---|---|
| `service.enabled` | `true` | |
| `service.type` | `ClusterIP` | |
| `service.port` | `9090` | `metrics` port |
| `service.uiPort` | `8080` | `http` port added only with `webUI.enabled` |
| `service.annotations` | `{}` | e.g. `prometheus.io/scrape` |

## Monitoring Integration

| Key | Default | Description |
|---|---|---|
| `metrics.serviceMonitor.enabled` | `false` | scrapes `/metrics` on the `metrics` port |
| `metrics.serviceMonitor.interval` / `.scrapeTimeout` / `.labels` | unset | rendered only when set |
| `metrics.serviceMonitor.honorLabels` | `true` | keeps `namespace` on the usage series of claimed volumes as the claim's namespace; with `false` it becomes `exported_namespace` and the per-namespace recording rules do not total per claim namespace |
| `metrics.prometheusRule.enabled` | `false` | ten alerts and two recording rules (v0.7.0 had three alerts) |
| `metrics.prometheusRule.syncStaleSeconds` | unset | stale threshold for sync and usage sample (seconds, positive integer); unset means 10 x `syncInterval` (300 at 30s); required when the interval is not written in whole h/m/s, such as `1.5m` or `500ms` |
| `metrics.prometheusRule.labels` | unset | labels for Prometheus's rule selector |
| `dashboard.enabled` | `false` | `<fullname>-dashboard` ConfigMap with the `grafana_dashboard: "1"` label |
| `dashboard.labels` / `.annotations` | `{}` | extra labels and annotations |

The ServiceMonitor always adds the pod's node name (`__meta_kubernetes_pod_node_name`) as a `node` label, which the dashboard's per-node agent status panel uses. For the alert rules and dashboard panels, see [Operations & Monitoring](/oss/en/nfs-quota-agent/operations).

### Alert Rules

`NFSQuotaUsageExceeded`, `NFSQuotaAgentDown` and `NFSQuotaLimitsNotEnforced` are `critical`, the rest `warning`. "2 intervals" means twice `syncInterval` (at least 300 seconds).

| Alert | Condition | `for` |
|---|---|---|
| `NFSQuotaUsageHigh` | usage > 90% | 5m |
| `NFSQuotaUsageExceeded` | usage >= 100% | 5m |
| `NFSQuotaAgentDown` | no `nfs_quota_agent_info` | 1m |
| `NFSQuotaPVFailed` (new) | a `failed` PV exists (by reason) | 2 intervals |
| `NFSQuotaLimitsNotEnforced` (new) | limits are not enforced | 5m |
| `NFSQuotaEnforcementUnknown` (new) | enforcement cannot be decided (active) | 2 intervals |
| `NFSQuotaSyncStale` (new) | last successful full sync older than the threshold | 5m |
| `NFSQuotaUsageSampleStale` (new) | usage sample is stale | 5m |
| `NFSQuotaVerificationFailing` (new) | read-back verification failures rose over 15m | 1m |
| `NFSQuotaLimitsUnknown` (new) | limits cannot be read (active) | 15m |

The recording rules are `namespace:nfs_quota_used_bytes:sum` and `namespace:nfs_quota_limit_bytes:sum`. After the upgrade the usage series gain `pv`, `pvc` and `namespace` labels, so history splits and `for:` timers restart; check queries, dashboards and Alertmanager routes. The release notes say most new alerts were not verified firing on a cluster.

## PodDisruptionBudget

| Key | Default |
|---|---|
| `podDisruptionBudget.enabled` | `true` |
| `podDisruptionBudget.maxUnavailable` | `1` |
| `podDisruptionBudget.minAvailable` | unset (the template renders it when set) |

`kubectl drain` does not evict DaemonSet pods, so it is not blocked by this PDB; it targets callers that use the Eviction API directly, such as cluster-autoscaler or a descheduler. The repository's compatibility record notes a Kubernetes-side limitation on k3s v1.36.3: a DaemonSet-backed PDB keeps `disruptionsAllowed` at 0, so every direct eviction is refused with 429. `helm upgrade`'s rolling replacement does not use the Eviction API and is unaffected.

## NetworkPolicy

| Key | Default | Description |
|---|---|---|
| `networkPolicy.enabled` | `false` | |
| `networkPolicy.annotations` | `{}` | |
| `networkPolicy.ingress.from` | `[]` | when empty, any source may reach the allowed ports |
| `networkPolicy.egress.enabled` | `false` | adds an Egress policy when `true` |
| `networkPolicy.egress.apiServer` | `[]` | list of `cidr`, `port`, `protocol` (default TCP) |

- Ingress allows the `metrics` container port and, with `webUI.enabled`, the `http` port. It matches by port name, not number, so it follows address changes.
- With egress on, DNS (UDP/TCP 53) is allowed; with an `apiServer` list only those CIDRs and ports, and with an empty list every destination (`- {}`). API server addresses differ per cluster, so fill in the list yourself to actually narrow egress.

```yaml
networkPolicy:
  enabled: true
  ingress:
    from:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: monitoring
  egress:
    enabled: true
    apiServer:
      - cidr: 10.96.0.1/32
        port: 443
```

## RBAC Rules

The ClusterRole grows with the feature values. There is no `delete` verb and no wildcard.

| API group | Resource | Verbs | Condition |
|---|---|---|---|
| core | `persistentvolumes` | get, list, watch, update, patch | always |
| core | `namespaces`, `limitranges`, `resourcequotas` | get, list, watch | always |
| core | `persistentvolumeclaims` | get, list, watch | `quotaPolicy.enabled` |
| `quota.nfs.io` | `quotapolicies` | get, list, watch | `quotaPolicy.enabled` |
| `quota.nfs.io` | `quotapolicies/status` | update | `quotaPolicy.enabled` |
| `events.k8s.io` | `events` | create, patch | `events.enabled` |

The dashboard token adds no Secret RBAC because the kubelet resolves the `secretKeyRef`; `make helm-auth-check` verifies the rendered result.

No StorageClass read permission is rendered under any setting, because `QuotaPolicy`'s `storageClassNames` compares only the PV's `spec.storageClassName`; `make helm-rbac-check` asserts this.

## Post-install Notes (NOTES)

The `helm install` output includes:

- a notice that the namespace needs the `pod-security.kubernetes.io/enforce=privileged` label (without it pods stay at 0)
- the first-success checklist (rollout → test PVC → PV annotations → server-side quota report → over-limit write)
- the offline bundle verification command
- a pointer to the DaemonSet's `FailedCreate` events when no pods appear
- how to read `/ready` when the pod is not Ready (or what an empty `config.metricsAddr` turns off), and a command listing PV statuses and failure reasons
