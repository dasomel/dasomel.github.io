---
title: 접근 제어와 멀티 클러스터
description: Keycloak 그룹 기반 역할, role-filter.json 팀 매핑과 narwhal.io/team 네임스페이스 소유 라벨, 미매핑 사용자 차단, 클러스터 레지스트리와 세션 보안.
project: Narwhal Portal
path: narwhal-portal/access-control
order: 1207
lastModified: 2026-12-21
---

# 접근 제어와 멀티 클러스터

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

포털의 권한은 두 축으로 나뉩니다. **역할**은 사용자가 어떤 기능을 쓸 수 있는지, **유효 범위(effective scope)**는 그 기능에서 어떤 네임스페이스·ArgoCD 프로젝트의 데이터를 볼 수 있는지를 정합니다. 둘 다 서버 라우트에서 매 요청 다시 계산하며, 화면 메뉴 숨김은 편의 기능일 뿐입니다.

<Mermaid chart={`flowchart LR
  KC["Keycloak ID 토큰\ngroups 클레임"] --> ROLE["역할\ncluster-admin · developer · viewer · guest"]
  KC --> TEAM["팀\n역할 이름이 아닌 그룹 값"]
  TEAM --> MAP["role-filter.json\nteamMappings"]
  TEAM --> LABEL["네임스페이스 라벨\nnarwhal.io/team"]
  MAP --> SCOPE["유효 범위\n네임스페이스 · ArgoCD 프로젝트"]
  LABEL --> SCOPE
  ROLE --> GATE["라우트 역할 게이트"]
  SCOPE --> FILTER["응답 필터 · 403 ACCESS_NOT_GRANTED"]`} />

## 역할 결정

- ID 토큰의 `groups` 클레임 중 허용 목록에 있는 `cluster-admin`, `developer`, `viewer`, `guest`만 역할 후보로 남기고, 그 우선순위대로 하나를 고릅니다. 남는 값이 없으면 `guest`입니다.
- 같은 `groups` 클레임에서 역할 이름이 아니고 `^[a-zA-Z0-9_-]{1,64}$`(`TEAM_GROUP_RE`, 1.2.0에서 `src/lib/tenant-ids.ts`로 이동)에 맞는 값은 **팀**으로 취급합니다. 클레임 정제 규칙은 1.2.0에서도 바뀌지 않았습니다.
- 허용 목록에 없는 역할 비슷한 값(예: 오타 `cluster-admins`)은 버리고, 서버 로그에 경고를 남기며, 세션에 `groupClaimStatus`로 표시합니다. 설정 화면의 유효 권한 탭이 이 상태를 보여 줍니다.
- 토큰 갱신이 실패하면 세션을 `guest`·팀 없음으로 낮추고 오류를 표시해 다시 로그인하게 합니다.

## 유효 범위와 미매핑 사용자 차단

`config/README.md`와 `src/lib/scope.ts` 기준의 규칙입니다.

1. `cluster-admin`은 모든 네임스페이스와 프로젝트를 봅니다.
2. 그 외 역할은 `config/role-filter.json`의 `teamMappings` 패턴에 맞는 네임스페이스와, 자기 팀이 `narwhal.io/team` 라벨로 소유한 네임스페이스를 합쳐 봅니다.
3. 둘 다 없으면 아무것도 보지 못합니다(fail closed). 이런 사용자는 페이지 이동 시 `/access-denied`로 보내지고, 데이터 API는 403 `{ "code": "ACCESS_NOT_GRANTED" }`를 받습니다. `guest`, 팀 클레임이 없는 사용자, 알 수 없는 그룹도 여기에 해당합니다.

추가 규칙은 다음과 같습니다.

