---
title: API 레퍼런스
description: Narwhal Portal 서버 라우트(src/app/api) 89개의 메서드, 필요 역할, 주요 파라미터와 응답 규칙 정리.
project: Narwhal Portal
path: narwhal-portal/api-reference
order: 1205
lastModified: 2026-12-21
---

# API 레퍼런스

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

포털의 모든 데이터는 `portal/src/app/api/` 아래 Next.js 서버 라우트를 거칩니다. v1.2.0 기준 라우트 파일은 89개이며, 경로 목록은 v1.1.43과 같습니다(1.2.0에서 추가·삭제된 라우트 없음). 1.2.0에서 동작이나 오류 응답이 바뀐 라우트는 "1.2.0 변경 사항" 절에 모았습니다. 이 문서는 라우트별 메서드와 서버가 검사하는 역할을 코드에서 그대로 옮긴 것입니다. 브라우저 세션 쿠키로 호출하는 내부 API이며, 별도 버전 접두사(`/v1` 등)는 없습니다.

## 공통 규칙

- **인증**: NextAuth 세션(Keycloak OIDC)이 없으면 401입니다. 예외는 health 프로브(`/api/health/live`, `/api/health/ready`)와 `X-Ingest-Secret` 헤더로 인증하는 `/api/events/ingest`입니다.
- **역할 게이트**: `requireRole(...)`이 허용 역할이 아니면 403을 반환합니다. `guest`를 포함하지 않는 게이트는 먼저 유효 범위(effective scope)를 확인하므로, 팀 매핑도 네임스페이스 소유 라벨도 없는 비관리자는 `{ "error": "Forbidden", "code": "ACCESS_NOT_GRANTED" }` 403을 받습니다(자세한 규칙은 "접근 제어와 멀티 클러스터" 문서).
- **범위 필터**: 표의 "범위"는 역할 대신 `requireEffectiveScope`/`requireSessionAccess`로 보호되는 라우트입니다. 이 라우트는 호출자가 볼 수 있는 네임스페이스·ArgoCD 프로젝트로 결과를 거른 뒤 돌려주고, 범위 밖 앱 이름은 존재 여부를 드러내지 않도록 404로 답합니다(`/api/catalog/[name]` 등).
- **멀티 클러스터**: `?cluster_id=`를 받는 라우트는 값이 없으면 기본(primary) 클러스터를 씁니다. 형식이 틀리거나 등록되지 않은 id는 400, 자격 증명이 설정되지 않은 클러스터는 503입니다.
- **장애 표현**: 상위 시스템(ArgoCD, Prometheus, Loki, Keycloak 등)을 읽지 못하면 빈 목록이 아니라 503과 `{ error, reason }` 또는 `unavailable`/`partial` 상태를 돌려줍니다. 자격 증명 파일 문제도 503 `{ error, reason }`입니다.
- **변경 작업 기록**: Sync, Rollback, 네임스페이스 요청 같은 변경은 operation 이벤트(started/completed/failed)를 발행해 라이브 피드에 남깁니다.

