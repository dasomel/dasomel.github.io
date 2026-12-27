---
title: "Narwhal Portal"
description: "Operations and developer workbench for the Narwhal Kubernetes Internal Developer Platform"
github: "https://github.com/dasomel/narwhal/tree/main/portal"
tags: ["Kubernetes", "IDP", "Next.js", "React", "TypeScript", "Keycloak", "GitOps", "Platform Engineering"]
order: 7
type: "own"
featured: true
problem: "A Kubernetes IDP can expose dozens of independent dashboards while leaving platform-wide state, relationships, and operator workflows fragmented"
solution: "A unified Next.js portal that presents cluster, application, catalog, security, cost, governance, and onboarding workflows as one operational surface"
---

> Based on Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal repo portal/) · checked 2026-12-28

## Project Overview

**Narwhal Portal** is the management portal and developer workbench for the Narwhal Kubernetes Internal Developer Platform.

Narwhal provides the underlying GitOps, SSO, observability, storage, security, and platform services. The Portal provides the **day-2 operational surface** that makes those services understandable and usable as one platform.

The portal does not try to replace every upstream UI. Kubernetes, Argo CD, Keycloak, and other systems remain authoritative; the Portal aggregates platform signals and exposes them through platform-level concepts.

## Core Areas

| Area | Purpose |
|---|---|
| Dashboard | Cluster health, Argo CD applications, alerts, and overall platform status |
| Alerts | Firing alerts and a cluster-admin test alert |
| Onboarding | Getting-started workflow and kubeconfig issuance |
| Catalog / My Apps | Service catalog and per-user application view |
| Nodes | Node inventory and status |
| Cost | Namespace/workload cost visibility |
| Security / Compliance | Security posture, policies, RBAC, and audit-related information |
| Governance | Scorecards, DORA-related information, and platform maturity signals |
| Architecture | Workload readiness, service graph and infrastructure view |
| Templates / Tools | Developer-oriented platform utilities |
| Settings | Notification channels, users, routes, certificates, and policy settings |

## Position in Narwhal

<Mermaid chart={`flowchart TB
  IDP["Narwhal IDP\nKubernetes · GitOps · SSO · Observability · Storage · Security"]
  IDP -->|"platform APIs / cluster state"| PORTAL["Narwhal Portal\nNext.js + React"]
  PORTAL --> DASH["Dashboard"]
  PORTAL --> APPS["Catalog / My Apps"]
  PORTAL --> OPS["Nodes / Cost"]
  PORTAL --> SEC["Security / Governance"]
  PORTAL --> TOOLS["Architecture / Tools"]
  PORTAL -->|"day-2 experience"| USER["Developer / Operator"]`} />

## Technology Stack

Versions are taken from `portal/package.json` (v1.2.2).

