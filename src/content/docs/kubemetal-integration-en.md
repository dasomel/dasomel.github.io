---
title: "External Cluster Integration"
description: "The three levels for attaching KubeMetal to an existing Kubernetes cluster — remote read (L0), agent-only by default (L1) and opt-in full-stack deployment (L2) — plus the GitOps path, code signing and air-gap support"
project: "KubeMetal"
path: kubemetal/integration
order: 1806
lastModified: 2026-12-28
---

# External Cluster Integration

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

## Integration Levels — Agent-Only by Default

The stack's home is the app's own K3s (dedicated Colima profile `kubemetal`, context `colima-kubemetal`). An existing external cluster is, by default, connected only as a **target for observation, diagnostics and operations** — nothing inside that cluster may depend on the Mac's local stack.

| Level | Scope | What stays on the external cluster |
|------|------|----------------------|
| **L0 — Remote read** | Diagnostics only (run by local kagent) | One read-only ServiceAccount. Zero workloads |
| **L1 — Agent-only (default)** | Observation, diagnostics, operations | kagent CRDs + agents. No bridge |
| **L2 — Full stack (opt-in)** | MLOps stack deployed on the external cluster | Dedicated `kubemetal` namespace + host bridge |

L1 is the default because of measurement: L2's onboarding cost (confirming a terminal path, mirror registry, ArgoCD boundary adjustments) was confirmed to repeat in proportion to the number of clusters. L0 was added later as a lower level for clusters where even L1 does not fit (nodes cannot pull kagent images, or there is not enough spare CPU).

Newly selected external targets use the `kubemetal` namespace. A saved legacy target whose context is `colima` is now treated as a separate external cluster rather than the managed VM, follows the L1 rules, and keeps its saved namespace.

## L0 — Remote Read

Only a ServiceAccount with `view` permissions (no Secrets) and cluster-scoped read permissions is created on the external cluster; the tool server and kagent `RemoteMCPServer` and `Agent` live in the local K3s.

```bash
make remote-reader-up REMOTE_CONTEXT=<external-context>
make remote-reader-down REMOTE_CONTEXT=<external-context>   # removes from both clusters
```

- The generated kubeconfig is not left on disk.
- For clusters whose kubeconfig API address is loopback (such as through an SSH tunnel), the pod-side address is rewritten to the bridge name and a name from the certificate SAN is set as `tls-server-name`, so TLS verification is kept. If no usable name is found, it stops rather than dropping verification.
- There is one remote target at a time. Running again with another context replaces the previous connection.

## L1 — Agent-Only (Default Path)

Install from the app's **kagent Ops** tab or from the CLI. The chart version's single source is `scripts/helm/kagent-version.txt` (currently 0.9.12), and the CRD chart is installed first.

```bash
make kagent-up CONTEXT=<kubeconfig-context>   # kagent-crds → kagent (kagent ns)
```

Before cluster changes such as installing or stopping, the app shows the resolved context, namespace and risk and asks for confirmation. Install and model-connection results are shown as one line with the release status and revision rather than the whole Helm output.

The kagent Ops tab has four sub-tabs.

| Sub-tab | Contents |
|---|---|
| Diagnostics (kubectl) | Per-context diagnostics. For external clusters, pods are looked up in that cluster's own namespace |
| Specialized model architecture | kagent model-connection status, plus design references for the four roles that consume kagent (they point to source docs, not runtime state) |
| Agent management | Toggle the security / promql / observability / rca agents |
| MLOps E2E loop | A procedural description of synthetic data → fine-tune → evaluate → diagnose → patch (matching `make test-e2e`) |

A saved external deploy target is also reflected in the dashboard health summary. An L1 target is healthy only when kagent is installed and ready, and its MLOps stack pods are not checked.

`rca-agent` is built to propose root-cause hypotheses only from cited cluster evidence and otherwise answer "insufficient evidence". The kagent UI opens on 8090 via `make forward`.