## 플랫폼 상태와 헬스

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/health/live` | GET | 없음 | liveness. 외부 의존성 없이 프로세스 상태만 확인 |
| `/api/health/ready` | GET | 없음 | readiness. 설정 검증과 Valkey 핑, 준비 안 되면 503 |
| `/api/health/status` | GET | cluster-admin | 설정 검증 결과(`missingRequired`/`missingOptional`)와 의존성 연결 진단 |
| `/api/health/dependencies` | GET | cluster-admin | 의존성 상태 계약(최대 6개 프로브)과 라이브 이벤트 파이프라인 지표 |
| `/api/health/summary` | GET | 로그인한 모든 역할(guest 포함) | 헤더 상태 표시용 요약 |
| `/api/status` | GET | 범위 | 플랫폼 컴포넌트 상태와 영향(`/status` 화면) |
| `/api/hero` | GET | 범위 | 대시보드 상단 요약 |
| `/api/cluster` | GET | cluster-admin, developer, viewer | 노드·컨트롤 플레인·네임스페이스 인벤토리. `cluster_id` |
| `/api/metrics` | GET | cluster-admin, developer, viewer | 클러스터·노드 수준 CPU/메모리 집계 |
| `/api/metrics/range` | GET | cluster-admin, developer, viewer | 시계열. `metric`(기본 `cpu`, 허용 목록만), `minutes`(기본 60, 최대 1440), `node` |
| `/api/tools` | GET | 범위 | 역할·그룹 속성 기반 플랫폼 도구 목록 |
| `/api/tools/health` | GET | 범위 | 도구 엔드포인트 응답 확인(재시도 없음) |

## 애플리케이션과 GitOps

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/argocd` | GET | 범위 | ArgoCD 애플리케이션 상태. 장애 시 개수는 `null` |
| `/api/argocd/sync` | POST | cluster-admin, developer | Sync 요청 후 앱을 다시 읽어 `operationState.phase`로 결과 확인 |
| `/api/catalog` | GET | 범위 | 서비스 카탈로그(호출자 범위로 필터) |
| `/api/catalog/[name]` | GET | 범위 | 서비스 상세. ArgoCD 장애는 503, 범위 밖은 404 |
| `/api/catalog/[name]/sync` | POST | cluster-admin, developer | 서비스 Sync. developer는 허용 프로젝트이면서 소유 네임스페이스여야 함 |
| `/api/catalog/[name]/rollback` | POST | cluster-admin | 이전 리비전으로 Rollback 후 결과 재확인 |
| `/api/my-apps` | GET | 로그인 | 내 팀 범위의 앱과 해석된 `scope.namespaces` |
| `/api/domain/services` | GET | 범위 | Service/Application 도메인 객체(공통 envelope) |
| `/api/templates` | GET | 범위 | 스캐폴딩 템플릿 목록(`nextjs-web`, `api-service`, `cronjob`) |
| `/api/templates` | POST | cluster-admin, developer | 프로비저닝 요청 검증. `mode: "preview"`만 지원하며 생성될 Gitea 저장소·ArgoCD 앱·네임스페이스 미리보기만 반환 |
| `/api/namespaces` | GET | 범위 | 볼 수 있는 네임스페이스 목록. `cluster_id` |
| `/api/namespaces` | POST | cluster-admin, developer | `dev-` 접두사 네임스페이스 요청을 GitOps 저장소(Gitea) PR로 생성. 잘못된 이름·`dev-` 미사용은 400, 형식이 잘못된 팀은 400 `Invalid team name`(1.2.0), 속하지 않은 팀 지정은 403, 중복은 409, Gitea 미설정은 503 |

