---
title: 로컬 개발 가이드
description: beluga 저장소의 manager/ 에서 Domain API와 웹 콘솔을 fixture 또는 가짜 upstream으로 실행하고 검증하는 방법.
project: Beluga
path: beluga/manager-development
order: 1507
lastModified: 2026-12-28
---

# 로컬 개발 가이드

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

별도로 클론할 저장소는 없습니다. 아카이브된 `dasomel/beluga-manager`가 아니라 beluga를 클론한 뒤 `manager/`에서 모든 명령을 실행합니다. `manager/`는 자체 `package.json`과 lockfile을 가진 npm workspace이며, Node.js는 `^22.22.2`, `^24.15.0` 또는 26 이상이 필요합니다. CI와 컨테이너 이미지는 Node.js 26.15.1을 쓰며, 주요 도구는 TypeScript 7.0.2, Vite 8.4, Vitest 5.1입니다.

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga/manager
npm install
```

## 구조

```text
manager/
├── packages/
│   ├── web/              # React 19 + Vite SPA (oidc-client-ts, @xyflow/react)
│   ├── domain-api/       # Hono + @hono/zod-openapi, jose(JWT), pg(감사 DB)
│   └── policy-compiler/  # policyctl CLI
├── compose.yaml          # 로컬 컨테이너 스택
├── compose.upstreams.yaml
└── docs/adr/             # Manager ADR
```

## 실행

```bash
npm run dev            # 웹 콘솔 http://localhost:5180
npm run dev:api        # Domain API http://127.0.0.1:8787 (API 문서: /api/v1/docs)
npm run dev:all        # 둘을 함께 실행, 한쪽이 끝나면 다른 쪽도 정리
npm run dev:upstreams  # 가짜 Flink/Trino/Lakekeeper (더미 데이터)
```

`dev:api`는 `NODE_ENV=development`, `AUTH_MODE=disabled`, 루프백 바인딩으로 실행합니다. 인증을 끄는 것은 개발 모드에서만 허용되고, 프로덕션 모드에서 `AUTH_MODE=disabled`를 주면 기동이 거부됩니다. 어댑터 환경변수(`BELUGA_FLINK_*`, `BELUGA_TRINO_*`, `BELUGA_LAKEKEEPER_*`, `BELUGA_DBT_QUALITY_*`(Lakekeeper 필요), `KUBE_API_*` 등)를 주지 않으면 API는 `packages/domain-api/src/stub-data/`의 fixture를 반환하므로 클러스터 없이 실행됩니다. fixture로 통과한 테스트는 실제 upstream 동작의 증거가 아닙니다. 웹 origin(5180)과 API 주소(8787)는 CORS와 `public/config.json`에 고정되어 있습니다. 환경변수 전체 목록과 제약은 [Domain API 레퍼런스](/oss/beluga/manager-api)에 있습니다.

## 컨테이너 스택

```bash
make dev-up      # compose로 domain-api + web을 빌드하고 healthcheck까지 대기
make dev-down
# 가짜 upstream까지 붙여 opt-in 어댑터를 시험할 때
docker compose -f compose.yaml -f compose.upstreams.yaml --profile upstreams up --build --wait -d
```

두 컨테이너는 루프백에만 포트를 열고, non-root, read-only 루트 파일시스템, 전체 capability drop, `no-new-privileges`로 동작합니다. `COMPOSE="podman compose"`로 Podman을 쓸 수 있습니다. 가짜 upstream의 더미 토큰을 실제 서비스에 쓰지 않습니다.

## 검증

```bash
npm run typecheck
npm test                 # vitest
npm run build            # typecheck + 웹 프로덕션 번들
npm run audit            # 의존성 취약점·라이선스 정책
npm run policyctl        # 정책 컴파일러 CLI
npm run generate:data-standards   # policies/data-standards.yaml 변경 후 선언 거버넌스 재생성
npm run generate:overview-policy  # 정책 요약 재생성
make verify              # 저장소 구조·문서 검증
```

CI는 저장소 루트의 `.github/workflows/manager-ci.yml`(`manager/**` 변경에만 동작)과 `manager-images.yml`입니다. 이미지 워크플로는 PR에서는 amd64/arm64 이미지를 빌드만 하고, main에 병합되면 GHCR에 게시합니다(arm64는 네이티브 러너). 클러스터가 쓰는 digest는 `VERSIONS.md`와 `beluga-platform` 차트에서 별도로 갱신합니다.

이슈는 beluga 저장소에서 `area:manager` 라벨로 관리합니다. 통합 당시 열려 있던 beluga-manager 이슈 22건은 #239–#260으로 이전되었습니다.
