---
title: 화면별 기능 가이드
description: Narwhal Portal v1.2.2의 메뉴 구성과 화면별 기능(라이브 피드, 플랫폼 상태, 알림, 카탈로그, 거버넌스, 보안, 컴플라이언스, 노드 튜닝, 설정 탭)과 역할별 접근 범위.
project: Narwhal Portal
path: narwhal-portal/features
order: 1208
lastModified: 2026-12-28
---

# 화면별 기능 가이드

> 기준 버전: Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal 저장소 portal/) · 2026-12-28 확인

화면은 `portal/src/app/(dashboard)/` 아래에 있고, 메뉴 구성은 `src/components/shell/navigation.ts`가 정합니다. 각 화면이 호출하는 API의 역할 게이트는 "API 레퍼런스" 문서에 정리했습니다.

## 메뉴와 역할

| 그룹 | 메뉴 | 경로 | 보이는 역할 |
|---|---|---|---|
| 개요 | 홈(대시보드) | `/` | cluster-admin, developer, viewer |
| 개요 | 플랫폼 상태 | `/status` | 모든 역할(guest 포함) |
| 개요 | 알림 | `/alerts` | cluster-admin |
| 개요 | 라이브 | `/live` | 모든 역할(guest 포함) |
| 딜리버리 | 내 앱 | `/my-apps` | developer, cluster-admin |
| 딜리버리 | 서비스 카탈로그 | `/catalog` | cluster-admin, developer, viewer |
| 딜리버리 | 아키텍처 | `/architecture` | cluster-admin, developer, viewer |
| 딜리버리 | 도구 | `/tools` | cluster-admin, developer, viewer |
| 거버넌스 | 거버넌스 | `/governance` | cluster-admin, developer, viewer |
| 거버넌스 | 비용 | `/cost` | cluster-admin, developer, viewer |
| 거버넌스 | 보안 | `/security` | cluster-admin |
| 거버넌스 | 컴플라이언스 | `/compliance` | cluster-admin |
| 시작하기 | 온보딩 | `/onboarding` | cluster-admin, developer, viewer |
| 시작하기 | 설정 | `/settings` | cluster-admin |

메뉴에 없는 화면으로 `/templates`(스캐폴딩 템플릿), `/me/permissions`(내 권한), 상세 화면(`/catalog/[name]`, `/nodes/[name]`, `/security/image/[image]`, `/compliance/...` 하위 경로), `/access-denied`가 있습니다. 서버 렌더링 페이지는 데이터를 읽기 전에 세션과 유효 범위를 확인해, 범위가 없는 사용자는 `/access-denied`로 보냅니다.

## 공통 UI

- **명령 팔레트**: `Ctrl+K`(macOS `Cmd+K`)로 열고, 페이지·플랫폼 도구(ArgoCD, Gitea, Harbor, Grafana, Prometheus, Headlamp, OpenBao)·서비스를 검색해 이동합니다.
- **언어**: 한국어와 영어를 지원하며 `locale` 쿠키로 저장합니다. 기본값은 `ko`입니다.
- **테마**: 라이트/다크를 `narwhal-theme` 쿠키로 저장합니다. 기본은 라이트입니다.

## 개요

- **대시보드 (`/`)**: 상단 요약(hero), 클러스터·노드 메트릭 차트, ArgoCD 애플리케이션 표, 알림 위젯, 활동 피드와 이벤트 타임라인을 보여 줍니다. 알림 위젯과 활동 피드에서 바로 Silence를 만들 수 있습니다.
- **플랫폼 상태 (`/status`)**: 클러스터 컴포넌트별 상태와, 컴포넌트가 내려갔을 때 사용자에게 미치는 영향(정적 영향 지도)을 보여 줍니다. guest도 볼 수 있습니다. 읽지 못한 항목은 정상이나 0이 아니라 확인하지 못했다고 표시합니다(홈·내 앱·아키텍처·노드 화면도 같음).
- **라이브 피드 (`/live`)**: SSE(`/api/events/stream`)로 이벤트를 실시간 표시합니다. 필터는 전체, 알림, 배포, Sync, Critical이며 `?filter=incidents`는 Critical로 해석합니다. 스트림이 HTTP 오류로 닫히면 30초 뒤 다시 연결합니다. 연결 상태(연결 중, 라이브, 재연결 중, 끊김)를 표시하고, 끊겼다가 다시 연결되면 `Last-Event-ID` 이후 이벤트를 이어 받습니다. 이벤트 원천은 포털 프로세스가 시작하는 Kubernetes Events informer, 포털 자신의 변경 작업 이벤트, `/api/events/ingest`로 들어오는 외부 이벤트입니다.
- **알림 (`/alerts`)**: Alertmanager의 발생 중 알림을 silenced/inhibited 상태까지 포함해 30초마다 새로 고칩니다. 심각도 필터는 브라우저에서 적용합니다. Alertmanager 응답이 없거나 깨지면 "알림 없음"이 아니라 저하(degraded) 상태로 표시합니다.