- **라벨이 원본**: 네임스페이스 소유는 `narwhal.io/team` 라벨이 원본(source of truth)이고, `teamMappings[].namespaces` 패턴은 라벨 이전에 만든 네임스페이스를 위한 이전 경로입니다. 라벨 변경은 `k8s:namespaces` Valkey 캐시(30초) 안에 반영됩니다. 네임스페이스 목록을 읽지 못하면 라벨로만 범위가 정해지는 팀은 거부됩니다.
- **패턴 문법**: 끝의 `*`는 접두사 일치, `*` 하나는 전체입니다. `argocdProjects`는 라벨에 대응하는 개념이 없어 매핑에 계속 둡니다.
- **`roleDefaults`는 권한을 주지 않음**: 저장소의 `developer`/`viewer` `namespaces: ["*"]` 값은 호환·진단용으로만 남아 있으며, 비관리자 가시 범위 계산에는 쓰이지 않습니다.
- **클러스터별 매핑**: `teamMappings[].clusters`(클러스터 id 목록 또는 `["*"]`)가 없으면 그 매핑은 기본 클러스터에만 적용됩니다. 형식이 틀린 `clusters`는 해당 매핑만 primary 전용으로 취급하고 오류를 기록합니다.
- **쓰기 권한은 별도**: 가시 범위를 쓰기 권한으로 재사용하지 않습니다. `developer`의 ArgoCD Sync는 허용 프로젝트(`ARGOCD_DEVELOPER_PROJECTS` 합집합 팀 매핑 프로젝트)이면서 대상 네임스페이스도 범위 안이어야 하고, Rollback은 `cluster-admin`만 가능합니다. Silence는 비관리자의 경우 범위 안 네임스페이스에 대한 정확 일치 `namespace` 매처만 허용합니다.
- **네임스페이스 요청의 소유 팀**: `POST /api/namespaces`에서 비관리자는 자신이 속한 팀만 소유 팀으로 지정할 수 있고(아니면 403), 지정하지 않으면 첫 번째 팀이 쓰입니다. cluster-admin은 어떤 팀이든 지정할 수 있습니다. 1.2.0부터 이 팀 값은 역할과 관계없이 Kubernetes 라벨 값 규칙(`[A-Za-z0-9]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?`, 최대 63자, `.` 불가)을 통과해야 하며, 아니면 400 `Invalid team name`입니다. 클레임 규칙보다 좁으므로 64자 팀이나 `-`/`_`로 시작·끝나는 팀은 세션의 팀으로는 인정되지만 네임스페이스 소유 팀으로는 쓸 수 없습니다.

### 팀 이전 절차 (`config/README.md`)

1. GitOps 저장소에서 팀 네임스페이스에 `narwhal.io/team=<그룹>` 라벨을 붙입니다(`kubectl`로 붙이면 ArgoCD selfHeal이 되돌립니다).
2. `/api/my-apps` 응답의 `scope.namespaces`로 포털이 여전히 해당 네임스페이스를 보는지 확인합니다.
3. 그 팀의 `namespaces` 배열을 `role-filter.json`에서 지웁니다. `argocdProjects`는 남깁니다.

`GET /api/settings/role-mappings/preflight`(cluster-admin)는 실제 네임스페이스와 하나도 맞지 않는 패턴을 찾아 줍니다(현재 네임스페이스 패턴만 검사).

## 내 권한 확인

- **`/me/permissions` (내 권한)**: 로그인한 사용자가 자신의 역할, 팀, 네임스페이스, ArgoCD 프로젝트를 읽기 전용으로 확인하는 화면입니다. `GET /api/domain/permissions`를 쓰며, 사용자 파라미터가 없어 다른 사람의 권한은 조회할 수 없습니다.
- **설정 → 유효 권한 탭**: `GET /api/settings/effective-permissions`가 Keycloak 그룹 → 역할 → 팀 → 네임스페이스 → ArgoCD 프로젝트 해석 결과와, 역할 클레임이 허용 목록에서 거부됐는지 여부를 보여 줍니다.

## 멀티 클러스터 레지스트리

