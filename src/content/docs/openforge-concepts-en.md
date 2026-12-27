---
title: Core Concepts
description: OpenForge core principles, the engineering operating model, evidence classes, and the ADR-based decision-history structure.
project: OpenForge
path: openforge/concepts
order: 1001
lastModified: 2026-12-28
---

# Core Concepts

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge treats a repository as an **engineering execution context**, not only as source storage. In the words of the repository's engineering operating model, the goal is to turn engineering intent into reproducible, testable, reviewable, and recoverable systems.

## Standards, Templates, References

| Layer | Purpose | Examples |
|---|---|---|
| **[Standards](/oss/en/openforge/standards)** | Engineering outcomes and rules to achieve | supply chain security, documentation freshness, agent execution security |
| **[Templates](/oss/en/openforge/templates)** | Implementation starting points to adapt per project, not drop-in configuration (ADR-0010) | `AGENTS.md`, Change Package, workflows, Kubernetes security baseline |
| **[Reference projects](/oss/en/openforge/reference)** | Real OSS adoption and measurement | Narwhal (including Portal), Beluga (including Manager), KubeMetal, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher |

## Core Principles

A summary of the Core Principles in the repository README:

1. English is the canonical project language; Korean is a first-class translation. User-facing Markdown follows `<name>.md` and `<name>-ko.md`.
2. Projects should be reproducible, documented, testable, observable, accessible, and secure by default.
3. GitHub Issues and PRs are the primary change-management mechanism. Class C/D and complex Class B changes use a reviewed short-lived Change Package before broad implementation.
4. Architecture and durable cross-project decisions are recorded as ADRs; accepted ADRs are superseded rather than rewritten.
5. CI validates quality before merge, and security and supply-chain controls are built into the lifecycle.
6. Dependency compatibility alone does not justify immediate adoption of the newest release; dependency/runtime/toolchain changes require workflow-wide impact analysis.
7. AI agents, repository-local instructions, and external plugins/skills are treated as potentially untrusted execution inputs.
8. Security controls are risk-based so single-maintainer projects remain practical; CI outages must not force maintainers to bypass security gates blindly.
9. UI semantics and accessibility are shared, while project personality, density, and platform conventions may vary intentionally.
10. Intentional deviations from the baseline are time-bounded and documented.
11. Cross-project completion is evidence-backed: downstream repositories publish verified status by pull request rather than OpenForge guessing from code activity.

## Engineering Operating Model

The [operating model](https://github.com/dasomel/openforge/blob/main/docs/engineering-operating-model.md) does not replace individual standards; it explains how the existing controls compose into one lifecycle.

```text
Intent
  -> Constraints
  -> Repository Context / Instructions
  -> Human or Agent Implementation
  -> Executable Checks
  -> Evidence
  -> Human Review / Stewardship
  -> Release / Rollback
  -> Observe
  -> Learning Loop
```

- **Intent as specification**: make goal, scope and non-goals, constraints, acceptance criteria, risks, verification/evidence class, and release/rollback impact reviewable.
- **Constraints as policy**: split into declarative (guidance), executable (lint, tests, schemas, policy-as-code, CI gates), and judgment (architecture coherence, user value). Judgment rules are not turned into false-green automation.
- **Implementation is not authority**: an agent or person producing a change does not acquire governance authority. Tools that mutate hosts, clusters, identity, or data follow the [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security).
- **Evidence over claims**: "tests passed" is metadata about evidence. Keep unit/stub/mock, integration, real runtime, static analysis/policy, build/package, SBOM/provenance/signature, and post-state verification distinct, and never use a lower class to claim a stronger property.
- **Failure as a design object**: define failure conditions, partial/indeterminate outcomes, timeout and retry, idempotency, failure evidence, rollback path, and manual intervention points. For agentic workflows, `partially succeeded` is not the same as success or clean failure.
- **Human-governed learning loop**: operational findings feed the next intent or standard, but OpenForge does not autonomously redefine project goals.

### Operating-Model Maturity Levels

| Level | Meaning | Minimum emphasis |
|---|---|---|
| 0 | Repository | source, README, license |
| 1 | Structured Project | contribution/security docs, basic CI |
| 2 | Automated Engineering | build/test/lint/security/release automation |
| 3 | Agent-Ready Repository | concise instructions, explicit boundaries, deterministic entrypoints |
| 4 | Evidence-Driven Engineering | provenance, runtime evidence, rollback/recovery, executable governance |
| 5 | Human-Governed Learning System | operational feedback and improvement proposals connected to standards |

Level 5 does not mean an autonomous repository; human stewardship and approval boundaries remain authoritative. These levels are separate from the CLI's L0–L5 score grades (see the [Maturity Assessment CLI](/oss/en/openforge/assessment)).

## Decision-History Structure

OpenForge separates durable rationale, normative standards, and rollout history:

```text
ADR -> Standard -> Template / CI / Policy -> Adoption record / Issue / PR
```

See [ADRs](/oss/en/openforge/adr) and the [Decision Management standard](/oss/en/openforge/standards/decision-management).

## Canonical Source

- [README — Core Principles](https://github.com/dasomel/openforge/blob/main/README.md)
- [Engineering Operating Model](https://github.com/dasomel/openforge/blob/main/docs/engineering-operating-model.md)
- [About OpenForge](https://github.com/dasomel/openforge/blob/main/docs/about.md)
