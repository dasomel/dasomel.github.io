---
title: Architecture Decision Records
description: Decision records on the monorepo consolidation, the Skaffold-based in-cluster development workflow, and the Cost Insights cost basis.
project: Narwhal Portal
path: narwhal-portal/adr
order: 1204
lastModified: 2026-12-21
---

# Architecture Decision Records

> Based on Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal repo portal/) · checked 2026-12-22

Architecture decision records (ADRs) relevant to Narwhal Portal. Repository-wide ADRs live in the narwhal repository under `docs/adr/`, and portal-internal ADRs under `portal/docs/`.

## narwhal ADR-0001: Consolidate narwhal-portal into the narwhal monorepo
- **Status**: Accepted (2026-10-15, import merged in PR #347)
- **Location**: `docs/adr/0001-consolidate-narwhal-portal-into-monorepo.md`
- **Context**: the portal was effectively Narwhal's UI: it reads 53 of the 57 environment variables narwhal injects into its Deployment, and 40 of its 64 issues derive from narwhal issues. The image pin between the two repositories went stale, so a portal change and the cluster change it needed could not land atomically.
- **Decision**: import the portal into `portal/` with its 415-commit history preserved via `git-filter-repo` (D-MONO-1); seam checks read the in-repo `portal/` tree (D-MONO-2); CI is split into `portal-*.yml` workflows with an always-running `Portal gate` job (D-MONO-3). The image name stays `ghcr.io/dasomel/narwhal-portal`, only the Git tag changes to `portal/vX.Y.Z`, and the portal still releases independently of the cluster (D-MONO-4).
- **Consequences**: a portal change and the cluster change it needs (env, RBAC, routes, Valkey) are reviewed in one PR. The 27 open portal issues moved to narwhal #356-#382, and `dasomel/narwhal-portal` was archived, not deleted.

## Portal ADR-001: Skaffold-based in-cluster development workflow
- **Status**: Accepted (2026-04-22). The dev TLS strategy (`NODE_TLS_REJECT_UNAUTHORIZED=0`) was superseded by trusting the cluster CA through `NODE_EXTRA_CA_CERTS`.
- **Location**: `portal/docs/adr-skaffold-dev-workflow.md`
- **Decision**: because the portal depends on 6 to 8 in-cluster services, develop it running inside the cluster with a Skaffold + Kaniko workflow, using Skaffold file sync and Next.js HMR to shorten the loop. Image tags are unique per build as `dev-{USER}-{YYYYMMDD-HHMMSS}`. Tilt, DevSpace and a dedicated dev namespace were considered and rejected.
- **Impact**: the ADR records code changes landing through file sync and HMR within 2 to 3 seconds; when an image build is needed, the first build takes 5 to 10 minutes and later ones 1 to 2 minutes with the layer cache.
- **Drift from the current implementation**: the `dev` profile of `skaffold dev` now builds with local Docker and pushes to Harbor because Kaniko OOMs on small VM nodes (`skaffold.yaml`), and ArgoCD coexistence uses the `narwhal-portal-dev` field manager with argocd-cm `managedFieldsManagers` instead of ignoreDifferences in `gitops/apps/idp-portal.yaml` (`portal/docs/LIVE-DEV-container-reload.md`).

## Portal ADR: Cost Insights cost basis — on-premises actual cost
- **Status**: Draft (awaiting review, 2026-06-12)
- **Location**: `portal/docs/adr-cost-basis.md`
- **Context**: the Cost Insights default rates (`COST_CPU_HOURLY=0.04`, `COST_MEM_GB_HOURLY=0.005`, `COST_STORAGE_GB_HOURLY=0.0001`) were placeholders with no derivation.
- **Proposal**: define cost display as showback for awareness and comparison, not chargeback, and derive the monthly cost from hardware and storage depreciation (36-month straight line) plus power. The cluster's share of a shared host is set by an allocation ratio β, with CPU and memory weighted 0.65 : 0.35, a 730-hour monthly factor, and KRW as the currency.

## narwhal ADR-0002: Agent execution evidence chain (relation to portal 1.2.0)
- **Status**: Proposed (2026-10-17)
- **Location**: `docs/adr/0002-agent-execution-evidence-chain.md`
- **Content**: a design that records the intent and result of agent tool executions in a signed hash chain. An execution with an intent but no result is reported as "consumed, outcome unknown", and D-EV-8 requires a grant to be spent only once, also across restarts.
- **Relation to portal 1.2.0**: the ADR itself is not a portal decision, but the 1.2.0 node tuning approval ledger (`src/lib/approval-ledger.ts`) follows its semantics. An approval whose outcome is unknown after a job timeout or an exception mid-run stays `reserved` (consumed, outcome unknown) and cannot be used again. The portal Valkey has no persistence, so the consumption history is lost on restart and D-EV-8 is not yet met; a ledger-only persistent store or HMAC-signed grants are deferred to #971. The related `domain/agent-invocation.ts` is still not wired to any route in 1.2.0.
