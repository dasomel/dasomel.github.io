---
title: Feature Guide by Screen
description: Menu layout and per-screen features of Narwhal Portal v1.2.2 (live feed, platform status, alerts, catalog, governance, security, compliance, node tuning, settings tabs) and which roles reach them.
project: Narwhal Portal
path: narwhal-portal/features
order: 1208
lastModified: 2026-12-28
---

# Feature Guide by Screen

> Based on Narwhal Portal portal/v1.2.2 (2026-12-25, narwhal repo portal/) · checked 2026-12-28

Screens live under `portal/src/app/(dashboard)/`, and `src/components/shell/navigation.ts` defines the menu. The role gates of the APIs each screen calls are listed in "API Reference".

## Menu and roles

| Group | Menu | Path | Visible to |
|---|---|---|---|
| Overview | Home (dashboard) | `/` | cluster-admin, developer, viewer |
| Overview | Platform status | `/status` | every role (including guest) |
| Overview | Alerts | `/alerts` | cluster-admin |
| Overview | Live | `/live` | every role (including guest) |
| Delivery | My apps | `/my-apps` | developer, cluster-admin |
| Delivery | Service catalog | `/catalog` | cluster-admin, developer, viewer |
| Delivery | Architecture | `/architecture` | cluster-admin, developer, viewer |
| Delivery | Tools | `/tools` | cluster-admin, developer, viewer |
| Governance | Governance | `/governance` | cluster-admin, developer, viewer |
| Governance | Cost | `/cost` | cluster-admin, developer, viewer |
| Governance | Security | `/security` | cluster-admin |
| Governance | Compliance | `/compliance` | cluster-admin |
| Get started | Onboarding | `/onboarding` | cluster-admin, developer, viewer |
| Get started | Settings | `/settings` | cluster-admin |

Screens outside the menu are `/templates` (scaffolding templates), `/me/permissions` (my permissions), detail screens (`/catalog/[name]`, `/nodes/[name]`, `/security/image/[image]`, paths under `/compliance/...`) and `/access-denied`. Server-rendered pages check the session and effective scope before reading data and send users without scope to `/access-denied`.

## Common UI

- **Command palette**: opens with `Ctrl+K` (`Cmd+K` on macOS) and searches pages, platform tools (ArgoCD, Gitea, Harbor, Grafana, Prometheus, Headlamp, OpenBao) and services.
- **Language**: Korean and English, stored in the `locale` cookie. The default is `ko`.
- **Theme**: light or dark, stored in the `narwhal-theme` cookie. The default is light.

## Overview

- **Dashboard (`/`)**: a top summary (hero), cluster and node metric charts, the ArgoCD application table, an alerts widget, and the activity feed and event timeline. A silence can be created directly from the alerts widget and the activity feed.
- **Platform status (`/status`)**: status per cluster component and the user-facing impact when a component goes down (a static impact map). Guests can see it. What could not be read is reported as not checked rather than healthy or zero (the home, My Apps, architecture and node pages do the same).
- **Live feed (`/live`)**: shows events in real time over SSE (`/api/events/stream`). Filters are all, alerts, deploys, syncs and critical; `?filter=incidents` is read as critical. If an HTTP error closes the stream, it reconnects after 30 seconds. It shows the connection state (connecting, live, reconnecting, disconnected) and, after a reconnect, resumes from `Last-Event-ID`. Event sources are the Kubernetes Events informer the portal process starts, the portal's own change operations, and external events arriving through `/api/events/ingest`.
- **Alerts (`/alerts`)**: firing Alertmanager alerts, including silenced/inhibited ones, refreshed every 30 seconds. The severity filter is applied in the browser. A missing or malformed Alertmanager response is shown as degraded, not as "no alerts".

### Silences

- The default duration is 60 minutes; the maximum is `ALERT_SILENCE_MAX_HOURS` (default 24 hours).
- `cluster-admin` may create a global silence without a namespace matcher. Other roles may only use exact, positive `namespace` matchers for namespaces in their scope; regex or negative matchers and namespace-less silences are 403.
- A regex matcher that matches every value (catch-all) is rejected on create regardless of role.
- API requests that send an `Idempotency-Key` header have retries with the same key merged into one. The Silence buttons in the UI do not send that header.

## Delivery

