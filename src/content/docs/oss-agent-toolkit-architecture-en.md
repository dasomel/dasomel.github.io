---
title: oss-agent-toolkit Architecture and MCP Contract
description: System boundaries, execution flow, MCP tools and resources, the OpenForge source contract and exposure policy, and provenance.
project: oss-agent-toolkit
path: oss-agent-toolkit/architecture
order: 1901
lastModified: 2026-12-30
---

# oss-agent-toolkit Architecture and MCP Contract

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

## System boundaries

| System | Owns | Does not own |
|---|---|---|
| OpenForge | Project registry, ontology, relationships, capabilities, milestones, governance | Agent-specific prompt execution |
| oss-agent-toolkit | Prompts, skills, MCP contracts and server, client integration, asset validation | Canonical portfolio facts |
| Maintainer Workbench | Private analysis, review and approval workflows | A competing ontology registry |
| cne.io.kr | Public presentation of approved portfolio state | Live operational truth unless explicitly instrumented |

## Execution flow

```text
Human / agent task
  → Prompt (task contract)
  → Skill (procedure and quality criteria)
  → MCP resources (readable context) · MCP tools (structured queries)
  → Agent synthesis with provenance
  → Human review / approved proposal
  → OpenForge PR (canonical update)
```

## MCP interface

Only the stdio transport is implemented, and no tool or resource writes to OpenForge.

| Tool | Source |
|---|---|
| `get_portfolio_overview` | projects, relationships, milestones, maintenance, capabilities |
| `list_projects(status?, category?, role?)`, `get_project(project_id)` | projects |
| `get_project_relationships(project_id?)` | relationships |
| `get_capability_ownership` | capability-ownership |
| `get_project_evidence(project_id)` | project status evidence and capability verification |
| `find_capability_gaps` | capability-ownership + project identifiers |

Resources: `oss://portfolio/overview`, `oss://portfolio/projects`, `oss://ontology/relationships`, `oss://capabilities/catalog`, `oss://portfolio/milestones`, `oss://portfolio/maintenance`.

## OpenForge source contract

The server reads only five `portfolio/` JSON files from an OpenForge checkout, and each file's version identifier must match exactly: `openforge-portfolio/v1`, `openforge-relationships/v1`, `openforge-milestones/v1`, `openforge-maintenance/v1`, `openforge-capability-ownership/v1`. An unsupported version or a broken required structure fails instead of turning into an empty list. It does not read the `ontology/` directory or the wiki.

| Data | MCP policy |
|---|---|
| Project identity, category, role, domains, commit SHA, public Actions URL | Allowlisted fields only |
| CI, security and runtime verification values | Exposed with an interpretation caveat |
| Proposed relationships (`proposed_relationships`) | Left out of the canonical relationship API |
| Maintenance owner identity | Omitted |
| Agent audit details, legacy evidence | Not exposed in v1 |

## Reading evidence

- `ci=pass` is only a record of a CI pass and does not mean runtime success. Only `runtime=pass` counts as runtime verification.
- `not-run` is unverified, and a missing record is unknown, not failed.
- Each source's `updated_at` is reported with its age; the default stale threshold is 180 days.
- `find_capability_gaps` checks only unresolved owner and consumer references and does not judge whether evidence is sufficient.

## Checkout provenance

Every response that returns source data carries the read OpenForge checkout's commit SHA, current branch and working-tree state (including untracked files). git runs against a temporary git directory so the checkout's `.git/config` is not read, and all git calls of one request share a 3-second deadline. When it expires only those values become `unknown`, and the source data is still returned. Files are read under a 10 MiB limit and path containment that does not follow symlinks.

## Canonical Source

- [Architecture](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/architecture.md)
- [OpenForge Portfolio Contract](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/openforge-contract.md)
