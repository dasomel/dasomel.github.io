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

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

## Project Overview

**Narwhal** is an open-source **Internal Developer Platform (IDP)** built around Kubernetes. It combines GitOps, IAM/SSO, service mesh, observability, registry, storage, backup, policy, API gateway, and management portal capabilities into one reproducible platform unit.

Narwhal is not primarily a Kubernetes installer. Its product boundary is the **integration seam between independently developed projects**.

## Current Scale

These figures were checked against the v1.6.0 source and CHANGELOG. Verification results are the ones recorded in the upstream CHANGELOG, and numbers in the README body are either as of v1.5.0 or rounded, so they differ from the values below.

| Metric | Current state |
|---|---|
| Activity | Developed since 2026-02-08; CHANGELOG covers 0.1.0 to 1.6.0, latest v1.6.0 (2026-12-21) |
| Integration | 62 ArgoCD applications (61 in `narwhal-apps` + the app-of-apps; 62/62 Synced/Healthy on the 2026-12-21 single-node fresh install) |
| Regression | 590+ checks (592 `check`/`check_not` call sites, R1–R499) in `regression-check-kakao.sh --static`, run in CI on every push and PR |
| Live verification | `verify-cluster.sh` with 17 sections (2026-12-21 single: 133 PASS / 0 FAIL / 3 WARN); `test-sso.sh` 144/144 (single). HA was not exercised for v1.6.0 |
| Integration knowledge | 704 dated rows in `lessons-log.md` |
| Deployment | Vagrant ARM64 (HA 3+3 or single-node), Kakao Cloud AMD64, air-gapped |
| Offline bundle | 106 images in `images.txt` (one list for both architectures), Helm charts, binaries, manifests, and OS packages. Air-gap install was not verified for v1.6.0 |

These numbers are engineering evidence of repeated integration and verification, not simply activity metrics.

## Current Status

The latest release is [**v1.6.0**](https://github.com/dasomel/narwhal/releases/tag/v1.6.0) (2026-12-21). It makes Kubernetes 1.38.0 the default install and upgrades more than 30 OSS components since v1.5.0.

- **Kubernetes 1.38.0 by default**: the 1.36.8 → 1.37.4 → 1.38.0 live upgrade was checked on a local single-node cluster, with `scripts/ops/upgrade-k8s.sh`
- **Version management**: `versions/*.yaml` manifests generate the `VERSIONS.md` tables and the Portal's OSS version list, and static checks block pin drift and floating revisions
- **Kyverno 1.20**: policies moved to the `policies.kyverno.io` CEL types
- **Operations and security**: kube-apiserver audit logs retained in Loki, alerts for certificate expiry, CoreDNS SLIs, admission webhooks and CNPG backups, and hardening with NetworkPolicies, ResourceQuotas and read-only root filesystems
- **Verification (2026-12-21 single-node fresh install)**: 62/62 apps Synced/Healthy, `verify-cluster.sh` 133 PASS / 0 FAIL / 3 WARN, `test-sso.sh` 144 PASS / 0 FAIL, `verify-backup.sh` 16 PASS / 1 FAIL / 4 WARN (the FAIL is the OpenBao snapshot recipient, which is activated per cluster)
- Components: Kubernetes 1.38.0, nfs-quota-agent 0.6.0, Portal image 1.2.0

Known limitations of v1.6.0: the air-gap bundle build and an `AIRGAP=1` install, the HA (3+3) topology, and CNCF conformance for 1.38 were not run for this release. On a fresh install `trivy-server` stays in CrashLoopBackOff until the Trivy DB is copied into Harbor, and the operator has to set the OpenBao snapshot recipient.

Since v1.6.0, main has accumulated the following unreleased platform work.

- encrypted Kubernetes etcd snapshots every 6 hours (kept 7 days) and a daily copy to the operator's Mac. The snapshot job was tried only on a throwaway kubeadm cluster, not on Vagrant or Kakao.
- the kube-apiserver audit log moves to its own Loki tenant that Grafana cannot query, and the `guest` group is refused at Grafana login
- passwords and tokens removed from install script command lines and install output
- static regression checks split over 8 CI shards

The previous v1.5.0 (2026-11-14) added the single-node development profile (`NARWHAL_TOPOLOGY=single`, 10 vCPU / 24GB, no HA), notification channels and encrypted OpenBao snapshots. The issues listed as its known limits, #657 (full backup), #656 (Keycloak Operator) and #659 (scope of developers without a team mapping), were closed on 2026-11-15.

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

- Prometheus Stack **v0.95.x**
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

The incident log records not only what fixed an incident, but also how to distinguish it from similar failures and which tempting fixes do not work. As of v1.6.0 the log holds 704 dated rows and the static suite has more than 590 checks. The two numbers differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites.

## Verification Model

Narwhal validates different layers for different questions.

| Layer | Scope | Question |
|---|---:|---|
| Cluster verification | 17 sections | Is the cluster and platform actually healthy? |
| SSO verification | 144/144 (single, v1.6.0) | Does identity work end to end across integrated apps? |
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

Narwhal Portal (Next.js 16 + React 19) provides the day-2 user experience for the platform: dashboard, applications, alerts, security, cost, governance, catalog, and architecture views. Under ADR-0001 the portal code was consolidated from the separate `narwhal-portal` repository into the narwhal repository's `portal/` directory (2026-10-15), and releases are tagged `portal/vX.Y.Z` with the image `ghcr.io/dasomel/narwhal-portal`. narwhal v1.6.0 pins Portal image 1.2.0.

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
