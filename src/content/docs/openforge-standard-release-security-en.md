---
title: Release Security
description: The trust boundary between build and distribution, artifact freeze, publish isolation, approval, and post-publish verification.
project: OpenForge
path: openforge/standards/release-security
order: 1034
lastModified: 2026-12-11
---

# Release Security

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Release is **a distinct trust boundary between building software and distributing it**.

## Release Lifecycle

```text
Source → Build → Test → Security Gate → Artifact Freeze
→ Approval → Publish → Post-publish Verify → Monitor
```

## Requirements

- Separate build and publish identities, and never publish directly from untrusted or general-purpose CI jobs.
- Freeze the exact artifact digest before publish, and re-verify it immediately before publication where practical.
- Prefer staged publishing or approval-supported registry features when available.
- Protect release branches/tags and publishing configuration.
- Verify that the published artifact matches the approved artifact.
- Keep a last-known-good release identity and rollback procedure, and define quarantine/revocation for compromised releases.
- Record release evidence linking source, dependency set, builder, artifact, and approver where applicable.

## Trust Limitations

- A signature does not prove an artifact is benign.
- Provenance does not prove that the source or behavior was intended.
- An SBOM does not prove the absence of malware.
- Successful CI does not prove release safety.

These signals are evidence for policy decisions, not automatic authorization to publish. The decision is recorded as [ADR-0006](/oss/en/openforge/adr) (build security and supply-chain controls into the lifecycle).

## Canonical Source

- [Release Security](https://github.com/dasomel/openforge/blob/main/docs/release-security.md)
