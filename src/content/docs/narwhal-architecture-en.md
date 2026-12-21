---
title: Cluster Architecture
description: Narwhal HA (3M+3W) and single topologies, kube-vip/etcd control plane, and the dedicated NFS disk.
project: Narwhal
path: narwhal/architecture
order: 1101
lastModified: 2026-12-21
---

# Cluster Architecture

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal's local (Vagrant) cluster comes in two topologies. The default is **HA**, with three control-plane nodes and three workers; since v1.5.0 there is also a **single** development profile that does not provide HA. The topology is chosen with `NARWHAL_TOPOLOGY` (`ha` or `single`) and recorded for the created cluster, so switching requires destroying all existing VMs first.

## HA Node Topology and IP Allocation

| Node | Role | vCPU / RAM | IP Address |
|---|---|---|---|
| **narwhal-master-1** | Control Plane, NFS server, dnsmasq | 2 / 6 GB | `192.168.56.10` |
| **narwhal-master-2** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.11` |
| **narwhal-master-3** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.12` |
| **narwhal-worker-1~3** | Worker (platform apps) | 4 / 8 GB | `192.168.56.21~23` |

Worker vCPUs can be changed with `NARWHAL_WORKER_CPUS` (default 4). The default was raised to 4 because at 2 vCPU the CPU requests reached 97–99% and Keycloak could not be scheduled. In HA, Phase 2 applies the `control-plane:NoSchedule` taint to the masters, so platform workloads run on the workers.

Only Ubuntu 24.04 and 26.04 are supported as node OS. `require_supported_os` in `scripts/common/lib.sh` checks the OS ahead of the apt-based node scripts and stops before the node is changed on any other OS. To test another Ubuntu release on purpose, export `NARWHAL_ALLOW_UNSUPPORTED_OS=1` on the operator host (it prints a warning and is not supported).

## Single Topology

`NARWHAL_TOPOLOGY=single ./scripts/up.sh` defines only `master-1`, with a default of 10 vCPU / 24 GB (`NARWHAL_SINGLE_CPUS`, `NARWHAL_SINGLE_MEMORY_MB`). The IPs, API VIP, MetalLB range, domain, and NFS disk are the same as HA, so the two clusters must never run at the same time. The kubelet allows 200 pods, CNPG runs one instance, and cert-manager, Kyverno, and istiod drop to one replica each. Single cannot verify HA behavior such as etcd quorum, kube-vip failover, or node join and drain.

With only one control plane, the API is down while `kubeadm upgrade apply` runs. `scripts/ops/upgrade-k8s.sh` therefore refuses to run on a cluster with one control plane unless `--accept-downtime` is given. The two-hop upgrade on 2026-12-17 measured about 8 minutes of API downtime per hop.

## HA Control Plane (kube-vip + etcd)

Clients use the kube-vip (v1.3.2) Virtual IP `192.168.56.100` as the Kubernetes API endpoint instead of an individual master IP. Through ARP leader election one control-plane node owns the VIP at a time, and another node takes over if it fails. The etcd members on the three masters form a 3-member quorum (2/3) that tolerates one failure.

The diagram shows an **example state in which master-1 owns the VIP**.

<Mermaid chart={`flowchart TB
  CLIENT["kubectl · Argo CD · CI workflow"] --> VIP["Kubernetes API endpoint\n192.168.56.100 · kube-vip VIP"]
  VIP -->|"current VIP owner"| M1["master-1\nControl Plane\nkube-apiserver · etcd member 1"]
  VIP -.->|"failover candidate"| M2["master-2\nControl Plane\nkube-apiserver · etcd member 2"]
  VIP -.->|"failover candidate"| M3["master-3\nControl Plane\nkube-apiserver · etcd member 3"]
  M1 --- QUORUM["etcd quorum 2/3"]
  M2 --- QUORUM
  M3 --- QUORUM`} />

kube-vip provides **continuity of the API endpoint**; the 3-member etcd provides **quorum and fault tolerance for the state store**. In single, kube-vip still runs but has no failover peer. kube-vip runs with `svc_enable=false`, so it handles only the control-plane VIP, and MetalLB handles Service load balancers.

## Control-Plane Images (Kubernetes v1.38.0)

These are the images kubeadm pulls for the default minor. The pause, etcd, and CoreDNS tags are pinned per minor in `scripts/airgap/lib/kubeadm-images.tsv`, and the four `kube-*` images follow `K8S_PATCH_VERSION`. Fresh installs use the kubeadm `v1beta4` configuration (`v1beta3` was removed in Kubernetes 1.37).

| Component | Version | Notes |
|---|---|---|
| kube-apiserver, kube-controller-manager, kube-scheduler | v1.38.0 | Strategic patches in `scripts/ops/lib/kubeadm-patches/` apply the static-pod securityContext and a read-only root filesystem |
| etcd | 3.7.3-0 | Separate from the APISIX etcd (3.5.37). The etcd hardening patch is opt-in (restarting etcd takes a single-node API down) |
| CoreDNS | v1.15.0 | |
| pause | 3.10.2 | kubeadm `PauseVersion` and the containerd sandbox image (`PAUSE_IMAGE` in `02-containerd.sh`), handled for both containerd 2.x `pinned_images.sandbox` and 1.x `sandbox_image` |
| kube-proxy | v1.38.0 | Listed in the image list but never run: `kubeadm init --skip-phases=addon/kube-proxy`, replaced by Cilium |

The container runtime is the Ubuntu archive's default containerd 2.x, with no pinned patch (the Ubuntu 26.04 archive served 2.2.2 as of 2026-12-14). Upstream recommends containerd 2.3 or 2.4 and later for 1.36 and 1.37; the repository documents this as a recommendation, not a gate.

## Dedicated NFS Disk and XFS Project Quota

Every node boots from **Kube-Ready-Box (`dasomel/ubuntu-26.04-xfs` 0.3.1)**. Since v1.4.0, master-1's NFS export (`/srv/nfs/k8s`) lives on a **dedicated virtual disk** (sparse, 200GB by default, `NARWHAL_NFS_DISK_GB`) rather than the root disk, formatted XFS with `prjquota`. It was split out after an NFS write burst on 2026-11-08 delayed etcd WAL fsync on the shared disk past 8 seconds, causing API timeouts and a CNPG failover. Both disk files still sit on the same host SSD, so this reduces coupling inside the guest but does not isolate host I/O. Per-PV capacity limits are enforced by `nfs-quota-agent`, which sets a project quota on each directory.

## Known Limits in v1.6.0

- **The HA (3+3) topology was not exercised in this release cycle.** The live upgrade (2026-12-17) and the fresh-install rehearsal (2026-12-21) both ran single-node.
- **The reason kube-apiserver keeps `NET_BIND_SERVICE` was not re-measured on the v1.38.0 image.** The patch keeps the capability because the 1.35.7 and 1.36.8 binaries carried the file capability.
- Host CPU contention depends on concurrent workloads (#660). Avoid running heavy host workloads during provisioning.