- **My apps (`/my-apps`)**: ArgoCD applications in my team's scope and the resolved namespace list.
- **Service catalog (`/catalog`, `/catalog/[name]`)**: the service list filtered to the caller's scope, and a detail screen with tabs overview, quality (scorecard), dependencies, cost and logs (pod log viewer). Sync is run by cluster-admin and by developers with an allowed project and an owned namespace; Rollback is run by cluster-admin. Both re-read the app and check `operationState.phase` before showing a result, to separate "ArgoCD accepted the request" from "reconciliation finished". For apps with automated sync (`spec.syncPolicy.automated` enabled), the revision selector and Rollback button are disabled with a Git-revert explanation; multi-source apps display their `revisions` list.
- **Architecture (`/architecture`)**: workload readiness, the infrastructure view and the service map. `SERVICE_GRAPH_SOURCE` picks the graph source (`istio` by default, `istio-tcp`, `hubble`, `both`), and cluster-admins can watch a live stream of Hubble Relay flows aggregated every 2 seconds. When Prometheus does not answer, an empty graph with a notice is returned.
- **Tools (`/tools`)**: platform tool cards chosen by role and Keycloak group attributes, with a reachability check for each tool endpoint.
- **Templates (`/templates`)**: forms for three templates: `nextjs-web` (Next.js Web App), `api-service` (REST API Service, `go`/`node`, optional PostgreSQL) and `cronjob` (CronJob Worker). At v1.2.2 a create request accepts only `mode: "preview"` and returns just a preview of the Gitea repository, ArgoCD app and namespace that would be created.

### Namespace requests (API only)

`POST /api/namespaces` (cluster-admin, developer) does not create a namespace; it opens a tenant namespace pull request in the GitOps repository (Gitea). The name must be a DNS label starting with `dev-`, and the server settles the owner team from the requester's teams (`cluster-admin` may name a `team` directly). A team name that does not follow the Kubernetes label-value rule (at most 63 characters, alphanumeric at both ends, `_` and `-` inside) is 400 `Invalid team name` for every role. An already open request is 409; missing Gitea credentials are 503. The namespace appears after the merge, which is a person's decision. The request form component exists in the repository but is not wired into any v1.2.2 screen.

## Governance and cost

- **Governance (`/governance`)** tabs:
  - **Scorecard**: quality rule evaluation per ArgoCD application with Gold/Silver/Bronze/None tiers. Rules come from the ConfigMap `devtools/narwhal-scorecard-rules`, and the response counts services with a rule whose source (ArgoCD/Kubernetes) could not be read. It flags an app whose ArgoCD project and actual destination namespace are owned by different teams.
  - **DORA**: average deploy frequency over the last 7 days, lead time (GitOps repository commit to ArgoCD sync), change failure rate and MTTR (time to resolve alert episodes). Older history without outcome evidence is counted as Unknown, not as success, and multi-source app deployments are counted with their revisions (without commit lookup or lead time).
  - **Resources**: usage against node capacity for admins and against the sum of requests in visible namespaces for other roles, with different captions on screen. Pod counts and percentages that were not measured show a dash.
  - **Distribution** (cluster-admin): pod concentration per node and recommendations. Static pods and DaemonSets are excluded.
  - **RBAC** (cluster-admin): binding risk classification.
  - **Audit (Events)** (cluster-admin): shows Kubernetes Events as operational signals. The kube-apiserver audit log stored in Loki (`/api/governance/audit-evidence`) is kept apart as a different kind of evidence, in a separate API that this tab does not show.
  - **Traces**: Tempo TraceQL queries. Non-admins see only matched span data; root-span and whole-trace fields are not read.
- **Cost (`/cost`)**: cost by cluster, namespace and service, plus a 30-day cluster trend. The cost tab of a catalog service shows its 7-day trend and top 5 pods. Prices come from the `COST_*` environment variables and the values shown are estimates (showback).

## Security and compliance (cluster-admin)

- **Security (`/security`)**: a vulnerabilities tab (Trivy Operator reports, severity distribution, per-image detail at `/security/image/[image]`) and a runtime tab (Falco events, read from what falcosidekick stores in Loki under tenant `fake` as JSON). The Trivy DB status card shows the last sync time and age in days, never triggers an update, claims no DB freshness without a report, and shows unread counts as unavailable/`unknown` instead of zero.
- **Compliance (`/compliance`)** tabs:
  - **Frameworks**: based on Trivy `ClusterComplianceReport` (for example `k8s-cis-1.23`). CIS items also use the kube-bench result ConfigMaps in the `security-system` namespace (`narwhal.io/compliance-tool=kube-bench`), and results older than 26 hours fail as stale.
  - **KISA**: a KISA security control checklist. It reads cluster objects (Kyverno policy readiness and match with the reviewed baseline, read from both the Kyverno 1.20 `policies.kyverno.io` CEL policies and the `kyverno.io` policies of older clusters; PSA labels, Alertmanager external receivers, Falco running, Trivy CVEs and more) and shows a not-evaluated reason when it cannot read them.
  - **Config Audit / RBAC / Infra**: Trivy Operator ConfigAudit, RBAC Assessment and node Infra Assessment reports. Items that are unavoidable in the platform design (static pods, CNI, mesh, built-in roles and so on) are shown separately as "accepted" with a reason and excluded from the actionable counts.

