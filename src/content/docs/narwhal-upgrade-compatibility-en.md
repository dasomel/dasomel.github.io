---
title: Compatibility Matrix & Upgrades
description: Kubernetes and key component pins, declared compatibility ranges, the checker scripts that keep the matrix honest, support and EOL policy, upgrade waves, the cert-manager pilot, and air-gap upgrade bundles.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-28
---

# Compatibility Matrix & Upgrades

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

The authoritative sources are the repository's [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.md) and [`.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.json), plus [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-orchestration.md) and [`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-waves.json). v1.6.0 has no orchestrator that upgrades the whole platform automatically. What it has is a gated script that upgrades Kubernetes only (`upgrade-k8s.sh`), a dependency-order model, static checks that keep that model and the version pins from drifting, a static pilot for cert-manager, and per-component runbooks.

## 1. A Pin Is Not a Support Guarantee

The compatibility document separates "an install script fixes this version" (`pinned`) from "this combination was verified". In between sit `declared-compatible` (`VERSIONS.md` declares a range only), `tested-static` (passed the repository's static checks only), and `tested-runtime` (actually run and recorded on a given release, architecture, and cluster). The v1.6.0 compatibility document records no `tested-runtime` run and there is no automated per-release results matrix, so read every version below as `pinned`.

## 2. Current Pins (v1.6.0)

Key layers only. [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md) is authoritative for the full list and exception reasons, and the [Platform Overview](/oss/en/narwhal/overview) has a per-area summary. Versions and the places that must carry them are declared in `versions/*.yaml` (64 files), and `make versions` generates the `VERSIONS.md` tables.

| Layer | v1.5.0 | v1.6.0 |
|---|---|---|
| Kubernetes (same for kubeadm, kubelet, kubectl) | `v1.35.7` | `v1.38.0` |
| etcd / CoreDNS (control plane) | `3.6.6-0` / `v1.13.1` | `3.7.3-0` / `v1.15.0` |
| OS / runtime | Ubuntu 26.04 LTS box `v0.3.1` / containerd distro default | Same. Supported node OSes are 24.04 and 26.04 |
| CNI | Cilium `v1.19.4` | Cilium `v1.20.5` (CLI `v0.20.3`, Hubble `v1.20.5`) |
| Mesh | Istio `v1.30.1` (ambient) | Istio, `istio-cni`, `ztunnel` `v1.32.1` |
| Ingress | APISIX `3.15.0` (chart `2.13.0`), IC `1.8.0` | APISIX `3.21.0` (chart `3.1.0`), IC `1.8.4` (2.x frozen), etcd `3.5.37` |
| Storage | NFS CSI `4.13.2`, SeaweedFS `4.34.0` | NFS CSI `4.13.6`, SeaweedFS `4.58.0` |
| Certificates | cert-manager `v1.20.2` | cert-manager `v1.21.3` |
| GitOps / identity | Argo CD `v3.4.4`, Gitea `1.26.2` / Keycloak `26.5.7`, OpenBao `2.5.4` | Argo CD `v3.6.7`, Gitea `28.4.0` / Keycloak `26.8.3`, OpenBao `2.7.3` |
| Data and registry | CNPG `1.29.1`, Harbor `2.15.1`, Velero `1.18.1` | CNPG `1.31.0`, Harbor `2.16.0`, Velero `1.19.0` |
| Policy and observability | Kyverno `1.18.1`, Tempo `2.9.0`, kube-prometheus-stack `86.2.3` | Kyverno `1.20.0`, Tempo `3.1.2`, kube-prometheus-stack `96.4.0` |

## 3. Declared Kubernetes Compatibility Ranges

`VERSIONS.md` and `compatibility-matrix.json` declare the same table.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.38` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.37` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.36` | `v1.20+` | `v4.13+` | `v1.30–v1.32` |
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.32` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

The JSON `pinned` block records the current combination (`kubernetes 1.38.0`, `cilium 1.20.5`, `csi-driver-nfs 4.13.6`, `istio 1.32.1`). The table is a declared range, not an integration test result. Cilium 1.20 is tested upstream only on Kubernetes 1.33–1.36, so the 1.37 and 1.38 rows are static declarations. Because kubeadm, kubelet, and kubectl are installed at the same patch, the skew between install pins is zero.

## 4. Checker Scripts That Keep the Matrix Honest

To keep the documents and the real pins in step, the regression suite (`scripts/test/regression-check-kakao.sh`) runs the checks below. `--mutation-verify` builds a deliberately broken copy and confirms the check rejects it.

| Check | ID | What it catches |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` (run by the `version-check.yml` CI on pull requests, not by the regression suite) | - | Mismatches between `VERSIONS.md` and the Kubernetes (including kubeadm, kubelet, kubectl), Cilium, Argo CD, Keycloak, and APISIX chart pins. A value it cannot find also fails |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | Whether each inventory version actually appears in the source files its row cites |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON and Markdown tables agree, JSON `pinned` matches the real pins, and the current pins fall inside their row |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | Cycles and inversions in the wave graph, unknown dependencies, missing health gates, dangling rollback references, and new Argo CD Applications that are not modelled |
| `scripts/versions/manifest.py`, `scripts/ci/check-versions-md-coverage.py` | R488, R489, R497 | The `versions/*.yaml` schema and sinks agree, the generated `VERSIONS.md` tables are current, and every pin in the repo is stated in `VERSIONS.md` |
| `scripts/test/lib/check-target-revision-pins.py` | R499 | Floating Argo CD `targetRevision`s and unversioned `helm` or `kubectl apply -f` install sources |
| `scripts/test/lib/check-upgrade-ha-preflight.py` | R463 | Replica, PDB, spread, and RollingUpdate declarations for cert-manager and istiod |
| `scripts/verify/upgrade-bundle-check.py` | R240 | Upgrade bundle digests and dependencies, and whether Cilium, csi-driver-nfs, and Istio fall inside the target Kubernetes row |

These checks prove the repository inputs are consistent; they are not evidence of cluster behaviour. The full suite is covered in [Regression & Chaos Testing](/oss/en/narwhal/testing).

## 5. Support and EOL Policy

- **The default is 1.38.0.** Unlike the "one minor behind" practice up to v1.5.0, an owner decision (2026-12-17) made 1.38.0 the default the day after GA. The seven-day cooling window has a recorded exception for that one version in `coolingExceptions` of `compatibility-matrix.json`.
- **Support status is declared in `supportPolicy`.** The JSON records `supported`, `unsupported`, or `unknown` and the EOL (published dates only) per minor of Kubernetes, Cilium, csi-driver-nfs, and Istio, and R238 checks that the Markdown table agrees. These are upstream lifecycle declarations, not proof that a Narwhal combination was run.

| Kubernetes minor | Status | EOL |
|---|---|---|
| 1.33 / 1.34 | unsupported | 2026-06-28 / 2026-10-27 |
| 1.35 / 1.36 | supported | 2027-02-28 / 2027-06-28 |
| 1.37 / 1.38 | supported | 2027-10-28 / 2028-02-28 |

- **All other EOL/EOS dates are `unknown`.** There is no lifecycle inventory for Ubuntu, containerd, the portal, or the add-ons, and no dates are guessed.
- **Frozen.** APISIX Ingress Controller stays at `1.8.4`; 2.x needs `GatewayProxy`, experimental Gateway API CRDs, and an ADC cutover (`docs/runbooks/apisix-ingress-2x-migration.md`). The Tempo vParquet2 pin held in v1.5.0 is lifted, and velero-ui moved to `v0.12.0`.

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

`upgrade-waves.json` refines this against the deployed Argo CD Applications and bootstrap components into 21 components across waves 0 to 11. Wave 0 (Kubernetes) is executed by `upgrade-k8s.sh`; the other waves are outside that script. Only Cilium and OpenBao use the `ha-failover` strategy; the rest are `rolling`. The 45 Applications without an independent upgrade contract (Falco, Kyverno, various policy bundles, and so on) sit in `NOT_YET_MODELLED` with a reason, and R241 fails when a new Application appears in neither list.

One caveat: `VERSIONS.md` gives the Istio order as istiod → istio-cni → ztunnel, while `upgrade-waves.json` puts `istio-cni` in an earlier wave than `istiod`. Confirm against Istio's upstream upgrade guidance before a real change. Install-time sync waves ([GitOps Workflow](/oss/en/narwhal/gitops)) are a separate thing.

## 7. The cert-manager Pilot

cert-manager is the only component in the wave model with a pilot procedure (R463, which enforces the HA declarations, now also covers istiod), and because the Kakao cluster had been destroyed when the design was written, only GitOps desired state was validated. `cert-manager.yaml` deploys chart `v1.21.3` into `platform-system` and declares, for each of the controller, webhook, and cainjector, two replicas, `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 1`), a `minAvailable: 1` PDB, and hostname `DoNotSchedule` spread.

1. **Static preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh` rejects the Application if any declaration is missing (R79, and R80 against a copy without the webhook PDB). It does not contact Kubernetes.
2. **Checkpoint**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>` saves the commit, chart pin, manifest, values, and SHA-256 hashes. It holds no live state.
3. **Live gates**: after Argo CD reports `Synced` and `Healthy`, confirm ready and updated replicas, no CrashLoopBackOff over five minutes, webhook reachability and CA bundle, and `Ready=True` on every `ClusterIssuer` and `Certificate`.

On failure, stop later waves, restore the checkpoint's pin and values in a new commit pushed with `scripts/gitops/push-to-gitea.sh`, and rerun the gates. This is not an automatic rollback, and it never deletes CRDs, Certificates, or Secrets. A direct `kubectl apply` is reverted by Argo CD self-heal. Script arguments are in the [Operator Tooling Reference](/oss/en/narwhal/reference).

APISIX's separate design, [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/apisix-upgrade-sequence.md) concludes that a minimal-disruption upgrade cannot be approved, among other reasons because `apisix-etcd` runs a single replica and, at the time of writing, on `emptyDir`. In v1.6.0 `apisix-etcd` uses a PVC and mTLS but is still a single replica. Values written in the APISIX 3.21 encryption format cannot be read back by a pre-3.21 gateway, so back up with `scripts/ops/apisix-etcd-tls-rollout.sh backup` before upgrading.

## 8. General Flow for Bumping a Component

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/oss-update-process.md) (in Korean) defines the flow: detect → request → triage → PR → independent review → GitOps → live verification. The portal's OSS updates tab only generates request issue text and never changes the cluster ([Feature Guide by Screen](/oss/en/narwhal-portal/features)). The PR checks the seven-day cooling period, amd64 and arm64 support, and breaking changes, and updates `scripts/airgap/images.txt` too. On air-gapped and Kakao clusters, mirror the pin by digest to the bastion before it goes live and confirm with `scripts/test/check-mirror-pins.py`; after merge, confirm the version the application reports.

## 9. Upgrading v1.5.0 → v1.6.0

I found no single verified procedure in the repository that moves a whole v1.5.0 cluster in one go. The recorded evidence is a local single-node cluster upgraded step by step and a v1.6.0 fresh-install rehearsal. HA and air-gapped upgrades are unverified.

### Kubernetes: `scripts/ops/upgrade-k8s.sh`

It moves one minor per run. The local cluster went 1.35.7 → 1.36.8 (2026-12-14), then 1.36.8 → 1.37.4 → 1.38.0 (2026-12-17), taking a Velero `daily-full`, a CNPG backup, and an etcd snapshot before the last two hops. The result was node v1.38.0, etcd 3.7.3, CoreDNS v1.15.0, and Argo CD 62/62 Synced/Healthy.

The default `--preflight` mode is read-only, and `--apply` proceeds only when every gate passes: version rule, kubelet skew, compatibility matrix, seven-day cooling, deprecated APIs, package and image availability, OIDC flag persistence, etcd snapshot space, and more. A single control plane needs `--accept-downtime` for both `--preflight` and `--apply`. Every node must be listed with `--node`, and etcd snapshot restore is never run automatically. See [`docs/common/k8s-upgrade.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/k8s-upgrade.md) for arguments and rollback.

```bash
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config \
  --node master-1=vagrant@192.168.56.10 --known-hosts <known_hosts> \
  --ssh-opt "IdentityFile=<private_key>" --target v1.36.8 --preflight --accept-downtime
```

### Check These Before Component Cutovers

| Target | What to know |
|---|---|
| Kyverno 1.20 | A chart hook Job fails the sync while `kyverno.io` ClusterPolicy and related objects exist. Convert to CEL policies and delete the old ones first |
| Keycloak 26.8 | The CR moves to `v2beta1`. `docs/runbooks/keycloak-upgrade-26-8.md` (written for 26.5.7 → 26.8.2; the default pin is 26.8.3) |
| Tempo 3.1 | vParquet2 blocks cannot be read, so audit with `tempo-block-version-audit.py` first. Blocks written by 3.1 are unreadable by 2.9 and are lost on rollback (`docs/runbooks/tempo-3-upgrade.md`) |
| SeaweedFS | Before switching to UID 10100, stop the volume server and change the owner of `/ssd/object_store` (`docs/runbooks/nfs-xfs-migration.md`) |
| Cilium 1.20 | Existing clusters move one minor at a time with `scripts/ops/reconcile-cilium-hardening.sh`, which needs the preflight attestation arguments |
| `apisix-etcd` | Move to mTLS with `scripts/ops/apisix-etcd-tls-rollout.sh` |
| kube-vip 1.3.2, Gateway API CRDs 1.6.3 | Applied to new installs only. The procedure for existing HA clusters (section 5 of `docs/vagrant/operations.md`) is unverified on multiple nodes |
| Loki retention | After the first sync, logs older than 30 days (audit logs 90) are deleted |
| Air-gap bundle | Must be rebuilt, and manifest v1 security DB bundles must be fetched again |

A static pass against `compatibility-matrix.json`, or the table above, is not evidence that an upgrade is safe. Take a backup and run `verify-cluster.sh` at every step.

## 10. Air-Gap Upgrade Bundles

Bundle creation and completeness checks are covered in [Day-2 Operations & DR](/oss/en/narwhal/operations). Upgrades add these tools:

| Tool | Role |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | Schema, digest format, license policy, `created_at`, provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | Compares two snapshots, reporting missing dependencies and license changes (always exits 0) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | Verifies `staged/`, promotes it to `promoted/`, keeps the previous one in `promoted-previous/`, and writes an audit log. `--rollback` reverts one step |

Promotion rejects a bundle whose `created_at` is older than `UPGRADE_BUNDLE_MAX_AGE_DAYS` (default 90); `--rollback` skips this check. Orchestration and bundles are not wired together yet, so before a live upgrade an operator confirms separately that the target charts and images are in the bundle.

## 11. Not Yet Available (v1.6.0)

- A source of truth for per-release `tested` combinations, an automated compatibility checker across all components, and an EOL/EOS inventory beyond Kubernetes, Istio, Cilium, and csi-driver-nfs
- Upgrade execution automation beyond Kubernetes and the cert-manager pilot, maintenance windows and approval workflow, and staggered multi-cluster upgrades
- Platform-wide automatic rollback, and live upgrade evidence for HA and air-gapped combinations
