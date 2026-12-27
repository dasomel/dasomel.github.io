---
title: Script Reference
description: Purpose and arguments of the audit, validation and evidence scripts under templates/scripts and scripts/ — portfolio, agent contracts, trace evaluation, supply chain and research evidence.
project: OpenForge
path: openforge/reference/scripts
order: 1058
lastModified: 2026-12-28
---

# Script Reference

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

Besides the Rust CLI, OpenForge's tooling is split between `templates/scripts/` (reusable scripts that downstream repositories copy or call remotely) and `scripts/` (specific to this repository). Python scripts print the same argument list with `python3 <path> --help`. The meaning and verdict rules behind each script are on the linked standard pages.

## Portfolio registry and audit

| Script | Purpose and arguments |
|---|---|
| `audit-portfolio.py` | Audits repositories against reference metrics, agent engineering, design system, ADR, security, supply chain and CI criteria. `--config` (YAML/JSON portfolio config), `--workspace-root`, `--repo` (one name or path), `--baseline` (compare with a previous JSON report), `--issue-mode area\|single` (default `area`), `--history-dir`, `--json-out` (default `docs/portfolio-audit-report.json`), `--scorecard-en`/`--scorecard-ko` (default `docs/portfolio-scorecard*.md`), `--issues-dir` (default `docs/gap-issues`), `--summary-only` (writes no files) |
| `audit-agent-behaviors.py` | Deprecated compatibility entry point; it simply runs `audit-portfolio.py` (AGENT-004 is now registered there). |
| `agent_behavior_metric.py`, `agent_operational_metric.py` | Not CLIs: modules used by `audit-portfolio.py` to register the AGENT-004 (behavior specification) and AGENT-005 (operational evaluation profile) metrics |
| `generate-portfolio.py` | Generates and validates the dashboard, architecture and impact views from `portfolio/*.json`. `--check` (fail if outputs are stale), `--validate-only`, `--validate-status FILE` (validate one status payload), `--check-freshness` (age-check status and security evidence: 1 stale, 3 only expiring), `--today YYYY-MM-DD`, `--warn-only` (warnings only, exit 0) |
| `apply-portfolio-status.py` | Applies one verified `openforge-project-status/v1` payload to the registry. `--allow-non-passing-ci` (payloads whose `evidence.ci` is not pass are rejected by default), `--report PATH` (Markdown report of the revision transition, evidence/capability downgrades and unchanged-claim flags) |
| `validate-portfolio-maintenance.py` | Validates maintenance and lifecycle governance metadata (no arguments) |
| `validate-external-contributions.py` | Validates the external-contributions registry. `path` (default `portfolio/external-contributions.json`), `--now` (upper bound for observed_at, UTC), `--validate` (the default behavior) |
| `validate-security-readiness.py` | Validates security-readiness records. `paths` (default `portfolio/security-readiness/*.json`), `--today` (expiry reference), `--now`, `--validate` (the default behavior) |
| `import-scorecard.py` | Applies OpenSSF Scorecard v5 JSON to a security-readiness record. `--record`, `--scorecard`, `--write` (otherwise only prints the result) |
| `validate-skill-catalog.py` | Validates the skill catalog. `path` (default `portfolio/skill-catalog.json`), `--verify-remote` (re-fetch pinned commits with `gh`, check digests and the evidence content of `verified`/`stable` entries; needs network), `--compute` (compute `skill_md_sha256`/`tree_sha256` for one skill; the catalog is edited by hand) |
| `inventory-legacy-evidence.py` | Finds references to existing evidence in a repository and reconciles them with the legacy evidence catalog. `--repo`, `--repository`, `--catalog` (alias `--config`), `--refresh` (replace that repository's entries), `--validate` |
| `check-version-matrix.py` | Validates `portfolio/version-matrix.json` offline and flags due upgrades. `--matrix`, `--projects`, `--now YYYY-MM-DD`, `--warn-only`. Exit codes: 0 clean, 1 invalid matrix or a pinned version past EOL, 3 warnings only |

Related pages: [Portfolio Audit Metric Catalog](/oss/en/openforge/reference/audit-metrics), [Portfolio Control Plane](/oss/en/openforge/portfolio), [Reference Implementation Metrics](/oss/en/openforge/reference/metrics), [Security Readiness Evidence](/oss/en/openforge/standards/security-readiness-evidence), [Agent Skills](/oss/en/openforge/standards/agent-skills)

## Agent contract and instruction audits

| Script | Purpose and arguments |
|---|---|
| `audit-agent-engineering.py` | Compares repository instructions with executable controls (`openforge-agent-audit/v1`). `--repo` (local path), `--repository owner/name`, `--out` |
| `audit-agent-skills.py` | Audits agent instruction and Agent Skills hygiene. `path` (default `.`), `--json`, `--strict` (escalates advisory contract findings to a non-zero exit) |
| `audit-instruction-debt.py` | Audits model-agnostic instruction debt. `path`, `--json` |
| `swallowed_failure_detector.py` | Detects validators whose failure is always discarded (`\|\| true`, `\|\| :`, `\|\| exit 0`, a make recipe prefixed with `-`, `continue-on-error: true`, `set +e` over an exit status that is never read). `path`, `--json` |
| `generate-agent-audit-matrix.py` | Generates the revision-bound portfolio agent audit matrix. `--repo` (repeatable), `--validate` (validate the committed matrix), `--check` (fail if generated output differs from the committed files) |
| `validate-behaviors.sh` | Checks `BEHAVIOR.md` frontmatter. Takes a directory (default `.agents/behaviors`) and checks that `name` equals the directory name and that `description` is present |

The detector does not report cases such as `grep ... || true`, where a non-zero exit means "no match" and is data. It is deliberately conservative: cleanup and probe commands (`rm`, `docker rm`, `kubectl delete`, `curl`, `find`) and programs not in its table are not reported. Related page: [Agent Engineering](/oss/en/openforge/standards/agent-engineering)

## Agent traces and behavior evaluation

| Script | Purpose and arguments |
|---|---|
| `record-agent-event.py` | Appends one structured event to a trace. `--trace`, `--trace-id` (default `agent-task`), `--task`, `--type`, `--summary`, `--scope`, `--evidence` (repeatable), `--state A\|B\|C`, `--next`, `--approved`, `--provenance`, `--reviewed` |
| `evaluate-agent-trace.py` | Deterministic behavior evaluation. `trace`, `--out` |
| `compare-agent-evals.py` | Regression comparison of two eval results. `baseline`, `current`, `--out` |
| `agent-eval-gate.py` | Gate combining evaluation and comparison; fails only on regression from the trusted baseline. `--trace`, `--baseline`, `--current-out` (default `.agents/evals/current-eval.json`), `--comparison-out` (default `.agents/evals/comparison.json`), `--scripts-dir` |
| `bind-agent-verification.py` | Runs a real command and records the result in strict verification events. `--trace`, `--event-id` (repeatable), `--out`, then the command. It writes `status` (`passed`/`failed`), `commandExitCode` and a `runtime:command-exit-<code>` evidence entry, passing a command failure on to the evaluator instead of hiding it. |
| `check-agent-trace-requirement.py` | Checks that a change touching policy-defined high-risk paths adds a trace in the same diff. `--policy`, `--changed-files` (newline-delimited paths), `--report-out` |
| `check-agent-trace-evidence.py` | Correlates high-risk changes with the trace's `changeContext.paths` and scoped, typed verification evidence. `--policy`, `--changed-files`, `--trace` (repeatable), `--report-out` |
| `compare-agent-harness-runs.py` | Validates and summarizes experimental harness datasets. `datasets` (several files from the same cohort), `--out` |
| `skill-install.py` | `plan`/`install`/`update`/`rollback`/`verify`/`snapshot` for catalog-pinned skills. Common `--target`, `--catalog`. `--id` (required except for `verify`; repeatable for `snapshot`), `install --yes`, `update --approve-commit SHA` (dry run without it), `--from-snapshot PATH` for `plan`/`install`/`update`, `snapshot --out`. Online `plan`/`install`/`update`/`snapshot` refuse invalid evidence at the pinned commit without `--allow-untrusted` ([Agent Skills](/oss/en/openforge/standards/agent-skills)) |

Related page: [Agent Behavior Evaluation](/oss/en/openforge/standards/agent-evaluation)

## Supply chain and repository contracts

| Script | Purpose and arguments |
|---|---|
| `check-mutable-inputs.py` | Rejects mutable references in the given files or directories: `uses:` refs that are not 40-character commit SHAs, `:latest` image tags, `/releases/latest` downloads, and a SHA-pinned `dtolnay/rust-toolchain` without a toolchain input |
| `verify-supply-chain.sh` | Checks that the supply-chain contract files exist (supply-chain, change-management and plugin standards, dependency and plugin policies, trusted plugin catalog, supply-chain workflow), the immutable checkout placeholder, and `ownership_is_not_trust: true` |
| `verify-toolchain.sh` | Placeholder script to fill with ecosystem-specific version checks |
| `plan-branch-protection.sh OWNER/REPO [BRANCH] [--apply]` | Compares the branch's check-runs with the baseline and plans protection rules. Enforces only checks observed on the branch. Dry-run by default; changes only with `--apply`, keeping checks already required ([Branch Protection](/oss/en/openforge/standards/branch-protection)). Needs `gh` |
| `check-branch-protection.sh OWNER/REPO [BRANCH]` | Shows whether the branch is protected and its settings. Branch defaults to `main` |
| `validate-adrs.sh` | Validates the ADR contract files (`docs/adr/README*.md`, the decision-management standard, `templates/ADR*.md`) and ADR file pairs |
| `validate-doc-impact.py` | Validates a documentation/blog impact declaration for a change. `declaration`, `--changed` (repeatable), `--changed-file-list`. Example: `templates/documentation-impact.example.json` |
| `scripts/check-cargo-cooling.py` | Fails when a registry crate in `Cargo.lock` was published less than N days ago. `--lockfile` (default `Cargo.lock`), `--min-age-days` (default 14), `--today`, `--cache` (crates.io lookup cache), `--allow` (exception for one exact version with an expiry date, repeatable), `--format text\|json`. An expired `--allow` fails only while its version is still below the minimum age; once it has matured it only warns to remove it |

Related pages: [Supply Chain Security](/oss/en/openforge/standards/supply-chain), [Branch Protection](/oss/en/openforge/standards/branch-protection), [Decision Management](/oss/en/openforge/standards/decision-management), [Documentation Freshness](/oss/en/openforge/standards/documentation-freshness)

## Research evidence

| Script | Purpose and arguments |
|---|---|
| `record-evidence.py` | Runs a command and appends one schema-conformant research evidence record. `--task`, `--event-type` (`build`, `test`, `install`, `deploy`, `runtime`, `recovery`, `agent_task`, `release`, `benchmark`, `verification`), `--environment`, `--attempt` (default 1), `--human-interventions`, `--review-corrections`, `--ci-retries` (default 0), optional metadata (`--pass-count`, `--fail-count`, `--skip-count`, `--warning-count`, `--cpu-time-ms`, `--peak-memory-mib`, `--storage-bytes`, `--artifact-digest`, `--failure-stage`, `--recovery-result`), then the command |
| `check-research-evidence.py` | Validates append-only research evidence. `--root` |
| `backfill-actions-evidence.py` | Backfills evidence records from real GitHub Actions run history. `--repo-root`, `--output-dir` (default `<repo-root>/research/evidence`), `--since YYYY-MM-DD`, `--exclude-path` (workflow file, repeatable), `--dry-run` |

The three scripts exist with the same content in `templates/scripts/` and `scripts/research/`. `make research-check` at the repository root runs `scripts/research/check-research-evidence.py`. Related page: [Research Evidence Standard](/oss/en/openforge/standards/research-evidence)

## Repository-only scripts (`scripts/`)

| Script | Purpose and arguments |
|---|---|
| `scripts/verify-claude-wif.py` | Verifies GitHub OIDC → Claude workload identity federation (WIF) → a read-only Models API call, without model inference. Used by the `auth` job of the Claude issue worker. No arguments |
| `scripts/publish-automation-pr.py` | Publishes generated files as one automation PR (updates the open one, otherwise opens a new one). `--repo`, `--prefix`, `--suffix`, `--title`, `--message`, `--body-file`, then the paths to publish. The push target is the `PUSH_REMOTE` environment variable (default `origin`). Exit codes: 0 done or nothing to do, 3 branch pushed but PR creation failed |
| `scripts/ontology/research.py` | Read-only analysis of portfolio repositories through the Anthropic Messages API, proposing ontology candidates. `--max-repos` (default 13), `--output-dir`, `--repo-root`, `--wiki-drafts` (draft project narratives). Needs `ANTHROPIC_API_KEY`; picks the newest active Sonnet from the Models API (read from the id when there is no `line` field), falling back to Opus and then Haiku |
| `scripts/ontology/wiki_narrative.py` | Writes drafts only into empty or still-draft project narrative blocks and never touches reviewed text. `--wiki-dir`, `--drafts-dir`, `--check-changes` (reject changes outside project pages), `--repo` |
| `scripts/ontology/check_wiki_freshness.py` | Warns about waiting drafts, reviewed text older than its facts, and long-unchanged text. `--wiki-dir`, `--now`, `--draft-max-age-days` (default 14), `--review-max-age-days` (default 180), `--warn-only`. Exit codes: 0, 1 (unusable input or shallow clone), 3 (warnings) |
| `scripts/ontology/certify_terms.py` | Lets a maintainer who has reviewed them mark `proposed` entries `certified` in bulk (no commit or PR). `--by` (required; bot and AI names refused), `--date`, `--note`, `--hold`, `--expect` (default 147), `--dry-run`, `--root` |
| `scripts/orca-loop/orca-loop.py` | Issue-processing loop CLI (see [Workflow and Automation Reference](/oss/en/openforge/reference/workflows)) |

## Canonical Source

- [`templates/scripts/`](https://github.com/dasomel/openforge/tree/main/templates/scripts)
- [`scripts/`](https://github.com/dasomel/openforge/tree/main/scripts)
- [Agent Engineering Audit](https://github.com/dasomel/openforge/blob/main/docs/agent-engineering-audit.md) · [Agent Evaluation Operations](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation-operations.md)
