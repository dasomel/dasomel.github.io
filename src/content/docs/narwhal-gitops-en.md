---
title: GitOps Workflow
description: Argo CD + Gitea three-level App-of-Apps, the actual sync-wave order, and the push-to-gitea change path.
project: Narwhal
path: narwhal/gitops
order: 1102
lastModified: 2026-12-11
---

# GitOps Workflow

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

Narwhal's platform applications are synchronized declaratively by **Argo CD 3.4.4**, which watches an in-cluster **Gitea 1.26.2** repository (`gitea-admin/narwhal-gitops`). The contents of the repo's `gitops/` directory are that Gitea repository's root. The root and child Applications use `automated` sync with `prune` and `selfHeal` enabled (only `argocd-projects` has `selfHeal` without `prune`).

## Three-Level App-of-Apps

After validating the Gitea source, `14-gitops-bootstrap.sh` creates the root Application **`idp-apps`** (namespace `devtools`, AppProject `platform`). The root renders the `charts/narwhal-apps` Helm chart into 47 per-component child Applications; one of them, the meta-app `narwhal-platform`, renders Narwhal's own manifests (Keycloak CR and theme, Portal, APISIX routes and infra, mesh policies, Argo CD config). On Vagrant that makes 48 Applications including the root, and the v1.5.0 verification found 48/48 Synced/Healthy on both HA and single.

<Mermaid chart={`flowchart TB
  ROOT["idp-apps\nroot Application · devtools"] --> APPS["charts/narwhal-apps\n47 child Applications"]
  APPS --> MESH["wave -10 to -4\nistio-base · istiod · istiod-pdb"]
  APPS --> PRE["wave -1\nargocd-projects"]
  APPS --> BASE["wave 0 (default)\ncert-manager · metallb · prometheus-stack · loki · tempo\nharbor · openbao · kyverno · seaweedfs · istio-cni ..."]
  APPS --> MID["wave 1 to 3\nrbac-policies · velero · apisix · kyverno-policies · tenants"]
  APPS --> LATE["wave 4 to 6\nfalco · trivy-operator · ztunnel · velero-ui\nnarwhal-platform · notification-channels"]
  LATE --> PLAT["charts/narwhal-platform\nkeycloak-cr · narwhal-portal-k8s · apisix-routes\napisix-infra · istio-ambient-policies · argocd-config"]`} />

## Sync Wave Order

Child Applications carry the `argocd.argoproj.io/sync-wave` annotation. The main values in v1.5.0 `gitops/charts/narwhal-apps/templates/` are:

- **-10 / -5 / -4**: `istio-base`, `istiod`, `istiod-pdb` (Istio CRDs first)
- **-1**: `argocd-projects` (AppProjects that other Applications reference)
- **0 (including no annotation)**: most charts, such as cert-manager, MetalLB, the Prometheus stack, Loki, Tempo, Harbor, OpenBao, Kyverno, SeaweedFS, and istio-cni
- **1 / 2 / 3**: `rbac-policies`·`velero` → `apisix`·`kyverno-policies`·some ingress policy apps → `tenants`
- **4 / 5 / 6**: `falco`·`trivy-operator` → `narwhal-platform`·`ztunnel`·`velero-ui`·`openbao-backup` → `notification-channels`·`istio-telemetry-monitors`

`metallb` is not rendered for the Kakao provider, and `trivy-db-refresh` is not rendered on Kakao or when auto-refresh is disabled.

## What Is Installed Outside GitOps

Cilium, kube-vip, the CNPG Operator, the Keycloak Operator, Gitea, and Argo CD are installed by provisioning scripts before Argo CD exists. cert-manager, MetalLB, and APISIX are installed first by `08-1-networking.sh`, after which their Applications take over. The CNPG `narwhal-db` Cluster is owned by no Application, so changes to it must be applied directly with `kubectl apply -f gitops/resources/narwhal-db.yaml`.

## Applying and Verifying Changes

A resource changed directly with `kubectl apply` is reverted by selfHeal, and a local commit alone is invisible to Argo CD. Changes reach Gitea through `push-to-gitea.sh`.

```bash
# Push specific files to Gitea and refresh the matching Application
ARGOCD_APP=narwhal-platform scripts/gitops/push-to-gitea.sh \
  "fix: update portal manifest" charts/narwhal-platform/templates/narwhal-portal-k8s.yaml

# List all Applications (Argo CD runs in the devtools namespace)
kubectl -n devtools get applications

# Sync status of one Application
kubectl -n devtools get application narwhal-platform -o jsonpath='{.status.sync.status}{"\n"}'
```
