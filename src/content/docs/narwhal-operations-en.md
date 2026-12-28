---
title: Day-2 Operations & DR
description: Velero, CNPG, and OpenBao backup schedules, restore commands, topologies, air-gap bundle scripts, Harbor security DB refresh, reboot self-healing, and known limits.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-28
---

# Day-2 Operations & DR

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

The authoritative procedures are the repository's `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, and `docs/runbooks/`. This page summarizes the essentials as of v1.6.0.

## 1. Backup Schedules

| Target | Method | Schedule | Retention |
|---|---|---|---|
| **Nothing in practice** (see below) | Velero `daily-databases` | Daily 01:00 | 14 days |
| Whole cluster (except `kube-system`, `storage`, `monitoring`) | Velero `daily-full` (Kopia fs-backup) | Daily 02:00 | 7 days |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL) | Daily 02:00 UTC | 7 days |
| Gitea Kubernetes resources (**not the repository data**, see below) | Velero `daily-gitea` | Daily 03:00 | 14 days |
| Harbor (`devtools`) | Velero `daily-harbor` | Daily 04:00 | 7 days |
| OpenBao raft | Encrypted snapshot CronJob | Daily 04:30 UTC | Newest 7 |
| `storage` namespace | Velero `daily-openbao` | Daily 05:00 | 14 days |

Velero stores backups in the SeaweedFS S3 `velero` bucket and runs in the `storage` namespace. Why some owner-only and cache volumes are excluded from Velero, and what protects them instead, is covered in [Storage & Databases](/oss/en/narwhal/storage).

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  /velero restore create --from-backup <backup-name>"
```

The binary in the Velero image is not in the PATH, so call it as `/velero`. The runbooks in the v1.6.0 repository say `velero`, which fails as written (fixed on main, [PR #1209](https://github.com/dasomel/narwhal/pull/1209)).

**In v1.6.0 `daily-databases` backs up 0 items even when it ends as `Completed`.** It looks for the CNPG label in `iam` and `devtools`, but `narwhal-db` runs in the `database` namespace. PostgreSQL is protected by the CNPG barman backup (base + WAL) in the table above, so use that for database recovery and do not rely on `daily-databases`. main has removed this schedule ([PR #1208](https://github.com/dasomel/narwhal/pull/1208), not released). Check that your other backups do not hold 0 items either.

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage \
  -o custom-columns=NAME:.metadata.name,PHASE:.status.phase,ITEMS:.status.progress.itemsBackedUp"
```

