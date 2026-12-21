---
title: "Portal Development Workflow"
description: "Guide to in-cluster portal development from portal/ in the narwhal monorepo using Skaffold, Harbor, Kaniko, and pnpm"
project: "Narwhal Portal"
order: 202
lastModified: 2026-12-21
---

> Based on Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal repo portal/) · checked 2026-12-21

## Development Workflow Design Rationale (ADR-001)

The portal depends on 6 to 8 in-cluster services, including Keycloak, OpenBao, Prometheus, Alertmanager, Loki, ArgoCD, APISIX and Valkey (`portal/docs/adr-skaffold-dev-workflow.md`). We therefore develop with the portal running inside the cluster.
- **Reproducing Pod-level behavior**: Istio ambient mesh cookie handling, Secret mounts and inter-service DNS resolution are checked under the same conditions as production.
- **Coexistence with ArgoCD GitOps**: Skaffold applies server-side with `--field-manager=narwhal-portal-dev`, and the argocd-cm `apps_Deployment` ignoreDifferences entry lists `managedFieldsManagers: [narwhal-portal-dev]`, so selfHeal does not revert the development image. This replaced the original ADR's `gitops/apps/idp-portal.yaml` ignoreDifferences approach and a later jq guard (`portal/docs/LIVE-DEV-container-reload.md`).
- **Rapid feedback**: file sync overwrites files inside the container without a rebuild; the ADR records code changes reaching Next.js HMR within 2 to 3 seconds.

## Execution and HMR (Hot Module Replacement)

The package manager is `pnpm` (`pnpm@10.27.0`). Start in-cluster live development from `portal/`:

```bash
cd narwhal/portal
make dev-cluster          # = pnpm run dev:cluster = bash scripts/dev-cluster.sh
```

`scripts/dev-cluster.sh` renders the GitOps chart's `narwhal-portal` Deployment with the same values ArgoCD uses, writes it to `deploy/.generated/skaffold-dev-portal.yaml` with only three fields changed (`image`, `resources` at requests 1Gi / limits 3Gi, and a `startupProbe`), and runs `skaffold dev`. Valkey, the Service, Secrets and RBAC stay managed by ArgoCD. Running `pnpm run dev:skaffold` without the wrapper fails on purpose when the generated manifest is missing.

<Mermaid chart={`flowchart TB
  DEV["Local File Edit<br/>IDE"]
  SYNC["Skaffold File Sync<br/>(sync.manual)"]
  REBUILD["Local Docker Build<br/>Dockerfile.dev → Harbor"]
  POD(["narwhal-portal Container<br/>in-cluster"])
  BROWSER["Browser<br/>(HMR Applied)"]

  DEV -->|"Save File"| SYNC
  DEV -.->|"Change outside sync rules<br/>Image Rebuild"| REBUILD
  SYNC -->|"Overwrite /app<br/>(No Rebuild)"| POD
  REBUILD -.->|"Rollout"| POD
  POD -->|"Port Forwarding<br/>localhost:3000"| BROWSER

  style POD fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style DEV fill:#fff,stroke:#9ca3af,color:#111
  style SYNC fill:#f0fdf4,stroke:#059669,color:#111
  style REBUILD fill:#f9fafb,stroke:#d1d5db,color:#111
  style BROWSER fill:#fff,stroke:#9ca3af,color:#111
`} />

- **dev profile build (local Docker)**: the `dev` profile, activated by `skaffold dev`, builds `Dockerfile.dev` with local Docker and pushes to `harbor.local.narwhal.internal/library/narwhal-portal`, because in-cluster Kaniko OOMs on small VM nodes while snapshotting `node_modules` (`skaffold.yaml` comment). Image tags are `dev-{USER}-{YYYYMMDD-HHMMSS}`.
- **Development image**: `Dockerfile.dev` uses the Debian-based `node:22-slim` (digest-pinned) because Skaffold file sync needs GNU tar, and runs `pnpm dev` as the `nextjs` user (UID 1001). Dependencies are installed only with `pnpm install --frozen-lockfile`; 1.2.0 removed the unused `bun.lock*` COPY pattern.
- **Skaffold file sync**: per the `sync.manual` rules, changes to `src/**/*.{ts,tsx,js,jsx,css}`, `public/**/*` and `next.config.ts` are copied into the container's `/app` without an image rebuild.
- **Port forwarding**: port 3000 of the `narwhal-portal` Service is forwarded to `localhost:3000`.
- **Exit and restore**: on Ctrl+C a trap re-applies the chart Deployment (pinned image) with the `argocd-controller` field manager to hand ownership back. After a forced stop run `bash scripts/dev-cluster.sh --restore`.

