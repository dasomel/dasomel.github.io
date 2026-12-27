---
title: Quota Agent Overview
description: How NFS PersistentVolume capacity is enforced as filesystem Project Quotas on the NFS server, and the design principles behind it.
project: NFS Quota Agent
path: nfs-quota-agent/overview
order: 1300
lastModified: 2026-12-28
---

# Quota Agent Overview

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

**NFS Quota Agent** is a Go agent that enforces the capacity of Kubernetes NFS PersistentVolumes (PVs) **at the NFS server's local filesystem level**. It runs on NFS server nodes as a DaemonSet (or as a single binary on the host) and supports XFS, ext4 and Btrfs. The project status is **Beta**.

## Problem and Motivation

- **Kubernetes NFS limitation**: NFS provisioners such as csi-driver-nfs or nfs-subdir-external-provisioner record the PVC's requested capacity (`spec.resources.requests.storage: 10Gi`) on the PV object, but do not limit actual usage of the directory on the NFS server.
- **Shared storage exhaustion**: one workload that keeps writing can fill the disk for every other service sharing the same NFS export.
- **Approach**: the agent watches PVs and turns PV capacity into a filesystem quota. Writes are stopped by the kernel's quota machinery (XFS/ext4 project quota, Btrfs qgroup), not by application code.

Quota commands do not work through an NFS client mount, so the agent must run on the **actual NFS server node** with direct access to the export directory.

## How It Works

<Mermaid chart={`flowchart LR
  PV["NFS PV · Bound"] --> FILTER["Provisioner filter"]
  FILTER --> PATH["Path mapping\nshare/subdir or nfs.path"]
  PATH --> SIZE["Quota size\nPV capacity or QuotaPolicy"]
  SIZE --> APPLY["Apply filesystem quota"]
  APPLY --> VERIFY["Read-back verification"]
  VERIFY --> ANN["Update PV annotations\nnfs.io/quota-status"]`} />

1. Only `Bound` NFS PVs from the configured provisioner (or all NFS PVs with `--process-all-nfs`) are processed. Both native NFS PVs (`pv.Spec.NFS`) and `nfs.csi.k8s.io` CSI PVs are supported.
2. The CSI `share` + `subdir`, or the native NFS `path`, is translated to a local path inside the container (`--nfs-base-path`). Since v0.7.1, paths that leave the export or overlap another volume are refused.
3. A project ID is derived from the project name (based on the PV name by default, overridable with `nfs.io/project-name`) with an FNV-style hash; on collision the next ID is probed.
4. The hard limit is set with the filesystem's own tool, then the quota tool's report is read back to confirm the value. Nothing is applied on a filesystem whose kernel does not enforce limits.
5. The result is written to PV annotations (`nfs.io/quota-status`, `nfs.io/quota-status-reason` when `failed`, `nfs.io/enforced-limit-bytes`).

## Supported Filesystems

| Filesystem | Mechanism | Prerequisites |
|---|---|---|
| XFS | `xfs_quota` project quota | Mounted with `prjquota` (`pquota`) |
| ext4 | `chattr +P` + `setquota` project quota | `tune2fs -O project,quota`, `prjquota` mount, kernel 4.5+ / e2fsprogs 1.43+ |
| Btrfs | qgroup limit | `btrfs quota enable`; each PV directory must be a subvolume |

The repository's `hack/compatibility-matrix.json` records all three backends as `verified` by the Air-Gap E2E workflow on real kernels (loopback filesystems + a Kind cluster). ext4 hard limits are not enforced for a root writer holding `CAP_SYS_RESOURCE`, so ext4 exports assume `root_squash` and non-root workloads.

## Key Capabilities

