---
title: Template Catalog
description: The actual structure of OpenForge's templates/ directory — project contracts, workflows, scripts, and operational baseline templates.
project: OpenForge
path: openforge/templates
order: 1004
lastModified: 2026-12-11
---

# Template Catalog

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Templates are deliberately **conservative starting points**. Adapt versions, permissions, paths, commands, domains, images, identities, and ecosystem-specific controls rather than treating them as universal drop-in configuration ([ADR-0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md)).

## Directory Structure

```text
templates/
├── AGENTS.md / BEHAVIOR.md / CLAUDE.md / SKILL.md
├── CODING_STANDARDS.md / DESIGN.md
├── ADR.md / ADR-ko.md
├── change/          # Change Package: CHANGE.md, TASKS.md (+ -ko)
├── agent-eval/      # trace example, baseline eval, risk policy, harness dataset
├── github/          # PR template, security CODEOWNERS sample, agent-contract-gate, merged-branch cleanup
├── workflows/       # ci, supply-chain, sbom, release-security, publish-openforge-status, research-evidence-backfill
├── scripts/         # audit, validation, and evidence scripts
├── policy/          # dependency-policy, plugin-intake-policy
├── container/       # Dockerfile baseline
├── kubernetes/      # base/, bootstrap/, security/
├── gitops/          # Argo CD Application
├── identity/        # OIDC / SSO contract
├── observability/   # OpenTelemetry baseline
├── backup/          # backup/restore runbook
├── offline/         # air-gap bundle manifest, trusted plugin catalog
├── documentation/   # OSS documentation portal blueprint
├── design/          # README template, landing page, architecture, status, design tokens
├── go/              # Go Makefile
└── portfolio/       # openforge-project-status example
```

## Project-Level Contracts

- `AGENTS.md` — concise agent execution contract. `CLAUDE.md` is a thin adapter; `BEHAVIOR.md`/`SKILL.md` are behavior and skill definition forms ([Agent Engineering](/oss/en/openforge/standards/agent-engineering)).
- `CODING_STANDARDS.md` — detailed coding/review rules
- `DESIGN.md` — project design-system contract ([Design System](/oss/en/openforge/standards/design-system))
- `ADR.md` / `ADR-ko.md` — canonical English ADR and Korean pair
- `change/CHANGE.md`, `change/TASKS.md` — short-lived Change Package for Class C/D and complex Class B work ([Change Management](/oss/en/openforge/standards/change-management))

## GitHub and Workflows

- `github/pull_request_template.md`, `github/CODEOWNERS.security-sample`
- `github/agent-contract-gate.yml` — agent contract verification gate
- `github/cleanup-merged-branch.yml` — merged-branch cleanup ([Branch Protection & Hygiene](/oss/en/openforge/standards/branch-protection))
- `workflows/ci.yml`, `supply-chain.yml`, `sbom.yml`, `release-security.yml`
- `workflows/publish-openforge-status.yml` — downstream repositories publish verified status to OpenForge by PR ([Portfolio](/oss/en/openforge/portfolio))
- `workflows/research-evidence-backfill.yml` — research evidence backfill

Issue templates are not included in `templates/github/`.

## Scripts (`templates/scripts/`)

| Group | Examples |
|---|---|
| Supply chain and toolchain | `verify-supply-chain.sh`, `verify-toolchain.sh`, `check-mutable-inputs.py` |
| Branch protection | `plan-branch-protection.sh`, `check-branch-protection.sh` |
| ADRs and docs | `validate-adrs.sh`, `validate-doc-impact.py` |
| Portfolio | `audit-portfolio.py`, `generate-portfolio.py`, `apply-portfolio-status.py`, `validate-portfolio-maintenance.py`, `validate-external-contributions.py` |
| Agents | `audit-agent-engineering.py`, `audit-agent-skills.py`, `audit-instruction-debt.py`, `evaluate-agent-trace.py`, `compare-agent-evals.py`, `compare-agent-harness-runs.py`, `skill-install.py`, `validate-skill-catalog.py` |
| Security and research evidence | `validate-security-readiness.py`, `import-scorecard.py`, `check-research-evidence.py`, `record-evidence.py` |

## Operational Baselines

- `container/Dockerfile` — non-root user (UID 10001), with a note to pin the base image by digest before production
- `kubernetes/base/` — Deployment, ServiceAccount, Service, Ingress, NetworkPolicy, PodDisruptionBudget, Kustomization
- `kubernetes/bootstrap/README.md` — distribution-neutral cluster bootstrap checklist
- `kubernetes/security/` — Zero Trust profile example, Pod Security and default-deny baseline, optional Istio Ambient STRICT mapping, read-only host check script ([Kubernetes Zero Trust](/oss/en/openforge/standards/kubernetes-zero-trust))
- `gitops/argocd-application.yaml`, `identity/oidc-sso.md`, `observability/otel-baseline.yml`, `backup/restore-runbook.md`, `offline/bundle-manifest.yml`

## Adoption Order

1. Start from the closest ecosystem template.
2. Replace placeholders and pin security-sensitive inputs.
3. When changing a reusable OpenForge default, determine whether the change crosses the ADR threshold.
4. Use the Change Package before broad implementation for Class C/D and complex Class B work.
5. Run the project's CI, security, and compatibility checks.
6. For OSS documentation, use `templates/documentation/blueprint.md` as the contract and expose the project through the shared `/oss/` hub.
7. Document intentional deviations from the baseline.
8. Generate derived assets (such as SVG exports) from source-controlled definitions when possible.

## Canonical Source

- [OpenForge Templates](https://github.com/dasomel/openforge/tree/main/templates)