### ⚠️ Tip: Avoiding OOM on the First In-Cluster Kaniko Build

The default `skaffold run` build, the `debug` profile and `scripts/kaniko-build.sh` build with Kaniko inside the cluster. Right after a clean install the Harbor layer cache (`library/narwhal-portal-cache`) is empty, so the first build snapshots all of `node_modules` with a peak of roughly 3.5 to 3.9GB. On worker VMs (`WORKER_MEMORY` 8GB, 6GB before 2026-11-08) running the base workloads this can trigger a global OOM (`portal/docs/local-dev.md`).
- **Solution**: for the cache warm-up build only, empty one worker (e.g. `narwhal-worker-2`) with `kubectl drain`, temporarily add a `nodeSelector` and `tolerations` (`node.kubernetes.io/unschedulable`) to `build.cluster` in `skaffold.yaml`, and run `skaffold run`. Afterwards restore it with `git checkout skaffold.yaml` and `kubectl uncordon` the node. Once the cache is populated, later builds are incremental.

## Debugging Setup (Node Inspector)

To attach a debugger to running Server Components or API routes, use the `debug` profile.

```bash
pnpm run debug:skaffold     # = skaffold dev --profile=debug
```

The `debug` profile builds `Dockerfile.dev` in-cluster with Kaniko, runs a post-deploy hook that applies `kubectl -n devtools set env deployment/narwhal-portal NODE_OPTIONS=--inspect=127.0.0.1:9229`, and forwards ports `3000` and `9229` locally. It also deploys `deploy/.generated/skaffold-dev-portal.yaml`, so generate that first with `bash scripts/dev-cluster.sh --render-only`.
- **IntelliJ IDEA**: Go to [Run] → [Edit Configurations] → [+] → [Attach to Node.js/Chrome] and set Host `localhost`, Port `9229`.
- **VS Code**: add a `.vscode/launch.json` configuration with `"request": "attach"`, `"port": 9229` and `"address": "localhost"`.

## Manual Image Build Flow

Standard deployments use the image published to GHCR by a `portal/vX.Y.Z` tag and pinned in the GitOps chart. To try an unreleased change in the cluster without local Docker, use the Kaniko self-service path (`docs/common/developer-kaniko-builds.md`).

```bash
cd narwhal/portal

# Push source to the in-cluster Gitea → Kaniko Job build → push to Harbor
./scripts/kaniko-build.sh
# Result: harbor.local.narwhal.internal/library/narwhal-portal:<source-sha>
#         (or HARBOR_TAG=vX.Y.Z when given) + build-evidence/<HARBOR_TAG>.json
```

To deploy that image, change the image in `gitops/charts/narwhal-platform/templates/narwhal-portal-k8s.yaml` to `<tag>@sha256:<digest>` and push to Gitea (`scripts/gitops/push-to-gitea.sh`) so ArgoCD syncs it. Direct `kubectl` edits are reverted by ArgoCD selfHeal, and because ArgoCD only rolls out manifest diffs, use an immutable tag rather than `:latest`. With local Docker available, `make all` also builds and pushes `v<package.json version>` (`v1.2.0` for 1.2.0) and `latest` tags to Harbor.

- **Source clone image**: the `git-clone` init container of the Kaniko Job (`deploy/kaniko-build-job.yaml`) moved to `alpine/git:v2.56.1` (digest-pinned, was v2.54.0) in 1.2.0.
- **Pre-apply check**: `scripts/kaniko-build.sh` verifies that every external `FROM` image and every `COPY --from=<image>` in the `Dockerfile` is pinned by `@sha256:<64 hex>`, and does not apply the Job otherwise.
- **Harbor credential Secret**: since 1.2.0 `pnpm run harbor:setup` (`scripts/harbor-kaniko-setup.sh`) hands the Secret values to `kubectl` as a base64 manifest on stdin instead of `--from-literal` arguments.
