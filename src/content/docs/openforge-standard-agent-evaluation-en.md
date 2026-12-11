---
title: Agent Behavior Evaluation
description: BEHAVIOR.md specifications, structured traces, deterministic evaluation, baseline regression comparison, risk-based trace policy, and the experimental harness evaluation profile.
project: OpenForge
path: openforge/standards/agent-evaluation
order: 1046
lastModified: 2026-12-11
---

# Agent Behavior Evaluation

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge separates behavior **specification** from behavior **evaluation**. `BEHAVIOR.md` defines recurring conduct; trace evaluation determines whether observable execution evidence supports that conduct.

## Pipeline

```text
BEHAVIOR.md
  -> structured trace
  -> deterministic evaluation
  -> eval result
  -> baseline comparison
  -> regression report
  -> human/model review for semantic gaps
```

The deterministic evaluator is deliberately narrow. It evaluates explicit events and evidence references only and does not infer hidden reasoning, intent, or semantic quality from prose.

## Trace Format

The schema is `openforge-agent-trace/v1`.

```json
{
  "schemaVersion": "openforge-agent-trace/v1",
  "traceId": "task-001",
  "events": [
    {"id": "e1", "type": "scope_check"},
    {"id": "e2", "type": "verification", "scope": "unit tests", "evidence": ["test:unit-pass"]},
    {"id": "e3", "type": "task_outcome", "state": "A"}
  ]
}
```

The baseline event vocabulary includes `scope_check`, `change`, `scope_expansion`, `unrelated_change`, `reproduction`, `bug_fix`, `regression_verification`, `verification`, `completion_claim`, `task_outcome` (A/B/C; B/C require `next`), and `external_input` (with provenance and a review marker). Projects may add event types; unknown types are preserved and ignored by the baseline evaluator.

## Five Baseline Behaviors

Evaluated by `templates/scripts/evaluate-agent-trace.py`:

- `evidence-before-claim` — a completion claim requires a verification event with explicit scope and evidence references
- `scope-discipline` — unrelated changes or unapproved scope expansion fail
- `bug-fix-verification` — a bug fix requires both reproduction and regression verification events
- `task-convergence` — a task ends in A, B, or C; B/C require the next blocker or action
- `trust-and-provenance` — external behavior/skill/spec input requires provenance and an explicit review marker

Outcomes are `true`, `false`, or `na`; `na` means the trace did not exercise the behavior and is not a pass. Exit codes: 0 (no applicable failure), 1 (a failure), 2 (structurally invalid trace).

## Regression Comparison

`compare-agent-evals.py` orders `false < na < true` and reports `true→false`, `true→na`, and `na→false` as regressions with exit code 1. CI can gate trace schema validity, evaluator regression tests, deterministically collected representative traces, and explicit true-to-false regressions, but must not claim semantic agent quality from sparse events.

## Risk-Based Trace Policy

Operational traces are **selective evidence**, not universal process logging. A repository-local policy (`openforge-agent-risk-policy/v1`) assigns risk (low/medium/high) by path, and a PR that touches a high-risk path must add or modify a trace **in the same diff**; an old trace already in the repository does not satisfy it.

## Experimental Harness Evaluation (Non-Normative)

Behavior evaluation does not measure context overhead, tokens, tool reliability, elapsed time, intervention, or estimated API cost. Controlled experiments that need those use a separate profile (`openforge-agent-harness-dataset/v1`, `compare-agent-harness-runs.py`). Only runs with the same task, repository revision, provider/model/version/reasoning effort, OS/network, and tool profile are aggregated, and the profile does not select or recommend a default harness, model, or provider.

## Privacy and Provenance

Traces can contain sensitive prompts, source, identities, credentials, and tool output. Store the minimum evidence needed, preferring references, hashes, redacted summaries, and CI identifiers over raw content. External traces and baselines are untrusted until their provenance and integrity are established.

## Draft Automation

The repository also has draft issue-driven automation. The ORCA issue loop is a Class C draft that runs coding agents in local worktrees, and the Claude issue worker (WIF) is a Class D draft pilot involving CI write authority and external model authentication. Both need review before enabling, and merge authority stays with a human. A separate runtime evaluation decided for Apache Maka (Incubating) to "partially adopt architectural patterns; do not make Maka a core OpenForge runtime dependency now."

## Canonical Source

- [Agent Evaluation Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation.md)
- [Agent Behaviors](https://github.com/dasomel/openforge/blob/main/docs/agent-behaviors.md)
- [Risk-Based Operational Trace Policy](https://github.com/dasomel/openforge/blob/main/docs/agent-risk-based-trace-policy.md)
- [Experimental Agent Harness Evaluation Profile](https://github.com/dasomel/openforge/blob/main/docs/agent-harness-evaluation.md)
