---
title: "Narwhal Portal"
description: "Narwhal Kubernetes Internal Developer Platform을 위한 운영·개발자 워크벤치"
github: "https://github.com/dasomel/narwhal/tree/main/portal"
tags: ["Kubernetes", "IDP", "Next.js", "React", "TypeScript", "Keycloak", "GitOps", "Platform Engineering"]
order: 7
type: "own"
featured: true
problem: "Kubernetes IDP를 구성하는 GitOps, SSO, 모니터링, 스토리지, 보안 컴포넌트는 각각의 UI를 제공하지만 플랫폼 전체 상태와 사용자 작업 흐름을 하나의 운영 화면에서 이해하기 어려움"
solution: "Narwhal 클러스터의 상태·애플리케이션·노드·카탈로그·보안·비용·거버넌스 정보를 하나의 Next.js 기반 포털로 통합하고, 백엔드 API와 Kubernetes 환경을 통해 day-2 운영 경험을 단순화"
---

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

## 프로젝트 소개

**Narwhal Portal**은 Narwhal Kubernetes Internal Developer Platform을 위한 중앙 관리 포털입니다. Narwhal이 Kubernetes, GitOps, SSO, Observability, Storage, Security와 같은 플랫폼 구성요소를 제공한다면, Portal은 사용자가 그 플랫폼을 실제로 이해하고 운영하기 위한 **통합 운영면(Operational Surface)**을 제공합니다.

포털은 특정 OSS 화면을 복제하는 대신, 플랫폼의 여러 신호를 하나의 사용자 경험으로 묶는 데 초점을 둡니다. 클러스터 상태, Argo CD 애플리케이션, 노드, 보안, 비용, 거버넌스, 서비스 카탈로그와 같은 정보는 각각의 원천 시스템을 기준으로 하되, 사용자가 문제의 위치와 다음 행동을 빠르게 파악할 수 있도록 중앙화합니다.

### 핵심 기능

| 영역 | 역할 |
|---|---|
| Dashboard | 클러스터 건강 상태, Argo CD 앱 상태, Alert 등 플랫폼 전반 요약 |
| Alerts | 발생 중인 알림과 cluster-admin용 알림 채널 설정 |
| Onboarding | 사용자용 시작 가이드와 kubeconfig 발급 흐름 |
| Catalog / My Apps | 배포된 서비스 카탈로그와 사용자별 애플리케이션 관점 제공 |
| Nodes | 노드 목록과 상태, 리소스 현황 확인, 서버 발급 1회용 승인을 거치는 노드 튜닝 Auto-Fix(cluster-admin) |
| Cost | 네임스페이스 및 워크로드 비용 가시화 |
| Security / Compliance | 취약점, 보안 정책(Kyverno 1.20 `policies.kyverno.io` CEL 정책 포함), RBAC 및 감사 관련 정보 확인 |
| Governance | Scorecard, DORA 및 운영 성숙도 관련 정보 |
| Architecture | 워크로드 준비 상태, 서비스 그래프, 인프라 뷰 |
| Templates / Tools | 반복적인 플랫폼 작업을 위한 개발자 도구 진입점 |
| Settings | 사용자, 라우트, 인증서, 정책 등 플랫폼 설정 관리 |

## 플랫폼 내 위치

<Mermaid chart={`flowchart TB
  IDP["Narwhal IDP\nKubernetes · GitOps · SSO · Observability · Storage · Security"]
  IDP -->|"platform APIs / cluster state"| PORTAL["Narwhal Portal\nNext.js + React"]
  PORTAL --> DASH["Dashboard"]
  PORTAL --> APPS["Catalog / My Apps"]
  PORTAL --> OPS["Nodes / Cost"]
  PORTAL --> SEC["Security / Governance"]
  PORTAL --> TOOLS["Architecture / Tools"]
  PORTAL -->|"day-2 experience"| USER["Developer / Operator"]`} />

Portal은 Narwhal 클러스터와 분리된 별도 제품이 아니라 **Narwhal 플랫폼의 day-2 운영 및 개발자 경험 계층**입니다. 따라서 Narwhal과 함께 사용할 때 가장 큰 가치가 발생합니다.

## 기술 스택

버전은 `portal/package.json`(v1.2.0) 기준입니다.

