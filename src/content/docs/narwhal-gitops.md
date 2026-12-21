---
title: GitOps 워크플로
description: Argo CD + Gitea 3단계 App-of-Apps 구조, 실제 sync-wave 순서, 차트 values와 push-to-gitea 변경·태그·롤백 경로.
project: Narwhal
path: narwhal/gitops
order: 1102
lastModified: 2026-12-21
---

# GitOps 워크플로

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal의 플랫폼 애플리케이션은 **Argo CD v3.6.7**이 클러스터 안의 **Gitea v28.4.0** 저장소(`gitea-admin/narwhal-gitops`)를 바라보며 선언적으로 동기화합니다. Gitea는 v1.27.3 이후 업스트림 번호 체계가 1.x에서 28.x로 바뀌었습니다. 저장소 `gitops/` 디렉터리의 내용이 곧 이 Gitea 저장소의 루트이고, 차트는 같은 Gitea의 Helm 패키지 저장소(`/api/packages/gitea-admin/helm`)에서 가져옵니다. 루트와 자식 Application은 `automated` 동기화에 `prune`과 `selfHeal`이 켜져 있습니다(`argocd-projects`만 `prune` 없이 `selfHeal`).

## 3단계 App-of-Apps 구조

`14-gitops-bootstrap.sh`가 Gitea 소스를 검증한 뒤 루트 Application **`idp-apps`**(`devtools` 네임스페이스, AppProject `platform`)를 만듭니다. 검증에 실패하면 `idp-apps`를 만들지 않고 중단합니다. 루트는 `charts/narwhal-apps` Helm 차트를 렌더링하며, v1.6.0의 템플릿에는 자식 Application이 61개 있습니다. 그중 메타 앱 `narwhal-platform`이 Narwhal이 직접 작성한 매니페스트(Keycloak CR·테마, Portal, APISIX 라우트·인프라, 메시 정책, Argo CD 설정)를 다시 렌더링합니다. v1.6.0 검증(라이브 업그레이드 클러스터와 신규 설치 리허설, 둘 다 single 노드)에서 Argo CD Application은 62/62 Synced/Healthy였습니다.

<Mermaid chart={`flowchart TB
  ROOT["idp-apps\n루트 Application · devtools"] --> APPS["charts/narwhal-apps\n자식 Application 61개"]
  APPS --> MESH["wave -10 ~ -4\nistio-base · istiod · istiod-pdb"]
  APPS --> PRE["wave -1\nargocd-projects"]
  APPS --> BASE["wave 0 (기본)\ncert-manager · metallb · prometheus-stack · loki · tempo\nharbor · openbao · kyverno · seaweedfs · istio-cni ..."]
  APPS --> MID["wave 1 ~ 3\nrbac-policies · velero · apisix · kyverno-policies\nkisa-compliance · tenants"]
  APPS --> LATE["wave 4 ~ 6\nfalco · trivy-operator · ztunnel · velero-ui\nnarwhal-platform · cis-benchmark · notification-channels"]
  LATE --> PLAT["charts/narwhal-platform\nkeycloak-cr · narwhal-portal-k8s · apisix-routes\napisix-infra · istio-ambient-policies · argocd-config"]`} />

## Sync Wave 순서

자식 Application에는 `argocd.argoproj.io/sync-wave` 어노테이션이 붙어 있습니다. v1.6.0 `gitops/charts/narwhal-apps/templates/` 기준 값은 다음과 같습니다.

