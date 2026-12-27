---
title: Reference Implementation Metrics
description: Repository maturity matrix derived from dasomel OSS repositories, 2/1/0/N/A scoring and interpretation, and the automated portfolio compliance audit.
project: OpenForge
path: openforge/reference/metrics
order: 1030
lastModified: 2026-12-28
---

# Reference Implementation Metrics

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

These metrics are a lightweight maturity checklist based on patterns already used in dasomel OSS repositories. They are **reference targets, not mandatory universal thresholds**: mark an item N/A when it does not apply and record intentional deviations in an ADR.

## Repository Maturity Matrix

| Area | Metric | Target | Evidence to check |
|---|---|---|---|
| Documentation | English README | 1 | `README.md` |
| Documentation | Korean README | 1 | `README-ko.md` |
| Documentation | Language-paired docs | 100% applicable docs | CI/documentation audit |
| Documentation | Architecture document | 1 | `docs/architecture*.md` |
| Documentation | Development guide | 1 | `docs/development*.md` |
| Documentation | Release guide | 1 | `RELEASING*.md` |
| Documentation | Version inventory | 1 for platform projects | `VERSIONS.md` |
| Documentation | Lessons / mistakes log | Recommended | `lessons-log*.md` / `mistakes-log*.md` |
| Documentation | Freshness snapshot | 1 (opt-in) | `docs/IMPLEMENTATION-STATUS.md` |
| Architecture | ADR process | 1 | `docs/adr/` |
| Architecture | Decision management standard | Recommended for multi-project standards | `docs/decision-management*.md` |
| Architecture | ADR English/Korean pairs | 100% user-facing ADRs | ADR CI validation |
| Architecture | Decision map / traceability | Recommended for standards repositories | `docs/decision-map*.md` |
| GitHub | PR template | 1 | `.github/pull_request_template.md` |
| GitHub | Bug template | 1 | `.github/ISSUE_TEMPLATE/` |
| GitHub | Feature template | 1 | `.github/ISSUE_TEMPLATE/` |
| GitHub | Architecture template | Recommended | `.github/ISSUE_TEMPLATE/` |
| CI | Automated CI | 1 | `.github/workflows/` |
| CI | Format check | 1 | workflow |
| CI | Test | 1 | workflow |
| CI | Build | 1 | workflow |
| CI | Documentation validation | Recommended | workflow |
| CI | ADR pair/index validation | Recommended when ADRs are bilingual | `validate-adrs.sh` |
| Security | Dependency update automation | 1 | `.github/dependabot.yml` |
| Security | Container scanning | Required when containers exist | CI |
| Security | Code scanning | Recommended | CI |
| Security | Scorecard / supply-chain checks | Recommended for public OSS | workflow |
| Security | SECURITY policy | 1 | `SECURITY*.md` |
| Development | Formatter | 1 per language | tooling matrix |
| Development | Go formatter | `gofumpt` | `gofumpt` check |
| Development | Go static analysis | `go vet` + recommended analyzer | CI |
| Development | Test command | 1 documented command | `make test` or equivalent |
| Development | Unified task runner | Recommended | `Makefile` |
| Development | Code graph | Recommended for complex codebases | generated graph |
| Development | AI agent instructions | Recommended | `AGENTS.md`, `CLAUDE.md` |
| Release | Changelog | 1 | `CHANGELOG.md` |
| Release | Versioning policy | 1 | `VERSION*` / release docs |
| Release | Release workflow | Recommended | `.github/workflows/` |
| Release | Artifact verification | Recommended | digest/SBOM/provenance |
| Configuration | `.env.example` | Required when env config exists | `.env.example` |
| Localization | UI i18n | Required for UI projects | locale resources |
| Localization | `en-US` | 1 | locale resources |
| Localization | `ko-KR` | 1 | locale resources |

## Scoring

Score each applicable metric as follows and compute the percentage over applicable metrics only.

- **2** — implemented and automated where practical
- **1** — implemented manually / partially
- **0** — missing
- **N/A** — not applicable

| Score | Interpretation |
|---:|---|
| 90–100% | Production-ready OSS foundation |
| 75–89% | Healthy / minor gaps |
| 60–74% | Developing / improvement recommended |
| below 60% | Foundation work required |

## Reference Repositories

The source document cites openforge (cross-project ADR governance), narwhal (platform architecture, versions, lessons), nfs-quota-agent (bilingual documentation), kube-ready-box (bilingual README, AI/skill guidance), kubemetal (Makefile, release workflow, mistakes log), ldapium (security/release files, `.env.example`, Scorecard-oriented checks), clusterdeck (dedicated architecture document and ADRs), and dasomel.github.io (UI locale resources and ADRs). The architecture-document target now cites ClusterDeck and nfs-quota-agent, the ADR process cites OpenForge and KubeMetal, and the UI i18n rows rest on dasomel.github.io practice and the OpenForge i18n standard.

## How to Use

1. Copy the OpenForge project foundation.
2. Run this checklist and mark each metric `2`, `1`, `0`, or `N/A`.
3. Open an issue for each applicable `0` item.
4. Record intentional deviations in an ADR.
5. For shared defaults, link ADR → Standard → enforcement → adoption evidence.
6. Re-run the checklist before the first stable release.

## Automated Portfolio Compliance Audit

`templates/scripts/audit-portfolio.py` audits portfolio repositories and generates scorecards and GitHub issue manifests. At the base version the code defines 38 metric IDs across the AGENT, ARCH, CI, DOC, GH, SEC, DESIGN, and I18N families (the dashboard and scorecard show 35 from an earlier run); the full list and scoring are in the [Portfolio Audit Metric Catalog](/oss/en/openforge/reference/audit-metrics).

```bash
python3 templates/scripts/audit-portfolio.py
python3 templates/scripts/audit-portfolio.py --repo /path/to/repo
```

The repository's `docs/portfolio-scorecard.md` is a point-in-time snapshot, separate from the dashboard adoption figure (61.6% against a 70% target in `portfolio/projects.json`). See the [Portfolio Control Plane](/oss/en/openforge/portfolio) for the flow.

## Canonical Source

- [Reference Implementation Metrics](https://github.com/dasomel/openforge/blob/main/docs/reference-metrics.md)
- [Portfolio Scorecard](https://github.com/dasomel/openforge/blob/main/docs/portfolio-scorecard.md)
