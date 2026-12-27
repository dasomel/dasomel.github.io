---
title: 설정 레퍼런스
description: Narwhal Portal이 읽는 환경 변수, 파일 기반 자격 증명, config/ JSON 파일과 production 검증 규칙 정리.
project: Narwhal Portal
path: narwhal-portal/configuration
order: 1206
lastModified: 2026-12-28
---

# 설정 레퍼런스

> 기준 버전: Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal 저장소 portal/) · 2026-12-28 확인

포털은 런타임 설정을 UI 번들이 아니라 배포 리소스(환경 변수, 마운트된 파일, `config/` JSON)로 받습니다. 아래 표의 기본값은 `portal/src/` 코드에 있는 값이며, "dev 기본값"은 `NODE_ENV`가 `production`이 아닐 때만 쓰입니다. production에서 dev 기본값이 있는 의존성 URL이 비어 있으면 `getDependencyUrl`이 호출 시점에 오류를 냅니다.

## production 검증 규칙

`src/lib/config.ts`의 `validateRuntimeConfig()`가 `/api/health/ready`와 `/api/health/status`에 쓰이며, 일부 검사는 모듈 로드 시점에 바로 실패합니다.

- **필수(production)**: `AUTH_SECRET`, `KEYCLOAK_ISSUER`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`, `AUTH_URL`, 그리고 `K8S_API_SERVER` 또는 `KUBERNETES_SERVICE_HOST`. 빠지면 readiness가 503입니다. `AUTH_MOCK=true`이면 인증 관련 필수 검사는 건너뛰지만, production에서 `AUTH_MOCK=true`는 `instrumentation.ts`와 `auth.ts`가 기동 자체를 막습니다.
- **https 강제**: production에서 `KEYCLOAK_ISSUER`, `GITEA_URL`, `OPENBAO_ADDR`, `AUTH_URL`은 `https://`여야 합니다. `next build` 단계(`NEXT_PHASE=phase-production-build`)에서는 이 검사를 건너뜁니다.
- **권장(없으면 `missingOptional`)**: `VALKEY_URL`, `ARGOCD_URL`, `PROMETHEUS_URL`, `ALERTMANAGER_URL`, `GITEA_URL`, `OPENBAO_ADDR`, `LOKI_URL`, `KEYCLOAK_INTERNAL_URL`, `SLO_CHAIN_START`.
- **Valkey**: production에서는 `VALKEY_TLS=true`, `rediss://` 스킴의 `VALKEY_URL`, `VALKEY_USERNAME`, `VALKEY_PASSWORD`가 모두 있어야 클라이언트를 만들며, `VALKEY_INSECURE_PRODUCTION`이 설정돼 있으면 오류로 거부합니다. 노드 튜닝 적용은 승인 원장 때문에 개발 환경에서도 Valkey가 있어야 합니다.
- **비용 단가**: production에서 아래 `COST_*` 8개 중 하나라도 없거나 형식이 틀리면 비용 API가 설정 오류를 돌려주며, 개발용 placeholder 단가로 대체하지 않습니다.

## 인증과 세션

| 변수 | 기본값 | 설명 |
|---|---|---|
| `AUTH_SECRET` | 없음 | NextAuth 세션 서명 키(`bootstrap-secrets.sh`가 생성) |
| `AUTH_URL` | 없음 | 포털 외부 URL. production 필수, `https://` |
| `KEYCLOAK_ISSUER` | 없음 | 포털 로그인 OIDC issuer. ID 토큰의 issuer 검증에도 사용 |
| `KEYCLOAK_CLIENT_ID` | 없음 | 포털 OIDC 클라이언트 ID. ID 토큰 audience 검증에도 사용 |
| `KEYCLOAK_CLIENT_SECRET` | 없음 | 포털 OIDC 클라이언트 시크릿 |
| `KEYCLOAK_URL` | 없음 | CSP `connect-src`에 추가할 Keycloak origin |
| `SLO_CHAIN_START` | dev: `https://gitea.local.narwhal.internal/apisix/logout` | 연동 로그아웃 후 처음 이동할 주소(단일 로그아웃 체인의 시작점) |
| `AUTH_MOCK`, `NEXT_PUBLIC_AUTH_MOCK` | 꺼짐 | 개발·E2E용 mock 로그인. production에서는 기동 실패 |