- **-10 / -5 / -4**: `istio-base`, `istiod`, `istiod-pdb` (Istio CRD가 가장 먼저)
- **-1**: `argocd-projects` (다른 Application이 참조하는 AppProject)
- **0 (어노테이션 없음 포함, 29개)**: cert-manager, MetalLB, Prometheus 스택, Loki, Tempo, `k8s-monitoring`, Harbor, OpenBao, Kyverno, SeaweedFS, istio-cni, `grafana-datasources`, `velero-crds`, `namespace-quotas`, 네임스페이스별 ingress 정책 일부 등
- **1**: `rbac-policies`, `velero`
- **2**: `apisix`, `kyverno-policies`, `kisa-compliance`, `headlamp-policy`, 네임스페이스별 ingress 정책 앱들
- **3**: `tenants`
- **4**: `falco`, `trivy-operator`
- **5**: `narwhal-platform`, `ztunnel`, `velero-ui`, `openbao-backup`, `openbao-unseal`, `ghost-pod-reaper`, `pss-compliance`, `trivy-db-refresh`
- **6**: `notification-channels`, `istio-telemetry-monitors`, `cis-benchmark`

`metallb`는 Kakao 프로바이더에서, `trivy-db-refresh`는 Kakao이거나 자동 갱신이 꺼져 있으면 렌더링되지 않습니다. `kubelet-csr-approver`는 프로비저닝이 `kubeletCsrNodes`에 노드 목록을 넣었을 때만 렌더링되며, Kakao에서 이 값이 비어 있으면 렌더링 자체가 실패합니다.

## `narwhal-apps` 차트 values

루트 Application이 렌더링하는 `charts/narwhal-apps/values.yaml`의 키는 다음과 같습니다. `narwhal-platform` 차트는 `baseDomain`과 `provider` 두 값을 받습니다(`provider`는 Portal 매니페스트의 Kakao 분기에 쓰임).

| 키 | 기본값 | 의미 |
|---|---|---|
| `baseDomain` | `local.narwhal.internal` | 서비스 호스트 이름의 도메인 |
| `provider` | `vagrant` | `vagrant` 또는 `kakao`. `kakao`면 MetalLB를 렌더링하지 않고 APISIX를 NodePort로 노출 |
| `kubeletCsrTopology`, `kubeletCsrNodes` | `single`, `{}` | kubelet serving 인증서 CSR 승인기에 넘기는 토폴로지와 노드 이름·사설 IP 목록. 프로비저닝이 Vagrantfile 또는 Kakao OpenTofu state에서 채움 |
| `podNetworkCidr` | `10.244.0.0/16` | APISIX Admin API 접근을 허용할 Pod CIDR (CNI 실제 풀과 같아야 함) |
| `apisixNodePorts.http`, `apisixNodePorts.tls` | `31080`, `31443` | Kakao 워커 LB 대상 NodePort (`provider: kakao`일 때만 사용) |
| `repoURL` | `http://gitea-http.devtools.svc.cluster.local:3000/gitea-admin/narwhal-gitops.git` | GitOps 저장소를 소스로 쓰는 Application의 Gitea 주소 |
| `securityDbAutoRefresh.enabled` | `true` | `trivy-db-refresh` CronJob 렌더링 여부 (`kakao`에서는 값과 무관하게 렌더링 안 함) |

single 토폴로지에서는 `scripts/gitops/apply-topology.sh`가 Gitea에 올라가는 사본에 축소된 레플리카를 적용하므로, selfHeal이 HA 레플리카로 되돌리지 않습니다.

이 밖에 사람이 직접 쓰지 않는 디렉터리도 있습니다. `resources/tenants/`는 Portal이 연 PR로만 바뀌며 `tenants` Application이 동기화합니다. v1.6.0부터 이 디렉터리의 파일은 정적 게이트 R474의 테넌트 계약을 통과해야 합니다([보안 및 인증 체계](/oss/narwhal/security)).

## AppProject와 버전 고정

