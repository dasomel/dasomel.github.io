---
title: Architecture Blueprints
description: Composing OpenForge templates into a service delivery path, a Kubernetes security baseline, offline bundles, and an OSS documentation portal.
project: OpenForge
path: openforge/blueprints
order: 1005
lastModified: 2026-12-28
---

# Architecture Blueprints

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

The OpenForge repository does not ship one fixed "service architecture"; it ships templates and standards that are composed together. This page summarizes how they fit. See the [Template Catalog](/oss/en/openforge/templates) for the actual files.

## 1. Service Delivery Path

```text
Repository / README pair / AGENTS.md
      ↓
CI (templates/workflows/ci.yml)
      ↓
Supply chain + SBOM (supply-chain.yml, sbom.yml, policy/dependency-policy.yml)
      ↓
Container image (container/Dockerfile, non-root, digest pin)
      ↓
Release security (release-security.yml)
      ↓
Kubernetes workload (kubernetes/base: Deployment, Service, Ingress, NetworkPolicy, PDB)
      ↓
GitOps (gitops/argocd-application.yaml)
      ↓
Identity (identity/oidc-sso.md) + Observability (observability/otel-baseline.yml)
      ↓
Backup / restore validation (backup/restore-runbook.md)
```

The rules for each step are in the [CI/CD](/oss/en/openforge/standards/ci-cd), [Supply Chain Security](/oss/en/openforge/standards/supply-chain), [Container, Kubernetes & IaC Security](/oss/en/openforge/standards/container-iac-security), and [Release Security](/oss/en/openforge/standards/release-security) standards.

## 2. Kubernetes Security Baseline

`templates/kubernetes/security/` holds the reusable parts of the [Kubernetes Zero Trust Security Baseline](/oss/en/openforge/standards/kubernetes-zero-trust). Recommended adoption order:

1. Copy `security-profile.example.yml` into the project's design/adoption record and select a profile.
2. Run `check-host-security.sh` (read-only) on representative Linux nodes; do not mutate firewall or LSM state yet.
3. Apply workload runtime controls and verify application compatibility.
4. Prepare every required allow rule first, then apply the default-deny policy.
5. Configure the External/Internal Gateway and address pools.
6. If Cilium Host Firewall is used, start in audit mode and validate required traffic before enforcement.
7. If Istio Ambient is used, validate mesh enrollment/mTLS before applying `STRICT`.
8. Restrict egress and record required external dependencies.
9. Add deterministic allow/deny regression checks and rollback evidence.

The cluster itself follows the `kubernetes/bootstrap/README.md` checklist (preflight for version, CNI, storage, Ingress/Gateway, certificates, time sync, and baseline add-ons). It is not tied to a distribution (kubeadm, Kubespray, RKE2, Talos, k3s, and others).

## 3. Offline / Air-Gap Bundles

`templates/offline/bundle-manifest.yml` lists images, charts, SBOM, provenance, and checksums with digests and records source and build revisions. Bundles must be independently verifiable without contacting the public internet, and missing or unverified inputs SHOULD fail closed ([Supply Chain Security](/oss/en/openforge/standards/supply-chain)). Plugins in air-gapped environments follow `trusted-plugin-catalog.yml` and [Plugin Supply-Chain Intake](/oss/en/openforge/standards/plugin-supply-chain).

## 4. OSS Documentation Portal

`templates/documentation/blueprint.md` separates the source repository from the public documentation portal. Standards, configuration, scripts, and exact implementation examples stay in the repository; the portal explains and links to them. The URL model is `/oss/{project}/` with concepts, getting-started, reference, operations, troubleshooting, and adr sections, plus `/oss/en/` English paths. This portal follows that blueprint.

## Canonical Source

- [Templates README](https://github.com/dasomel/openforge/blob/main/templates/README.md)
- [Kubernetes security templates](https://github.com/dasomel/openforge/blob/main/templates/kubernetes/security/README.md)
- [Documentation Site Blueprint](https://github.com/dasomel/openforge/blob/main/templates/documentation/blueprint.md)
