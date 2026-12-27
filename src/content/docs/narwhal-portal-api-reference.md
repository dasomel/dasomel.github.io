---
title: API 레퍼런스
description: Narwhal Portal 서버 라우트(src/app/api) 89개의 메서드, 필요 역할, 주요 파라미터와 응답 규칙 정리.
project: Narwhal Portal
path: narwhal-portal/api-reference
order: 1205
lastModified: 2026-12-28
---

# API 레퍼런스

> 기준 버전: Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal 저장소 portal/) · 2026-12-28 확인

포털의 모든 데이터는 `portal/src/app/api/` 아래 Next.js 서버 라우트를 거칩니다. v1.2.2 기준 라우트 파일은 89개입니다. 이 문서는 라우트별 메서드와 서버가 검사하는 역할을 코드에서 그대로 옮긴 것입니다. 브라우저 세션 쿠키로 호출하는 내부 API이며, 별도 버전 접두사(`/v1` 등)는 없습니다.

## 공통 규칙

- **인증**: NextAuth 세션(Keycloak OIDC)이 없으면 401입니다. 예외는 health 프로브(`/api/health/live`, `/api/health/ready`), `/api/auth/*`, `X-Ingest-Secret` 헤더로 인증하는 `/api/events/ingest`입니다.
- **역할 게이트**: `requireRole(...)`이 허용 역할이 아니면 403을 반환합니다. `guest`를 포함하지 않는 게이트는 먼저 유효 범위(effective scope)를 확인하므로, 팀 매핑도 네임스페이스 소유 라벨도 없는 비관리자는 `{ "error": "Forbidden", "code": "ACCESS_NOT_GRANTED" }` 403을 받습니다(자세한 규칙은 "접근 제어와 멀티 클러스터" 문서).
- **범위 필터**: 표의 "범위"는 역할 대신 `requireEffectiveScope`/`requireSessionAccess`로 보호되는 라우트입니다. 이 라우트는 호출자가 볼 수 있는 네임스페이스·ArgoCD 프로젝트로 결과를 거른 뒤 돌려주고, 범위 밖 앱 이름은 존재 여부를 드러내지 않도록 404로 답합니다(`/api/catalog/[name]` 등).
- **멀티 클러스터**: `?cluster_id=`를 받는 라우트는 값이 없으면 기본(primary) 클러스터를 씁니다. 형식이 틀리거나 등록되지 않은 id는 400, 자격 증명이 설정되지 않은 클러스터는 503입니다.
- **장애 표현**: 상위 시스템(ArgoCD, Prometheus, Loki, Keycloak 등)을 읽지 못하면 빈 목록·0건·샘플 값 대신 503 `{ error, reason }` 또는 `unavailable`/`partial`/`null` 상태를 돌려줍니다(부분 응답은 캐시하지 않음). 예외로 `/api/traces`는 Tempo가 오류 상태를 응답하면 200 빈 배열을, `/api/governance/dora`는 집계 중 예외가 나면 200과 0건 값을 돌려줍니다. 자격 증명 파일 문제도 503 `{ error, reason }`이며, 네임스페이스 목록을 읽지 못하면 진입이 가능한 제한된 사용자에게 네임스페이스 필터 API가 503 `namespaces_unread`를 반환합니다(`/api/hero`, `/api/my-apps`, `/api/status`는 읽지 못한 항목을 표시해 응답).
- **변경 작업 기록**: Sync, Rollback, 네임스페이스 요청 같은 변경은 operation 이벤트(started/completed/failed)를 발행해 라이브 피드에 남깁니다.

