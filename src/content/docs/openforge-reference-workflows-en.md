---
title: Workflow and Automation Reference
description: GitHub Actions workflows of the OpenForge repository, reusable workflows and the composite action called by downstream repositories, calibration workflows, scheduled jobs and draft issue-processing automation.
project: OpenForge
path: openforge/reference/workflows
order: 1059
lastModified: 2026-12-28
---

# Workflow and Automation Reference

> Based on OpenForge main b5141b2 (2026-12-27) · checked 2026-12-28

This page covers the automation in `.github/workflows/` and `.github/actions/`. Workflow templates that downstream repositories copy (`templates/workflows/`, `templates/github/`) are on the [Template Catalog](/oss/en/openforge/templates). This repository's workflows pin external actions to commit SHAs. Most have `contents: read` as top-level permission, and only workflows that need to write, such as release and audit refresh, declare those permissions.

## Reusable workflows and action (for downstream repositories)

### `agent-contract-gate.yml` (`workflow_call`)

Runs `audit-agent-skills.py` on PRs and `main` pushes (the template's triggers) that change agent instruction or skill contracts. Downstream repositories copy `templates/github/agent-contract-gate.yml`, which calls `dasomel/openforge/.github/workflows/agent-contract-gate.yml`.

| Input | Default | Description |
|---|---|---|
| `python-version` | `3.11` | Python used to run the dependency-free audit scripts |
| `openforge-ref` | `main` | OpenForge ref the audit scripts are pulled from |
| `strict` | `true` | Escalates advisory contract findings to failures; `false` reproduces the report-only severities of the central audit |
| `paths-filter` | `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/`, `.agents/skill-evals/`, `skills/*/SKILL.md`, `Makefile`, `package.json` | Regex matched with `grep -E` per changed path to decide whether the audit runs |

### `publish-project-status.yml` (`workflow_call`)

Lets a downstream repository publish verified status to OpenForge as a reviewable PR. It fails if the calling repository differs from the `repository` input, then builds the payload, validates, applies and regenerates portfolio state, pushes a status branch and opens a PR. If a project already has an open automation PR, it is updated with a fast-forward commit and a new body instead (`scripts/publish-automation-pr.py`). A new PR is opened when none is open or the branch carries commits not made by the bot, an older run publishes nothing, and nothing is force-pushed, closed or deleted. Because a `development_status` change alters the wiki page and `index.md`, it installs Rust, regenerates `wiki/` and commits it too.

| Input | Required | Description |
|---|---|---|
| `project` | yes | OpenForge project ID |
| `repository` | yes | Calling repository (`owner/name`) |
| `development_status` | yes | Lifecycle status |
| `milestone`, `progress_percent` | no | Milestone or capability identifier, progress (0–100) |
| `capabilities_json`, `relationships_json` | no | JSON object of verified capabilities (default `{}`), JSON array of proposed relationship changes (default `[]`) |
| `revision`, `evidence_workflow_url` | no | Verified revision (defaults to the calling workflow SHA), URL of the verification run |
| `security_evidence`, `runtime_evidence` | no | `pass`/`fail`/`partial`/`not-run`/`not-applicable`, only when freshly verified for this revision |

It requires the secret `OPENFORGE_STATUS_TOKEN`, a narrowly scoped token that can push a branch and open a PR in OpenForge. The token is kept away from third-party build code: a token-free `resolve` job first fixes the OpenForge commit and the artifact name; the `build` job, which runs `cargo`, has neither a token nor Actions cache access (`cache-mode: none`) and hands over only a patch and the status report as a one-day artifact; the `publish` job downloads the artifact before any checkout, accepts the patch only for the published paths (the two portfolio JSON files, the three generated `docs/portfolio-*.md` files and `wiki/` pages), runs the publisher script from the workflow's own commit (`job.workflow_sha`) and gives the token to its last step alone. The PR body has mentions and issue references broken and fails above 60000 bytes. The artifact content is produced by unprivileged code, so review the PR before merging. Callers pinned to an older SHA stay exposed, and keep opening a new PR per run, until they bump the pin.

### `.github/actions/agent-eval` (composite action)

`OpenForge Agent Eval Gate` runs `templates/scripts/agent-eval-gate.py` relative to the action path. Inputs are `trace` (required, `openforge-agent-trace/v1`), `baseline` (required, trusted `openforge-agent-eval/v1`), `current-out` (default `.agents/evals/current-eval.json`) and `comparison-out` (default `.agents/evals/comparison.json`). The repository docs say to reference the action by an immutable commit SHA and to remove a downstream repository's local evaluator only after the local and reusable gates are shown to agree.

## CI for this repository

| Workflow | Trigger | Content |
|---|---|---|
| `ci.yml` | push, PR | Required files and the Korean filename convention, ADR validation, supply-chain contracts and SHA-pinned actions, Rust fmt, clippy, ontology validate/graph, wiki `export --check`, tests, release build and 14-day `Cargo.lock` cooling, audit engine unit tests and a fixture smoke test, agent contract, and validation of the portfolio registry, generated outputs, evidence age (warn only), status example, maintenance, audit matrix, legacy evidence, security readiness, external contributions and skill catalog (offline, plus remote digests and evidence on pushes to `main` and on PRs changing the catalog or its rules), plus warn-only version matrix and wiki narrative freshness checks (with full git history) |
| `markdown.yml` | push, PR | Markdown filename convention and language pairs for root user-facing documents |
| `rust.yml` | PRs touching Rust paths, main push | `cargo fmt --check`, clippy `-D warnings`, tests (`--locked`), static and L2 self-assessment of this repository (`--fail-under 1`), native builds for four targets |
| `release-rust.yml` | `v*` tag push | Publishes `openforge` binary tarballs and `.sha256` files for four targets to a GitHub release |
| `research-evidence.yml` | changes to `research/` or research scripts | Validates research evidence |
| `agent-005-pilot-portfolio.yml` | PRs changing the related scripts or `templates/agent-eval/`, manual | Checks out Narwhal, KubeMetal and nfs-quota-agent, audits AGENT-005, and runs the reusable gate on a KubeMetal trace |

## Assessment rule calibration

| Workflow | Content |
|---|---|
| `calibration.yml` | Assesses Narwhal and NFS Quota Agent at pinned commits with the `kubernetes-platform` profile and calibrates against reviewed expectations, calibrates L2 execution with NFS Quota Agent, and replays recorded core, security and resilience runtime fixtures |
| `runtime-*-calibration.yml` | Healthy/degraded fixture calibration per runtime rule group: autoscaling, extended (observability, GitOps, restore), scheduling, stability, storage-recovery (CSI, post-restore) |

Runtime calibration jobs put `examples/runtime-fixtures/<fixture>/kubectl` first on PATH so `openforge assess --runtime` runs against recorded responses without a real cluster, then compare with `examples/calibration/runtime-*.json` through `openforge calibrate` and upload the reports as artifacts. They run on PRs matching their path filters and on manual dispatch.

## Scheduled jobs

| Workflow | Schedule (UTC) | Content |
|---|---|---|
| `portfolio-freshness.yml` | Mondays 03:23 | `generate-portfolio.py --check-freshness`; stale evidence fails, evidence that is only expiring is annotated |
| `research-evidence-backfill.yml` | Mondays 00:17 | Backfills research evidence from Actions history, validates it and delivers it as a PR from the fixed bot branch `bot/research-evidence-backfill`; runs only on the default branch |
| `refresh-agent-audit.yml` | 1st of each month 03:23, pushes changing the audit scripts, manual | Clones priority repositories, regenerates the revision-bound audit matrix and opens a review PR when the state changed (or updates the open refresh PR) |
| `version-matrix-freshness.yml` | Mondays 03:41, manual | Runs `check-version-matrix.py` in strict mode: a pinned version past EOL or an invalid matrix fails, warnings alone pass. Read-only permissions |

## Manually dispatched automation

### Ontology research (`ontology-research.yml`)

`workflow_dispatch` only. It runs `scripts/ontology/research.py` for read-only analysis of `max_repos` portfolio repositories (a choice of 1, 5, 8 or 13; default 1) and uploads the result as an artifact kept for 14 days. It needs the `ANTHROPIC_API_KEY` secret and every run is billed; its findings are proposals for human review, not approved ontology changes.

With the input `propose_wiki` (default `false`) it also drafts [wiki](/oss/en/openforge/ontology) narratives for the analyzed projects. A separate `propose-wiki` job that never receives the API key (`contents` and `pull-requests` write) applies the drafts, checks that only `wiki/projects/*.md` changed and runs `ontology export --check`, then opens a draft PR. Without `OPENFORGE_STATUS_TOKEN` it uses `github.token`, and CI does not start automatically.

### Claude issue worker (`claude-issue-worker.yml`, Class D draft)

`workflow_dispatch` only, with empty default permissions. With the input `auth_only` (default `true`) it only exchanges GitHub OIDC and Claude WIF tokens and checks the read-only Models API (`scripts/verify-claude-wif.py`), with no model generation or issue writes. With `false` it picks the oldest open issue labeled `ai-ready` (if that issue already has a `claude/issue-<number>` PR, the run does no work instead of moving on to the next issue) and asks for one narrow fix, tests and one draft PR within a 25-minute timeout, `--max-turns 20` and `--max-budget-usd 2`. Changes to workflows, credentials and auth/RBAC boundaries are forbidden, and merging stays with a human. It needs the variables `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID` and `ANTHROPIC_WORKSPACE_ID` (the `auth` check fails if any of the four is missing).

### ORCA issue loop (`scripts/orca-loop/`, Class C draft)

A standard-library-only Python tool that uses the Orca app's `orca` CLI to find open issues across the `portfolio/projects.json` repositories, prioritize them, run coding agents in local worktrees and verify the result with tests. It merges, closes or deploys nothing.

| Command | Action |
|---|---|
| `discover` | Open issue count per repository |
| `plan [--limit N]` | Ranked queue and skip reasons (no side effects, default 20) |
| `models [--severity ...]` | Model candidates, quota and current choice (default `medium`) |
| `tick [--dry-run] [--precheck]` | One step of the state machine |
| `run [--max-ticks N] [--interval S]` | Repeated ticks (default 60-second interval) |
| `status`, `reset-model NAME`, `unblock OWNER/REPO#N` | State summary, clear a cooldown, release a blocked issue |
| `install-automation [--workspace ...] [--cron ...]`, `uninstall-automation` | Run `tick` periodically as an Orca automation (default `*/15 * * * *`) |

- Common options are `--config` (JSON, example `config.example.json`) and `--state-dir` (default `${XDG_STATE_HOME:-~/.local/state}/openforge/orca-loop`); state is kept in `state.json` and an append-only `history.jsonl`.
- Trust gate: because issue text becomes agent input, only issues written by `trusted_authors` (default: the login resolved through `gh`) or carrying a `trust_labels` label (default `ai-ready`) are processed.
- Main configuration defaults: `max_attempts` 3, `max_transient` 10, `agent_timeout_s` 5400, `test_timeout_s` 1800, `publish` `local` (`draft-pr` is opt-in), agent preference `codex`, `antigravity`, `copilot`, `claude`. Model IDs are not in the code; they come from `orca agent models`.
- The worker must write `.orca-loop/result.json` (options, chosen approach with rationale, tests); the loop checks for a new commit and a clean tree, then re-runs the repository test command itself.

## Canonical Source

- [`.github/workflows/`](https://github.com/dasomel/openforge/tree/main/.github/workflows) · [`.github/actions/agent-eval/`](https://github.com/dasomel/openforge/tree/main/.github/actions/agent-eval)
- [Agent Evaluation Operations](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation-operations.md) · [Ontology Research](https://github.com/dasomel/openforge/blob/main/docs/ontology-research.md)
- [Claude Issue Worker](https://github.com/dasomel/openforge/blob/main/docs/claude-issue-worker.md) · [ORCA Issue Loop](https://github.com/dasomel/openforge/blob/main/docs/orca-issue-loop.md)
