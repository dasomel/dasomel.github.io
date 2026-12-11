---
title: Documentation Freshness Standard
description: Treating documentation freshness as implementation evidence — status language, changes that need documentation-impact review, evidence requirements, blog synchronization, and the PR contract.
project: OpenForge
path: openforge/standards/documentation-freshness
order: 1051
lastModified: 2026-12-11
---

# Documentation Freshness Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge treats documentation freshness as **part of implementation evidence**, not a later publishing task.

```text
implementation
  -> executable evidence
  -> documentation impact review
  -> user/operations/security docs update when required
  -> blog/project-story impact review
  -> merge / release
```

A merged change is not permission to describe planned behavior as implemented. User-facing claims must stay bound to behavior that exists on the referenced main/release state.

## Status Language

- `planned` — accepted direction, not implemented
- `experimental` — implemented for evaluation with unstable support expectations
- `implemented` — exists on the referenced main/release with appropriate executable evidence
- `deprecated` — still present but scheduled for removal/replacement

## Changes That Need Documentation-Impact Review

User-visible capabilities or commands; architecture, component ownership, or data flow; authentication, authorization, RBAC, secrets, or security boundaries; configuration, Helm values, flags, environment variables, APIs, or schemas; supported runtime/platform/filesystem/Kubernetes versions; install, upgrade, rollback, backup, restore, or incident procedures; externally visible failure modes; and metrics or published quantitative claims. A dependency-only bump, formatting-only change, or internal refactor that does not alter these contracts can normally declare `none`.

## Evidence Requirements

Documentation claims should point to, or be reproducible from, one or more of: implementation path or committed configuration, an automated/regression test, CI/build/package evidence, real integration/runtime verification when the claim requires it, release artifact, checksum, SBOM, or provenance where relevant, and a reproducible command. Do not use a unit test to support a claim that depends on a real cluster, filesystem, browser, identity provider, VM, hardware device, or external service.

Numeric and version claims (test counts, supported versions, incidents, compatibility, adoption metrics) should have one canonical source consumed by generated views. If duplication is unavoidable, add a deterministic freshness check or identify which copy is authoritative.

## Blog / Portfolio Synchronization

Project, docs, and post content on `dasomel.github.io` is **downstream presentation state**; each OSS repository remains the implementation source of truth. New user-facing capabilities, significant architecture changes, operational/incident lessons, new platform support, material security or supply-chain improvements, and engineering lessons proven with real runtime evidence are blog update candidates. Blog content distinguishes current behavior from roadmap/experiment state and records the upstream revision or release when practical; the version line at the top of each page on this portal is that record.

## PR Contract

Every substantive PR answers:

- Documentation impact: `none`, `updated`, or `follow-up-required`
- Blog / portfolio impact: `none`, `candidate`, or `updated`
- Evidence supporting current-state claims
- Any known stale document intentionally left behind and its tracking issue

`follow-up-required` is not a silent exemption; it must state why the docs cannot be safely updated in the same change and where the follow-up is tracked. `templates/scripts/validate-doc-impact.py` and `documentation-impact.example.json` are the machine-checkable form of this contract.

## Human Judgment Boundary

A link checker can prove a link resolves but not that an architecture explanation is accurate. OpenForge therefore separates deterministic freshness checks from maintainer review of meaning, usability, architecture coherence, and operational clarity.

## Portfolio Audit Snapshot

Repositories that opt in with `documentation_freshness: true` in the portfolio audit configuration keep `docs/IMPLEMENTATION-STATUS.md` with a line of this shape:

```text
Last verified: YYYY-MM-DD against `main`.
```

## Canonical Source

- [Documentation Freshness Standard](https://github.com/dasomel/openforge/blob/main/docs/documentation-freshness.md)
