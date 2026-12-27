---
title: GitOps Workflow
description: Argo CD + Gitea three-level App-of-Apps, the actual sync-wave order, chart values, and the push-to-gitea change, tag, and rollback path.
project: Narwhal
path: narwhal/gitops
order: 1102
lastModified: 2026-12-28
---

# GitOps Workflow

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Narwhal's platform applications are synchronized declaratively by **Argo CD 3.6.7**, which watches an in-cluster **Gitea 28.4.0** repository (`gitea-admin/narwhal-gitops`). The contents of the repo's `gitops/` directory are that Gitea repository's root. The root and child Applications use `automated` sync with `prune` and `selfHeal` enabled (`argocd-projects`, `velero-crds`, and `cis-benchmark` have `selfHeal` without `prune`).

## Three-Level App-of-Apps

After validating the Gitea source, `14-gitops-bootstrap.sh` creates the root Application **`idp-apps`** (namespace `devtools`, AppProject `platform`). The root renders the `charts/narwhal-apps` Helm chart into 61 per-component child Applications; one of them, the meta-app `narwhal-platform`, renders Narwhal's own manifests (Keycloak CR and theme, Portal, APISIX routes and infra, mesh policies, Argo CD config). On Vagrant that makes 62 Applications including the root, and the v1.6.0 verification (single) found 62/62 Synced/Healthy on both the upgraded cluster and the fresh-install rehearsal. HA was not run for this release.

<Mermaid chart={`flowchart TB
  ROOT["idp-apps\nroot Application · devtools"] --> APPS["charts/narwhal-apps\n61 child Applications"]
  APPS --> MESH["wave -10 to -4\nistio-base · istiod · istiod-pdb"]
  APPS --> PRE["wave -1\nargocd-projects"]
  APPS --> BASE["wave 0 (default)\ncert-manager · metallb · prometheus-stack · loki · tempo\nharbor · openbao · kyverno · seaweedfs · istio-cni ..."]
  APPS --> MID["wave 1 to 3\nrbac-policies · velero · apisix · kyverno-policies · ingress policies · tenants"]
  APPS --> LATE["wave 4 to 6\nfalco · trivy-operator · ztunnel · velero-ui\nnarwhal-platform · notification-channels · cis-benchmark"]
  LATE --> PLAT["charts/narwhal-platform\nkeycloak-cr · narwhal-portal-k8s · apisix-routes\napisix-infra · istio-ambient-policies · argocd-config"]`} />

## Sync Wave Order

Child Applications carry the `argocd.argoproj.io/sync-wave` annotation. The main values in v1.6.0 `gitops/charts/narwhal-apps/templates/` are:

- **-10 / -5 / -4**: `istio-base`, `istiod`, `istiod-pdb` (Istio CRDs first)
- **-1**: `argocd-projects` (AppProjects that other Applications reference)
- **0 (including no annotation)**: most charts, such as cert-manager, MetalLB, the Prometheus stack, Loki, Tempo, Harbor, OpenBao, Kyverno, SeaweedFS, and istio-cni, plus `velero-crds`, `velero-server-rbac`, and `namespace-quotas`
- **1 / 2 / 3**: `rbac-policies`·`velero` → `apisix`·`kyverno-policies`·`kisa-compliance`·most ingress policy apps → `tenants`
- **4 / 5 / 6**: `falco`·`trivy-operator` → `narwhal-platform`·`ztunnel`·`velero-ui`·`openbao-backup`·`openbao-unseal`·`ghost-pod-reaper`·`pss-compliance`·`trivy-db-refresh` → `notification-channels`·`istio-telemetry-monitors`·`cis-benchmark`

`metallb` is not rendered for the Kakao provider, and `trivy-db-refresh` is not rendered on Kakao or when auto-refresh is disabled. `kubelet-csr-approver` is rendered only when `kubeletCsrNodes` is filled, and rendering fails on `kakao` if it is empty.

## `narwhal-apps` Chart Values

These are the keys in `charts/narwhal-apps/values.yaml`, which the root Application renders. The `narwhal-platform` chart takes `baseDomain` and `provider`.

| Key | Default | Meaning |
|---|---|---|
| `baseDomain` | `local.narwhal.internal` | Domain for service host names |
| `provider` | `vagrant` | `vagrant` or `kakao`. With `kakao`, MetalLB is not rendered and APISIX is exposed on NodePorts |
| `kubeletCsrTopology`, `kubeletCsrNodes` | `single`, `{}` | Node names and IPs passed to the kubelet serving certificate approver; provisioning fills them from the Vagrantfile or Kakao OpenTofu state |
| `podNetworkCidr` | `10.244.0.0/16` | Pod CIDR allowed to reach the APISIX Admin API (must equal the CNI's real pool) |
| `apisixNodePorts.http`, `apisixNodePorts.tls` | `31080`, `31443` | NodePorts targeted by the Kakao worker LB (used only with `provider: kakao`) |
| `repoURL` | `http://gitea-http.devtools.svc.cluster.local:3000/gitea-admin/narwhal-gitops.git` | Gitea address for Applications sourced from the GitOps repo |
| `securityDbAutoRefresh.enabled` | `true` | Whether the `trivy-db-refresh` CronJob is rendered (never on `kakao`, whatever the value) |

On the single topology, `scripts/gitops/apply-topology.sh` applies the reduced replicas to the copy pushed to Gitea, so selfHeal does not restore the HA replicas.

Some directories are not written by hand. `resources/tenants/` changes only through PRs the Portal opens, and the `tenants` Application syncs it ([Security & SSO](/oss/en/narwhal/security)).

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

Run without paths, `push-to-gitea.sh` copies all of `gitops/` without propagating deletions; given a directory, it mirrors that directory exactly, so files deleted locally are deleted in Gitea too. It refuses `resources` and `resources/tenants` as directories, because the Portal-managed tenant files exist only in Gitea. After publishing it requests a hard refresh of `ARGOCD_APP` (default `narwhal-portal`) and the root `idp-apps`.

```bash
# Put an immutable release tag on the commit just published
scripts/gitops/push-to-gitea.sh --tag v1.2.3

# Re-publish the tag's tree as a new commit (main history is never rewritten; refused if local gitops/ is dirty)
scripts/gitops/push-to-gitea.sh --rollback v1.2.3
```
