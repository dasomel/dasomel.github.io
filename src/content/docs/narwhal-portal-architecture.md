---
title: 포털 아키텍처
description: Next.js 16 App Router 구조, 서버 라우트 기반 플랫폼 API 연동, Keycloak OIDC 세션과 Valkey 캐시 모델.
project: Narwhal Portal
path: narwhal-portal/architecture
order: 1201
lastModified: 2026-12-21
---

# 포털 아키텍처

> 기준 버전: Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal 저장소 portal/) · 2026-12-21 확인

Narwhal Portal은 브라우저와 플랫폼 API 사이에 Next.js 서버 라우트를 두는 구조입니다. 포털은 플랫폼 API를 읽고 조정할 뿐이며, Kubernetes·Argo CD·ID 공급자·관측 백엔드가 데이터의 원천으로 남습니다.

## 기술 스택 계층

버전은 `portal/package.json` 기준입니다.

- **프레임워크**: Next.js `^16.5.1` (App Router, `output: "standalone"`), React `19.3.1`, TypeScript `^6.0.3`
- **스타일링 & 컴포넌트**: Tailwind CSS `4.3.5`, shadcn/ui(`base-nova` 스타일, `@base-ui/react`), Lucide 아이콘, React Flow·Recharts 시각화
- **상태 관리**: TanStack Query(서버 상태), Zustand(클라이언트 상태)
- **인증**: `next-auth` `5.0.0-beta.32` + `@auth/core` `^0.41.3`, Keycloak OIDC
- **캐시 & 이벤트**: Valkey(`ioredis`) — 캐시, 라이브 이벤트 replay ring, pub/sub, 노드 튜닝 승인 원장(1.2.0)
- **플랫폼 연동**: `src/app/api/` 서버 라우트가 공용 HTTP 클라이언트(`fetchWithPolicy`)로 Kubernetes API, Argo CD, Prometheus, Alertmanager, Loki, Keycloak, APISIX, Gitea, OpenBao 등을 호출
- **gRPC**: Hubble Relay 흐름(flow) 스트림 전용(`@grpc/grpc-js`, Cilium proto를 `protos/`에 벤더링)
- **관측**: OpenTelemetry Node SDK(OTLP HTTP 트레이스 내보내기)

<Mermaid chart={`flowchart TB
  BROWSER["Browser\nReact 19 UI"] -->|"HTTPS"| GW["APISIX Gateway\nportal.local.narwhal.internal"]
  GW --> NEXT["Next.js 16 server\nApp Router pages · API routes"]
  KEYCLOAK["Keycloak OIDC"] -.->|"identity · session"| NEXT
  NEXT -->|"fetchWithPolicy"| SRC["Platform APIs\nKubernetes · Argo CD · Prometheus · Loki\nAlertmanager · Gitea · APISIX · OpenBao"]
  NEXT -->|"gRPC stream"| HUBBLE["Hubble Relay"]
  NEXT <-->|"TLS · ACL user"| VALKEY["Valkey\ncache · event ring · pub/sub\napproval ledger"]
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

## 외부 호출 정책

`fetchWithPolicy`는 시도별 타임아웃(기본 10초, 클러스터 프로브 2초부터 Kubernetes 일괄 조회 60초까지)을 적용합니다. 멱등 요청(`GET`, `HEAD`, `PUT`, `DELETE`, `OPTIONS`)만 일시적 네트워크 오류와 429/502/503/504에 대해 최대 3회까지 full-jitter 지수 백오프로 재시도하고, 비멱등 변경·401/403/500·타임아웃은 재시도하지 않습니다. URL 쿼리와 사용자 자격 증명은 오류 메시지에서 제거됩니다.

## 캐시와 라이브 이벤트

- Valkey 캐시 키는 `src/lib/cache-keys.ts`의 명시적 차원(네임스페이스, 스키마 버전, `cluster_id`, 권한 범위)으로 만들고, 계약 테스트가 호출자별로 달라지는 값에 해당 차원이 있는지와 실패·부분 응답을 캐시하지 않는지를 검사합니다.
- 라이브 이벤트는 Valkey에 최신 1,000건의 replay ring을 두고 pub/sub로 전달하며, SSE 라우트(`/api/events/stream`)가 `Last-Event-ID` 기준으로 이어서 보내거나 `replay-gap`을 알립니다. Valkey 장애 시에는 프로세스 로컬 ring으로 최선 노력 전달을 계속합니다.

## 승인 원장 (1.2.0)

`src/lib/approval-ledger.ts`는 노드 튜닝 승인의 단일 사용을 Valkey에 기록합니다. 캐시나 라이브 이벤트와 달리 Valkey 장애 시 프로세스 메모리로 대체하지 않는(fail-closed) 경로입니다.

- 키는 `agent-approval-ledger:<approvalId>`이고 TTL이 없습니다. 원자적 Lua 스크립트 하나로 `reserved`를 기록하며, 작업이 끝나면 `executed` 또는 `failed`로 바꿉니다.
- 이미 기록된 `approvalId`는 상태와 관계없이 다시 소비할 수 없습니다. 같은 invocation digest면 replay, 다른 digest면 mismatch로 거부합니다. Job timeout이나 실행 중 예외는 결과를 기록하지 않고 `reserved`(소비됨, 결과 불명)로 남기므로 재시도에는 새 승인이 필요합니다.
- Valkey 오류·timeout·응답 유실은 `store-unavailable`이며, 이때 apply 라우트는 Job을 실행하지 않고 503을 반환합니다. 개발 환경도 같습니다.
- 포털 Valkey는 영속성이 없는 cache-only 구성이라 Valkey가 재시작되면 원장도 사라집니다. 단일 사용은 한 Valkey 수명 안에서만 보장되며, 재시작 후에도 유지되는 소비 이력은 #971로 남아 있습니다.

## 도메인 결정 함수 (`src/lib/domain/`)

`src/lib/domain/`에는 라우트와 분리된 순수 판정 함수가 있습니다. 1.2.0에서 바뀐 것은 다음과 같습니다.

- **`change-approval.ts` (신규)**: `evaluateChangeApproval(input, now, policy)`가 SLO 평가 결과, multi-window burn rate, 서비스 tier(`critical`/`standard`/`low`), 변경 위험도(`low`/`medium`/`high`)로 `allow`, `require-approval`, `freeze` 중 하나와 `ruleId`, 사유, sha256 evidence를 돌려줍니다. 잘못된 입력이나 `no-data`/`stale` SLO는 throw하지 않고 `require-approval`입니다. 기본 임계값(page 14.4x 1h/5m·6x 6h/30m, ticket 1x 3d/6h)은 Google SRE Workbook의 99.9% SLO 예시입니다. 1.2.0에서는 어떤 라우트, UI, Prometheus 입력, 승인 원장에도 연결되어 있지 않습니다.
- **`storage.ts`**: `evaluatePvcExpansion`이 선택 입력 `limitRangeMaxBytes`/`limitRangeMinBytes`를 받아 LimitRange 상·하한을 판정에 반영합니다.
- **`policy-evidence.ts`**: Kyverno 정책 리포트 집계에 `KyvernoValidatingPolicy`, `KyvernoImageValidatingPolicy`, `KyvernoMutatingPolicy` 소스를 포함합니다. CEL 정책 객체는 `src/lib/kyverno-cel.ts`가 기존 `kyverno.io` 형태로 투영해 정책 화면과 KISA 점검이 같은 코드로 읽습니다.
