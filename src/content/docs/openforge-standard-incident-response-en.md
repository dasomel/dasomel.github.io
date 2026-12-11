---
title: Security & Incident Response
description: Treating suspected compromised dependencies, artifacts, credentials, or workflows as supply-chain incidents, with blast-radius tracking.
project: OpenForge
path: openforge/standards/incident-response
order: 1032
lastModified: 2026-12-11
---

# Security & Incident Response

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

A suspected compromised dependency, artifact, credential, workflow, or maintainer account is handled as a **supply-chain incident** until disproven.

## Response Lifecycle

```text
Detect → Contain → Quarantine → Revoke/Rotate → Determine Blast Radius
→ Rebuild → Verify → Recover → Notify → Add Regression Control
```

## Minimum Response Actions

1. Freeze promotion of affected versions/artifacts.
2. Quarantine the dependency, artifact, workflow, or credential.
3. Revoke or rotate exposed credentials, especially publishing and cloud identities.
4. Identify affected commits, builds, releases, and downstream consumers.
5. Restore the last-known-good dependency/artifact set.
6. Rebuild from a clean, approved environment.
7. Verify artifact identity, provenance, SBOM, and security results.
8. Record incident evidence and update detection/regression controls.

## Blast Radius

Track the affected package/version, source commits, CI workflow runs, generated artifacts, published versions, repositories consuming the artifact, credentials potentially exposed, and environments potentially reached.

## Emergency Release

Emergency fixes may bypass routine cooling only with an exception that records reason, scope, risk, owner/reviewer where available, verification evidence, and a rollback plan. The general debugging flow is in the [Troubleshooting Guide](/oss/en/openforge/troubleshooting).

## Canonical Source

- [Security and Supply-Chain Incident Response](https://github.com/dasomel/openforge/blob/main/docs/incident-response.md)
