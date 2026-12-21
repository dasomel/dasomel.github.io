---
title: Compatibility Matrix & Upgrades
description: Kubernetes and key component pins, declared compatibility ranges, the checker scripts that keep the matrix honest, support and EOL policy, upgrade waves, the cert-manager pilot, and air-gap upgrade bundles.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-21
---

# Compatibility Matrix & Upgrades

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

The authoritative sources are the repository's [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.md) (in English since v1.6.0; the Korean text is [`compatibility-matrix-ko.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix-ko.md)) and [`.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.json), [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-orchestration.md) and [`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-waves.json), and, new in v1.6.0, [`k8s-upgrade.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/k8s-upgrade.md). There is still no orchestrator that upgrades the whole platform automatically. What changed in v1.6.0 is that wave 0 (Kubernetes) now has a gated script, `scripts/ops/upgrade-k8s.sh`, which has taken a real cluster up two minors, and that version values are now managed in one place, the `versions/*.yaml` manifests.

## 1. A Pin Is Not a Support Guarantee

The compatibility document separates "an install script fixes this version" (`pinned`) from "this combination was verified". In between sit `declared-compatible` (`VERSIONS.md` declares a range only), `tested-static` (passed the repository's static checks only), and `tested-runtime` (actually run and recorded on a given release, architecture, and cluster). The v1.6.0 documents still record no `tested-runtime` run. The whole-platform check after the single-node cluster moved to v1.36.8 on 2026-12-14 is recorded only under a separate label, `single-node live-ok`, and is not read as a per-component conformance test or as HA or multi-architecture evidence. Every 1.37 and 1.38 cell is `untested`.

## 2. Current Pins (v1.6.0)

Key layers only. [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md) is authoritative for the full list and exception reasons, and the [Platform Overview](/oss/en/narwhal/overview) has a per-area summary.

| Layer | Pin |
|---|---|
| Kubernetes | `v1.38.0` (same for kubeadm, kubelet, kubectl; `K8S_PATCH_VERSION` in `Vagrantfile`) |
| Control-plane images | etcd `3.7.3-0`, CoreDNS `v1.15.0`, pause `3.10.2` (`scripts/airgap/lib/kubeadm-images.tsv`) |
| OS / runtime | Ubuntu 26.04 LTS, Vagrant box `v0.3.1` (supported node OS: 24.04 and 26.04) / containerd has no fixed patch (distro default 2.x) |
| CNI | Cilium `v1.20.5` (CLI `v0.20.3`, Hubble `v1.20.5`) |
| Mesh | Istio, `istio-cni`, `ztunnel` `v1.32.1` (ambient) |
| Ingress | APISIX `3.21.0` (chart `3.1.0`), Ingress Controller `1.8.4` (2.x frozen), Gateway API CRDs `v1.6.3` |
| Storage | NFS CSI chart `4.13.6`, SeaweedFS chart `4.58.0` |
| Certificates | cert-manager chart `v1.21.3` |
| GitOps / identity | Argo CD `v3.6.7` / Keycloak `26.8.3`, OpenBao app `v2.7.3` |

## 3. Declared Kubernetes Compatibility Ranges

`VERSIONS.md` and `compatibility-matrix.json` declare the same table. v1.6.0 adds the 1.36, 1.37, and 1.38 rows.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.38` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.37` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.36` | `v1.20+` | `v4.13+` | `v1.30–v1.32` |
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.32` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

The JSON `pinned` block records the current combination (`kubernetes 1.38.0`, `cilium 1.20.5`, `csi-driver-nfs 4.13.6`, `istio 1.32.1`). The 1.37 row is the intermediate hop of the two-hop upgrade and the 1.38 row is a static declaration for the default install; neither can become `tested-runtime`. The Cilium cell `v1.20+` only lets the pinned 1.20.5 stay on those minors, while Cilium 1.20 is tested upstream on 1.33–1.36. The Istio cell is 1.32 alone because 1.32 is the only minor whose recorded support covers 1.37, and the document notes that no Istio statement for 1.38 was found. cert-manager 1.21.3 states support up to 1.36. Because kubeadm, kubelet, and kubectl are installed at the same patch, the skew between install pins is zero.

## 4. Checks That Keep the Matrix and the Pins Honest

To keep the documents and the real pins in step, the regression suite (`scripts/test/regression-check-kakao.sh`) runs the checks below. `--mutation-verify` builds a deliberately broken copy and confirms the check rejects it. The entries from R463 on were added in v1.6.0.

| Check | ID | What it catches |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` | - | Mismatches between `VERSIONS.md` and the Kubernetes (including kubeadm, kubelet, kubectl), Cilium, Argo CD, Keycloak, and APISIX chart pins. A value it cannot find also fails |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | Whether each inventory version actually appears in the source files its row cites |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON and Markdown tables agree, JSON `pinned` matches the real pins, the current pins fall inside their row, and the `supportPolicy` and `coolingExceptions` format |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | Cycles and inversions in the wave graph, unknown dependencies, missing health gates, dangling rollback references, and new Argo CD Applications that are not modelled |
| `scripts/verify/upgrade-bundle-check.py` | R240 | Upgrade bundle digests and dependencies, and whether Cilium, csi-driver-nfs, and Istio fall inside the target Kubernetes row |
| `scripts/test/lib/check-upgrade-ha-preflight.py` | R463 | HA declarations of upgrade targets (section 6) |
| `scripts/airgap/lib/analyze-upgrade-impact.py` | R467 | Whether the impact analyzer rejects broken graphs and candidates (section 8) |
| `scripts/ops/upgrade-k8s.sh` static contract | R471 | Decisions and gate logic of the Kubernetes upgrade script (section 9) |
| `scripts/test/lib/check-version-manifest.py` | R488 | `versions/*.yaml` schema and sinks; a wrong pin left in one consumer |
| `scripts/test/lib/check-version-manifest-gen.py` | R489 | The 17 generated regions of `VERSIONS.md` equal a fresh generation (edits outside the markers stay allowed) |
| `scripts/test/lib/check-conformance-pins.py` | R496 | The CNCF conformance pins follow the default Kubernetes version (section 11) |
| `scripts/ci/check-versions-md-coverage.py` | R497 | Every pin found in `images.txt`, Argo CD `targetRevision`s, vendored charts, `binary-checksums.tsv`, the kubeadm images, and `<NAME>_VERSION` script defaults is stated in `VERSIONS.md` |
| `scripts/test/lib/check-accept-reason-pins.py` | R498 | The kubeadm, etcd, and CoreDNS versions cited in compliance accept reasons match the current pins |
| `scripts/test/lib/check-target-revision-pins.py` | R499 | Floating Argo CD `targetRevision`s (`*`, ranges, `HEAD`, `latest`, branch names) and unpinned `helm` or `kubectl apply -f` install sources |

These checks prove the repository inputs are consistent; they are not evidence of cluster behaviour. The full suite is covered in [Regression & Chaos Testing](/oss/en/narwhal/testing).

## 5. Support and EOL Policy

- **Kubernetes now runs the newest minor.** Through v1.5.0 the platform trailed one minor; by owner decision on 2026-12-17 the default became v1.38.0, which went GA on 2026-12-16.
- **Support tiers are implemented.** The support tiers that were only proposed in v1.5.0 (`supported`, `maintenance`, `deprecated`, `unsupported`, `unknown`) now live in `supportPolicy` in `compatibility-matrix.json`, checked by R238. They cover four components, Kubernetes, Cilium, csi-driver-nfs, and Istio, and are declared upstream lifecycle values rather than computed from dates. They do not mean Narwhal tested the combination.
- **Kubernetes support windows** are below. 1.33 (EOL 2026-06-28) and 1.34 (EOL 2026-10-27) are `unsupported`.

| Minor | Maintenance from | EOL |
|---|---|---|
| 1.35 | 2026-12-28 | 2027-02-28 |
| 1.36 | 2027-04-28 | 2027-06-28 |
| 1.37 | 2027-08-28 | 2027-10-28 |
| 1.38 | 2027-12-28 | 2028-02-28 |

- **Cooling window and exception.** `upgrade-k8s.sh` refuses a version released less than seven days ago. `coolingExceptions` holds exactly one version, `v1.38.0`, by owner decision on 2026-12-17 (it reaches seven days on 2026-12-23); it never matches a minor or a range. Portal OSS update requests apply their own seven-day cooling rule.
- **All other EOL/EOS dates are `unknown`.** There is no lifecycle inventory for Ubuntu, containerd, the portal, or the add-ons, and no dates are guessed. Istio 1.30's expected upstream EOL was 2026-12-16, but the pin is already 1.32.
- **Frozen.** Only APISIX Ingress Controller 2.x is frozen (it needs `GatewayProxy` and `IngressClass`, Gateway API experimental CRDs, an ADC full-sync cutover, and a blue-green live trial). velero-ui, held in v1.5.0, moved to v0.12.0, and Tempo dropped its vParquet2 pin and moved to 3.1.2. A cluster that already has data is audited first with `scripts/verify/tempo-block-version-audit.py`; 3.1 writes vParquet5, so the move cannot be rolled back.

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

Wave 0 is now executed by `scripts/ops/upgrade-k8s.sh` (section 9); the other waves remain outside that script. `upgrade-waves.json` refines the model against the deployed Argo CD Applications and bootstrap components into 21 components across waves 0 to 11. Only Cilium and OpenBao use the `ha-failover` strategy; the rest are `rolling`. The 45 Applications without an independent upgrade contract sit in `NOT_YET_MODELLED` with a reason, and R241 fails when a new Application appears in neither list.

**HA preflight (v1.6.0, R463).** `upgrade-waves.json` gains `ha_preflight`. Two components are enforced, cert-manager (controller, webhook, cainjector) and istiod: they need at least two replicas, a PDB that selects the workload and allows one disruption while protecting a pod, a hostname spread or anti-affinity, and a RollingUpdate that can progress. The other 19 components are allowlisted with a reason. OpenBao and Cilium declare `ha-failover` without an HA source to back it, recorded as a follow-up. This is a static check of desired state; live health gates and rolling execution are still missing.

One caveat: `VERSIONS.md` gives the Istio order as istiod → istio-cni → ztunnel, while `upgrade-waves.json` puts `istio-cni` in an earlier wave than `istiod`. Confirm against Istio's upstream upgrade guidance before a real change. Install-time sync waves ([GitOps Workflow](/oss/en/narwhal/gitops)) are a separate thing.

## 7. The cert-manager Pilot

cert-manager is the only per-component upgrade design implemented end to end, and because the Kakao cluster had been destroyed when the design was written, only GitOps desired state was validated. `cert-manager.yaml` deploys chart `v1.21.3` into `platform-system` and declares, for each of the controller, webhook, and cainjector, two replicas, `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 1`), a `minAvailable: 1` PDB, and hostname `DoNotSchedule` spread.

1. **Static preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh` rejects the Application if any declaration is missing (R79, and R80 against a copy without the webhook PDB). It does not contact Kubernetes.
2. **Checkpoint**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>` saves the commit, chart pin, manifest, values, and SHA-256 hashes. It holds no live state.
3. **Live gates**: after Argo CD reports `Synced` and `Healthy`, confirm ready and updated replicas, no CrashLoopBackOff over five minutes, webhook reachability and CA bundle, and `Ready=True` on every `ClusterIssuer` and `Certificate`.

On failure, stop later waves, restore the checkpoint's pin and values in a new commit pushed with `scripts/gitops/push-to-gitea.sh`, and rerun the gates. This is not an automatic rollback, and it never deletes CRDs, Certificates, or Secrets. A direct `kubectl apply` is reverted by Argo CD self-heal. Script arguments are in the [Operator Tooling Reference](/oss/en/narwhal/reference).

APISIX's separate design, [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/apisix-upgrade-sequence.md) (in English since v1.6.0, Korean text in `apisix-upgrade-sequence-ko.md`), concludes that a minimal-disruption upgrade cannot be approved today because `apisix-etcd` runs a single replica and routing resync can stall after it is recreated. That document says `apisix-etcd` uses `emptyDir`, but the v1.6.0 manifest uses a 1Gi `nfs-csi` PVC (`apisix-etcd-data`). The `$ENC$v1$` encryption marker that APISIX 3.21 writes to etcd cannot be read by older gateways, so take `apisix-etcd-tls-rollout.sh backup` before upgrading.

## 8. Bumping a Component

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/oss-update-process.md) (in Korean) defines the flow: detect → request → triage → PR → independent review → GitOps → live verification. The portal's OSS updates tab only generates request issue text and never changes the cluster ([Feature Guide by Screen](/oss/en/narwhal-portal/features)). The PR checks the seven-day cooling period, amd64 and arm64 support, and breaking changes, and updates `scripts/airgap/images.txt` too. On air-gapped and Kakao clusters, mirror the pin by digest to the bastion before it goes live and confirm with `scripts/test/check-mirror-pins.py`; after merge, confirm the version the application reports.

**Version manifests (v1.6.0).** `versions/<name>.yaml` (schema `narwhal.versions/v1`, 64 manifests) is the authoritative version of one component, and its `sinks` list the files and regexes that repeat the value. For a component with a manifest, the steps are:

1. `python3 scripts/versions/manifest.py sinks <name>` prints the places to change as `file:line`.
2. Edit `version` in `versions/<name>.yaml` and, for binaries and images, the measured `sha256` or `digest`.
3. Run `make versions` to regenerate the generated regions of `VERSIONS.md` and the portal `oss-versions.generated.json`. Rows inside a generated region are never edited by hand (R489 rejects it).
4. Edit the remaining sinks, repeat until `python3 scripts/versions/manifest.py check` passes, then run R488, R489, R498, and R499.

Of the 64 manifests, seven are wired through to their sinks (`helm`, `cilium-cli`, `hubble-cli`, `csi-driver-nfs`, `valkey`, `kubernetes`, `platform`); the other 57 are `status: imported` and carry only their `VERSIONS.md` row. The digest table, the compatibility matrix, `images.txt`, and script defaults are not generated from the manifests yet, only checked. Release BOM generation is not included.

**Upgrade impact analysis (v1.6.0, R467).** `scripts/airgap/lib/analyze-upgrade-impact.py` takes one candidate (component, current → target) and writes JSON and Markdown covering the dependency graph and topological order, affected components and namespaces, compatibility-matrix status, the R463 HA class, a disruption grade, prerequisites, and rollback. It judges `upgradable` (nothing known blocks it) separately from `safe_to_upgrade` (every risk input was supplied and clean), and a missing input is never treated as safe: it is reported as `unknown`. It reads desired state only; Helm and CRD diffs, bundle linkage, and live state are out of scope.

```bash
python3 scripts/airgap/lib/analyze-upgrade-impact.py --component istiod --current 1.30.0 --target 1.30.1 --k8s-minor 1.35
```

## 9. Kubernetes Upgrades (`scripts/ops/upgrade-k8s.sh`)

This is the wave 0 tool in v1.6.0. It is a plain script run from an operator host over SSH (`--node NAME=USER@HOST`) or with `--local`; there is no controller or Job, and the portal never runs upgrades. The flow is preflight → per-node apply → post verification → (if needed) rollback.

| Mode | What it does |
|---|---|
| `--preflight` (default) | Read-only gates. Changes no node, APT, or cluster state except the report ConfigMap |
| `--apply` | Takes a checkpoint (etcd snapshot, `kubeadm-config`, per-node manifests, patches, kubelet config, APT sources, package versions), then upgrades the first control plane, the remaining control planes, and the workers one at a time, followed by post verification |
| `--apply --resume` | Continues after a fix. Completed steps are skipped only when the live state agrees |
| `--verify` | Post gates only. `--with-kube-bench` and `--with-conformance` (a Sonobuoy dry run, not certification evidence) are optional |
| `--rollback <dir>` | Restores per-node manifests, patches, kubelet config, APT sources, the previous package versions, and `kubeadm-config` |

- **One minor at a time**: the target must be a newer patch of the same minor or exactly the current minor + 1. Downgrades, minor skips, and major jumps are refused.
- **List every node**: if `--node` does not cover every cluster node, the `kubelet_skew` gate refuses.
- **Cooling**: a release date (`--release-date` or the matrix `releaseDates`) newer than seven days fails. `--skip-cooling <reason>` records the reason in the report, and `v1.38.0` from `coolingExceptions` passes, logged as `COOLING EXCEPTION`.
- **Main preflight gates**: version rule, kubelet skew, version consistency, `dpkg --audit`, the node-file hardening unit, the compatibility-matrix row, cooling, deprecated APIs in use (apiserver `/metrics`), target packages and images available, the seven API server OIDC flags still in `kubeadm-config`, hardening-flag persistence, etcd snapshot space, Velero backups in progress, and the topology rule. Any FAIL means no node is changed.
- **With one control plane**, it runs only with `--accept-downtime`.
- **Post gates**: server version, node versions and Ready, the seven OIDC flags in each control-plane manifest and in `kubeadm-config`, the kube-apiserver mirror pods, kubelet file permissions, and the `scripts/test/verify-cluster.sh` result.
- **Report**: every run writes stage, result, and gates to `report.json` (at most 512KiB) in the `kube-system/narwhal-k8s-upgrade-report` ConfigMap, designed to be read read-only by the portal (narwhal#978). The local copy is `~/.narwhal/k8s-upgrade/last-report.json`.
- **Rollback limits**: an etcd snapshot restore is never automated; the script only prints the commands. It refuses to roll back `etcd.yaml` when the backup and live etcd image minors differ. CoreDNS, kube-proxy, and `kubelet-config` ConfigMap changes are not reverted automatically either.

**Live run on 2026-12-17.** The local single-node cluster was taken from v1.36.8 to v1.37.4 to v1.38.0 in two runs (etcd 3.6.8 → 3.7.0 → 3.7.3). Because the first hop changes the etcd minor and whether the 1.37.4 kubeadm still carries an etcd auto-rollback bug was not checked, the runbook makes an off-node etcd snapshot mandatory, independent of the script's own checkpoint. Both hops passed. The end state was node v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD applications 62/62 Synced/Healthy, Certificates 6/6 Ready, and `test-sso.sh` 0 FAIL. Kubernetes 1.38 rejects OIDC JWKS RSA keys larger than 4096 bits, so check the Keycloak realm signing key size before the second hop. Per-hop commands and checks are in the "Two-hop upgrade" section of `k8s-upgrade.md`.

## 10. Air-Gap Upgrade Bundles

Bundle creation and completeness checks are covered in [Day-2 Operations & DR](/oss/en/narwhal/operations). Upgrades add these tools:

| Tool | Role |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | Schema, digest format, license policy, `created_at`, provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | Compares two snapshots, reporting missing dependencies and license changes (always exits 0) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | Verifies `staged/`, promotes it to `promoted/`, keeps the previous one in `promoted-previous/`, and writes an audit log. `--rollback` reverts one step |

Promotion rejects a bundle whose `created_at` is older than `UPGRADE_BUNDLE_MAX_AGE_DAYS` (default 90); `--rollback` skips this check. Orchestration and bundles are not wired together yet, so before a live upgrade an operator confirms separately that the target charts and images are in the bundle. With `AIRGAP=1`, `upgrade-k8s.sh` uses only the nodes' bundle APT repository and containerd mirror, but neither the air-gap bundle build nor an `AIRGAP=1` install was exercised for v1.6.0.

## 11. CNCF Conformance Inputs (v1.6.0)

The versions a CNCF Certified Kubernetes submission depends on are pinned in one place, `scripts/test/conformance/pinned-versions.env`, and R496 checks that they match the default Kubernetes version.

| Item | Value |
|---|---|
| Target Kubernetes | `v1.38.0` (submission directory `v1.38/narwhal`) |
| Sonobuoy | `v0.57.6`, tarball SHA256 pinned per platform, mode `certified-conformance` |
| e2e image | `registry.k8s.io/conformance:v1.38.0` (digest-pinned), 467 conformance tests |

`run-conformance.sh` offers `run` (refuses unless the server reports the pinned version and Kyverno is absent), `rehearse` (e2e only), `dry-run` (lists the selected tests only), and `submission --tarball <file>` (assembles and verifies the submission directory). Because Kyverno blocks some of the pods the suite creates, the submission run belongs on a clean Phase-1-only cluster, not on the full platform. As of v1.6.0, **no conformance run has been executed and nothing has been submitted.** Owner decisions such as the contact address, the product version, and the PRODUCT.yaml `type` are still open.

## 12. Not Yet Available (v1.6.0)

- A source of truth for per-release `tested` combinations, support status and an EOL/EOS inventory beyond the four components, and an automated compatibility checker across the full scope
- Upgrade execution for components other than Kubernetes and the cert-manager pilot, maintenance windows and approval workflow, and staggered multi-cluster upgrades
- Automatic rollback, live health-gate execution per wave, disruption measurement, and live integration evidence per architecture combination
- Upgrades on the HA (3+3) topology, air-gapped upgrades, and a 1.38 conformance run
