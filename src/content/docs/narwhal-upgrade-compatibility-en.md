---
title: Compatibility Matrix & Upgrades
description: Kubernetes and key component pins, declared compatibility ranges, the checker scripts that keep the matrix honest, support and EOL policy, upgrade waves, the cert-manager pilot, and air-gap upgrade bundles.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-12
---

# Compatibility Matrix & Upgrades

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-12

The authoritative sources are the repository's [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/compatibility-matrix.md) (in Korean) and [`.json`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/compatibility-matrix.json), plus [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/upgrade-orchestration.md) and [`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/upgrade-waves.json). v1.5.0 has no orchestrator that upgrades the whole platform automatically. What it has is a dependency-order model, static checks that keep that model and the version pins from drifting, and a static pilot for one component, cert-manager.

## 1. A Pin Is Not a Support Guarantee

The compatibility document separates "an install script fixes this version" (`pinned`) from "this combination was verified". In between sit `declared-compatible` (`VERSIONS.md` declares a range only), `tested-static` (passed the repository's static checks only), and `tested-runtime` (actually run and recorded on a given release, architecture, and cluster). The v1.5.0 documents record no `tested-runtime` run and there is no automated per-release results matrix, so read every version below as `pinned`.

## 2. Current Pins (v1.5.0)

Key layers only. [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/VERSIONS.md) is authoritative for the full list and exception reasons, and the [Platform Overview](/oss/en/narwhal/overview) has a per-area summary.

| Layer | Pin |
|---|---|
| Kubernetes | `v1.35.7` (same for kubeadm, kubelet, kubectl; `K8S_PATCH_VERSION` in `Vagrantfile`) |
| OS / runtime | Ubuntu 26.04 LTS, Vagrant box `v0.3.1` / containerd has no fixed patch (distro default) |
| CNI | Cilium `v1.19.4` (CLI `v0.19.4`, Hubble `v1.19.4`) |
| Mesh | Istio, `istio-cni`, `ztunnel` `v1.30.1` (ambient) |
| Ingress | APISIX `3.15.0` (chart `2.13.0`), Ingress Controller `1.8.0` (frozen) |
| Storage | NFS CSI chart `4.13.2`, SeaweedFS chart `4.34.0` |
| Certificates | cert-manager chart `v1.20.2` |
| GitOps / identity | Argo CD `v3.4.4` / Keycloak `26.5.7`, OpenBao app `v2.5.4` |

## 3. Declared Kubernetes Compatibility Ranges

`VERSIONS.md` and `compatibility-matrix.json` declare the same table.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.30` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

The JSON `pinned` block records the current combination (`kubernetes 1.35.7`, `cilium 1.19.4`, `csi-driver-nfs 4.13.2`, `istio 1.30.1`), which falls inside the 1.35 row. The table is a declared range, not an integration test result, and it covers no other components. Because kubeadm, kubelet, and kubectl are installed at the same patch, the skew between install pins is zero.

## 4. Checker Scripts That Keep the Matrix Honest

To keep the documents and the real pins in step, the regression suite (`scripts/test/regression-check-kakao.sh`) runs the checks below. `--mutation-verify` builds a deliberately broken copy and confirms the check rejects it.

| Check | ID | What it catches |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` | - | Mismatches between `VERSIONS.md` and the Kubernetes (including kubeadm, kubelet, kubectl), Cilium, Argo CD, Keycloak, and APISIX chart pins. A value it cannot find also fails |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | Whether each inventory version actually appears in the source files its row cites |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON and Markdown tables agree, JSON `pinned` matches the real pins, and the current pins fall inside their row |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | Cycles and inversions in the wave graph, unknown dependencies, missing health gates, dangling rollback references, and new Argo CD Applications that are not modelled |
| `scripts/verify/upgrade-bundle-check.py` | R240 | Upgrade bundle digests and dependencies, and whether Cilium, csi-driver-nfs, and Istio fall inside the target Kubernetes row |

These checks prove the repository inputs are consistent; they are not evidence of cluster behaviour. The full suite is covered in [Regression & Chaos Testing](/oss/en/narwhal/testing).

## 5. Support and EOL Policy

- **Kubernetes trails one minor.** When `VERSIONS.md` was written upstream was on 1.36, but the platform stays on 1.35 so the integrated components have time to ship compatible releases. `VERSIONS.md` records the 1.35 end of support as `2027-02-28`; the compatibility document notes it did not re-verify that date.
- **All other EOL/EOS dates are `unknown`.** There is no lifecycle inventory for Ubuntu, containerd, the portal, or the add-ons, and no dates are guessed.
- **Frozen and held items.** APISIX Ingress Controller `1.8.0` (v2.x is a major break with an etcd-free architecture and new CRD schema) and velero-ui `v0.10.1` (no upstream activity) were intentionally not upgraded. Tempo keeps its image at `2.9.0` until a vParquet2 block audit is done.
- **Support grades (`supported`, `deprecated`, `unsupported`, `unknown`) and the `CompatibilityRecord` schema are PROPOSED** and not implemented. `unknown` means no data, not approval.

## 6. Upgrade Waves

The ordering model in `upgrade-orchestration.md` is "the left side must be healthy before the right side starts". If a wave fails or its evidence is incomplete, the next wave does not start.

| Wave | Component | Must be healthy first |
|---|---|---|
| 0 | Kubernetes control plane | Approved etcd backup, node capacity |
| 1 | Cilium | Control plane |
| 2 | CSI/storage, SeaweedFS | Cilium |
| 3 | cert-manager | Cilium |
| 4 | APISIX, Istio | Cilium, cert-manager |
| 5 | Argo CD | Cilium, cert-manager, storage |
| 6 | Keycloak, OpenBao | Argo CD, cert-manager, storage |
| 7 | Harbor | Argo CD, cert-manager, storage, Keycloak |
| 8 | Prometheus, Grafana, Loki, Tempo | Argo CD, storage, Istio |
| 9 | Velero | Storage, SeaweedFS, cert-manager |
| 10 | Portal and add-ons | APISIX, Istio, Argo CD, Keycloak, observability |

`upgrade-waves.json` refines this against the deployed Argo CD Applications and bootstrap components into 21 components across waves 0 to 11. Only Cilium and OpenBao use the `ha-failover` strategy; the rest are `rolling`. The 31 Applications without an independent upgrade contract (Falco, Kyverno, various policy bundles, and so on) sit in `NOT_YET_MODELLED` with a reason, and R241 fails when a new Application appears in neither list.

One caveat: `VERSIONS.md` gives the Istio order as istiod → istio-cni → ztunnel, while `upgrade-waves.json` puts `istio-cni` in an earlier wave than `istiod`. Confirm against Istio's upstream upgrade guidance before a real change. Install-time sync waves ([GitOps Workflow](/oss/en/narwhal/gitops)) are a separate thing.

## 7. The cert-manager Pilot

cert-manager is the only component in the wave model implemented end to end, and because the Kakao cluster had been destroyed when the design was written, only GitOps desired state was validated. `cert-manager.yaml` deploys chart `v1.20.2` into `platform-system` and declares, for each of the controller, webhook, and cainjector, two replicas, `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 1`), a `minAvailable: 1` PDB, and hostname `DoNotSchedule` spread.

