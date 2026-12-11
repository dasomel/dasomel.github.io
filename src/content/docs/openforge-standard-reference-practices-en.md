---
title: Reference Practices Audit
description: Practices observed in active dasomel OSS repositories and how they were promoted into OpenForge standards.
project: OpenForge
path: openforge/standards/reference-practices
order: 1039
lastModified: 2026-12-11
---

# Reference Practices Audit

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

This document records practices observed in active `dasomel` OSS repositories and the rationale for turning reusable patterns into OpenForge standards. The reviewed set includes Narwhal, Narwhal Portal, nfs-quota-agent, kube-ready-box, KubeMetal, ldapium, and Beluga.

## Observed Practices and OpenForge Treatment (Excerpt)

| Practice | Reference repositories | OpenForge treatment |
|---|---|---|
| English/Korean doc pairs | Narwhal, Narwhal Portal, nfs-quota-agent, KubeMetal, ldapium | `<name>.md` + `<name>-ko.md` for user-facing docs |
| Version authority | Narwhal `VERSIONS.md` | One authoritative version/compatibility inventory |
| ADR / design records | Narwhal Portal, KubeMetal | Important architectural decisions as versioned ADRs |
| Incident / lessons log | Narwhal, KubeMetal | Operational failures become reusable knowledge |
| AI repository instructions | Narwhal, Narwhal Portal, KubeMetal, nfs-quota-agent | Version `AGENTS.md`, `CLAUDE.md`, or equivalent |
| Release guide | ldapium, KubeMetal | Explicit, reproducible release procedures |
| Environment example / version checks | ldapium | `.env.example`; automated version consistency across manifests |
| Make-based developer UX | KubeMetal, ldapium, Narwhal | A small, discoverable command surface |
| Dependency cooling | Portfolio security review | 14-day default cooling, emergency exception, progressive adoption |
| Change impact / workflow contract | Bun CI incident and cross-workflow review | Workflow-wide impact analysis for Class C/D |

In the same way, CI/CD security, package identity, developer environment security, AI-assisted engineering security, reproducible builds, container/IaC security, machine identity, the vulnerability lifecycle, supply-chain incident response, release security, and maintainer governance were promoted into their own standards.

## Operating Rules

- **Change management**: a dependency/runtime/toolchain migration changes the build contract even when the application interface stays compatible. The reference case is a build command that started invoking Bun while an independent Pages deployment workflow never installed it; the durable rule is **workflow-wide impact analysis**, not a one-off fix.
- **Supply chain**: repository-specific policies reference the OpenForge supply-chain standard rather than inventing incompatible freshness, pinning, provenance, or rollback rules.
- **Governance**: two-person review is a risk-reduction recommendation for high-impact changes, not a universal staffing requirement.

## Evidence Loop

```text
Failure / Change → Issue / ADR / Incident record → Change impact analysis
→ Implementation → Regression test or CI check → Security / supply-chain evidence
→ Release note / Changelog → Reusable documentation
```

## Canonical Source

- [Reference Practices Audit](https://github.com/dasomel/openforge/blob/main/docs/reference-practices.md)
