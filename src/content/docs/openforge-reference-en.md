---
title: Reference & Source Map
description: Authoritative sources by directory in the OpenForge repository, the role of this portal, and reference projects.
project: OpenForge
path: openforge/reference
order: 1007
lastModified: 2026-12-27
---

# Reference & Source Map

> Based on OpenForge main 3bd605d (2026-12-22) · checked 2026-12-27

OpenForge does not copy every asset into one place; it keeps an **authoritative original** for each kind of asset. This portal explains and links to the originals and does not replace them.

## Repository Source Map

| Directory | Contents | On this portal |
|---|---|---|
| `docs/` | engineering standards, assessment docs, portfolio docs | [Standards](/oss/en/openforge/standards) |
| `docs/adr/` | ADR 0001–0016 (English canonical + `-ko.md`) | [ADRs](/oss/en/openforge/adr) |
| `templates/` | project contracts, workflows, scripts, operational baselines | [Templates](/oss/en/openforge/templates), [Script Reference](/oss/en/openforge/reference/scripts) |
| `src/`, `Cargo.toml` | the `openforge`, `openforge-cli` and `openforge-baseline` Rust binaries (assess, compare, calibrate, baseline, ontology) | [Maturity Assessment CLI](/oss/en/openforge/assessment), [CLI Reference](/oss/en/openforge/reference/cli) |
| `rules/` | versioned assessment ruleset (`maturity-v0.1.json`) | [Assessment Rule Catalog](/oss/en/openforge/reference/assessment-rules) |
| `crates/openforge-ontology`, `ontology/` | ontology engine and concept/relationship data | [Ontology](/oss/en/openforge/ontology) |
| `portfolio/` | project registry, relationships, milestones, dashboard, security readiness evidence | [Portfolio](/oss/en/openforge/portfolio) |
| `schemas/` | JSON Schemas for skill catalog, security readiness evidence, research evidence, external contributions, harness dataset, and more | each standard page |
| `prompts/` | optional AI analysis prompt | [Maturity Assessment CLI](/oss/en/openforge/assessment) |
| `examples/` | assessment policy, calibration, post-restore verification, runtime fixture examples | [Maturity Assessment CLI](/oss/en/openforge/assessment) |
| `research/` | research evidence records | [Research Evidence](/oss/en/openforge/standards/research-evidence) |
| `wiki/` | portfolio wiki generated from the registry and ontology (facts block plus narrative) | [Ontology](/oss/en/openforge/ontology) |
| `.agents/behaviors/` | the repository's own seven agent behavior definitions | [Agent Engineering](/oss/en/openforge/standards/agent-engineering) |
| `scripts/` | repository-only scripts: Cargo cooling, research evidence, ontology research, wiki and certification tools, Claude WIF check, ORCA issue loop | [Script Reference](/oss/en/openforge/reference/scripts) |
| `.github/workflows/`, `.github/actions/` | CI, reusable workflows (agent contract gate, status publishing), the agent-eval action, calibration and scheduled jobs | [Workflow and Automation Reference](/oss/en/openforge/reference/workflows) |
| `tests/` | Rust integration tests, Python unit tests for the audit and validation scripts, compliance audit fixtures | — |
| `Makefile` | `make research-check` (research evidence validation) | [Script Reference](/oss/en/openforge/reference/scripts) |

The repository is licensed under the Apache License 2.0.

## Reference Projects

Narwhal (including its Portal), Beluga (including its Manager), KubeMetal, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher, and others apply OpenForge standards. They are references, not dependencies of OpenForge; each repository publishes its verified status to the [Portfolio Control Plane](/oss/en/openforge/portfolio) by PR. Practices confirmed in these projects are summarized in the [Reference Practices Audit](/oss/en/openforge/standards/reference-practices) and [Reference Implementation Metrics](/oss/en/openforge/reference/metrics).

## Canonical Source

- [dasomel/openforge](https://github.com/dasomel/openforge)
- [Implementation Status](https://github.com/dasomel/openforge/blob/main/docs/IMPLEMENTATION-STATUS.md)
