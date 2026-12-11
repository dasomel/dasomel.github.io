---
title: User-Centric Validation
description: Automated tests and green CI are necessary evidence, not sufficient proof of user-visible correctness — G0-G7 validation gates, fresh-user validation, independent expectations, and regression evidence.
project: OpenForge
path: openforge/standards/user-centric-validation
order: 1055
lastModified: 2026-12-11
---

# User-Centric Validation

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge treats automated tests and green CI as necessary evidence, not sufficient proof of user-visible correctness. The standard targets AI-assisted and agent-driven OSS development, where implementation speed can exceed the quality of real-user verification.

## Principle

Do not ask only whether the implementation passes its tests. Ask whether a new user can exercise the intended behavior from the documented public interface and obtain independently justified results. The failure pattern to avoid:

```text
implementation -> self-authored tests -> CI green -> real user -> failure
```

The preferred flow:

```text
implementation -> independent expected behavior -> normal automated tests
  -> clean user journey -> adversarial/failure-path checks -> regression evidence -> completion
```

## Validation Gates

| Gate | Purpose | Typical evidence |
| --- | --- | --- |
| G0 Build | Artifact can be produced | build/package output |
| G1 Static / Lint | Deterministic structural checks | lint, format, type/static analysis |
| G2 Unit | Local logic behaves as specified | unit tests |
| G3 Integration | Components interact correctly | integration tests |
| G4 E2E | System behavior across boundaries | automated end-to-end tests |
| G5 Fresh User | Documented workflow works without developer state | clean checkout/config/runtime journey |
| G6 Adversarial | High-risk assumptions and failure paths challenged | boundary, asymmetric, invalid, retry/recovery cases |
| G7 Upgrade / Regression | Previously supported behavior remains valid | upgrade tests, user-visible regressions |

Gates may be combined, but user-visible validation must not be silently omitted for user-facing changes. Green CI does not substitute for G5-G7 when they are relevant.

## Fresh-User Validation

Installation, configuration, onboarding, CLI, UI, API, authentication, storage, networking, packaging, and upgrade changes are validated from an environment that does not depend on the developer's existing state. Use public surfaces: README and Quick Start, published install/upgrade docs, CLI `--help`, public API contracts, and the user-visible UI. Avoid relying on cached images or build artifacts, existing namespaces, CRDs, or databases, pre-existing kubeconfig context, hidden environment variables, undocumented developer credentials, or previous-install residue. If clean automation is impractical, keep an executable reproduction checklist and record the environmental assumptions.

## Independent Expectations and Bug-Revealing Inputs

- Do not use the implementation path under test as its own oracle; derive expectations from the public contract or specification, an external reference, fresh-context review, or an independent review by a different model or agent.
- Optimize for discriminating power, not test count: asymmetric inputs, both sides of boundaries, state transitions and ordering, invalid and partially valid inputs, retry/timeout/cancellation/rollback/recovery paths, and multiple permission roles.

## User-Reported Defects

A confirmed user-visible bug produces durable regression evidence:

```text
user-visible reproduction -> failing regression evidence -> minimal fix
  -> same evidence passes -> relevant regression suite
```

A narrow unit test may complement but not replace a user-visible reproduction when the failure crossed installation, configuration, integration, or workflow boundaries. This complements `.agents/behaviors/bug-fix-verification/BEHAVIOR.md`.

## Completion Evidence

Completion notes for substantive work state the relevant gates, the checks that actually ran, whether a clean environment was used, the user journey exercised, and any relevant gates not run and why. Do not claim user-visible correctness solely because self-authored tests passed.

## Downstream Adoption

Downstream repositories can reference this standard from `AGENTS.md` without copying the full policy, and may vendor `.agents/behaviors/user-centric-validation/BEHAVIOR.md` when their harness supports behavior specifications. The standard does not mandate a testing framework, TDD, fuzzing library, formal method, model provider, or agent harness.

## Canonical Source

- [User-Centric Validation Standard](https://github.com/dasomel/openforge/blob/main/docs/user-centric-validation.md) (English only)
- [user-centric-validation behavior](https://github.com/dasomel/openforge/blob/main/.agents/behaviors/user-centric-validation/BEHAVIOR.md)
