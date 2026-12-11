---
title: CI/CD Resilience Standard
description: Keeping state intact and security gates in place during CI platform, registry, or network outages.
project: OpenForge
path: openforge/standards/ci-resilience
order: 1019
lastModified: 2026-12-11
---

# CI/CD Resilience Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

CI/CD is an operational dependency for OSS. A temporary platform, registry, or network failure must not corrupt state or create unsafe release behavior. The principle is recorded as [ADR-0011](/oss/en/openforge/adr) (CI resilience must not encourage security bypass).

## Requirements

- Make build/test/release jobs retry-safe and idempotent where practical.
- Preserve important artifacts and evidence when a workflow fails.
- Separate transient retry from semantic failure; never blindly retry destructive publish/deploy actions.
- Provide a documented manual or offline fallback for release-critical projects where practical.
- Keep dependency/artifact mirrors or caches for declared offline/air-gap modes.
- Ensure a rerun cannot publish duplicate or unintended artifacts.
- Maintain clear last-known-good release references.
- Record outage-induced exceptions and turn recurring failures into regression checks.

## Release Continuity

A CI outage must not force maintainers to bypass security gates blindly.

```text
CI unavailable
→ preserve source/release candidate
→ use approved fallback validation
→ explicit exception when required
→ publish only after required evidence is restored
```

When an exception is needed, record it under the [Security Exceptions & Waivers standard](/oss/en/openforge/standards/security-exceptions).

## Canonical Source

- [CI/CD Resilience Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-resilience.md)
