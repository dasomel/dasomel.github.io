---
title: Research Evidence Collection
description: A standard for preserving reproducible engineering evidence during normal development — new and legacy evidence tracks, recording rules, a public evidence gate, the v1 schema, and recorder and backfill tools.
project: OpenForge
path: openforge/standards/research-evidence
order: 1054
lastModified: 2026-12-11
---

# Research Evidence Collection

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge projects preserve reproducible engineering evidence during normal development, so later empirical analysis, technical reports, and papers can be built from historical data instead of being reconstructed after the fact.

## Core Evidence

Capture automatically where practical:

- **Git history**: commits, PRs, issues, releases, contributors, change size, lead/cycle time
- **Verification**: test/lint/build counts, pass/fail/skip totals, duration, retries, flaky failures, exact revision and environment
- **Deployment/installation**: start/end timestamps, duration, success/failure stage, retries, environment profile, version
- **Reliability**: failure category, detection and recovery times, rollback/retry outcome, MTTR-compatible timestamps
- **Runtime**: CPU, memory, storage, network, startup/response latency
- **Agent-assisted development**: agent/tool/model identifier at product/version level, task type, attempts, success/failure, human interventions, review corrections, CI retries, final verification result
- **Releases/adoption**: release cadence, upgrade/migration results, compatibility checks

## New + Legacy Evidence Tracks

Every implementation, bug-fix, verification, release, experiment, and documentation task follows two tracks:

1. **New evidence**: capture measurements and results produced by the current task when practical.
2. **Legacy evidence on discovery**: when a task meets an existing QA report, test output, benchmark, CI result, lessons log, compatibility matrix, and so on, preserve the original and register and classify it for later analysis.

The portfolio-level legacy catalog is `portfolio/legacy-evidence-catalog.json` (schema `openforge-legacy-evidence-catalog/v1`). At the base revision it has 204 entries and an empty `pending_repositories` list. Each entry has `repository`, `path`, `evidence_date`, `evidence_class`, `evidence_strength`, `environment_scope`, `metrics_or_facts`, `limitations`, `future_paper_use`, `privacy_review`, and `availability`. Candidates come from `templates/scripts/inventory-legacy-evidence.py`, which also validates the catalog with `--validate`. Source artifacts are never moved or rewritten, and values that were never recorded (duration, resource use, agent intervention, token use, and so on) are never backfilled.

## Recording Rules

1. Prefer machine-generated structured records (JSON/JSONL/CSV, CI artifacts) over manually curated claims.
2. Every new measurement must be attributable to a timestamp, revision, test/workload definition, schema version, and environment metadata.
3. Preserve failed attempts and negative results.
4. Keep metric definitions stable; bump the schema/metric version when they change.
5. Never fabricate or infer historical values that were not observed.
6. Avoid measurement work that materially slows development unless the task requires it.
7. High-volume raw logs may use bounded CI artifact retention; durable records are committed when small.
8. Prefer append-only JSONL for longitudinal records; corrections are new linked records.

## Public Evidence Gate

Evidence stored publicly must contain no passwords, tokens, cookies, private keys, authorization headers, secret-bearing kubeconfig data, or accidental personal data. Before publishing:

1. Validate against the versioned schema when the artifact uses the canonical schema.
2. Run checks for credentials, keys, tokens, and personal data.
3. Review free-form fields so they do not become an unrestricted log sink.
4. Add an environment-specific disclosure review for third-party or non-public environments.
5. If an artifact cannot be reviewed safely, keep a safe summary instead of the raw content.

## Canonical Schema (v1)

```text
schema_version, timestamp, repository, revision, event_type, task_or_test,
result, duration_ms, environment, attempt, human_interventions,
review_corrections, ci_retries, metadata
```

`event_type` is a controlled value such as `build`, `test`, `install`, `deploy`, `runtime`, `recovery`, `agent_task`, `release`, or `benchmark`; `result` is one of `pass`, `fail`, `partial`, `cancelled`, or `skipped`. `duration_ms` is measured, never estimated. The schema lives at `schemas/research-evidence-v1.schema.json`. Explicit harness experiments use the separate Experimental Agent Harness Evaluation Profile.

## Tools

- **Recorder and validator**: copy `templates/scripts/record-evidence.py` and `check-research-evidence.py` to a project's `scripts/research/`. The validator checks the v1 schema, UTC timestamps, secret patterns, and that each revision exists as a local commit. Known historical invalid lines are listed in `research/evidence/known-invalid.json` as `{file, line, sha256, reason}`.
- **GitHub Actions backfill**: `templates/scripts/backfill-actions-evidence.py` reads completed workflow runs into a staging directory. Its `duration_ms` is the `updated_at - run_started_at` interval, not job execution time.
- **Weekly backfill**: `templates/workflows/research-evidence-backfill.yml` runs every Monday at 00:17 UTC. Delivery is set explicitly per repository with `EVIDENCE_DELIVERY` (`push` or `pr`). PRs made with `GITHUB_TOKEN` do not trigger other workflows, so the owner merges them.

```text
research/
  README.md
  evidence/YYYY-MM.jsonl
  experiments/<experiment-id>/
```

## Scope Exclusions

`portfolio/research-evidence-scope.json` records portfolio exclusions. At the owner's request, `dasomel/cka-lab` is excluded from evidence collection, backfill, and completeness audits; its existing historical artifacts stay intact.

## Canonical Source

- [Research Evidence Collection Standard](https://github.com/dasomel/openforge/blob/main/docs/research-evidence.md)
- [Legacy Evidence Catalog](https://github.com/dasomel/openforge/blob/main/docs/legacy-evidence-catalog.md)
- [Korean version](https://github.com/dasomel/openforge/blob/main/docs/research-evidence-ko.md)
