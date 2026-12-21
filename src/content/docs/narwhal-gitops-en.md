---
title: GitOps Workflow
description: Argo CD + Gitea three-level App-of-Apps, the actual sync-wave order, chart values, and the push-to-gitea change, tag, and rollback path.
project: Narwhal
path: narwhal/gitops
order: 1102
lastModified: 2026-12-21
---

# GitOps Workflow

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal's platform applications are synchronized declaratively by **Argo CD v3.6.7**, which watches an in-cluster **Gitea v28.4.0** repository (`gitea-admin/narwhal-gitops`). Upstream Gitea moved from 1.x to 28.x numbering after v1.27.3. The contents of the repo's `gitops/` directory are that Gitea repository's root, and charts come from the same Gitea's Helm package registry (`/api/packages/gitea-admin/helm`). The root and child Applications use `automated` sync with `prune` and `selfHeal` enabled (only `argocd-projects` has `selfHeal` without `prune`).

## Three-Level App-of-Apps

After validating the Gitea source, `14-gitops-bootstrap.sh` creates the root Application **`idp-apps`** (namespace `devtools`, AppProject `platform`); if validation fails it stops without creating `idp-apps`. The root renders the `charts/narwhal-apps` Helm chart, whose v1.6.0 templates hold 61 child Applications. One of them, the meta-app `narwhal-platform`, renders Narwhal's own manifests (Keycloak CR and theme, Portal, APISIX routes and infra, mesh policies, Argo CD config). In the v1.6.0 verification (the live-upgraded cluster and the fresh-install rehearsal, both single-node) the Argo CD Applications were 62/62 Synced/Healthy.

<Mermaid chart={`flowchart TB
  ROOT["idp-apps\nroot Application · devtools"] --> APPS["charts/narwhal-apps\n61 child Applications"]
  APPS --> MESH["wave -10 to -4\nistio-base · istiod · istiod-pdb"]
  APPS --> PRE["wave -1\nargocd-projects"]
  APPS --> BASE["wave 0 (default)\ncert-manager · metallb · prometheus-stack · loki · tempo\nharbor · openbao · kyverno · seaweedfs · istio-cni ..."]
  APPS --> MID["wave 1 to 3\nrbac-policies · velero · apisix · kyverno-policies\nkisa-compliance · tenants"]
  APPS --> LATE["wave 4 to 6\nfalco · trivy-operator · ztunnel · velero-ui\nnarwhal-platform · cis-benchmark · notification-channels"]
  LATE --> PLAT["charts/narwhal-platform\nkeycloak-cr · narwhal-portal-k8s · apisix-routes\napisix-infra · istio-ambient-policies · argocd-config"]`} />

## Sync Wave Order

Child Applications carry the `argocd.argoproj.io/sync-wave` annotation. The values in v1.6.0 `gitops/charts/narwhal-apps/templates/` are:

- **-10 / -5 / -4**: `istio-base`, `istiod`, `istiod-pdb` (Istio CRDs first)
- **-1**: `argocd-projects` (AppProjects that other Applications reference)
- **0 (including no annotation, 29 apps)**: cert-manager, MetalLB, the Prometheus stack, Loki, Tempo, `k8s-monitoring`, Harbor, OpenBao, Kyverno, SeaweedFS, istio-cni, `grafana-datasources`, `velero-crds`, `namespace-quotas`, some per-namespace ingress policies, and others
- **1**: `rbac-policies`, `velero`
- **2**: `apisix`, `kyverno-policies`, `kisa-compliance`, `headlamp-policy`, and the per-namespace ingress policy apps
- **3**: `tenants`
- **4**: `falco`, `trivy-operator`
- **5**: `narwhal-platform`, `ztunnel`, `velero-ui`, `openbao-backup`, `openbao-unseal`, `ghost-pod-reaper`, `pss-compliance`, `trivy-db-refresh`
- **6**: `notification-channels`, `istio-telemetry-monitors`, `cis-benchmark`

`metallb` is not rendered for the Kakao provider, and `trivy-db-refresh` is not rendered on Kakao or when auto-refresh is disabled. `kubelet-csr-approver` is rendered only when provisioning puts a node list into `kubeletCsrNodes`; on Kakao an empty value makes the render fail.

## `narwhal-apps` Chart Values

These are the keys in `charts/narwhal-apps/values.yaml`, which the root Application renders. The `narwhal-platform` chart takes two values, `baseDomain` and `provider` (`provider` drives a Kakao branch in the Portal manifest).

