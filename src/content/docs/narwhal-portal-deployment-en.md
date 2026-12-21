---
title: "Portal Deployment & Security"
description: "Pinned GHCR image deployment for the Narwhal IDP Portal and clean-install secret and security hardening procedures"
project: "Narwhal Portal"
order: 203
lastModified: 2026-12-21
---

> Based on Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal repo portal/) · checked 2026-12-21

## Deployment Strategy

The portal is deployed by ArgoCD syncing a **pinned-tag image** that GitHub Actions publishes to GHCR. Pushing a `portal/vX.Y.Z` tag triggers `portal-docker-publish.yml`, which builds the `portal/` context on native runners per architecture (linux/amd64, linux/arm64), merges the results into a multi-arch image, publishes it to `ghcr.io/dasomel/narwhal-portal` as `:X.Y.Z`, `:X.Y`, `:X` and `:latest`, and attaches a Cosign signature and a CycloneDX SBOM attestation. The in-cluster Gitea → Kaniko → Harbor path is an optional developer tool.

<Mermaid chart={`flowchart LR
  SRC["narwhal repo<br/>portal/"]

  subgraph DEV["Optional Dev Path (Kaniko)"]
    GITEA["In-cluster Gitea"]
    KAN["Kaniko Job"]
    HAR["harbor.local.narwhal.internal"]
  end

  subgraph PROD["Production Path (GitOps)"]
    GHA["GitHub Actions<br/>portal/vX.Y.Z tag"]
    GHCR(["ghcr.io/dasomel/narwhal-portal<br/>(pinned tag)"])
    ARGO["ArgoCD GitOps"]
    DEPLOY(["devtools/narwhal-portal"])
  end

  SRC -.->|"kaniko-build.sh"| GITEA
  GITEA -.->|"Build"| KAN
  KAN -.->|"Push"| HAR

  SRC -->|"Tag push"| GHA
  GHA -->|"Build · Sign · SBOM"| GHCR
  GHCR -->|"Image Pull"| ARGO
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

- **Deployment image**: the GitOps chart of narwhal v1.6.0 (2026-12-21) (`gitops/charts/narwhal-platform/templates/narwhal-portal-k8s.yaml`) pins `ghcr.io/dasomel/narwhal-portal:1.2.0`. At the `portal/v1.2.0` tag commit the chart still pinned `1.1.43`; the pin bump to 1.2.0 shipped in narwhal v1.6.0. An upgrade is a commit that bumps this tag; `:latest` is not used because it produces no manifest diff, so ArgoCD would not redeploy.
- **No in-cluster build required**: the cluster install script (`scripts/cluster/15-narwhal-portal.sh`) builds nothing and only waits for the Deployment ArgoCD creates to become ready.
- **Base image pinning**: `portal/Dockerfile` pins `node:22-alpine` (Node 22.24.0, resolved 2026-12-19) by `@sha256:` digest, and `Dockerfile.dev` pins `node:22-slim` the same way. 1.2.0 removed the never-executed Bun install branch and the `oven/bun` base image from `portal/Dockerfile`, so dependency install is `pnpm install --frozen-lockfile` only. `scripts/kaniko-build.sh` checks the digest pins on the Job and the `Dockerfile` before applying.
- **Signature policy**: the Kyverno `verify-image-signatures` policy (a `policies.kyverno.io/v1` `ImageValidatingPolicy` since narwhal v1.6.0) checks the Cosign signature and CycloneDX SBOM attestation of `ghcr.io/dasomel/narwhal-portal`; it currently runs in Audit mode (logs, does not block).

## Secret Bootstrap (Clean Install)

In a cluster deployment, `scripts/cluster/13-2-narwhal-portal-bindings.sh` creates `narwhal-portal-secrets` and registers the Keycloak `narwhal-portal` and `narwhal-portal-admin` clients. For local development or manual setups, `.env.local` is initialized from `portal/` with a dedicated script.

```bash
cd narwhal/portal
bash scripts/bootstrap-secrets.sh
```

- **Auto-generated keys**: generated with `openssl rand` and written only when the key is absent:
  - `AUTH_SECRET`
  - `VALKEY_PASSWORD`
  - `LIVE_INGEST_SECRET`
- **Keys left as placeholders**: written as `REPLACE_ME__...` values for operators to issue and replace:
  - `OIDC_CLIENT_SECRET` (Keycloak OIDC client for portal login)
  - `KEYCLOAK_ADMIN_CLIENT_SECRET` (Keycloak Service Account client)
  - `OPENBAO_TOKEN` (local-only fallback token)
- **Keys you add yourself**: `ARGOCD_TOKEN`, `APISIX_API_KEY`, the development-only `K8S_SA_TOKEN` and others are not written by the script; add them following `portal/docs/security-clean-install.md`.

## Security Hardening and Operational Configuration

Key security settings per `portal/docs/security-clean-install.md` and the v1.2.0 code. A version in parentheses is the portal version that introduced the behavior.

### 1. Keycloak OIDC and API Authentication
- **OIDC client**: portal login uses the `narwhal-portal` client in realm `narwhal` (redirect `/api/auth/callback/keycloak`) with scopes `openid email profile groups`, and the `groups` claim exposes only the four roles `cluster-admin`, `developer`, `viewer` and `guest`.
- **Admin API integration (Service Account)**: Keycloak admin API calls such as listing users use the `client_credentials` grant of a Service Account client (`narwhal-portal-admin` in the cluster scripts). ROPC grants are not used, per the security audit.
- **AUTH_URL**: in production a missing or `http://` `AUTH_URL` makes `auth.ts` fail at load and `/api/health/ready` return 503 (v1.1.43).

### 2. Communication Encryption (Forced TLS & HTTPS)
- **Valkey (cache)**: in production the Valkey client initializes only when `VALKEY_TLS=true`, `VALKEY_URL` uses the `rediss://` scheme, and the `portal` ACL user (`VALKEY_USERNAME`) and `VALKEY_PASSWORD` are all valid. The bypass variable `VALKEY_INSECURE_PRODUCTION` is not supported.
- **OpenBao**: `OPENBAO_ADDR` must be `https://`; in production an `http://` address makes `/api/health/ready` return 503. Cluster deployments use `OPENBAO_AUTH_METHOD=kubernetes` with a projected SA token (audience `vault`, 1 hour) and inject no `OPENBAO_TOKEN`.
- **Cluster CA**: the CA bundle is mounted and trusted through `NODE_EXTRA_CA_CERTS=/etc/ssl/narwhal/ca.crt`; `NODE_TLS_REJECT_UNAUTHORIZED=0` is not used.

### 3. Resource Control and Principle of Least Privilege
- **ArgoCD project allowlist**: a comma-separated `ARGOCD_DEVELOPER_PROJECTS` (together with the projects of `role-filter.json` team mappings) limits which projects users with the `developer` role can Sync from the portal, and the target namespace must also be in the developer's scope. The Rollback API (`/api/catalog/[name]/rollback`) is `cluster-admin` only. `cluster-admin` may use every project; `viewer`/`guest` cannot Sync or Roll back.
- **Short-lived tokens (TokenRequest API)**: Kubernetes API calls use a projected token (`K8S_SA_TOKEN_FILE`) with `expirationSeconds: 3600` and audience `https://kubernetes.default.svc.cluster.local`; the portal caches the file for at most 60 seconds and re-reads it immediately on a 401. In production the `K8S_SA_TOKEN` environment variable is ignored and a missing file raises `K8sTokenError`. A token issued with `kubectl create token` is a development-only fallback.
- **Provider credential file rotation**: Keycloak admin, Gitea, ArgoCD and APISIX credentials are mounted from `narwhal-portal-secrets` read-only (`defaultMode 0440`) at `/var/run/secrets/narwhal-portal/providers`, with paths passed through `*_FILE` environment variables. A changed file is picked up on the next call, so rotation needs no pod restart (v1.1.43).
- **Tuning Job digest verification**: the privileged node-tuning Job image must be given as `TUNING_JOB_IMAGE=...@sha256:<64hex>`; a tag-only reference is rejected by the check in `k8s-job-runner.ts`.
- **Single-use tuning approvals (v1.2.0)**: each consumed `approvalId` is recorded in the Valkey approval ledger (`agent-approval-ledger:` keys, no TTL); when the ledger cannot be used, the Job is not run and the route answers 503 `approval-store-unavailable`. The portal Valkey has no persistence, so the consumption history is lost after a Valkey restart (#971), and an operator who prunes `agent-approval-ledger:*` keys makes the pruned approval ids usable again.
- **Team identifier validation (v1.2.0)**: the `team` value of `POST /api/namespaces` flows into a Gitea file path (`resources/tenants/<team>/<ns>.yaml`) and generated YAML, so a value that breaks the Kubernetes label-value rule is rejected with 400 `Invalid team name` for every role. `tenantPath()`/`tenantManifest()` also throw on an invalid team or namespace.

### 4. Checks When Upgrading to 1.2.0
- **ClusterRole**: the portal ClusterRole needs `get`, `list` and `watch` on the six `policies.kyverno.io` policy types (`validatingpolicies`, `mutatingpolicies`, `imagevalidatingpolicies` and their `namespaced*` forms) and `list` on `policyexceptions`. It ships in the GitOps chart (`narwhal-portal-k8s.yaml`); without it the CEL policy and exception reads show a read failure instead of an empty list.
- **Valkey**: node tuning apply now requires Valkey. The portal Valkey image in the narwhal v1.6.0 chart is `docker.io/valkey/valkey:9.2.2-alpine` (pinned by digest).
- **Image findings**: pnpm overrides raise `cross-spawn` (`^7.1.1`) and `ws` (`8.23.2`), and the `alpine/git` init image of the kaniko build Job moves to v2.56.1. The `tar` findings in the npm bundled with the base image are not claimed fixed (`docs/common/security-review-2026-12-18.md`).
