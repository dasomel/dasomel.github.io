---
title: 모니터링 & 로깅
description: Prometheus·Alertmanager, Grafana 대시보드, Loki + Alloy, Tempo, Hubble, Falco 이벤트, 경보 규칙과 리소스 적정화 기록 규칙.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-28
---

# 모니터링 & 로깅

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

Narwhal은 메트릭, 로그, 트레이스, 네트워크 흐름을 각각 Prometheus, Loki, Tempo, Hubble로 수집하고 Grafana와 Portal에서 조회합니다. 모두 ArgoCD가 관리하는 GitOps 애플리케이션입니다.

## 관측성 데이터 흐름

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"Alloy pod logs"| LOKI["Loki"]
  APISRV["kube-apiserver\naudit log"] -->|"Alloy"| LOKI
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal 알림 채널"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| ALLOY["Alloy\nalloy-logs"]
  ALLOY --> TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## 구성 요소

| 영역 | 구성 | 비고 |
|---|---|---|
| 메트릭 | kube-prometheus-stack (operator v0.95.2, Prometheus v3.17.0, Alertmanager v0.35.1, 차트 96.4.0) | Prometheus 보존 7일, Alertmanager 5Gi `nfs-csi` |
| 대시보드 | Grafana 13.4.0 (distroless) | Keycloak SSO, `cluster-admin` 그룹은 Grafana 서버 관리자 |
| 로그 | Loki v3.7.11 (차트 22.2.0) + Grafana Alloy v1.23.0 | Alloy는 파드 로그(`podLogsViaLoki`)를 보내고 OTLP 트레이스(4317/4318)를 받아 Tempo로 전달, Loki 저장소는 SeaweedFS `loki` 버킷, 보존 30일(감사 로그 90일) |
| 트레이스 | Tempo 3.1.2 (차트 3.2.2) | 저장소는 SeaweedFS `tempo` 버킷과 10Gi `nfs-csi` PVC, Grafana가 자체 트레이스를 Alloy를 거쳐 OTLP로 전송 |
| 네트워크 | Hubble v1.20.5 | `https://hubble.local.narwhal.internal` |
| 런타임 보안 | Falco 0.45.2 + falcosidekick 2.35.1 | 이벤트를 Loki(JSON)와 Alertmanager(`/api/v2/alerts`)로 전송 |

Velero는 ServiceMonitor로, CNPG `narwhal-db`는 PodMonitor로 지표를 노출합니다(v1.4.0). `istio-telemetry-monitors` Application은 `istio-ztunnel`과 `istiod`용 PodMonitor를 추가합니다.

Alloy는 Grafana `k8s-monitoring` 차트(4.6.4)의 `alloy-logs` 수집기(프리셋 `small`, `daemonset`, `filesystem-log-reader`)로 배포되며, 클러스터 이름 `narwhal`을 붙여 `http://loki:3100/loki/api/v1/push`로 로그를 보냅니다.

Grafana에는 Loki·Tempo 데이터소스가 선언돼 있고 트레이스에서 로그로, 로그의 `TraceID`에서 트레이스로 이동할 수 있습니다.

### API 서버 감사 로그

v1.6.0부터 Alloy가 컨트롤 플레인의 `/var/log/kubernetes/audit/audit.log`를 읽어 `{job="kube-apiserver-audit"}` 스트림으로 Loki에 보냅니다. 감사 정책은 `Metadata` 수준을 유지하고, `requestObject`·`responseObject`가 든 줄은 통째로 버리며, lease heartbeat는 허용 목록의 계정만 제외합니다. 라이브에서는 설정 반영만 관찰됐고 수집량·compactor 삭제·경보 발화는 검증되지 않았습니다.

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

`gitops/resources/prometheus-alerts.yaml`에는 14개 그룹, 54개 경보 규칙이 있습니다. 주요 예시는 다음과 같습니다.

- **클러스터·노드**: `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `NodeDiskWriteRateHigh`
- **플랫폼 앱**: `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync`
- **DNS**: `CoreDNSServFailRatioHigh`, `CoreDNSRequestLatencyP99High`, `CoreDNSForwardUpstreamsDown`
- **데이터베이스**: `CNPGWALArchivingFailing`, `CNPGBackupStale`, `CNPGBackupFailed`, `CNPGInstanceNotReady`, `CNPGMetricsUnavailable`
- **백업**: `VeleroBackupStale`, `VeleroBackupFailed`, `VeleroBackupPartiallyFailed` 등 Velero 6종
- **인증서·메시**: `CertificateExpiry30d`/`14d`/`7d`/`1d`, `CertificateNotReady`, `CertManagerMetricsAbsent`, `ControlPlaneCertExpiry30d`/`14d`, `IstioWaypointCertExpiringSoon`, `ZtunnelNotReady`
- **어드미션 웹훅**: 호출 실패·불가·fail-open·지연 4종
- **감사 로그**: `AuditLogBodyDropped`, `AuditLogIngestStalled`
- **OpenBao 백업**: `OpenBaoSnapshotBackupStale`
- **보안 DB**: `TrivyDbRefreshFailed`, `TrivyDbRefreshStale`, `TrivyServerDbRedownloading`

## 알림 채널 (v1.5.0)

Portal이 관리하는 Alertmanager receiver로 알림 채널을 설정하고 발화 중인 경보를 조회합니다(#612, #614). Git에는 빈 Secret과 null 수신처만 가진 AlertmanagerConfig만 두고, 자격 증명은 Git에 넣지 않습니다.

## 알려진 공백

- ztunnel 인증서 만료에는 경보가 없습니다(#601).
- API 서버 서빙·etcd·front-proxy·CA 인증서는 쓸 만한 지표가 없어 경보 대상이 아닙니다(`kubeadm certs check-expiration`으로 확인).
- `loki.write` 전송 실패 경보가 없고, 감사 로그 경보는 컨트롤 플레인 여러 대 중 한 대의 누락을 잡지 못합니다.
- Loki는 로컬 영속 볼륨 없이 돌기 때문에 재시작 시 flush되지 않은 데이터는 사라집니다.
