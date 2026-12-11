---
title: Storage & Databases
description: nfs-csi + nfs-quota-agent, SeaweedFS S3, CloudNativePG, and what the backups do and do not protect.
project: Narwhal
path: narwhal/storage
order: 1106
lastModified: 2026-12-11
---

# Storage & Databases

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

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

- **StorageClass**: a single default class, `nfs-csi`: provisioner `nfs.csi.k8s.io` (csi-driver-nfs chart 4.13.2), `reclaimPolicy: Retain`, NFSv3 `hard` mounts.
- **NFS server**: master-1 exports `/srv/nfs/k8s` with `sync,root_squash`. Since v1.4.0 the export lives on a dedicated master-1 data disk (200GB sparse by default on new clusters, `NARWHAL_NFS_DISK_GB`) formatted XFS with `prjquota`. The change followed I/O incidents caused by etcd and NFS sharing one disk.
- **nfs-quota-agent v0.5.0**: enforces each PVC's requested size on its directory through XFS Project Quotas.

## 2. SeaweedFS S3 (v4.34)

- The endpoint is `seaweedfs-s3.storage.svc.cluster.local:8333`; Velero, CNPG backups, Loki, and Tempo use it.
- Each client gets its own random S3 identity (loki, tempo, velero, cnpg), limited to its own bucket.
- master, volume, and filer run one replica each. Volume-server data sits on a node-local hostPath, so the volume server is pinned to the node labelled `narwhal.io/seaweedfs-volume=true`.

## 3. CloudNativePG (PostgreSQL)

- CNPG v1.29.1 and PostgreSQL 18.3 run one consolidated cluster, `narwhal-db` (20Gi on `nfs-csi`), in the `database` namespace.
- The HA profile runs 2 instances (1 primary + 1 replica) with required hostname anti-affinity. The single-node profile runs 1 instance.
- It hosts three databases, `keycloak`, `harbor`, and `gitea`, reached through a PgBouncer Pooler in transaction mode.
- Backups: barman ships base backups and WAL to `s3://cnpg-backup/narwhal-db` with a 7-day `retentionPolicy`; the ScheduledBackup runs daily at 02:00 UTC.

## 4. Protection Scope and Limits

Under NFS `root_squash`, Velero cannot read owner-only volumes, so these five are excluded from Velero fs-backup:

| Volume | Other protection |
|---|---|
| CNPG `pgdata` | CNPG barman |
| OpenBao `data` | Encrypted raft snapshot (#613, needs operator setup, no restore drill yet) |
| Gitea `data` | None |
| Harbor jobservice `job-logs` | None |
| SeaweedFS master `data-storage` | None |

The backup location (SeaweedFS) shares a failure domain with what it protects, and CSI snapshots are disabled, so this setup alone does not guarantee cluster- or site-level disaster recovery. See [Day-2 Operations & DR](/oss/en/narwhal/operations) for schedules and restore steps.
