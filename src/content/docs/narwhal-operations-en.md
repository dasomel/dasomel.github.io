---
title: Day-2 Operations & DR
description: Velero, CNPG, and OpenBao backup schedules, restore commands, the Kubernetes upgrade script, topologies, air-gap bundle scripts, Harbor security DB refresh, reboot self-healing, and known limits.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-21
---

# Day-2 Operations & DR

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

The authoritative procedures are the repository's `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, `docs/common/k8s-upgrade.md`, and `docs/runbooks/`. This page summarizes the essentials as of v1.6.0.

## 1. Backup Schedules

| Target | Method | Schedule | Retention |
|---|---|---|---|
| CNPG-labelled resources in `iam` and `devtools` | Velero `daily-databases` | Daily 01:00 | 14 days |
| Whole cluster (except `kube-system`, `storage`, `monitoring`) | Velero `daily-full` (Kopia fs-backup) | Daily 02:00 | 7 days |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL), `narwhal-db-backup` created by `07-cnpg.sh` | Daily 02:00 UTC | 7 days |
| Gitea (`devtools`) | Velero `daily-gitea` | Daily 03:00 | 14 days |
| Harbor (`devtools`) | Velero `daily-harbor` | Daily 04:00 | 7 days |
| OpenBao raft | Encrypted snapshot CronJob | Daily 04:30 UTC | Newest 7 |
| `storage` namespace | Velero `daily-openbao` | Daily 05:00 | 14 days |

