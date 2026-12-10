---
title: Observability Stack
description: Prometheus and Alertmanager, Grafana, Loki + Alloy, Tempo, Hubble, Falco events, and alert rules.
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

Velero exposes metrics through a ServiceMonitor and CNPG `narwhal-db` through a PodMonitor (since v1.4.0).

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
