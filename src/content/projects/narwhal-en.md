---
title: "Narwhal"
description: "A reproducible and verifiable Kubernetes Internal Developer Platform"
github: "https://github.com/dasomel/narwhal"
tags: ["Kubernetes", "Vagrant", "GitOps", "IDP", "Istio Ambient", "Argo CD", "Cilium", "Air-Gap", "Keycloak", "Observability"]
order: 6
type: "own"
featured: true
problem: "Integrating dozens of cloud-native components creates recurring DNS, TLS, identity, networking, startup-order, and version-compatibility failures that must be re-proven after upgrades"
solution: "Integrate 48 GitOps-managed ArgoCD applications into one reproducible IDP and connect a dated incident log (532 rows) to 400+ static regression checks plus live cluster verification"
---

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

## Project Overview

**Narwhal** is an open-source **Internal Developer Platform (IDP)** built around Kubernetes. It combines GitOps, IAM/SSO, service mesh, observability, registry, storage, backup, policy, API gateway, and management portal capabilities into one reproducible platform unit.

Narwhal is not primarily a Kubernetes installer. Its product boundary is the **integration seam between independently developed projects**.

## Current Scale

These figures were checked directly against the v1.5.0 source and CHANGELOG. Some numbers in the README body (35 apps, 440 incidents, 51 checks, 104 images, 27 charts) have not been updated and differ from the values below.

| Metric | Current state |
|---|---|
| Activity | Developed since 2026-02-08; CHANGELOG covers 0.1.0 to 1.5.0, latest v1.5.0 (2026-11-14) |
| Integration | 48 ArgoCD applications (47 in `narwhal-apps` + the app-of-apps; 48/48 Synced/Healthy in v1.5.0 verification) |
| Regression | 400+ checks (R1–R345) in `regression-check-kakao.sh --static`, run in CI on every push and PR |
| Live verification | `verify-cluster.sh` with 17 sections; `test-sso.sh` passed 160/160 (HA) and 144/144 (single) |
| Integration knowledge | 532 dated rows in `lessons-log.md` |
| Deployment | Vagrant ARM64 (HA 3+3 or single-node), Kakao Cloud AMD64, air-gapped |
| Offline bundle | 108 images in `images.txt` (one list for both architectures), 26 Helm charts, binaries, manifests, and OS packages |

These numbers are engineering evidence of repeated integration and verification, not simply activity metrics.

## Current Status

The latest release is **v1.5.0** (2026-11-14). It adds a single-node local development profile next to the default HA topology and ships the redesigned Portal 1.1.15 together with notification channels, authentication, and encrypted-backup integration.

- **Explicit local topology** (#662, #664): HA (3 control-plane + 3 worker nodes) is the default. `NARWHAL_TOPOLOGY=single ./scripts/up.sh` uses one 10 vCPU / 24GB VM and one CNPG instance, and provides no HA
- **Notification channels**: channel setup and a firing-alerts view through Portal-managed Alertmanager receivers (#612, #614)
- **Keycloak**: 30-day retention of user login events and the `view-events` permission for the Portal service account (#648, #652)
- **Encrypted OpenBao snapshots** (#613): GitOps pins the recipient fingerprint and the private key stays offline; restores must be verified separately with the runbook
- **Harbor security DB**: bounded retries on transient 5xx from the `trivy-db-refresh` retention and GC calls (#670)
- **Verification**: on fresh installs, HA reached 48/48 apps Synced/Healthy and `test-sso.sh` 160/160; single reached 48/48 apps and `test-sso.sh` 144/144
- Components: Kubernetes 1.35.7, nfs-quota-agent 0.5.0, Portal image 1.1.15

The previous v1.4.0 (2026-11-09) was a stabilization release (8GB worker VMs, a dedicated NFS data disk on master-1, CNPG/Velero/Trivy alerts), and v1.3.0 (2026-10-22) was a hardening release that added the air-gap bundle integrity chain and narrowed trust boundaries.

The v1.5.0 known limits still apply: full-backup success is tracked in #657, so `PartiallyFailed` must be treated as a failure; the Keycloak Operator can stay NotReady after an API connectivity outage (#656); and developers without a team mapping get a broad default namespace scope (#659).

## Platform Components

### Kubernetes and networking

- Kubernetes **v1.35**
- Cilium **v1.19.x**
- Hubble **v1.19.x**
- kube-vip **v1.1.x**
- MetalLB **v0.16.x**
- Apache APISIX **3.15.x**

### GitOps and identity

- Argo CD **v3.4.x**
- Gitea **v1.26.x**
- Keycloak **26.5.x**

### Observability

- Prometheus Stack **v0.91.x**
- Loki **3.7.x**
- Grafana Alloy **v1.17.x**
- Tempo **2.9.x**
- Hubble

### Platform services

- Harbor **v2.15.x**
- OpenBao **v2.5.x**
- Kyverno **v1.18.x**
- Headlamp **v0.46.x**
- SeaweedFS **v4.34.x**
- Velero **v1.18.x**
- CloudNative-PG **v1.29.x**
- Istio **v1.30.x** in ambient mode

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

The incident log records not only what fixed an incident, but also how to distinguish it from similar failures and which tempting fixes do not work. As of v1.5.0 the log holds 532 dated rows and the static suite has more than 400 checks. The two numbers differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites.

## Verification Model

Narwhal validates different layers for different questions.

| Layer | Scope | Question |
|---|---:|---|
| Cluster verification | 17 sections | Is the cluster and platform actually healthy? |
| SSO verification | 160/160 (HA, v1.5.0) | Does identity work end to end across integrated apps? |
| Regression | 400+ (static) | Have known integration failures returned? |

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

Narwhal Portal (Next.js 16 + React 19) provides the day-2 user experience for the platform: dashboard, applications, alerts, security, cost, governance, catalog, and architecture views. Under ADR-0001 the portal code was consolidated from the separate `narwhal-portal` repository into the narwhal repository's `portal/` directory (2026-10-15), and releases are tagged `portal/vX.Y.Z` with the image `ghcr.io/dasomel/narwhal-portal`. narwhal v1.5.0 pins Portal image 1.1.15.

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
