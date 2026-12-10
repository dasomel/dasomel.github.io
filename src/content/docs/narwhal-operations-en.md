---
title: Day-2 Operations & DR
description: Velero, CNPG, and OpenBao backup schedules, restore commands, topologies, air-gap bundles, Harbor security DB refresh, and known limits.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-11
---

# Day-2 Operations & DR

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

The authoritative procedures are the repository's `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, and `docs/runbooks/`. This page summarizes the essentials as of v1.5.0.

## 1. Backup Schedules

| Target | Method | Schedule | Retention |
|---|---|---|---|
| CNPG-labelled resources in `iam` and `devtools` | Velero `daily-databases` | Daily 01:00 | 14 days |
| Whole cluster (except `kube-system`, `storage`, `monitoring`) | Velero `daily-full` (Kopia fs-backup) | Daily 02:00 | 7 days |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL) | Daily 02:00 UTC | 7 days |
| Gitea (`devtools`) | Velero `daily-gitea` | Daily 03:00 | 14 days |
| Harbor (`devtools`) | Velero `daily-harbor` | Daily 04:00 | 7 days |
| OpenBao raft | Encrypted snapshot CronJob | Daily 04:30 UTC | Newest 7 |
| `storage` namespace | Velero `daily-openbao` | Daily 05:00 | 14 days |

Velero stores backups in the SeaweedFS S3 `velero` bucket and runs in the `storage` namespace. Why five owner-only volumes are excluded from Velero, and what protects them instead, is covered in [Storage & Databases](/oss/en/narwhal/storage).

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  velero restore create --from-backup <backup-name>"
```

`Completed` means the backup job finished, not that a restore will work. Before deleting a namespace, check whether it holds data Velero does not protect.

## 2. OpenBao Encrypted Snapshots (#613)

The `openbao-snapshot` CronJob encrypts the raft snapshot to an operator recipient certificate with `openssl cms` (AES-256, RSA-OAEP) and writes it to the `openbao-snapshots` PVC, which `daily-openbao` backs up. The private key stays outside the cluster, and GitOps pins the recipient fingerprint (`RECIPIENT_FPR`). Neither the CronJob settings nor a successful `daily-openbao` prove a fresh snapshot or a working restore, so verify each separately with `docs/runbooks/openbao-snapshot-backup.md`. The restore procedure has not been drill-verified, and the `openbao-init` Secret holding the unseal keys and root token is still included in `daily-openbao`.

## 3. Local Topologies (v1.5.0)

- The default is HA: 3 control-plane nodes (2 vCPU/6GB) + 3 workers (4 vCPU/8GB); release verification uses HA.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh` uses one 10 vCPU/24GB VM, one CNPG instance, and reduced replicas, and provides no HA.
- Both profiles share IPs, the VIP, and the NFS path, so never run them together. To switch, back up data, destroy every existing VM, and install fresh.

## 4. Air-Gap Bundles

`scripts/airgap/` builds a per-architecture bundle directory, `narwhal-airgap-bundle-<arch>`.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

In the v1.5.0 source, `images.txt` lists 108 images (one list shared by both architectures), and the chart discovery script (`lib/discover-charts.py`) finds 26 Helm charts. `09-verify-bundle-completeness.sh` fails closed when the image list, manifest, OCI layout, and digest rows disagree. v1.5.0 updated the busybox, valkey, and kong digests, so existing bundles must be rebuilt and re-verified (#611, #663).

## 5. Harbor Security DB Refresh

The `trivy-db-refresh` CronJob copies `trivy-db:2` and `trivy-java-db:1` into the Harbor `trivy-db` project every 6 hours. It is not rendered on Kakao Cloud, which has no egress; there the fetch → promote (`--approved-by`) → push flow in `scripts/airgap/README.md` applies. On a new cluster `trivy-server` stays in CrashLoopBackOff until the first run, so trigger it once by hand:

```bash
kubectl -n security-system create job --from=cronjob/trivy-db-refresh <name>
```

## 6. Known Limits (v1.5.0)

- **#657**: Full-backup success is still being tracked. Treat `PartiallyFailed` as a failure and verify the full backup and restore path.
- **#656**: The Keycloak Operator can stay NotReady after an API connectivity outage. Host CPU contention is the suspected cause of local etcd leader changes (#660).
- **#659**: Developers without a team mapping get the developer role's broad default namespace scope. Tenant isolation requires narrowing `roleDefaults` and setting team mappings.
