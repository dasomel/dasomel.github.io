---
title: Getting Started
description: Start from the smallest useful adoption, apply OpenForge standards with verification, and use the maturity assessment CLI to see the gaps.
project: OpenForge
path: openforge/getting-started
order: 1002
lastModified: 2026-12-11
---

# Getting Started

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

The OpenForge adoption guide opens with: **"OpenForge succeeds when one repository can adopt one engineering standard, verify it, and understand the gap — not when every template is copied at once."**

## 1. Smallest Useful Adoption

Choose **one concrete need**, such as documentation structure, security policy, ADR governance, agent behavior, CI/supply-chain policy, or design-system governance.

1. Read the corresponding standard/template.
2. Apply the smallest coherent change to one repository.
3. Run the relevant validator/audit.
4. Review the evidence and gaps.
5. Adopt the next standard only when it solves a real repository need.

Prefer **Time to First Verified Success** over document count. Do not mass-copy controls a repository cannot maintain; adopt standards with repository-specific runtime, security, and evidence boundaries intact.

## 2. Use Templates as Starting Points

Templates are adaptable baselines, not drop-in configuration ([ADR-0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md)).

```bash
git clone https://github.com/dasomel/openforge.git

# Example: repository instructions and PR template
cp openforge/templates/AGENTS.md AGENTS.md
mkdir -p .github
cp openforge/templates/github/pull_request_template.md .github/

# Example: README skeleton (write the Korean pair README-ko.md yourself)
cp openforge/templates/design/README-template.md README.md

# Example: CI workflow starting point
mkdir -p .github/workflows
cp openforge/templates/workflows/ci.yml .github/workflows/ci.yml
```

`templates/github/` has no issue templates; it contains a PR template, a security CODEOWNERS sample, an agent contract gate, and a merged-branch cleanup workflow. See the [Template Catalog](/oss/en/openforge/templates) for the full tree.

## 3. Check the Gaps with the Maturity Assessment

The `openforge` CLI evaluates the standards as deterministic rules. There are no release tags yet, so build from source:

```bash
cd openforge
cargo build --locked --release --bin openforge
./target/release/openforge assess /path/to/repo --format json --output assessment.json
./target/release/openforge assess /path/to/repo --fail-under 70
```

L2 execution probes (`--run-execution`) and L3 Kubernetes runtime evidence (`--runtime`) must be enabled explicitly. See the [Maturity Assessment CLI](/oss/en/openforge/assessment).

## 4. Reading Portfolio Scores

OpenForge portfolio scores are **standards-compliance evidence**, not product maturity, quality, popularity, or external-adoption scores. A lower score can simply mean a standard is not applicable or not yet adopted.

## 5. Agent Engineering Path

```text
Instructions -> Skills -> Behaviors -> Evidence -> Traces -> Evals -> CI/Policy
```

Behavior/eval tooling evaluates observable structured evidence; it does not require or inspect hidden chain-of-thought. Start with the [Agent Engineering standard](/oss/en/openforge/standards/agent-engineering).

## Canonical Source

- [OpenForge Adoption Guide](https://github.com/dasomel/openforge/blob/main/docs/ADOPTION-GUIDE.md)
- [Maturity Assessment](https://github.com/dasomel/openforge/blob/main/docs/maturity-assessment.md)
