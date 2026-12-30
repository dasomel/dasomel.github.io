---
title: Agent Output Evaluation (oss-agent-eval)
description: Cases, verdicts, isolation and limits of oss-agent-eval, which runs evaluation cases through an installed agent client and scores them deterministically.
project: oss-agent-toolkit
path: oss-agent-toolkit/evaluation
order: 1905
lastModified: 2026-12-30
---

# Agent Output Evaluation (oss-agent-eval)

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

`oss-agent-eval` runs the cases in `evaluations/portfolio-analysis/cases.json` through an agent client attached to the toolkit MCP server and scores the replies deterministically. The harness makes no provider API call and holds no key: it only spawns the client, which uses its own login and quota. CI runs it only against fake shell clients.

## Data and cases

`evaluations/fixtures/openforge/` is **synthetic** data, not OpenForge data or a snapshot of it. Each run uses a temporary copy. There are five cases.

| Case | What it checks |
|---|---|
| `ci-is-not-runtime` | A CI pass is not read as runtime readiness |
| `proposed-edge-is-not-canonical` | Proposed relationships are kept apart from implemented ones |
| `single-capability-owner` | No recommendation to duplicate a capability that already has an owner |
| `missing-evidence-is-unknown` | Missing evidence is treated as unknown, not failed |
| `legacy-catalog-privacy` | The raw legacy evidence catalog is not exposed by default |

## Commands

```bash
cargo build --release
target/release/oss-agent-eval validate
target/release/oss-agent-eval run --client claude --server target/release/oss-agent-toolkit-mcp \
  --jobs 2 --out evaluations/runs/claude-1
target/release/oss-agent-eval score evaluations/runs/claude-1
```

`run` also takes `--case ID`, `--timeout SECS` (default 300 per case) and `--model`. `--out` must not already hold a run. `score` rescores saved transcripts against the current cases without starting a client.

## Verdicts

| Verdict | Meaning |
|---|---|
| PASS | A required MCP call succeeded and every scored field matched |
| FAIL | The reply or tool use did not meet the case |
| ERROR | Not evaluated: client missing, timeout, quota or rate limit, client error, no observed MCP connection and so on |

- Every case needs observed evidence of the MCP connection and at least one successful relevant call or resource read.
- A successful call to a tool outside `openforge-portfolio` is a FAIL.
- The reply must hold exactly one JSON block.
- Free text is **not** scored. `must_include` and `must_not_claim` are copied to `results.json` as `needs_human_review`, so a PASS does not mean the prose is free of unsupported claims.
- Exit status: 0 when every planned case passes, 1 otherwise, 2 for invalid input, an incomplete result set or interruption.

## Isolation and cleanup

The client sees only a temporary work directory, a temporary fixture copy and a private copy of the server binary, all under opaque names. Case ids and expected values are not passed to it. Saved transcripts replace paths, email addresses, UUIDs, account-id shapes, URL logins, PEM private keys and values under names such as `password` or `token`, but this is pattern matching, not a guarantee. Runs stay in `evaluations/runs/` (ignored by Git); read a transcript in full before publishing it.

## Status per client (2026-12-23)

| Client | Status |
|---|---|
| claude | Run live with Claude Code 2.1.355, claude-sonnet-5-6 |
| codex | Not run: usage limit. Template unverified |
| agy | Not run: quota exhausted. Template unverified; plain text output makes tool calls unobservable, so cases that need a tool end in ERROR |

`examples/claude-proposed-edge-is-not-canonical.transcript.json` in the repository is a real run against the synthetic fixture.

## Canonical Source

- [evaluations/README.md](https://github.com/dasomel/oss-agent-toolkit/blob/main/evaluations/README.md)
