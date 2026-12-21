---
title: 모니터링 & 로깅
description: Prometheus·Alertmanager, Grafana 대시보드, Loki + Alloy(감사 로그 포함), Tempo, Hubble, Falco 이벤트, 경보 규칙과 리소스 적정화 기록 규칙.
project: Narwhal
path: narwhal/observability
order: 1105
lastModified: 2026-12-21
---

# 모니터링 & 로깅

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal은 메트릭, 로그, 트레이스, 네트워크 흐름을 각각 Prometheus, Loki, Tempo, Hubble로 수집하고 Grafana와 Portal에서 조회합니다. 모두 ArgoCD가 관리하는 GitOps 애플리케이션입니다.

## 관측성 데이터 흐름

<Mermaid chart={`flowchart LR
  NODES["Pods & Nodes"] -->|"exporters, ServiceMonitor, PodMonitor"| PROM["Prometheus\nretention 7d"]
  NODES -->|"pod logs · audit.log"| ALLOY["Alloy (alloy-logs)"]
  ALLOY --> LOKI["Loki\n30d · audit 90d"]
  FALCO["Falco + falcosidekick"] -->|"JSON events"| LOKI
  FALCO -->|"Critical"| AM["Alertmanager"]
  PROM --> AM
  AM --> PORTAL["Portal /alerts · 알림 채널"]
  GRAFANA["Grafana"] -->|"OTLP 4317"| ALLOY
  ALLOY -->|"OTLP 4317"| TEMPO["Tempo"]
  LOKI --> S3["SeaweedFS S3"]
  TEMPO --> S3
  PROM --> GRAFANA
  LOKI --> GRAFANA
  TEMPO --> GRAFANA
  CIL["Cilium eBPF"] --> HUBBLE["Hubble UI"]`} />

## 구성 요소

| 영역 | 구성 | 비고 |
|---|---|---|
| 메트릭 | kube-prometheus-stack 차트 96.4.0 (Operator v0.95.2, Prometheus v3.17.0, Alertmanager v0.35.1) | Prometheus 보존 7일·10Gi, Alertmanager 5Gi, 둘 다 `nfs-csi` |
| 대시보드 | Grafana 13.x (`grafana/grafana:13.4.0-distroless`) | Keycloak SSO, `cluster-admin` 그룹은 Grafana 서버 관리자 |
| 로그 | Loki v3.7.11 (차트 22.2.0) + Grafana Alloy v1.23.0 | Loki 저장소는 SeaweedFS `loki` 버킷, 보존 30일(감사 로그 90일) |
| 트레이스 | Tempo v3.1.2 (차트 3.2.2) | 저장소는 SeaweedFS `tempo` 버킷, `/var/tempo`에 10Gi `nfs-csi` PVC |
| 네트워크 | Hubble v1.20.5 | `https://hubble.local.narwhal.internal` |
| 런타임 보안 | Falco v0.45.2 + falcosidekick 2.35.1 | 이벤트를 Loki(JSON)와 Alertmanager(`/api/v2/alerts`)로 전송 |

v1.5.0 이후 Grafana는 12에서 13으로, Tempo는 2.9에서 3.1로 올라갔습니다. Tempo 2.10 이상은 vParquet2 블록을 읽지 못하고 3.x에는 변환 경로가 없으므로, 이미 데이터가 있는 클러스터는 `scripts/verify/tempo-block-version-audit.py`로 블록 형식을 먼저 확인합니다(`docs/runbooks/tempo-3-upgrade.md`). 3.1은 vParquet5로 쓰며 다운그레이드는 지원하지 않습니다.