`scripts/bootstrap-secrets.sh`는 포털 OIDC 시크릿 placeholder를 `OIDC_CLIENT_SECRET`이라는 이름으로 쓰지만, v1.2.2 `src/`가 읽는 이름은 `KEYCLOAK_CLIENT_SECRET`입니다. 로컬에서 실제 Keycloak 로그인을 쓰려면 `KEYCLOAK_ISSUER`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`을 `.env.local`에 직접 넣어야 합니다.

## Kubernetes API

| 변수 | 기본값 | 설명 |
|---|---|---|
| `KUBERNETES_SERVICE_HOST`, `KUBERNETES_SERVICE_PORT` | 포트 `443` | kubelet이 주입하는 클러스터 내부 API 서버 주소. 있으면 우선 사용 |
| `K8S_API_SERVER` | dev: `https://192.168.56.100:6443` | 내부 주소가 없을 때의 API 서버. 다운로드 kubeconfig의 외부 주소로도 사용 |
| `K8S_SA_TOKEN_FILE` | `/var/run/secrets/kubernetes.io/serviceaccount/token` | projected SA 토큰 파일. 최대 60초 캐시, 401 시 즉시 재읽기 |
| `K8S_TOKEN_AUDIENCE` | 없음 | 설정하면 토큰 audience를 클라이언트 측에서도 확인 |
| `K8S_SA_TOKEN` | 없음 | 개발 전용 정적 토큰. production에서는 무시 |
| `K8S_CA_DATA` | 빈 값 | 다운로드 kubeconfig의 `certificate-authority-data` 값 |

## 플랫폼 연동 URL

| 변수 | dev 기본값 | 용도 |
|---|---|---|
| `ARGOCD_URL` | `http://localhost:8080` | ArgoCD API |
| `PROMETHEUS_URL` | `http://localhost:9090` | 메트릭·서비스 그래프·비용 |
| `ALERTMANAGER_URL` | `http://localhost:9093` (발생 알림·테스트 클라이언트는 `http://prometheus-stack-kube-prom-alertmanager.monitoring.svc:9093`) | 알림, Silence, 테스트 알림 |
| `LOKI_URL` | `http://loki.monitoring.svc.cluster.local:3100` | 감사 증거, Falco 런타임 이벤트. v1.2.2부터 `X-Scope-OrgID`(감사 `audit`, Falco `fake`)를 보내며, 테넌트 없는 Loki는 이를 무시 |
| `TEMPO_URL` | `http://localhost:3200` | 트레이스 조회 |
| `APISIX_ADMIN_URL` | `http://localhost:9180` | 라우트 설정 |
| `GITEA_URL` | `http://gitea-http.devtools.svc.cluster.local:3000` | 네임스페이스 요청 PR, DORA 커밋 조회 |
| `OPENBAO_ADDR` (`OPENBAO_URL`은 CSP용 대체 이름) | `http://localhost:8200` | 시크릿 메타데이터 |
| `KEYCLOAK_INTERNAL_URL` | `http://keycloak-service.iam.svc.cluster.local:8080` | Keycloak admin REST API |
| `HUBBLE_RELAY_ADDR` | `hubble-relay.kube-system.svc.cluster.local:80` | Hubble flow gRPC 스트림 |

이 중 `KEYCLOAK_URL`, `ARGOCD_URL`, `PROMETHEUS_URL`, `ALERTMANAGER_URL`, `OPENBAO_ADDR`(또는 `OPENBAO_URL`), `LOKI_URL`, `APISIX_ADMIN_URL`의 origin은 요청마다 nonce를 쓰는 Content-Security-Policy의 `connect-src`에 들어갑니다.

## 프로바이더 자격 증명

| 변수 | 설명 |
|---|---|
| `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET` | Keycloak admin API용 Service Account 클라이언트(`client_credentials`). realm-management 역할 필요 |
| `KEYCLOAK_REALM` | 기본 `narwhal` |
| `KEYCLOAK_ADMIN_REALM` | 기본은 `KEYCLOAK_REALM`과 같음. Service Account 클라이언트가 다른 realm(예: `master`)에 있을 때 지정 |
| `KEYCLOAK_ADMIN_TOKEN` | 개발 전용 정적 admin 토큰. production에서는 무시 |
| `ARGOCD_TOKEN` | ArgoCD API 토큰 |
| `APISIX_API_KEY` | APISIX Admin API 키(라우트 변경) |
| `APISIX_API_KEY_READONLY` | 읽기 전용 Admin API 키(라우트 조회) |
| `GITEA_TOKEN` | GitOps 저장소 토큰 |
| `GITEA_OWNER`, `GITEA_REPO`, `GITEA_BASE_BRANCH` | 기본 `gitea-admin`, `narwhal-gitops`, `main` |
| `ARGOCD_DEVELOPER_PROJECTS` | 쉼표 구분. `developer`가 Sync할 수 있는 ArgoCD 프로젝트(팀 매핑의 프로젝트와 합집합) |

