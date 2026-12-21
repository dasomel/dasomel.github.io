---
title: "Narwhal"
description: "A reproducible and verifiable Kubernetes Internal Developer Platform"
github: "https://github.com/dasomel/narwhal"
tags: ["Kubernetes", "Vagrant", "GitOps", "IDP", "Istio Ambient", "Argo CD", "Cilium", "Air-Gap", "Keycloak", "Observability"]
order: 6
type: "own"
featured: true
problem: "Integrating dozens of cloud-native components creates recurring DNS, TLS, identity, networking, startup-order, and version-compatibility failures that must be re-proven after upgrades"
solution: "Integrate 62 GitOps-managed ArgoCD applications into one reproducible IDP and connect a dated incident log (704 rows) to 590+ static regression checks plus live cluster verification"
---

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

## Project Overview

**Narwhal** is an open-source **Internal Developer Platform (IDP)** built around Kubernetes. It combines GitOps, IAM/SSO, service mesh, observability, registry, storage, backup, policy, API gateway, and management portal capabilities into one reproducible platform unit.

Narwhal is not primarily a Kubernetes installer. Its product boundary is the **integration seam between independently developed projects**.

## Current Scale

These figures were checked directly against the v1.6.0 source and CHANGELOG. The numbers at the top of the README (1370 commits, 530 incidents, 447 checks) are stated as of v1.5.0, and some versions in the README Components table (Cilium 1.19.x, Kyverno 1.18.x, APISIX 3.15.x, and others) have not been updated and differ from `VERSIONS.md`. The values below follow `VERSIONS.md` and the repository files.

| Metric | Current state |
|---|---|
| Activity | Developed since 2026-02-08; CHANGELOG covers 0.1.0 to 1.6.0, latest v1.6.0 (2026-12-21) |
| Integration | 62 ArgoCD applications (61 in `narwhal-apps` + the app-of-apps; 62/62 Synced/Healthy in the v1.6.0 fresh-install rehearsal) |
| Regression | 592 `check`/`check_not` calls (R1–R499) in `regression-check-kakao.sh --static`, run in CI on every push and PR |
| Live verification | `verify-cluster.sh` with 16 sections (fresh install: 133 PASS / 0 FAIL / 3 WARN); `test-sso.sh` 144 PASS / 0 FAIL (single) |
| Integration knowledge | 704 dated rows in `lessons-log.md` |
| Version manifests | 64 `versions/*.yaml` files, 17 generated regions in `VERSIONS.md` |
| Deployment | Vagrant ARM64 (HA 3+3 or single-node), Kakao Cloud AMD64, air-gapped |
| Offline bundle | 106 images in `images.txt` (one list for both architectures), Helm charts, binaries, manifests, and OS packages |

These numbers are engineering evidence of repeated integration and verification, not simply activity metrics.

## Current Status

The latest release is **v1.6.0** (2026-12-21). It moves the default install to Kubernetes v1.38.0 and upgrades more than 30 OSS components since v1.5.0.

- **Kubernetes v1.38.0 default**: the local single-node cluster was live-upgraded on 2026-12-17 with `scripts/ops/upgrade-k8s.sh` in two hops, v1.36.8 → v1.37.4 → v1.38.0 (both PASS), and a fresh install was rehearsed on 2026-12-21. The upgrade script has preflight gates, a checkpoint, per-node apply, post verification, rollback, and a report ConfigMap
- **OSS upgrades**: Cilium 1.20.5, Istio 1.32.1, cert-manager 1.21.3, Argo CD 3.6.7, Keycloak 26.8.3, Harbor 2.16.0 (official multi-arch images), Gitea 28.4.0, Tempo 3.1.2, CNPG 1.31.0, and more
- **Kyverno 1.20.0**: 1.20 no longer executes the legacy `kyverno.io` policies, so the policies were converted to the CEL-based `ValidatingPolicy`, `MutatingPolicy`, and `ImageValidatingPolicy`
- **Version manifests and pin guards**: `versions/*.yaml` generates the `VERSIONS.md` tables, and R488, R489, and R497–R499 reject pin mismatches, hand edits in generated regions, and floating `targetRevision`s
- **CNCF conformance inputs pinned**: Sonobuoy v0.57.6, the `conformance:v1.38.0` image (digest-pinned), 467 tests. No conformance run or submission yet
- **Security**: security wave 1 fixes the image findings that have an upstream fix, and Secret values and Keycloak passwords no longer appear on `kubectl` or `kcadm` command lines (passed over stdin, R477 and R478)
- **Provisioning**: Phase 2 starts only when every node has the Phase 1 completion marker, and the Cilium wait is retried a bounded number of times
- Components: Kubernetes 1.38.0, nfs-quota-agent 0.6.0, Portal image 1.2.0

The previous v1.5.0 (2026-11-14) added the single-node local development profile, the redesigned Portal 1.1.15, and notification-channel, authentication, and encrypted-backup integration; v1.4.0 (2026-11-09) was a stabilization release with 8GB worker VMs and a dedicated NFS data disk on master-1.

The v1.6.0 known limits are kept here as well. The air-gap bundle build and an `AIRGAP=1` install, the HA (3+3) topology, and a Kubernetes 1.38 conformance run were not exercised in this release. After a fresh install, an operator has to copy the Trivy DB and set up the per-cluster OpenBao snapshot recipient. Cilium 1.20.5, cert-manager 1.21.3, and Istio 1.32.1 are outside their upstream test ranges on 1.37 and 1.38, so they are marked `untested`.

