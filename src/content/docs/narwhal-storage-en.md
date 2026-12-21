---
title: Storage & Databases
description: nfs-csi + nfs-quota-agent, SeaweedFS S3, CloudNativePG, and what the backups do and do not protect.
project: Narwhal
path: narwhal/storage
order: 1106
lastModified: 2026-12-21
---

# Storage & Databases

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal's storage tier has three parts, file (NFS), object (SeaweedFS S3), and relational (CloudNativePG), and all of them live inside the same cluster.

<Mermaid chart={`flowchart LR
  PVC["PVC"] --> SC["StorageClass nfs-csi"]
  SC --> NFS["master-1 NFS export\nXFS prjquota"]
  QA["nfs-quota-agent"] -.->|"per-PVC quota"| NFS
  DB["CNPG narwhal-db"] --> SC
  DB -->|"barman base + WAL"| S3["SeaweedFS S3"]
  VEL["Velero Kopia"] -->|"bucket velero"| S3
  LOKI["Loki"] -->|"bucket loki"| S3
  TEMPO["Tempo"] -->|"bucket tempo"| S3`} />

## 1. NFS PersistentVolumes

- **StorageClass**: a single default class, `nfs-csi`: provisioner `nfs.csi.k8s.io` (csi-driver-nfs chart 4.13.6), `reclaimPolicy: Retain`, NFSv3 `hard` mounts. NFSv4.1 is not used because in this topology the server's session teardown and the client callback end up waiting on each other and deadlock.
- **NFS server**: master-1 exports `/srv/nfs/k8s` with `sync,root_squash`. Since v1.4.0 the export lives on a dedicated master-1 data disk (200GB sparse by default on new clusters, `NARWHAL_NFS_DISK_GB`) formatted XFS with `prjquota`. The change followed I/O incidents caused by etcd and NFS sharing one disk.
- **nfs-quota-agent v0.6.0**: enforces each PVC's requested size on its directory through XFS Project Quotas.
- **CSI driver hardening**: the bootstrap install uses a Helm 4 post-renderer (`csi-nfs-postrender`) to block privilege escalation in the sidecars and give them a read-only root filesystem. In v1.6.0 the `nfs` container that performs the mounts also gets a read-only root, with size-limited `emptyDir` mounts only for `/run`, `/var/lib/nfs`, and `/tmp`, which it writes to. `privileged` and `SYS_ADMIN` stay because mounting needs them.

## 2. SeaweedFS S3 (v4.58)

- The endpoint is `seaweedfs-s3.storage.svc.cluster.local:8333`; Velero, CNPG backups, Loki, and Tempo use it.
- Each client gets its own random S3 identity (loki, tempo, velero, cnpg), limited to its own bucket.
- master, volume, and filer run one replica each. Volume-server data sits on a node-local hostPath, so the volume server is pinned to the node labelled `narwhal.io/seaweedfs-volume=true`.
- **UID/GID 10100**: in v1.6.0 master, filer, S3, and the volume server all run non-root as UID/GID 10100. The NFS CSI driver does not apply `fsGroup`, so on an existing cluster the root-owned entries on NFS must be aligned to `10100:10100` before the StatefulSets restart. Existing volume data needs a one-time recursive chown on the labelled node with the volume server stopped.
- **S3 gateway memory**: after `seaweedfs-s3` was OOMKilled at its 512Mi limit during the daily Velero backup, the limit was raised to 1Gi with `GOMEMLIMIT=896MiB` and `-concurrentUploadLimitMB=128`.
- The newly added S3 Lance listener is unused, so it is turned off with `s3.lancePort: 0`.

## 3. CloudNativePG (PostgreSQL)

- CNPG v1.31.0 and PostgreSQL 18.7 run one consolidated cluster, `narwhal-db` (20Gi on `nfs-csi`), in the `database` namespace.
- The HA profile runs 2 instances (1 primary + 1 replica) with required hostname anti-affinity. The single-node profile runs 1 instance.
- It hosts three databases, `keycloak`, `harbor`, and `gitea`. Keycloak, Harbor, and Gitea all connect directly to `narwhal-db-rw.database.svc.cluster.local`, and v1.6.0 retired the three old ExternalName aliases for the databases. `07-cnpg.sh` also creates a PgBouncer Pooler, `narwhal-db-pooler-rw` (transaction mode).
- Backups: barman ships base backups and WAL to `s3://cnpg-backup/narwhal-db` with a 7-day `retentionPolicy`. The only ScheduledBackup is `narwhal-db-backup`, created by `07-cnpg.sh` (6-field cron `0 0 2 * * *`, daily at 02:00). The `narwhal-db-daily` manifest, which was declared in GitOps but never actually applied, was deleted in v1.6.0, and a static check now rejects such unowned backup schedules.
- **Backup freshness alerts (v1.6.0)**: `CNPGBackupStale` (critical) fires when the last base backup is older than 26 hours, when no backup has ever succeeded once the oldest instance pod is over 26 hours old, or when the backup metric is missing while the collector is up. `CNPGBackupFailed` (warning) fires when the last failure is newer than the last success. `pgdata` is excluded from Velero, so before this a stopped or failing ScheduledBackup raised no alert. The response steps are in the repository's `docs/common/database.md`; the alerts were not verified by live fault injection.
- CNPG 1.31 is the last minor with the in-tree `barmanObjectStore`, which is removed in 1.32. Moving to the next CNPG minor requires migrating the backup configuration first.

## 4. Protection Scope and Limits

Under NFS `root_squash`, Velero cannot read owner-only volumes, so these five are excluded from Velero fs-backup:

| Volume | Other protection |
|---|---|
| CNPG `pgdata` | CNPG barman (freshness alerts since v1.6.0) |
| OpenBao `data` | Encrypted raft snapshot (#613, needs a recipient certificate set up per cluster, no restore drill yet) |
| Gitea `data` | None |
| Harbor jobservice `job-logs` | None |
| SeaweedFS master `data-storage` | None |

In the v1.6.0 fresh-install rehearsal, `verify-backup.sh` reported 16 PASS / 1 FAIL / 4 WARN; the one FAIL was the OpenBao snapshot recipient, which had not been activated yet. Velero 1.19.0 gets node `get, list` and a namespaced `configmaps` `deletecollection` permission for DataUploadResult cleanup, and the Velero CRDs carry `Prune=false,Delete=false` so Argo CD does not delete them.

The backup location (SeaweedFS) shares a failure domain with what it protects, and CSI snapshots are disabled, so this setup alone does not guarantee cluster- or site-level disaster recovery. See [Day-2 Operations & DR](/oss/en/narwhal/operations) for schedules and restore steps.