> **Known issue in v0.3.9: after you change the deploy target, work can still go to the previous cluster** ([#387](https://github.com/dasomel/kubemetal/issues/387), [#392](https://github.com/dasomel/kubemetal/issues/392)). If port forwarding is on when you save a different cluster as the deploy target, then until you restart forwarding the kagent UI can open the previous cluster, and model registration, S3 uploads, MLflow records of training and evaluation, data ingest and DVC backups can go there too. The S3 credentials of the new target can be mixed with the address of the previous one. **Stop port forwarding before you change the target, then start it again.** If you have switched targets before, check the MLflow and S3 of the previous cluster for records left there. The fix is on main and not released yet.

### Lightweight Install Values

`kagent-up` and the in-app install both apply `scripts/helm/kagent-values.yaml`. It turns off the chart's built-in agents whose target systems are not in this stack (kgateway, istio, promql, observability, argo-rollouts and the three cilium agents) plus grafana-mcp and querydoc, and keeps the core (controller, UI, tools, kmcp, postgres) and the k8s and helm agents. The security / promql / observability / rca agents in the table above are not the chart's built-ins; the app toggles them by applying and deleting `Agent` CRDs directly.

The values set a dummy API key so that the `kagent-openai` Secret gets created. Without it the chart creates no Secret and the agent pods die looking for it. The default backend, local MLX serving, does not check the key.

### kagent Model Connection

The model-connection card on the Specialized model architecture sub-tab points kagent's default ModelConfig at the MLX model being served.

- It overrides the OpenAI-compatible provider through the same Helm path (`helm upgrade kagent`): `baseUrl` is `http://mac-gpu-service.<namespace>.svc.cluster.local:<serving port>/v1` and `model` is the full path of the served model.
- MLX serving on the Serving & Chat sub-tab must be running, and an external target must be saved as L2 (refused for L1 targets).
- The result shows only the one-line release status and revision that Helm reported, and states that reachability was not verified. Whether it took effect is checked by refreshing the status card, which tells you whether the ModelConfig's `baseUrl` or `model` disagrees with current serving, and which one.

This path has been verified on a real production 6-node K3s HA cluster (Narwhal) — from preflight checks through kagent diagnostics lookups, measured in-app from a signed packaged app (2026-07-30).

## L2 — Full-Stack Deployment to an Existing Cluster (Opt-In)

This is an advanced path that brings up the MLOps stack on an existing Kubernetes cluster without spinning up a new Colima instance. **The cluster is configuration, not a constant** — the render script owns every target-specific substitution (namespace, bridge, StorageClass, image registry), and `scripts/k8s/kustomization.yaml` is the only manifest list (MLflow, SeaweedFS, S3 credential Secret, bridge, Prefect, NetworkPolicies).

<Mermaid chart={`flowchart TB
  PF["1. make preflight<br/>reachability / StorageClass / ArgoCD / Kyverno / bridge candidates"]
  RD["2. make render<br/>view the result without applying"]
  GATE{"BRIDGE_HOST<br/>verified?"}
  REJ["Render refused<br/>(prevents leaking the Colima-only address)"]
  ARGO{"Does ArgoCD own<br/>the target ns?"}
  PV["3a. make provision<br/>direct apply"]
  GO["3b. make export-gitops<br/>writes files only"]

  PF --> RD --> GATE
  GATE -->|"No"| REJ
  GATE -->|"Yes"| ARGO
  ARGO -->|"No"| PV
  ARGO -->|"Yes"| GO

  style PF fill:#eff6ff,stroke:#2563eb,color:#111
  style RD fill:#eff6ff,stroke:#2563eb,color:#111
  style GATE fill:#fffbeb,stroke:#d97706,color:#111
  style REJ fill:#fef2f2,stroke:#dc2626,color:#111
  style ARGO fill:#fffbeb,stroke:#d97706,color:#111
  style PV fill:#f0fdf4,stroke:#059669,stroke-width:2px,color:#111
  style GO fill:#f0fdf4,stroke:#059669,stroke-width:2px,color:#111
`} />

### 1. Preflight Check

Confirms, by measurement, reachability, the default StorageClass, the ArgoCD Application owning the target namespace, Kyverno Enforce policies, and host bridge candidates.

```bash
make preflight CONTEXT=<context> NAMESPACE=kubemetal
```

### 2. Confirm the Render

View the result without applying it.

```bash
make render CONTEXT=<context> BRIDGE_HOST=<host-IP> STORAGE_CLASS=<SC>
```

`BRIDGE_HOST` must be **an address whose reachability was actually verified among the candidates from step 1**. Omitting it causes the render to be refused — otherwise the Colima-only address would be carried through as-is and pods would die silently. Rather than deploying a guess, an unverified bridge address makes the render refuse.

### 3. Apply

```bash
make provision CONTEXT=<context> BRIDGE_HOST=<host-IP> STORAGE_CLASS=<SC>
```

This full-stack path was verified by measurement on the same 6-node cluster, passing a Kyverno Enforce policy, a private mirror registry (working around Docker Hub pull limits) and an ArgoCD GitOps environment (selfHeal boundary) (2026-07-26, terminal path). In the app, the full-stack controls appear only after explicitly switching the deploy target to L2, and the provisioning button is locked for a target saved as L1.

## Internal Registry / Mirror

For air-gapped clusters or clusters hitting Docker Hub anonymous pull limits, append `IMAGE_REGISTRY` to redirect Docker Hub images.

```bash
make provision CONTEXT=<context> BRIDGE_HOST=<host-IP> IMAGE_REGISTRY=<host[/project]>
```

## When ArgoCD Owns the Target Namespace

A direct apply would be reverted by selfHeal. Use the GitOps path instead — KubeMetal **only writes files and never runs Git push.**

```bash
make export-gitops NARWHAL_DIR=/path/to/narwhal CONTEXT=<context> BRIDGE_HOST=<host-IP>
```

Nothing is exported without a verified `BRIDGE_HOST`. Pushing and syncing are left to the owner of the GitOps repository.

## Why Code Signing Is Required

Accessing a LAN cluster from the packaged app **requires a stable code-signing identity.** Ad-hoc signing changes the identifier on every build, so macOS local network permission is not pinned and LAN kubectl is blocked with `no route to host`. The `.dmg` on GitHub releases is also ad-hoc signed (not notarized), so if you work with LAN clusters, sign and build it yourself.

- If a valid codesigning identity exists in the keychain, `make app` signs automatically with it. For this Mac only, a self-signed certificate is sufficient (measured 2026-07-29).
- For distribution to others, use a Developer ID.

```bash
make app SIGNING_IDENTITY="Developer ID Application: …"
```

## Air-Gap Support

In the **Air-Gap** tab, download an offline bundle (images, charts, binaries) ahead of time, bring it into the air-gapped network, and perform offline installation and asset version verification.

- The bundle is collected in `~/.kubemetal/airgap` (scripts can change it with `AIRGAP_DIR`). It holds the K3s binary (arm64), the Kubescape CLI, the kagent CRD and main charts, the images declared by the `scripts/k8s` manifests, and the images no manifest declares (`scripts/airgap/images-helm.txt` — kagent controller, app, UI and tools, kmcp controller, postgres, trivy).
- From v0.3.9 the manifests are not copies of the raw yaml but a single `manifests/kubemetal-stack.yaml` rendered by `render.sh`, and install applies only that file. The (internet-connected) machine that builds the bundle needs `kubectl`.
- An old-format bundle without this file is refused before any image load or Helm install, so nothing changes. It is also refused if the file is not listed in `manifest.sha256` or is a symbolic link. Rebuild old bundles, and check a cluster already installed from one as described in the update notes in [Performance & Operations](/oss/en/kubemetal/operations).
- Files are downloaded under a temporary name and moved to the final name only on success, and files that are too small (an error response body, for example) do not count as present. If anything fails, the list is printed and the run ends as failed.
- Bundle images are locked to their registry digests, and every bundled image must have an SBOM (SPDX), which is why syft is needed to build a bundle.
- Before any image is loaded, the offline install checks the whole bundle against `manifest.sha256`, and it continues only after `digests.lock` and SBOM verification pass. A hash mismatch is treated as damage or tampering and aborts the install.
- A bundle without a manifest is refused at install time. Only when you are sure it is an old bundle can `AIRGAP_ALLOW_UNVERIFIED=1` skip the hash check; the `digests.lock` and SBOM checks are still required.
- Asset version verification compares the bundle versions with the latest GitHub releases of kagent, K3s and Kubescape. A failed lookup is shown as failed rather than assumed up to date.

```bash
make airgap-sbom          # generate SPDX, digest and license evidence for already-downloaded bundle images (no pull)
make verify-airgap-sbom   # verify SBOM sha256 and digest locks (offline)
make verify-airgap        # offline boot probe
```

## Troubleshooting

**If the app says an external cluster is unreachable on the first install**, check the target namespace before the network ([#413](https://github.com/dasomel/kubemetal/issues/413)). In v0.3.9 and earlier the app also reports a connection failure when it could not create its probe pod, because the namespace does not exist or a policy such as Kyverno refused the pod. If the namespace is missing, create it and probe again. The fix is on main and not released yet.

```bash
kubectl --context <context> get namespace kubemetal
kubectl --context <context> create namespace kubemetal   # only if it is missing
```

When kagent diagnostics hit a login error, the app shows guidance together with `kubectl`'s own error sentence (the rest of stderr is left out because it may contain secrets). In v0.3.8 and earlier a refused connection could be reported as an expired login.

```bash
kubectl --context <context> get pods -n kubemetal
kubectl --context <context> get application -A | grep kubemetal   # whether ArgoCD owns it
```

Related: [Architecture](/oss/en/kubemetal/architecture) · [Usage](/oss/en/kubemetal/usage) · [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference)