## 플랫폼 상태와 헬스

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/health/live` | GET | 없음 | liveness. 외부 의존성 없이 프로세스 상태만 확인 |
| `/api/health/ready` | GET | 없음 | readiness. 설정 검증과 Valkey 핑, 준비 안 되면 503 |
| `/api/health/status` | GET | cluster-admin | 설정 검증 결과(`missingRequired`/`missingOptional`)와 의존성 연결 진단 |
| `/api/health/dependencies` | GET | cluster-admin | 의존성 상태 계약(최대 6개 프로브)과 라이브 이벤트 파이프라인 지표 |
| `/api/health/summary` | GET | 로그인한 모든 역할(guest 포함) | 헤더 상태 표시용 요약 |
| `/api/status` | GET | 범위 | 플랫폼 컴포넌트 상태와 영향(`/status` 화면). 노드를 읽지 못하면 `nodes: null` |
| `/api/hero` | GET | 범위 | 대시보드 상단 요약. 읽지 못한 원천은 `unavailable`, 노드·파드 개수는 `null` 가능 |
| `/api/cluster` | GET | cluster-admin, developer, viewer | 노드·컨트롤 플레인·네임스페이스 인벤토리. `cluster_id`. 읽지 못한 개수는 `null`과 `unavailable`. 전체 범위가 아니면 `nodes`·`controlPlane`은 빈 배열이고 네임스페이스는 범위로 필터 |
| `/api/metrics` | GET | cluster-admin, developer, viewer | 클러스터·노드 수준 CPU/메모리 집계. 읽지 못하면 `nodeMetrics: null`, `role: null` |
| `/api/metrics/range` | GET | cluster-admin, developer, viewer | 시계열. `metric`(기본 `cpu`, 허용 목록만), `minutes`(기본 60, 최대 1440), `node`. 원천을 읽지 못하면 503 |
| `/api/tools` | GET | 범위 | 역할·그룹 속성 기반 플랫폼 도구 목록 |
| `/api/tools/health` | GET | 범위 | 도구 엔드포인트 응답 확인(재시도 없음) |

## 애플리케이션과 GitOps

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/argocd` | GET | 범위 | ArgoCD 애플리케이션 상태. 장애 시 개수는 `null` |
| `/api/argocd/sync` | POST | cluster-admin, developer | Sync 요청 후 앱을 다시 읽어 `operationState.phase`로 결과 확인 |
| `/api/catalog` | GET | 범위 | 서비스 카탈로그(호출자 범위로 필터) |
| `/api/catalog/[name]` | GET | 범위 | 서비스 상세. ArgoCD 장애는 503, 범위 밖은 404. `alertsState` 포함 |
| `/api/catalog/[name]/sync` | POST | cluster-admin, developer | 서비스 Sync. developer는 허용 프로젝트이면서 소유 네임스페이스여야 함 |
| `/api/catalog/[name]/rollback` | POST | cluster-admin | 이전 리비전으로 Rollback 후 결과 재확인. 자동 Sync 앱은 `outcome: "rejected"`, `code: "auto_sync_enabled"` |
| `/api/my-apps` | GET | 범위 | 내 팀 범위의 앱과 해석된 `scope.namespaces`. 읽지 못한 원천은 `unavailable` |
| `/api/domain/services` | GET | 범위 | Service/Application 도메인 객체(공통 envelope) |
| `/api/templates` | GET | 범위 | 스캐폴딩 템플릿 목록(`nextjs-web`, `api-service`, `cronjob`) |
| `/api/templates` | POST | cluster-admin, developer | 프로비저닝 요청 검증. `mode: "preview"`만 지원하며 생성될 Gitea 저장소·ArgoCD 앱·네임스페이스 미리보기만 반환 |
| `/api/namespaces` | GET | 범위 | 볼 수 있는 네임스페이스 목록. `cluster_id`. 읽기 실패는 503 |
| `/api/namespaces` | POST | cluster-admin, developer | `dev-` 접두사 네임스페이스 요청을 GitOps 저장소(Gitea) PR로 생성. 형식이 잘못된 `team`은 400 `Invalid team name`, 중복은 409, Gitea 미설정은 503 |

