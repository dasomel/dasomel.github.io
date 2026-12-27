---
title: Helm 값 레퍼런스
description: nfs-quota-agent Helm chart의 전체 values, 각 값이 만드는 컨테이너 인자와 리소스, 렌더 단계 검증과 RBAC 규칙 정리.
project: NFS Quota Agent
path: nfs-quota-agent/helm-values
order: 1308
lastModified: 2026-12-28
---

# Helm 값 레퍼런스

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

chart `charts/nfs-quota-agent`(version·appVersion 0.7.1)의 `values.yaml`, `values.schema.json`과 템플릿을 기준으로, 각 값의 기본값과 실제로 렌더링되는 결과를 정리합니다. 설치 절차는 [설치 및 설정](/oss/nfs-quota-agent/getting-started), 바이너리 플래그 자체는 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference)를 참고하세요.

## 렌더링되는 리소스

| 리소스 | 조건 |
|---|---|
| DaemonSet | 항상 |
| ServiceAccount | `serviceAccount.create: true`(기본) |
| ClusterRole, ClusterRoleBinding | 항상 (규칙 일부는 기능 값에 따라 추가) |
| Service | `service.enabled: true`(기본) |
| PodDisruptionBudget | `podDisruptionBudget.enabled: true`(기본) |
| NetworkPolicy | `networkPolicy.enabled: true` |
| ServiceMonitor, PrometheusRule | `metrics.serviceMonitor.enabled`, `metrics.prometheusRule.enabled` |
| Grafana 대시보드 ConfigMap | `dashboard.enabled: true` |
| `QuotaPolicy` CRD | chart의 `crds/`로 최초 설치 시 한 번 (upgrade·uninstall 때는 건드리지 않음) |

`helm upgrade`는 CRD를 갱신하지 않습니다. v0.6.0에서 올라오면 업그레이드 전에 적용합니다(v0.7.0에서는 필드 설명만 바뀜).

```bash
helm show crds oci://ghcr.io/dasomel/charts/nfs-quota-agent --version 0.7.1 | kubectl apply -f -
```

## 렌더 단계에서 거부되는 설정

다음 값은 `helm install`/`template`이 템플릿 `fail`로 바로 실패합니다.

| 조건 | 이유 |
|---|---|
| `nodeSelector`가 비어 있음 | privileged·hostPath DaemonSet이 모든 노드에 뜨는 것을 막기 위함 |
| `updateStrategy.rollingUpdate.maxSurge` 설정 | 교체 중 같은 노드에서 두 에이전트가 `/etc/projects`·`/etc/projid`를 동시에 쓰는 것을 막기 위함 |
| `image.digest`가 `^sha256:[a-f0-9]{64}$`에 맞지 않음 | 잘못된 이미지 참조 방지 |
| `metrics.serviceMonitor.enabled` 또는 `metrics.prometheusRule.enabled`인데 `config.metricsAddr`가 비어 있음 | scrape할 엔드포인트가 없음 |
| `metrics.prometheusRule.enabled`인데 `syncStaleSeconds`가 양의 정수가 아니거나, `config.syncInterval`에서 임계값을 유도할 수 없음 | 동기화 지연 알림의 임계값이 필요 |

### values.schema.json 검증 (v0.7.1)

`install`·`upgrade`·`lint`·`template` 때 `values.schema.json`이 값을 검사합니다. 알 수 없는(오타) 키는 거부하지 않습니다. 기능에 딸린 키는 그 기능이 켜져 있을 때만 검사합니다. 업그레이드 전에 `--dry-run`을 먼저 실행해 지목된 키를 고칩니다.

| 대상 | 규칙 |
|---|---|
| on/off 키 | `"false"`, `"0"`, `"no"`, `"off"` 같은 문자열은 거부 (이전에는 켜진 것으로 처리) |
| `image.repository` / `image.tag` / `image.pullPolicy` | 비어 있지 않은 문자열 / digest가 없으면 문자열(`--set image.tag=306`은 거부, `--set-string` 사용) / `Always`·`Never`·`IfNotPresent` |
| `config.nfsBasePath`, `state.path` | 비어 있지 않은 문자열. `-`로 시작하는 상대 경로는 에이전트가 거부 |
| `config.syncInterval`, `cleanup.interval`, `history.interval` | 양수 Go duration(`30s`, `1h30m`, `d` 단위 없음) |
| `cleanup.gracePeriod`, `history.retention` | Go duration. 음수 허용 |
| `config.metricsAddr` | `host:port` 또는 `:port`(1~65535), 또는 빈 값·`false`·`0`·`null` |
| `kubeAPI.qps` / `kubeAPI.burst` | 0보다 큰 수 / 1 이상의 정수 |
| `webUI.addr`(켰을 때), `service.port`·`service.uiPort`(서비스를 켰을 때) | 유효한 포트 |
| `audit.hostPath`, `state.hostPath`, `nfsExport.hostPath` | 절대 경로 |
| `audit.logPath`, `history.path` | 문자열이면 비어 있지 않아야 함 |
| `service.type`, `updateStrategy.type` | 허용된 enum |
| `probes.*`(probe가 렌더링될 때) | 0 이상의 정수 |
| `metrics.serviceMonitor.honorLabels` | boolean |