- **Next.js `^16.5.1` / React `19.3.1`** — App Router 기반 포털 애플리케이션(`output: "standalone"`)
- **TypeScript `^6.0.3`** — UI와 API 경계의 타입 안전성
- **Tailwind CSS `4.3.5` / shadcn/ui** — 재사용 가능한 관리 화면 구성(`@base-ui/react`, Lucide 아이콘)
- **TanStack Query / Zustand** — 서버 상태와 클라이언트 상태 관리
- **NextAuth `5.0.0-beta.32` + Keycloak OIDC** — 인증 및 플랫폼 사용자 세션 통합(`@auth/core` `^0.41.3`)
- **Valkey (`ioredis`)** — 애플리케이션 캐시와 라이브 이벤트 replay ring·pub/sub (전용 pub/sub 클라이언트로 fail-fast 캐시 클라이언트의 timeout/retry 제약을 분리). 1.2.0부터 노드 튜닝 승인 원장도 Valkey에 두며, 이 경로는 Valkey 장애 시 메모리로 대체하지 않고 503으로 거부
- **OpenBao** — 클러스터 배포에서는 projected SA 토큰을 쓰는 Kubernetes auth(`OPENBAO_AUTH_METHOD=kubernetes`)로 시크릿 접근
- **Skaffold / Kaniko** — Kubernetes 기반 inner-loop 개발(로컬 Docker 빌드 + 파일 동기화)과 클러스터 내부 이미지 빌드
- **Vitest / Playwright** — 단위·API 회귀 테스트(`vitest` `^4.1.12`)와 브라우저 E2E(`@playwright/test` `^1.65.2`). E2E는 개발 전용 mock 로그인으로 권한 경계를 검증하며 Keycloak SSO 자체를 증명하지는 않습니다(`portal/README.md`)
- **pnpm `10.27.0`** (`packageManager`로 고정)
- **런타임 이미지** — `node:22-alpine`(Node 22.24.0) 다이제스트 고정, `nextjs`(UID 1001) 사용자로 Next.js standalone 서버 실행

## 현재 상태