포털은 기본 클러스터 외에 추가 클러스터를 등록해 일부 화면을 `?cluster_id=`로 전환할 수 있습니다(portal#21, 360 시리즈).

- **저장소**: `config/clusters.json`. 저장소에 포함된 파일에는 `primary` 클러스터 하나만 있습니다. 각 항목은 `id`, 이름, 환경, 프로바이더, 리전, `capabilities`(argocd, metrics, events, storage, rbac, logs), `credentialRef`를 가집니다.
- **id 규칙**: 소문자·숫자·하이픈, 최대 63자(`CLUSTER_ID_RE`).
- **자격 증명 참조**: `credentialRef`에는 값이 아니라 참조만 둡니다. `apiServerEnvVar`와 `tokenEnvVar`는 `K8S_`로 시작해야 하며, 포털 자신이 쓰는 `K8S_SA_TOKEN`, `K8S_API_SERVER`, `K8S_SA_TOKEN_FILE`, `K8S_TOKEN_AUDIENCE`는 `primary`를 제외하고 쓸 수 없습니다. 대신 `tokenFile`/`caFile` 경로를 줄 수 있고, 이 파일은 `NARWHAL_CLUSTER_CREDENTIAL_ROOT`(기본 `/var/run/narwhal/clusters`) 아래에 있어야 하며 심볼릭 링크를 풀어도 그 안이어야 합니다. 파일은 요청마다 다시 읽습니다(토큰 64 KiB, CA 256 KiB 상한).
- **관리 API**: `GET/POST/DELETE /api/settings/clusters`(cluster-admin). 등록·삭제는 `config/clusters.json`에 직접 씁니다. 코드 주석은 이 방식이 단일 레플리카·쓰기 가능한 파일 시스템에서만 유지되고 재배포나 여러 파드에 전파되지 않는다고 명시합니다.
- **연결 점검**: `GET /api/settings/clusters/[id]/preflight`는 그 클러스터 자신의 자격 증명으로 `GET /version`과 `GET /api/v1/namespaces?limit=1`을 호출해 `reachable`, `tlsOk`, `authOk`, Kubernetes 버전, 지연 시간, 실패 사유 코드를 돌려줍니다. 토큰·CA 내용은 응답에 넣지 않습니다.
- **cluster_id를 받는 라우트**: `/api/cluster`, `/api/architecture`, `/api/namespaces`, `/api/k8s/*`, `/api/governance/rbac`, `/api/settings/certs`, `/api/settings/policies`, `/api/domain/clusters`, `/api/domain/policies`, `/api/events/stream`. 범위는 그 클러스터 기준으로 다시 계산하므로 접근할 수 없는 클러스터는 403입니다.
- **라이브 이벤트**: 기본은 primary 클러스터의 Kubernetes Events만 watch하며, `LIVE_INFORMER_CLUSTERS`에 적은 등록 클러스터만 추가로 watch합니다.
- **도메인 API**: `GET /api/domain/clusters`는 Kubernetes 필드 이름 대신 `health`(healthy/degraded/offline/unknown), 능력별 상태(supported/partial/unavailable/not-applicable), `freshness`를 담은 Cluster/Fleet 도메인 객체를 돌려줍니다(`portal/docs/domain-api-cluster-fleet.md`, 파일럿).

## 세션과 브라우저 보안

- **페이지 진입 게이트**: `src/proxy.ts`가 세션 쿠키가 없는 요청을 `/login?callbackUrl=...`로 보냅니다. 토큰 유효성은 각 페이지·API의 `auth()`가 다시 확인합니다.
- **Content-Security-Policy**: 요청마다 nonce를 만들어 `script-src 'self' 'nonce-...' 'strict-dynamic'`을 적용하고, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, production에서는 `upgrade-insecure-requests`를 넣습니다. `connect-src`는 `'self'`와 설정된 플랫폼 URL의 origin입니다.
- **ID 토큰 검증**: OIDC 프로필의 issuer와 audience를 `KEYCLOAK_ISSUER`, `KEYCLOAK_CLIENT_ID`와 비교합니다.
- **연동 로그아웃**: `POST /api/auth/federated-logout`은 포털 세션 쿠키(분할 쿠키 포함)를 지우고 Keycloak 로그아웃 URL(`<issuer>/protocol/openid-connect/logout`, `id_token_hint`·`post_logout_redirect_uri` 포함)을 돌려줍니다. 리다이렉트 대상은 `AUTH_URL`과 같은 호스트, `localhost`/`127.0.0.1`, `.narwhal.internal` 하위 도메인만 허용하며, 이미지·링크 태그로 로그아웃을 일으키지 못하도록 GET에는 405로 답합니다.
