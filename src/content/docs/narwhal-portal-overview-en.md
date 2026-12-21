---
title: Portal Overview
description: Narwhal Portal design principles, feature scope, and its place in the narwhal monorepo.
project: Narwhal Portal
path: narwhal-portal/overview
order: 1200
lastModified: 2026-12-21
---

# Portal Overview

> Based on Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal repo portal/) · checked 2026-12-21

**Narwhal Portal** is the management portal operators and developers use to see the cluster, delivery, security, cost and observability data of a Narwhal Kubernetes IDP through one domain-oriented UI. It is served in-cluster at `https://portal.local.narwhal.internal` through the APISIX gateway.

Since 2026-10-15 the portal code no longer lives in a separate repository but in the [`portal/` directory of the narwhal repository](https://github.com/dasomel/narwhal/tree/main/portal) (narwhal ADR-0001). Versions are tagged `portal/vX.Y.Z`, and the container image keeps the name `ghcr.io/dasomel/narwhal-portal`.

## Core Value

1. **One operational surface**: the state of the components Narwhal integrates (Kubernetes, Argo CD, Keycloak, the observability stack and more) is visible in one place instead of across separate dashboards.
2. **Source systems stay authoritative**: Kubernetes, Argo CD, the identity provider and observability backends remain the systems of record; the portal reads and orchestrates them and normalizes the result into domain models. Correlated data with uncertain relationships is labeled as such rather than presented as fact.
3. **Explicit trust boundaries**: browser code never receives Kubernetes service-account credentials, and cluster and platform API integration happens only in server routes. OIDC establishes user identity; authorization is still checked at the called service.
4. **Failures are not reported as healthy**: when an upstream cannot be read, the portal returns an `unavailable` state with a reason instead of an empty list or a zero count (for example a 503 or a `dependency` field during an Argo CD outage, portal v1.1.43 CHANGELOG). The 1.2.0 node tuning approval ledger follows the same rule: when Valkey cannot be used it does not let the approval through and answers 503 `approval-store-unavailable`.

## Core Feature Modules

- **Dashboard**: cluster health, Argo CD application status, alert summary
- **Status / Live**: platform component status and outage impact, and an SSE live event feed (guests included)
- **Alerts**: firing alerts and cluster-admin notification channel settings
- **Onboarding**: kubeconfig issuance and getting-started guide
- **Catalog / My Apps**: deployed service catalog and per-user application view
- **Nodes / Cost**: node inventory and status, namespace cost visibility
- **Compliance / Security / Governance**: policy (Kyverno 1.20 `policies.kyverno.io` CEL policies and the legacy `kyverno.io` policies), RBAC, audit, vulnerabilities (Trivy reports), Scorecard and DORA metrics
- **Architecture**: workload readiness, service graph and infrastructure view
- **Templates / Tools**: scaffolding templates and platform tool entry points
- **Settings**: tabs for notification channels, routes, users, groups, certificates, policies, effective permissions and OSS updates
- **Node tuning Auto-Fix**: applies node audit items through a privileged Job after a server-issued one-time approval (cluster-admin). Since 1.2.0 single use of the approval is checked against a Valkey approval ledger
- **My permissions**: a read-only screen showing my role, teams, namespaces and ArgoCD projects

Roles come from four values of the Keycloak `groups` claim: `cluster-admin`, `developer`, `viewer` and `guest`. The Argo CD projects a `developer` may Sync are limited by `ARGOCD_DEVELOPER_PROJECTS` and team mappings, and only `cluster-admin` may Roll back. What a non-admin may see is set by `config/role-filter.json` team mappings and the `narwhal.io/team` namespace label; with neither, access is denied.

Per-screen features are in "Feature Guide by Screen", the permission model in "Access Control & Multi-Cluster", and endpoints and settings in "API Reference" and "Configuration Reference".