| Key | Default | Meaning |
|---|---|---|
| `baseDomain` | `local.narwhal.internal` | Domain for service host names |
| `provider` | `vagrant` | `vagrant` or `kakao`. With `kakao`, MetalLB is not rendered and APISIX is exposed on NodePorts |
| `kubeletCsrTopology`, `kubeletCsrNodes` | `single`, `{}` | Topology and node name/private IP list passed to the kubelet serving certificate CSR approver. Provisioning fills them from the Vagrantfile or the Kakao OpenTofu state |
| `podNetworkCidr` | `10.244.0.0/16` | Pod CIDR allowed to reach the APISIX Admin API (must equal the CNI's real pool) |
| `apisixNodePorts.http`, `apisixNodePorts.tls` | `31080`, `31443` | NodePorts targeted by the Kakao worker LB (used only with `provider: kakao`) |
| `repoURL` | `http://gitea-http.devtools.svc.cluster.local:3000/gitea-admin/narwhal-gitops.git` | Gitea address for Applications sourced from the GitOps repo |
| `securityDbAutoRefresh.enabled` | `true` | Whether the `trivy-db-refresh` CronJob is rendered (never on `kakao`, whatever the value) |

On the single topology, `scripts/gitops/apply-topology.sh` applies the reduced replicas to the copy pushed to Gitea, so selfHeal does not restore the HA replicas.

Some directories are not written by hand. `resources/tenants/` changes only through PRs the Portal opens, and the `tenants` Application syncs it. Since v1.6.0 every file there must pass the tenant contract of static gate R474 ([Security & SSO](/oss/en/narwhal/security)).

## AppProjects and Version Pins

- **AppProject `platform`**: its cluster-scoped whitelist has 14 kinds (Namespace, the two webhook configurations, CRD, ClusterComplianceReport, ClusterIssuer, CiliumClusterwideNetworkPolicy, Kyverno `ValidatingPolicy`, `MutatingPolicy` and `ImageValidatingPolicy`, IngressClass, ClusterRole, ClusterRoleBinding, PriorityClass). With the move to Kyverno 1.20, `kyverno.io/ClusterPolicy` left the list and the three CEL policy kinds joined it.
- **AppProject `tenants`**: targets only the `dev` and `dev-*` namespaces and allows no cluster-scoped resources. Moving the `tenants` Application into this project is a privilege change and remains an owner decision.
- **`targetRevision` pins (R499)**: every Helm chart source under `gitops/` and `scripts/` must be an exact version, and every git source a 40-hex SHA, an exact tag, or an entry in the reasoned in-cluster Gitea `HEAD` allowlist. `*`, ranges, `latest`, branch names, a missing `targetRevision`, a remote `helm install` without `--version`, and `kubectl apply -f` of a `/latest/` or main-branch URL fail the static check. Each version value comes from a `versions/*.yaml` manifest, described in the [Operator Tooling Reference](/oss/en/narwhal/reference).
- Argo CD 3.6 uses Server-Side Diff for `ServerSideApply=true` Applications. Each diff adds kube-apiserver dry-run load, and webhooks such as Kyverno take part in the diff.

## What Is Installed Outside GitOps

Cilium, kube-vip, the CNPG Operator, the Keycloak Operator, Gitea, and Argo CD are installed by provisioning scripts before Argo CD exists. cert-manager, MetalLB, and APISIX are installed first by `08-1-networking.sh`, after which their Applications take over. The CNPG `narwhal-db` Cluster is owned by no Application; `14-gitops-bootstrap.sh` applies it with `kubectl apply`, so changes must be applied directly with `kubectl apply -f gitops/resources/narwhal-db.yaml`. Its base backup schedule (`narwhal-db-backup`, daily at 02:00) is also created by `07-cnpg.sh`; v1.6.0 deleted `gitops/resources/cnpg-backup.yaml`, which nothing ever applied (#983).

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

Run without paths, `push-to-gitea.sh` mirrors all of `gitops/`; given a directory, it mirrors that directory exactly, so files deleted locally are deleted in Gitea too. It refuses `resources` and `resources/tenants` as directories, because the Portal-managed tenant files exist only in Gitea. After publishing it requests a hard refresh of `ARGOCD_APP` (default `narwhal-portal`) and the root `idp-apps`.

```bash
# Put an immutable release tag on the commit just published
scripts/gitops/push-to-gitea.sh --tag v1.2.3

# Re-publish the tag's tree as a new commit (main history is never rewritten; refused if local gitops/ is dirty)
scripts/gitops/push-to-gitea.sh --rollback v1.2.3
```
