---
title: "포털 개발 워크플로우"
description: "narwhal 모노레포 portal/에서 Skaffold, Harbor, Kaniko와 pnpm을 활용하는 클러스터 내 포털 개발 가이드"
project: "Narwhal Portal"
order: 202
lastModified: 2026-12-21
---

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

## 개발 워크플로우 디자인 근거 (ADR-001)

포털은 Keycloak, OpenBao, Prometheus, Alertmanager, Loki, ArgoCD, APISIX, Valkey 등 6~8개의 클러스터 내부 인프라에 의존합니다(`portal/docs/adr-skaffold-dev-workflow.md`). 그래서 포털을 클러스터 안에서 실행하며 개발하는 방식을 채택했습니다.
- **Pod 관점 동작 재현**: Istio ambient mesh 쿠키 처리, Secret 마운트, 서비스 간 DNS 해석 등을 운영과 같은 조건에서 확인합니다.
- **ArgoCD GitOps 공존**: Skaffold는 `--field-manager=narwhal-portal-dev`로 server-side apply하고, argocd-cm의 `apps_Deployment` ignoreDifferences에 `managedFieldsManagers: [narwhal-portal-dev]`를 두어 selfHeal이 개발용 이미지를 되돌리지 않게 합니다. 초기 ADR의 `gitops/apps/idp-portal.yaml` ignoreDifferences 방식과 jq 가드 방식은 이 방식으로 대체되었습니다(`portal/docs/LIVE-DEV-container-reload.md`).
- **빠른 피드백**: 파일 동기화로 재빌드 없이 컨테이너 안의 파일을 덮어쓰며, ADR은 코드 변경이 2~3초 안에 Next.js HMR로 반영된다고 기록합니다.

## 실행 방식 및 HMR (Hot Module Replacement)

패키지 매니저는 `pnpm`(`pnpm@10.27.0`)입니다. 클러스터 내 라이브 개발은 `portal/`에서 다음 명령으로 시작합니다.

```bash
cd narwhal/portal
make dev-cluster          # = pnpm run dev:cluster = bash scripts/dev-cluster.sh
```

`scripts/dev-cluster.sh`는 GitOps 차트의 `narwhal-portal` Deployment를 ArgoCD와 같은 값으로 렌더해 `deploy/.generated/skaffold-dev-portal.yaml`에 쓰고, `image`·`resources`(requests 1Gi / limits 3Gi)·`startupProbe` 세 필드만 바꾼 뒤 `skaffold dev`를 실행합니다. Valkey, Service, Secret, RBAC는 ArgoCD 관리 그대로 둡니다. 래퍼 없는 `pnpm run dev:skaffold`는 생성된 매니페스트가 없으면 일부러 실패합니다.

<Mermaid chart={`flowchart TB
  DEV["로컬 파일 수정<br/>IDE"]
  SYNC["Skaffold 파일 동기화<br/>(sync.manual)"]
  REBUILD["로컬 Docker 빌드<br/>Dockerfile.dev → Harbor"]
  POD(["클러스터 내<br/>narwhal-portal 컨테이너"])
  BROWSER["브라우저<br/>(HMR 적용)"]

  DEV -->|"파일 저장"| SYNC
  DEV -.->|"동기화 대상 외 변경<br/>이미지 재빌드"| REBUILD
  SYNC -->|"/app 덮어쓰기<br/>(재빌드 없음)"| POD
  REBUILD -.->|"롤아웃"| POD
  POD -->|"포트 포워딩<br/>localhost:3000"| BROWSER

  style POD fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style DEV fill:#fff,stroke:#9ca3af,color:#111
  style SYNC fill:#f0fdf4,stroke:#059669,color:#111
  style REBUILD fill:#f9fafb,stroke:#d1d5db,color:#111
  style BROWSER fill:#fff,stroke:#9ca3af,color:#111
`} />

- **dev 프로필 빌드 (로컬 Docker)**: `skaffold dev`에서 활성화되는 `dev` 프로필은 `Dockerfile.dev`를 로컬 Docker로 빌드해 `harbor.local.narwhal.internal/library/narwhal-portal`에 push합니다. 작은 VM 노드에서는 클러스터 내 Kaniko가 `node_modules` 스냅샷 중 OOM으로 죽기 때문입니다(`skaffold.yaml` 주석). 이미지 태그는 `dev-{USER}-{YYYYMMDD-HHMMSS}`입니다.
- **개발 이미지**: `Dockerfile.dev`는 Skaffold 파일 동기화에 GNU tar가 필요해 데비안 기반 `node:22-slim`(digest 고정)을 쓰고, `nextjs`(UID 1001) 사용자로 `pnpm dev`를 실행합니다. 의존성은 `pnpm install --frozen-lockfile`로만 설치하며, 1.2.0에서 쓰이지 않던 `bun.lock*` COPY 패턴을 제거했습니다.
- **Skaffold 파일 동기화**: `sync.manual` 규칙에 따라 `src/**/*.{ts,tsx,js,jsx,css}`, `public/**/*`, `next.config.ts` 변경은 이미지 재빌드 없이 컨테이너 `/app`으로 복사됩니다.
- **포트 포워딩**: `narwhal-portal` Service의 3000 포트가 `localhost:3000`으로 연결됩니다.
- **종료와 복원**: Ctrl+C로 종료하면 trap이 차트의 Deployment(고정 이미지)를 `argocd-controller` field manager로 다시 적용해 소유권을 돌려줍니다. 강제 종료 후에는 `bash scripts/dev-cluster.sh --restore`를 실행합니다.

