---
title: CI/CD Standard
description: Minimum pre-merge CI stages, the workflow contract for build commands, and release delivery.
project: OpenForge
path: openforge/standards/ci-cd
order: 1017
lastModified: 2026-12-11
---

# CI/CD Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

CI provides repeatable validation before merge; CD provides controlled and reproducible delivery.

## Minimum CI

```text
format → lint → typecheck → test → build
```

Add when applicable: integration/E2E tests, container build, vulnerability and license scans, SBOM, provenance/attestation, Helm/Kubernetes validation, dependency/version consistency checks, and documentation and bilingual filename checks.

## Workflow Contract

- A repository build command is a **contract with every workflow that invokes it**. When a dependency, runtime, package manager, or build command changes, inspect all CI, CD, and release workflows that may execute it.
- Each affected workflow installs or inherits the runtimes/tools it needs and never relies on tools implicitly preinstalled on the runner.
- Preferred order: `setup runtime/toolchain → verify version → install dependencies deterministically → test → build/package/release`.
- Class C/D changes follow the [Change Management standard](/oss/en/openforge/standards/change-management) and record workflow impact.

## Pull Requests and Regression Knowledge

- Required checks are branch-protection candidates (see the [Branch Protection standard](/oss/en/openforge/standards/branch-protection)).
- PRs link the related Issue and explain tests, documentation impact, and architectural impact, plus affected workflows and runtime/toolchain changes for Class C/D work.
- Known integration failures become deterministic CI checks where practical, linked to the Issue, incident/lesson record, or ADR. The check targets the **failure class**, not only the one-off fix.

## Release and Supply Chain

Release-producing repositories prefer `Source → Dependency/Provenance → Build → Test → Scan → SBOM/Provenance → Sign → Publish` and keep release permissions minimal. Release workflows are deterministic, versioned, and traceable to a commit, and each one independently satisfies the build contract. Air-gapped or self-hosted projects do not assume public registries or internet access and validate the complete offline asset set.

## Canonical Source

- [CI/CD Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-cd.md)
