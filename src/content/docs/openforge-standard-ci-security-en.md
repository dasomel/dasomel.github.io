---
title: CI/CD Security Standard
description: CI trust boundaries, permissions, action pinning, runner/cache isolation, OIDC, and artifact handling.
project: OpenForge
path: openforge/standards/ci-security
order: 1018
lastModified: 2026-12-11
---

# CI/CD Security Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

CI/CD is a **security boundary**, not only a build mechanism. Workflows, runners, caches, credentials, artifacts, and triggers are security-sensitive infrastructure.

## Core Controls

- **Workflow trust boundaries**: fork PRs, issues, comments, external events, and generated content are untrusted input. Use `pull_request` for untrusted code validation; avoid `pull_request_target`, and if it is unavoidable, document the trust boundary and prohibit untrusted checkout/execution. Keep validation, release, and publishing workflows separate.
- **Permissions**: start from workflow-level `permissions: {}` where possible and grant only what each job needs. Restrict `contents: write`, `packages: write`, `id-token: write`, deployments, and secret access to the smallest job/environment; ordinary test/build jobs never inherit release identity.
- **Action pinning**: pin third-party actions to immutable commit SHAs and treat reusable workflows and composite actions as dependencies. Mutable tags are not security identity, and cooling/review applies to action upgrades.
- **Runners and caches**: prefer ephemeral runners for untrusted or high-impact jobs and separate untrusted-build runners from release runners. Cache is untrusted state and a supply-chain asset: separate PR, main, release, and publish caches, and do not let untrusted workflows write privileged caches.
- **Network egress**: build/test jobs should use allowlisted registries and services, and arbitrary outbound connections from privileged build/release jobs should be denied.
- **OIDC and publishing identity**: scope OIDC subject/audience/trust policies to repository, branch, and environment, and grant `id-token: write` only to the job that needs it. A valid OIDC token is an authorization mechanism, not proof that the executed code is safe.
- **Artifact handling**: do not treat artifacts from untrusted workflows as release inputs; bind release artifacts to an immutable commit, dependency set, and builder identity; verify checksums/digests after transfer or cache restore; freeze the exact artifact before publish.
- **Security-sensitive paths**: changes to `.github/workflows/**`, `.github/actions/**`, Dockerfiles, `package.json`, lockfiles, release scripts, publishing/OIDC configuration, `CODEOWNERS`, and `SECURITY.md` get elevated review.

## Applied in OpenForge

The OpenForge repository pins its workflow actions to commit SHAs and enforces the pinning in CI (October 2026, follow-up work under #146). Known CI failures become deterministic checks, and a runtime/toolchain migration must verify every workflow that can invoke the affected build, packaging, or release contract.

## Canonical Source

- [CI/CD Security Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-security.md)