## 워크로드와 관측

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/pods` | GET | 범위 | 파드 목록. `namespace`, `instance`(앱 라벨) |
| `/api/pods/[namespace]/[pod]/logs` | GET | 범위 + cluster-admin, developer, viewer | 로그 tail. `tailLines`(기본 200), `container`, `previous`. API 서버에 4 MiB 제한 요청 |
| `/api/k8s/pods` | GET | 범위 | 네임스페이스 파드 상세. `namespace`, `app`, `cluster_id` |
| `/api/k8s/resource` | GET | 범위 | 단일 리소스 조회. `kind`, `name`, `namespace`, `cluster_id` |
| `/api/k8s/events` | GET | 범위 | 리소스 이벤트. `namespace`, `name`, `cluster_id` |
| `/api/nodes/[name]` | GET | cluster-admin, developer, viewer | 노드 상세·점검 항목 |
| `/api/architecture` | GET | 범위 | 워크로드 준비 상태와 인프라 뷰. `cluster_id` |
| `/api/service-graph` | GET | cluster-admin, developer, viewer | 서비스 그래프. `window`(기본 `7d`), `namespace`, `minRate` |
| `/api/service-graph/[svc]` | GET | cluster-admin, developer, viewer | 단일 서비스 상세. `window` |
| `/api/service-graph/stream` | GET (SSE) | cluster-admin | Hubble Relay 흐름을 2초 버킷으로 집계한 실시간 스트림. 연결은 액세스 토큰 수명(모르면 5분)으로 제한 |
| `/api/traces` | GET | 범위 | Tempo TraceQL 조회. `service`는 DNS 라벨 문자만 허용 |
| `/api/events` | GET | 범위 | 배포·알림 타임라인. `since`(ISO 8601) |
| `/api/events/stream` | GET (SSE) | 범위 | 라이브 이벤트 스트림. `Last-Event-ID` 재개, `cluster_id` 필터 |
| `/api/events/ingest` | POST | `X-Ingest-Secret` | 외부 생산자 이벤트 수신(아래 별도 절) |
| `/api/events/ingest` | GET | 세션 또는 `X-Ingest-Secret` | 수신 지표(accepted/rejected/rate_limited) |

## 알림

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/alerts` | GET | 범위 | 알림 목록. `severity` |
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
| `/api/governance/scorecard` | GET | 범위 | 거버넌스 스코어카드. 프로젝트와 네임스페이스 소유 팀 불일치 표시 |
| `/api/governance/dora` | GET | 범위 | DORA 지표(배포 빈도, 리드 타임, 실패율, MTTR) |
| `/api/governance/resources` | GET | 범위 | 리소스 사용률. 관리자는 노드 용량 대비, 그 외는 보이는 네임스페이스 requests 합 대비 |
| `/api/governance/distribution` | GET | cluster-admin | 워크로드 노드 분산 권고(정적 파드·DaemonSet 제외) |
| `/api/governance/rbac` | GET | cluster-admin | RBAC 바인딩 위험 분류. `cluster_id` |
| `/api/governance/events` | GET | cluster-admin | Kubernetes Events 운영 신호 `{ items, truncated, evidenceKind, freshness }` |
| `/api/governance/audit` | GET | cluster-admin | 위와 같은 데이터의 배열 형식. 2026-09-28부터 deprecated(`Deprecation`, `Link: successor-version` 헤더) |
| `/api/governance/audit-evidence` | GET | cluster-admin | Loki의 kube-apiserver 감사 로그. `since`(`<n>m`/`<n>h`, 기본 1h, 최대 24h), `limit`(1~1000, 기본 200), 캐시 안 함 |

## 보안과 컴플라이언스

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/security/summary` | GET | cluster-admin | 취약점 심각도 요약. 부분 결과는 헤더로 표시 |
| `/api/security/vulnerabilities` | GET | cluster-admin | Trivy 취약점 보고서. `image`, `namespace`, `severity` |
| `/api/security/trivy-db` | GET | cluster-admin | Trivy DB 상태(마지막 동기화, 경과 일수, 레지스트리 경로). 갱신은 하지 않음 |
| `/api/security/runtime-events` | GET | cluster-admin | Loki에 적재된 Falco 런타임 이벤트. `priority`, `sinceMinutes`, `limit` |
| `/api/compliance/summary` | GET | cluster-admin | 컴플라이언스 요약 |
| `/api/compliance/frameworks` | GET | cluster-admin | Trivy `ClusterComplianceReport` 기반 프레임워크. `id` |
| `/api/compliance/config-audit` | GET | cluster-admin | ConfigAudit 보고서. `scope`, `namespace`, `kind`, `name` |
| `/api/compliance/rbac-audit` | GET | cluster-admin | RBAC Assessment 보고서. `namespace`, `name` |
| `/api/compliance/infra-audit` | GET | cluster-admin | 노드 Infra Assessment. `node` |
| `/api/compliance/kisa` | GET | cluster-admin | KISA 보안 통제 점검 결과 |
| `/api/secrets` | GET | cluster-admin | OpenBao 시크릿 메타데이터 목록(값 없음). 조회자를 구조화 로그로 기록 |
| `/api/domain/policies` | GET | 범위 | Policy 도메인 객체. 1.2.0부터 `policies.kyverno.io` CEL 정책과 `PolicyException` 포함. `cluster_id` |

## 노드 튜닝, 사전 점검

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/nodes/[name]/tuning/approval` | POST | cluster-admin | 튜닝 항목을 서버가 해석해 invocation digest와 1회용 승인(2분 유효)을 발급. 컨트롤 플레인 노드는 403 |
| `/api/nodes/[name]/tuning/apply` | POST | cluster-admin | 승인 envelope로 특권 Job 실행. `dryRun: true`는 계획된 스크립트만 반환. 1.2.0부터 Valkey 승인 원장 필수(없으면 503, 아래 별도 절) |
| `/api/dr/restore-preflight` | POST | cluster-admin, developer | 복원 사전 점검(아래 별도 절) |
| `/api/storage/pvc-expansion-preflight` | POST | cluster-admin, developer | PVC 확장 사전 점검. 1.2.0부터 LimitRange 반영(아래 별도 절) |

