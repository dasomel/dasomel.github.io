---
title: 개발 환경 설정
description: narwhal 모노레포의 portal/ 디렉터리에서 pnpm 로컬 개발, 시크릿 부트스트랩, 클러스터 라이브 개발을 시작하는 방법.
project: Narwhal Portal
path: narwhal-portal/getting-started
order: 1202
lastModified: 2026-12-21
---

# 개발 환경 설정

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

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

## 4. 보조 스크립트

`package.json`과 `Makefile`에 있는, 개발·릴리스 과정에서 쓰는 보조 명령입니다.

| 명령 | 동작 |
|---|---|
| `pnpm run harbor:setup` | `scripts/harbor-kaniko-setup.sh`. Harbor 관리자 비밀번호로 Kaniko push용 Secret `devtools/idp-portal-kaniko-harbor`를 만들고, Narwhal Root CA Secret을 `platform-system`에서 `devtools`로 복제합니다. 1.2.0부터 Secret은 base64 매니페스트를 stdin으로 `kubectl`에 넘겨 만들므로 인증값이 `kubectl` 인자에 나타나지 않습니다. 재실행해도 안전하며 비밀번호 회전이나 CA 갱신 후 다시 실행합니다 |
| `pnpm run notices` | 운영 의존성의 라이선스 원문을 모은 `THIRD-PARTY-NOTICES.md`를 다시 생성합니다. CI는 커밋된 파일이 오래되면 실패합니다 |
| `pnpm run check:supply-chain` | 빌드 시점 의존성 신뢰 경계(설치 스크립트 금지 등 설정 한 줄짜리 통제)가 그대로인지 검사합니다 |
| `pnpm run check:cooling` | lockfile에 새로 들어온 패키지 버전이 쿨링 기간(기본 7일, `COOLING_DAYS`로 변경) 이상 지났는지 검사합니다 |
| `pnpm run design:lint` | `DESIGN.md`를 `@google/design.md@0.3.0` 린터로 검사합니다 |
| `make build` / `make push` / `make all` / `make login` | 로컬 Docker로 `harbor.local.narwhal.internal/library/narwhal-portal:v<버전>`과 `latest`를 빌드·push합니다 |
| `make research-check` | `scripts/research/check-research-evidence.py`로 연구 기록의 증거 형식을 검사합니다 |

생성 데이터 동기화 스크립트도 있습니다. `node scripts/gen-oss-versions.mjs --check`는 저장소 루트 `VERSIONS.md`와 OSS 업데이트 탭이 쓰는 `src/data/oss-versions.generated.json`이 일치하는지 확인하고, `scripts/gen-kisa-policy-baseline.mjs`와 `scripts/gen-trivy-check-catalogue.mjs`는 KISA 탭의 Kyverno·NetworkPolicy 기준선과 Trivy 점검 카탈로그를 GitOps 매니페스트와 고정된 trivy-checks 버전에서 생성합니다. 1.2.0에서 KISA 기준선은 `gitops/resources/kyverno-policies.yaml`의 `policies.kyverno.io` CEL 정책도 읽고, Trivy 점검 카탈로그는 trivy-operator 0.37.0용 trivy-checks `v1.12.2-0.20261130103318-671ed08f30d4`로 다시 생성되었습니다.

노드 튜닝 적용(`POST /api/nodes/[name]/tuning/apply`)은 1.2.0부터 Valkey 승인 원장이 있어야 동작합니다. 연결할 Valkey(dev 기본 `VALKEY_URL`은 `redis://localhost:6379`) 없이 `pnpm dev`로 띄우면 이 라우트는 503 `approval-store-unavailable`을 반환하며, 다른 화면의 캐시처럼 메모리로 대체하지 않습니다.
