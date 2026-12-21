---
title: "Kube-Ready-Box"
description: "Kubernetes-ready Ubuntu 24.04/26.04 LTS Vagrant Base Boxes for ARM64/AMD64, ext4/XFS, and local hypervisors, plus Rocky 9 and NixOS variants"
github: "https://github.com/dasomel/kube-ready-box"
tags: ["Kubernetes", "Vagrant", "Packer", "Ubuntu", "Rocky Linux", "NixOS", "ARM64", "AMD64", "XFS", "ext4", "VMware", "VirtualBox"]
order: 9
type: "own"
featured: true
problem: "Local Kubernetes projects repeatedly rebuild the same OS, kernel, networking, storage, and diagnostic baseline across architectures and hypervisors"
solution: "Reproducible Vagrant base boxes built with Packer, published via GitHub Releases and a GitHub Pages catalog only after a CVE scan and boot test, so higher-level Kubernetes projects can start from a consistent node-ready operating system"
---

## Project Overview

> Based on Kube-Ready-Box v0.3.9 (released 2026-12-19) · checked 2026-12-21

**Kube-Ready-Box** provides the operating-system baseline required before Kubernetes is installed on local VMs.

It deliberately does **not** include Kubernetes itself. Instead, it standardizes the repetitive work around kernel modules, networking, storage prerequisites, filesystem choices, diagnostics, time synchronization, and disk expansion so projects such as Narwhal and Beluga can focus on cluster bootstrap.

