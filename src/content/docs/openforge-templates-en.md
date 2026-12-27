---
title: Template Catalog
description: The actual structure of OpenForge's templates/ directory — project contracts, workflows, scripts, and operational baseline templates.
project: OpenForge
path: openforge/templates
order: 1004
lastModified: 2026-12-27
---

# Template Catalog

> Based on OpenForge main 3bd605d (2026-12-22) · checked 2026-12-27

Templates are deliberately **conservative starting points**. Adapt versions, permissions, paths, commands, domains, images, identities, and ecosystem-specific controls rather than treating them as universal drop-in configuration ([ADR-0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md)).

## Directory Structure

```text
templates/
├── AGENTS.md / BEHAVIOR.md / CLAUDE.md / SKILL.md
├── CODING_STANDARDS.md / DESIGN.md
├── ADR.md / ADR-ko.md
├── agent-skill-verification.json / documentation-impact.example.json / portfolio.example.yml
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
- `agent-skill-verification.json` — skill verification record example (`openforge-agent-skill-verification/v1`): fresh session, agent runtime, happy-path and edge-case scenarios with evidence, deterministic check commands and results, runtime evidence
- `documentation-impact.example.json` — example documentation/blog impact declaration for a change (validated by `validate-doc-impact.py`, [Documentation Freshness](/oss/en/openforge/standards/documentation-freshness))
- `portfolio.example.yml` — portfolio configuration read by `audit-portfolio.py --config` (`openforge-portfolio/v1`). Each repository lists `id`, `repository`, `path`, `category`, `archetype`, `profile`, `ui`, `container` and `env`, with paths resolved against `workspaceRoot`.

## Agent Evaluation Templates (`agent-eval/`)

| File | Content |
|---|---|
| `trace.example.json` | `openforge-agent-trace/v1` trace example |
| `baseline.eval.json` | trusted baseline example (`openforge-agent-eval/v1`, per-behavior results and summary) |
| `risk-policy.json` | `openforge-agent-risk-policy/v1` path risk policy: default `low`, trace required at `high`; workflows, `templates/scripts/`, `templates/agent-eval/` and `.agents/` are high, `docs/agent-*.md` is medium |
| `traces/` | the repository's own operational trace (`2026-08-risk-based-trace-gate.json`) |
| `harness-dataset.example.json` | experimental harness dataset example (`openforge-agent-harness-dataset/v1`) |
| `portfolio.pilots.yml` | AGENT-005 pilot portfolio config (Narwhal, KubeMetal, nfs-quota-agent) |

See [Agent Behavior Evaluation](/oss/en/openforge/standards/agent-evaluation) for usage.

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
| Portfolio | `audit-portfolio.py`, `generate-portfolio.py`, `apply-portfolio-status.py`, `validate-portfolio-maintenance.py`, `validate-external-contributions.py`, `check-version-matrix.py` |
| Agent contract audits | `audit-agent-engineering.py`, `audit-agent-skills.py`, `audit-instruction-debt.py`, `swallowed_failure_detector.py`, `generate-agent-audit-matrix.py`, `validate-behaviors.sh`, `audit-agent-behaviors.py` (deprecated compatibility entry point) |
| Agent traces and evaluation | `record-agent-event.py`, `evaluate-agent-trace.py`, `compare-agent-evals.py`, `agent-eval-gate.py`, `bind-agent-verification.py`, `check-agent-trace-requirement.py`, `check-agent-trace-evidence.py`, `compare-agent-harness-runs.py`, `agent_behavior_metric.py`/`agent_operational_metric.py` (modules for the audit engine) |
| Skills | `skill-install.py`, `validate-skill-catalog.py` |
| Security and research evidence | `validate-security-readiness.py`, `import-scorecard.py`, `inventory-legacy-evidence.py`, `check-research-evidence.py`, `record-evidence.py`, `backfill-actions-evidence.py` |

Arguments and behavior of each script are in the [Script Reference](/oss/en/openforge/reference/scripts).

## Operational Baselines

- `container/Dockerfile` — non-root user (UID 10001), with a note to pin the base image by digest before production
- `kubernetes/base/` — Deployment, ServiceAccount, Service, Ingress, NetworkPolicy, PodDisruptionBudget, Kustomization
- `kubernetes/bootstrap/README.md` — distribution-neutral cluster bootstrap checklist
- `kubernetes/security/` — Zero Trust profile example, Pod Security and default-deny baseline, optional Istio Ambient STRICT mapping, read-only host check script ([Kubernetes Zero Trust](/oss/en/openforge/standards/kubernetes-zero-trust))
- `gitops/argocd-application.yaml`, `identity/oidc-sso.md`, `observability/otel-baseline.yml`, `backup/restore-runbook.md`, `offline/bundle-manifest.yml`

## Design, Documentation and Language Templates

- `design/README-template.md` — README skeleton
- `design/project-landing.html`, `design/project-landing.css` — starting point for a project landing page
- `design/design-tokens.css` — `--of-*` CSS variables such as `--of-bg`, `--of-surface`, `--of-text`, `--of-muted`, `--of-border`, `--of-accent`, `--of-radius`
- `design/architecture.md` — architecture document form; `design/status.md` — form for the current release (version, date, alpha/beta/stable/maintenance) and a capability matrix (capability, status, validation, notes)
- `documentation/blueprint.md` (+ `-ko`) — OSS documentation portal blueprint ([Architecture Blueprints](/oss/en/openforge/blueprints))
- `go/Makefile` — `fmt` (`gofumpt -w .`), `lint` (`go vet ./...`), `test` (`go test ./...`), `check` (no gofumpt diff + vet + test). The `GOFUMPT` variable selects the executable.
- `portfolio/status.example.json` — example `openforge-project-status/v1` publication payload ([Portfolio](/oss/en/openforge/portfolio))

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