- **Filesystem quota enforcement**: XFS, ext4 and Btrfs backends; hard limit from PV capacity (floored to whole KiB on XFS/ext4)
- **QuotaPolicy CRD** (`quota.nfs.io/v1alpha1`, optional): declare default/min/max quotas per namespace, label, PVC name or StorageClass
- **Status tracking**: PV annotations and optional `events.k8s.io/v1` Kubernetes Events
- **Observability**: Prometheus metrics (`:9090/metrics`), ServiceMonitor, PrometheusRule, Grafana dashboard ConfigMap
- **Operations tooling**: built-in Web UI (optional Bearer token authentication), audit log, usage history, orphan cleanup (dry-run by default), advisory namespace policy view
- **CLI**: `run`, `status`, `top`, `report`, `cleanup`, `ui`, `audit`, `doctor`, `completion`, `version`
- **HA gate**: a file managed by an external HA tool marks a node active or standby, and a standby node refuses quota mutation
- **Delivery and supply chain**: Helm chart (DaemonSet), multi-arch image (amd64, arm64, arm/v7), cosign-signed releases with SBOM, offline verification script, air-gapped offline bundle

## What Changed in v0.7.1

v0.7.1 (2026-12-27) is a patch release, but it changes behavior. Read the [upgrade checks](/oss/en/nfs-quota-agent/operations) first.

- Fixes the out-of-memory kills of agents with usage history on ([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)): older samples are thinned and the file is read sequentially
- PV paths that leave the export and overlapping volumes are refused (`UnsafePath`, `PathOverlap`)
- A limit that cannot be read is `unknown` instead of "no quota"; usage is collected in the background; PV status and enforcement metrics and seven new alerts
- Deletions in the audit log; `cleanup` reads the agent's mapping files and lifts limits
- A read-only `doctor`, JSON output for `status` and `top`, and Helm value validation

Still open: some partial quota reports can read as "no quota" ([#340](https://github.com/dasomel/nfs-quota-agent/issues/340)), and `cleanup` follow-ups remain ([#316](https://github.com/dasomel/nfs-quota-agent/issues/316)). HA or multi-node clusters and production soak were not verified.

## What Changed in v0.7.0

v0.7.0 (2026-12-23) focuses on reporting enforcement accurately and on data safety. Upgrade the chart and the image together.

- When the filesystem does not enforce limits (mounted without `prjquota`, qgroups not enabled), the agent is not Ready and PVs are `failed` (`LimitsNotEnforced`) — check this before upgrading
- Orphan cleanup no longer lists or deletes the data of a live volume it can identify from the cluster's PVs. Clean-up and delete in the Web UI now follow dry-run and the grace period too
- A new PV reusing a deleted volume's path gets its quota, and existing limits are kept when `QuotaPolicy` cannot be read
- New PV annotation `nfs.io/quota-status-reason`, an optional dashboard API token (`webUI.auth.existingSecret`), and refusal of cross-origin write requests
- Go builder 1.27.5, `golang.org/x/net` 0.64.0, `k8s.io` 0.37.4

The previous release, v0.6.0 (2026-11-13), was about performance and observability: mapping cache, API limit flags (default 50/100) and the per-phase reconcile histogram.

## Documentation Map

| Document | Contents |
|---|---|
| [Storage Architecture](/oss/en/nfs-quota-agent/architecture) | Package layout, reconcile flow, filesystem backends |
| [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide) | QuotaPolicy, PV annotations, Events, metrics |
| [Installation & Setup](/oss/en/nfs-quota-agent/getting-started) | Prerequisites, Helm, air-gapped install |
| [Operations & Monitoring](/oss/en/nfs-quota-agent/operations) | Alerts, tuning, HA, troubleshooting |
| [Optional Features Guide](/oss/en/nfs-quota-agent/features) | Audit log, history, orphan cleanup, CLI |
| [Web UI](/oss/en/nfs-quota-agent/web-ui) | Dashboard tabs and REST API |
| [CLI Reference](/oss/en/nfs-quota-agent/cli-reference) | Flags, defaults and output formats per command |
| [Helm Values Reference](/oss/en/nfs-quota-agent/helm-values) | All values, rendered resources, RBAC |
| [Security & Release Verification](/oss/en/nfs-quota-agent/security) | Privileges and Pod Security, input validation, signature verification |
| [Troubleshooting](/oss/en/nfs-quota-agent/troubleshooting) | Causes and fixes by status reason, symptom and alert; known issues |