**`dasomel/narwhal-portal` 저장소는 아카이브되었고, 포털 코드는 [`dasomel/narwhal`의 `portal/`](https://github.com/dasomel/narwhal/tree/main/portal) 디렉토리로 이동했습니다**(narwhal ADR-0001: 커밋 415건 history를 `git-filter-repo`로 이관, 열린 이슈 27건은 narwhal #356~#382로 이전). 버전은 narwhal 저장소의 `portal/vX.Y.Z` 태그로 관리되며, GitHub Release 제목은 `Portal vX.Y.Z`입니다. 컨테이너 이미지 이름은 그대로 `ghcr.io/dasomel/narwhal-portal`입니다.

최신 릴리스는 **Portal v1.2.1**(`portal/v1.2.1`, 2026-12-21)입니다. 모노레포에서 처음 만든 버전은 v1.1.0(2026-10-15)이며, 이전 저장소의 마지막 릴리스는 v1.0.17(2026-08-09)입니다.

- **v1.2.1 (2026-12-21)**: 패치 릴리스. 소스 변경 없이 의존성만 올렸습니다(OpenTelemetry 패키지, `shadcn` 4.24.1, `tailwind-merge` 3.7.3, `@tanstack/react-query` 5.108.7). 브라우저와 라이브 클러스터 동작은 다시 검증하지 않았습니다
- **v1.2.0 (2026-12-20)**: 마이너 릴리스. 정책 화면·정책 evidence·KISA 점검이 Kyverno 1.20의 `policies.kyverno.io/v1` CEL 정책과 `PolicyException`을 읽고(기존 `kyverno.io` 종류도 계속 읽음), 노드 튜닝 승인을 Valkey 승인 원장으로 단일 사용 처리(Valkey가 없으면 503 `approval-store-unavailable`), `POST /api/namespaces`의 팀 값을 라벨 값 규칙으로 검증(위반 시 400 `Invalid team name`), PVC 확장 사전 점검이 LimitRange `max.storage`/`min.storage`를 반영. 라우트에 연결되지 않은 순수 함수로 error budget 기반 변경 승인 게이트(`src/lib/domain/change-approval.ts`)를 추가했고, Next.js 16.5.1과 Node 22.24.0 베이스 이미지로 올렸습니다. 포털 ClusterRole에 `policies.kyverno.io` 읽기 권한이 필요합니다
- **v1.1.43 (2026-12-06)**: Loki의 Kubernetes 감사 로그를 읽는 `GET /api/governance/audit-evidence`(cluster-admin 전용) 추가, Keycloak admin·Gitea·ArgoCD·APISIX 자격 증명을 파일 마운트로 읽어 파드 재시작 없이 회전, ArgoCD 장애를 빈 목록·0건·"not found" 대신 503 또는 `unavailable` 상태로 표시, production에서 `AUTH_URL`이 없거나 `http://`이면 기동을 막는 보안 강화
- **v1.1.0 (2026-10-15)**: monorepo 이관 후 첫 버전. 프로덕션 Valkey TLS 인증 필수화, OpenBao 인증 방식 명시, provider 실패를 정상으로 가리지 않도록 write route 결과 구분 등 운영 자세 하드닝

narwhal v1.6.0(2026-12-21)의 GitOps 차트가 포털 이미지를 `1.2.0`으로 핀 고정합니다. `portal/v1.2.0` 태그 커밋 시점의 차트는 아직 `1.1.43`을 가리켰고, 1.2.0 핀은 narwhal v1.6.0 릴리스에 포함되었습니다. v1.6.0 이후 narwhal `main`은 포털 이미지를 `1.2.1`로 핀 고정했고(#1108), 이 핀은 다음 narwhal 릴리스에 들어갑니다.

## 개발 및 배포 모델

```bash
# 로컬 개발
git clone https://github.com/dasomel/narwhal.git
cd narwhal/portal
pnpm install
bash scripts/bootstrap-secrets.sh   # .env.local 생성
pnpm dev
```

운영 환경에서는 Narwhal 클러스터 내부에서 APISIX Gateway를 통해 `https://portal.local.narwhal.internal`로 제공됩니다. 배포는 `portal/vX.Y.Z` 태그로 GHCR에 발행된 이미지를 GitOps 차트가 고정 태그로 참조하고 ArgoCD가 동기화하는 방식입니다. 로컬 Docker 없이 클러스터 안에서 빌드하는 Gitea → Kaniko → Harbor 경로는 개발자용 선택 도구로 남아 있고, 클러스터 내 HMR 개발은 `make dev-cluster`(Skaffold)로 실행합니다.

## 설계 원칙

### 1. 원천 시스템은 계속 authoritative

Argo CD, Kubernetes, Keycloak 등 각 시스템이 소유한 상태를 Portal이 복제해 새로운 source of truth로 만들지 않습니다. Portal은 원천 상태를 조회하고 사용자에게 필요한 상관관계와 운영 맥락을 제공합니다.

### 2. 플랫폼 용어로 묶기

사용자가 각각의 OSS 제품 이름을 이해해야만 플랫폼을 운영할 수 있도록 만들지 않고, Application, Node, Service, Catalog, Security, Governance 같은 플랫폼 개념으로 표현합니다.

### 3. 운영 경계를 UI에 노출

권한, 인증서, GitOps ownership, 정책 위반, 장애 상태와 같은 제약조건을 숨기지 않고 운영 화면에 드러내어 잘못된 조작을 줄입니다.

### 4. 개발자 경험과 운영자 경험의 결합

Portal은 단순 관리자 Dashboard가 아니라 Onboarding, Catalog, Templates, Tools를 포함해 **Day-0부터 Day-2까지 연결되는 IDP Workbench**를 지향합니다.

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [포털 개요](/oss/narwhal-portal/overview) | 사용자 시나리오와 플랫폼 내 역할 |
| Architecture | [포털 아키텍처](/oss/narwhal-portal/architecture) | 애플리케이션 구조와 데이터 흐름 |
| Getting Started | [개발 환경](/oss/narwhal-portal/getting-started) | pnpm, 환경 설정, Skaffold |
| Features | [화면별 기능 가이드](/oss/narwhal-portal/features) | 메뉴·화면별 기능과 역할별 접근 범위 |
| Access Control | [접근 제어와 멀티 클러스터](/oss/narwhal-portal/access-control) | 역할, 유효 범위, 팀 매핑, 클러스터 레지스트리 |
| Configuration | [설정 레퍼런스](/oss/narwhal-portal/configuration) | 환경 변수, 자격 증명 파일, production 검증 규칙 |
| API | [API 레퍼런스](/oss/narwhal-portal/api-reference) | 서버 라우트 89개의 메서드·역할·오류 응답 |
| Operations | [운영 가이드](/oss/narwhal-portal/operations) | 배포, 이미지 빌드, 상태 확인 |
| Deployment | [포털 배포 & 보안](/ko/docs/narwhal-portal-deployment) | 고정 이미지 배포, 시크릿 부트스트랩, 보안 하드닝 |
| Development | [포털 개발 워크플로우](/ko/docs/narwhal-portal-development) | Skaffold, Kaniko, 디버깅 |
| ADR | [아키텍처 결정 기록](/oss/narwhal-portal/adr) | 개발/배포 선택과 trade-off |

## 프로젝트 관계

<Mermaid chart={`flowchart TB
  READY["kube-ready-box"] --> CLUSTER["Narwhal Cluster"]
  CLUSTER --> PLATFORM["GitOps · SSO · Observability · Storage · Security"]
  CLUSTER --> PORTAL["Narwhal Portal"]
  PORTAL --> UX["Developer / Operator UX"]`} />