- **Next.js `^16.5.2` / React `19.3.1`** — App Router application (`output: "standalone"`)
- **TypeScript `^6.0.3`** — typed frontend/API boundaries
- **Tailwind CSS `4.3.5` / shadcn/ui** — reusable admin UI (`@base-ui/react`, Lucide icons)
- **TanStack Query / Zustand** — server/client state
- **NextAuth `5.0.0-beta.32` + Keycloak OIDC** — authentication and sessions (`@auth/core` `^0.41.3`)
- **Valkey (`ioredis`)** — application cache, the live event replay ring and pub/sub, and the single-use ledger for node tuning approvals (a dedicated pub/sub client keeps long-lived subscriptions apart from the fail-fast cache client's short timeout/retry limits)
- **OpenBao** — secrets access in cluster deployments through Kubernetes auth with a projected SA token (`OPENBAO_AUTH_METHOD=kubernetes`)
- **Skaffold / Kaniko** — Kubernetes inner-loop development (local Docker build plus file sync) and in-cluster image builds
- **Vitest / Playwright** — unit/API regression tests (`vitest` `^4.1.12`) and browser E2E (`@playwright/test` `^1.66.0`). The E2E suite checks permission boundaries with a development-only mock login and does not prove Keycloak SSO itself (`portal/README.md`)
- **pnpm `10.27.0`** (pinned via `packageManager`)

## Current Status

**The `dasomel/narwhal-portal` repository is archived, and the portal code now lives in the [`portal/` directory of `dasomel/narwhal`](https://github.com/dasomel/narwhal/tree/main/portal)** (narwhal ADR-0001: the 415-commit history was imported with `git-filter-repo`, and the 27 open issues were transferred to narwhal #356-#382). Versions are tracked as `portal/vX.Y.Z` tags in the narwhal repository, and GitHub Releases are titled `Portal vX.Y.Z`. The container image name stays `ghcr.io/dasomel/narwhal-portal`.

The latest release is **Portal v1.2.2** (`portal/v1.2.2`, 2026-12-25). The first version cut from the monorepo is v1.1.0 (2026-10-15), and the last release of the old repository is v1.0.17 (2026-08-09).

- **v1.2.2 (2026-12-25)**: failed reads and built-in sample values are no longer shown as healthy, empty or zero (returning 503 or `unavailable`/`null`, and "Not available"/"Partly unknown" in node system audit); audit evidence API (`/api/governance/audit-evidence`) adds Loki tenant header (`X-Scope-OrgID: audit`), chunked reads, secret masking and truncation markers; catalog rollback control fix and automated-sync refusal explanation; multi-source Argo CD revision handling; `@opentelemetry/api` `~1.10.0` and OpenTelemetry `3.2.0` restore `OTEL_ENABLED=true` (deployment still sets `"false"`); Next.js `16.5.2` security update
- **v1.2.1 (2026-12-21)**: dependency bumps only, no source change (OpenTelemetry, shadcn 4.24.1, tailwind-merge and others). With `@opentelemetry/api` 1.9.1, `OTEL_ENABLED=true` would fail; the deployment sets `OTEL_ENABLED="false"`
- **v1.2.0 (2026-12-20)**: reads Kyverno 1.20 CEL policies (`policies.kyverno.io`), a Valkey ledger for node tuning approvals (rejected with 503 when Valkey is unavailable), team identifier validation on tenant creation, LimitRange-aware PVC expansion preflight, Next.js 16.5.1 and a Node 22.24.0 runtime base image
- **v1.1.43 (2026-12-06)**: added `GET /api/governance/audit-evidence` (cluster-admin only) serving Kubernetes audit evidence from Loki; Keycloak admin, Gitea, ArgoCD and APISIX credentials are read from mounted files and rotate without a pod restart; an ArgoCD outage now shows as a 503 or an `unavailable` state instead of an empty list, a zero count or "not found"; production startup fails closed on a missing or `http://` `AUTH_URL`
- **v1.1.0 (2026-10-15)**: first version cut from the monorepo. Production now requires authenticated Valkey TLS, OpenBao auth mode must be explicit, and write routes distinguish rejected, credential and outcome-unknown results so provider failures are no longer reported as healthy

The GitOps chart at the `portal/v1.2.2` tag pins the portal image to `1.2.1` (pinning `1.2.2` is a separate deployment change).

## Deployment Model

The production portal is served inside the Narwhal cluster at `https://portal.local.narwhal.internal` through the APISIX gateway. Deployment uses the image published to GHCR by a `portal/vX.Y.Z` tag, referenced by a pinned tag in the GitOps chart and synced by ArgoCD.

A local development loop is available with:

```bash
git clone https://github.com/dasomel/narwhal.git
cd narwhal/portal
pnpm install
bash scripts/bootstrap-secrets.sh   # creates .env.local
pnpm dev
```

For in-cluster HMR development run `make dev-cluster` (Skaffold). The Gitea → Kaniko → Harbor path, which builds inside the cluster without a local Docker daemon, remains an optional developer tool.

## Design Principles

### Preserve authoritative sources

Argo CD, Kubernetes, Keycloak, and other platform services keep ownership of their resources. The Portal is a user-facing integration layer, not a competing source of truth.

### Use platform domains

Users should not need to understand every upstream product to answer platform questions. Concepts such as Application, Service, Catalog, Security, and Governance create a consistent IDP vocabulary.

### Expose operational boundaries

GitOps ownership, policy violations, authentication state, certificate state, and failure conditions should be visible in the UI rather than hidden behind an upstream product boundary.

### Connect Day-0 and Day-2

Onboarding, Catalog, Templates, Tools, and operational dashboards are part of the same workbench so the portal spans from initial access to ongoing operations.

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [Portal Overview](/oss/en/narwhal-portal/overview) | Role and user scenarios |
| Architecture | [Portal Architecture](/oss/en/narwhal-portal/architecture) | Application/data flow |
| Getting Started | [Development Setup](/oss/en/narwhal-portal/getting-started) | pnpm, environment, Skaffold |
| Operations | [Deployment & Operations](/oss/en/narwhal-portal/operations) | Build, deployment, health |
| ADR | [Architecture Decision Records](/oss/en/narwhal-portal/adr) | Technical decisions and trade-offs |

## Project Relationship

<Mermaid chart={`flowchart TB
  READY["kube-ready-box"] --> CLUSTER["Narwhal Cluster"]
  CLUSTER --> PLATFORM["GitOps · SSO · Observability · Storage · Security"]
  CLUSTER --> PORTAL["Narwhal Portal"]
  PORTAL --> UX["Developer / Operator UX"]`} />