1. **Static preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh` rejects the Application if any declaration is missing (R79, and R80 against a copy without the webhook PDB). It does not contact Kubernetes.
2. **Checkpoint**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>` saves the commit, chart pin, manifest, values, and SHA-256 hashes. It holds no live state.
3. **Live gates**: after Argo CD reports `Synced` and `Healthy`, confirm ready and updated replicas, no CrashLoopBackOff over five minutes, webhook reachability and CA bundle, and `Ready=True` on every `ClusterIssuer` and `Certificate`.

On failure, stop later waves, restore the checkpoint's pin and values in a new commit pushed with `scripts/gitops/push-to-gitea.sh`, and rerun the gates. This is not an automatic rollback, and it never deletes CRDs, Certificates, or Secrets. A direct `kubectl apply` is reverted by Argo CD self-heal. Script arguments are in the [Operator Tooling Reference](/oss/en/narwhal/reference).

APISIX's separate design, [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/apisix-upgrade-sequence.md) (in Korean), concludes that a minimal-disruption upgrade cannot be approved today because `apisix-etcd` runs a single replica on `emptyDir`.

## 8. General Flow for Bumping a Component

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/oss-update-process.md) (in Korean) defines the flow: detect → request → triage → PR → independent review → GitOps → live verification. The portal's OSS updates tab only generates request issue text and never changes the cluster ([Feature Guide by Screen](/oss/en/narwhal-portal/features)). The PR checks the seven-day cooling period, amd64 and arm64 support, and breaking changes, and updates `scripts/airgap/images.txt` too. On air-gapped and Kakao clusters, mirror the pin by digest to the bastion before it goes live and confirm with `scripts/test/check-mirror-pins.py`; after merge, confirm the version the application reports.

## 9. Kubernetes Minor Upgrades

v1.5.0 has no Kubernetes upgrade automation. Wave 0 exists only in the ordering model, and executing it needs a separate provider and node-drain plan. The manual procedure is section 5 of [`docs/vagrant/operations.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/vagrant/operations.md) (in Korean) for Vagrant, following the upstream kubeadm order (`kubeadm upgrade plan` → `apply` → kubelet and kubectl → drain each worker and run `kubeadm upgrade node`). The Narwhal-specific concern is the API server's OIDC flags. `kubeadm upgrade` regenerates static pods from `kubeadm-config`, so first confirm its ClusterConfiguration carries all seven `--oidc-*` flags (if not, run `scripts/cluster/11-4c-kubeadm-config-oidc.sh`), then re-check each master's manifest and run `scripts/test/verify-cluster.sh` afterwards.

A guided Kubernetes upgrade script is in development on the main branch after v1.5.0 and is not part of v1.5.0 ([k8s-upgrade.md on main](https://github.com/dasomel/narwhal/blob/main/docs/common/k8s-upgrade.md)).

## 10. Air-Gap Upgrade Bundles

Bundle creation and completeness checks are covered in [Day-2 Operations & DR](/oss/en/narwhal/operations). Upgrades add these tools:

| Tool | Role |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | Schema, digest format, license policy, `created_at`, provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | Compares two snapshots, reporting missing dependencies and license changes (always exits 0) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | Verifies `staged/`, promotes it to `promoted/`, keeps the previous one in `promoted-previous/`, and writes an audit log. `--rollback` reverts one step |

Promotion rejects a bundle whose `created_at` is older than `UPGRADE_BUNDLE_MAX_AGE_DAYS` (default 90); `--rollback` skips this check. Orchestration and bundles are not wired together yet, so before a live upgrade an operator confirms separately that the target charts and images are in the bundle.

## 11. Not Yet Available (v1.5.0)

- A source of truth for per-release `tested` combinations and support status, an automated compatibility checker across all components, and an EOL/EOS inventory
- Upgrade execution for components other than cert-manager, maintenance windows and approval workflow, and staggered multi-cluster upgrades
- Automatic rollback, live health-gate execution, disruption measurement, and live integration evidence per architecture combination
