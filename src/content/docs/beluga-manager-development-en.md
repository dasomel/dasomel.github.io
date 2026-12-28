---
title: Local Development Guide
description: Running and verifying the Domain API and web console from manager/ in the beluga repository, against fixtures or fake upstreams.
project: Beluga
path: beluga/manager-development
order: 1507
lastModified: 2026-12-28
---

# Local Development Guide

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

There is nothing separate to clone. Clone beluga, not the archived `dasomel/beluga-manager`, and run every command from `manager/`. `manager/` is an npm workspace with its own `package.json` and lockfile, and needs Node.js `^22.22.2`, `^24.15.0` or 26 and later. CI and the container images use Node.js 26.15.1; the main tools are TypeScript 7.0.2, Vite 8.4 and Vitest 5.1.

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga/manager
npm install
```

## Layout

```text
manager/
├── packages/
│   ├── web/              # React 19 + Vite SPA (oidc-client-ts, @xyflow/react)
│   ├── domain-api/       # Hono + @hono/zod-openapi, jose (JWT), pg (audit DB)
│   └── policy-compiler/  # policyctl CLI
├── compose.yaml          # local container stack
├── compose.upstreams.yaml
└── docs/adr/             # Manager ADRs
```

## Run

```bash
npm run dev            # web console http://localhost:5180
npm run dev:api        # Domain API http://127.0.0.1:8787 (API docs: /api/v1/docs)
npm run dev:all        # both together; when one exits the other is stopped
npm run dev:upstreams  # fake Flink/Trino/Lakekeeper (dummy data)
```

`dev:api` runs with `NODE_ENV=development`, `AUTH_MODE=disabled` and a loopback bind. Turning authentication off is allowed only in development mode; `AUTH_MODE=disabled` is refused in production mode. Without adapter variables (`BELUGA_FLINK_*`, `BELUGA_TRINO_*`, `BELUGA_LAKEKEEPER_*`, `BELUGA_DBT_QUALITY_*` (needs Lakekeeper), `KUBE_API_*`, ...), the API returns the fixtures in `packages/domain-api/src/stub-data/`, so it runs without a cluster. Tests that pass on fixtures are not evidence of real upstream behavior. The web origin (5180) and API address (8787) are fixed in CORS and `public/config.json`. The full list of environment variables and their constraints is in the [Domain API Reference](/oss/en/beluga/manager-api).

## Container stack

```bash
make dev-up      # build domain-api + web with compose and wait for healthchecks
make dev-down
# to exercise the opt-in adapters against fake upstreams
docker compose -f compose.yaml -f compose.upstreams.yaml --profile upstreams up --build --wait -d
```

Both containers publish only on loopback and run as non-root with a read-only root filesystem, all capabilities dropped and `no-new-privileges`. `COMPOSE="podman compose"` switches to Podman. Never use the fake upstream's dummy token against real services.

## Verify

```bash
npm run typecheck
npm test                 # vitest
npm run build            # typecheck + production web bundle
npm run audit            # dependency vulnerabilities and license policy
npm run policyctl        # policy compiler CLI
npm run generate:data-standards   # regenerate declared governance after changing policies/data-standards.yaml
npm run generate:overview-policy  # regenerate the policy summary
make verify              # repository structure and documentation checks
```

CI is `.github/workflows/manager-ci.yml` (runs only on `manager/**` changes) and `manager-images.yml` at the repository root. The image workflow only builds amd64/arm64 images on pull requests and publishes them to GHCR after a merge to main (arm64 on native runners). The digest the cluster uses is updated separately in `VERSIONS.md` and the `beluga-platform` chart.

Issues are tracked in the beluga repository under the `area:manager` label. The 22 beluga-manager issues still open at consolidation moved to #239-#260.
