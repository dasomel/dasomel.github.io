---
title: Platform Overview
description: Narwhal IDP design principles, three-tier model, HA/single topologies, and v1.6.0 component versions.
project: Narwhal
path: narwhal/overview
order: 1100
lastModified: 2026-12-28
---

# Platform Overview

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

**Narwhal** is an open-source **Internal Developer Platform (IDP)** that integrates GitOps, IAM/SSO, Service Mesh, Observability, Registry, Storage, Backup, Policy, API Gateway, and a Management Portal on Kubernetes v1.38.0, delivering **one reproducible platform from install through verification and day-2 operations**. It is not a Kubernetes installer: it is the integration layer that makes independently developed projects work together on DNS, certificates, identity, networking, startup order, and version compatibility.

## Core Engineering Philosophy

1. **Integration is the product**: Narwhal scripts and CI-verifies the seams between components (the OIDC `aud` claim the API server accepts, SSO cookies the mesh can break, chart repositories that vanish in an air gap, policies that will reject a pod) rather than the components themselves.
2. **Incident → Lesson → Discriminator → Regression Test**: integration failures are recorded with a discriminator in `docs/common/lessons-log.md` (704 dated rows at v1.6.0). Those records feed the checks in `regression-check-kakao.sh --static` (more than 590 static checks numbered R1–R499), which the CI lint workflow runs on every push to main and every pull request.
3. **Deployment-target agnostic**: the same platform layer runs on Vagrant (Apple Silicon arm64), Kakao Cloud (AMD64), and fully air-gapped networks. The air-gap bundle carries container images, Helm charts, binaries, remote manifests, and OS packages, and `AIRGAP=1 scripts/up.sh` installs with the default route removed.

## Three-Tier Architecture Model

<Mermaid chart={`flowchart TB
  L3["L3 · Management & Developer Experience\nNarwhal Portal 1.2.0 (portal/) · metrics · GitOps status · security · cost · self-service catalog"]
  L2["L2 · Platform Services & Governance\nArgo CD + Gitea · Keycloak + APISIX · Prometheus/Grafana/Loki/Tempo · Harbor · NFS/SeaweedFS/CNPG · Velero · OpenBao/Kyverno/Falco"]
  L1["L1 · Infrastructure & Core Networking\nKubernetes v1.38.0 (HA 3+3 or single) · kube-vip · Cilium · MetalLB · Istio Ambient · Ubuntu 26.04 XFS box"]
  L3 -->|"platform APIs / identity / telemetry"| L2
  L2 -->|"cluster services / policy / storage / networking"| L1`} />

Higher layers consume stable platform contracts instead of exposing lower-layer implementation details. Per ADR-0001, the management portal source now lives in the narwhal repository under `portal/`, and the cluster pins the image `ghcr.io/dasomel/narwhal-portal:1.2.0`.

## Topologies and Baseline

- **HA (default)**: 3 masters (2 vCPU / 6GB) + 3 workers (4 vCPU / 8GB). The VMs total 18 vCPU and 42GB, so the host needs 48GB+ RAM. A 3-member etcd quorum tolerates the loss of one control-plane node.
- **single (since v1.5.0)**: `NARWHAL_TOPOLOGY=single ./scripts/up.sh` creates one 10 vCPU / 24GB VM. It runs one CNPG instance and reduced replica counts and is a development profile with no HA.
- **Network CIDRs**: Node `192.168.56.0/24`, API VIP `192.168.56.100`, Pod `10.244.0.0/16`, Service `10.96.0.0/12`, MetalLB pool `192.168.56.200-220`
- **DNS**: `*.local.narwhal.internal` → `192.168.56.200` (dnsmasq on the master nodes)
- **Base box**: `dasomel/ubuntu-26.04-xfs` 0.3.1 (Ubuntu 26.04, kernel 7.0). The validated local path is VMware Fusion on Apple Silicon. The only supported node OSes are Ubuntu 24.04 and 26.04; provisioning scripts stop on any other OS.

## Key Component Versions (from VERSIONS.md)

| Area | Components |
|---|---|
| Networking | Cilium 1.20.5, kube-vip 1.3.2, MetalLB 0.16.2, APISIX 3.21.0 |
| Mesh | Istio 1.32.1 (ambient) |
| GitOps | Argo CD 3.6.7, Gitea 28.4.0 |
| Identity & security | Keycloak 26.8.3, cert-manager 1.21.3, OpenBao 2.7.3, Kyverno 1.20.0, Falco 0.45.2 |
| Data & backup | CloudNative-PG 1.31.0 (PostgreSQL 18.7), SeaweedFS 4.58, Velero 1.19.0 |
| Observability & registry | kube-prometheus-stack chart 96.4.0, Loki 3.7.11, Tempo 3.1.2, Alloy 1.23.0, Harbor 2.16.0 |

By owner decision (2026-12-17), v1.6.0 makes Kubernetes 1.38.0, released 2026-12-16, the default. The upstream schedule supports 1.38 until 2028-02-28. Note that Cilium 1.20.5 is tested upstream only on Kubernetes 1.33–1.36, cert-manager states support only up to 1.36, and Istio 1.32.1 has an open waypoint Gateway controller issue (istio/istio#61940). See [Regression & Chaos Testing](/oss/en/narwhal/testing) for what was verified.
