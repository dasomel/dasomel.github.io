---
title: Agent Engineering Standard
description: Treating repository instructions as an engineering control — the layered instruction model, root AGENTS.md rules, scope discipline, evidence-backed completion, and the A/B/C convergence model.
project: OpenForge
path: openforge/standards/agent-engineering
order: 1043
lastModified: 2026-12-11
---

# Agent Engineering Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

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

## Context-Dilution Control and Audits

- Keep root instructions concise and move repeatable workflows into narrowly triggered skills/behaviors.
- Periodically audit stale, duplicate, or over-broad instructions with the `instruction-debt-audit` behavior and `audit-instruction-debt.py`.
- `audit-agent-engineering.py` and `agent-contract-gate.yml` can verify the agent contract in CI.
- The OpenForge repository itself keeps seven behaviors in `.agents/behaviors/`: bug-fix-verification, evidence-before-claim, instruction-debt-audit, scope-discipline, task-convergence, trust-and-provenance, and user-centric-validation.

Tool-specific files such as `CLAUDE.md` and `GEMINI.md` are thin adapters for runtime syntax, hooks, and unique capabilities; generic engineering rules are not forked per model. Commits follow the repository's existing convention first.

## Related Standards

- [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security)
- [Agent Skills, Catalog & Distribution](/oss/en/openforge/standards/agent-skills)
- [Agent Behavior Evaluation](/oss/en/openforge/standards/agent-evaluation)
- [AI-Assisted Engineering Security](/oss/en/openforge/standards/ai-engineering-security)

## Canonical Source

- [Agent Engineering Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-engineering.md)
- [Model-Agnostic Agent Instruction Design](https://github.com/dasomel/openforge/blob/main/docs/model-agnostic-agent-instructions.md)
