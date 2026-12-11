---
title: Observability Stack
description: Prometheus and Alertmanager, Grafana dashboards, Loki + Alloy, Tempo, Hubble, Falco events, alert rules, and resource rightsizing recording rules.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-11
---

# Observability Stack

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

Narwhal collects metrics, logs, traces, and network flows with Prometheus, Loki, Tempo, and Hubble, and surfaces them in Grafana and the Portal. Every component is a GitOps application managed by ArgoCD.

## Telemetry Flow

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"Alloy pod logs"| LOKI["Loki"]
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal notification channels"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## Components

| Area | Component | Notes |
|---|---|---|
| Metrics | kube-prometheus-stack (Prometheus Stack v0.91.x, chart 86.2.3) | Prometheus retention 7 days, Alertmanager on 5Gi `nfs-csi` |
| Dashboards | Grafana 12.x | Keycloak SSO; the `cluster-admin` group is a Grafana server admin |
| Logs | Loki v3.7.3 + Grafana Alloy v1.17.0 | Alloy is logs-only (`podLogsViaLoki`); Loki stores data in the SeaweedFS `loki` bucket |
| Traces | Tempo 2.9.0 | Stored in the SeaweedFS `tempo` bucket; Grafana sends its own traces over OTLP |
| Network | Hubble v1.19.4 | `https://hubble.local.narwhal.internal` |
| Runtime security | Falco 0.45.1 + falcosidekick 2.35.0 | Events go to Loki (JSON) and Alertmanager (`/api/v2/alerts`) |

Velero exposes metrics through a ServiceMonitor and CNPG `narwhal-db` through a PodMonitor (since v1.4.0). The `istio-telemetry-monitors` Application adds PodMonitors for `istio-ztunnel` and `istiod`.

Alloy is deployed as the `alloy-logs` collector (presets `small`, `daemonset`, `filesystem-log-reader`) of the Grafana `k8s-monitoring` chart (4.2.0), and sends logs labelled with cluster name `narwhal` to `http://loki:3100/loki/api/v1/push`.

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

`gitops/resources/prometheus-alerts.yaml` defines 36 alert rules in 9 groups. Representative examples:

- **Cluster and nodes**: `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `NodeDiskWriteRateHigh`
- **Platform apps**: `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync`
- **Database**: `CNPGWALArchivingFailing`, `CNPGInstanceNotReady`, `CNPGMetricsUnavailable`
- **Backups**: six Velero alerts, including `VeleroBackupStale`, `VeleroBackupFailed`, and `VeleroBackupPartiallyFailed`
- **Certificates and mesh**: `CertificateExpiringSoon`, `IstioWaypointCertExpiringSoon`, `ZtunnelNotReady`
- **Security DB**: `TrivyDbRefreshFailed`, `TrivyDbRefreshStale`, `TrivyServerDbRedownloading`

## Notification Channels (v1.5.0)

Notification channels are configured through Portal-managed Alertmanager receivers, and the Portal shows currently firing alerts (#612, #614). Git holds only an empty Secret and a null-receiver AlertmanagerConfig; credentials never go into Git.

## Known Gaps

- There is no alert for ztunnel certificate expiry (#601).
- There is no OpenBao snapshot freshness alert yet, only a `last-success` marker file.
- Loki and Tempo run without local persistent volumes, so data not yet flushed is lost on restart.