## 이미지와 공통

| Key | 기본값 | 설명 |
|---|---|---|
| `image.repository` | `ghcr.io/dasomel/nfs-quota-agent` | 이미지 저장소 |
| `image.tag` | `""` | 비우면 chart `appVersion`(0.7.1). 문자열 |
| `image.digest` | `""` | 설정하면 `repository@sha256:...` 형식으로 렌더링되고 `tag`는 무시 |
| `image.pullPolicy` | `IfNotPresent` | |
| `imagePullSecrets` | `[]` | |
| `nameOverride` / `fullnameOverride` | `""` | 리소스 이름 재정의 |

`image.digest`는 `make update-chart-digest DIGEST=sha256:...` 또는 `IMAGE=<repo:tag>`로 values 파일에 써 넣을 수 있습니다. `IMAGE`로 지정하면 `hack/update-chart-digest.py`가 PATH에 있는 crane, skopeo, docker buildx 중 하나로 digest를 조회합니다.

## 에이전트 설정

| Key | 기본값 | 렌더링되는 인자 |
|---|---|---|
| `config.nfsBasePath` | `/export` | `--nfs-base-path`, export 볼륨의 마운트 경로 |
| `config.nfsServerPath` | `/data` | `--nfs-server-path` |
| `config.provisionerName` | `nfs.csi.k8s.io` | `--provisioner-name` |
| `config.processAllNFS` | `false` | `true`면 `--process-all-nfs` |
| `config.syncInterval` | `30s` | `--sync-interval`(양수). 알림 임계값도 이 값에서 유도 |
| `config.metricsAddr` | `":9090"` | `--metrics-addr`(항상 렌더링). 빈 값이면 엔드포인트·`/ready`·`metrics` 포트·probe·사용량 샘플링·사용량 Event가 모두 꺼짐 |
| `kubeAPI.qps` / `kubeAPI.burst` | `null` | 값이 있을 때만 `--kube-api-qps`/`--kube-api-burst` (미설정 시 바이너리 기본 50/100) |
| `nfsExport.hostPath` | `/data` | export hostPath 볼륨(`type: Directory`, 미리 존재해야 함) |
| `state.hostPath` | `/var/lib/nfs-quota-agent` | 상태 디렉터리 hostPath(`DirectoryOrCreate`), 항상 마운트 |
| `state.path` | `/var/lib/nfs-quota-agent` | 컨테이너 안 마운트 경로이자 `--state-dir` 값 |
| `ha.activeFile` | `""` | 값이 있으면 `--ha-active-file`. 컨테이너 안 경로(`state.path` 아래)여야 함 |

v0.7.0까지는 빈 값이어도 에이전트가 `:9090`을 열었습니다. 계속 scrape하려면 `config.metricsAddr=:9090`을 둡니다. 비우면 probe가 없어 멈춘 에이전트가 재시작되지 않고 Ready로 보입니다.

`metrics` 컨테이너 포트 번호는 `config.metricsAddr`의 `:` 뒤 숫자에서, `http` 포트는 `webUI.addr`에서 가져옵니다. 숫자를 얻지 못하면 각각 9090, 8080을 씁니다.

## 선택 기능

