---
title: "포털 배포 & 보안"
description: "Narwhal IDP 포털의 GHCR 고정 이미지 배포 전략과 클린 설치 시크릿·보안 하드닝 절차"
project: "Narwhal Portal"
order: 203
lastModified: 2026-12-28
---

> 기준 버전: Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal 저장소 portal/) · 2026-12-28 확인

## 배포 전략

포털은 GitHub Actions가 GHCR에 발행한 **고정 태그 이미지**를 ArgoCD가 동기화하는 방식으로 배포됩니다. `portal/vX.Y.Z` 태그를 push하면 `portal-docker-publish.yml`이 `portal/` 컨텍스트를 아키텍처별(linux/amd64, linux/arm64) 네이티브 러너에서 빌드해 멀티 아키텍처 이미지로 합치고, `:X.Y.Z`, `:X.Y`, `:X`, `:latest` 태그로 `ghcr.io/dasomel/narwhal-portal`에 발행한 뒤 Cosign 서명과 CycloneDX SBOM attestation을 붙입니다. 클러스터 내 Gitea → Kaniko → Harbor 경로는 개발자용 선택 도구입니다.

<Mermaid chart={`flowchart LR
  SRC["narwhal 저장소<br/>portal/"]

  subgraph DEV["선택적 개발 경로 (Kaniko)"]
    GITEA["In-cluster Gitea"]
    KAN["Kaniko Job"]
    HAR["harbor.local.narwhal.internal"]
  end

  subgraph PROD["프로덕션 배포 경로 (GitOps)"]
    GHA["GitHub Actions<br/>portal/vX.Y.Z 태그"]
    GHCR(["ghcr.io/dasomel/narwhal-portal<br/>(고정 태그)"])
    ARGO["ArgoCD GitOps"]
    DEPLOY(["devtools/narwhal-portal"])
  end

  SRC -.->|"kaniko-build.sh"| GITEA
  GITEA -.->|"빌드"| KAN
  KAN -.->|"푸시"| HAR

  SRC -->|"태그 push"| GHA
  GHA -->|"빌드 · 서명 · SBOM"| GHCR
  GHCR -->|"이미지 풀(Pull)"| ARGO
  ARGO -->|"Sync"| DEPLOY

  style GHCR fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style DEPLOY fill:#f0fdf4,stroke:#059669,color:#111
  style ARGO fill:#f0fdf4,stroke:#059669,color:#111
  style GHA fill:#f0fdf4,stroke:#059669,color:#111
  style DEV fill:#fafafa,stroke:#d1d5db,color:#374151
  style PROD fill:#fafafa,stroke:#d1d5db,color:#374151
  style SRC fill:#fff,stroke:#9ca3af,color:#111
  style GITEA fill:#f9fafb,stroke:#d1d5db,color:#111
  style KAN fill:#f9fafb,stroke:#d1d5db,color:#111
  style HAR fill:#f9fafb,stroke:#d1d5db,color:#111
`} />

- **배포 이미지**: `portal/v1.2.2` 태그 시점의 GitOps 차트(`gitops/charts/narwhal-platform/templates/narwhal-portal-k8s.yaml`)는 `ghcr.io/dasomel/narwhal-portal:1.2.1`을 고정합니다(`1.2.2` 배포 핀은 별도 변경으로 반영). 업그레이드는 이 태그를 올리는 커밋으로 이루어지며, `:latest`는 매니페스트 diff가 없어 ArgoCD가 재배포하지 않으므로 쓰지 않습니다.
- **인-클러스터 빌드 불필요**: 클러스터 설치 스크립트(`scripts/cluster/15-narwhal-portal.sh`)는 이미지를 빌드하지 않고 ArgoCD가 만든 Deployment가 준비될 때까지 기다리기만 합니다.
- **베이스 이미지 핀 고정**: `portal/Dockerfile`은 `node:22-alpine`(Node 22.24.0)을 `@sha256:` 다이제스트로 고정하고(v1.2.0에서 쓰이지 않던 Bun 설치 분기와 `oven/bun` 베이스를 제거해 pnpm만 사용), `Dockerfile.dev`도 `node:22-slim`을 다이제스트로 고정합니다. `scripts/kaniko-build.sh`는 Job과 `Dockerfile`의 다이제스트 고정을 적용 전에 검사합니다.
- **서명 검증 정책**: Kyverno `verify-image-signatures` `ImageValidatingPolicy`는 `ghcr.io/dasomel/narwhal-portal`의 Cosign 서명과 CycloneDX SBOM attestation을 확인하며, 현재 Audit 모드(차단하지 않고 기록)입니다.

## 시크릿 부트스트랩 (Clean Install)

클러스터 배포에서는 `scripts/cluster/13-2-narwhal-portal-bindings.sh`가 `narwhal-portal-secrets`를 만들고 Keycloak `narwhal-portal`·`narwhal-portal-admin` 클라이언트를 등록합니다. 로컬 개발이나 수동 구성용 `.env.local`은 `portal/`에서 전용 스크립트로 초기화합니다.

```bash
cd narwhal/portal
bash scripts/bootstrap-secrets.sh
```

- **자동 생성 키**: 키가 없을 때만 `openssl rand`로 생성해 기록합니다.
  - `AUTH_SECRET`
  - `VALKEY_PASSWORD`
  - `LIVE_INGEST_SECRET`
