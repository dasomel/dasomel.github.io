---
title: "Narwhal"
description: "재현 가능하고 검증 가능한 Kubernetes Internal Developer Platform"
github: "https://github.com/dasomel/narwhal"
tags: ["Kubernetes", "Vagrant", "GitOps", "IDP", "Istio Ambient", "Argo CD", "Cilium", "Air-Gap", "Keycloak", "Observability"]
order: 6
type: "own"
featured: true
problem: "수십 개 Cloud Native 프로젝트를 개별적으로 설치하면 DNS, TLS, identity, networking, startup order, version compatibility 같은 integration seam에서 반복적인 장애가 발생하고 업그레이드 때 다시 검증해야 함"
solution: "62개 GitOps-managed ArgoCD application을 하나의 reproducible IDP로 통합하고, 날짜별 incident 기록(704행)을 590여 개의 static regression checks와 live verification suite로 연결"
---

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-27 확인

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

v1.6.0 소스와 CHANGELOG에서 확인한 수치입니다. 검증 결과는 상류 CHANGELOG의 기록이며, README 본문의 수치는 v1.5.0 기준이거나 어림값이라 아래 값과 다릅니다.

| 항목 | 현황 |
|---|---|
| Activity | 2026-02-08 이후 개발, CHANGELOG 기준 0.1.0~1.6.0, latest v1.6.0 (2026-12-21) |
| Integration | ArgoCD application 62개 (`narwhal-apps` 61개 + app-of-apps, 2026-12-21 single-node 신규 설치에서 62/62 Synced/Healthy) |
| Regression | `regression-check-kakao.sh --static`의 정적 검사 590여 개(`check`/`check_not` 호출 592곳, R1~R499), CI에서 push·PR마다 실행 |
| Live verification | `verify-cluster.sh` 17개 섹션(2026-12-21 single: 133 PASS / 0 FAIL / 3 WARN), `test-sso.sh` 144/144 (single). HA는 v1.6.0에서 실행하지 않음 |
| Integration knowledge | `lessons-log.md` 날짜 행 704개 |
| Deployment | Vagrant ARM64 (HA 3+3 또는 single-node), Kakao Cloud AMD64, air-gapped |
| Offline bundle | `images.txt` 이미지 106개(아키텍처 공용 목록), Helm 차트, binaries, manifests, OS packages. v1.6.0의 air-gap 설치는 미검증 |

이 수치는 commit 수를 강조하기 위한 것이 아니라, **통합 복잡성을 얼마나 반복해서 검증했는지**를 설명하는 운영 증거입니다.

## 현재 상태