## 설정과 계정

| 경로 | 메서드 | 필요 역할 | 내용 |
|---|---|---|---|
| `/api/settings/users` | GET, POST | cluster-admin | Keycloak 사용자 목록(마지막 로그인), 사용자 생성(`Idempotency-Key` 지원, 비밀번호 8자 이상) |
| `/api/settings/users/[pk]` | PATCH | cluster-admin | `is_active`로 활성/비활성 |
| `/api/settings/groups` | GET, PATCH | cluster-admin | 그룹 목록, `action: add\|remove\|update-attributes` |
| `/api/settings/routes` | GET, PATCH | cluster-admin | APISIX 라우트 목록, `{ id, enable }`로 켜고 끄기 |
| `/api/settings/certs` | GET | cluster-admin | cert-manager Certificate 목록. `cluster_id` |
| `/api/settings/certs/renew` | POST | cluster-admin | 인증서 존재 확인 후 갱신 트리거(중복 요청 제거) |
| `/api/settings/policies` | GET | cluster-admin | Kyverno 정책 목록. 1.2.0부터 기존 `kyverno.io` ClusterPolicy·Policy와 함께 `policies.kyverno.io/v1` CEL 정책 6종을 같은 형태로 투영해 반환. `cluster_id` |
| `/api/settings/notification-channels` | GET, PUT | cluster-admin | 알림 채널 설정(값 대신 설정 여부 boolean만 반환) |
| `/api/settings/oss-updates` | GET | cluster-admin | OSS 컴포넌트 선언·실행·업스트림 버전 비교 |
| `/api/settings/oss-updates/request` | POST | cluster-admin | 업그레이드 요청 이슈 본문 생성(컴포넌트+대상별 14일 중복 방지) |
| `/api/settings/clusters` | GET, POST, DELETE | cluster-admin | 클러스터 레지스트리 조회·등록·삭제(`?id=`) |
| `/api/settings/clusters/[id]/preflight` | GET | cluster-admin | 해당 클러스터 자체 자격 증명으로 연결 점검 |
| `/api/settings/role-mappings/preflight` | GET | cluster-admin | `role-filter.json`의 존재하지 않는 네임스페이스 패턴 진단 |
| `/api/settings/effective-permissions` | GET | 로그인 | 그룹→역할→팀→네임스페이스→ArgoCD 프로젝트 해석 결과 |
| `/api/domain/permissions` | GET | 로그인 | 위 결과를 도메인 envelope로 투영. 자기 자신만 조회 |
| `/api/domain/clusters` | GET | 범위 | Cluster/Fleet 도메인 객체(health, capabilities, freshness). `cluster_id` |
| `/api/onboarding/kubeconfig` | GET | 범위 | `kubectl oidc-login` exec 기반 kubeconfig YAML 다운로드 |
| `/api/auth/[...nextauth]` | GET, POST | 없음 | NextAuth 로그인·콜백 |
| `/api/auth/federated-logout` | POST | 로그인 | Keycloak 세션까지 종료하는 연동 로그아웃. GET은 거부 |

`/api/domain/*` 라우트는 `?fixture=`로 고정 예시 응답을 받을 수 있는 도메인 API 파일럿입니다. 기존 `/api/catalog`, `/api/cluster`, `/api/settings/policies`의 형식은 그대로 둡니다.

## 이벤트 수신 API (`POST /api/events/ingest`)

Alertmanager, ArgoCD 같은 외부 생산자가 라이브 피드에 이벤트를 넣는 경로입니다.