Velero (v1.19.0, AWS plugin v1.15.0) stores backups in the SeaweedFS S3 `velero` bucket and runs in the `storage` namespace. Why five owner-only volumes are excluded from Velero, and what protects them instead, is covered in [Storage & Databases](/oss/en/narwhal/storage). PostgreSQL data is recovered only from CNPG base backups, not from Velero, so since v1.6.0 the `CNPGBackupStale` (last base backup older than 26h) and `CNPGBackupFailed` alerts watch that path (#10).

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  velero restore create --from-backup <backup-name>"
```

`Completed` means the backup job finished, not that a restore will work. Before deleting a namespace, check whether it holds data Velero does not protect.

## 2. OpenBao Encrypted Snapshots (#613)

The `openbao-snapshot` CronJob encrypts the raft snapshot to an operator recipient certificate with `openssl cms` (AES-256, RSA-OAEP) and writes it to the `openbao-snapshots` PVC, which `daily-openbao` backs up. The private key stays outside the cluster, and GitOps pins the recipient fingerprint (`RECIPIENT_FPR`).

- **Activated per cluster**: the recipient certificate ConfigMap `storage/openbao-backup-recipient` is in-cluster state and must be reapplied on every new build. So that the private key is never copied to a VM, Phase 2 does not apply it automatically and reports DEGRADED instead, and `verify-backup.sh --section=openbao` reports FAIL until it is applied. That is the one `verify-backup.sh` FAIL in the v1.6.0 fresh-install rehearsal.
- **The `openbao-init` Secret**: this Secret, which holds the unseal keys and root token, carries `velero.io/exclude-from-backup=true` and is excluded from new Velero backups. With no external KMS it stays inside the cluster, so keep a separate offline copy for disaster recovery. Existing clusters need a one-time label migration, and existing backups keep it until their TTL expires.
- **Verification**: neither the CronJob settings nor a successful `daily-openbao` prove a fresh snapshot or a working restore, so check each separately with `docs/runbooks/openbao-snapshot-backup.md`. Decryption and a restore drill are on that runbook's not-yet-verified list.

## 3. Kubernetes Upgrades (`scripts/ops/upgrade-k8s.sh`)

The default install in v1.6.0 is Kubernetes v1.38.0. Existing clusters are upgraded with `upgrade-k8s.sh`, which runs from an operator host over SSH (or `--local`). There is no controller or Job; the Portal only reads the result report.

```bash
# 1. Read-only preflight (the default mode)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --target v1.37.4 --preflight --accept-downtime
# 2. Apply (add --resume after fixing a failure)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --target v1.37.4 --apply --accept-downtime
# 3. Standalone post-upgrade verification (optional --with-kube-bench, --with-conformance)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --verify --target v1.37.4
# 4. On failure, roll back from the printed checkpoint directory
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --rollback <BACKUP_DIR>
```

- One run allows a patch within the same minor or exactly one minor up. Going from v1.36.8 to v1.38.0 takes two runs through v1.37.4.
- A 7-day release cooling window is checked against `releaseDates` in `docs/common/compatibility-matrix.json`. v1.38.0 passes only through a logged `coolingExceptions` entry (owner decision); any other fresh version still fails.
- With one control plane the API is down during `kubeadm upgrade apply`, so `--apply` needs `--accept-downtime`.
- For a target of v1.37.0 or later, preflight refuses a `kubeadm.k8s.io/v1beta3` configuration (fresh installs already use `v1beta4`).
- The result is written to the ConfigMap `narwhal-k8s-upgrade-report` (key `report.json`) in `kube-system`.
- Rollback restores manifests, patches, APT sources, the kubeadm configuration, and the previous package versions; it prints the etcd snapshot restore command without running it. While a run is unfinished a plain `--apply` is refused, and the run must be closed with `--resume` or `--rollback`.

On 2026-12-17 the local single-node cluster was upgraded with this script from v1.36.8 to v1.37.4 to v1.38.0 in two runs (etcd 3.6.8 → 3.7.0 → 3.7.3), after a Velero `daily-full`, a CNPG backup, and an etcd snapshot; both hops passed. The end state was node v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD apps 62/62 Synced/Healthy, 6/6 Certificates Ready, and `test-sso.sh` 0 FAIL 0 WARN. HA, air-gap, and Kakao paths were not exercised. For per-component compatibility, see [Compatibility Matrix & Upgrades](/oss/en/narwhal/upgrade-compatibility).

## 4. Local Topologies

- The default is HA: 3 control-plane nodes (2 vCPU/6GB) + 3 workers (4 vCPU/8GB). The repository's docs call for HA in release and HA verification, but the live verification in the v1.6.0 release cycle was single-node only.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh` uses one 10 vCPU/24GB VM (override with `NARWHAL_SINGLE_CPUS` and `NARWHAL_SINGLE_MEMORY_MB`), one CNPG instance, and reduced replicas, and provides no HA.
- Both profiles share IPs, the VIP, and the NFS path, so never run them together. To switch, back up data, destroy every existing VM, and install fresh.
- Since v1.6.0, `up.sh` starts Phase 2 only when every node has the Phase 1 completion marker (`/var/lib/narwhal/phase1-complete`) (#1001). Clusters built before this change have no marker, so the first `up.sh` re-runs Phase 1 on every node.

## 5. Air-Gap Bundles

`scripts/airgap/` builds a per-architecture bundle directory, `narwhal-airgap-bundle-<arch>`.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

In the v1.6.0 source, `images.txt` lists 106 images (one list shared by both architectures), and the chart discovery script (`lib/discover-charts.py`) finds 27 Helm charts. `09-verify-bundle-completeness.sh` fails closed when the image list, manifest, OCI layout, and digest rows disagree. v1.6.0 changes the Kubernetes images to v1.38.0 and the versions of more than 30 components, so existing bundles must be rebuilt and re-verified. When a bundle is rebuilt in place, older chart `.tgz` files are not pruned and `chart()` in `scripts/common/lib-charts.sh` takes the first match in glob order, normally the oldest, so remove old versions before installing. Neither a bundle build nor an `AIRGAP=1` install was exercised for the v1.6.0 release.

The full set of bundle pipeline scripts is below. Shared settings live in `00-config.sh`; override `AIRGAP_REGISTRY` (default `registry.airgap.local:5000`), `AIRGAP_ARCH` (default `linux/arm64`, one architecture per bundle), `AIRGAP_BUNDLE_DIR` (default `./narwhal-airgap-bundle-<arch>`), and `AIRGAP_BOOTSTRAP_REGISTRY_IMAGE` (default `docker.io/library/registry:2`) with environment variables.

| Script | Role |
|---|---|
| `01-generate-image-list.sh [--live [OUT]]` | Generates `images.txt`. `--live` (recommended) merges a pod snapshot of a running cluster with transient Job images and `kubeadm config images list`. The argument-less static scan misses chart-default images. Since v1.6.0 the pause, etcd, and coredns tags come from the per-minor rows of `lib/kubeadm-images.tsv`, and the script fails when the Kubernetes minor has no row |
| `02-save-images.sh --list FILE [--out DIR]` | Saves images as OCI layouts with skopeo and records the `images.digests.json` inventory |
| `03-save-helm-charts.sh [--out DIR]` | Saves Helm chart tarballs |
| `04-bootstrap-registry.sh [--addr] [--data] [--bundle]` | Runs a standalone `registry:2` to serve images until Harbor is up (the registry image is loaded from a tar in the bundle) |
| `05-load-images.sh [--bundle] [--registry]` | Pushes the bundle images to the air-gap registry |
| `06-configure-mirrors.sh [--local-only]` | Writes containerd `hosts.toml` mirror entries per upstream registry |
| `07-save-binaries.sh`, `07-save-apt-packages.sh` | Saves the helm, cilium-cli, hubble, and yq binaries with the remote manifests, and the OS packages (`--docker`, `--ssh`, `--platform`, `--out` on the apt side) |
| `08-generate-sbom.sh --bundle DIR [--output] [--commit]` | Generates a CycloneDX SBOM of the bundle contents, with per-image licenses from `lib/component-licenses.tsv`. Since v1.6.0 it fails on a subdirectory, symlink, or special file under `bin/` or `manifests/` |
| `09-verify-bundle-completeness.sh [--list] [--bundle] [--digests] [--report]` | Completeness gate matching image list, manifest, OCI layout, and digests one to one |
| `10-verify-image-signatures.sh [--bundle] [--key] [--mode]` | Cosign signature and SBOM attestation gate. `--mode` is `audit` (default) or `enforce`; the Portal image public key is `keys/cosign.pub` |
| `check-bundle.sh` | Checks that the bundle holds the charts (exact versions), manifests, and binaries the repo requires. A non-air-gap install also needs a bundle directory with the charts, binaries, and manifests |

## 6. Harbor Security DB Refresh

The `trivy-db-refresh` CronJob (`17 */6 * * *`) copies `trivy-db:2` and `trivy-java-db:1` into the Harbor `trivy-db` project every 6 hours. In v1.6.0 its skopeo image is pinned by digest to `quay.io/skopeo/stable:v1.25.1-immutable`, replacing the mutable tag whose digest disappeared after an upstream re-push. It is not rendered on Kakao Cloud, which has no egress; there the fetch → promote (`--approved-by`) → push flow in `scripts/airgap/README.md` applies.

On a new cluster `trivy-server` stays in CrashLoopBackOff and `verify-cluster.sh` reports 2 FAIL until the DB is in Harbor. The first scheduled run can be up to six hours after install, so trigger it once by hand and then restart `trivy-server`:

```bash
kubectl -n security-system create job --from=cronjob/trivy-db-refresh <name>
```

## 7. Reboot Self-Healing and Ghost Pod Cleanup

`06-boot-heal-install.sh` installs systemd units during provisioning, so they run on later reboots without any manual step.

| Unit | Scope | Behaviour |
|---|---|---|
| `narwhal-boot-heal.service` | Every node, once at boot | Exits at once if `kubelet.conf` is absent (not joined yet). After a 45-second wait, if kubelet is inactive, `ctr` does not answer, or the kubelet log shows `failed to reserve container name` at least twice in the last 90 seconds, it restarts containerd then kubelet, and if needed cleans up the container holding the reserved name |
| `narwhal-boot-heal.timer` | Every node, every 2 minutes | Runs the same script with `--periodic` (no wait) to catch wedges that appear after boot |
| `narwhal-cluster-heal.service` | master-1 | Waits up to 300 seconds for the API server and Ready nodes, force-deletes Unknown and not-Ready Cilium pods and cluster-wide Unknown ghost pods, and gracefully deletes CrashLoopBackOff and CreateContainerError pods in `platform-system`, `devtools`, `monitoring`, `storage`, and `security-system`. If a filter selects every pod it looked at, it treats that as a filter bug and deletes nothing. It checks convergence for up to 450 seconds and always exits 0 |

On the GitOps side, the `ghost-pod-reaper` CronJob (`kube-system`, every 15 minutes, image `alpine/k8s:1.37.4`) force-deletes pods in phase `Unknown` and pods that have been Terminating longer than `GRACE_MINUTES` (15 minutes); with `DRY_RUN=true` it only prints. For manual recovery of the mesh layer use `99-recover-mesh.sh` ([Operator Tooling Reference](/oss/en/narwhal/reference)).

## 8. Known Limits (v1.6.0)

These are the Known limitations of the v1.6.0 CHANGELOG, seen from the operations side.

- **Air-gap install not verified**: neither a bundle build nor an `AIRGAP=1` install was exercised. The need to remove old charts when rebuilding a bundle in place is described in section 5.
- **HA (3+3) not exercised**: the live-upgraded cluster and the fresh-install rehearsal were both single-node.
- **CNCF conformance not run**: the runner and the pins exist, but no conformance run for v1.38 was executed and nothing was submitted ([Regression & Chaos Testing](/oss/en/narwhal/testing)).
- **Fresh-install steps that need an operator**: the Trivy DB copy (section 6) and the per-cluster OpenBao snapshot recipient (section 2).
- **Live verification not completed**: PV owners and Trivy results for Harbor, OpenBao, and Keycloak (CIS 5.7.3 Lane E2), the KSV125 registry-trust decision, APISIX node file permissions and node file permissions on a fresh install, audit log volume, compactor deletion and alert firing, the live value of `OSS_UPDATES_UPSTREAM`, and Trivy rescans for the Istio, Keycloak, and Cilium items.