### ⚠️ 클러스터 내 Kaniko 첫 빌드 시 OOM 회피 팁

`skaffold run`의 기본 빌드와 `debug` 프로필, `scripts/kaniko-build.sh`는 클러스터 안에서 Kaniko로 빌드합니다. 클린 설치 직후에는 Harbor의 레이어 캐시(`library/narwhal-portal-cache`)가 비어 있어 첫 빌드가 `node_modules` 전체를 스냅샷하며, 피크 메모리가 약 3.5~3.9GB에 이릅니다. worker VM(`WORKER_MEMORY` 8GB, 2026-11-08 이전 6GB)에서 기본 워크로드와 겹치면 전역 OOM이 발생할 수 있습니다(`portal/docs/local-dev.md`).
- **해결 방안**: 캐시 워밍업용 첫 빌드 한 번만 워커 한 대(예: `narwhal-worker-2`)를 `kubectl drain`으로 비우고, `skaffold.yaml`의 `build.cluster`에 `nodeSelector`와 `tolerations`(`node.kubernetes.io/unschedulable`)를 임시로 추가해 `skaffold run`을 실행합니다. 빌드 후 `git checkout skaffold.yaml`로 원복하고 `kubectl uncordon`합니다. 캐시가 채워지면 이후 빌드는 증분으로 동작합니다.

## 디버깅 설정 (Node Inspector)

실행 중인 서버 컴포넌트나 API 라우트에 디버거를 연결하려면 `debug` 프로필로 실행합니다.

```bash
pnpm run debug:skaffold     # = skaffold dev --profile=debug
```

`debug` 프로필은 Kaniko로 `Dockerfile.dev`를 클러스터 안에서 빌드하고, 배포 후 훅에서 `kubectl -n devtools set env deployment/narwhal-portal NODE_OPTIONS=--inspect=127.0.0.1:9229`를 적용한 뒤 `3000`과 `9229` 포트를 로컬로 포워딩합니다. 이 프로필도 `deploy/.generated/skaffold-dev-portal.yaml`을 매니페스트로 쓰므로, 먼저 `bash scripts/dev-cluster.sh --render-only`로 생성해 둡니다.
- **IntelliJ IDEA**: [Run] → [Edit Configurations] → [+] → [Attach to Node.js/Chrome] 선택 후 Host `localhost`, Port `9229`로 설정합니다.
- **VS Code**: `.vscode/launch.json`에 `"request": "attach"`, `"port": 9229`, `"address": "localhost"` 구성을 추가합니다.

## 수동 이미지 빌드 플로우

정규 배포는 `portal/vX.Y.Z` 태그로 GHCR에 발행된 이미지를 GitOps 차트가 고정해 사용합니다. 릴리스 전 변경을 클러스터에서 확인하려면 로컬 Docker 없이 클러스터 안에서 빌드하는 Kaniko 셀프서비스 경로를 씁니다(`docs/common/developer-kaniko-builds.md`).

```bash
cd narwhal/portal

# 소스를 클러스터 내 Gitea에 push → Kaniko Job 빌드 → Harbor push
./scripts/kaniko-build.sh
# 결과: harbor.local.narwhal.internal/library/narwhal-portal:<source-sha>
#       (HARBOR_TAG=vX.Y.Z 지정 시 해당 태그) + build-evidence/<HARBOR_TAG>.json
```

빌드한 이미지를 배포하려면 `gitops/charts/narwhal-platform/templates/narwhal-portal-k8s.yaml`의 이미지를 `<tag>@sha256:<digest>` 형태로 바꾸고 Gitea에 push(`scripts/gitops/push-to-gitea.sh`)해 ArgoCD가 동기화하게 합니다. `kubectl`로 직접 고친 내용은 ArgoCD selfHeal이 되돌리고, ArgoCD는 매니페스트 diff가 있어야 재배포하므로 `:latest` 대신 불변 태그를 씁니다. 로컬 Docker가 있다면 `make all`로 `v<package.json 버전>`(1.2.0이면 `v1.2.0`)과 `latest` 태그를 Harbor에 빌드·push할 수도 있습니다.

- **소스 클론 이미지**: Kaniko Job(`deploy/kaniko-build-job.yaml`)의 `git-clone` init 컨테이너는 1.2.0에서 `alpine/git:v2.56.1`(다이제스트 고정, 이전 v2.54.0)로 올라갔습니다.
- **적용 전 검사**: `scripts/kaniko-build.sh`는 `Dockerfile`의 외부 `FROM` 이미지와 `COPY --from=<이미지>`가 모두 `@sha256:<64 hex>`로 고정돼 있는지 확인하고, 아니면 Job을 적용하지 않습니다.
- **Harbor 인증 Secret**: `pnpm run harbor:setup`(`scripts/harbor-kaniko-setup.sh`)은 1.2.0부터 Secret 값을 `--from-literal` 인자가 아니라 stdin의 base64 매니페스트로 `kubectl`에 넘깁니다.