**v1.6.0 has no automatic backup of the Gitea repository data.** The `data` volume with the Git repositories is owner-only, so Velero file backup skips it, and nothing else covers it ([protection scope](/oss/en/narwhal/storage)). Only the database is in the CNPG backup. Keep a mirror or clone of important repositories, including your GitOps source, outside the cluster. main adds a CronJob that backs them up daily with encryption ([PR #1211](https://github.com/dasomel/narwhal/pull/1211), not released).

`Completed` means the backup job finished, not that a restore will work. Before deleting a namespace, check whether it holds data Velero does not protect.

## 2. OpenBao Encrypted Snapshots (#613)

The `openbao-snapshot` CronJob encrypts the raft snapshot to an operator recipient certificate with `openssl cms` (AES-256, RSA-OAEP) and writes it to the `openbao-snapshots` PVC, which `daily-openbao` backs up. The private key stays outside the cluster, and GitOps pins the recipient fingerprint (`RECIPIENT_FPR`). Neither the CronJob settings nor a successful `daily-openbao` prove a fresh snapshot or a working restore, so verify each separately with `docs/runbooks/openbao-snapshot-backup.md`. The restore procedure has not been drill-verified. The `openbao-init` Secret holding the unseal keys and root token is excluded from new backups by the `velero.io/exclude-from-backup` label (existing clusters need a one-time migration, and old backups keep it until their TTL expires). The recipient certificate must be activated per cluster; `verify-cluster.sh`, `verify-backup.sh`, and the `OpenBaoSnapshotBackupStale` alert report a missing, mismatched, or stale setup.

## 3. Local Topologies

- The default is HA: 3 control-plane nodes (2 vCPU/6GB) + 3 workers (4 vCPU/8GB). The v1.6.0 release was verified on single only, however.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh` uses one 10 vCPU/24GB VM, one CNPG instance, and reduced replicas, and provides no HA.
- Both profiles share IPs, the VIP, and the NFS path, so never run them together. To switch, back up data, destroy every existing VM, and install fresh.

## 4. Air-Gap Bundles

`scripts/airgap/` builds a per-architecture bundle directory, `narwhal-airgap-bundle-<arch>`.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
# Before AIRGAP=1, start and fill the mirror registry the guests reach (Vagrantfile default 192.168.56.1:5001)
./scripts/airgap/04-bootstrap-registry.sh --addr 192.168.56.1:5001 --data "$HOME/narwhal-airgap-registry"
./scripts/airgap/05-load-images.sh --registry 192.168.56.1:5001
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

In the v1.6.0 source, `images.txt` lists 106 images (one list shared by both architectures), and the chart discovery script (`lib/discover-charts.py`) finds 27 charts (26 from Helm repositories, 1 from git). `09-verify-bundle-completeness.sh` fails closed when the image list, manifest, OCI layout, and digest rows disagree. v1.6.0 upgrades more than 30 components, so existing bundles must be rebuilt and re-verified. Rebuilding in place leaves old chart `.tgz` files behind, so remove them first. Neither the bundle build nor an `AIRGAP=1` install was verified for v1.6.0.

The full set of bundle pipeline scripts is below. Shared settings live in `00-config.sh`; override `AIRGAP_REGISTRY` (default `registry.airgap.local:5000`), `AIRGAP_ARCH` (default `linux/arm64`, one architecture per bundle), `AIRGAP_BUNDLE_DIR` (default `./narwhal-airgap-bundle-<arch>`), and `AIRGAP_BOOTSTRAP_REGISTRY_IMAGE` (default `docker.io/library/registry:2`) with environment variables.

| Script | Role |
|---|---|
| `01-generate-image-list.sh [--live [OUT]]` | Generates `images.txt`. `--live` (recommended) merges a pod snapshot of a running cluster with transient Job images and `kubeadm config images list`. The argument-less static scan misses chart-default images |
| `02-save-images.sh --list FILE [--out DIR]` | Saves images as OCI layouts with skopeo and records the `images.digests.json` inventory |
| `03-save-helm-charts.sh [--out DIR]` | Saves Helm chart tarballs |
| `04-bootstrap-registry.sh [--addr] [--data] [--bundle]` | Runs a standalone `registry:2` to serve images until Harbor is up (the registry image is loaded from a tar in the bundle) |
| `05-load-images.sh [--bundle] [--registry]` | Pushes the bundle images to the air-gap registry |
| `06-configure-mirrors.sh [--local-only]` | Writes containerd `hosts.toml` mirror entries per upstream registry |
| `07-save-binaries.sh`, `07-save-apt-packages.sh` | Saves the helm, cilium-cli, hubble, and yq binaries with the remote manifests, and the OS packages (`--docker`, `--ssh`, `--platform`, `--out` on the apt side) |
| `08-generate-sbom.sh --bundle DIR [--output] [--spdx-output] [--evidence-output] [--commit]` | Generates CycloneDX and SPDX SBOMs plus an evidence file for the bundle. License verdicts come from `configs/license-policy.json`, per-image licenses from `lib/component-licenses.tsv` |
| `09-verify-bundle-completeness.sh [--list] [--bundle] [--digests] [--report]` and more | Completeness gate matching image list, manifest, OCI layout, and digests one to one. Also takes `--policy`, `--sbom-cdx`, `--sbom-spdx`, `--evidence`, and `--vuln-report` |
| `10-verify-image-signatures.sh [--bundle] [--key] [--mode]` | Cosign signature and SBOM attestation gate. `--mode` is `audit` (default) or `enforce`; the Portal image public key is `keys/cosign.pub` |
| `check-bundle.sh` | Checks that the bundle holds the charts (exact versions), manifests, and binaries the repo requires |

## 5. Harbor Security DB Refresh

The `trivy-db-refresh` CronJob copies `trivy-db:2` and `trivy-java-db:1` into the Harbor `trivy-db` project every 6 hours. It is not rendered on Kakao Cloud, which has no egress; there the fetch → promote (`--approved-by`) → push flow in `scripts/airgap/README.md` applies. In v1.6.0, promote checks schema, compatibility, completeness, freshness, and digests before and after the copy, and old manifest v1 bundles must be fetched again. On a new cluster `trivy-server` stays in CrashLoopBackOff until the first run, so trigger it once by hand:

```bash
kubectl -n security-system create job --from=cronjob/trivy-db-refresh <name>
```

## 6. Reboot Self-Healing and Ghost Pod Cleanup

`06-boot-heal-install.sh` installs systemd units during provisioning, so they run on later reboots without any manual step.

| Unit | Scope | Behaviour |
|---|---|---|
| `narwhal-boot-heal.service` | Every node, once at boot | Exits at once if `kubelet.conf` is absent (not joined yet). After a 45-second wait, if kubelet is inactive, `ctr` does not answer, or the kubelet log shows `failed to reserve container name` at least twice in the last 90 seconds, it restarts containerd then kubelet, and if needed cleans up the container holding the reserved name |
| `narwhal-boot-heal.timer` | Every node, every 2 minutes | Runs the same script with `--periodic` (no wait) to catch wedges that appear after boot |
| `narwhal-cluster-heal.service` | master-1 | Waits up to 300 seconds for the API server and Ready nodes, force-deletes Unknown and not-Ready Cilium pods and cluster-wide Unknown ghost pods, and gracefully deletes CrashLoopBackOff and CreateContainerError pods in `platform-system`, `devtools`, `monitoring`, `storage`, and `security-system`. If a filter selects every pod it looked at, it treats that as a filter bug and deletes nothing. It checks convergence for up to 450 seconds and always exits 0 |

On the GitOps side, the `ghost-pod-reaper` CronJob (`kube-system`, every 15 minutes) force-deletes pods in phase `Unknown` and pods that have been Terminating longer than `GRACE_MINUTES` (15 minutes); with `DRY_RUN=true` it only prints. For manual recovery of the mesh layer use `99-recover-mesh.sh` ([Operator Tooling Reference](/oss/en/narwhal/reference)).

## 7. Known Limits (v1.6.0)

- The air-gap bundle build and `AIRGAP=1` install, the HA (3+3) topology, and CNCF conformance (1.38) were not run for this release.
- A new cluster still needs two operator steps: copying the Trivy DB (section 5) and registering the per-cluster OpenBao snapshot recipient (section 2).
- Some live verification remains open, including PV ownership and Trivy results for Harbor, OpenBao, and Keycloak, and audit log ingestion volume, deletion, and alert firing.
- Of the issues open at v1.5.0, #656 (Keycloak Operator NotReady) was fixed by changing the liveness probe and #659 (broad read scope for developers without a team mapping) by granting an empty scope. #657 (full backup PartiallyFailed) was closed after a manual full backup finished `Completed`, and the first scheduled backup after that also finished `Completed`; restore is still unverified.
