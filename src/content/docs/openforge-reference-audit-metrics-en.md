---
title: Portfolio Audit Metric Catalog
description: The 38 metrics audit-portfolio.py evaluates — IDs, targets, priorities and applicability — plus score and maturity calculation and metric set versions.
project: OpenForge
path: openforge/reference/audit-metrics
order: 1060
lastModified: 2026-12-28
---

# Portfolio Audit Metric Catalog

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

These are the metrics `templates/scripts/audit-portfolio.py` evaluates for each portfolio repository. At the base version the code defines 38: the 36 entries of `METRIC_DEFINITIONS` plus the registration modules `agent_behavior_metric.py` (AGENT-004) and `agent_operational_metric.py` (AGENT-005). `portfolio/projects.json` and the committed scorecard and audit report still show 35, from an earlier run.

## Scoring

- Each metric scores 0, 1, 2 or `N/A`. Every metric has a default weight of 1.
- A repository's score is the sum of (score × weight) over applicable metrics divided by the sum of (2 × weight), as a percentage; `N/A` metrics leave the denominator.
- Applicable metrics scoring below 2 become gaps and feed the issue drafts.

| Score | Maturity |
|---|---|
| 90% or more | Production-ready OSS foundation |
| 75% or more | Healthy / minor gaps |
| 60% or more | Developing / improvement recommended |
| below 60% | Foundation work required |

A repository whose local path is missing is `unavailable`, scores 0 and has every metric `N/A`.

## Repository Settings and Applicability

A repository entry in the portfolio config can carry values that change applicability.

| Key | When unset | Affects |
|---|---|---|
| `ui` (or `is_ui`) | true when `profile` is `desktop`/`platform` and the ID contains `portal` | DESIGN-001/002, I18N-001 |
| `container` (or `has_container`) | true when `profile` is `controller`/`platform` | SEC-003 (applies regardless when a Dockerfile or Containerfile exists) |
| `env` (or `uses_env`) | true unless `profile` is `documentation`/`lab` | SEC-005 |
| `documentation_freshness` | false | DOC-010 (applies only when true) |
| `agent_behaviors` | unset | AGENT-004 (true without `.agents/behaviors/` scores 0) |
| `agent_evals` | unset | AGENT-005 (true without `.agents/evals/` scores 0) |

## Metrics

