---
title: Box Overview
description: Scope and design principles of the Vagrant base boxes (Ubuntu 24.04/26.04, Rocky 9, NixOS) that ship a Kubernetes-ready OS baseline.
project: Kube-Ready-Box
path: kube-ready-box/overview
order: 1400
lastModified: 2026-12-28
---

# Box Overview

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

**Kube-Ready-Box** is a set of Vagrant base boxes with the OS-level preparation for Kubernetes already baked into the image, so a local VM can go straight to cluster bootstrap. The core line is Ubuntu 24.04 LTS (default) and 26.04 LTS; a Rocky Linux 9 box and a declarative NixOS box that follow the same readiness contract are published from the same catalog.

## Core Value

1. **No repeated preparation**: package installs, kernel modules, sysctl and limits are not redone for every VM, so a container runtime and an installer such as `kubeadm` can go on right away.
2. **Separate artifacts per filesystem**: ext4 and XFS are separate boxes. The XFS boxes mount the root filesystem with `prjquota`, which enables Kubernetes ephemeral storage quotas (`--local-storage-capacity-isolation`).
3. **Multi-Arch & Multi-Provider**: the templates define AMD64/ARM64 and VirtualBox/VMware. The published combinations are in the table below. The arm64 boot checks were not run for v0.3.10, however (`UNKNOWN`).
4. **Verification shipped with the box**: each release records CVE scan and boot results as release evidence (JSON), and each box carries a package inventory (manifest); the Ubuntu boxes also carry a preflight baseline.

## Published Boxes (v0.3.10)

| Box | Version | Provider (arch) |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4`, `dasomel/ubuntu-24.04-xfs` | 0.3.10 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-ext4`, `dasomel/ubuntu-26.04-xfs` | 0.3.10 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/rocky-9-ext4`, `dasomel/rocky-9-xfs` | 0.1.8 | `vmware_desktop` (arm64) |
| `dasomel/nixos-kube-ready` | 0.2.5 | `libvirt` (arm64; `vagrant-qemu` on macOS) |

- There are no VMware amd64, VirtualBox arm64, or Rocky/NixOS amd64 boxes. The templates exist, but GitHub's x86 runners cannot run VMware and VirtualBox SSH cannot be verified on the arm64 build host.
- The virtual disk is 1,000,000 MB (about 1 TB), thin-provisioned. The root LV is 16 GiB in the image and grows to the whole disk on first boot. The `.box` downloads are 1.53–1.98 GiB in v0.3.10 (NixOS 0.2.5 is a v0.3.8 asset at 0.97 GiB).

## What Is Not Included

The Ubuntu and Rocky boxes do not include a container runtime (containerd, CRI-O), Kubernetes (kubeadm, kubelet, kubectl), or a CNI. The consuming cluster project installs the versions it needs. The NixOS box is the exception: its declarative configuration preinstalls `containerd`, `docker`, `kubectl`, `helm`, `cri-tools` and similar tools ([NixOS Box](/oss/en/kube-ready-box/nixos)).

## See also

- [OS Tuning Reference](/oss/en/kube-ready-box/os-tuning): sysctl, resource limits, packages, disk and NIC settings in the box
- [Build & Release Tools Reference](/oss/en/kube-ready-box/tools-reference): Makefile, `build.sh`, release/scan/supply-chain tools, workflows
- [Readiness Modules & Evidence Contracts](/oss/en/kube-ready-box/readiness-modules): per-area validators, the aggregator, the Rust verifier, the sandbox profile
- [NixOS Box](/oss/en/kube-ready-box/nixos): declarative configuration, build and packaging, hardened profile
