---
title: 포털 아키텍처
description: Next.js 16 App Router 구조, 서버 라우트 기반 플랫폼 API 연동, Keycloak OIDC 세션과 Valkey 캐시 모델.
project: Narwhal Portal
path: narwhal-portal/architecture
order: 1201
lastModified: 2026-12-27
---

# 포털 아키텍처

> 기준 버전: Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal 저장소 portal/) · 2026-12-27 확인

Narwhal Portal은 브라우저와 플랫폼 API 사이에 Next.js 서버 라우트를 두는 구조입니다. 포털은 플랫폼 API를 읽고 조정할 뿐이며, Kubernetes·Argo CD·ID 공급자·관측 백엔드가 데이터의 원천으로 남습니다.

## 기술 스택 계층

버전은 `portal/package.json` 기준입니다.

- **프레임워크**: Next.js `^16.5.2` (App Router, `output: "standalone"`), React `19.3.1`, TypeScript `^6.0.3`
- **스타일링 & 컴포넌트**: Tailwind CSS `4.3.5`, shadcn/ui(`base-nova` 스타일, `@base-ui/react`), Lucide 아이콘, React Flow·Recharts 시각화
- **상태 관리**: TanStack Query(서버 상태), Zustand(클라이언트 상태)
- **인증**: `next-auth` `5.0.0-beta.32` + `@auth/core` `^0.41.3`, Keycloak OIDC
- **캐시 & 이벤트**: Valkey(`ioredis`) — 캐시, 라이브 이벤트 replay ring, pub/sub, 노드 튜닝 승인 원장
- **플랫폼 연동**: `src/app/api/` 서버 라우트가 공용 HTTP 클라이언트(`fetchWithPolicy`)로 Kubernetes API, Argo CD, Prometheus, Alertmanager, Loki, Keycloak, APISIX, Gitea, OpenBao 등을 호출
- **gRPC**: Hubble Relay 흐름(flow) 스트림 전용(`@grpc/grpc-js`, Cilium proto를 `protos/`에 벤더링)
- **관측**: OpenTelemetry Node SDK(OTLP HTTP 트레이스 내보내기)

<Mermaid chart={`flowchart TB
  BROWSER["Browser\nReact 19 UI"] -->|"HTTPS"| GW["APISIX Gateway\nportal.local.narwhal.internal"]
  GW --> NEXT["Next.js 16 server\nApp Router pages · API routes"]
  KEYCLOAK["Keycloak OIDC"] -.->|"identity · session"| NEXT
  NEXT -->|"fetchWithPolicy"| SRC["Platform APIs\nKubernetes · Argo CD · Prometheus · Loki\nAlertmanager · Gitea · APISIX · OpenBao"]
  NEXT -->|"gRPC stream"| HUBBLE["Hubble Relay"]
  NEXT <-->|"TLS · ACL user"| VALKEY["Valkey\ncache · event ring · pub/sub · approval ledger"]
  NARWHAL["Narwhal GitOps\nArgo CD"] -.->|"deploys"| NEXT`} />

**Browser–Next.js 경계는 사용자 세션**, **Next.js–플랫폼 API 경계는 서버 전용 통합 지점**입니다. 브라우저 코드는 Kubernetes 서비스 계정 자격 증명을 받지 않고, 런타임 설정은 UI 번들이 아니라 배포 리소스로 주입됩니다. Keycloak은 데이터 경로가 아니라 사용자 신원을 제공하는 identity plane이며, 권한은 호출되는 서비스에서도 다시 확인합니다.

## 애플리케이션 계층

| 계층 | 위치 | 역할 |
|---|---|---|
| 라우트·레이아웃 | `src/app/` | 대시보드 내비게이션, 로그인, 서버 렌더링 페이지 |
| API 경계 | `src/app/api/` | health, cluster, catalog, templates, scorecards, cost, security, telemetry 엔드포인트 |
| UI 구성 | `src/components/` | 재사용 시각·도메인 컴포넌트 |
| 클라이언트 상태 | `src/hooks/`, `src/lib/` | 조회, 정규화, 인증 헬퍼, 도메인 클라이언트 |
| 계약 | `src/types/`, `protos/` | TypeScript 타입과 flow/observer/relay 연동 계약 |
| 런타임 패키징 | `deploy/`, `config/` | 컨테이너 배포와 환경별 설정 |

v1.2.0에는 error budget 기반 변경 승인 판정 함수(`src/lib/domain/change-approval.ts`)가 추가됐지만, 아직 어떤 라우트·화면·승인 원장에도 연결되지 않은 도메인 로직입니다.

## 외부 호출 정책

`fetchWithPolicy`는 시도별 타임아웃(기본 10초, 상태 프로브 1.5초부터 Kubernetes 일괄 조회 60초까지)을 적용합니다. 멱등 요청(`GET`, `HEAD`, `PUT`, `DELETE`, `OPTIONS`)만 일시적 네트워크 오류와 429/502/503/504에 대해 최대 3회까지 full-jitter 지수 백오프로 재시도하고, 비멱등 변경·401/403/500·타임아웃은 재시도하지 않습니다. URL 쿼리와 사용자 자격 증명은 오류 메시지에서 제거됩니다.

## 캐시와 라이브 이벤트

- Valkey 캐시 키는 `src/lib/cache-keys.ts`의 명시적 차원(네임스페이스, 스키마 버전, `cluster_id`, 권한 범위)으로 만들고, 계약 테스트가 호출자별로 달라지는 값에 해당 차원이 있는지와 실패·부분 응답을 캐시하지 않는지를 검사합니다. 부분 응답 캐시의 유일한 예외는 `domain:policies`로, 부분 상태를 함께 저장해 10초만 캐시합니다.
- 라이브 이벤트는 Valkey에 최신 1,000건의 replay ring을 두고 pub/sub로 전달하며, SSE 라우트(`/api/events/stream`)가 `Last-Event-ID` 기준으로 이어서 보내거나 `replay-gap`을 알립니다. Valkey 장애 시에는 프로세스 로컬 ring으로 최선 노력 전달을 계속합니다.
- 노드 튜닝 승인 원장(`src/lib/approval-ledger.ts`)은 반대로 메모리 대체 없이 거부합니다(fail closed). 원장 키에는 TTL이 없지만 포털 Valkey는 영속성 없는 cache-only라, 재시작하면 소비 이력이 사라집니다.