| Key | 기본값 | 렌더링되는 인자 |
|---|---|---|
| `webUI.enabled` / `webUI.addr` | `false` / `":8080"` | `--enable-ui --ui-addr=...`, `http` 컨테이너 포트, Service UI 포트 |
| `webUI.auth.existingSecret` | `""` | 값이 있고 `webUI.enabled`일 때만 env `NFS_QUOTA_UI_AUTH_TOKEN`을 `secretKeyRef`로 주입(플래그 아님). chart는 Secret을 만들지 않으며, 비우면 API 인증 없음 |
| `webUI.auth.secretKey` | `token` | 해당 Secret의 키 |
| `audit.enabled` | `false` | `--enable-audit --audit-log-path=...` |
| `audit.logPath` | `/var/log/nfs-quota-agent/audit.log` | 컨테이너 안 로그 파일 경로 |
| `audit.hostPath` | `/var/log/nfs-quota-agent` | 컨테이너의 `/var/log/nfs-quota-agent`에 마운트되는 hostPath |
| `cleanup.enabled` | `false` | `--enable-auto-cleanup` 외 아래 세 인자 |
| `cleanup.interval` / `cleanup.gracePeriod` | `1h` / `24h` | `--cleanup-interval`, `--orphan-grace-period` |
| `cleanup.dryRun` | `true` | `--cleanup-dry-run=true` 또는 `--cleanup-dry-run=false` |
| `history.enabled` | `false` | `--enable-history` 외 아래 세 인자. 아래 메모리 안내 참고 |
| `history.path` | `/var/lib/nfs-quota-agent/history.json` | `--history-path` (state 볼륨 안) |
| `history.interval` / `history.retention` | `5m` / `720h` | `--history-interval`, `--history-retention`. 25시간 동안 모든 샘플, 8일까지 1시간당 하나, 30일까지 6시간당 하나를 보관(최대 400,000 샘플) |
| `policy.enabled` | `false` | `--enable-policy` |
| `quotaPolicy.enabled` | `false` | `--enable-quota-policy`, RBAC 규칙 추가 |
| `quotaPolicy.singleWriter` | `false` | `quotaPolicy.enabled`일 때만 `--quota-policy-single-writer` |
| `events.enabled` | `false` | `--enable-events`, RBAC 규칙 추가 |

