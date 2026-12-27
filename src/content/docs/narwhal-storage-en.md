---
title: Storage & Databases
description: nfs-csi + nfs-quota-agent, SeaweedFS S3, CloudNativePG, and what the backups do and do not protect.
project: Narwhal
path: narwhal/storage
order: 1106
lastModified: 2026-12-28
---

# Storage & Databases

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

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

- **StorageClass**: a single default class, `nfs-csi`: provisioner `nfs.csi.k8s.io` (csi-driver-nfs chart 4.13.6), `reclaimPolicy: Retain`, NFSv3 `hard` mounts.
- **NFS server**: master-1 exports `/srv/nfs/k8s` with `sync,root_squash`. Since v1.4.0 the export lives on a dedicated master-1 data disk (200GB sparse by default on new clusters, `NARWHAL_NFS_DISK_GB`) formatted XFS with `prjquota`. The change followed I/O incidents caused by etcd and NFS sharing one disk.
- **nfs-quota-agent v0.6.0**: enforces each PVC's requested size on its directory through XFS Project Quotas.

## 2. SeaweedFS S3 (v4.58)

- The endpoint is `seaweedfs-s3.storage.svc.cluster.local:8333`; Velero, CNPG backups, Loki, and Tempo use it.
- Each client gets its own random S3 identity (loki, tempo, velero, cnpg), limited to its own bucket.
- master, volume, and filer run one replica each. Volume-server data sits on a node-local hostPath, so the volume server is pinned to the node labelled `narwhal.io/seaweedfs-volume=true`.
- SeaweedFS runs non-root as UID 10100. On an existing cluster, stop the volume server and change the ownership of `/ssd/object_store` before switching (`docs/runbooks/nfs-xfs-migration.md`).
- The S3 gateway has a 1Gi memory limit and a concurrent-upload cap to avoid OOMKills during backup bursts.

## 3. CloudNativePG (PostgreSQL)

- CNPG v1.31.0 and PostgreSQL 18.7 run one consolidated cluster, `narwhal-db` (20Gi on `nfs-csi`), in the `database` namespace.
- The HA profile runs 2 instances (1 primary + 1 replica) with required hostname anti-affinity. The single-node profile runs 1 instance.
- It hosts three application databases, `keycloak`, `harbor`, and `gitea`, and those applications connect directly to the `narwhal-db-rw` service. A PgBouncer Pooler, `narwhal-db-pooler-rw` (transaction mode), is deployed as well.
- Backups: barman ships base backups and WAL to `s3://cnpg-backup/narwhal-db` with a 7-day `retentionPolicy`; the ScheduledBackup runs daily at 02:00 UTC. Alerts fire when no backup has completed for more than 26 hours or the last failure is newer than the last success.
- The in-tree `barmanObjectStore` in use is removed in CNPG 1.32, so it must be migrated before the next CNPG upgrade.

## 4. Protection Scope and Limits

Under NFS `root_squash`, Velero cannot read owner-only volumes, so these volumes (owner-only files or rebuildable caches) are excluded from Velero fs-backup:

| Volume | Other protection |
|---|---|
| CNPG `pgdata` | CNPG barman |
| OpenBao `data` | Encrypted raft snapshot (#613, needs operator setup, no restore drill yet) |
| Gitea `data` | None |
| Harbor jobservice `job-logs` | None |
| SeaweedFS master `data-storage` | None |
| `apisix-etcd` `data` | APISIX CRs are the source of truth, backed up by Velero and resynced |
| `trivy-server` cache | A cache that is downloaded again |

The backup location (SeaweedFS) shares a failure domain with what it protects, and CSI snapshots are disabled, so this setup alone does not guarantee cluster- or site-level disaster recovery. See [Day-2 Operations & DR](/oss/en/narwhal/operations) for schedules and restore steps.
