---
title: NixOS Box
description: What the declarative NixOS box (dasomel/nixos-kube-ready) contains, building and packaging with nixos/build.sh and package-box.sh, the hardened profile, offline builds and the AppArmor VM test.
project: Kube-Ready-Box
path: kube-ready-box/nixos
order: 1408
lastModified: 2026-12-21
---

# NixOS Box

> Based on Kube-Ready-Box v0.3.9 (released 2026-12-19) · checked 2026-12-21

`dasomel/nixos-kube-ready` (latest 0.2.5, libvirt/arm64) implements the same readiness contract as the Ubuntu and Rocky boxes through a declarative NixOS configuration (`nixos/configuration.nix`). 0.2.5 is an asset of the v0.3.8 release and was not rebuilt for v0.3.9. For usage see the NixOS section of the [Vagrantfile Guide](/oss/kube-ready-box/getting-started).

## What it contains

| Area | Setting |
|---|---|
| nixpkgs | flake input `nixos-26.05` (pinned in `flake.lock`), kernel 6.18.66 |
| Kernel modules | `overlay`, `br_netfilter`, `iscsi_tcp` |
| sysctl | The same bridge/forwarding, socket/TCP, memory, inotify, ARP and `nf_conntrack_max` values as Ubuntu's `02-os-tuning.sh` and `04-k8s-prereq.sh`, plus IPv6 off. Of the CIS network hardening only `rp_filter`, redirect blocking, `tcp_syncookies` and `icmp_echo_ignore_broadcasts` are included |
| swap | None (`swapDevices = []`) |
| bpffs | `bpf` filesystem mounted on `/sys/fs/bpf` |
| Network | DHCP, hostname `kube-ready-nixos`, NixOS firewall off (the CNI manages iptables/nftables) |
| Resource limits | PAM `nofile` 1048576, `nproc` 65535, `memlock` unlimited |
| LSM | AppArmor enabled, with `apparmor-profiles` |
| Runtime | `containerd` and `docker` (`docker_29`) enabled. A `/sbin/apparmor_parser` link is created so Docker applies its AppArmor profile |
| CSI | `openiscsi` service enabled |
| Account | `vagrant` (wheel, docker, containerd groups), Vagrant insecure public keys, passwordless sudo, OpenSSH root login and password authentication allowed |
| Packages | `kubectl`, `kubernetes-helm`, `cri-tools`, `iptables`, `ipset`, `ipvsadm`, `ebtables`, `socat`, `conntrack-tools`, `openiscsi`, `cryptsetup`, `lvm2`, `curl`, `wget`, `git`, `jq`, `htop`, `nettools`, `pciutils`, `usbutils` |

Unlike Ubuntu and Rocky, the container runtime and Kubernetes CLIs are already there. The default profile keeps the insecure key and password login for Vagrant and CI convenience, so build with the hardened profile below for anything exposed. `nixpkgs.config.allowUnsupportedSystem = true` exists only to get aarch64 evaluation through, so use the output only after a boot check.

## Build and packaging

nixos-generators produces only the disk image; `package-box.sh` packages the Vagrant box. On ARM64, nixos-generators cannot produce `vagrant-virtualbox` (needs i686 packages), `vagrant-libvirt` (no such format) or `qcow-efi` (needs KVM).

```bash
# 1. Disk image (raw-efi)
./nixos/build.sh raw

# 2. Package as a Vagrant box
./nixos/package-box.sh                     # libvirt box (default)
./nixos/package-box.sh -p vmware_desktop   # vmdk -> VMware box

# Extra: SPDX 2.3 SBOM (a separate file in dist/, not inside the box)
VERSION=0.2.5 ./nixos/build.sh sbom
```

| Command | Content |
|---|---|
| `build.sh raw` | `--format raw-efi` image. If the result is a directory, only the image file inside it is copied to `dist/` |
| `build.sh virtualbox` / `build.sh qemu` | `vagrant-virtualbox` / `vagrant-libvirt` formats (not possible on ARM64, see above) |
| `build.sh sbom` | SPDX SBOM from the NixOS system closure, with git commit, `VERSION` (default 0.1.0) and the `flake.lock` SHA-256 recorded as annotations |
| `build.sh validate` | Syntax check of `configuration.nix` (needs Nix) |
| `package-box.sh [-p libvirt\|vmware_desktop] [IMAGE_PATH]` | libvirt packs raw into a qcow2 box; vmware_desktop packs a vmdk into a vmx+vmdk box (needs `qemu-img`) |

File naming (`dasomel-nixos-kube-ready-<arch>-<provider>.box` and so on) is defined once in `nixos/box-common.sh` and shared by the three scripts. The libvirt box is used both by vagrant-libvirt on Linux and by vagrant-qemu on macOS (`box_format: "libvirt"`). The vmware_desktop box was boot-verified but is not distributed.

### Hosts without Nix

The repository README describes running `nixos-generators` inside a Docker container (`nixos/nix`). Pin the nixpkgs revision to the same value as `flake.lock`, and because the Docker Desktop VM has no `/dev/kvm`, declare `system-features = kvm ...` in nix.conf or the build will not start. The build then runs without acceleration and prints many `Invalid argument` errors, but building and booting were confirmed. Keeping the store with `-v nixcache:/nix` makes rebuilds much faster.

### Offline build

`nixos/offline-build.sh` requests no network access. The caller must first provide a Nix store/cache with the exact flake inputs; the script then runs `nix flake metadata --offline`, `nix flake check --offline` and `nix build --offline '.#packages.x86_64-linux.vagrant-virtualbox'`.

## Hardened profile

`nixos/hardened-profile.nix` is a production SSH/security overlay.

```bash
HARDENED=1 HARDENED_SSH_KEY="ssh-ed25519 AAAA..." ./nixos/build.sh raw
```

| Item | Default profile | Hardened profile |
|---|---|---|
| `PermitRootLogin` | yes | no |
| Password and keyboard-interactive auth | allowed | off |
| `vagrant` public keys | Vagrant insecure key | only keys from `kubeReady.hardenedAuthorizedKeys` |
| sudo | passwordless | requires a password if `kubeReady.hardenedPasswordHash` is set, otherwise stays passwordless |
| Marker | | `hardened` in `/etc/kube-ready/profile` |

An empty `hardenedAuthorizedKeys` would produce an image nobody can log in to, so a nix assertion rejects the build.

## Verification

- Inside the node, check with the repository's `nixos/preflight.sh` (`kube-ready-readiness/v1`). The result for the 0.2.5 box is in [Node Verification](/oss/kube-ready-box/verification).
- `nix flake check` evaluates `configuration` (nixosSystem) and, on x86_64, also runs the `apparmor-vm` test. That is a two-node NixOS VM test that needs KVM: the `enabled` node checks that AppArmor is active and the containerd profile is enforced, and the `disabled` node (`apparmor=0`) checks the deny case. GitHub Actions runs it in `nixos-apparmor-vm-test.yml` on related PRs.
- `box-cve-scan` cannot scan the NixOS box (no dpkg/rpm database) and reports it as `UNKNOWN`. Security updates are tracked by bumping the nixpkgs pin.
