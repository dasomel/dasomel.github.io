---
title: 플랫폼 개요
description: Narwhal IDP의 설계 원칙, 3계층 모델, HA/single 토폴로지와 v1.5.0 컴포넌트 버전.
project: Narwhal
path: narwhal/overview
order: 1100
lastModified: 2026-12-11
---

# 플랫폼 개요

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인

**Narwhal**은 Kubernetes v1.35.7 위에 GitOps, IAM/SSO, Service Mesh, Observability, Registry, Storage, Backup, Policy, API Gateway, 관리 포털을 통합해 **설치부터 검증·운영까지 하나의 재현 가능한 플랫폼**으로 제공하는 오픈소스 **Internal Developer Platform (IDP)**입니다. Kubernetes 설치 도구가 아니라, 독립적으로 개발된 프로젝트들이 DNS·인증서·아이덴티티·네트워크·기동 순서·버전 호환성에서 함께 동작하도록 만드는 통합 계층입니다.

## 핵심 엔지니어링 철학

1. **통합이 산출물이다**: 컴포넌트 자체가 아니라 컴포넌트 사이의 이음매(API 서버가 받는 OIDC `aud` 클레임, 메시가 손상시키는 SSO 쿠키, 폐쇄망에서 끊기는 차트 저장소, 파드를 거부하게 될 정책)를 스크립트화하고 CI에서 검증합니다.
2. **사건 → 교훈 → 판별자 → 회귀 테스트**: 통합 실패는 `docs/common/lessons-log.md`에 판별자와 함께 기록됩니다(v1.5.0 기준 날짜별 행 532개). 이 기록은 `regression-check-kakao.sh --static`의 검사 항목(R1~R345 번호의 정적 검사 400여 개)으로 이어지며, CI의 lint 워크플로가 푸시마다 실행합니다.
3. **배포 대상 무관**: Vagrant(Apple Silicon arm64), Kakao Cloud(AMD64), 완전 폐쇄망에서 같은 플랫폼 계층을 사용합니다. 폐쇄망 번들에는 컨테이너 이미지, Helm 차트, 바이너리, 원격 매니페스트, OS 패키지가 들어 있고, `AIRGAP=1 scripts/up.sh`는 기본 라우트를 제거한 상태로 설치합니다.

## 3계층 아키텍처 모델

<Mermaid chart={`flowchart TB
  L3["L3 · Management & Developer Experience\nNarwhal Portal 1.1.15 (portal/) · 메트릭 · GitOps 상태 · 보안 · 비용 · 셀프서비스 카탈로그"]
  L2["L2 · Platform Services & Governance\nArgo CD + Gitea · Keycloak + APISIX · Prometheus/Grafana/Loki/Tempo · Harbor · NFS/SeaweedFS/CNPG · Velero · OpenBao/Kyverno/Falco"]
  L1["L1 · Infrastructure & Core Networking\nKubernetes v1.35.7 (HA 3+3 또는 single) · kube-vip · Cilium · MetalLB · Istio Ambient · Ubuntu 26.04 XFS box"]
  L3 -->|"platform APIs / identity / telemetry"| L2
  L2 -->|"cluster services / policy / storage / networking"| L1`} />

상위 계층은 하위 계층의 구현을 직접 노출하기보다 안정적인 플랫폼 계약을 소비합니다. 관리 포털 소스는 ADR-0001에 따라 narwhal 저장소의 `portal/`로 통합되었고, 클러스터는 `ghcr.io/dasomel/narwhal-portal:1.1.15` 이미지를 고정해 사용합니다.

## 토폴로지와 베이스라인

- **HA (기본)**: master 3대(2 vCPU / 6GB) + worker 3대(4 vCPU / 8GB). VM 합계 18 vCPU, 42GB이므로 호스트 RAM 48GB 이상이 필요합니다. etcd 3-member quorum으로 컨트롤 플레인 1대 장애를 허용합니다.
- **single (v1.5.0 신규)**: `NARWHAL_TOPOLOGY=single ./scripts/up.sh`로 10 vCPU / 24GB VM 한 대를 만듭니다. CNPG 인스턴스 1개와 축소된 복제 수를 쓰며 HA를 제공하지 않는 개발용 프로파일입니다.
- **네트워크 대역**: Node `192.168.56.0/24`, API VIP `192.168.56.100`, Pod `10.244.0.0/16`, Service `10.96.0.0/12`, MetalLB 풀 `192.168.56.200-220`
- **DNS**: `*.local.narwhal.internal` → `192.168.56.200` (master 노드의 dnsmasq)
- **베이스 box**: `dasomel/ubuntu-26.04-xfs` 0.3.1 (Ubuntu 26.04, kernel 7.0). 검증된 로컬 경로는 Apple Silicon의 VMware Fusion입니다.

## 주요 컴포넌트 버전 (VERSIONS.md 기준)

| 영역 | 컴포넌트 |
|---|---|
| 네트워크 | Cilium 1.19.4, kube-vip 1.1.2, MetalLB 0.16.1, APISIX 3.15.0 |
| 메시 | Istio 1.30.1 (ambient) |
| GitOps | Argo CD 3.4.4, Gitea 1.26.2 |
| 아이덴티티·보안 | Keycloak 26.5.7, cert-manager 1.20.2, OpenBao 2.5.4, Kyverno 1.18.1, Falco 0.45.1 |
| 데이터·백업 | CloudNative-PG 1.29.1 (PostgreSQL 18.3), SeaweedFS 4.34, Velero 1.18.1 |
| 관측성·레지스트리 | kube-prometheus-stack 차트 86.2.3, Loki 3.7.3, Tempo 2.9.0, Alloy 1.17.0, Harbor 2.15.1 |

Kubernetes는 의도적으로 업스트림 최신 마이너보다 뒤를 따라가며, 통합 컴포넌트들이 호환 버전을 낼 시간을 확보합니다. 1.35 브랜치는 2027-02-28까지 지원됩니다.