## Node detail and tuning Auto-Fix

`/nodes/[name]` has the tabs overview, telemetry (metric charts) and audit. The overview workload table reflects each pod's phase, Ready condition and termination state, and the audit tab compares recommended settings such as kernel parameters with current values, showing unreadable items as "Not available" (summary "Partly unknown") instead of built-in sample values. The v1.2.2 audit tab offers no auto-apply buttons (the rows that carried them were sample data); the approval and apply API below (cluster-admin) is unchanged.

1. The caller invokes `POST /api/nodes/[name]/tuning/approval` with the selected items. The server validates them against the allowlist, resolves the target and arguments itself, and issues an invocation digest and a one-time approval (valid 2 minutes). Control-plane nodes are refused.
2. When the user reviews the resolved invocation and approves, `POST /api/nodes/[name]/tuning/apply` recomputes the digest on the server, checks actor, expiry and replay, and then runs a privileged Job. The Job image must be pinned by digest in `TUNING_JOB_IMAGE`.
3. Allowed item kinds are `kernel-param` (sysctl, persisted under `/etc/sysctl.d/`), `kernel-module` (`br_netfilter`, `overlay`, the `ip_vs` family, `nf_conntrack`), `ulimit`, `package`, `swap-off`, `service-enable`, `ethtool` and `tuning-script`. A call with `dryRun: true` returns only the planned script without consuming an approval.
4. A consumed approval is recorded in a Valkey ledger (`agent-approval-ledger:*`, no TTL) as `reserved` then `executed`/`failed`, and a second execution of the same approval is refused. When Valkey cannot be used, no Job runs and the answer is 503 `approval-store-unavailable`. The portal Valkey has no persistence, so single use holds only until Valkey restarts.

## Onboarding

- **kubeconfig download**: downloads `kubeconfig-narwhal-<user>.yaml`. The user entry uses the `kubectl oidc-login` exec plugin (client `KEYCLOAK_K8S_CLIENT_ID`, issuer `KEYCLOAK_K8S_ISSUER`), so kubectl fetches tokens itself.
- **Install guide**: kubelogin is pinned to `v1.28.1`; the Linux instructions verify the sha256 against the upstream `checksums.txt` before installing, and macOS uses Homebrew.
- **Platform architecture**: a diagram of components and their current status across the access, gateway and identity, delivery and visualization, observability and secrets, and Kubernetes layers.

## Settings (cluster-admin)

| Tab | Features |
|---|---|
| Notification channels | Turns Slack (webhook) and email (SMTP) channels on or off and takes their values. Stored values are never sent back to the screen; only whether each is set. Updates the GitOps-created Secret and AlertmanagerConfig `monitoring/narwhal-notification-channels` with resourceVersion preconditions and never creates or deletes them. The test alert button confirms only Alertmanager ingestion |
| Routes | APISIX routes and enable/disable |
| Users | Keycloak users (last login from the latest `LOGIN` event, otherwise the session start; cached up to 60 seconds), user creation, enable/disable |
| Groups | Add and remove group members, edit group attributes |
| Certificates | cert-manager Certificates and a renewal trigger |
| Policies | Kyverno policies (`ValidatingPolicy`, `MutatingPolicy`, `ImageValidatingPolicy` and their namespaced forms, plus legacy `ClusterPolicy`/`Policy`) |
| Effective permissions | Resolved group → role → team → namespace → project chain |
| OSS updates | Compares declared versions of platform OSS components (snapshot of the repository's `VERSIONS.md`), running versions (ArgoCD, Trivy) and the latest upstream version (only with `OSS_UPDATES_UPSTREAM=true`). An upgrade request only generates issue text (including a 7-day cooling check item); a person files the issue and the upgrade PR. A release the upstream knows to be younger than 7 days is refused with 409, and the same component and target cannot be requested again for 14 days |
