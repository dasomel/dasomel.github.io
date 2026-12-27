---
title: Security Standard
description: Baseline security rules, Kubernetes runtime security layers, and required supply-chain controls.
project: OpenForge
path: openforge/standards/security
order: 1023
lastModified: 2026-12-28
---

# Security Standard

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

Security is a **default project requirement**, not a release-only activity.

## Baseline Rules

- Never commit passwords, tokens, API keys, private keys, or production secrets; use secret managers or GitHub Actions secrets for sensitive values.
- Apply least privilege to applications, Kubernetes resources, and CI credentials.
- Validate external input and fail safely.
- Keep dependencies and base images current through the supply-chain policy, not blind latest-version adoption.
- Run security and dependency scans in CI when practical.
- Publish a security policy and vulnerability-reporting process, and record security-impacting architecture decisions.

## Kubernetes and Cluster Runtime

Projects that build, operate, or deploy to Kubernetes should adopt the [Kubernetes Zero Trust Security Baseline](/oss/en/openforge/standards/kubernetes-zero-trust) at the profile that fits their ownership boundary and environment. The baseline treats these as separate, complementary control layers:

- External/Public and Internal/Private exposure
- Native OS firewall and Kubernetes-aware node firewall
- Workload NetworkPolicy
- Pod Security and seccomp, plus AppArmor or SELinux by host family
- Workload identity, mTLS, and authorization
- Controlled egress

Do not claim Zero Trust from one product or one firewall layer alone; production exceptions follow the [Security Exceptions standard](/oss/en/openforge/standards/security-exceptions).

## Supply Chain and Change Impact

The [Supply Chain Security standard](/oss/en/openforge/standards/supply-chain) is the portfolio reference. It requires immutable dependency/artifact identity, lockfiles and integrity verification, release-age cooling, direct/transitive dependency diff review, review of build-time script trust boundaries, restricted egress for high-risk jobs, SBOMs, provenance where supported, image vulnerability scanning, signed releases where practical, quarantine and last-known-good rollback, and offline verification where applicable. **"Latest compatible" is not a sufficient security decision.**

Dependency, runtime, package-manager, build-tool, CI action, and release-tool changes are Class C or D and require workflow-wide impact analysis.

## Incident Handling

Report security issues privately until remediation or mitigation is available, and keep sensitive operational details out of public issues. When an incident or integration failure reveals a repeatable weakness, add a deterministic CI/regression check and update the relevant standard.

## Canonical Source

- [Security Standard](https://github.com/dasomel/openforge/blob/main/docs/security.md)
