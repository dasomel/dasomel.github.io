---
title: 개발 환경 설정
description: narwhal 모노레포의 portal/ 디렉터리에서 pnpm 로컬 개발, 시크릿 부트스트랩, 클러스터 라이브 개발을 시작하는 방법.
project: Narwhal Portal
path: narwhal-portal/getting-started
order: 1202
lastModified: 2026-12-11
---

# 개발 환경 설정

> 기준 버전: Narwhal Portal portal/v1.1.43 (2026-12-06, narwhal 저장소 portal/) · 2026-12-11 확인

포털 소스는 narwhal 저장소의 `portal/` 디렉터리에 있습니다. 모든 명령은 `portal/`에서 실행합니다. 패키지 매니저는 pnpm이며 `package.json`의 `packageManager`가 `pnpm@10.27.0`으로 고정합니다.

## 1. 로컬 Standalone 실행 (pnpm)

```bash
# 저장소 클론 후 portal/ 디렉터리로 이동
git clone https://github.com/dasomel/narwhal.git
cd narwhal/portal

# pnpm 10.27.0 활성화 및 의존성 설치
corepack enable
pnpm install

# .env.local 생성: AUTH_SECRET, VALKEY_PASSWORD, LIVE_INGEST_SECRET 자동 생성
bash scripts/bootstrap-secrets.sh

# 개발 서버 실행 (http://localhost:3000)
pnpm dev
```

- 저장소에는 `.env.example`이 없으며(`portal/.gitignore`가 `.env*`를 제외), `.env.local`은 `scripts/bootstrap-secrets.sh`가 새로 만듭니다. 스크립트는 멱등이라 다시 실행해도 기존 값을 보존하고, 파일 권한을 `600`으로 좁힙니다.
- `OIDC_CLIENT_SECRET`, `KEYCLOAK_ADMIN_CLIENT_SECRET`, `OPENBAO_TOKEN`은 `REPLACE_ME__...` placeholder로 남으므로 직접 발급해 채웁니다. 나머지 키와 절차는 `portal/docs/security-clean-install.md`를 따릅니다.

## 2. 클러스터 라이브 개발 (Skaffold + HMR)

로컬 Narwhal 클러스터(kube context `narwhal`)에 포털을 띄우고 코드 저장 시 실행 중인 컨테이너에 바로 반영합니다.

```bash
cd narwhal/portal
make dev-cluster          # = pnpm run dev:cluster = bash scripts/dev-cluster.sh
```

- `scripts/dev-cluster.sh`가 GitOps 차트에서 `narwhal-portal` Deployment를 렌더해 `deploy/.generated/skaffold-dev-portal.yaml`로 쓴 뒤 `skaffold dev`를 실행합니다. 래퍼 없이 `pnpm run dev:skaffold`만 실행하면 생성된 매니페스트가 없어 일부러 실패합니다.
- `src/**/*.{ts,tsx,js,jsx,css}`, `public/**/*`, `next.config.ts` 변경은 재빌드 없이 컨테이너 `/app`으로 동기화되어 Next.js HMR로 반영됩니다. 그 밖의 변경은 이미지를 다시 빌드합니다.
- `narwhal-portal` Service의 3000 포트가 `localhost:3000`으로 포트 포워딩됩니다.
- 종료(Ctrl+C) 시 차트의 Deployment로 자동 복원되며, 강제 종료 후에는 `bash scripts/dev-cluster.sh --restore`를 실행합니다.

자세한 흐름은 "포털 개발 워크플로우" 문서와 `portal/docs/LIVE-DEV-container-reload.md`를 참고합니다.

## 3. 자주 쓰는 명령

```bash
pnpm build            # next build
pnpm start            # next start
pnpm typecheck        # tsc --noEmit
pnpm test             # vitest run (단위·API 회귀 테스트)
pnpm lint             # eslint
pnpm test:e2e         # Playwright 브라우저 테스트 (로그인·세션, API 권한 경계)
```
