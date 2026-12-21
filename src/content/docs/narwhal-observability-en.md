---
title: Observability Stack
description: Prometheus and Alertmanager, Grafana dashboards, Loki + Alloy (including the audit log), Tempo, Hubble, Falco events, alert rules, and resource rightsizing recording rules.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-21
---

# Observability Stack

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal collects metrics, logs, traces, and network flows with Prometheus, Loki, Tempo, and Hubble, and surfaces them in Grafana and the Portal. Every component is a GitOps application managed by ArgoCD.

## Telemetry Flow

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"pod logs · audit.log"| ALLOY["Alloy (alloy-logs)"]
  ALLOY --> LOKI["Loki\n30d · audit 90d"]
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal /alerts · notification channels"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| ALLOY
  ALLOY -->|"OTLP 4317"| TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  TEMPO --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## Components

| Area | Component | Notes |
|---|---|---|
| Metrics | kube-prometheus-stack chart 96.4.0 (Operator v0.95.2, Prometheus v3.17.0, Alertmanager v0.35.1) | Prometheus retention 7 days on 10Gi, Alertmanager on 5Gi, both `nfs-csi` |
| Dashboards | Grafana 13.x (`grafana/grafana:13.4.0-distroless`) | Keycloak SSO; the `cluster-admin` group is a Grafana server admin |
| Logs | Loki v3.7.11 (chart 22.2.0) + Grafana Alloy v1.23.0 | Loki stores data in the SeaweedFS `loki` bucket; retention 30 days (audit log 90 days) |
| Traces | Tempo v3.1.2 (chart 3.2.2) | Stored in the SeaweedFS `tempo` bucket, with a 10Gi `nfs-csi` PVC at `/var/tempo` |
| Network | Hubble v1.20.5 | `https://hubble.local.narwhal.internal` |
| Runtime security | Falco v0.45.2 + falcosidekick 2.35.1 | Events go to Loki (JSON) and Alertmanager (`/api/v2/alerts`) |

Since v1.5.0, Grafana moved from 12 to 13 and Tempo from 2.9 to 3.1. Tempo 2.10 and later cannot read vParquet2 blocks and 3.x has no conversion path, so a cluster that already holds data checks its block formats first with `scripts/verify/tempo-block-version-audit.py` (`docs/runbooks/tempo-3-upgrade.md`). 3.1 writes vParquet5 and there is no downgrade.

