---
title: Agent Skills, Catalog & Distribution
description: SKILL.md as a versioned engineering workflow — scopes, maturity and verification evidence, the informational skill catalog, and the Phase 2 distribution proof of concept (ADR-0016).
project: OpenForge
path: openforge/standards/agent-skills
order: 1045
lastModified: 2026-12-27
---

# Agent Skills, Catalog & Distribution

> Based on OpenForge main 3bd605d (2026-12-22) · checked 2026-12-27

OpenForge treats agent skills as **versioned engineering workflows**, not a collection of generic prompts. A skill should reduce repeated discovery, encode project/domain procedures that models cannot safely infer, and stay small enough to load only when needed. It follows the Agent Skills `SKILL.md` format.

## Scopes and the Canonical Copy

| Scope | Owner | Use |
|---|---|---|
| `core` | OpenForge | portfolio-wide, repository-independent workflow |
| `domain` | OpenForge or a domain owner | reusable workflow for a technical family such as Kubernetes platform, Go CLI, Next.js portal, Packer/Vagrant, or identity |
| `project` | the project repository | project-specific source of truth, operational workflow, boundaries, and verification |

Each skill has **exactly one canonical editable copy**. Runtime locations such as `.claude/skills/`, `.agents/skills/`, or plugins are adapters/discovery locations; if a runtime needs a copy, generate or link it from the canonical source. Promote a workflow upward only when at least two repositories use the same procedure without project-specific assumptions.

## `SKILL.md` Format

```yaml
---
name: project-task
description: Perform the project-specific task safely. Use when ...
license: Apache-2.0
compatibility: Requires the repository checkout and documented project toolchain.
metadata:
  openforge-scope: project
  openforge-owner: owner/repository
  openforge-maturity: draft
  openforge-version: "1"
---
```

The recommended body sections are Use When, Do Not Use When, Inputs, Workflow, Verification, Stop / Escalate When, and References. The template is `templates/SKILL.md`.

## Maturity and Verification

- `draft` → `verified` → `stable`, plus `deprecated` for migration
- Reasonable-looking Markdown or green unrelated CI does not make a skill verified. Replay the workflow in a fresh session, exercise at least one failure/edge case, record deterministic verification, separate stub evidence from real cluster/filesystem/network evidence, and store the `.agents/skill-evals/<skill>.json` artifact.
- A material change bumps `openforge-version`, invalidating old evidence until the versions match again.
- `audit-agent-skills.py --strict` and `agent-contract-gate.yml` check this repository-locally.

A skill is guidance, not an authorization boundary. `allowed-tools` is experimental and not a security control; side-effecting tools follow the [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security).

## Skill Catalog (Phase 1, Informational)

Under [ADR-0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry.md), `portfolio/skill-catalog.json` (`openforge-skill-catalog/v1`) **references** skills that live in other repositories. It never copies a `SKILL.md` body; each entry records repository, path, a 40-hex commit SHA (branches and tags rejected), `skill_md_sha256`, a canonical `tree_sha256` over the skill directory, version, maturity, scope, owner, evidence path, and optional `revoked`. As observed on 2026-12-08 it has 2 entries.

The catalog is **Class B, informational**. Its `trusted` evaluation (maturity verified/stable, evidence present, not revoked) is information, not authorization; once any consumer enforces it, the change becomes Class D and needs a Change Package first. CI runs offline validation on every push and pull request. Remote validation, `--verify-remote` (opt-in locally), recomputes digests at the pinned commit and checks that the evidence of a non-revoked `verified`/`stable` entry satisfies the content rule of `audit-agent-skills.py` (schema version, matching `skillVersion`, `freshSession: true`, runtime, passing happy path and edge/failure case, deterministic checks, `verifiedAt`, at most 1 MiB), failing closed. CI runs it on every push to `main` and on pull requests that change the catalog, its schema, the validator or the auditor; it blocks a merge only where `portfolio-validation` is a required check.

## Skill Distribution (Phase 2 PoC)

`templates/scripts/skill-install.py` is a **maintainer-run CLI** that installs, updates, rolls back, and verifies catalog-pinned skills in one repository. Nothing calls it automatically, and no CI job runs it with write access.

| Command | Effect |
|---|---|
| `plan` | read-only; prints pinned commit, digests, maturity, files to write, and the permission disclosure |
| `install --yes` | installs into `.agents/skills/<name>/` after disclosure |
| `update --approve-commit <sha>` | updates only when the new commit is explicitly approved (otherwise a dry run, exit 2) |
| `rollback` | restores the one previous generation |
| `verify` | re-checks installed skills against the lock and the current catalog |
| `snapshot` | exports an offline bundle (carries no evidence; trust for an offline install comes from the local catalog) |

A revoked entry is refused for install, update, and rollback with no override; entries failing the trust evaluation are refused without `--allow-untrusted`. Online `plan`/`install`/`update`/`snapshot` also read the evidence at the pinned commit and refuse if it is missing, invalid or unreadable, unless `--allow-untrusted`; with that flag `install`/`update` record `trusted: false`, while `snapshot` only prints a warning. `--from-snapshot` does not re-check evidence and says so. To copy the scripts, take `skill-install.py`, `validate-skill-catalog.py`, `audit-agent-skills.py` and the catalog schema together. Fetched content is treated as data, and no skill hook or script runs. The lock file is `.agents/skills.lock.json` (`openforge-skill-lock/v1`). Signing/attestation, `.claude/skills` adapter generation, MCP discovery (Phase 3), and automatic updates are not implemented.

## MCP Deferred

An MCP server is considered for Phase 3 only when a named consumer and use case are recorded in an issue and accepted. If adopted, read-only discovery stays separate from install/execute authorization.

## Canonical Source

- [Agent Skills Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-skills.md)
- [Skill Catalog](https://github.com/dasomel/openforge/blob/main/docs/skill-catalog.md)
- [Skill Distribution](https://github.com/dasomel/openforge/blob/main/docs/skill-distribution.md)
- [ADR-0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry.md)
