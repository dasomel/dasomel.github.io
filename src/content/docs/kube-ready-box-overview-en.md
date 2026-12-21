---
title: Box Overview
description: Scope and design principles of the Vagrant base boxes (Ubuntu 24.04/26.04, Rocky 9, NixOS) that ship a Kubernetes-ready OS baseline.
project: Kube-Ready-Box
path: kube-ready-box/overview
order: 1400
lastModified: 2026-12-21
---

# Box Overview

> Based on Kube-Ready-Box v0.3.9 (released 2026-12-19) · checked 2026-12-21

**Kube-Ready-Box** is a set of Vagrant base boxes with the OS-level preparation for Kubernetes already baked into the image, so a local VM can go straight to cluster bootstrap. The core line is Ubuntu 24.04 LTS (default) and 26.04 LTS; a Rocky Linux 9 box and a declarative NixOS box that follow the same readiness contract are published from the same catalog.

## Core Value

1. **No repeated preparation**: package installs, kernel modules, sysctl and limits are not redone for every VM, so a container runtime and an installer such as `kubeadm` can go on right away.
2. **Separate artifacts per filesystem**: ext4 and XFS are separate boxes. The XFS boxes mount the root filesystem with `prjquota`, which enables Kubernetes ephemeral storage quotas (`--local-storage-capacity-isolation`).
3. **Multi-Arch & Multi-Provider**: the templates define AMD64/ARM64 and VirtualBox/VMware. Only the combinations that passed a boot test are published (table below).
4. **Verification shipped with the box**: each release records CVE scan and boot results as release evidence (JSON), and each box carries an SBOM and a preflight baseline.

## Published Boxes (v0.3.9)

| Box | Version | Provider (arch) |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4`, `dasomel/ubuntu-24.04-xfs` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-ext4` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-xfs` | 0.3.9 (`virtualbox` amd64), 0.3.8 (`vmware_desktop` arm64) | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/rocky-9-ext4`, `dasomel/rocky-9-xfs` | 0.1.7 | `vmware_desktop` (arm64) |
| `dasomel/nixos-kube-ready` | 0.2.5 | `libvirt` (arm64; `vagrant-qemu` on macOS) |

- The `ubuntu-26.04-xfs` `vmware_desktop` arm64 box was not rebuilt for v0.3.9 because its installer kept stalling. Its latest version stays 0.3.8, which still carries the CVEs the daily Box CVE scan reports.
- NixOS 0.2.5 was not rebuilt for v0.3.9 and remains an asset of the v0.3.8 release.

- There are no VMware amd64, VirtualBox arm64, or Rocky/NixOS amd64 boxes. The templates exist, but GitHub's x86 runners cannot run VMware and VirtualBox SSH cannot be verified on the arm64 build host.
- The virtual disk is 1,000,000 MB (about 1 TB), thin-provisioned. The root LV is 16 GiB in the image and grows to the whole disk on first boot. The `.box` downloads measured 1.45–1.98 GiB for the v0.3.8 boxes (NixOS 0.97 GiB); the v0.3.9 release records do not list box sizes.

## What Is Not Included

The Ubuntu and Rocky boxes do not include a container runtime (containerd, CRI-O), Kubernetes (kubeadm, kubelet, kubectl), or a CNI. The consuming cluster project installs the versions it needs. The NixOS box is the exception: its declarative configuration preinstalls `containerd`, `docker`, `kubectl`, `helm`, `cri-tools` and similar tools ([NixOS Box](/oss/kube-ready-box/nixos)).

## See also

- [OS Tuning Reference](/oss/kube-ready-box/os-tuning): sysctl, resource limits, packages, disk and NIC settings in the box
- [Build & Release Tools Reference](/oss/kube-ready-box/tools-reference): Makefile, `build.sh`, release/scan/supply-chain tools, workflows
- [Readiness Modules & Evidence Contracts](/oss/kube-ready-box/readiness-modules): per-area validators, the aggregator, the Rust verifier, the sandbox profile
- [NixOS Box](/oss/kube-ready-box/nixos): declarative configuration, build and packaging, hardened profile