### Silence

- 기본 기간은 60분, 최대는 `ALERT_SILENCE_MAX_HOURS`(기본 24시간)입니다.
- `cluster-admin`은 네임스페이스 매처 없이 전역 Silence를 만들 수 있습니다. 그 외 역할은 자신의 범위 안 네임스페이스에 대한 정확 일치·긍정 `namespace` 매처만 쓸 수 있으며, 정규식·부정 매처나 네임스페이스 없는 Silence는 403입니다.
- 모든 값과 일치하는 정규식 매처(catch-all)는 역할과 관계없이 생성이 거부됩니다.
- `Idempotency-Key` 헤더를 보낸 API 요청은 같은 키의 재시도를 하나로 합칩니다. 화면의 Silence 버튼은 이 헤더를 보내지 않습니다.

## 딜리버리

- **내 앱 (`/my-apps`)**: 내 팀 범위의 ArgoCD 애플리케이션과 해석된 네임스페이스 목록을 보여 줍니다.
- **서비스 카탈로그 (`/catalog`, `/catalog/[name]`)**: 호출자 범위로 거른 서비스 목록과 상세 화면입니다. 상세 화면 탭은 개요, 품질(스코어카드), 의존성, 비용, 로그(파드 로그 뷰어)입니다. Sync는 cluster-admin과 허용 프로젝트·소유 네임스페이스를 가진 developer가, Rollback은 cluster-admin이 실행합니다. 두 작업 모두 ArgoCD가 요청을 받은 것과 실제 조정 완료를 구분하기 위해 앱을 다시 읽어 `operationState.phase`를 확인한 뒤 결과를 표시합니다. 자동 Sync(`spec.syncPolicy.automated` 활성화) 앱은 롤백 선택기와 버튼을 비활성화하고 Git 되돌리기 안내를 표시하며, 멀티 소스 앱은 `revisions` 목록을 표시합니다.
- **아키텍처 (`/architecture`)**: 워크로드 준비 상태, 인프라 뷰, 서비스 맵입니다. 서비스 그래프 소스는 `SERVICE_GRAPH_SOURCE`(`istio` 기본, `istio-tcp`, `hubble`, `both`)로 고르며, cluster-admin은 Hubble Relay 흐름을 2초 단위로 집계한 실시간 스트림을 볼 수 있습니다. Prometheus가 응답하지 않으면 빈 그래프와 안내를 돌려줍니다.
- **도구 (`/tools`)**: 역할과 Keycloak 그룹 속성에 따라 플랫폼 도구 카드를 보여 주고, 각 도구 엔드포인트의 응답 여부를 확인합니다.
- **템플릿 (`/templates`)**: `nextjs-web`(Next.js Web App), `api-service`(REST API Service, `go`/`node`, 선택 PostgreSQL), `cronjob`(CronJob Worker) 세 가지 템플릿 양식입니다. v1.2.2의 생성 요청은 `mode: "preview"`만 받아, 만들어질 Gitea 저장소·ArgoCD 앱·네임스페이스 목록을 미리보기로만 돌려줍니다.

### 네임스페이스 요청 (API 전용)

`POST /api/namespaces`(cluster-admin, developer)는 네임스페이스를 직접 만들지 않고 GitOps 저장소(Gitea)에 테넌트 네임스페이스 PR을 엽니다. 이름은 `dev-`로 시작하는 DNS 라벨이어야 하고, 소유 팀은 요청자의 팀 중에서 서버가 확정합니다(`cluster-admin`은 `team`을 직접 지정할 수 있습니다). 팀 이름이 Kubernetes 라벨 값 규칙(63자 이하, 양 끝 영숫자, 중간에 `_`·`-` 허용)에 맞지 않으면 역할과 관계없이 400 `Invalid team name`입니다. 같은 요청이 이미 열려 있으면 409, Gitea 자격 증명이 없으면 503입니다. 병합(사람의 결정) 후에 네임스페이스가 생깁니다. 이 요청 양식 컴포넌트는 저장소에 있지만 v1.2.2 화면에는 연결되어 있지 않습니다.

## 거버넌스와 비용

