---
title: Documentation Overview
description: Guide to the OSS project blueprint, engineering standards, reusable templates, executable maturity assessment, and portfolio control plane.
project: OpenForge
path: openforge/overview
order: 1000
lastModified: 2026-12-11
---

# OpenForge Documentation Overview

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

**OpenForge** is a **Project Blueprint + Engineering Standards** foundation for creating, evolving, deploying, and maintaining open-source projects on a consistent engineering baseline. It is not a framework and does not prescribe a language, cloud, runtime, or application architecture.

The repository is designed to be used in five forms:

- **Repository blueprint**: directory layout, documentation pairs, GitHub operating rules
- **Engineering standards**: documentation, CI/CD, security and supply chain, release, agent engineering, design system, and more
- **Reusable templates**: documents, workflows, scripts, and Kubernetes baselines under `templates/`
- **Executable maturity assessment**: the `openforge` Rust CLI, which turns the standards into deterministic, evidence-based results
- **OSS portfolio control plane**: the `portfolio/` registry and dashboard, fed by verified status that downstream repositories publish by pull request

## Engineering Loop

```text
OpenForge
    ↓
OSS Project
    ↓
Implementation / Incident / Review
    ↓
Lessons / Metrics
    ↓
OpenForge Improvement
    ↺
```

Standards are validated against active projects and improved when repeatable practices, incidents, or reviews reveal a better approach. Intentional deviations are recorded as [ADRs](/oss/en/openforge/adr) and time-bounded.

The lifecycle of a single change is covered by the [engineering operating model](/oss/en/openforge/concepts). A change is not complete because code was generated or merged; it is complete when the intended behavior exists at the relevant boundary, verification passed, evidence is retained, and release/recovery implications are understood.

## Role of This Portal

The OpenForge GitHub repository is the **source of truth**; this portal summarizes it in Korean and English. For exact wording, follow the canonical source link at the end of each page.

## Guide

- **[Core Concepts](/oss/en/openforge/concepts)** — core principles, operating model, decision-history structure
- **[Getting Started](/oss/en/openforge/getting-started)** — start from the smallest useful adoption
- **[Engineering Standards](/oss/en/openforge/standards)** — full list of standards by category
- **[Maturity Assessment CLI](/oss/en/openforge/assessment)** — `openforge assess` and the L1/L2/L3 layers
- **[Portfolio Control Plane](/oss/en/openforge/portfolio)** — status PR flow, registry, dashboard
- **[Ontology](/oss/en/openforge/ontology)** — concept/relationship graph and impact queries
- **[Template Catalog](/oss/en/openforge/templates)** — the `templates/` tree
- **[Architecture Blueprints](/oss/en/openforge/blueprints)** — combining Kubernetes, offline, and observability baselines
- **[Operations Guide](/oss/en/openforge/operations)** — observability, backup/restore, operational evidence
- **[Reference & Source Map](/oss/en/openforge/reference)** — authoritative sources by repository directory
- **[Reference Metrics](/oss/en/openforge/reference/metrics)** — reference implementation scorecard
- **[CLI Reference](/oss/en/openforge/reference/cli)** — `openforge` commands, flags, exit codes and input file formats
- **[Assessment Rule Catalog](/oss/en/openforge/reference/assessment-rules)** — every DOC, GOV, SEC, CI, REL, PLT, WEB, EXE and RT rule
- **[Script Reference](/oss/en/openforge/reference/scripts)** — audit and validation tools in `templates/scripts` and `scripts/`
- **[Workflow and Automation Reference](/oss/en/openforge/reference/workflows)** — reusable workflows, calibration, scheduled jobs, draft issue automation
- **[Portfolio Audit Metric Catalog](/oss/en/openforge/reference/audit-metrics)** — 38 audit metrics, applicability, score and maturity, metric set versions
- **[Troubleshooting](/oss/en/openforge/troubleshooting)** — symptom-evidence-cause-action model
- **[ADRs](/oss/en/openforge/adr)** — ADR 0001–0016

## Source of Truth

- **Repository**: [dasomel/openforge](https://github.com/dasomel/openforge)
- **Standards**: [docs/](https://github.com/dasomel/openforge/tree/main/docs)
- **Templates**: [templates/](https://github.com/dasomel/openforge/tree/main/templates)
- **Assessment rules**: [rules/](https://github.com/dasomel/openforge/tree/main/rules)
- **Portfolio state**: [portfolio/](https://github.com/dasomel/openforge/tree/main/portfolio)
- **Reference projects**: Narwhal (including its Portal), nfs-quota-agent, kube-ready-box, KubeMetal, ldapium, Beluga (including its Manager), and others. These projects are references, not dependencies of OpenForge.