## 워크로드와 관측

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/pods` | GET | 범위 | 파드 목록. `namespace`, `instance`(앱 라벨) |
| `/api/pods/[namespace]/[pod]/logs` | GET | 범위 + cluster-admin, developer, viewer | 로그 tail. `tailLines`(기본 200), `container`, `previous`. API 서버에 4 MiB 제한 요청 |
| `/api/k8s/pods` | GET | 범위 | 네임스페이스 파드 상세. `namespace`, `app`, `cluster_id` |
| `/api/k8s/resource` | GET | 범위 | 단일 리소스 조회. `kind`, `name`, `namespace`, `cluster_id` |
| `/api/k8s/events` | GET | 범위 | 리소스 이벤트. `namespace`, `name`, `cluster_id` |
| `/api/nodes/[name]` | GET | cluster-admin, developer, viewer | 노드 상세·점검 항목. 원천 읽기 실패 시 404 대신 503 `{ error, reason }`, 미확인 항목은 `null` |
| `/api/architecture` | GET | 범위 | 워크로드 준비 상태와 인프라 뷰. `cluster_id` |
| `/api/service-graph` | GET | cluster-admin, developer, viewer | 서비스 그래프. `window`(기본 `7d`), `namespace`, `minRate` |
| `/api/service-graph/[svc]` | GET | cluster-admin, developer, viewer | 단일 서비스 상세. `window` |
| `/api/service-graph/stream` | GET (SSE) | cluster-admin | Hubble Relay 흐름을 2초 버킷으로 집계한 실시간 스트림. 연결은 액세스 토큰 수명(모르면 5분)으로 제한 |
| `/api/traces` | GET | 범위 | Tempo TraceQL 조회. `service`는 영숫자로 시작하는 128자 이내(영숫자, `.`, `_`, `-`) |
| `/api/events` | GET | 범위 | 배포·알림 타임라인. `since`(ISO 8601). Alertmanager를 읽지 못하면 `X-Alertmanager-State` 헤더, ArgoCD까지 실패하면 503 |
| `/api/events/stream` | GET (SSE) | 범위 | 라이브 이벤트 스트림. `Last-Event-ID` 재개, `cluster_id` 필터 |
| `/api/events/ingest` | POST | `X-Ingest-Secret` | 외부 생산자 이벤트 수신(아래 별도 절) |
| `/api/events/ingest` | GET | 세션 또는 `X-Ingest-Secret` | 수신 지표(accepted/rejected/rate_limited) |

## 알림

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/alerts` | GET | 범위 | 알림 목록. `severity`. Alertmanager를 읽지 못하면 503 |
| `/api/alerts/firing` | GET | cluster-admin | Alertmanager 발생 중 알림(silenced/inhibited 포함), `Cache-Control: no-store` |
| `/api/alerts/silence` | POST, DELETE | cluster-admin, developer | Silence 생성(기본 60분, 최대 `ALERT_SILENCE_MAX_HOURS`)·만료(`?id=`) |
| `/api/alerts/test` | POST | cluster-admin | 테스트 알림 `NarwhalNotificationTest`(info, 5분 만료) 전송 |

