---
title: Agent Engineering Standard
description: Treating repository instructions as an engineering control — the layered instruction model, root AGENTS.md rules, scope discipline, evidence-backed completion, and the A/B/C convergence model.
project: OpenForge
path: openforge/standards/agent-engineering
order: 1043
lastModified: 2026-12-28
---

# Agent Engineering Standard

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge treats repository instructions as an **engineering control**, not a dumping ground for every coding preference. The related decisions are [ADR-0008](https://github.com/dasomel/openforge/blob/main/docs/adr/0008-layer-agent-instructions-and-keep-root-context-small.md) (layered instructions, small root context) and [ADR-0009](https://github.com/dasomel/openforge/blob/main/docs/adr/0009-evidence-first-agent-verification-and-convergence.md) (evidence-first verification and convergence).

## Layered Instruction Model

```text
AGENTS.md
  -> short execution contract
  -> scope, boundaries, verification, escalation
behaviors / skills
  -> task-specific conduct and workflow selection
references / scripts
  -> detail loaded only when relevant
CLAUDE.md / GEMINI.md / tool-specific rules
  -> thin runtime adapters
formatter / linter / tests / policy-as-code / CI
  -> deterministic enforcement
```

Keep `AGENTS.md` short enough to stay salient in long sessions. Inspect only guidance relevant to the current task, and do not duplicate rules already enforced reliably by tools. Instructions are written model-agnostically; model-specific compatibility guidance is added only for repeated observed failures backed by an eval, issue, trace, or reproducible case, with a minimal mitigation and a review/removal condition.

## What Belongs in the Root AGENTS.md

Only instructions relevant to nearly every substantive task:

1. how to locate task-relevant source-of-truth guidance
2. allowed and forbidden scope
3. architecture and access-boundary constraints
4. canonical verification expectations or entrypoints
5. bug-fix reproduction policy
6. evidence required before claiming completion
7. safe autonomy and explicit-authorization boundaries
8. escalation/stop conditions
9. project-specific high-risk paths that cannot be inferred from code

Task-specific workflows belong in behaviors/skills and supporting references.

## Scope Discipline

Make the smallest **coherent** change that solves the requested problem. Do not modify unrelated code; report it separately. Do not trade a lower line count for duplicate APIs or a worse abstraction. Treat `private -> internal/public`, new exports, and API, RBAC, or permission widening as design changes.

## Evidence over Claims

A completion statement is not evidence. Report the checks actually run and their scope, and distinguish unit/stub/mocked, integration, real runtime/cluster/device/filesystem, static analysis/lint, security/policy, and build/package verification. Do not imply that a lower-level evidence class proves a higher-level runtime property. Apply [User-Centric Validation](/oss/en/openforge/standards/user-centric-validation) to user-facing, installation, configuration, upgrade, integration, and high-risk changes.

## Safe Autonomy

Safe, reversible local work within the requested scope (inspection, editing, build/lint/test, fixing failures caused by the change, re-running verification) may continue without repeated approval. Production or shared-environment mutation, destructive or irreversible external actions, credential/permission changes beyond the requested design, release/publish actions, and paid-resource changes need explicit authorization. Where tools, APIs, Kubernetes, hosts, or data egress have side effects, instructions alone are not an authorization boundary; apply the [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security).

## Convergence Model

Every substantive task ends in one of three states:

- **A — Complete**: the intended behavior works on the relevant path and appropriate verification passes
- **B — Meaningful progress**: not complete, but one verified blocker was removed and the next blocker is isolated with evidence
- **C — Stop**: further work would require unjustified scope expansion, fragile patches, unsupported assumptions, or unacceptable risk; report the evidence and stop

Activity is not progress. A failed attempt is useful only when it narrows the problem, improves evidence, or justifies stopping.

## Judgment Guidance (Not Enforced)

[Engineering Judgment for Agent Work](https://github.com/dasomel/openforge/blob/main/docs/engineering-judgment.md) distills pstack (MIT, Lauren Tan) into nine principles (smallest change, root cause, attack the premise, build re-runnable tools, verifiable units, test behavior, explain the number, separate shared state with idempotent operations, candor), plus evidence additions and orchestrator guidance. No script, test or CI check enforces it, and it has **no measured effect yet.**

## Context-Dilution Control and Audits

- Keep root instructions concise and move repeatable workflows into narrowly triggered skills/behaviors.
- Periodically audit stale, duplicate, or over-broad instructions with the `instruction-debt-audit` behavior and `audit-instruction-debt.py`.
- `audit-agent-engineering.py` and `agent-contract-gate.yml` can verify the agent contract in CI.
- The OpenForge repository itself keeps seven behaviors in `.agents/behaviors/`: bug-fix-verification, evidence-before-claim, instruction-debt-audit, scope-discipline, task-convergence, trust-and-provenance, and user-centric-validation.

Tool-specific files such as `CLAUDE.md` and `GEMINI.md` are thin adapters for runtime syntax, hooks, and unique capabilities; generic engineering rules are not forked per model. Commits follow the repository's existing convention first.

## Agent Engineering Audit and False-Green

`audit-agent-engineering.py` collects a repository's instruction files, canonical commands (verify/build/test/lint), deterministic controls (formatting, lint, tests, static analysis, security policy, generated files), Agent Skills and repository-local CI gate into an `openforge-agent-audit/v1` report. It reports two classes of false-green.

- **Missing owner**: instructions exist but no deterministic control is detected, instructions mention lint or tests with no matching owner, the Agent Skills audit reports errors, or agent contract changes have no local CI gate.
- **Owner present but verdict discarded**: `swallowed_failure_detector.py` finds validators whose exit status is unconditionally thrown away. The patterns are a trailing `|| true`, `|| :` or `|| exit 0`, make's `-` recipe prefix, `continue-on-error: true`, `set +e` whose status is never read, and `|| echo ...`, `&& echo ... || echo ...`, or `if/then/else` `echo` branches that print a verdict but always exit 0. It classifies the program, not the idiom, so `grep ... || true`, where a non-zero exit is data, is not reported, and neither is an unrecognized program. A false positive can be excluded with the comment `# openforge: allow-swallow`.

The detector reads `*.yml` and `*.yaml` under `.github/workflows/`, the scripts of a root `package.json`, Makefiles and `.mk` files, `.sh` and `.bash` files, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and `CODING_STANDARDS.md`, `SKILL.md` under `.agents/skills/` and `.claude/skills/`, and markdown under `.claude/commands/` and `.agents/commands/`. In markdown it scans fenced code blocks only, so prose that describes these patterns does not report itself. High-risk paths, bug reproduction automation, duplicated or obsolete prompt rules and architecture boundary guidance remain manual review items (`review-required`).

`generate-agent-audit-matrix.py` turns the per-repository audits into a table (`docs/agent-audit-matrix.md`) with Repository, Revision, Instructions, Verify/Build/Test/Lint, Deterministic controls, Local gate, Swallowed, False-green and Manual review columns. Arguments are in the [Script Reference](/oss/en/openforge/reference/scripts).

## Shared Instructions in AGENTS.md and CLAUDE.md

`AGENTS.md` is the canonical repository-wide instruction contract and `CLAUDE.md` is an optional thin Claude Code adapter. A repository with both files should satisfy the following.

1. `AGENTS.md` exists and owns the repository-wide contract.
2. If `CLAUDE.md` exists, it has an active `@AGENTS.md` import outside code fences and code spans. If it does not, the repository needs no Claude-only instructions and its supported Claude runtimes are verified to use the native `AGENTS.md` fallback.
3. Generic engineering policy is not duplicated in the adapter (copying all of `AGENTS.md` into `CLAUDE.md` creates two policy owners).
4. Claude-only additions do not weaken or contradict the canonical contract.
5. Repository correctness does not depend on a personal `~/.claude/CLAUDE.md`.

The source describes Claude Code v2.1.277's `AGENTS.md` support as a fallback used when no `CLAUDE.md` exists, so a dual-file repository keeps the explicit import at the top of `CLAUDE.md`. `.claude/` and `.agents/` are not interchangeable: portable skills and workflows go under `.agents/`, and Claude-only commands, hooks, rules, agents and runtime configuration go under `.claude/`. `audit-instruction-debt.py` reports an informational `CLAUDE-ADAPTER-REDUNDANT` finding when `CLAUDE.md`, apart from the `@AGENTS.md` import and headings, has no Claude-specific content (such as `.claude/`, hooks, commands, permissions or runtimes).

## Related Standards

- [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security)
- [Agent Skills, Catalog & Distribution](/oss/en/openforge/standards/agent-skills)
- [Agent Behavior Evaluation](/oss/en/openforge/standards/agent-evaluation)
- [AI-Assisted Engineering Security](/oss/en/openforge/standards/ai-engineering-security)

## Canonical Source

- [Agent Engineering Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-engineering.md)
- [Model-Agnostic Agent Instruction Design](https://github.com/dasomel/openforge/blob/main/docs/model-agnostic-agent-instructions.md)
- [Engineering Judgment for Agent Work](https://github.com/dasomel/openforge/blob/main/docs/engineering-judgment.md)
