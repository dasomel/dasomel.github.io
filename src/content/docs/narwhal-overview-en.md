---
title: Platform Overview
description: Narwhal IDP design principles, three-tier model, HA/single topologies, and v1.6.0 component versions.
project: Narwhal
path: narwhal/overview
order: 1100
lastModified: 2026-12-21
---

# Platform Overview

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

**Narwhal** is an open-source **Internal Developer Platform (IDP)** that integrates GitOps, IAM/SSO, Service Mesh, Observability, Registry, Storage, Backup, Policy, API Gateway, and a Management Portal on Kubernetes v1.38.0, delivering **one reproducible platform from install through verification and day-2 operations**. It is not a Kubernetes installer: it is the integration layer that makes independently developed projects work together on DNS, certificates, identity, networking, startup order, and version compatibility.

## Core Engineering Philosophy

1. **Integration is the product**: Narwhal scripts and CI-verifies the seams between components (the OIDC `aud` claim the API server accepts, SSO cookies the mesh can break, chart repositories that vanish in an air gap, policies that will reject a pod) rather than the components themselves.
2. **Incident → Lesson → Discriminator → Regression Test**: integration failures are recorded with a discriminator in `docs/common/lessons-log.md` (704 dated rows at v1.6.0). Those records feed the checks in `regression-check-kakao.sh --static` (numbered R1–R499, 592 `check`/`check_not` call sites), which the CI lint workflow runs on every push.
3. **Deployment-target agnostic**: the same platform layer runs on Vagrant (Apple Silicon arm64), Kakao Cloud (AMD64), and fully air-gapped networks. The air-gap bundle carries container images, Helm charts, binaries, remote manifests, and OS packages, and `AIRGAP=1 scripts/up.sh` installs with the default route removed.
4. **Each version value lives in one place**: since v1.6.0, every component has a `versions/<name>.yaml` manifest (64 in total) that records its authoritative version and the repository locations (sinks) that repeat it. The component tables in `VERSIONS.md` are generated from these manifests with `make versions`, and static checks catch a pin that drifts. Details are in [Compatibility Matrix & Upgrades](/oss/en/narwhal/upgrade-compatibility).

## Three-Tier Architecture Model

<Mermaid chart={`flowchart TB
  L3["L3 · Management & Developer Experience\nNarwhal Portal 1.2.0 (portal/) · metrics · GitOps status · security · cost · self-service catalog"]
  L2["L2 · Platform Services & Governance\nArgo CD + Gitea · Keycloak + APISIX · Prometheus/Grafana/Loki/Tempo · Harbor · NFS/SeaweedFS/CNPG · Velero · OpenBao/Kyverno/Falco"]
  L1["L1 · Infrastructure & Core Networking\nKubernetes v1.38.0 (HA 3+3 or single) · kube-vip · Cilium · MetalLB · Istio Ambient · Ubuntu 26.04 XFS box"]
  L3 -->|"platform APIs / identity / telemetry"| L2
  L2 -->|"cluster services / policy / storage / networking"| L1`} />

Higher layers consume stable platform contracts instead of exposing lower-layer implementation details. Per ADR-0001, the management portal source now lives in the narwhal repository under `portal/`, and the cluster pins the image `ghcr.io/dasomel/narwhal-portal:1.2.0` (v1.5.0 pinned 1.1.15). The 1.2.0 image is published as a linux/amd64 and linux/arm64 image index and is signed with cosign.

## Topologies and Baseline

- **HA (default)**: 3 masters (2 vCPU / 6GB) + 3 workers (4 vCPU / 8GB). The VMs total 18 vCPU and 42GB, so the host needs 48GB+ RAM. A 3-member etcd quorum tolerates the loss of one control-plane node.
- **single**: `NARWHAL_TOPOLOGY=single ./scripts/up.sh` creates one 10 vCPU / 24GB VM. It runs one CNPG instance and reduced replica counts and is a development profile with no HA. The v1.6.0 live upgrade and fresh-install rehearsal both ran on this topology.
- **Network CIDRs**: Node `192.168.56.0/24`, API VIP `192.168.56.100`, Pod `10.244.0.0/16`, Service `10.96.0.0/12`, MetalLB pool `192.168.56.200-220`
- **DNS**: `*.local.narwhal.internal` → `192.168.56.200` (dnsmasq on the master nodes)
- **Base box**: `dasomel/ubuntu-26.04-xfs` 0.3.1 (Ubuntu 26.04, kernel 7.0). The validated local path is VMware Fusion on Apple Silicon. Only Ubuntu 24.04 and 26.04 are supported as node OS; on any other OS the apt-based node scripts stop before they change the node.

## Key Component Versions (from VERSIONS.md)

| Area | Components |
|---|---|
| Networking | Cilium 1.20.5, kube-vip 1.3.2, MetalLB 0.16.2, APISIX 3.21.0, Gateway API CRDs 1.6.3 |
| Mesh | Istio 1.32.1 (ambient) |
| GitOps | Argo CD 3.6.7, Gitea 28.4.0 |
| Identity & security | Keycloak 26.8.3, cert-manager 1.21.3, OpenBao 2.7.3, Kyverno 1.20.0, Falco 0.45.2 |
| Data & backup | CloudNative-PG 1.31.0 (PostgreSQL 18.7), SeaweedFS 4.58, Velero 1.19.0 |
| Observability & registry | kube-prometheus-stack chart 96.4.0 (Grafana 13), Loki 3.7.11, Tempo 3.1.2, Alloy 1.23.0, Harbor 2.16.0 |

More than 30 components moved since v1.5.0. Gitea's jump reflects upstream renumbering from 1.x to 28.x, and from 2.16.0 Harbor uses the official multi-architecture images, so the custom ARM64 rebuild is no longer used. Kyverno 1.20 no longer executes the legacy `kyverno.io` ClusterPolicy kinds, so the policies were converted to the CEL-based `ValidatingPolicy`, `MutatingPolicy`, and `ImageValidatingPolicy` before the upgrade.

## Kubernetes Version Policy

The default install in v1.6.0 is **v1.38.0** (GA 2026-12-16, maintenance from 2027-12-28, EOL 2028-02-28). v1.5.0 shipped v1.35.7; the v1.38.0 default is an owner decision of 2026-12-17. The same day the local single-node cluster was upgraded with `scripts/ops/upgrade-k8s.sh` in two hops, v1.36.8 → v1.37.4 → v1.38.0, both recorded as PASS. The v1.5.0 practice of staying one minor behind the newest upstream release no longer applies.

The trade-off is that some components are outside their upstream test range on 1.37 and 1.38. Cilium 1.20.5 is tested upstream on 1.33–1.36, cert-manager 1.21.3 states support up to 1.36, and Istio 1.32.1 has an open waypoint Gateway controller issue (istio/istio#61940). The repository marks these combinations `untested` and does not claim support for them. The upgrade procedure and support windows are in [Compatibility Matrix & Upgrades](/oss/en/narwhal/upgrade-compatibility).
