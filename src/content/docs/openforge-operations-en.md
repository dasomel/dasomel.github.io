---
title: Operations Guide
description: Health-check and observability contracts, configuration and secret separation, backup/restore validation, operational lessons, and L3 runtime evidence.
project: OpenForge
path: openforge/operations
order: 1006
lastModified: 2026-12-11
---

# Operations Guide

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Projects built on OpenForge document and verify operations after deployment, not only how to build. This page collects the operational contracts found in the repository's templates and standards.

## 1. Health Checks and Observability (`templates/observability/otel-baseline.yml`)

- Expose liveness (`/healthz`) and readiness (`/readyz`) separately.
- Emit structured logs with timestamp, level, service, version, and correlation/trace ID where available.
- Expose application metrics appropriate to the workload.
- Propagate W3C Trace Context when distributed tracing is enabled.
- Document telemetry endpoints and required credentials.
- Keep secrets and personal data out of logs.

## 2. Configuration and Identity

- Keep environment-specific configuration explicit, commit only safe examples such as `.env.example`, and fail clearly when required configuration is missing.
- OIDC/SSO integration (`templates/identity/oidc-sso.md`) never hard-codes client secrets; validates issuer, audience, signature, expiry, nonce/state, and redirect URI; keeps authentication and authorization policy distinct; and documents logout/session invalidation behavior.
- Credentials and identity separation follow the [Secrets & Machine Identity standard](/oss/en/openforge/standards/secrets-identity).

## 3. Backup and Restore Validation (`templates/backup/restore-runbook.md`)

Backups capture a consistent snapshot or application-aware dump, record source version and timestamp, are encrypted and stored outside the primary failure domain, are integrity-checked, and keep at least one last-known-good copy. Restores are validated with this flow:

```text
backup
  ↓
restore into isolated environment
  ↓
application startup
  ↓
health checks
  ↓
data consistency checks
  ↓
smoke/E2E test
```

Recovery evidence records the backup identifier, restore duration, RPO/RTO achieved, integrity check, and application validation.

## 4. Runtime Evidence (L3)

`openforge assess --runtime` uses read-only `kubectl get` calls to evaluate node and workload availability, probes and resource policy, PDB and NetworkPolicy coverage, RBAC and Pod security risks, deprecated API usage, PVC binding, cert-manager certificate expiry, Velero backup/restore freshness, Prometheus and Alertmanager health, Argo CD/Flux sync, and more. When an API is absent or access is denied, the rule is recorded as `SKIP` instead of lowering the score arbitrarily. See the [Maturity Assessment CLI](/oss/en/openforge/assessment) for the rules.

## 5. Recording Operational Lessons

When an operational failure or unexpected integration behavior teaches a reusable lesson, record it as:

```text
Incident → Discriminator → Fix → Regression test → Documentation
```

Keep the record concise, dated where useful, and actionable. See the [Troubleshooting guide](/oss/en/openforge/troubleshooting) for diagnosis and the [Incident Response standard](/oss/en/openforge/standards/incident-response) for security and supply-chain incidents.

## Canonical Source

- [OpenTelemetry Observability Baseline](https://github.com/dasomel/openforge/blob/main/templates/observability/otel-baseline.yml)
- [Backup / Restore Runbook Template](https://github.com/dasomel/openforge/blob/main/templates/backup/restore-runbook.md)
- [OIDC / SSO Integration Baseline](https://github.com/dasomel/openforge/blob/main/templates/identity/oidc-sso.md)
- [Development Standard — Operational knowledge](https://github.com/dasomel/openforge/blob/main/docs/development.md)
