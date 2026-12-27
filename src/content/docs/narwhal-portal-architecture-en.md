---
title: Portal Architecture
description: Next.js 16 App Router structure, server-route platform API integration, Keycloak OIDC sessions, and the Valkey cache model.
project: Narwhal Portal
path: narwhal-portal/architecture
order: 1201
lastModified: 2026-12-27
---

# Portal Architecture

> Based on Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal repo portal/) · checked 2026-12-27

Narwhal Portal places Next.js server routes between the browser and the platform APIs. The portal reads and orchestrates those APIs; Kubernetes, Argo CD, the identity provider and the observability backends remain the systems of record.

## Technology Stack

Versions are taken from `portal/package.json`.

- **Framework**: Next.js `^16.5.2` (App Router, `output: "standalone"`), React `19.3.1`, TypeScript `^6.0.3`
- **Styling & components**: Tailwind CSS `4.3.5`, shadcn/ui (`base-nova` style, `@base-ui/react`), Lucide icons, React Flow and Recharts for visualization
- **State**: TanStack Query (server state), Zustand (client state)
- **Authentication**: `next-auth` `5.0.0-beta.32` with `@auth/core` `^0.41.3`, Keycloak OIDC
- **Cache & events**: Valkey (`ioredis`) for caching, the live event replay ring, pub/sub and the node tuning approval ledger
- **Platform integration**: server routes under `src/app/api/` call the Kubernetes API, Argo CD, Prometheus, Alertmanager, Loki, Keycloak, APISIX, Gitea, OpenBao and others through the shared HTTP client (`fetchWithPolicy`)
- **gRPC**: only for the Hubble Relay flow stream (`@grpc/grpc-js`, Cilium protos vendored under `protos/`)
- **Observability**: OpenTelemetry Node SDK (OTLP HTTP trace export)

<Mermaid chart={`flowchart TB
  BROWSER["Browser\nReact 19 UI"] -->|"HTTPS"| GW["APISIX Gateway\nportal.local.narwhal.internal"]
  GW --> NEXT["Next.js 16 server\nApp Router pages · API routes"]
  KEYCLOAK["Keycloak OIDC"] -.->|"identity · session"| NEXT
  NEXT -->|"fetchWithPolicy"| SRC["Platform APIs\nKubernetes · Argo CD · Prometheus · Loki\nAlertmanager · Gitea · APISIX · OpenBao"]
  NEXT -->|"gRPC stream"| HUBBLE["Hubble Relay"]
  NEXT <-->|"TLS · ACL user"| VALKEY["Valkey\ncache · event ring · pub/sub · approval ledger"]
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

v1.2.0 added an error-budget change-approval decision function (`src/lib/domain/change-approval.ts`), but it is domain logic only: no route, screen or approval ledger is wired to it yet.

## Outbound Call Policy

`fetchWithPolicy` enforces per-attempt timeouts (10 seconds by default, from 1.5-second status probes to 60-second Kubernetes batch queries). Only idempotent requests (`GET`, `HEAD`, `PUT`, `DELETE`, `OPTIONS`) are retried, on transient network errors and 429/502/503/504, up to 3 attempts with full-jitter exponential backoff; non-idempotent mutations, 401/403/500 and timeouts are never retried. URL query parameters and user credentials are stripped from error messages.

## Cache and Live Events

- Valkey cache keys are built from explicit dimensions in `src/lib/cache-keys.ts` (namespace, schema version, `cluster_id`, authorization scope), and a contract test checks that values differing by caller carry the matching dimension and that failed or partial provider responses are never cached. The one exception for partial responses is `domain:policies`, which caches them for 10 seconds with the partial detail stored in the entry.
- Live events keep a replay ring of the newest 1,000 events in Valkey and are delivered over pub/sub; the SSE route (`/api/events/stream`) resumes from `Last-Event-ID` or signals a `replay-gap`. When Valkey is down, a process-local ring keeps best-effort delivery going.
- The node tuning approval ledger (`src/lib/approval-ledger.ts`) does the opposite: it rejects without falling back to memory (fail closed). Ledger keys carry no TTL, but the portal Valkey is cache-only with no persistence, so a restart loses the consumption history.
