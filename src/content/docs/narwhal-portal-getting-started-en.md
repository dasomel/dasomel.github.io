---
title: Development Setup
description: Local pnpm development, secret bootstrap, and in-cluster live development from the portal/ directory of the narwhal monorepo.
project: Narwhal Portal
path: narwhal-portal/getting-started
order: 1202
lastModified: 2026-12-11
---

# Development Setup

> Based on Narwhal Portal portal/v1.1.43 (2026-12-06, narwhal repo portal/) · checked 2026-12-11

The portal source lives in the `portal/` directory of the narwhal repository, and every command below runs from `portal/`. The package manager is pnpm, pinned to `pnpm@10.27.0` by the `packageManager` field in `package.json`.

## 1. Standalone Execution (pnpm)

```bash
# Clone the repository and enter portal/
git clone https://github.com/dasomel/narwhal.git
cd narwhal/portal

# Enable pnpm 10.27.0 and install dependencies
corepack enable
pnpm install

# Create .env.local: AUTH_SECRET, VALKEY_PASSWORD and LIVE_INGEST_SECRET are generated
bash scripts/bootstrap-secrets.sh

# Start the development server (http://localhost:3000)
pnpm dev
```

- The repository has no `.env.example` (`portal/.gitignore` excludes `.env*`); `scripts/bootstrap-secrets.sh` creates `.env.local`. The script is idempotent, keeps existing values when re-run, and narrows the file mode to `600`.
- `OIDC_CLIENT_SECRET`, `KEYCLOAK_ADMIN_CLIENT_SECRET` and `OPENBAO_TOKEN` are left as `REPLACE_ME__...` placeholders for you to issue and fill in. The remaining keys and steps are in `portal/docs/security-clean-install.md`.

## 2. In-Cluster Live Development (Skaffold + HMR)

Run the portal in your local Narwhal cluster (kube context `narwhal`) and push code changes straight into the running container.

```bash
cd narwhal/portal
make dev-cluster          # = pnpm run dev:cluster = bash scripts/dev-cluster.sh
```

- `scripts/dev-cluster.sh` renders the `narwhal-portal` Deployment from the GitOps chart into `deploy/.generated/skaffold-dev-portal.yaml` and then runs `skaffold dev`. Running `pnpm run dev:skaffold` without the wrapper fails on purpose because the generated manifest does not exist.
- Changes to `src/**/*.{ts,tsx,js,jsx,css}`, `public/**/*` and `next.config.ts` are synced into the container's `/app` without a rebuild and picked up by Next.js HMR; other changes rebuild the image.
- Port 3000 of the `narwhal-portal` Service is forwarded to `localhost:3000`.
- On exit (Ctrl+C) the chart Deployment is restored automatically; after a forced stop run `bash scripts/dev-cluster.sh --restore`.

See the "Portal Development Workflow" document and `portal/docs/LIVE-DEV-container-reload.md` for the full flow.

## 3. Common Commands

```bash
pnpm build            # next build
pnpm start            # next start
pnpm typecheck        # tsc --noEmit
pnpm test             # vitest run (unit and API regression tests)
pnpm lint             # eslint
pnpm test:e2e         # Playwright browser tests (login/session, API permission boundaries)
```