The core line is Ubuntu **24.04 LTS** (default) and **26.04 LTS**, split into ext4 and XFS variants. A **Rocky Linux 9** box and a declarative **NixOS** box that follow the same readiness contract are published alongside. Ubuntu ships for arm64 (`vmware_desktop`) and amd64 (`virtualbox`), Rocky for arm64 (`vmware_desktop`), and NixOS for arm64 (`libvirt`). The latest release, v0.3.9, carries Ubuntu 0.3.9 and Rocky 0.1.7; `ubuntu-26.04-xfs` arm64 and NixOS stay on earlier versions (see [Current Status](#current-status)).

> Kube-Ready-Box is not a Kubernetes installer. `kubelet`, `kubeadm`, `kubectl`, the CNI and the container runtime are installed afterwards in the versions you choose (the NixOS box includes containerd, kubectl and similar tools in its declarative configuration).

## Why the Layer Exists

```text
Ubuntu / Rocky install image
      ↓
filesystem / disk setup
      ↓
kernel modules / sysctl
      ↓
network / conntrack / buffers
      ↓
CSI / iSCSI / NFS prerequisites
      ↓
time synchronization / diagnostics
      ↓
Kubernetes bootstrap
```

Kube-Ready-Box standardizes the left side of this boundary and leaves Kubernetes version and runtime selection to the consuming project.

## Published Variants

| OS | Filesystem | Typical use |
|---|---|---|
| Ubuntu 24.04 LTS | ext4 | Stable general-purpose Kubernetes nodes |
| Ubuntu 24.04 LTS | XFS | Storage/quota and large-file workloads |
| Ubuntu 26.04 LTS | ext4 | Latest LTS / cgroup v2-only environment |
| Ubuntu 26.04 LTS | XFS | Latest LTS with project quota use cases |
| Rocky Linux 9 | ext4 / XFS | dnf, SELinux and firewalld based nodes (arm64) |
| NixOS | — | declarative immutable node (`nixos-kube-ready`, libvirt arm64) |

Catalog (GitHub Pages) box names:

```text
ubuntu-24.04-ext4   ubuntu-24.04-xfs
ubuntu-26.04-ext4   ubuntu-26.04-xfs
rocky-9-ext4        rocky-9-xfs
nixos-kube-ready
```

`.box` files are GitHub Release assets and the Vagrant catalog JSON is served from GitHub Pages. See [box-distribution.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/box-distribution.md).

## Kubernetes Readiness Baseline

The boxes include OS-level preparation such as:

- disabled swap
- Kubernetes kernel modules (`br_netfilter`, `overlay`, `iscsi_tcp`)
- IP forwarding and bridge networking, `vm.max_map_count=1048576`, inotify and nofile limits
- conntrack and network buffer tuning, NIC ring buffers, disk I/O scheduler and read-ahead
- persistent `/sys/fs/bpf` mount (keeps Cilium eBPF resources across reboots)
- `open-iscsi` (with `iscsid` enabled), `cryptsetup`, `dmsetup` for Longhorn V1 · `nfs-common`
- `chrony` time synchronization — replaces the `systemd-timesyncd` default on Ubuntu 25.10+/26.04, with Korean NTP servers preconfigured (`/etc/chrony/sources.d/kr-ntp.sources`) for etcd's clock-skew sensitivity
- security hardening: `needrestart` removed (Qualys local-privilege-escalation CVEs), `unattended-upgrades` fully purged (avoids conflicting with kubelet Graceful Node Shutdown), `auditd` installed but disabled by default (CIS-ready, bounded I/O), `apparmor-utils` added
- Ubuntu 26.04 AppArmor fix: `kernel.apparmor_restrict_unprivileged_unconfined = 0` (since 0.3.6, prevents denied signals inside containers)
- netplan `dhcp-identifier: mac` (avoids the SSH timeout caused by an IP change after install on 26.04)
- `jq`, `yq`, network diagnostics (`ipvsadm`, `conntrack`, `tcpdump`, ...), performance tools (`bpfcc-tools`, `bpftrace`, ...)
- automatic disk/partition/LVM/filesystem expansion: 1 TB thin-provisioned disk; the root LV is 16 GiB in the image and `kube-ready-growroot.service` grows it to the full disk on first boot
- machine-id and SSH host keys regenerated on first boot; SBOM/package inventory and `k8s-node-preflight` built in

Container runtimes and Kubernetes packages are intentionally left to the consumer project.

## 24.04 vs 26.04

Ubuntu 26.04 is a cgroup v2-only environment. Kubernetes installations using it should explicitly configure systemd cgroup integration for the chosen runtime. Ubuntu 24.04 remains the more conservative default when stability is the priority.

| Item | Ubuntu 24.04 | Ubuntu 26.04 |
|---|---|---|
| Kernel (box 0.3.9) | 6.8 (`6.8.0-155-generic`) | 7.0 (`7.0.0-48-generic`) |
| init / cgroup | systemd 255, cgroup v2 default | systemd 259, v2-only (cgroup v1 removed) |
| Distro containerd | 1.7 | 2.2 / runc 1.4 |
| Focus | Stability (default) | New LTS / newer kernel |
| Kubernetes note | Standard setup | Verify `SystemdCgroup=true` |

## Build and Release Model

```text
Ubuntu live-server ISO (autoinstall) / Rocky minimal ISO (kickstart)
       ↓
     Packer (packer/build.sh, tools/release/build-arm64.sh, build-amd64.yml)
       ↓
OS configuration + filesystem tuning
       ↓
candidate gate: Trivy CVE scan + provider boot test
       ↓
Vagrant Box + BOX-SHA256SUMS + evidence JSON
       ↓
GitHub Release (.box) + GitHub Pages (catalog JSON)
       ↓
Narwhal / Beluga / local Kubernetes
```

The arm64 `vmware_desktop` boxes are built locally on Apple Silicon; the amd64 `virtualbox` boxes are built on GitHub's x86 runners and used only after passing a boot test on the same runner. NixOS builds a disk image from its flake and wraps it as a libvirt box. After release, `box-cve-scan.yml` rescans the published boxes every day.

## Filesystem Choice

### ext4
A broad default for general Kubernetes development, with familiar Linux tooling and online operations appropriate to common workloads.

### XFS
Useful for large files and filesystem quota scenarios. The root is mounted with `prjquota`, so `--local-storage-capacity-isolation` works, and it is the natural companion for NFS Quota Agent when XFS project quotas are required.

## Getting Started

Set the box name and catalog URL in your Vagrantfile:

```ruby
config.vm.box     = "dasomel/ubuntu-24.04-ext4"
config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"
```

```bash
vagrant up --provider=vmware_desktop   # Apple Silicon
vagrant up --provider=virtualbox       # Intel/AMD
```

For the XFS / quota-oriented environment, Ubuntu 26.04 or Rocky, swap the box name and catalog JSON for `ubuntu-24.04-xfs`, `ubuntu-26.04-ext4`, `rocky-9-xfs`, and so on.

> If you previously pulled 1.1.0 from Vagrant Cloud, run `vagrant box remove dasomel/<box> --box-version 1.1.0` first: Vagrant ranks 1.1.0 above 0.3.x.

After boot, install the Kubernetes/runtime versions required by the consuming project.

## Verification

```bash
vagrant ssh -c "cat /etc/vagrant-box/info.txt"
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight text"
```

The goal is to verify OS readiness, not merely whether the VM starts. Results are `PASS`/`FAIL`/`UNKNOWN`, and anything not established is never counted as healthy. See [Node Verification](/oss/en/kube-ready-box/verification) for the checks.

## Current Status

The latest release is [**v0.3.9**](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.9) (2026-12-19). It is a rebuild in response to Box CVE scan #136: `yq` moved to v4.55.1 (Go 1.27.5), which resolves CVE-2026-97054, and the boxes pick up the Ubuntu 24.04 shadow `login`/`passwd` fix (CVE-2026-150246) and the Rocky kernel, glibc, expat and dbus HIGH/CRITICAL fixes. Its assets are 9 boxes, Ubuntu 0.3.9 and Rocky 9 0.1.7, and all of them passed the Trivy gate (0 fixable CRITICAL/HIGH) and the boot check.

| Box | Latest version | Provider (arch) |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4`, `dasomel/ubuntu-24.04-xfs`, `dasomel/ubuntu-26.04-ext4` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-xfs` | 0.3.9 (`virtualbox` amd64), 0.3.8 (`vmware_desktop` arm64) | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/rocky-9-ext4`, `dasomel/rocky-9-xfs` | 0.1.7 | `vmware_desktop` (arm64) |
| `dasomel/nixos-kube-ready` | 0.2.5 | `libvirt` (arm64) |

The `ubuntu-26.04-xfs` `vmware_desktop` arm64 box could not be rebuilt because its installer kept stalling. It stays at 0.3.8 and still carries the CVEs the scan reports. NixOS 0.2.5 remains an asset of the v0.3.8 release; Trivy cannot scan it, so its scan status is `UNKNOWN`.

There have been ten releases from v0.3.0 (2026-11-01) to v0.3.9, mostly security rebuilds triggered by the daily CVE scan. Functional changes include the daily scan with automatic security issue sync (v0.3.2), standalone-binary scanning and extended readiness checks (v0.3.3), the `tools/release/` release tooling (v0.3.5), and the Ubuntu 26.04 AppArmor fix (v0.3.6). See [Release & Distribution](/en/docs/kube-ready-box-release) for per-release details.

HashiCorp is shutting down HCP Vagrant (Vagrant Cloud): new box/registry creation stopped on 2026-10-01, support ended on 2026-11-02, and all hosted boxes are deleted after 2026-12-31 ([announcement](https://developer.hashicorp.com/hcp/docs/vagrant/hcp-vagrant-eol)). Distribution therefore moved to GitHub Releases and GitHub Pages in v0.3.0, and the Ubuntu version line was reset from the Vagrant Cloud-only 1.1.0 to 0.3.x.

| Provider | AMD64 | ARM64 | Notes |
|---|---|---|---|
| VirtualBox | ✅ (Ubuntu) | template only* | AMD64 built and boot-verified on GitHub's x86 runners; *not shipped because VirtualBox SSH cannot be verified on the build host (local builds need VirtualBox 7.1+) |
| VMware Fusion | template only* | ✅ (Ubuntu, Rocky) | Apple Silicon supported; *AMD64 not shipped because the runners cannot run VMware (local builds still work) |
| libvirt / qemu | — | ✅ (NixOS) | via `vagrant-qemu` on Apple Silicon |

- Building from source requires Packer 1.10+ (CI pins 1.15.4); build timeouts are `ssh_timeout` 1h (2h for `vmware-arm64` and Rocky), with a 90-minute CI job timeout.

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [Box Overview](/oss/en/kube-ready-box/overview) | Goals and supported scope |
| Architecture | [System Architecture](/oss/en/kube-ready-box/architecture) | ISO → Packer → Box → release gate |
| Getting Started | [Vagrantfile Guide](/oss/en/kube-ready-box/getting-started) | Catalog URLs, provider and filesystem selection |
| Usage | [Usage](/oss/en/kube-ready-box/usage) | Provider settings and K8s post-install |
| Operations | [Builds & Releases](/oss/en/kube-ready-box/operations) | Packer, release tooling, GitHub Release/Pages distribution |
| Release | [Release & Distribution](/en/docs/kube-ready-box-release) | Release history, daily CVE scan, checklist |
| Verification | [Node Verification](/oss/en/kube-ready-box/verification) | Readiness checks and release validation |

## Project Relationship

```text
kube-ready-box
       ↓
local Kubernetes node baseline
       ├── Narwhal
       ├── Beluga
       └── other local K8s projects
```
