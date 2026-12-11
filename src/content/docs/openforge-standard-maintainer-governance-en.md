---
title: Maintainer Governance
description: Risk-based review, account security, and succession/recovery for single- and multi-maintainer OSS.
project: OpenForge
path: openforge/standards/maintainer-governance
order: 1036
lastModified: 2026-12-11
---

# Maintainer Governance

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge supports both single-maintainer and multi-maintainer projects. Human-count requirements must not become a barrier to small OSS, and **a single maintainer is an accepted project state**. The principle is recorded as [ADR-0003](/oss/en/openforge/adr) (risk-based OSS security governance).

## Maintainer Model

A project documents at least the current owner/maintainer, who can merge, who can publish releases/packages when applicable, the security reporting contact, and a recovery/contact path.

## Risk-Based Review

| Change | Default control |
|---|---|
| Documentation-only | Automated CI; self-review acceptable |
| Low-risk code/test | CI + maintainer review per project policy |
| Dependency/runtime/toolchain | CI + dependency/change-impact evidence |
| `.github/workflows`, OIDC, publishing, security/IAM | Elevated review when another qualified reviewer exists; otherwise explicit self-approval + automated security gates + documented exception |
| Emergency security change | Emergency path + post-change independent review when available |

Two-person approval is a **recommended** control for high-impact changes, not a universal requirement. With one active maintainer, compensate with mandatory automated checks, CODEOWNERS/protected paths when another contributor exists, explicit change classification and impact analysis, release/security evidence, delayed or staged rollout of high-impact releases, and retrospective review after emergency changes.

## Account Security and Succession

Even single-maintainer projects should use MFA/passkeys, short-lived credentials where possible, minimal GitHub permissions, separate release/publish credentials, protected release branches/tags, private security reporting, and credential recovery documentation. Document a recovery path for repository ownership, package publishing, and release credentials without requiring a permanent second maintainer.

The goal is **independent control where feasible**, not an artificial staffing requirement.

## Canonical Source

- [Maintainer Governance](https://github.com/dasomel/openforge/blob/main/docs/maintainer-governance.md)