위 Keycloak admin, ArgoCD, APISIX, Gitea 자격 증명은 모두 `<변수>_FILE`을 지원합니다. `_FILE`이 있으면 파일 내용을 쓰고, 파일의 inode·크기·수정 시각이 바뀔 때 다시 읽으며, 프로바이더가 401을 주면 캐시를 버립니다. production에서 `_FILE`이 가리키는 파일이 없거나 비었거나 읽을 수 없으면 환경 변수 값으로 대체하지 않고 오류(503)로 처리합니다.

## OpenBao

| 변수 | 기본값 | 설명 |
|---|---|---|
| `OPENBAO_AUTH_METHOD` | 미설정 시 SA 토큰 파일이 있으면 `kubernetes`, 없으면 `token` | `kubernetes` 또는 `token` |
| `OPENBAO_K8S_ROLE` | `narwhal-portal` | Kubernetes auth 역할 |
| `OPENBAO_K8S_AUTH_MOUNT` | `kubernetes` | auth 마운트 경로 |
| `OPENBAO_K8S_TOKEN_PATH` | `/var/run/secrets/openbao/token` | audience `vault` projected 토큰 |
| `OPENBAO_TOKEN` | 없음 | `token` 방식의 폴백 토큰 |

## 캐시와 라이브 이벤트

| 변수 | 기본값 | 설명 |
|---|---|---|
| `VALKEY_URL` | `redis://localhost:6379` | production은 `rediss://` 필수 |
| `VALKEY_TLS`, `VALKEY_USERNAME`, `VALKEY_PASSWORD` | 없음 | production 필수 |
| `LIVE_INGEST_SECRET`, `LIVE_INGEST_SECRET_OLD` | 없음 | 이벤트 수신 전역 비밀과 회전용 이전 값(쉼표로 여러 개) |
| `LIVE_INGEST_SECRET_<PRODUCER>`, `LIVE_INGEST_SECRET_<PRODUCER>_OLD` | 없음 | 생산자별 비밀. 생산자 이름은 대문자화하고 영숫자 외 문자는 `_`로 바꿈 |
| `LIVE_INGEST_LINK_HOSTS` | 내장 기본 목록 | 이벤트 링크 허용 호스트(쉼표 구분) |
| `LIVE_INGEST_RATE_LIMIT`, `LIVE_INGEST_BURST_LIMIT` | `10`, `30` | 생산자+IP별 초당 충전량과 버킷 용량 |
| `LIVE_INFORMER_CLUSTERS` | 빈 값(primary만) | 쉼표 구분 클러스터 id. 등록된 비-primary 클러스터의 Kubernetes Events watch를 추가로 시작 |

## 기능별 설정