## 비용·거버넌스·스코어카드

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/cost` | GET | cluster-admin, developer, viewer | `scope=cluster\|namespace\|service` 비용 |
| `/api/cost/[svc]` | GET | cluster-admin, developer, viewer | 서비스 비용과 상위 5개 파드 |
| `/api/cost/trend` | GET | cluster-admin, developer, viewer | `scope`, `id`, `days`(최대 90, 초과 시 400) |
| `/api/scorecards` | GET | cluster-admin, developer, viewer | 서비스별 점수·등급. `owner`, `tier` |
| `/api/scorecards/[svc]` | GET | cluster-admin, developer, viewer | 서비스별 규칙 평가 상세 |
| `/api/scorecards/rules` | GET | cluster-admin, developer, viewer | 규칙 정의(ConfigMap `narwhal-scorecard-rules`) |
| `/api/governance/scorecard` | GET | 범위 | 거버넌스 스코어카드. 프로젝트와 네임스페이스 소유 팀 불일치 표시. 읽기 실패는 503 |
| `/api/governance/dora` | GET | 범위 | DORA 지표(배포 빈도, 리드 타임, 실패율, MTTR) |
| `/api/governance/resources` | GET | 범위 | 리소스 사용률. 관리자는 노드 용량 대비, 그 외는 보이는 네임스페이스 requests 합 대비. 측정하지 못한 수치는 `null`, 읽기 실패는 503 |
| `/api/governance/distribution` | GET | cluster-admin | 워크로드 노드 분산 권고(정적 파드·DaemonSet 제외). 읽기 실패는 503 |
| `/api/governance/rbac` | GET | cluster-admin | RBAC 바인딩 위험 분류. `cluster_id` |
| `/api/governance/events` | GET | cluster-admin | Kubernetes Events 운영 신호 `{ items, truncated, evidenceKind, freshness }` |
| `/api/governance/audit` | GET | cluster-admin | 위와 같은 데이터의 배열 형식. 2026-09-28부터 deprecated(`Deprecation`, `Link: successor-version` 헤더) |
| `/api/governance/audit-evidence` | GET | cluster-admin | Loki(`X-Scope-OrgID: audit`)의 kube-apiserver 감사 로그. `since`(`<n>m`/`<n>h`, 기본 1h, 최대 24h), `limit`(1~1000, 기본 200), 대용량 구간 분할 조회·`requestURI` 시크릿 마스킹(`maskedFields`)·`truncatedFields`/`omittedFields` 표시, 캐시 안 함 |

## 보안과 컴플라이언스

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/security/summary` | GET | cluster-admin | 취약점 심각도 요약. 보고서와 `VULN_DB_LAST_SYNC`가 모두 없으면 `vulnDb` 생략, 읽기 실패 시 503 |
| `/api/security/vulnerabilities` | GET | cluster-admin | Trivy 취약점 보고서. `image`, `namespace`, `severity`. 읽기 실패 시 503 |
| `/api/security/trivy-db` | GET | cluster-admin | Trivy DB 상태(마지막 동기화, 경과 일수, 레지스트리 경로). 미확인 시 `unknown`과 `null` 개수, 갱신 안 함 |
| `/api/security/runtime-events` | GET | cluster-admin | Loki(`X-Scope-OrgID: fake`)에 적재된 Falco 런타임 이벤트. `priority`, `sinceMinutes`, `limit`. 읽기 실패 시 503 |
| `/api/compliance/summary` | GET | cluster-admin | 컴플라이언스 요약 |
| `/api/compliance/frameworks` | GET | cluster-admin | Trivy `ClusterComplianceReport` 기반 프레임워크. `id` |
| `/api/compliance/config-audit` | GET | cluster-admin | ConfigAudit 보고서. `scope`, `namespace`, `kind`, `name` |
| `/api/compliance/rbac-audit` | GET | cluster-admin | RBAC Assessment 보고서. `namespace`, `name` |
| `/api/compliance/infra-audit` | GET | cluster-admin | 노드 Infra Assessment. `node` |
| `/api/compliance/kisa` | GET | cluster-admin | KISA 보안 통제 점검 결과 |
| `/api/secrets` | GET | cluster-admin | OpenBao 시크릿 메타데이터 목록(값 없음). 조회자를 구조화 로그로 기록 |
| `/api/domain/policies` | GET | 범위 | Policy 도메인 객체. 위반 집계에 CEL 정책 리포트와 `PolicyException`(`kyverno.io`, `policies.kyverno.io`)도 반영. `cluster_id` |