- **인증**: `X-Ingest-Secret` 헤더를 상수 시간 비교로 확인합니다. 생산자는 `X-Producer-Id`(또는 `X-Ingest-Producer`) 헤더나 본문의 source로 지정합니다. 생산자별 비밀(`LIVE_INGEST_SECRET_<PRODUCER>`)과 전역 비밀(`LIVE_INGEST_SECRET`)을 쓰고, 각각 `_OLD` 변수로 회전 중 이전 값을 함께 허용합니다. 쉼표로 여러 값을 줄 수 있습니다.
- **크기 제한**: 본문 64 KB, 제목 256자, 링크 10개.
- **링크 호스트 허용 목록**: 이벤트 링크는 `LIVE_INGEST_LINK_HOSTS`(쉼표 구분)에 있는 호스트만 허용합니다. 비어 있으면 `argocd.narwhal.local`, `alertmanager.narwhal.local` 등 기본 목록을 씁니다.
- **속도 제한**: 생산자+클라이언트 IP별 토큰 버킷(용량 `LIVE_INGEST_BURST_LIMIT` 기본 30, 초당 충전 `LIVE_INGEST_RATE_LIMIT` 기본 10). 초과 시 429와 `Retry-After`, `X-RateLimit-Limit` 헤더를 보냅니다.
- **응답**: `{ ok, id, producer, credential_scope }`.

## 사전 점검 API

두 라우트 모두 현재 기본 클러스터만 지원해 다른 `cluster_id`는 403이고, 호출자가 볼 수 있는 네임스페이스만 대상으로 합니다. 증거가 없으면 통과로 올리지 않습니다.

- **복원 사전 점검** `POST /api/dr/restore-preflight`: 본문은 `cluster_id`, `backup_id`, `source_namespace`, `target_namespace`입니다. 대상 네임스페이스의 `narwhal.io/team` 소유 라벨로 테넌트를 정하며 라벨이 없으면 403입니다. v1.2.0에도 백업 백엔드 어댑터가 없어 `verdict`는 항상 `needs-evidence`이고, 필수 점검 9개가 모두 `missing_check_ids`로 돌아옵니다. 승인·실행 API는 `portal/docs/backup-restore-self-service-contract.md`에 제안(PROPOSED) 상태로만 있습니다.
- **PVC 확장 사전 점검** `POST /api/storage/pvc-expansion-preflight`: 본문은 `cluster_id`, `namespace`, `pvc_name`, `requested_size`입니다. PVC 조건, StorageClass의 확장 허용 여부, ResourceQuota 여유, 1.2.0부터는 네임스페이스의 LimitRange까지 읽어 `verdict`(`allowed`, `blocked`, `needs-evidence`)와 `reasons`, `facts`, `evidence_gaps`를 돌려줍니다. 확인하지 못한 항목이 있으면 `allowed` 대신 `needs-evidence`입니다.
  - **LimitRange (1.2.0)**: ResourceQuota 다음에 LimitRange 목록(`limit=100`)을 읽고, `PersistentVolumeClaim` 항목의 가장 작은 `max.storage`와 가장 큰 `min.storage`를 적용합니다. 요청이 max를 넘으면 `exceeds-limit-range-max`, min 미만이면 `below-limit-range-min` 사유로 `blocked`이며, 값을 해석할 수 없으면 `limit-range-evidence-missing`입니다.
  - PVC max/min이 없는 완전한 목록은 "LimitRange 한도 없음"이라는 증거로 인정되어 `evidence_gaps`에서 `limit-range`가 빠집니다. 403·읽기 실패, `continue` 토큰(목록 잘림), 읽을 수 없는 항목은 `limit-range` gap으로 남습니다.
  - 응답 `facts`에 `limit_range_max_bytes_text`, `limit_range_min_bytes_text`(바이트 문자열 또는 `null`)가 추가되었습니다.
  - `allowed`는 admission 수준 사전 점검(StorageClass, quota, LimitRange) 통과를 뜻하며, PV 백엔드 한도는 여전히 읽지 않습니다.