## Platform Components

### Kubernetes and networking

- Kubernetes **v1.38**
- Cilium **v1.20.x**
- Hubble **v1.20.x**
- kube-vip **v1.3.x**
- MetalLB **v0.16.x**
- Apache APISIX **3.21.x**

### GitOps and identity

- Argo CD **v3.6.x**
- Gitea **v28.4.x**
- Keycloak **26.8.x**

### Observability

- Prometheus Stack **v0.95.x** (operator, chart 96.4.0)
- Loki **3.7.x**
- Grafana Alloy **v1.23.x**
- Tempo **3.1.x**
- Hubble

### Platform services

- Harbor **v2.16.x**
- OpenBao **v2.7.x**
- Kyverno **v1.20.x**
- Headlamp **v0.46.x**
- SeaweedFS **v4.58.x**
- Velero **v1.19.x**
- CloudNative-PG **v1.31.x**
- Istio **v1.32.x** in ambient mode

## Integration Seams as Product

A typical identity-to-application path crosses several independent systems:

```text
Keycloak OIDC
      ↓
APISIX authentication
      ↓
service routing
      ↓
Istio ambient / ztunnel
      ↓
Kubernetes workload
```

Narwhal records the assumptions at these boundaries as documentation, scripts, health checks, and regression checks so they can be revalidated during upgrades.

## Knowledge as Tests

The core maintenance loop is:

```text
Incident
   ↓
Root Cause
   ↓
Discriminator
   ↓
Regression Check
   ↓
Upgrade Gate
```

The incident log records not only what fixed an incident, but also how to distinguish it from similar failures and which tempting fixes do not work. As of v1.6.0 the log holds 704 dated rows and the static suite has 592 `check`/`check_not` calls. The two numbers differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites.

## Verification Model

Narwhal validates different layers for different questions.

| Layer | Scope | Question |
|---|---:|---|
| Cluster verification | 16 sections | Is the cluster and platform actually healthy? |
| SSO verification | 144 PASS / 0 FAIL (single fresh install, v1.6.0) | Does identity work end to end across integrated apps? |
| Regression | 590+ (static) | Have known integration failures returned? |

This separation keeps fast CI regression checks independent from deeper live-cluster validation.

## Air-Gapped Installation

Disconnected installation is a first-class deployment target.

```text
Online build
   ↓
images / charts / binaries / manifests / packages
   ↓
architecture-specific offline bundle
   ↓
verification
   ↓
install without live Internet
```

The bundle contains the artifacts required to reproduce the platform without reaching upstream registries during installation.

## Management Portal

Narwhal Portal (Next.js 16 + React 19) provides the day-2 user experience for the platform: dashboard, applications, alerts, security, cost, governance, catalog, and architecture views. Under ADR-0001 the portal code was consolidated from the separate `narwhal-portal` repository into the narwhal repository's `portal/` directory (2026-10-15), and releases are tagged `portal/vX.Y.Z` with the image `ghcr.io/dasomel/narwhal-portal`. narwhal v1.6.0 pins Portal image 1.2.0 (a linux/amd64 and arm64 image index, signed with cosign).

The product boundary is therefore:

```text
Narwhal = platform integration + operation
Portal  = developer / operator experience
```

## Getting Started

```bash
git clone https://github.com/dasomel/narwhal.git
cd narwhal

# Build the bundle for the host architecture once (Apple Silicon shown)
AIRGAP_ARCH=arm64 scripts/airgap/07-save-binaries.sh
AIRGAP_ARCH=linux/arm64 scripts/airgap/03-save-helm-charts.sh

# Recommended entry point (includes the bundle preflight); NARWHAL_TOPOLOGY=single for single-node
./scripts/up.sh

vagrant ssh master-1 -c "kubectl get nodes"
vagrant ssh master-1 -c "bash /home/vagrant/scripts/test/verify-cluster.sh"
```

The validated local path is VMware Fusion on Apple Silicon (arm64), and the HA profile needs 48GB+ of host RAM. Kakao Cloud (AMD64) deployment and an air-gapped install profile are maintained separately.

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [Platform Overview](/oss/en/narwhal/overview) | IDP scope and integration philosophy |
| Architecture | [Cluster Architecture](/oss/en/narwhal/architecture) | HA control plane, networking, service layout |
| GitOps | [GitOps Workflow](/oss/en/narwhal/gitops) | Argo CD + Gitea App-of-Apps |
| Networking | [Networking & Ingress](/oss/en/narwhal/networking) | Cilium, MetalLB, APISIX, DNS |
| Security | [Security & SSO](/oss/en/narwhal/security) | Keycloak, OpenBao, Kyverno, TLS |
| Observability | [Monitoring & Logs](/oss/en/narwhal/observability) | Prometheus, Grafana, Loki, Tempo, Hubble |
| Storage | [Storage & Databases](/oss/en/narwhal/storage) | NFS CSI, SeaweedFS, quota, PostgreSQL |
| Operations | [Day-2 Operations & DR](/oss/en/narwhal/operations) | Backup, restore, upgrades, air-gap |
| Testing | [Regression Testing & Chaos](/oss/en/narwhal/testing) | Live verification and regression practice |

## Project Relationship

```text
kube-ready-box
       ↓
   Narwhal IDP
   ├── nfs-quota-agent
   ├── ldapium
   └── Narwhal Portal (portal/)

OpenForge
   └── shared engineering / supply-chain practices
```
