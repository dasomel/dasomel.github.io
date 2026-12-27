---
title: Maturity Assessment CLI
description: The openforge Rust CLI that turns standards into deterministic, evidence-based results — L1 repository, L2 execution, and L3 runtime layers plus profiles, policies, comparison, baselines, and calibration.
project: OpenForge
path: openforge/assessment
order: 1040
lastModified: 2026-12-28
---

# Maturity Assessment CLI

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge Maturity Assessment measures OSS and platform engineering maturity using **reproducible rules and observable evidence**. The deterministic assessment does not depend on an AI model, external SaaS, or subjective scoring; with the same input and the same versioned ruleset, the result should be reproducible.

## Installation

It is a Rust CLI (package `openforge`, edition 2024, rust-version 1.85) with the binaries `openforge`, `openforge-baseline`, and `openforge-cli`. `release-rust.yml` is set up to publish linux/darwin amd64/arm64 tarballs with sha256 on `v*` tags, but as of 2026-12-11 there are no release tags, so build from source:

```bash
git clone https://github.com/dasomel/openforge.git
cd openforge
cargo build --locked --release --bin openforge
```

## Commands

```bash
openforge assess . --format json --output openforge-assessment.json
openforge assess . --fail-under 70                      # exit code 2 below threshold
openforge assess . --run-execution --format json        # L2
openforge assess . --runtime --kube-context my-cluster  # L3
openforge compare baseline.json current.json --fail-on-regression
openforge calibrate assessment.json expectations.json --require-complete
openforge baseline create current.json
openforge baseline check .openforge/baseline.json current.json --require-compatible
openforge ontology validate
```

The legacy form `openforge .` without a subcommand is still supported. The full flag list, including `--rules`, `--namespace`, `--post-restore-spec` and `--output`, the policy, calibration and post-restore file formats and the `OPENFORGE_NOW` environment variable are in the [CLI Reference](/oss/en/openforge/reference/cli); rule IDs, weights and verdict criteria are in the [Assessment Rule Catalog](/oss/en/openforge/reference/assessment-rules).

## Assessment Layers

| Layer | Contents | Enabled by |
|---|---|---|
| L1 Repository | Repository evidence for documentation, governance, security, CI/CD, release, and platform packaging: the 20 rules in `rules/maturity-v0.1.json` (Platform 6, Documentation 3, Governance 3, Security 3, CI/CD 3, Release 2) plus web-asset rules `WEB-001`–`WEB-007` | default |
| L2 Execution | Trusted built-in probes: Rust `EXE-RUST-001`–`003` (cargo check, test, clippy `-D warnings`), Go `EXE-GO-001`–`003` (go build, test, vet) | `--run-execution` |
| L3 Runtime | Kubernetes evidence via read-only `kubectl get`, `RT-000`–`RT-036`: availability, probes and resources, PDB/NetworkPolicy coverage, deprecated APIs, RBAC and Pod security, PVC and CSI, cert-manager certificates, Velero backup/restore, Prometheus, targets and Alertmanager, Argo CD/Flux, post-restore verification, scheduling, capacity and stability, HPA and rollouts, workloads | `--runtime` |
| Web runtime | Immutable cache policy `WEB-008`, cache effectiveness `WEB-009` | `--web-cache-url`, `--web-cache-effectiveness-url` |

When a runtime API is absent or access is denied, the rule is recorded as `SKIP` rather than lowering the score arbitrarily. Repository and runtime maturity stay separate dimensions where mixing them would hide evidence boundaries.

## Scores and Grades

| Score | Grade | Level |
| ---: | :---: | --- |
| 90–100 | A | L5 Optimizing |
| 80–89.9 | B | L4 Resilient |
| 70–79.9 | C | L3 Production |
| 55–69.9 | D/E | L2 Managed |
| 35–54.9 | E | L1 Repeatable |
| 0–34.9 | E | L0 Initial |

These levels are not certification; they describe the engineering evidence observed by a specific ruleset version. Evidence strength is meant to evolve toward `Declared < Configured < Executed < Runtime Verified`. Finding statuses are `PASS`, `FAIL`, `SKIP`, `NOT_APPLICABLE`, and `WAIVED`; the last three are outside the score denominator.

## Profiles and Policies

- Built-in `--profile`: `production`, `kubernetes-platform`, `repository` (excludes runtime), `oss-library` (Kubernetes platform/runtime rules not applicable by default)
- `--policy` file: sets applicability with `include_rules`/`exclude_rules` globs and adds **time-bounded waivers** with rule ID, reason, and expiry date.
- Profiles change applicability, not weights, so comparisons across the same profile and policy fingerprint stay meaningful.

## Comparison, Baselines, Calibration

- `compare`: classifies each rule as `IMPROVED`, `REGRESSED`, `ADDED`, `REMOVED`, `UNCHANGED`, or `CHANGED` for any other status change; with `--fail-on-regression` it exits 2 on a regression.
- `baseline`: stores an assessment JSON as a reviewable baseline and checks against it. Exit codes: 0 (pass), 2 (regression, when `--fail-on-regression` is set), 3 (`--require-compatible` and schema, ruleset, or policy identity changed), 1 (input error).
- `calibrate`: labels findings as `true_finding`, `false_positive`, `not_applicable`, or `accepted` to measure rule precision; `--require-complete` exits 2 while an active PASS/FAIL rule remains unclassified.

## AI Analysis Is Optional

AI may interpret a completed report and suggest impact analysis, priorities, follow-up verification, and rule improvements. It must not change scores or PASS/FAIL results, invent evidence, or generate a replacement score. The provider-neutral prompt is `prompts/detailed-assessment.md`, and the default assessment requires no API key or network access.

## Output Formats

Terminal text and JSON today. SARIF, Markdown, HTML, and GitHub Job Summary are planned.

## Canonical Source

- [Maturity Assessment](https://github.com/dasomel/openforge/blob/main/docs/maturity-assessment.md)
- [Assessment Profiles](https://github.com/dasomel/openforge/blob/main/docs/assessment-profiles.md) · [Policy](https://github.com/dasomel/openforge/blob/main/docs/assessment-policy.md) · [Comparison](https://github.com/dasomel/openforge/blob/main/docs/assessment-comparison.md) · [Baseline](https://github.com/dasomel/openforge/blob/main/docs/assessment-baseline.md) · [Calibration](https://github.com/dasomel/openforge/blob/main/docs/assessment-calibration.md)
- [Ruleset `rules/maturity-v0.1.json`](https://github.com/dasomel/openforge/blob/main/rules/maturity-v0.1.json)
