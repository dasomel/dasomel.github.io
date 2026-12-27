---
title: Branch Protection & Hygiene
description: Required status checks before merging to main, protection models by project tier, gh CLI planning and verification scripts, and merged-branch cleanup rules.
project: OpenForge
path: openforge/standards/branch-protection
order: 1050
lastModified: 2026-12-27
---

# Branch Protection & Hygiene

> Based on OpenForge main 3bd605d (2026-12-22) · checked 2026-12-27

CI only guarantees quality when merges to the canonical branch (`main`) are gated on passing status checks. This standard sets the baseline required checks for OpenForge-aligned repositories and balances assurance with maintainer velocity according to the risk-based governance of [ADR-0003](https://github.com/dasomel/openforge/blob/main/docs/adr/0003-risk-based-oss-security-governance.md).

## Required Status Checks

| Check context | Workflow/tool | Scope |
|---|---|---|
| `markdown` | `markdown.yml` | `-ko.md` naming convention and root bilingual pairs |
| `repository-check` | `ci.yml` | mandatory OSS files (`README.md`, `LICENSE`, `SECURITY.md`, etc.) |
| `adr-validation` | `ci.yml` | ADR pairs, status, date, index sync (ADR repositories) |
| `supply-chain` | `ci.yml` | dependency intake policy, immutable action SHA pins |
| `compliance-tests` | `ci.yml` | unit and smoke tests for the compliance engine |
| `rust-quality` | `ci.yml` | Rustfmt, Clippy, tests, release build, ontology validation, committed-wiki check (Rust repositories) |
| `portfolio-validation` | `ci.yml` | portfolio registry, generated outputs and governance evidence (`openforge`) |
| `agent-contract` | `ci.yml` | strict audit of the agent instruction and skill contract |
| `test` / `build` | project-specific CI | unit tests, static analysis, artifact build |

## Models by Project Tier

- **Tier 1 — canonical standards and production libraries** (`openforge`, `narwhal`, `ldapium`): `main` protected, strict status checks, enforce-admins recommended, linear history/squash merges. PR reviews optional for solo maintainers and recommended for multi-contributor projects.
- **Tier 2 — active desktop and platform operators** (`clusterdeck`, `kubemetal`): `main` protected, status checks required, direct pushes restricted.
- **Tier 3 — experimental labs** (`cka-lab`): advisory/CI-backed, maintainer review with local verification before merge.

## Planning and Verification

```bash
# dry-run: inspect active check runs and readiness
bash templates/scripts/plan-branch-protection.sh OWNER/REPO main
# apply the baseline protection rule (requires repository admin)
bash templates/scripts/plan-branch-protection.sh OWNER/REPO main --apply
```

The planner enforces only check names observed on the branch's latest commit. `rust-quality`, `portfolio-validation` and `agent-contract` apply only to repositories that run them.

`--apply` keeps every check already required and adds the planned ones, and stops without changes if the existing protection cannot be read. It does not preserve other protection settings: it sets strict status checks, turns admin enforcement off, removes pull request review requirements and push restrictions, and leaves unspecified options at GitHub defaults. Review those settings before applying to an already protected branch.

`check-branch-protection.sh` audits the current protection state.

## Branch Hygiene

- `main` (the default branch), protected/release branches, branches with an open PR, and fork branches are never deleted automatically.
- A same-repository PR head may be deleted automatically only when `pull_request.merged == true`.
- Unmerged closed branches may hold unpublished work and are removed only after explicit review.
- Never infer disposability from branch age alone; record that the branch is the head of a merged PR, generated output superseded by a newer canonical PR, or explicitly abandoned by a maintainer.

| Class | Examples | Retention |
|---|---|---|
| default | `main` | permanent |
| release | `release/*` | intentional, reviewed |
| work branches | `feat/*`, `fix/*`, `docs/*`, `refactor/*`, `chore/*` | until PR merged/closed review |
| generated audit/status | `agent-audit/*`, `portfolio-status/*` | delete after merge/supersession |
| dependency automation | `dependabot/*` and equivalents | provider/PR lifecycle |
| temporary | `tmp`, `test/*` | as soon as no longer required |

The reusable `templates/github/cleanup-merged-branch.yml` runs only for merged same-repository PRs, requests only `contents: write`, and rejects the default branch.

## Canonical Source

- [Branch Protection and Required Status Checks Standard](https://github.com/dasomel/openforge/blob/main/docs/branch-protection.md)
- [Branch Hygiene](https://github.com/dasomel/openforge/blob/main/docs/branch-hygiene.md)