두 사전 점검과 `/api/settings/clusters`, `/api/settings/role-mappings/preflight`, `/api/domain/clusters`·`services`·`policies`, `/api/secrets`, `POST /api/namespaces`는 v1.2.0 UI에서도 호출하는 화면이 없는 API 전용 경로입니다.

## 노드 튜닝 적용 응답 (`POST /api/nodes/[name]/tuning/apply`)

본문은 `items`와 승인 envelope(`approvalId`, `resolutionId`, `invocationDigest`, `canonicalizationVersion`, `approvedAt`, `expiresAt`)이며, `dryRun: true`이면 envelope 없이 계획된 스크립트(`preview`)만 돌려주고 승인을 소비하지 않습니다.

| 상태 | 본문 | 조건 |
|---|---|---|
| 400 | `{ error }` | 노드 이름 형식 오류, 허용 목록에 없는 항목, envelope 필드 누락 |
| 403 | `{ error: "Forbidden", message }` | 컨트롤 플레인 노드 |
| 404 | `{ error: "Node not found" }` | 노드 없음 |
| 409 | `{ error: "Approval rejected", reason }` | 승인 검증 실패. `reason`은 `approval-expired`, `approval-not-approved`, `invocation-digest-mismatch`, `resolution-mismatch`, `canonicalization-version-mismatch`, 그리고 1.2.0 승인 원장의 `approval-replayed`(같은 digest로 재사용), `approval-ledger-digest-mismatch`(다른 digest로 재사용) |
| 503 | `{ error: "Approval ledger unavailable", reason: "approval-store-unavailable" }` | 1.2.0. Valkey 오류·timeout·응답 유실로 원장을 쓸 수 없음. Job은 실행하지 않음 |
| 200 / 500 | `{ ok, jobName, logs, verification, evidence, ... }` | Job 실행 결과. 적용 후 검증까지 일치하면 200, Job 실패나 검증 불일치는 500 |

1.2.0부터 `expiresAt`을 해석할 수 없거나 `approvedAt`에서 2분, 현재 시각에서 2분+30초를 넘는 envelope도 `approval-expired`입니다. 한 번 원장에 기록된 `approvalId`는 결과와 관계없이 다시 쓸 수 없으므로, 409나 timeout 뒤에는 `tuning/approval`로 새 승인을 받아야 합니다.

## 1.2.0 변경 사항

| 경로 | 변경 |
|---|---|
| `POST /api/namespaces` | 요청 팀 또는 기본 팀이 라벨 값 규칙(`[A-Za-z0-9]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?`)에 맞지 않으면 역할과 관계없이 400 `Invalid team name`. 생성되는 `narwhal.io/team` 라벨 값은 큰따옴표로 감쌈 |
| `POST /api/nodes/[name]/tuning/apply` | Valkey 승인 원장으로 단일 사용 확인. 503 `approval-store-unavailable`, 409 `approval-replayed`·`approval-ledger-digest-mismatch` 추가 |
| `POST /api/storage/pvc-expansion-preflight` | LimitRange `max.storage`/`min.storage` 반영, 사유 `exceeds-limit-range-max`·`below-limit-range-min`·`limit-range-evidence-missing`, `facts.limit_range_*_bytes_text` 추가 |
| `GET /api/settings/policies`, `GET /api/domain/policies` | 기존 `kyverno.io` 정책과 함께 `policies.kyverno.io/v1` CEL 정책(`ValidatingPolicy`, `MutatingPolicy`, `ImageValidatingPolicy`와 각각의 네임스페이스형)을 읽음. `/api/domain/policies`의 evidence는 `policies.kyverno.io` `PolicyException`과 `Kyverno*Policy` 리포트 소스도 집계 |
| `GET /api/compliance/kisa` | Kyverno 정책 점검이 클러스터 범위 CEL 정책 3종도 읽고, 준비 상태를 `status.conditionStatus.ready`로 판단 |

포털 ClusterRole에 `policies.kyverno.io` 읽기 권한이 없으면 위 CEL 정책·예외 조회는 빈 목록이 아니라 읽기 실패로 처리됩니다.