이력 메모리(#355)는 v0.7.1에서 해결됐습니다. 오래된 샘플을 솎고 파일을 하나씩 읽어 기본 `128Mi`에서 업그레이드 첫 시작도 통과합니다. v0.6.0이나 v0.7.0을 `history.enabled=true`로 계속 쓰는 동안에는 `resources.limits.memory`를 `512Mi` 이상으로 둡니다. 릴리스 노트는 amd64에서의 메모리 사용량과 Web UI·감사 로그를 켠 상태의 메모리 사용량은 검증하지 않았다고 밝힙니다.

`history.json`은 v0.7.1에서 새 형식으로 다시 쓰입니다. v0.7.0은 이를 읽지 못하고 빈 이력으로 시작하므로, 롤백할 수 있으면 업그레이드 전에 백업합니다.

`audit.hostPath`는 항상 컨테이너의 `/var/log/nfs-quota-agent`에 마운트됩니다. `audit.logPath`를 다른 디렉터리로 바꾸면 로그가 hostPath 밖에 쓰여 재시작 시 사라지므로, 디렉터리는 그대로 두고 파일 이름만 바꾸는 편이 안전합니다.

## Pod 배치와 런타임

| Key | 기본값 | 설명 |
|---|---|---|
| `nodeSelector` | `nfs-server: "true"` | 비울 수 없음 |
| `tolerations` | control-plane `NoSchedule` 허용 | `node-role.kubernetes.io/control-plane` 키 `Exists` |
| `affinity` | `{}` | |
| `hostPID` | `false` | `true`일 때만 `hostPID: true` |
| `securityContext` | `privileged: true` | 컨테이너 securityContext |
| `podSecurityContext` | `{}` | Pod securityContext |
| `podAnnotations` / `podLabels` | `{}` | |
| `resources` | requests `50m`/`64Mi`, limits `100m`/`128Mi` | |
| `updateStrategy` | `RollingUpdate`, `maxUnavailable: 1` | `maxSurge`는 거부 |
| `serviceAccount.create` / `.name` / `.annotations` | `true` / `""` / `{}` | |

컨테이너는 다음 볼륨을 마운트합니다: export(`config.nfsBasePath`), 호스트 `/dev`, `/etc/projects`·`/etc/projid`(`FileOrCreate`), state 디렉터리, 그리고 `audit.enabled`일 때 감사 로그 디렉터리.

### Probe

모든 probe는 `config.metricsAddr`가 설정되어 있을 때만 렌더링됩니다.

| Probe | 경로 | 기본값 (initialDelay / period / timeout / failureThreshold) |
|---|---|---|
| `probes.startup` | `/health` | 0 / 10 / 5 / 30 (약 5분) |
| `probes.liveness` | `/health` | 0 / 20 / 5 / 3 |
| `probes.readiness` | `/ready` | 0 / 10 / 5 / 3 |

v0.7.0부터 startup probe는 `/health`를 씁니다. limit이 강제되지 않는 에이전트는 Ready가 아니지만 계속 실행되어 상태를 보고하고 복구해야 하기 때문입니다.

각 probe는 `enabled: false`로 끌 수 있습니다. 강제되지 않는 노드에서 설치를 Ready로 통과시켜야 하면 `probes.readiness.enabled=false`를 설정하되, 모든 PV가 `failed`(`LimitsNotEnforced`)인 상태를 받아들여야 합니다.

## Service

| Key | 기본값 | 설명 |
|---|---|---|
| `service.enabled` | `true` | |
| `service.type` | `ClusterIP` | |
| `service.port` | `9090` | `metrics` 포트 |
| `service.uiPort` | `8080` | `webUI.enabled`일 때만 `http` 포트 추가 |
| `service.annotations` | `{}` | 예: `prometheus.io/scrape` |

## 모니터링 연동

| Key | 기본값 | 설명 |
|---|---|---|
| `metrics.serviceMonitor.enabled` | `false` | `metrics` 포트 `/metrics` scrape |
| `metrics.serviceMonitor.interval` / `.scrapeTimeout` / `.labels` | 미설정 | 지정 시에만 렌더링 |
| `metrics.serviceMonitor.honorLabels` | `true` | claim이 있는 볼륨의 사용량 시리즈에서 `namespace`를 claim의 네임스페이스로 유지. `false`면 `exported_namespace`가 되고 네임스페이스별 recording rule이 claim 단위로 합산되지 않음 |
| `metrics.prometheusRule.enabled` | `false` | 알림 10종과 recording rule 2개(v0.7.0은 알림 3종) |
| `metrics.prometheusRule.syncStaleSeconds` | 미설정 | 동기화·사용량 샘플 지연 임계값(초, 양의 정수). 미설정 시 `syncInterval`의 10배(30s면 300). `1.5m`, `500ms`처럼 h/m/s 정수로 안 쓴 값이면 필수 |
| `metrics.prometheusRule.labels` | 미설정 | Prometheus의 rule selector용 라벨 |
| `dashboard.enabled` | `false` | `<fullname>-dashboard` ConfigMap, `grafana_dashboard: "1"` 라벨 |
| `dashboard.labels` / `.annotations` | `{}` | 추가 라벨·annotation |

ServiceMonitor는 항상 Pod의 노드 이름(`__meta_kubernetes_pod_node_name`)을 `node` 라벨로 붙입니다. 대시보드의 노드별 에이전트 상태 패널이 이 라벨을 사용합니다. 알림 규칙과 대시보드 패널 구성은 [운영 및 모니터링](/oss/nfs-quota-agent/operations)을 참고하세요.

### 알림 규칙

`Critical`은 `NFSQuotaUsageExceeded`, `NFSQuotaAgentDown`, `NFSQuotaLimitsNotEnforced`이고 나머지는 `warning`입니다. "2주기"는 `syncInterval`의 2배(최소 300초)입니다.

| 알림 | 조건 | `for` |
|---|---|---|
| `NFSQuotaUsageHigh` | 사용률 > 90% | 5m |
| `NFSQuotaUsageExceeded` | 사용률 >= 100% | 5m |
| `NFSQuotaAgentDown` | `nfs_quota_agent_info` 없음 | 1m |
| `NFSQuotaPVFailed` (새) | `failed` PV가 있음(reason별) | 2주기 |
| `NFSQuotaLimitsNotEnforced` (새) | limit 강제 안 됨 | 5m |
| `NFSQuotaEnforcementUnknown` (새) | 강제 여부를 판정하지 못함(active) | 2주기 |
| `NFSQuotaSyncStale` (새) | full sync 성공이 임계값보다 오래됨 | 5m |
| `NFSQuotaUsageSampleStale` (새) | 사용량 샘플 지연 | 5m |
| `NFSQuotaVerificationFailing` (새) | 15분간 read-back 검증 실패 증가 | 1m |
| `NFSQuotaLimitsUnknown` (새) | limit을 읽지 못함(active) | 15m |

recording rule은 `namespace:nfs_quota_used_bytes:sum`, `namespace:nfs_quota_limit_bytes:sum`입니다. 업그레이드하면 사용량 시리즈에 `pv`, `pvc`, `namespace` 라벨이 생겨 시리즈가 새로 시작되고 `for:` 타이머가 초기화되므로, 쿼리·대시보드·Alertmanager route를 확인합니다. 릴리스 노트는 새 알림 대부분이 실제 클러스터에서 발화하는지는 검증하지 않았다고 밝힙니다.

## PodDisruptionBudget

| Key | 기본값 |
|---|---|
| `podDisruptionBudget.enabled` | `true` |
| `podDisruptionBudget.maxUnavailable` | `1` |
| `podDisruptionBudget.minAvailable` | 미설정 (템플릿은 값이 있으면 렌더링) |

`kubectl drain`은 DaemonSet Pod을 evict하지 않으므로 이 PDB에 막히지 않습니다. 대상은 cluster-autoscaler, descheduler처럼 Eviction API를 직접 호출하는 주체입니다. 저장소의 호환성 기록에는 k3s v1.36.3에서 DaemonSet 기반 PDB의 `disruptionsAllowed`가 계속 0으로 남아 모든 직접 eviction이 429로 거부되는 Kubernetes 쪽 한계가 적혀 있습니다. `helm upgrade`의 롤링 교체는 Eviction API를 쓰지 않으므로 영향이 없습니다.

## NetworkPolicy

| Key | 기본값 | 설명 |
|---|---|---|
| `networkPolicy.enabled` | `false` | |
| `networkPolicy.annotations` | `{}` | |
| `networkPolicy.ingress.from` | `[]` | 비어 있으면 모든 출처에서 허용 포트로 접근 가능 |
| `networkPolicy.egress.enabled` | `false` | `true`면 Egress 정책 추가 |
| `networkPolicy.egress.apiServer` | `[]` | `cidr`, `port`, `protocol`(기본 TCP) 목록 |

- Ingress는 컨테이너 포트 이름으로 `metrics`를, `webUI.enabled`일 때 `http`를 허용합니다. 포트 번호가 아니라 이름으로 매칭하므로 주소를 바꿔도 따라갑니다.
- Egress를 켜면 DNS(UDP/TCP 53)를 허용하고, `apiServer` 목록이 있으면 그 CIDR·포트만, 비어 있으면 모든 목적지(`- {}`)를 허용합니다. API 서버 주소는 클러스터마다 다르므로 egress를 실제로 좁히려면 목록을 직접 채워야 합니다.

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

## RBAC 규칙

ClusterRole은 기능 값에 따라 규칙이 늘어납니다. `delete` 동사와 와일드카드는 없습니다.

| API 그룹 | 리소스 | 동사 | 조건 |
|---|---|---|---|
| core | `persistentvolumes` | get, list, watch, update, patch | 항상 |
| core | `namespaces`, `limitranges`, `resourcequotas` | get, list, watch | 항상 |
| core | `persistentvolumeclaims` | get, list, watch | `quotaPolicy.enabled` |
| `quota.nfs.io` | `quotapolicies` | get, list, watch | `quotaPolicy.enabled` |
| `quota.nfs.io` | `quotapolicies/status` | update | `quotaPolicy.enabled` |
| `events.k8s.io` | `events` | create, patch | `events.enabled` |

dashboard 토큰은 kubelet이 `secretKeyRef`를 해석하므로 Secret RBAC가 추가되지 않으며, `make helm-auth-check`가 렌더 결과를 검사합니다.

StorageClass 읽기 권한은 어떤 설정에서도 렌더링되지 않습니다. `QuotaPolicy`의 `storageClassNames`는 PV의 `spec.storageClassName`만 비교하기 때문이며, `make helm-rbac-check`가 이를 검사합니다.

## 설치 후 안내(NOTES)

`helm install` 출력에는 다음이 포함됩니다.

- 네임스페이스에 `pod-security.kubernetes.io/enforce=privileged` 라벨이 필요하다는 안내(없으면 Pod이 0개로 남음)
- 첫 성공 검증 절차(rollout 확인 → 테스트 PVC → PV annotation → 서버 측 quota 리포트 → 한도 초과 쓰기)
- offline 번들 검증 명령
- Pod이 안 보일 때 DaemonSet의 `FailedCreate` 이벤트를 보라는 안내
- Pod이 Ready가 아닐 때 `/ready` 확인 방법(`config.metricsAddr`가 비었으면 그 영향 안내)과 PV 상태·실패 사유 조회 명령