## 노드 튜닝, 사전 점검

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/nodes/[name]/tuning/approval` | POST | cluster-admin | 튜닝 항목을 서버가 해석해 invocation digest와 1회용 승인(2분 유효)을 발급. 컨트롤 플레인 노드는 403 |
| `/api/nodes/[name]/tuning/apply` | POST | cluster-admin | 승인 envelope로 특권 Job 실행. `dryRun: true`는 계획된 스크립트만 반환. 재사용은 409 `approval-replayed`(다른 digest면 `approval-ledger-digest-mismatch`), Valkey 원장을 쓸 수 없으면 503 `approval-store-unavailable` |
| `/api/dr/restore-preflight` | POST | cluster-admin, developer | 복원 사전 점검(아래 별도 절) |
| `/api/storage/pvc-expansion-preflight` | POST | cluster-admin, developer | PVC 확장 사전 점검(아래 별도 절) |

## 설정과 계정

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/settings/users` | GET, POST | cluster-admin | Keycloak 사용자 목록(마지막 로그인), 사용자 생성(`Idempotency-Key` 지원, 비밀번호 8자 이상) |
| `/api/settings/users/[pk]` | PATCH | cluster-admin | `is_active`로 활성/비활성 |
| `/api/settings/groups` | GET, PATCH | cluster-admin | 그룹 목록, `action: add\|remove\|update-attributes` |
| `/api/settings/routes` | GET, PATCH | cluster-admin | APISIX 라우트 목록, `{ id, enable }`로 켜고 끄기. 조회 실패는 503 |
| `/api/settings/certs` | GET | cluster-admin | cert-manager Certificate 목록. `cluster_id` |
| `/api/settings/certs/renew` | POST | cluster-admin | 인증서 존재 확인 후 갱신 트리거(중복 요청 제거) |
| `/api/settings/policies` | GET | cluster-admin | Kyverno 정책 목록(CEL `policies.kyverno.io`와 구형 `kyverno.io`를 같은 형식으로 투영). `cluster_id` |
| `/api/settings/notification-channels` | GET, PUT | cluster-admin | 알림 채널 설정(값 대신 설정 여부 boolean만 반환) |
| `/api/settings/oss-updates` | GET | cluster-admin | OSS 컴포넌트 선언·실행·업스트림 버전 비교 |
| `/api/settings/oss-updates/request` | POST | cluster-admin | 업그레이드 요청 이슈 본문 생성(컴포넌트+대상별 14일 중복 방지) |
| `/api/settings/clusters` | GET, POST, DELETE | cluster-admin | 클러스터 레지스트리 조회·등록·삭제(`?id=`) |
| `/api/settings/clusters/[id]/preflight` | GET | cluster-admin | 해당 클러스터 자체 자격 증명으로 연결 점검 |
| `/api/settings/role-mappings/preflight` | GET | cluster-admin | `role-filter.json`의 존재하지 않는 네임스페이스 패턴 진단. 읽기 실패는 503 |
| `/api/settings/effective-permissions` | GET | 로그인 | 그룹→역할→팀→네임스페이스→ArgoCD 프로젝트 해석 결과. 네임스페이스를 읽지 못하면 503 |
| `/api/domain/permissions` | GET | 로그인 | 위 결과를 도메인 envelope로 투영. 자기 자신만 조회 |
| `/api/domain/clusters` | GET | 범위 | Cluster/Fleet 도메인 객체(health, capabilities, freshness). `cluster_id` |
| `/api/onboarding/kubeconfig` | GET | 범위 | `kubectl oidc-login` exec 기반 kubeconfig YAML 다운로드 |
| `/api/auth/[...nextauth]` | GET, POST | 없음 | NextAuth 로그인·콜백 |
| `/api/auth/federated-logout` | POST | 없음(동일 출처 확인) | Keycloak 세션까지 종료하는 연동 로그아웃. cross-site·다른 origin은 403, GET은 405 |

`/api/domain/*` 라우트는 `?fixture=true`로 고정 예시 응답을 받을 수 있는 도메인 API 파일럿입니다. 기존 `/api/catalog`, `/api/cluster`, `/api/settings/policies`의 형식은 그대로 둡니다.

## 이벤트 수신 API (`POST /api/events/ingest`)

Alertmanager, ArgoCD 같은 외부 생산자가 라이브 피드에 이벤트를 넣는 경로입니다.