| ID | Name | Target | Priority | Related ADR | N/A when |
|---|---|---|---|---|---|
| DOC-001 | English README | Root `README.md` | P1 | ADR-0002 | - |
| DOC-002 | Korean README | Root `README-ko.md` | P1 | ADR-0002 | - |
| DOC-003 | Korean Filename Standard | `<name>-ko.md` format, no legacy `_ko.md` or `.ko.md` | P2 | ADR-0002 | - |
| DOC-004 | Language-paired Docs Ratio | Korean pairs for user-facing docs in `docs/` | P2 | ADR-0002 | no docs in `docs/` |
| DOC-005 | Architecture Document | `docs/architecture*.md` or `ARCHITECTURE.md` | P1 | ADR-0001 | - |
| DOC-006 | Development Guide | `docs/development*.md`, `DEVELOPMENT.md` or `CONTRIBUTING.md` | P2 | ADR-0001 | - |
| DOC-007 | Release Guide & Changelog | `CHANGELOG.md` and `RELEASING.md` | P1 | ADR-0006 | - |
| DOC-008 | Version Inventory | `VERSIONS.md` or a version in the project manifest | P3 | ADR-0005 | - |
| DOC-009 | Lessons & Mistakes Log | Lessons/mistakes log | P3 | ADR-0009 | - |
| DOC-010 | Documentation Freshness Snapshot | Dated `docs/IMPLEMENTATION-STATUS.md` in opted-in repositories | P2 | - | not `documentation_freshness: true` |
| ARCH-001 | ADR Process Presence | `docs/adr/` or `adr/` with numbered ADRs | P1 | ADR-0001 | - |
| ARCH-002 | ADR Bilingual Pairs | `-ko.md` pairs for 100% of user-facing ADRs | P1 | ADR-0002 | no ADRs |
| ARCH-003 | Decision Management Standard & Map | `docs/decision-management*.md` or `docs/decision-map*.md` | P3 | ADR-0001 | - |
| ARCH-004 | DESIGN.md Contract | `DESIGN.md` declaring archetype and token mapping | P1 | ADR-0007 | - |
| GH-001 | PR Template | `.github/pull_request_template.md` | P2 | ADR-0003 | - |
| GH-002 | Issue Templates | `.github/ISSUE_TEMPLATE/` | P2 | ADR-0003 | - |
| GH-003 | Contributing Guide (Bilingual) | `CONTRIBUTING.md` and `CONTRIBUTING-ko.md` | P2 | ADR-0002 | - |
| GH-004 | Code of Conduct | `CODE_OF_CONDUCT.md` | P2 | ADR-0003 | - |
| GH-005 | License | Open source `LICENSE` | P0 | ADR-0003 | - |
| CI-001 | Automated CI Workflows | `.github/workflows/*.yml` | P0 | ADR-0011 | - |
| CI-002 | Format & Lint Check in CI | Format or lint validation in CI | P1 | ADR-0008 | - |
| CI-003 | Automated Tests in CI | Unit/integration tests in CI | P0 | ADR-0009 | - |
| CI-004 | Automated Build in CI | Build or package in CI | P0 | ADR-0006 | - |
| CI-005 | Documentation & ADR Validation in CI | Markdown naming, ADR pair or doc drift checks in CI | P2 | ADR-0002 | - |
| CI-006 | Supply Chain & Security Gates in CI | SBOM, supply-chain or policy checks in CI | P0 | ADR-0006 | - |
| SEC-001 | Dependency Update Automation | `.github/dependabot.yml` or Renovate | P0 | ADR-0006 | - |
| SEC-002 | SECURITY Policy (Bilingual) | `SECURITY.md` and `SECURITY-ko.md` | P0 | ADR-0003 | - |
| SEC-003 | Container Security Scanning | Trivy, Hadolint or another container scanner in CI | P1 | ADR-0006 | no container files (`container` false) |
| SEC-004 | Static Code Scanning / SAST | CodeQL, SAST or policy enforcement in CI | P1 | ADR-0003 | - |
| SEC-005 | .env.example Configuration Template | `.env.example` with placeholder secrets | P1 | ADR-0003 | `env` false |
| AGENT-001 | Agent Root Contract | Concise `AGENTS.md` or `CLAUDE.md` | P1 | ADR-0008 | - |
| AGENT-002 | Layered Instructions Model | Root contract separated from `CODING_STANDARDS.md` | P2 | ADR-0008 | - |
| AGENT-003 | Evidence & Convergence Rules | A/B/C stop conditions and bug reproduction requirement | P1 | ADR-0009 | - |
| AGENT-004 | Agent Behavior Specification Profile | `.agents/behaviors/*/BEHAVIOR.md` frontmatter and directory/name match | P2 | ADR-0009 | `agent_behaviors: false`, or unset with no `.agents/behaviors/` |
| AGENT-005 | Operational Agent Evaluation Profile | Strict trace, trusted baseline, live verification binding, regression gate, CI wiring | P2 | ADR-0009 | `agent_evals: false`, or unset with no `.agents/evals/` |
| DESIGN-001 | Product Archetype Declaration | OpenForge archetype declared in `DESIGN.md` | P1 | ADR-0007 | non-UI repository without `DESIGN.md` |
| DESIGN-002 | Semantic Token Mapping | Semantic token mapping in `DESIGN.md` | P2 | ADR-0007 | non-UI repository without `DESIGN.md` |
| I18N-001 | UI i18n (en-US & ko-KR) | en-US and ko-KR locale resources for UI | P2 | ADR-0002 | non-UI repository |

AGENT-005 needs `evaluate.py`, `gate.py`, `baseline.eval.json`, a verification binder (`bind-verification.py` or `bind-agent-verification.py`) and at least one `traces/*.json` under `.agents/evals/`; it scores 2 only when a `consistencyMode=strict` trace has verification status, typed evidence, a completion claim and a task outcome, and CI wires the verification binder and regression gate. The typed evidence prefixes are `ci:`, `test:`, `runtime:`, `artifact:` and `policy:`. See the [Agent Evaluation standard](/oss/en/openforge/standards/agent-evaluation) for the operational contract.

## Metric Set Versions

The audit report records `metricSetVersion` and `metricSetChange`. Every step after the baseline is additive and adds opt-in metrics only.

| Version | Added metrics |
|---|---|
| `2026.08` | baseline set |
| `2026.09` | AGENT-004 |
| `2026.10` | AGENT-005 |
| `2026.11` (current) | DOC-010 |

When comparing with an earlier report through `--baseline`, equal versions are `compatible`; a baseline version found earlier in the history is `additive-compatible`, with the added metrics listed in a warning (repositories where the added metrics are `N/A` keep comparable scores). Any other version difference is `incompatible`.

Related pages: [Script Reference](/oss/en/openforge/reference/scripts), [Portfolio Control Plane](/oss/en/openforge/portfolio), [Reference Implementation Metrics](/oss/en/openforge/reference/metrics)