최신 릴리스는 [**v1.6.0**](https://github.com/dasomel/narwhal/releases/tag/v1.6.0)(2026-12-21)입니다. Kubernetes 1.38.0이 기본 설치 버전이 되고 v1.5.0 이후 30개가 넘는 OSS 컴포넌트를 올린 릴리스입니다.

- **Kubernetes 1.38.0 기본화**: 로컬 single-node 클러스터에서 1.36.8 → 1.37.4 → 1.38.0 라이브 업그레이드를 확인하고 `scripts/ops/upgrade-k8s.sh`를 제공
- **버전 관리**: `versions/*.yaml` 매니페스트가 `VERSIONS.md` 표와 Portal의 OSS 버전 목록을 생성하고, 정적 검사가 핀 불일치와 floating revision을 차단
- **Kyverno 1.20**: 정책을 `policies.kyverno.io` CEL 타입으로 전환
- **운영·보안**: kube-apiserver 감사 로그의 Loki 보존, 인증서 만료·CoreDNS SLI·admission webhook·CNPG 백업 경보, NetworkPolicy·ResourceQuota·read-only rootfs 등 hardening
- **검증 (2026-12-21 single-node 신규 설치)**: 앱 62/62 Synced/Healthy, `verify-cluster.sh` 133 PASS / 0 FAIL / 3 WARN, `test-sso.sh` 144 PASS / 0 FAIL, `verify-backup.sh` 16 PASS / 1 FAIL / 4 WARN(FAIL은 클러스터별로 활성화하는 OpenBao 스냅샷 수신자)
- 컴포넌트: Kubernetes 1.38.0, nfs-quota-agent 0.6.0, Portal 이미지 1.2.0

v1.6.0의 알려진 한계: air-gap 번들 빌드와 `AIRGAP=1` 설치, HA(3+3) 토폴로지, 1.38 CNCF conformance는 이번 릴리스에서 실행하지 않았습니다. 새 설치에서는 Trivy DB를 Harbor로 복사하기 전까지 `trivy-server`가 CrashLoopBackOff이고, OpenBao 스냅샷 수신자도 운영자가 설정해야 합니다.

v1.6.0 이후 main에는 다음 플랫폼 미릴리스 작업이 쌓여 있습니다.

- Kubernetes etcd의 6시간 주기 암호화 스냅샷(7일 보관)과 운영자 Mac으로의 일일 복사. 스냅샷 작업은 일회용 kubeadm 클러스터에서만 시험했고 Vagrant·Kakao에서는 시험하지 않았습니다.
- kube-apiserver 감사 로그를 별도 Loki 테넌트로 분리해 Grafana에서 조회할 수 없게 하고, `guest` 그룹의 Grafana 로그인을 거부
- 설치 스크립트의 비밀번호·토큰을 명령줄 인자와 설치 출력에서 제거
- 정적 회귀 검사를 CI에서 8개 shard로 나눠 실행

직전 v1.5.0(2026-11-14)은 single-node 개발 프로파일(`NARWHAL_TOPOLOGY=single`, 10 vCPU / 24GB, HA 아님), 알림 채널, OpenBao 암호화 스냅샷을 더한 릴리스입니다. 당시 알려진 한계였던 #657(전체 백업), #656(Keycloak Operator), #659(팀 미매핑 개발자 범위) 이슈는 2026-11-15에 닫혔습니다.

## 핵심 구성

### Kubernetes / Networking

- Kubernetes **v1.38**
- Cilium **v1.20.x**
- Hubble **v1.20.x**
- kube-vip **v1.3.x**
- MetalLB **v0.16.x**
- APISIX **3.21.x**

### GitOps / Identity

- Argo CD **v3.6.x**
- Gitea **v28.4.x**
- Keycloak **26.8.x**

### Observability

- Prometheus Stack **v0.95.x**
- Loki **3.7.x**
- Grafana Alloy **v1.23.x**
- Tempo **3.1.x**
- Hubble

### Platform Services

- Harbor **v2.16.x**
- OpenBao **v2.7.x**
- Kyverno **v1.20.x**
- Headlamp **v0.46.x**
- SeaweedFS **v4.58.x**
- Velero **v1.19.x**
- CloudNative-PG **v1.31.x**
- Istio **v1.32.x** ambient mode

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

각 incident에는 원인뿐 아니라 비슷하게 보이는 장애와 구분하기 위한 **discriminator**와 실패했던 접근까지 기록합니다. v1.6.0 기준으로 이 기록은 날짜 행 704개, 정적 regression check는 590여 개입니다. 여러 incident가 한 check로 묶이거나 라이브에서만 관찰 가능한 incident는 cluster·SSO suite로 가므로 두 수는 같지 않습니다.

## 검증 계층

Narwhal은 “pod가 Running인가?”만 검증하지 않습니다.

| Layer | Scope | Question |
|---|---:|---|
| Cluster Verification | 17개 섹션 | 클러스터와 플랫폼 application이 실제로 건강한가? |
| SSO Verification | 144/144 (single, v1.6.0) | 여러 application의 identity flow가 end-to-end로 동작하는가? |
| Regression | 590+ (static) | 과거에 해결한 integration failure가 다시 발생하지 않았는가? |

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

Portal(Next.js 16 + React 19)은 dashboard, Argo CD status, alerts, security, cost, governance, catalog, architecture 등의 platform-level context를 하나의 UI로 제공합니다. 포털 코드는 ADR-0001에 따라 별도 저장소 `narwhal-portal`에서 narwhal 저장소의 `portal/` 디렉터리로 통합되었고(2026-10-15), 릴리스는 `portal/vX.Y.Z` 태그와 이미지 `ghcr.io/dasomel/narwhal-portal`로 발행됩니다. narwhal v1.6.0은 Portal 이미지 1.2.0을 고정합니다.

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