| 변수 | 기본값 | 설명 |
|---|---|---|
| `CLUSTER_NAME` | `narwhal` | 대시보드 상단 표시 이름 |
| `CLUSTER_BASE_DOMAIN` (`NEXT_PUBLIC_CLUSTER_BASE_DOMAIN`) | `local.narwhal.internal` | Tools 화면의 도구 링크 도메인 |
| `APP_VERSION`, `APP_COMMIT` | 빌드 시 `package.json` 버전, `GIT_SHA`(없으면 `dev`) | 화면에 표시할 버전·커밋. `next.config.ts`가 빌드 시점에 값을 고정 |
| `ALERT_SILENCE_MAX_HOURS` | `24` | Silence 최대 기간(시간) |
| `SERVICE_GRAPH_SOURCE` | `istio` | 서비스 그래프 소스: `istio`(L7+L4 병합), `istio-tcp`, `hubble`, `both` |
| `SCORECARD_CONFIGMAP_NAME`, `SCORECARD_CONFIGMAP_NAMESPACE` | `narwhal-scorecard-rules`, `devtools` | 스코어카드 규칙 ConfigMap |
| `KEYCLOAK_K8S_CLIENT_ID` | `kubernetes` | kubeconfig의 `oidc-login` 클라이언트 ID |
| `KEYCLOAK_K8S_ISSUER` | `https://keycloak.local.narwhal.internal/realms/narwhal` | kubeconfig의 issuer |
| `TUNING_JOB_IMAGE` | 없음 | 노드 튜닝 특권 Job 이미지. `@sha256:` 다이제스트 필수 |
| `TUNING_JOB_NAMESPACE`, `TUNING_JOB_SERVICE_ACCOUNT` | `devtools`, `narwhal-tuning-job` | 튜닝 Job 실행 위치와 SA |
| `TRIVY_DB_REGISTRY` | `harbor.devtools.svc.cluster.local/trivy-db/aquasecurity/trivy-db` | Trivy DB 상태 카드에 표시하는 레지스트리 경로(표시 전용) |
| `HARBOR_URL` | `http://harbor-core.devtools.svc.cluster.local` | Trivy DB 상태 카드가 `trivy-db` 프로젝트를 익명 조회하는 Harbor 주소 |
| `VULN_DB_LAST_SYNC` | 없음 | Trivy DB 마지막 동기화 시각을 클러스터에서 얻지 못할 때의 대체값 |
| `OSS_UPDATES_UPSTREAM` | 꺼짐 | `true`면 OSS 업데이트 탭이 공개 업스트림 릴리스를 조회(에어갭 기본값은 꺼짐) |
| `OSS_UPDATES_ISSUE_REPO` | `dasomel/narwhal` | 업그레이드 요청 이슈를 올릴 저장소(`owner/repo` 형식만 허용) |
| `NARWHAL_CLUSTER_CREDENTIAL_ROOT` | `/var/run/narwhal/clusters` | 추가 클러스터 토큰·CA 파일이 있어야 하는 루트. 절대 경로이고 두 단계 이상이어야 함 |

### 비용 단가 (`COST_*`)

| 변수 | 형식 |
|---|---|
| `COST_CPU_HOURLY`, `COST_MEM_GB_HOURLY`, `COST_STORAGE_GB_HOURLY` | 0보다 큰 숫자 |
| `COST_CURRENCY` | 대문자 3자리 통화 코드 |
| `COST_PRICING_VERSION`, `COST_PRICING_SOURCE`, `COST_PRICING_SCOPE` | 비어 있지 않은 문자열 |
| `COST_PRICING_EFFECTIVE_DATE` | `YYYY-MM-DD` |

모두 유효하면 응답 메타데이터의 `configured`가 `true`입니다. 개발 환경에서 하나라도 없으면 개발용 placeholder 단가와 `development-placeholder` 버전 표시로 대체하고, production에서는 설정 오류를 돌려줍니다. 응답은 항상 `estimate: true`로 표시됩니다.

## 관측 (OpenTelemetry)

| 변수 | 기본값 | 설명 |
|---|---|---|
| `OTEL_ENABLED` | 꺼짐 | `true`이면 Node 런타임에서 OpenTelemetry NodeSDK를 시작(fs 계측 제외) |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://tempo.monitoring.svc.cluster.local:4318` | OTLP/HTTP 트레이스 전송 주소(`/v1/traces`를 붙임) |
| `OTEL_SERVICE_NAME` | `idp-portal` | 서비스 이름 |

클러스터 배포 스크립트는 `OTEL_ENABLED="false"`를 넣습니다. v1.2.0·v1.2.1에서는 `@opentelemetry/api` 1.9.1 해석으로 `@opentelemetry/sdk-node` 로드가 실패했으나, v1.2.2에서 `@opentelemetry/api` `~1.10.0`을 직접 의존성으로 추가하고 OpenTelemetry SDK를 `3.2.0`/`0.303.0`으로 올려 `OTEL_ENABLED=true`가 다시 동작합니다.

## `config/` 파일

| 파일 | 내용 |
|---|---|
| `config/role-filter.json` | `roleDefaults`와 `teamMappings[]`(`group`, `namespaces`, `argocdProjects`, 선택 `clusters`). 저장소의 값은 예시이며 교체 대상입니다 |
| `config/clusters.json` | 클러스터 레지스트리. 자격 증명은 값이 아니라 참조(환경 변수 이름, 또는 `tokenFile`/`caFile` 경로)만 저장합니다 |

두 파일의 의미와 해석 순서는 "접근 제어와 멀티 클러스터" 문서에 정리했습니다.
