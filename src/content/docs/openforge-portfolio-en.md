---
title: Portfolio Control Plane
description: The OpenForge registry that turns verified status published by downstream repositories via PR into official portfolio state, plus lifecycle, relationship graph, maintenance, external contribution, and security readiness data.
project: OpenForge
path: openforge/portfolio
order: 1041
lastModified: 2026-12-28
---

# Portfolio Control Plane

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge manages the engineering state of the OSS portfolio as a **reviewable, evidence-backed control plane**. Each repository remains the source of truth for its own implementation; OpenForge records the **official cross-project state** after a status update is reviewed and merged.

## Status Flow

```text
Downstream repository
  implementation + tests + runtime/security evidence
            ↓
openforge-project-status/v1
            ↓
OpenForge status PR
            ↓
registry / identity / transition / evidence / impact validation
            ↓
merge = official portfolio state
            ↓
dashboard / dependency graph / site data
```

A code merge in a downstream repository is not automatically feature completion; status is published after the evidence class required for the capability has passed. The schema lets repositories report the evidence they actually have and must not be used to invent a stronger class for a green status. Downstream repositories can open status PRs with `templates/workflows/publish-openforge-status.yml` or by calling OpenForge's reusable workflow `publish-project-status.yml` (inputs and the required token are on the [Workflow and Automation Reference](/oss/en/openforge/reference/workflows)). The reusable workflow keeps updating one open automation PR per project. In the apply step, `apply-portfolio-status.py` rejects payloads whose `evidence.ci` is not pass by default.

## Lifecycle

```text
planned → designing → implementing → verifying → implemented → adopted
```

Additional states are `maintenance` (feature development is not the primary mode, maintenance continues), `blocked` (a verified blocker), and `deprecated` (kept for history). `implemented` means the repository implemented and verified the capability at its own boundary; `adopted` means a shared OpenForge standard or capability is integrated enough for portfolio-level adoption claims.

## Canonical Files (`portfolio/`)

| File | Role |
|---|---|
| `projects.json` | project registry and development state (`openforge-portfolio/v1`) |
| `relationships.json` | cross-project relationships and impact edges |
| `milestones.json` | portfolio milestones and allowed states |
| `status.schema.json` | downstream status publication contract |
| `dashboard.json` | generated dashboard data (`openforge-dashboard/v1`) |
| `maintenance.json` | maintenance owner, strategic role, blast radius, exit path |
| `capability-ownership.json` | capability ownership |
| `version-matrix.json` | per-repository versions, Kubernetes support ranges and gaps ([upgrade standard](/oss/en/openforge/standards/upgrade-compatibility)) |
| `agent-audit.json` | per-repository agent engineering audit results and skill inventory |
| `skill-catalog.json` | agent skill reference catalog ([Agent Skills](/oss/en/openforge/standards/agent-skills)) |
| `external-contributions.json` | public discussions and contributions by external developers |
| `security-readiness/` | per-repository security readiness evidence ([Security Readiness Evidence](/oss/en/openforge/standards/security-readiness-evidence)) |
| `legacy-evidence-catalog.json`, `research-evidence-scope.json` | research and legacy evidence ([Research Evidence](/oss/en/openforge/standards/research-evidence)) |

Generated dashboards and diagrams are presentation views and must not become independent sources of truth. This blog's `/oss` portfolio page fetches `dashboard.json` on a schedule and renders it, so `openforge-dashboard/v1` and the `projects[]` shape are a compatibility contract between the two repositories.

## Current Registry Summary

`projects.json` (updated_at 2026-12-27) registers 14 projects, including OpenForge, Narwhal, KubeMetal, Beluga, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher, Siqoq, CKA Lab, dasomel.github.io, Kairos, and OSS Agent Toolkit. On 2026-10-15 Beluga Manager was folded into Beluga and Narwhal Portal into Narwhal. Portfolio summary values:

| Item | Value |
|---|---|
| Standard metrics | 35 |
| Standard maturity | 96.9% |
| Adoption / target | 61.6% / 70.0% |
| ADR count | 16 |

These scores are **standards-compliance evidence**, not product quality or popularity.

## Generated Views and Evidence Freshness

`generate-portfolio.py` generates `docs/portfolio-dashboard.md`, `docs/portfolio-architecture.md` (a Mermaid relationship graph) and `docs/portfolio-impact.md` (influence ranking and per-standard blast radius) from the registry, and CI checks with `--check` that these outputs are not stale. The impact score adds each relationship edge's impact (high 3, medium 2, low 1) to both endpoint projects; it is a coordination indicator, not a product quality score.

`--check-freshness` treats status and security-readiness evidence older than 90 days as stale and fails, and only warns from 14 days before expiry. It also runs as a weekly scheduled workflow and is warn-only in PR CI.

A readable wiki generated from the registry and ontology lives in the repository's `wiki/`. Status publication PRs regenerate it too ([Ontology](/oss/en/openforge/ontology)).

## Capability Ownership

`portfolio/capability-ownership.json` gives each shared capability exactly one implementation owner. A project that needs an owned capability opens an integration, adapter or consumer-contract issue instead of reimplementing it, and Portal/Manager repositories own control surfaces, not the underlying platform capability.

| Capability | Owner |
|---|---|
| Portfolio engineering governance | OpenForge |
| Kubernetes platform control plane | Narwhal |
| Data platform / lakehouse | Beluga |
| Local / edge AI runtime | KubeMetal |
| Node runtime foundation | kube-ready-box |
| Directory identity data plane | ldapium |
| Filesystem quota enforcement | nfs-quota-agent |
| Local Kubernetes operations client | ClusterDeck |
| eGovFrame developer tooling | eGovFrame Launcher |
| Physical / edge AI experimentation | Siqoq |

## Maintenance and External Contributions

- **Maintenance intelligence**: implementation completion is the start of the maintenance lifecycle. Each project answers for blast radius, maintenance ownership, strategic role (differentiator, enabler, utility, experiment, temporary-gap), and exit path.
- **External contributions registry**: records public GitHub discussions and contributions from accounts that are not the repository owner, a maintainer, or a bot. Accounts that cannot be verified in the thread are not recorded; it is a record of attention and credit, not an endorsement or adoption commitment.

## Canonical Source

- [Portfolio Governance](https://github.com/dasomel/openforge/blob/main/docs/portfolio-governance.md)
- [Portfolio Dashboard](https://github.com/dasomel/openforge/blob/main/docs/portfolio-dashboard.md)
- [Portfolio Maintenance](https://github.com/dasomel/openforge/blob/main/docs/portfolio-maintenance.md)
- [External Contributions Registry](https://github.com/dasomel/openforge/blob/main/docs/external-contributions.md)
- [`portfolio/`](https://github.com/dasomel/openforge/tree/main/portfolio)
