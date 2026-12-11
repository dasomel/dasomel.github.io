---
title: Change Management & Impact Analysis
description: Change classes A–D, workflow-wide impact analysis, and short-lived Change Packages for high-risk work.
project: OpenForge
path: openforge/standards/change-management
order: 1021
lastModified: 2026-12-11
---

# Change Management & Impact Analysis

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge treats an engineering change as a **change to a system contract**, not only to source code. A dependency, runtime, build command, or developer-tool change can alter CI/CD and release workflows, generated artifacts, and operating procedures even when application code stays compatible.

## Impact Analysis and Workflow Inventory

- Every non-trivial change considers source/build commands, the package manager, runtime/toolchain, generated files, CI, CD and release workflows, containers, documentation, offline assets, and security controls.
- When a build or toolchain contract changes, search **all workflows** for the affected command, package manager, and runtime before merge. Never assume a tool installed by one workflow exists in another.
- Each affected workflow installs the runtime/toolchain explicitly or inherits it through a documented reusable workflow, and verifies the version before expensive work (`setup runtime → verify version → install → build/test/release`).
- A change is incomplete when the implementation is correct but a consuming workflow still relies on the old contract. The reference case is a build command that started invoking Bun while an independent deployment workflow never installed Bun.

## Change Classes

| Class | Scope | Requirement |
|---|---|---|
| **Class A** | Documentation-only | The Issue/PR is the change record; no separate Change Package |
| **Class B** | Internal implementation that keeps external build/release contracts | The Issue states acceptance criteria; use a Change Package when the work is complex, crosses component boundaries, or carries material operational risk |
| **Class C** | Dependency/runtime/toolchain | Impact analysis required; a Change Package before broad implementation |
| **Class D** | Release/deployment/security boundary | Impact analysis plus security/release evidence; a Change Package required, and an ADR when the [Decision Management](/oss/en/openforge/standards/decision-management) threshold is crossed |

## Change Package

A Change Package is a **short-lived, change-scoped contract** that fixes intent, requirements, acceptance scenarios, and verification before implementation ([ADR-0015](/oss/en/openforge/adr)). It is not a second long-lived description of the whole system.

- Templates: `templates/change/CHANGE.md` and `templates/change/TASKS.md` (with Korean `-ko.md` pairs)
- Contents: problem, intent, scope and non-goals; testable requirements with stable identifiers; acceptance scenarios, preferably `Given / When / Then`; relevant ADRs or why none is needed; the impact matrix; tasks and dependencies; a verification plan and expected evidence; rollout/rollback when users or operations can be affected; portfolio/downstream impact when a reusable contract changes
- **Review gate**: for Class C/D, the accountable maintainer reviews and accepts the package before broad implementation. Exploration, reproduction, and reversible prototypes may come first but must not silently fix the final contract or mutate shared environments.
- **Lifecycle**: at completion, durable truth moves to the artifact that owns it: behavior and invariants to code and tests, the current operating contract to normative docs, durable rationale to an ADR, measured results to an evidence record, cross-project state to the portfolio, and history to Issues, PRs, and Git. The merged Issue/PR is the default archive; no permanent `changes/` tree is kept.

## Regression Rule

When a change exposes an integration failure, turn it into a deterministic regression check where practical.

## Canonical Source

- [Change Management and Impact Analysis](https://github.com/dasomel/openforge/blob/main/docs/change-management.md)
- [Change Package templates](https://github.com/dasomel/openforge/tree/main/templates/change)
