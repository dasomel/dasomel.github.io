---
title: GitHub Standard
description: Issue types, pull request expectations, short-lived branches, and Conventional Commits.
project: OpenForge
path: openforge/standards/github
order: 1013
lastModified: 2026-12-11
---

# GitHub Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge projects use GitHub as the primary system for collaboration and change management.

## Baseline Rules

- **Issues**: capture requirements, decisions, and implementation scope before substantial changes. Recommended types are Bug, Feature, Architecture, Documentation, Dependency, and Security. The OpenForge repository itself keeps bug report, feature request, and architecture templates under `.github/ISSUE_TEMPLATE/`.
- **Pull requests**: submit meaningful changes through a PR when review or collaboration is expected. A PR explains the problem and solution, links issues, describes tests, includes needed documentation updates, and keeps commits focused.
- **Branches**: prefer short-lived branches such as `feat/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`, and `docs/<name>`. Post-merge cleanup is covered in [Branch Protection & Branch Hygiene](/oss/en/openforge/standards/branch-protection).
- **Commits**: prefer Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`).

## PR Template

`templates/github/pull_request_template.md` has sections for change type, change contract, change impact, **Documentation / Blog impact**, and validation. The documentation/blog section asks the per-PR question from the [Documentation Freshness standard](/oss/en/openforge/standards/documentation-freshness) (`none` / `updated` / `follow-up-required`). An ownership example for security-sensitive paths is in `templates/github/CODEOWNERS.security-sample`.

## Canonical Source

- [GitHub Standard](https://github.com/dasomel/openforge/blob/main/docs/github.md)