- **AppProject `platform`**: 클러스터 범위 리소스 화이트리스트에 14종(Namespace, 웹훅 설정 2종, CRD, ClusterComplianceReport, ClusterIssuer, CiliumClusterwideNetworkPolicy, Kyverno `ValidatingPolicy`·`MutatingPolicy`·`ImageValidatingPolicy`, IngressClass, ClusterRole, ClusterRoleBinding, PriorityClass)이 있습니다. Kyverno 1.20으로 올리면서 `kyverno.io/ClusterPolicy`는 빠지고 CEL 정책 3종이 들어갔습니다.
- **AppProject `tenants`**: `dev`, `dev-*` 네임스페이스만 대상으로 하고 클러스터 범위 리소스는 허용하지 않습니다. `tenants` Application을 이 프로젝트로 옮기는 일은 권한 변경이라 소유자 결정으로 남아 있습니다.
- **`targetRevision` 고정 (R499)**: `gitops/`와 `scripts/`의 모든 Helm 차트 소스는 정확한 버전이어야 하고, git 소스는 40자리 SHA·정확한 태그이거나 이유가 적힌 클러스터 내 Gitea `HEAD` 허용 목록에 있어야 합니다. `*`, 범위, `latest`, 브랜치 이름, `targetRevision` 누락, `--version` 없는 원격 `helm install`, `/latest/`·main 브랜치 URL의 `kubectl apply -f`는 정적 검사에서 실패합니다. 각 버전 값의 출처는 `versions/*.yaml` 매니페스트이며 [운영 도구 레퍼런스](/oss/narwhal/reference)에 정리했습니다.
- Argo CD 3.6은 `ServerSideApply=true` Application에 Server-Side Diff를 씁니다. diff 때마다 kube-apiserver dry-run이 늘고, Kyverno 같은 웹훅이 diff에 참여합니다.

## GitOps 밖에서 설치되는 것

Cilium, kube-vip, CNPG Operator, Keycloak Operator, Gitea, Argo CD는 Argo CD가 존재하기 전에 프로비저닝 스크립트가 설치합니다. cert-manager, MetalLB, APISIX는 `08-1-networking.sh`가 먼저 설치한 뒤 Application이 관리를 이어받습니다. CNPG `narwhal-db` Cluster는 어떤 Application도 소유하지 않고 `14-gitops-bootstrap.sh`가 `kubectl apply`로 적용하므로, 변경 시 `kubectl apply -f gitops/resources/narwhal-db.yaml`로 직접 적용해야 합니다. 그 base backup 일정(`narwhal-db-backup`, 매일 02:00)도 `07-cnpg.sh`가 만들며, v1.6.0에서는 어디서도 적용되지 않던 `gitops/resources/cnpg-backup.yaml`이 삭제되었습니다(#983).

## 변경 반영과 확인

`kubectl apply`로 직접 바꾼 리소스는 selfHeal이 되돌리고, 로컬 커밋만으로는 Argo CD가 보지 못합니다. 변경은 `push-to-gitea.sh`로 Gitea에 반영합니다.

```bash
# 특정 파일만 Gitea에 반영하고 해당 Application을 refresh
ARGOCD_APP=narwhal-platform scripts/gitops/push-to-gitea.sh \
  "fix: update portal manifest" charts/narwhal-platform/templates/narwhal-portal-k8s.yaml

# 전체 Application 상태 조회 (Argo CD는 devtools 네임스페이스)
kubectl -n devtools get applications

# 특정 Application의 동기화 상태
kubectl -n devtools get application narwhal-platform -o jsonpath='{.status.sync.status}{"\n"}'
```

`push-to-gitea.sh`는 경로 없이 실행하면 `gitops/` 전체를 미러링하고, 디렉터리를 주면 그 디렉터리를 정확히 복제해 로컬에서 지운 파일도 Gitea에서 지웁니다. `resources`와 `resources/tenants`는 Portal이 관리하는 테넌트 파일이 Gitea에만 있으므로 디렉터리 단위 반영을 거부합니다. 반영 후에는 `ARGOCD_APP`(기본 `narwhal-portal`)과 루트 `idp-apps`에 hard refresh를 요청합니다.

```bash
# 방금 반영한 커밋에 바뀌지 않는 릴리스 태그를 붙임
scripts/gitops/push-to-gitea.sh --tag v1.2.3

# 태그 시점의 트리를 새 커밋으로 다시 반영 (main 히스토리는 다시 쓰지 않음, 로컬 gitops/가 dirty면 거부)
scripts/gitops/push-to-gitea.sh --rollback v1.2.3
```
