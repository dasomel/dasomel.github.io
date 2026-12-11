---
title: "Narwhal"
description: "재현 가능하고 검증 가능한 Kubernetes Internal Developer Platform"
github: "https://github.com/dasomel/narwhal"
tags: ["Kubernetes", "Vagrant", "GitOps", "IDP", "Istio Ambient", "Argo CD", "Cilium", "Air-Gap", "Keycloak", "Observability"]
order: 6
type: "own"
featured: true
problem: "수십 개 Cloud Native 프로젝트를 개별적으로 설치하면 DNS, TLS, identity, networking, startup order, version compatibility 같은 integration seam에서 반복적인 장애가 발생하고 업그레이드 때 다시 검증해야 함"
solution: "48개 GitOps-managed ArgoCD application을 하나의 reproducible IDP로 통합하고, 날짜별 incident 기록(532행)을 400여 개의 static regression checks와 live verification suite로 연결"
---

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인

## 프로젝트 소개

**Narwhal**은 Kubernetes 위에 GitOps, IAM/SSO, Service Mesh, Observability, Registry, Storage, Backup, Policy, API Gateway와 Management Portal을 함께 제공하는 오픈소스 **Internal Developer Platform (IDP)**입니다.

Narwhal의 핵심은 Kubernetes 자체를 설치하는 것이 아닙니다. 실제 운영 비용이 발생하는 **컴포넌트 사이의 integration seam**을 하나의 제품 경계로 다루는 것입니다.

```text
Kubernetes
   ↓
GitOps / Identity / Networking / Security
   ↓
Observability / Storage / Backup / Registry
   ↓
Management Portal
   ↓
Developer / Operator Experience
```

## 현재 규모

v1.5.0 소스와 CHANGELOG에서 직접 확인한 수치입니다. README 본문의 일부 수치(35 apps, 440 incidents, 51 checks, 104 images, 27 charts)는 갱신되지 않은 값이라 아래 값과 다릅니다.

| 항목 | 현황 |
|---|---|
| Activity | 2026-02-08 이후 개발, CHANGELOG 기준 0.1.0~1.5.0, latest v1.5.0 (2026-11-14) |
| Integration | ArgoCD application 48개 (`narwhal-apps` 47개 + app-of-apps, v1.5.0 검증에서 48/48 Synced/Healthy) |
| Regression | `regression-check-kakao.sh --static`의 정적 검사 400여 개(R1~R345), CI에서 push·PR마다 실행 |
| Live verification | `verify-cluster.sh` 17개 섹션, `test-sso.sh` 160/160 (HA)·144/144 (single) 통과 |
| Integration knowledge | `lessons-log.md` 날짜 행 532개 |
| Deployment | Vagrant ARM64 (HA 3+3 또는 single-node), Kakao Cloud AMD64, air-gapped |
| Offline bundle | `images.txt` 이미지 108개(아키텍처 공용 목록), Helm 차트 26개, binaries, manifests, OS packages |

이 수치는 commit 수를 강조하기 위한 것이 아니라, **통합 복잡성을 얼마나 반복해서 검증했는지**를 설명하는 운영 증거입니다.

## 현재 상태

최신 릴리스는 **v1.5.0**(2026-11-14)입니다. 기본 HA 토폴로지에 single-node 로컬 개발 프로파일을 추가하고, 개편된 Portal 1.1.15와 알림 채널·인증·암호화 백업 연동을 배포한 릴리스입니다.

