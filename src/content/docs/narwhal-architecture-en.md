---
title: Cluster Architecture
description: Narwhal HA (3M+3W) and single topologies, kube-vip/etcd control plane, and the dedicated NFS disk.
project: Narwhal
path: narwhal/architecture
order: 1101
lastModified: 2026-12-28
---

# Cluster Architecture

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Narwhal's local (Vagrant) cluster comes in two topologies. The default is **HA**, with three control-plane nodes and three workers; v1.5.0 adds a **single** development profile that does not provide HA. The topology is chosen with `NARWHAL_TOPOLOGY` (`ha` or `single`) and recorded for the created cluster, so switching requires destroying all existing VMs first.

## HA Node Topology and IP Allocation

| Node | Role | vCPU / RAM | IP Address |
|---|---|---|---|
| **narwhal-master-1** | Control Plane, NFS server, dnsmasq | 2 / 6 GB | `192.168.56.10` |
| **narwhal-master-2** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.11` |
| **narwhal-master-3** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.12` |
| **narwhal-worker-1~3** | Worker (platform apps) | 4 / 8 GB | `192.168.56.21~23` |

Worker vCPUs can be changed with `NARWHAL_WORKER_CPUS` (default 4). The default was raised to 4 because at 2 vCPU the CPU requests reached 97–99% and Keycloak could not be scheduled. In HA, Phase 2 applies the `control-plane:NoSchedule` taint to the masters, so platform workloads run on the workers.

## Single Topology

`NARWHAL_TOPOLOGY=single ./scripts/up.sh` defines only `master-1`, with a default of 10 vCPU / 24 GB (`NARWHAL_SINGLE_CPUS`, `NARWHAL_SINGLE_MEMORY_MB`). The IPs, API VIP, MetalLB range, domain, and NFS disk are the same as HA, so the two clusters must never run at the same time. The kubelet allows 200 pods, CNPG runs one instance, and cert-manager, Kyverno, and istiod drop to one replica each. Single cannot verify HA behavior such as etcd quorum, kube-vip failover, or node join and drain.

## HA Control Plane (kube-vip + etcd)

Clients use the kube-vip Virtual IP `192.168.56.100` as the Kubernetes API endpoint instead of an individual master IP. Through ARP leader election one control-plane node owns the VIP at a time, and another node takes over if it fails. The etcd members on the three masters form a 3-member quorum (2/3) that tolerates one failure.

The diagram shows an **example state in which master-1 owns the VIP**.

<Mermaid chart={`flowchart TB
  CLIENT["kubectl · Argo CD · CI workflow"] --> VIP["Kubernetes API endpoint\n192.168.56.100 · kube-vip VIP"]
  VIP -->|"current VIP owner"| M1["master-1\nControl Plane\nkube-apiserver · etcd member 1"]
  VIP -.->|"failover candidate"| M2["master-2\nControl Plane\nkube-apiserver · etcd member 2"]
  VIP -.->|"failover candidate"| M3["master-3\nControl Plane\nkube-apiserver · etcd member 3"]
  M1 --- QUORUM["etcd quorum 2/3"]
  M2 --- QUORUM
  M3 --- QUORUM`} />

kube-vip provides **continuity of the API endpoint**; the 3-member etcd provides **quorum and fault tolerance for the state store**. In single, kube-vip still runs but has no failover peer.

## Dedicated NFS Disk and XFS Project Quota

Every node boots from **Kube-Ready-Box (`dasomel/ubuntu-26.04-xfs` 0.3.1)**. Since v1.4.0, master-1's NFS export (`/srv/nfs/k8s`) lives on a **dedicated virtual disk** (sparse, 200GB by default, `NARWHAL_NFS_DISK_GB`) rather than the root disk, formatted XFS with `prjquota`. It was split out after an NFS write burst on 2026-11-08 delayed etcd WAL fsync on the shared disk past 8 seconds, causing API timeouts and a CNPG failover. Both disk files still sit on the same host SSD, so this reduces coupling inside the guest but does not isolate host I/O. Per-PV capacity limits are enforced by `nfs-quota-agent`, which sets a project quota on each directory.

## Known Limits in v1.6.0

- The HA (3+3) topology was not exercised in the v1.6.0 release cycle; the live upgraded cluster and the fresh-install rehearsal were both single-node.
- Local etcd leader changes (#660) were traced to host storage latency stalling etcd commits, and the issue is closed. Limit heavy work on the host while the local cluster is running.
