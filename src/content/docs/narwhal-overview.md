---
title: 플랫폼 개요
description: Narwhal IDP의 설계 원칙, 3계층 모델, HA/single 토폴로지와 v1.6.0 컴포넌트 버전.
project: Narwhal
path: narwhal/overview
order: 1100
lastModified: 2026-12-28
---

# 플랫폼 개요

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

**Narwhal**은 Kubernetes v1.38.0 위에 GitOps, IAM/SSO, Service Mesh, Observability, Registry, Storage, Backup, Policy, API Gateway, 관리 포털을 통합해 **설치부터 검증·운영까지 하나의 재현 가능한 플랫폼**으로 제공하는 오픈소스 **Internal Developer Platform (IDP)**입니다. Kubernetes 설치 도구가 아니라, 독립적으로 개발된 프로젝트들이 DNS·인증서·아이덴티티·네트워크·기동 순서·버전 호환성에서 함께 동작하도록 만드는 통합 계층입니다.

## 핵심 엔지니어링 철학

1. **통합이 산출물이다**: 컴포넌트 자체가 아니라 컴포넌트 사이의 이음매(API 서버가 받는 OIDC `aud` 클레임, 메시가 손상시키는 SSO 쿠키, 폐쇄망에서 끊기는 차트 저장소, 파드를 거부하게 될 정책)를 스크립트화하고 CI에서 검증합니다.
2. **사건 → 교훈 → 판별자 → 회귀 테스트**: 통합 실패는 `docs/common/lessons-log.md`에 판별자와 함께 기록됩니다(v1.6.0 기준 날짜별 행 704개). 이 기록은 `regression-check-kakao.sh --static`의 검사 항목(R1~R499 번호의 정적 검사 590여 개)으로 이어지며, CI의 lint 워크플로가 main 푸시와 PR마다 실행합니다.
3. **배포 대상 무관**: Vagrant(Apple Silicon arm64), Kakao Cloud(AMD64), 완전 폐쇄망에서 같은 플랫폼 계층을 사용합니다. 폐쇄망 번들에는 컨테이너 이미지, Helm 차트, 바이너리, 원격 매니페스트, OS 패키지가 들어 있고, `AIRGAP=1 scripts/up.sh`는 기본 라우트를 제거한 상태로 설치합니다.

## 3계층 아키텍처 모델

<Mermaid chart={`flowchart TB
  L3["L3 · Management & Developer Experience\nNarwhal Portal 1.2.0 (portal/) · 메트릭 · GitOps 상태 · 보안 · 비용 · 셀프서비스 카탈로그"]
  L2["L2 · Platform Services & Governance\nArgo CD + Gitea · Keycloak + APISIX · Prometheus/Grafana/Loki/Tempo · Harbor · NFS/SeaweedFS/CNPG · Velero · OpenBao/Kyverno/Falco"]
  L1["L1 · Infrastructure & Core Networking\nKubernetes v1.38.0 (HA 3+3 또는 single) · kube-vip · Cilium · MetalLB · Istio Ambient · Ubuntu 26.04 XFS box"]
  L3 -->|"platform APIs / identity / telemetry"| L2
  L2 -->|"cluster services / policy / storage / networking"| L1`} />

상위 계층은 하위 계층의 구현을 직접 노출하기보다 안정적인 플랫폼 계약을 소비합니다. 관리 포털 소스는 ADR-0001에 따라 narwhal 저장소의 `portal/`로 통합되었고, 클러스터는 `ghcr.io/dasomel/narwhal-portal:1.2.0` 이미지를 고정해 사용합니다.

## 토폴로지와 베이스라인

- **HA (기본)**: master 3대(2 vCPU / 6GB) + worker 3대(4 vCPU / 8GB). VM 합계 18 vCPU, 42GB이므로 호스트 RAM 48GB 이상이 필요합니다. etcd 3-member quorum으로 컨트롤 플레인 1대 장애를 허용합니다.
- **single (v1.5.0부터)**: `NARWHAL_TOPOLOGY=single ./scripts/up.sh`로 10 vCPU / 24GB VM 한 대를 만듭니다. CNPG 인스턴스 1개와 축소된 복제 수를 쓰며 HA를 제공하지 않는 개발용 프로파일입니다.
- **네트워크 대역**: Node `192.168.56.0/24`, API VIP `192.168.56.100`, Pod `10.244.0.0/16`, Service `10.96.0.0/12`, MetalLB 풀 `192.168.56.200-220`
- **DNS**: `*.local.narwhal.internal` → `192.168.56.200` (master 노드의 dnsmasq)
- **베이스 box**: `dasomel/ubuntu-26.04-xfs` 0.3.1 (Ubuntu 26.04, kernel 7.0). 검증된 로컬 경로는 Apple Silicon의 VMware Fusion입니다. 지원하는 노드 OS는 Ubuntu 24.04와 26.04뿐이며, 그 밖의 OS에서는 프로비저닝 스크립트가 중단합니다.

## 주요 컴포넌트 버전 (VERSIONS.md 기준)

| 영역 | 컴포넌트 |
|---|---|
| 네트워크 | Cilium 1.20.5, kube-vip 1.3.2, MetalLB 0.16.2, APISIX 3.21.0 |
| 메시 | Istio 1.32.1 (ambient) |
| GitOps | Argo CD 3.6.7, Gitea 28.4.0 |
| 아이덴티티·보안 | Keycloak 26.8.3, cert-manager 1.21.3, OpenBao 2.7.3, Kyverno 1.20.0, Falco 0.45.2 |
| 데이터·백업 | CloudNative-PG 1.31.0 (PostgreSQL 18.7), SeaweedFS 4.58, Velero 1.19.0 |
| 관측성·레지스트리 | kube-prometheus-stack 차트 96.4.0, Loki 3.7.11, Tempo 3.1.2, Alloy 1.23.0, Harbor 2.16.0 |

v1.6.0은 소유자 결정(2026-12-17)으로 2026-12-16에 나온 Kubernetes 1.38.0을 기본값으로 올렸습니다. upstream 일정상 1.38은 2028-02-28까지 지원됩니다. 다만 Cilium 1.20.5의 upstream 시험 범위는 Kubernetes 1.33~1.36이고, cert-manager는 1.36까지만 명시하며, Istio 1.32.1에는 waypoint Gateway 컨트롤러 이슈(istio/istio#61940)가 열려 있습니다. 검증 범위는 [회귀 검증 & 카오스](/oss/narwhal/testing)를 참고하세요.
