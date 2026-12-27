---
title: Observability Stack
description: Prometheus and Alertmanager, Grafana dashboards, Loki + Alloy, Tempo, Hubble, Falco events, alert rules, and resource rightsizing recording rules.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-28
---

# Observability Stack

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Narwhal collects metrics, logs, traces, and network flows with Prometheus, Loki, Tempo, and Hubble, and surfaces them in Grafana and the Portal. Every component is a GitOps application managed by ArgoCD.

## Telemetry Flow

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"Alloy pod logs"| LOKI["Loki"]
  APISRV["kube-apiserver\naudit log"] -->|"Alloy"| LOKI
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal notification channels"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| ALLOY["Alloy\nalloy-logs"]
  ALLOY --> TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## Components

| Area | Component | Notes |
|---|---|---|
| Metrics | kube-prometheus-stack (operator v0.95.2, Prometheus v3.17.0, Alertmanager v0.35.1, chart 96.4.0) | Prometheus retention 7 days, Alertmanager on 5Gi `nfs-csi` |
| Dashboards | Grafana 13.4.0 (distroless) | Keycloak SSO; the `cluster-admin` group is a Grafana server admin |
| Logs | Loki v3.7.11 (chart 22.2.0) + Grafana Alloy v1.23.0 | Alloy ships pod logs (`podLogsViaLoki`) and receives OTLP traces (4317/4318), forwarding them to Tempo; Loki stores data in the SeaweedFS `loki` bucket and retains it 30 days (audit logs 90) |
| Traces | Tempo 3.1.2 (chart 3.2.2) | Stored in the SeaweedFS `tempo` bucket plus a 10Gi `nfs-csi` PVC; Grafana sends its own traces over OTLP through Alloy |
| Network | Hubble v1.20.5 | `https://hubble.local.narwhal.internal` |
| Runtime security | Falco 0.45.2 + falcosidekick 2.35.1 | Events go to Loki (JSON) and Alertmanager (`/api/v2/alerts`) |

Velero exposes metrics through a ServiceMonitor and CNPG `narwhal-db` through a PodMonitor (since v1.4.0). The `istio-telemetry-monitors` Application adds PodMonitors for `istio-ztunnel` and `istiod`.

Alloy is deployed as the `alloy-logs` collector (presets `small`, `daemonset`, `filesystem-log-reader`) of the Grafana `k8s-monitoring` chart (4.6.4), and sends logs labelled with cluster name `narwhal` to `http://loki:3100/loki/api/v1/push`.

Grafana declares Loki and Tempo datasources, so you can jump from a trace to its logs and from a `TraceID` in a log to the trace.

### API Server Audit Log

Since v1.6.0 Alloy reads `/var/log/kubernetes/audit/audit.log` on control-plane nodes and ships it to Loki as the `{job="kube-apiserver-audit"}` stream. The audit policy stays at `Metadata`, any line carrying `requestObject` or `responseObject` is dropped whole, and lease heartbeats are excluded only for allowlisted writers. Live, only the applied configuration has been observed; ingestion volume, compactor deletion, and alert firing are unverified.

## Grafana Dashboards

The `grafana-dashboards` Application puts three ConfigMaps labelled `grafana_dashboard: "1"` into the `monitoring` namespace, and Grafana picks them up automatically.

| Dashboard | Content |
|---|---|
| Narwhal IDP Overview | Cluster overview such as node status and node CPU, memory, and disk usage |
| k6 Load Test | Results of the `tests/k6/` load tests |
| Resource Rightsizing (Dr.Pym) | Recommended requests and limits from the recording rules below, compared with current values |

## Resource Rightsizing Recording Rules

The PrometheusRule `narwhal-rightsizing-rules` from the `prometheus-rightsizing-rules` Application (group `resource-rightsizing`, evaluated every 2 minutes) records per-pod recommendations and current values in six recording rules. The window is 7 days to match Prometheus retention.

- **CPU**: the p99 of 7-day usage is the recommended request, and no CPU limit is recommended (`namespace_workload_pod:recommended_cpu_request:quantile99_7d`).
- **Memory**: the 7-day maximum working set times 1.2 is the recommended request and limit (`namespace_workload_pod:recommended_memory_bytes:max20pct_7d`).
- Current CPU and memory requests and memory limits (from kube-state-metrics) and the gap between the recommended and current CPU request are recorded too.

## Alert Rules

`gitops/resources/prometheus-alerts.yaml` defines 54 alert rules in 14 groups. Representative examples:

- **Cluster and nodes**: `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `NodeDiskWriteRateHigh`
- **Platform apps**: `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync`
- **DNS**: `CoreDNSServFailRatioHigh`, `CoreDNSRequestLatencyP99High`, `CoreDNSForwardUpstreamsDown`
- **Database**: `CNPGWALArchivingFailing`, `CNPGBackupStale`, `CNPGBackupFailed`, `CNPGInstanceNotReady`, `CNPGMetricsUnavailable`
- **Backups**: six Velero alerts, including `VeleroBackupStale`, `VeleroBackupFailed`, and `VeleroBackupPartiallyFailed`
- **Certificates and mesh**: `CertificateExpiry30d`/`14d`/`7d`/`1d`, `CertificateNotReady`, `CertManagerMetricsAbsent`, `ControlPlaneCertExpiry30d`/`14d`, `IstioWaypointCertExpiringSoon`, `ZtunnelNotReady`
- **Admission webhooks**: four alerts for call failure, unavailability, fail-open, and latency
- **Audit log**: `AuditLogBodyDropped`, `AuditLogIngestStalled`
- **OpenBao backup**: `OpenBaoSnapshotBackupStale`
- **Security DB**: `TrivyDbRefreshFailed`, `TrivyDbRefreshStale`, `TrivyServerDbRedownloading`

## Notification Channels (v1.5.0)

Notification channels are configured through Portal-managed Alertmanager receivers, and the Portal shows currently firing alerts (#612, #614). Git holds only an empty Secret and a null-receiver AlertmanagerConfig; credentials never go into Git.

## Known Gaps

- There is no alert for ztunnel certificate expiry (#601).
- The API server serving, etcd, front-proxy, and CA certificates have no usable metric and are not alerted (check with `kubeadm certs check-expiration`).
- There is no alert on `loki.write` push failures, and the audit-log alerts do not catch one control plane among several going missing.
- Loki runs without a local persistent volume, so data not yet flushed is lost on restart.