- **거버넌스 (`/governance`)** 탭:
  - **스코어카드**: ArgoCD 애플리케이션별 품질 규칙 평가와 Gold/Silver/Bronze/None 등급. 규칙은 ConfigMap `devtools/narwhal-scorecard-rules`에서 읽고, 원천(ArgoCD/Kubernetes)을 읽지 못한 규칙이 있는 서비스 수를 함께 알려 줍니다. 앱의 ArgoCD 프로젝트와 실제 대상 네임스페이스의 소유 팀이 다르면 표시합니다.
  - **DORA**: 최근 7일 평균 배포 빈도, 리드 타임(GitOps 저장소 커밋 → ArgoCD Sync), 변경 실패율, MTTR(알림 에피소드 해소 시간). 결과 증거가 없는 과거 이력은 성공으로 세지 않고 Unknown으로 두며, 멀티 소스 앱 배포도 리비전 목록과 함께 집계합니다(커밋 조회가 없어 리드 타임은 제외).
  - **리소스**: 관리자는 노드 용량 대비, 그 외 역할은 볼 수 있는 네임스페이스의 requests 합 대비 사용률이며 화면 라벨도 다르게 붙습니다. 측정하지 못한 파드 수와 비율은 대시로 표시합니다.
  - **분산**(cluster-admin): 노드별 파드 쏠림과 권고. 정적 파드와 DaemonSet은 판정에서 뺍니다.
  - **RBAC**(cluster-admin): 바인딩 위험 분류.
  - **감사(Events)**(cluster-admin): Kubernetes Events 운영 신호를 보여 줍니다. Loki에 적재된 kube-apiserver 감사 로그(`/api/governance/audit-evidence`)는 다른 종류의 증거로 구분한 별도 API이며 이 탭에는 나오지 않습니다.
  - **트레이스**: Tempo TraceQL 조회. 비관리자에게는 매칭된 span 정보만 보여 주고 루트 span·전체 트레이스 정보는 읽지 않습니다.
- **비용 (`/cost`)**: 클러스터·네임스페이스·서비스 단위 비용과 클러스터 30일 추세. 카탈로그 상세의 비용 탭은 서비스의 7일 추세와 상위 5개 파드를 보여 줍니다. 단가는 `COST_*` 환경 변수에서 읽으며 화면 값은 추정치(showback)입니다.

## 보안과 컴플라이언스 (cluster-admin)

- **보안 (`/security`)**: 취약점 탭(Trivy Operator 보고서, 심각도 분포, 이미지별 상세 `/security/image/[image]`)과 런타임 탭(Falco 이벤트, falcosidekick이 Loki에 `fake` 테넌트로 JSON 적재한 것을 조회)이 있습니다. Trivy DB 상태 카드는 마지막 동기화 시각과 경과 일수를 보여 주며 갱신을 실행하지 않고, 보고서가 없으면 DB 최신성을 주장하지 않으며 읽지 못한 수치는 0 대신 확인 불가/`unknown`으로 표시합니다.
- **컴플라이언스 (`/compliance`)** 탭:
  - **프레임워크**: Trivy `ClusterComplianceReport`(예: `k8s-cis-1.23`) 기반. CIS 항목은 `security-system` 네임스페이스의 kube-bench 결과 ConfigMap(`narwhal.io/compliance-tool=kube-bench`)도 사용하며, 26시간보다 오래된 결과는 stale로 실패 처리합니다.
  - **KISA**: KISA 보안 통제 체크리스트. Kyverno 정책 준비 상태와 검토된 기준선 일치(Kyverno 1.20의 `policies.kyverno.io` CEL 정책과 그 이전 클러스터의 `kyverno.io` 정책을 모두 읽음), PSA 라벨, Alertmanager 외부 수신자, Falco 기동, Trivy CVE 등 클러스터 객체를 읽어 판정하고, 읽지 못하면 미평가 사유를 표시합니다.
  - **Config Audit / RBAC / Infra**: Trivy Operator의 ConfigAudit, RBAC Assessment, 노드 Infra Assessment 보고서. 플랫폼 구성상 불가피한 항목(정적 파드, CNI, 메시, 빌트인 역할 등)은 사유와 함께 "수용됨"으로 따로 표시하고 조치 대상 개수에서 뺍니다.

## 노드 상세와 튜닝 Auto-Fix

`/nodes/[name]`의 탭은 개요, 텔레메트리(메트릭 차트), 점검(audit)입니다. 개요의 워크로드 표는 파드 phase·Ready 조건·종료 상태에 따라 배지를 표시하고, 점검 탭은 커널 파라미터 등 권장 설정과 현재 값을 비교하며 읽지 못한 항목은 내장 샘플 값 대신 `Not available`(요약 `Partly unknown`)로 표시합니다. v1.2.2 점검 탭은 자동 적용 버튼을 제공하지 않습니다(버튼이 붙던 행이 샘플 데이터였습니다). 아래 승인·적용 API(cluster-admin)는 그대로입니다.

