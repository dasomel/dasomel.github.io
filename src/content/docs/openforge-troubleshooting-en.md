---
title: Troubleshooting Guide
description: Defect verification in reproduce, regression test, minimal fix order, recording operational lessons, and the supply-chain incident flow.
project: OpenForge
path: openforge/troubleshooting
order: 1008
lastModified: 2026-12-11
---

# Troubleshooting Guide

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge analyzes problems around **reproducible evidence** rather than guesses. This page gathers the related rules from the repository.

## 1. Verifying Defect Fixes

The OpenForge repository's `bug-fix-verification` behavior recommends this sequence:

```text
reproduce
  -> failing regression test or executable evidence
  -> minimal fix
  -> same test/evidence passes
  -> relevant regression suite
```

- Confirm that the test or reproduction demonstrates the defect itself rather than encoding the intended implementation.
- If deterministic automation is impractical, keep the reproduction executable and document why automation is not feasible.
- If the issue cannot be reproduced, do not guess at a fix. Narrow the environment, inputs, logs, or assumptions until the failure is isolated, or stop and state the missing evidence.
- Failure modes to avoid: a test that passes only because it mirrors the implementation, fixing from symptoms without reproduction, skipping post-fix regression checks, claiming a root cause that has not been isolated.

## 2. Recording Operational Lessons

When an operational failure or unexpected integration behavior teaches a reusable lesson, follow the flow from the [Development standard](/oss/en/openforge/standards/development):

```text
Incident → Discriminator → Fix → Regression test → Documentation
```

The reference metrics list a lessons record such as `lessons-log*.md` or `mistakes-log*.md` as **recommended**, not required. Keep it concise, dated where useful, and actionable. When a repeatable weakness appears, add a deterministic CI/regression check and update the relevant standard.

## 3. Security and Supply-Chain Incidents

A suspected compromised dependency, artifact, credential, workflow, or maintainer account is handled as a supply-chain incident until disproven.

```text
Detect → Contain → Quarantine → Revoke/Rotate → Determine Blast Radius
→ Rebuild → Verify → Recover → Notify → Add Regression Control
```

See the [Incident Response standard](/oss/en/openforge/standards/incident-response) for detailed steps and blast-radius tracking.

## 4. CI Outages

Rules that keep CI or external-service outages from turning into security-gate bypasses are in the [CI/CD Resilience standard](/oss/en/openforge/standards/ci-resilience).

## Canonical Source

- [Bug Fix Verification behavior](https://github.com/dasomel/openforge/blob/main/.agents/behaviors/bug-fix-verification/BEHAVIOR.md)
- [Development Standard](https://github.com/dasomel/openforge/blob/main/docs/development.md)
- [Security and Supply-Chain Incident Response Standard](https://github.com/dasomel/openforge/blob/main/docs/incident-response.md)
