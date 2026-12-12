---
title: 모니터링 & 로깅
description: Prometheus·Alertmanager, Grafana 대시보드, Loki + Alloy, Tempo, Hubble, Falco 이벤트, 경보 규칙과 리소스 적정화 기록 규칙.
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

Velero는 ServiceMonitor로, CNPG `narwhal-db`는 PodMonitor로 지표를 노출합니다(v1.4.0). `istio-telemetry-monitors` Application은 `istio-ztunnel`과 `istiod`용 PodMonitor를 추가합니다.

Alloy는 Grafana `k8s-monitoring` 차트(4.2.0)의 `alloy-logs` 수집기(프리셋 `small`, `daemonset`, `filesystem-log-reader`)로 배포되며, 클러스터 이름 `narwhal`을 붙여 `http://loki:3100/loki/api/v1/push`로 로그를 보냅니다.

## Grafana 대시보드

`grafana-dashboards` Application이 `grafana_dashboard: "1"` 라벨을 단 ConfigMap 3개를 `monitoring` 네임스페이스에 넣으면 Grafana가 자동으로 읽습니다.

| 대시보드 | 내용 |
|---|---|
| Narwhal IDP Overview | 노드 상태, 노드 CPU·메모리·디스크 사용률 등 클러스터 개요 |
| k6 Load Test | `tests/k6/` 부하 시험 결과 |
| Resource Rightsizing (Dr.Pym) | 아래 기록 규칙 기반의 권장 request·limit과 현재 값 비교 |

## 리소스 적정화 기록 규칙

`prometheus-rightsizing-rules` Application의 PrometheusRule `narwhal-rightsizing-rules`(그룹 `resource-rightsizing`, 평가 주기 2분)가 파드별 권장값과 현재값을 기록 규칙 6개로 만듭니다. 창은 Prometheus 보존 기간에 맞춰 7일입니다.

- **CPU**: 7일 사용량의 p99를 request 권장값으로 쓰고, CPU limit은 권장하지 않습니다(`namespace_workload_pod:recommended_cpu_request:quantile99_7d`).
- **메모리**: 7일 최대 working set에 1.2를 곱해 request와 limit 권장값으로 씁니다(`namespace_workload_pod:recommended_memory_bytes:max20pct_7d`).
- 현재 CPU·메모리 request와 메모리 limit(kube-state-metrics 기준), 권장 CPU request와 현재 값의 차이도 함께 기록합니다.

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
