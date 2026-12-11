---
title: Decision Management Standard
description: Managing durable cross-project decisions as ADRs — decision layers, the ADR threshold, supersession, the review gate, and periodic audits.
project: OpenForge
path: openforge/standards/decision-management
order: 1049
lastModified: 2026-12-11
---

# Decision Management Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge manages durable cross-project engineering decisions as first-class project artifacts. The normative rule is simple: **if a change alters a reusable OpenForge default and future maintainers are likely to ask why, evaluate it for an ADR before merge.**

## Decision Layers

```text
Research / operating evidence
        ↓
Issue / proposal
        ↓
ADR — why this durable choice was made
        ↓
Standard — what the current rule is
        ↓
Template / CI / Policy — how it is reused or enforced
        ↓
Adoption record — where and when it was applied
        ↓
Feedback / new evidence
        └──────────────→ new decision when needed
```

## ADR Threshold

An ADR is normally required for: defaults intended for multiple repositories; architecture or abstraction/layer boundaries; trust, access, privilege, identity, secret, or release boundaries; security, supply-chain, compatibility, release, CI resilience, agent-engineering, design-system, governance, or repository policy changes; deliberate choices among credible alternatives with meaningful trade-offs; new migration, compatibility, or downstream adoption obligations; rules likely to be revisited; and superseding an accepted decision.

An ADR is normally not required for: typo or wording-only fixes, routine implementation fully determined by an accepted decision, dependency refreshes with no policy or contract change, and project-local choices not promoted as an OpenForge default.

## Required Relationship

A durable decision SHOULD NOT exist only in an issue, PR, chat transcript, or commit message. When an ADR is accepted, link the affected standards, update templates/policy/CI when enforcement is appropriate, record substantial downstream rollout separately, link evidence, research, issues, and implementation records, and keep English canonical and Korean first-class documents for user-facing ADRs.

## Immutability and Supersession

Accepted ADRs are historical records; do not rewrite an old rationale to match current thinking. When a decision changes materially, create a new ADR, explain what changed and why, mark the previous ADR `Superseded`, cross-link both, and update the normative standard and adoption guidance.

## Review Gate

For non-trivial OpenForge changes, reviewers SHOULD answer:

- Does this cross the ADR threshold? If so, is the ADR present and linked?
- Does the standard reflect the accepted decision rather than historical discussion?
- Has deterministic enforcement moved into templates/CI/policy where practical?
- Is migration/adoption impact recorded?
- Are English/Korean decision records synchronized?
- Does this supersede an existing ADR?

## Periodic Audit

Periodically audit for standards with durable rationale but no ADR, ADRs not linked from their standards, accepted ADRs whose implementation has drifted, duplicated or contradictory decisions, stale exceptions or migrations, and English/Korean drift. The repository's decision map (`docs/decision-map.md`) traces ADRs to standards and enforcement and currently covers ADRs 0001–0012. See the [ADR](/oss/en/openforge/adr) page for the full list.

## Canonical Source

- [Decision Management Standard](https://github.com/dasomel/openforge/blob/main/docs/decision-management.md)
- [Decision Map](https://github.com/dasomel/openforge/blob/main/docs/decision-map.md)