- **로컬 토폴로지 명시**(#662, #664): 기본은 HA(컨트롤 플레인 3대 + 워커 3대). `NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 10 vCPU / 24GB VM 한 대와 CNPG 인스턴스 1개를 쓰며 HA를 제공하지 않음
- **알림 채널**: Portal이 관리하는 Alertmanager receiver로 채널 설정과 발화 경보 조회(#612, #614)
- **Keycloak**: 사용자 로그인 이벤트 30일 보존과 Portal 서비스 계정 `view-events` 권한(#648, #652)
- **OpenBao 암호화 스냅샷**(#613): GitOps가 수신자 지문을 고정하고 개인키는 오프라인 보관. 복원은 런북에 따라 별도 검증 필요
- **Harbor 보안 DB**: `trivy-db-refresh` 보존·GC 호출의 일시적 5xx 재시도(#670)
- **검증**: 새 설치에서 HA는 앱 48/48 Synced/Healthy·`test-sso.sh` 160/160, single은 앱 48/48·`test-sso.sh` 144/144
- 컴포넌트: Kubernetes 1.35.7, nfs-quota-agent 0.5.0, Portal 이미지 1.1.15

직전 v1.4.0(2026-11-09)은 워커 VM 8GB, master-1 전용 NFS 데이터 디스크, CNPG·Velero·Trivy 경보를 더한 안정화 릴리스이고, v1.3.0(2026-10-22)은 air-gap 번들 무결성 체인과 trust boundary를 좁힌 hardening 릴리스입니다.

v1.5.0의 알려진 한계도 그대로 남겨 둡니다. 전체 백업 성공은 #657에서 추적 중이라 `PartiallyFailed`를 실패로 취급해야 하고, API 연결 장애 뒤 Keycloak Operator가 NotReady로 남을 수 있으며(#656), 팀 매핑이 없는 개발자의 기본 namespace 범위가 넓습니다(#659).

## 핵심 구성

### Kubernetes / Networking

- Kubernetes **v1.35**
- Cilium **v1.19.x**
- Hubble **v1.19.x**
- kube-vip **v1.1.x**
- MetalLB **v0.16.x**
- APISIX **3.15.x**

### GitOps / Identity

- Argo CD **v3.4.x**
- Gitea **v1.26.x**
- Keycloak **26.5.x**

### Observability

- Prometheus Stack **v0.91.x**
- Loki **3.7.x**
- Grafana Alloy **v1.17.x**
- Tempo **2.9.x**
- Hubble

### Platform Services

- Harbor **v2.15.x**
- OpenBao **v2.5.x**
- Kyverno **v1.18.x**
- Headlamp **v0.46.x**
- SeaweedFS **v4.34.x**
- Velero **v1.18.x**
- CloudNative-PG **v1.29.x**
- Istio **v1.30.x** ambient mode

## Integration Seams를 제품으로 보기

예를 들어 다음은 단일 제품의 bug가 아니라 여러 시스템이 연결될 때 발생하는 문제입니다.

```text
Keycloak OIDC claim
       ↓
APISIX authentication
       ↓
service routing
       ↓
Istio ambient mTLS
       ↓
Kubernetes workload
```

Narwhal에서는 이런 경계를 문서, scripts, health checks, regression checks로 남깁니다. 따라서 특정 설정을 “한번 맞춰 놓는 것”이 아니라 업그레이드마다 다시 검증할 수 있습니다.

## Knowledge as Tests

Narwhal의 가장 중요한 운영 자산 중 하나는 `lessons-log.md`입니다.

장애를 다음과 같이 변환합니다.

```text
Incident
   ↓
Root Cause
   ↓
Discriminator
   ↓
Regression Check
   ↓
Future Upgrade Gate
```

각 incident에는 원인뿐 아니라 비슷하게 보이는 장애와 구분하기 위한 **discriminator**와 실패했던 접근까지 기록합니다. v1.5.0 기준으로 이 기록은 날짜 행 532개, 정적 regression check는 400여 개입니다. 여러 incident가 한 check로 묶이거나 라이브에서만 관찰 가능한 incident는 cluster·SSO suite로 가므로 두 수는 같지 않습니다.

## 검증 계층

Narwhal은 “pod가 Running인가?”만 검증하지 않습니다.

| Layer | Scope | Question |
|---|---:|---|
| Cluster Verification | 17개 섹션 | 클러스터와 플랫폼 application이 실제로 건강한가? |
| SSO Verification | 160/160 (HA, v1.5.0) | 여러 application의 identity flow가 end-to-end로 동작하는가? |
| Regression | 400+ (static) | 과거에 해결한 integration failure가 다시 발생하지 않았는가? |

실제 cluster 검증과 CI 회귀 검증을 분리함으로써 빠른 regression gate와 live environment verification을 동시에 유지합니다.

## Air-Gapped Installation

Narwhal은 인터넷 연결이 없는 환경을 중요한 운영 시나리오로 취급합니다.

```text
Online build
   ↓
images / charts / binaries / manifests / packages
   ↓
architecture-specific offline bundle
   ↓
verification
   ↓
install without live Internet
```

ARM64와 AMD64에 맞는 bundle을 사전에 만들고, upstream artifact identity와 내부 mirror 조건을 포함해 disconnected environment에서도 같은 platform contract를 재현하는 것을 목표로 합니다.

## Management Portal

Narwhal은 **Narwhal Portal**을 함께 사용해 day-2 운영을 제공합니다.

Portal(Next.js 16 + React 19)은 dashboard, Argo CD status, alerts, security, cost, governance, catalog, architecture 등의 platform-level context를 하나의 UI로 제공합니다. 포털 코드는 ADR-0001에 따라 별도 저장소 `narwhal-portal`에서 narwhal 저장소의 `portal/` 디렉터리로 통합되었고(2026-10-15), 릴리스는 `portal/vX.Y.Z` 태그와 이미지 `ghcr.io/dasomel/narwhal-portal`로 발행됩니다. narwhal v1.5.0은 Portal 이미지 1.1.15를 고정합니다.

즉,

```text
Narwhal = platform integration + operation
Narwhal Portal = developer / operator experience
```

라는 역할 분리를 유지합니다.

## 시작하기

```bash
git clone https://github.com/dasomel/narwhal.git
cd narwhal

# 호스트 아키텍처용 bundle을 한 번 생성 (Apple Silicon 기준)
AIRGAP_ARCH=arm64 scripts/airgap/07-save-binaries.sh
AIRGAP_ARCH=linux/arm64 scripts/airgap/03-save-helm-charts.sh

# 권장 진입점 (bundle 사전 검사 포함). single-node는 NARWHAL_TOPOLOGY=single
./scripts/up.sh

vagrant ssh master-1 -c "kubectl get nodes"
vagrant ssh master-1 -c "bash /home/vagrant/scripts/test/verify-cluster.sh"
```

검증된 로컬 경로는 Apple Silicon(arm64)의 VMware Fusion이며, HA 프로파일은 호스트 RAM 48GB 이상이 필요합니다. Kakao Cloud(AMD64) deployment와 air-gapped install profile도 별도로 운영합니다.

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [플랫폼 개요](/oss/narwhal/overview) | IDP 범위와 integration-first 철학 |
| Architecture | [아키텍처](/oss/narwhal/architecture) | HA control plane, network, service layout |
| GitOps | [GitOps](/oss/narwhal/gitops) | Argo CD + Gitea App-of-Apps |
| Networking | [네트워킹](/oss/narwhal/networking) | Cilium, MetalLB, APISIX, DNS |
| Security | [보안/SSO](/oss/narwhal/security) | Keycloak, OpenBao, Kyverno, TLS |
| Observability | [관측성](/oss/narwhal/observability) | Prometheus, Grafana, Loki, Tempo, Hubble |
| Storage | [스토리지](/oss/narwhal/storage) | NFS CSI, SeaweedFS, quota, PostgreSQL |
| Operations | [운영](/oss/narwhal/operations) | backup, restore, upgrade, air-gap |
| Testing | [검증/카오스](/oss/narwhal/testing) | regression, cluster verification, chaos |

## 프로젝트 관계

```text
kube-ready-box
       ↓
   Narwhal IDP
   ├── nfs-quota-agent
   ├── ldapium
   └── Narwhal Portal (portal/)

OpenForge
   └── shared engineering / supply-chain practices
```
