---
title: 모니터링 & 로깅
description: Prometheus·Alertmanager, Grafana, Loki + Alloy, Tempo, Hubble, Falco 이벤트와 경보 규칙.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-11
---

# 모니터링 & 로깅

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인

Narwhal은 메트릭, 로그, 트레이스, 네트워크 흐름을 각각 Prometheus, Loki, Tempo, Hubble로 수집하고 Grafana와 Portal에서 조회합니다. 모두 ArgoCD가 관리하는 GitOps 애플리케이션입니다.

## 관측성 데이터 흐름

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"Alloy pod logs"| LOKI["Loki"]
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal 알림 채널"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## 구성 요소

| 영역 | 구성 | 비고 |
|---|---|---|
| 메트릭 | kube-prometheus-stack (Prometheus Stack v0.91.x, 차트 86.2.3) | Prometheus 보존 7일, Alertmanager 5Gi `nfs-csi` |
| 대시보드 | Grafana 12.x | Keycloak SSO, `cluster-admin` 그룹은 Grafana 서버 관리자 |
| 로그 | Loki v3.7.3 + Grafana Alloy v1.17.0 | Alloy는 로그 전용(`podLogsViaLoki`), Loki 저장소는 SeaweedFS `loki` 버킷 |
| 트레이스 | Tempo 2.9.0 | 저장소는 SeaweedFS `tempo` 버킷, Grafana가 자체 트레이스를 OTLP로 전송 |
| 네트워크 | Hubble v1.19.4 | `https://hubble.local.narwhal.internal` |
| 런타임 보안 | Falco 0.45.1 + falcosidekick 2.35.0 | 이벤트를 Loki(JSON)와 Alertmanager(`/api/v2/alerts`)로 전송 |

Velero는 ServiceMonitor로, CNPG `narwhal-db`는 PodMonitor로 지표를 노출합니다(v1.4.0).

## 경보 규칙

`gitops/resources/prometheus-alerts.yaml`에는 9개 그룹, 36개 경보 규칙이 있습니다. 주요 예시는 다음과 같습니다.

- **클러스터·노드**: `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `NodeDiskWriteRateHigh`
- **플랫폼 앱**: `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync`
- **데이터베이스**: `CNPGWALArchivingFailing`, `CNPGInstanceNotReady`, `CNPGMetricsUnavailable`
- **백업**: `VeleroBackupStale`, `VeleroBackupFailed`, `VeleroBackupPartiallyFailed` 등 Velero 6종
- **인증서·메시**: `CertificateExpiringSoon`, `IstioWaypointCertExpiringSoon`, `ZtunnelNotReady`
- **보안 DB**: `TrivyDbRefreshFailed`, `TrivyDbRefreshStale`, `TrivyServerDbRedownloading`

## 알림 채널 (v1.5.0)

Portal이 관리하는 Alertmanager receiver로 알림 채널을 설정하고 발화 중인 경보를 조회합니다(#612, #614). Git에는 빈 Secret과 null 수신처만 가진 AlertmanagerConfig만 두고, 자격 증명은 Git에 넣지 않습니다.

## 알려진 공백

- ztunnel 인증서 만료에는 경보가 없습니다(#601).
- OpenBao 스냅샷 신선도 경보는 아직 없고 `last-success` 표식 파일만 있습니다.
- Loki와 Tempo는 로컬 영속 볼륨 없이 돌기 때문에 재시작 시 flush되지 않은 데이터는 사라집니다.
