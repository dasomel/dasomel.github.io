---
title: Architecture Decision Records (ADR)
description: OpenForge ADRs 0001–0016, when an ADR is required, the status model, and the relationship to standards and adoption records.
project: OpenForge
path: openforge/adr
order: 1009
lastModified: 2026-12-11
---

# Architecture Decision Records (ADR)

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge is a standards repository, so one change can affect many downstream OSS projects. Important decisions therefore preserve not only **what** the current rule is but **why** it was selected, which alternatives were rejected, and how a future maintainer can supersede it safely.

## ADR Index

All 16 ADRs are currently `Accepted`. ADRs 0001–0012 were recorded retrospectively on 2026-08-27 to capture major common decisions already reflected in the standards.

| ADR | Decision | Date | Primary standards |
|---|---|---|---|
| [0001](https://github.com/dasomel/openforge/blob/main/docs/adr/0001-record-cross-project-decisions.md) | Record cross-project decisions as ADRs | 2026-08-27 | governance, change management |
| [0002](https://github.com/dasomel/openforge/blob/main/docs/adr/0002-english-canonical-korean-first-class.md) | English canonical; Korean first-class translation | 2026-08-27 | documentation, i18n |
| [0003](https://github.com/dasomel/openforge/blob/main/docs/adr/0003-risk-based-oss-security-governance.md) | Use risk-based security/governance for OSS | 2026-08-27 | security, governance, exceptions |
| [0004](https://github.com/dasomel/openforge/blob/main/docs/adr/0004-treat-ai-and-plugins-as-untrusted-input.md) | Treat AI instructions/plugins as untrusted execution inputs | 2026-08-27 | AI security, plugin supply chain |
| [0005](https://github.com/dasomel/openforge/blob/main/docs/adr/0005-require-workflow-impact-analysis-for-upgrades.md) | Require workflow-wide impact analysis for upgrades | 2026-08-27 | change management, compatibility |
| [0006](https://github.com/dasomel/openforge/blob/main/docs/adr/0006-build-security-into-release-supply-chain.md) | Integrate security and supply-chain controls into lifecycle | 2026-08-27 | CI, release, supply chain |
| [0007](https://github.com/dasomel/openforge/blob/main/docs/adr/0007-design-system-standardizes-semantics-not-identity.md) | Standardize UI semantics, not product identity | 2026-08-27 | design system |
| [0008](https://github.com/dasomel/openforge/blob/main/docs/adr/0008-layer-agent-instructions-and-keep-root-context-small.md) | Layer agent instructions and keep root context small | 2026-08-27 | agent engineering |
| [0009](https://github.com/dasomel/openforge/blob/main/docs/adr/0009-evidence-first-agent-verification-and-convergence.md) | Require evidence-first verification and convergence | 2026-08-27 | agent engineering |
| [0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md) | Treat reusable templates as adaptable baselines | 2026-08-27 | templates, repository standard |
| [0011](https://github.com/dasomel/openforge/blob/main/docs/adr/0011-ci-resilience-must-not-encourage-security-bypass.md) | CI resilience must not encourage blind security bypass | 2026-08-27 | CI resilience, CI security |
| [0012](https://github.com/dasomel/openforge/blob/main/docs/adr/0012-document-and-time-bound-intentional-exceptions.md) | Document and time-bound intentional exceptions | 2026-08-27 | security exceptions, governance |
| [0013](https://github.com/dasomel/openforge/blob/main/docs/adr/0013-bind-agent-authority-to-canonical-resolved-invocations.md) | Bind agent authority, approval, sandbox enforcement, and evidence to one canonical resolved invocation | 2026-09-07 | agent execution security, AI security |
| [0014](https://github.com/dasomel/openforge/blob/main/docs/adr/0014-standardize-kubernetes-zero-trust-security-baseline.md) | Standardize layered Kubernetes Zero Trust security across exposure, host, workload, LSM, identity, and egress | 2026-09-09 | Kubernetes security, security profiles |
| [0015](https://github.com/dasomel/openforge/blob/main/docs/adr/0015-use-short-lived-change-packages-for-high-risk-work.md) | Use risk-scaled, short-lived Change Packages for high-risk work | 2026-09-18 | change management, agent engineering, templates |
| [0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry.md) | Operate an Agent Skill Registry as a reference catalog; defer MCP | 2026-12-07 | agent skills, plugin supply chain, portfolio governance |

## When an ADR Is Required

Create or update an ADR when a decision:

- changes a rule intended for multiple repositories;
- changes architecture, security, supply-chain, release, compatibility, agent-engineering, design-system, governance, or repository policy;
- deliberately rejects a credible alternative;
- widens or narrows a trust/access boundary;
- creates a compatibility or migration obligation;
- changes a default that downstream repositories are expected to inherit;
- is likely to be revisited later and needs historical rationale.

Do not create an ADR for typo fixes, wording-only improvements, routine dependency refreshes that do not change policy, or implementation details already determined by an accepted ADR.

## Status

- `Proposed` — under discussion; not yet normative
- `Accepted` — current decision
- `Superseded` — replaced by another ADR; retained for history
- `Deprecated` — no longer recommended, without a direct replacement
- `Rejected` — considered but intentionally not adopted

Accepted ADRs are immutable historical records. If a decision changes materially, create a new ADR and mark the previous one `Superseded` rather than rewriting history.

## ADR Format

Status and date, context, decision, alternatives considered, rationale, consequences and trade-offs, affected standards/templates/projects, migration or adoption notes when relevant, and related issues, adoption records, and supersession links. The templates are `templates/ADR.md` and `templates/ADR-ko.md`, and the CI `adr-validation` job checks the format with `validate-adrs.sh`.

## Relationship to Standards and Adoption Records

```text
ADR                     why a durable decision exists
  ↓
Standard                the current normative rule
  ↓
Template / CI / Policy  makes the rule reusable or enforceable
  ↓
Adoption record / Issue / PR  where and how it was applied
```

See the [Decision Management standard](/oss/en/openforge/standards/decision-management) for the decision criteria.

## Canonical Source

- [OpenForge ADR index](https://github.com/dasomel/openforge/blob/main/docs/adr/README.md)