- **placeholder로 남는 키**: 스크립트가 `REPLACE_ME__...` 값으로 쓰며, 운영자가 직접 발급해 바꿉니다.
  - `OIDC_CLIENT_SECRET` (포털 로그인용 Keycloak OIDC 클라이언트)
  - `KEYCLOAK_ADMIN_CLIENT_SECRET` (Keycloak Service Account 클라이언트)
  - `OPENBAO_TOKEN` (로컬 전용 폴백 토큰)
- **직접 추가하는 키**: `ARGOCD_TOKEN`, `APISIX_API_KEY`, 개발 전용 `K8S_SA_TOKEN` 등은 스크립트가 쓰지 않으므로 `portal/docs/security-clean-install.md`의 절차에 따라 추가합니다.

## 보안 하드닝 및 운영 설정

`portal/docs/security-clean-install.md`와 v1.2.2 코드 기준의 주요 보안 설정입니다.

### 1. Keycloak OIDC 및 API 인증
- **OIDC 클라이언트**: 포털 로그인은 realm `narwhal`의 `narwhal-portal` 클라이언트(redirect `/api/auth/callback/keycloak`)를 쓰며, Scopes는 `openid email profile groups`입니다. `groups` client scope의 group membership mapper(`11-2-keycloak-config.sh`)가 사용자의 그룹 이름을 `groups` 클레임에 담고, 포털은 `cluster-admin`, `developer`, `viewer`, `guest`만 역할로, 나머지는 팀으로 씁니다.
- **어드민 API 연동 (Service Account)**: 사용자 목록 조회 등 Keycloak admin API 호출은 Service Account 클라이언트(클러스터 스크립트 기준 `narwhal-portal-admin`)의 `client_credentials`로 수행합니다. ROPC 그랜트는 보안 감사 결과에 따라 사용하지 않습니다.
- **AUTH_URL**: production에서 `AUTH_URL`이 없거나 `http://`이면 `auth.ts`가 로드 시 오류를 내고 `/api/health/ready`가 503을 반환합니다(v1.1.43부터).

### 2. 통신 암호화 (TLS & HTTPS 강제)
- **Valkey (캐시)**: production에서는 `VALKEY_TLS=true`, `rediss://` 스킴의 `VALKEY_URL`, `portal` ACL 사용자(`VALKEY_USERNAME`)와 `VALKEY_PASSWORD`가 모두 유효해야 Valkey 클라이언트를 초기화합니다. 우회 변수 `VALKEY_INSECURE_PRODUCTION`은 지원하지 않습니다.
- **OpenBao**: `OPENBAO_ADDR`은 `https://`여야 하며, production에서 `http://`이면 `/api/health/ready`가 503을 반환합니다. 클러스터 배포는 `OPENBAO_AUTH_METHOD=kubernetes`로 audience `vault`의 projected SA 토큰(1시간)을 사용하고 `OPENBAO_TOKEN`을 주입하지 않습니다.
- **클러스터 CA**: Node가 클러스터 내부 TLS를 신뢰하도록 `NODE_EXTRA_CA_CERTS=/etc/ssl/narwhal/ca.crt`로 CA 번들을 마운트하며, `NODE_TLS_REJECT_UNAUTHORIZED=0`은 쓰지 않습니다.

### 3. 리소스 제어 및 권한 축소
- **ArgoCD 프로젝트 허용 목록**: 쉼표로 구분한 `ARGOCD_DEVELOPER_PROJECTS`(와 `role-filter.json` 팀 매핑의 프로젝트)로 `developer` 역할이 포털에서 Sync할 수 있는 프로젝트를 제한하며, 대상 네임스페이스도 developer의 범위 안이어야 합니다. Rollback API(`/api/catalog/[name]/rollback`)는 `cluster-admin` 전용입니다. `cluster-admin`은 모든 프로젝트가 허용되고 `viewer`/`guest`는 Sync/Rollback할 수 없습니다.
- **단기 수명 토큰 (TokenRequest API)**: Kubernetes API 호출은 `expirationSeconds: 3600`, audience `https://kubernetes.default.svc.cluster.local`의 projected 토큰(`K8S_SA_TOKEN_FILE`)을 사용하며, 포털은 파일을 최대 60초 캐시하고 401이면 즉시 다시 읽습니다. production에서는 `K8S_SA_TOKEN` 환경변수를 무시하고 파일이 없으면 `K8sTokenError`를 냅니다. `kubectl create token`으로 발급한 토큰은 개발 전용 폴백입니다.
- **프로바이더 자격 증명 파일 회전**: Keycloak admin, Gitea, ArgoCD, APISIX 자격 증명은 `narwhal-portal-secrets`를 `/var/run/secrets/narwhal-portal/providers`에 읽기 전용(`defaultMode 0440`)으로 마운트하고 `*_FILE` 환경변수로 경로를 알려 줍니다. 파일이 바뀌면 다음 호출에 반영되므로 회전에 파드 재시작이 필요 없습니다(v1.1.43부터).
- **Tuning Job 다이제스트 검증**: 노드 튜닝용 특권(privileged) Job 이미지는 `TUNING_JOB_IMAGE=...@sha256:<64hex>` 형식이어야 하며, 태그만 있으면 `k8s-job-runner.ts`의 검증이 거부합니다.
