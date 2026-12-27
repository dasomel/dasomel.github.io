---
title: Engineering Standards
description: Browse the 42 OpenForge engineering standards by foundation, change, security and supply chain, AI and agents, and governance.
project: OpenForge
path: openforge/standards
order: 1003
lastModified: 2026-12-28
---

# Engineering Standards

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge standards define **verifiable engineering outcomes** rather than mandating a technology stack. Each project chooses the implementation that fits its environment and threat model, and records intentional deviations as ADRs. This portal covers 42 standards from the repository's `docs/`.

## 1. Foundation & Repository

- [Repository Standard](/oss/en/openforge/standards/repository)
- [Documentation Standard](/oss/en/openforge/standards/documentation)
- [Documentation Freshness](/oss/en/openforge/standards/documentation-freshness)
- [GitHub Standard](/oss/en/openforge/standards/github)
- [Branch Protection & Hygiene](/oss/en/openforge/standards/branch-protection)
- [Development Standard](/oss/en/openforge/standards/development)
- [Engineering Tooling Standard](/oss/en/openforge/standards/tooling)
- [Engineering Tooling Matrix](/oss/en/openforge/standards/tooling-matrix)
- [CI/CD Standard](/oss/en/openforge/standards/ci-cd)
- [Release Standard](/oss/en/openforge/standards/release)
- [Internationalization Standard](/oss/en/openforge/standards/i18n)
- [OSS Design System Standard](/oss/en/openforge/standards/design-system)
- [OSS Compliance Standard](/oss/en/openforge/standards/oss-compliance)
- [OSS Release Readiness](/oss/en/openforge/standards/oss-release-readiness)

## 2. Change & Compatibility

- [Change Management & Impact Analysis](/oss/en/openforge/standards/change-management)
- [Decision Management](/oss/en/openforge/standards/decision-management)
- [Upgrade & Compatibility Engineering](/oss/en/openforge/standards/upgrade-compatibility)
- [Reproducible Build](/oss/en/openforge/standards/reproducible-build)

## 3. Security & Supply Chain

- [Security Standard](/oss/en/openforge/standards/security)
- [Supply Chain Security Standard](/oss/en/openforge/standards/supply-chain)
- [Package & Artifact Identity](/oss/en/openforge/standards/package-identity)
- [Plugin Supply-Chain Intake](/oss/en/openforge/standards/plugin-supply-chain)
- [CI/CD Security](/oss/en/openforge/standards/ci-security)
- [CI/CD Resilience](/oss/en/openforge/standards/ci-resilience)
- [Developer Environment Security](/oss/en/openforge/standards/developer-environment-security)
- [Container, Kubernetes & IaC Security](/oss/en/openforge/standards/container-iac-security)
- [Kubernetes Zero Trust Security Baseline](/oss/en/openforge/standards/kubernetes-zero-trust)
- [Secrets & Machine Identity](/oss/en/openforge/standards/secrets-identity)
- [Vulnerability Management](/oss/en/openforge/standards/vulnerability-management)
- [Security Readiness Evidence Contract](/oss/en/openforge/standards/security-readiness-evidence)
- [Security & Supply-Chain Incident Response](/oss/en/openforge/standards/incident-response)
- [Release Security](/oss/en/openforge/standards/release-security)
- [Security Exceptions & Waivers](/oss/en/openforge/standards/security-exceptions)

## 4. AI & Agent Engineering

- [Agent Engineering Standard](/oss/en/openforge/standards/agent-engineering)
- [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security)
- [Agent Skills, Catalog & Distribution](/oss/en/openforge/standards/agent-skills)
- [Agent Behavior Evaluation](/oss/en/openforge/standards/agent-evaluation)
- [AI-Assisted Engineering Security](/oss/en/openforge/standards/ai-engineering-security)

## 5. Governance & Evidence

- [Maintainer Governance](/oss/en/openforge/standards/maintainer-governance)
- [Research Evidence Standard](/oss/en/openforge/standards/research-evidence)
- [User-Centric Validation](/oss/en/openforge/standards/user-centric-validation)
- [Reference Practices Audit](/oss/en/openforge/standards/reference-practices)

## Executable Tooling Beyond the Standards

- [Maturity Assessment CLI](/oss/en/openforge/assessment) — evaluates the standards as deterministic rules (`rules/maturity-v0.1.json`)
- [Portfolio Control Plane](/oss/en/openforge/portfolio) — per-repository verified status and the 38-metric standards audit
- [Ontology](/oss/en/openforge/ontology) — concept/relationship graph and impact queries
- [Reference Implementation Metrics](/oss/en/openforge/reference/metrics) — reference project scorecard
- [Portfolio Upgrade System](https://github.com/dasomel/openforge/blob/main/docs/upgrade-system.md) — portfolio version matrix and upgrade procedure (see the [upgrade standard](/oss/en/openforge/standards/upgrade-compatibility))

## Canonical Source

- [OpenForge `docs/`](https://github.com/dasomel/openforge/tree/main/docs)
- [README — Standards](https://github.com/dasomel/openforge/blob/main/README.md)
