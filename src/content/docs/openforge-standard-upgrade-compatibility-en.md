---
title: Upgrade & Compatibility Engineering Standard
description: Treating upgrades as engineering changes — classification, workflow impact analysis, rollback paths, and the evidence chain.
project: OpenForge
path: openforge/standards/upgrade-compatibility
order: 1022
lastModified: 2026-12-11
---

# Upgrade & Compatibility Engineering Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Upgrades are **engineering changes**, not version substitutions. Compatibility is necessary but is not sufficient evidence for adoption.

## Requirements

- Maintain a supported version/compatibility matrix where relevant.
- Classify upgrades as patch, minor, major, runtime/toolchain, security, or migration changes.
- Apply dependency cooling/review policy to routine upgrades.
- Record previous and target version, dependency graph changes, and known breaking changes.
- Identify affected build, test, package, deployment, and release workflows before merge.
- Run clean-build, regression, and compatibility validation appropriate to the change.
- Preserve a last-known-good version and deterministic rollback path for release-critical upgrades.
- For major/runtime/toolchain changes, use canary or staged adoption where practical.
- Document deprecations and migration actions.
- Do not allow compatibility tests to override integrity, provenance, or security failures.

## Runtime/Toolchain Migration

A migration such as npm → pnpm or Node → Bun MUST inspect all workflows, scripts, developer documentation, containers, and release paths that depend on the previous toolchain. This requirement is the decision of [ADR-0005](https://github.com/dasomel/openforge/blob/main/docs/adr/0005-require-workflow-impact-analysis-for-upgrades.md).

## Evidence

Upgrade evidence SHOULD include:

```text
previous version
→ target version
→ dependency diff
→ compatibility matrix
→ build/test result
→ security result
→ artifact digest
→ rollback reference
```

## Canonical Source

- [Upgrade and Compatibility Engineering Standard](https://github.com/dasomel/openforge/blob/main/docs/upgrade-compatibility.md)