1. 호출자가 선택 항목으로 `POST /api/nodes/[name]/tuning/approval`을 호출합니다. 서버는 항목을 허용 목록으로 검증하고 실행할 대상·인자를 직접 해석해 invocation digest와 1회용 승인(2분 유효)을 발급합니다. 컨트롤 플레인 노드는 거부합니다.
2. 사용자가 해석된 실행 내용을 확인하고 승인하면 `POST /api/nodes/[name]/tuning/apply`가 digest를 서버에서 다시 계산하고, 실행자·만료·재사용 여부를 확인한 뒤 특권 Job을 실행합니다. Job 이미지는 `TUNING_JOB_IMAGE`에 다이제스트로 고정해야 합니다.
3. 허용되는 항목 종류는 `kernel-param`(sysctl, `/etc/sysctl.d/`에 영구 기록), `kernel-module`(`br_netfilter`, `overlay`, `ip_vs` 계열, `nf_conntrack`), `ulimit`, `package`, `swap-off`, `service-enable`, `ethtool`, `tuning-script`입니다. `dryRun: true`로 호출하면 승인을 소비하지 않고 계획된 스크립트만 돌려줍니다.
4. 소비한 승인은 Valkey 원장(`agent-approval-ledger:*`, TTL 없음)에 `reserved` → `executed`/`failed`로 기록해 같은 승인의 두 번째 실행을 거부합니다. Valkey를 쓸 수 없으면 Job을 실행하지 않고 503 `approval-store-unavailable`로 답합니다. 포털 Valkey는 영속성이 없어 단일 사용 보장은 Valkey가 재시작되기 전까지입니다.

## 온보딩

- **kubeconfig 다운로드**: `kubeconfig-narwhal-<사용자>.yaml`을 내려받습니다. 사용자 항목은 `kubectl oidc-login` exec 플러그인(클라이언트 `KEYCLOAK_K8S_CLIENT_ID`, issuer `KEYCLOAK_K8S_ISSUER`)을 쓰므로 토큰은 kubectl이 직접 받아 옵니다.
- **설치 안내**: kubelogin 버전을 `v1.28.1`로 고정하고, Linux 안내는 업스트림 `checksums.txt`로 sha256을 검증한 뒤 설치합니다. macOS는 Homebrew를 씁니다.
- **플랫폼 아키텍처**: 접근, 게이트웨이·ID, 딜리버리·시각화, 관측·시크릿, Kubernetes 계층의 컴포넌트와 현재 상태를 다이어그램으로 보여 줍니다.

## 설정 (cluster-admin)

| 탭 | 기능 |
|---|---|
| 알림 채널 | Slack(웹훅)과 이메일(SMTP) 채널 켜기/끄기와 값 입력. 저장된 값은 화면에 돌려주지 않고 설정 여부만 표시합니다. GitOps가 만든 Secret과 AlertmanagerConfig `monitoring/narwhal-notification-channels`를 resourceVersion 조건으로 갱신하며, 리소스를 만들거나 지우지 않습니다. 테스트 알림 버튼은 Alertmanager 수신까지만 확인합니다 |
| 라우트 | APISIX 라우트 목록과 활성/비활성 전환 |
| 사용자 | Keycloak 사용자 목록(마지막 로그인: 최근 `LOGIN` 이벤트, 없으면 세션 시작 시각, 최대 60초 캐시), 사용자 생성, 활성/비활성 |
| 그룹 | 그룹 멤버 추가·제거, 그룹 속성 수정 |
| 인증서 | cert-manager Certificate 목록과 갱신 트리거 |
| 정책 | Kyverno 정책 목록(`ValidatingPolicy`·`MutatingPolicy`·`ImageValidatingPolicy`와 네임스페이스형, 구형 `ClusterPolicy`/`Policy`) |
| 유효 권한 | 그룹 → 역할 → 팀 → 네임스페이스 → 프로젝트 해석 결과 |
| OSS 업데이트 | 플랫폼 OSS 컴포넌트의 선언 버전(저장소 `VERSIONS.md` 스냅샷), 실행 중 버전(ArgoCD·Trivy), 업스트림 최신 버전(`OSS_UPDATES_UPSTREAM=true`일 때만) 비교. 업그레이드 요청은 이슈 본문(7일 쿨링 확인 항목 포함)을 만들어 줄 뿐이며, 이슈 등록과 업그레이드 PR은 사람이 합니다. 업스트림이 아는 릴리스가 7일보다 새것이면 409로 거부하고, 같은 컴포넌트·대상은 14일 동안 다시 요청할 수 없습니다 |