Velero는 ServiceMonitor로, CNPG `narwhal-db`는 PodMonitor로 지표를 노출합니다. `istio-telemetry-monitors` Application은 `istio-ztunnel`과 `istiod`용 PodMonitor를 추가합니다. cert-manager는 v1.6.0부터 ServiceMonitor가 켜져 있어 인증서 만료 지표(`certmanager_*`)가 실제로 수집됩니다(#107).

## Alloy 수집기

Alloy는 Grafana `k8s-monitoring` 차트(4.6.4, alloy-operator 0.11.0)의 `alloy-logs` 수집기(프리셋 `small`, `daemonset`, `filesystem-log-reader`)로 배포되며, 클러스터 이름 `narwhal`을 붙여 `http://loki:3100/loki/api/v1/push`로 로그를 보냅니다. 메트릭·이벤트 수집은 Prometheus 스택과 겹치지 않도록 꺼 두었습니다.

- **트레이스 중계**: 같은 수집기가 OTLP(4317)를 받아 `k8s.*` 속성을 붙인 뒤 Tempo로 보냅니다. Grafana 자체 트레이스도 이 경로를 탑니다. 서비스는 `internalTrafficPolicy: Local`이라 한 노드의 alloy-logs 파드가 죽으면 그 노드의 트레이스는 다른 노드로 넘어가지 않습니다. 테넌트 네임스페이스가 트레이스를 보내려면 Namespace에 `narwhal.io/otlp-ingest: "true"` 라벨이 있어야 합니다.
- **API 서버 감사 로그 (#357)**: control plane 노드의 `/var/log/kubernetes/audit/audit.log`를 읽어 `{job="kube-apiserver-audit"}` 스트림으로 보냅니다. 감사 정책은 `Metadata` 수준만 유지하고, 요청·응답 본문 키가 있는 줄은 Loki에 들어가기 전에 버립니다(`audit_body`). 허용 목록에 있는 lease heartbeat 갱신만 잡음으로 제외합니다. alloy-logs 파드가 다시 만들어지는 동안 쓰인 줄은 유실됩니다.
- **보존 기간**: Loki compactor가 전체 스트림은 720h(30일), 감사 스트림은 2160h(90일)을 넘긴 청크를 지웁니다. 30일은 저장소에 로그 보존 정책이 없어 정한 기본값이며 소유자 결정을 기다립니다. 이 설정이 처음 동기화되면 기존의 오래된 로그 데이터가 삭제됩니다.

## Grafana 대시보드와 데이터 소스

`grafana-dashboards` Application이 `grafana_dashboard: "1"` 라벨을 단 ConfigMap 3개를 `monitoring` 네임스페이스에 넣으면 Grafana가 자동으로 읽습니다.

| 대시보드 | 내용 |
|---|---|
| Narwhal IDP Overview | 노드 상태와 CPU·메모리·디스크 사용률, 플랫폼 앱 Pod 상태, CNPG 연결 수, 인증서 만료, ArgoCD 동기화, Istio Ambient mTLS p99 지연 |
| k6 Load Test | `tests/k6/` 부하 시험 결과 |
| Resource Rightsizing (Dr.Pym) | 아래 기록 규칙 기반의 권장 request·limit과 현재 값 비교 |

`grafana-datasources` Application은 Loki(`http://loki:3100`)와 Tempo(`http://tempo:3200`) 데이터 소스를 넣습니다. Tempo에서 Loki로(트레이스 → 로그, 네임스페이스·파드 기준), Loki에서 Tempo로(로그의 `trace_id` → 트레이스) 이동하는 연결이 설정되어 있습니다.

## 리소스 적정화 기록 규칙

`prometheus-rightsizing-rules` Application의 PrometheusRule `narwhal-rightsizing-rules`(그룹 `resource-rightsizing`, 평가 주기 2분)가 파드별 권장값과 현재값을 기록 규칙 6개로 만듭니다. 창은 Prometheus 보존 기간에 맞춰 7일입니다.

- **CPU**: 7일 사용량의 p99를 request 권장값으로 쓰고, CPU limit은 권장하지 않습니다(`namespace_workload_pod:recommended_cpu_request:quantile99_7d`).
- **메모리**: 7일 최대 working set에 1.2를 곱해 request와 limit 권장값으로 씁니다(`namespace_workload_pod:recommended_memory_bytes:max20pct_7d`).
- 현재 CPU·메모리 request와 메모리 limit(kube-state-metrics 기준), 권장 CPU request와 현재 값의 차이도 함께 기록합니다.

## 경보 규칙

`gitops/resources/prometheus-alerts.yaml`에는 v1.6.0 기준 14개 그룹, 54개 경보 규칙이 있습니다(v1.5.0 문서의 9개 그룹, 36개에서 늘어남).

| 그룹 | 경보 |
|---|---|
| `cluster-health` | `KubeNodeNotReady`, `KubeAPIServerDown`, `EtcdHighCommitDuration`, `CoreDNSDown` |
| `coredns-slo` (새 그룹, #120) | `CoreDNSServFailRatioHigh`(SERVFAIL 비율 5% 초과 10분), `CoreDNSRequestLatencyP99High`(p99 0.256초 초과 10분), `CoreDNSForwardUpstreamsDown` |
| `node-health` | `NodeDiskPressure`, `NodeMemoryPressure`, `NodeHighCPU`, `NodeHighDiskUsage`, `NodeDiskWriteRateHigh` |
| `platform-apps` | `KeycloakDown`, `ArgoCDDown`, `HarborDown`, `GiteaDown`, `ApisixDown`, `ArgoCDAppOutOfSync` |
| `database` | CNPG 클러스터·인스턴스·WAL·복제 지연·연결 수 경보와 새 `CNPGBackupStale`(마지막 base backup이 26시간 초과), `CNPGBackupFailed` (#10) |
| `certificates` (#107) | 단일 `CertificateExpiringSoon` 대신 `CertificateExpiry30d`/`14d`/`7d`/`1d` 단계 경보, `CertificateNotReady`, `CertManagerMetricsAbsent` |
| `control-plane-certs` (새 그룹) | kubelet 클라이언트·서버 인증서용 `ControlPlaneCertExpiry30d`, `ControlPlaneCertExpiry14d` |
| `mesh-certs` | `IstioWaypointCertExpiringSoon` |
| `reboot-recovery` | `CiliumAgentNotReady`, `ZtunnelNotReady`, `IstioCNINotReady` |
| `velero-backups` | Velero 6종(`VeleroBackupStale`, `VeleroBackupNeverSucceeded`, `VeleroBackupFailed`, `VeleroBackupPartiallyFailed`, `VeleroBackupValidationFailed`, `VeleroMetricsUnavailable`) |
| `security-db` | `TrivyServerDbRedownloading`, `TrivyDbRefreshFailed`, `TrivyDbRefreshStale` |
| `openbao-backup` | `OpenBaoSnapshotBackupStale` |
| `audit-evidence` (새 그룹, #357) | `AuditLogBodyDropped`(감사 정책이 Metadata보다 올라가 증거가 버려짐), `AuditLogIngestStalled`(감사 파일을 15분간 읽지 못함) |
| `admission-webhooks` (새 그룹, #143) | `AdmissionWebhookCallFailing`, `AdmissionWebhookUnavailable`, `AdmissionWebhookFailOpen`, `AdmissionWebhookLatencyHigh` |

`admission-webhooks` 그룹은 `apiserver_admission_webhook_*` 지표로 `failurePolicy: Fail` 웹훅에 닿지 못해 쓰기가 막히는 경우와 `Ignore` 웹훅을 건너뛰어 정책이 적용되지 않는 경우를 알립니다. 정책 거부(`error_type="no_error"`)는 세지 않으며, 대응 절차는 `docs/common/admission-webhook-continuity.md` 7절에 있습니다. 새로 추가된 CoreDNS·웹훅 임계값은 초깃값이고, 장애를 주입해 확인한 적은 없습니다.

정적 검사 R468은 각 경보의 `runbook_url`이 저장소에 실제로 있는 파일과 제목 앵커를 가리키는지 확인합니다. v1.6.0에서 54개 중 33개가 런북을 링크하고, 아직 런북이 없는 21개는 줄어들기만 하는 기준 목록에 있습니다. 링크는 github.com 주소라 폐쇄망 클러스터에서는 열리지 않습니다.

## 알림 채널

Alertmanager 기본 수신처는 `null`이라 경보는 클러스터 밖으로 나가지 않습니다(소유자 결정 `D-ALERT-INTERNAL-ONLY`). 경보는 Portal `/alerts` 페이지, Grafana, OIDC로 보호된 Alertmanager UI에서 봅니다. 외부로 보내려면 Portal `/settings`의 Notifications 탭이나 Secret을 참조하는 `AlertmanagerConfig`로 수신처를 설정합니다. Git에는 빈 Secret과 null 수신처만 가진 AlertmanagerConfig만 두며, 정적 검사 R334가 Git에 들어간 웹훅 URL이나 자격 증명을 거부합니다.

## 알려진 공백

- ztunnel 인증서 만료에는 경보가 없습니다(#601). waypoint 인증서에는 `IstioWaypointCertExpiringSoon`이 있습니다.
- API 서버 서빙, etcd, front-proxy, CA 인증서에는 쓸 수 있는 지표가 없어 경보가 없습니다. `docs/runbooks/cluster-pki-expiry.md`가 `kubeadm certs check-expiration`으로 확인하도록 안내합니다.
- Loki는 영속 볼륨 없이 돌기 때문에 재시작 시 flush되지 않은 데이터가 사라집니다.
- `AuditLogIngestStalled`는 감사 파일을 읽었는지만 보며 Loki 쪽 수집 실패는 잡지 못합니다. 감사 로그 수집량, compactor 삭제, 경보 발화는 v1.6.0에서 라이브로 검증되지 않았습니다.
