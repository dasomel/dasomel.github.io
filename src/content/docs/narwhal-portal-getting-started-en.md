---
title: Development Setup
description: Local pnpm development, secret bootstrap, and in-cluster live development from the portal/ directory of the narwhal monorepo.
project: Narwhal Portal
path: narwhal-portal/getting-started
order: 1202
lastModified: 2026-12-27
---

# Development Setup

> Based on Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal repo portal/) · checked 2026-12-27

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
- Calling node tuning apply (`POST /api/nodes/[name]/tuning/apply`) without Valkey answers 503 `approval-store-unavailable` by design (`portal/docs/local-dev.md`).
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

## 4. Helper scripts

Helper commands from `package.json` and the `Makefile` used during development and release.

| Command | What it does |
|---|---|
| `pnpm run harbor:setup` | `scripts/harbor-kaniko-setup.sh`. Creates the Kaniko push Secret `devtools/idp-portal-kaniko-harbor` from the Harbor admin password and copies the Narwhal Root CA Secret from `platform-system` to `devtools`. Safe to re-run; run it again after a password rotation or CA renewal |
| `pnpm run notices` | Regenerates `THIRD-PARTY-NOTICES.md` with the license texts of production dependencies. CI fails when the committed file is stale |
| `pnpm run check:supply-chain` | Checks that the build-time dependency trust boundary (one-line config controls such as no install scripts) is still in place |
| `pnpm run check:cooling` | Checks that package versions newly added to the lockfile are older than the cooling window (default 7 days, changed with `COOLING_DAYS`) |
| `pnpm run design:lint` | Lints `DESIGN.md` with `@google/design.md@0.3.0` |
| `make build` / `make push` / `make all` / `make login` | Builds and pushes `harbor.local.narwhal.internal/library/narwhal-portal:v<version>` and `latest` with local Docker |
| `make research-check` | Checks the evidence format of research records with `scripts/research/check-research-evidence.py` |

There are also generated-data sync scripts. `node scripts/gen-oss-versions.mjs --check` verifies that the repository-root `VERSIONS.md` matches `src/data/oss-versions.generated.json` used by the OSS updates tab, and `scripts/gen-kisa-policy-baseline.mjs` and `scripts/gen-trivy-check-catalogue.mjs` generate the KISA tab's Kyverno and NetworkPolicy baseline and the Trivy check catalogue from the GitOps manifests and the pinned trivy-checks version.
