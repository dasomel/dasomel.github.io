---
title: Portal Architecture
description: Next.js 16 App Router structure, server-route platform API integration, Keycloak OIDC sessions, and the Valkey cache model.
project: Narwhal Portal
path: narwhal-portal/architecture
order: 1201
lastModified: 2026-12-21
---

# Portal Architecture

> Based on Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal repo portal/) · checked 2026-12-21

Narwhal Portal places Next.js server routes between the browser and the platform APIs. The portal reads and orchestrates those APIs; Kubernetes, Argo CD, the identity provider and the observability backends remain the systems of record.

## Technology Stack

Versions are taken from `portal/package.json`.

- **Framework**: Next.js `^16.5.1` (App Router, `output: "standalone"`), React `19.3.1`, TypeScript `^6.0.3`
- **Styling & components**: Tailwind CSS `4.3.5`, shadcn/ui (`base-nova` style, `@base-ui/react`), Lucide icons, React Flow and Recharts for visualization
- **State**: TanStack Query (server state), Zustand (client state)
- **Authentication**: `next-auth` `5.0.0-beta.32` with `@auth/core` `^0.41.3`, Keycloak OIDC
- **Cache & events**: Valkey (`ioredis`) for caching, the live event replay ring, pub/sub and the node tuning approval ledger (1.2.0)
- **Platform integration**: server routes under `src/app/api/` call the Kubernetes API, Argo CD, Prometheus, Alertmanager, Loki, Keycloak, APISIX, Gitea, OpenBao and others through the shared HTTP client (`fetchWithPolicy`)
- **gRPC**: only for the Hubble Relay flow stream (`@grpc/grpc-js`, Cilium protos vendored under `protos/`)
- **Observability**: OpenTelemetry Node SDK (OTLP HTTP trace export)

<Mermaid chart={`flowchart TB
  BROWSER["Browser\nReact 19 UI"] -->|"HTTPS"| GW["APISIX Gateway\nportal.local.narwhal.internal"]
  GW --> NEXT["Next.js 16 server\nApp Router pages · API routes"]
  KEYCLOAK["Keycloak OIDC"] -.->|"identity · session"| NEXT
  NEXT -->|"fetchWithPolicy"| SRC["Platform APIs\nKubernetes · Argo CD · Prometheus · Loki\nAlertmanager · Gitea · APISIX · OpenBao"]
  NEXT -->|"gRPC stream"| HUBBLE["Hubble Relay"]
  NEXT <-->|"TLS · ACL user"| VALKEY["Valkey\ncache · event ring · pub/sub\napproval ledger"]
  NARWHAL["Narwhal GitOps\nArgo CD"] -.->|"deploys"| NEXT`} />

The **Browser–Next.js boundary owns the user session**, and the **Next.js–platform API boundary is the server-only integration point**. Browser code never receives Kubernetes service-account credentials, and runtime configuration is injected through deployment resources rather than bundled into the UI. Keycloak is the identity plane that establishes who the user is, not part of the data path; authorization is still checked at the called service.

## Application Layers

| Layer | Location | Responsibility |
|---|---|---|
| Routes and layouts | `src/app/` | Dashboard navigation, login and server-rendered pages |
| API boundary | `src/app/api/` | Health, cluster, catalog, templates, scorecards, cost, security and telemetry endpoints |
| UI composition | `src/components/` | Reusable visual and domain components |
| Client state | `src/hooks/`, `src/lib/` | Fetching, normalization, auth helpers and domain clients |
| Contracts | `src/types/`, `protos/` | TypeScript types and flow/observer/relay integration contracts |
| Runtime packaging | `deploy/`, `config/` | Container deployment and environment-specific configuration |

## Outbound Call Policy

`fetchWithPolicy` enforces per-attempt timeouts (10 seconds by default, from 2-second cluster probes to 60-second Kubernetes batch queries). Only idempotent requests (`GET`, `HEAD`, `PUT`, `DELETE`, `OPTIONS`) are retried, on transient network errors and 429/502/503/504, up to 3 attempts with full-jitter exponential backoff; non-idempotent mutations, 401/403/500 and timeouts are never retried. URL query parameters and user credentials are stripped from error messages.

## Cache and Live Events

- Valkey cache keys are built from explicit dimensions in `src/lib/cache-keys.ts` (namespace, schema version, `cluster_id`, authorization scope), and a contract test checks that values differing by caller carry the matching dimension and that failed or partial provider responses are never cached.
- Live events keep a replay ring of the newest 1,000 events in Valkey and are delivered over pub/sub; the SSE route (`/api/events/stream`) resumes from `Last-Event-ID` or signals a `replay-gap`. When Valkey is down, a process-local ring keeps best-effort delivery going.

## Approval Ledger (1.2.0)

`src/lib/approval-ledger.ts` records single use of node tuning approvals in Valkey. Unlike the cache and live events, this path never falls back to process memory when Valkey fails (fail-closed).

- The key is `agent-approval-ledger:<approvalId>` and has no TTL. One atomic Lua script records `reserved`, and the entry moves to `executed` or `failed` when the job ends.
- An `approvalId` that is already recorded cannot be consumed again, whatever its state. The same invocation digest is rejected as a replay, a different digest as a mismatch. A job timeout or an exception mid-run records no outcome and leaves the entry `reserved` (consumed, outcome unknown), so a retry needs a new approval.
- A Valkey error, timeout or lost response is `store-unavailable`; the apply route then does not run the job and answers 503. Development behaves the same.
- The portal Valkey is cache-only with no persistence, so a Valkey restart clears the ledger. Single use holds only within one Valkey lifetime; consumption history that survives restarts is still open as #971.

## Domain Decision Functions (`src/lib/domain/`)

`src/lib/domain/` holds pure decision functions kept apart from the routes. What changed in 1.2.0:

- **`change-approval.ts` (new)**: `evaluateChangeApproval(input, now, policy)` takes an SLO evaluation result, multi-window burn rates, a service tier (`critical`/`standard`/`low`) and a change risk (`low`/`medium`/`high`) and returns one of `allow`, `require-approval` or `freeze` with a `ruleId`, reasons and sha256 evidence. Invalid input or a `no-data`/`stale` SLO never throws and yields `require-approval`. The default thresholds (page 14.4x 1h/5m and 6x 6h/30m, ticket 1x 3d/6h) are the Google SRE Workbook 99.9% SLO example. In 1.2.0 it is not wired to any route, UI, Prometheus feed or the approval ledger.
- **`storage.ts`**: `evaluatePvcExpansion` accepts the optional inputs `limitRangeMaxBytes`/`limitRangeMinBytes` and applies the LimitRange upper and lower bounds.
- **`policy-evidence.ts`**: Kyverno policy report counts include the `KyvernoValidatingPolicy`, `KyvernoImageValidatingPolicy` and `KyvernoMutatingPolicy` sources. `src/lib/kyverno-cel.ts` projects CEL policy objects into the legacy `kyverno.io` shape so the policy views and KISA checks read them with the same code.