Velero exposes metrics through a ServiceMonitor and CNPG `narwhal-db` through a PodMonitor. The `istio-telemetry-monitors` Application adds PodMonitors for `istio-ztunnel` and `istiod`. Since v1.6.0 cert-manager has its ServiceMonitor enabled, so the certificate expiry metrics (`certmanager_*`) are actually scraped (#107).

## The Alloy Collector

Alloy is deployed as the `alloy-logs` collector (presets `small`, `daemonset`, `filesystem-log-reader`) of the Grafana `k8s-monitoring` chart (4.6.4, alloy-operator 0.11.0), and sends logs labelled with cluster name `narwhal` to `http://loki:3100/loki/api/v1/push`. Its metrics and events features stay off so they do not duplicate the Prometheus stack.

- **Trace relay**: the same collector accepts OTLP (4317), adds `k8s.*` attributes, and forwards to Tempo. Grafana's own traces take this path too. The Service uses `internalTrafficPolicy: Local`, so if a node's alloy-logs pod is down, that node's traces do not fail over to another node. A tenant namespace that sends traces needs the `narwhal.io/otlp-ingest: "true"` label on its Namespace.
- **API server audit log (#357)**: it reads `/var/log/kubernetes/audit/audit.log` on control-plane nodes and ships it as the `{job="kube-apiserver-audit"}` stream. The audit policy stays at `Metadata`, and any line carrying request or response body keys is dropped before Loki (`audit_body`). Only lease heartbeat updates from allowlisted writers are dropped as noise. Lines written while an alloy-logs pod is being recreated are lost.
- **Retention**: the Loki compactor deletes chunks older than 720h (30 days) for all streams and 2160h (90 days) for the audit stream. 30 days is a default chosen because the repository has no log retention policy, pending an owner decision. When this setting first syncs, existing log data past those ages is deleted.

## Grafana Dashboards and Data Sources

The `grafana-dashboards` Application puts three ConfigMaps labelled `grafana_dashboard: "1"` into the `monitoring` namespace, and Grafana picks them up automatically.

| Dashboard | Content |
|---|---|
| Narwhal IDP Overview | Node status and CPU, memory, and disk usage, platform app pod status, CNPG connections, certificate expiry, ArgoCD sync, Istio Ambient mTLS p99 latency |
| k6 Load Test | Results of the `tests/k6/` load tests |
| Resource Rightsizing (Dr.Pym) | Recommended requests and limits from the recording rules below, compared with current values |

The `grafana-datasources` Application adds the Loki (`http://loki:3100`) and Tempo (`http://tempo:3200`) data sources, with links from Tempo to Loki (trace to logs, by namespace and pod) and from Loki to Tempo (a log line's `trace_id` to its trace).

## Resource Rightsizing Recording Rules

The PrometheusRule `narwhal-rightsizing-rules` from the `prometheus-rightsizing-rules` Application (group `resource-rightsizing`, evaluated every 2 minutes) records per-pod recommendations and current values in six recording rules. The window is 7 days to match Prometheus retention.

- **CPU**: the p99 of 7-day usage is the recommended request, and no CPU limit is recommended (`namespace_workload_pod:recommended_cpu_request:quantile99_7d`).
- **Memory**: the 7-day maximum working set times 1.2 is the recommended request and limit (`namespace_workload_pod:recommended_memory_bytes:max20pct_7d`).
- Current CPU and memory requests and memory limits (from kube-state-metrics) and the gap between the recommended and current CPU request are recorded too.

## Alert Rules

At v1.6.0, `gitops/resources/prometheus-alerts.yaml` defines 54 alert rules in 14 groups (up from the 9 groups and 36 rules documented for v1.5.0).

| Group | Alerts |
|---|---|
| `cluster-health` | `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `CoreDNSDown` |
| `coredns-slo` (new, #120) | `CoreDNSServFailRatioHigh` (SERVFAIL share above 5% for 10m), `CoreDNSRequestLatencyP99High` (p99 above 0.256 s for 10m), `CoreDNSForwardUpstreamsDown` |
| `node-health` | `NodeDiskPressure`, `NodeMemoryPressure`, `NodeHighCPU`, `NodeHighDiskUsage`, `NodeDiskWriteRateHigh` |
| `platform-apps` | `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync` |
| `database` | CNPG cluster, instance, WAL, replication lag, and connection alerts, plus the new `CNPGBackupStale` (last base backup older than 26h) and `CNPGBackupFailed` (#10) |
| `certificates` (#107) | Tiered `CertificateExpiry30d`/`14d`/`7d`/`1d` in place of the single `CertificateExpiringSoon`, plus `CertificateNotReady` and `CertManagerMetricsAbsent` |
| `control-plane-certs` (new) | `ControlPlaneCertExpiry30d` and `ControlPlaneCertExpiry14d` for the kubelet client and server certificates |
| `mesh-certs` | `IstioWaypointCertExpiringSoon` |
| `reboot-recovery` | `CiliumAgentNotReady`, `ZtunnelNotReady`, `IstioCNINotReady` |
| `velero-backups` | Six Velero alerts (`VeleroBackupStale`, `VeleroBackupNeverSucceeded`, `VeleroBackupFailed`, `VeleroBackupPartiallyFailed`, `VeleroBackupValidationFailed`, `VeleroMetricsUnavailable`) |
| `security-db` | `TrivyServerDbRedownloading`, `TrivyDbRefreshFailed`, `TrivyDbRefreshStale` |
| `openbao-backup` | `OpenBaoSnapshotBackupStale` |
| `audit-evidence` (new, #357) | `AuditLogBodyDropped` (the audit policy was raised above Metadata and evidence is dropped), `AuditLogIngestStalled` (no lines read from the audit file for 15 minutes) |
| `admission-webhooks` (new, #143) | `AdmissionWebhookCallFailing`, `AdmissionWebhookUnavailable`, `AdmissionWebhookFailOpen`, `AdmissionWebhookLatencyHigh` |

The `admission-webhooks` group uses the `apiserver_admission_webhook_*` metrics to alert when a `failurePolicy: Fail` webhook cannot be reached (writes are blocked) and when an `Ignore` webhook is skipped (the policy is not enforced). Policy denials (`error_type="no_error"`) are not counted, and the response steps are in section 7 of `docs/common/admission-webhook-continuity.md`. The new CoreDNS and webhook thresholds are initial values and were not checked by fault injection.

Static check R468 verifies that each alert's `runbook_url` points at a file and heading anchor that exist in the repository. At v1.6.0, 33 of the 54 alerts link a runbook; the 21 without one sit in a baseline that may only shrink. The links are github.com URLs, so they do not open from an air-gapped cluster.

## Notification Channels

The default Alertmanager receiver is `null`, so alerts stay inside the cluster (owner decision `D-ALERT-INTERNAL-ONLY`). Alerts are viewed on the Portal `/alerts` page, in Grafana, and in the OIDC-gated Alertmanager UI. To send them elsewhere, configure a receiver in the Portal `/settings` Notifications tab or in an `AlertmanagerConfig` backed by a Secret. Git holds only an empty Secret and a null-receiver AlertmanagerConfig, and static check R334 rejects webhook URLs or credentials committed to Git.

## Known Gaps

- There is no alert for ztunnel certificate expiry (#601). Waypoint certificates have `IstioWaypointCertExpiringSoon`.
- The API server serving, etcd, front-proxy, and CA certificates have no usable metric and therefore no alert. `docs/runbooks/cluster-pki-expiry.md` points to `kubeadm certs check-expiration` instead.
- Loki runs without a persistent volume, so data not yet flushed is lost on restart.
- `AuditLogIngestStalled` only checks that the audit file is being read, not that Loki ingests it. Audit log volume, compactor deletion, and alert firing were not verified live in v1.6.0.