- **인증**: `X-Ingest-Secret` 헤더를 상수 시간 비교로 확인합니다. 생산자는 `X-Producer-Id`(또는 `X-Ingest-Producer`) 헤더나 본문의 source로 지정합니다. 생산자별 비밀(`LIVE_INGEST_SECRET_<PRODUCER>`)과 전역 비밀(`LIVE_INGEST_SECRET`)을 쓰고, 각각 `_OLD` 변수로 회전 중 이전 값을 함께 허용합니다. 쉼표로 여러 값을 줄 수 있습니다.
- **필수 필드**: `type`, `severity`, `title`, `source`(`alertmanager`, `argocd`, `kubernetes`, `manual`)와, 중복 제거용 `idempotency_key` 또는 `source_event_id` 중 하나. 빠지면 400이고, 이미 받은 키는 `duplicate: true`와 기존 id를 돌려줍니다. 헤더와 본문의 생산자가 다르면 403입니다.
- **크기 제한**: 본문 64 KB(초과 413), 제목 256자, 설명 4096자, 링크 10개(합계 2048바이트).
- **링크 호스트 허용 목록**: 이벤트 링크는 `LIVE_INGEST_LINK_HOSTS`(쉼표 구분)에 있는 호스트만 허용합니다. 비어 있으면 `argocd.narwhal.local`, `alertmanager.narwhal.local` 등 기본 목록을 씁니다.
- **속도 제한**: 생산자+클라이언트 IP별 토큰 버킷(용량 `LIVE_INGEST_BURST_LIMIT` 기본 30, 초당 충전 `LIVE_INGEST_RATE_LIMIT` 기본 10). 초과 시 429와 `Retry-After`, `X-RateLimit-Limit` 헤더를 보냅니다.
- **응답**: `{ ok, id, producer, credential_scope }`.

## 사전 점검 API

두 라우트 모두 현재 기본 클러스터만 지원해 다른 `cluster_id`는 403이고, 호출자가 볼 수 있는 네임스페이스만 대상으로 합니다. 증거가 없으면 통과로 올리지 않습니다.

- **복원 사전 점검** `POST /api/dr/restore-preflight`: 본문은 `cluster_id`, `backup_id`, `source_namespace`, `target_namespace`입니다. 대상 네임스페이스의 `narwhal.io/team` 소유 라벨로 테넌트를 정하며 라벨이 없으면 403입니다. v1.2.2에는 백업 백엔드 어댑터가 없어 `verdict`는 항상 `needs-evidence`이고, 필수 점검 9개가 모두 `missing_check_ids`로 돌아옵니다. 승인·실행 API는 `portal/docs/backup-restore-self-service-contract.md`에 제안(PROPOSED) 상태로만 있습니다.
- **PVC 확장 사전 점검** `POST /api/storage/pvc-expansion-preflight`: 본문은 `cluster_id`, `namespace`, `pvc_name`, `requested_size`입니다. PVC 조건, StorageClass의 확장 허용 여부, ResourceQuota 여유, 네임스페이스 LimitRange의 PVC `min.storage`/`max.storage`를 읽어 판정합니다. max 초과는 `exceeds-limit-range-max`, min 미만은 `below-limit-range-min`으로 `blocked`이고, 확인하지 못한 항목이 있으면 `allowed` 대신 `needs-evidence`를 돌려줍니다. 응답 `facts`에는 `limit_range_max_bytes_text`·`limit_range_min_bytes_text`가 들어갑니다. PV 백엔드 한도는 읽지 않으므로 `allowed`는 admission 수준 사전 점검 통과를 뜻합니다.

두 사전 점검과 `/api/settings/clusters`, `/api/settings/role-mappings/preflight`, `/api/domain/clusters`·`services`·`policies`, `/api/secrets`, `POST /api/namespaces`는 v1.2.2 UI에서 호출하는 화면이 없는 API 전용 경로입니다.
