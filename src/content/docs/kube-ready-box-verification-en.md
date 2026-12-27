---
title: Node Verification
description: Checking node readiness with the built-in k8s-node-preflight, the verify_box.sh RFP profile, Node Readiness Attestation, and the evidence files inside the box.
project: Kube-Ready-Box
path: kube-ready-box/verification
order: 1404
lastModified: 2026-12-28
---

# Node Verification

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

How to verify right after boot that a Kube-Ready-Box node meets Kubernetes requirements. Results are `PASS`, `FAIL`, `UNKNOWN` (could not be established) or `SKIP` (not applicable); `UNKNOWN` is never treated as healthy.

## 1. Built-in Preflight (Ubuntu)

The Ubuntu boxes install `/usr/local/bin/k8s-node-preflight`, and the build-time result is kept in `/etc/vagrant-box/k8s-node-preflight-baseline.json`.

```bash
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight text"
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight json"   # schema: kube-ready-node-preflight/v1
```

| Check | Expected |
|---|---|
| `cgroup_v2` | `/sys/fs/cgroup/cgroup.controllers` exists |
| `swap` | swap disabled |
| `module_overlay`, `module_br_netfilter`, `module_iscsi_tcp` | loaded |
| `bpffs` | `/sys/fs/bpf` mounted |
| `sysctl_net_ipv4_ip_forward`, `sysctl_net_bridge_bridge-nf-call-iptables`, `...-ip6tables` | 1 |
| `sysctl_kernel_apparmor_restrict_unprivileged_unconfined` | 0 (PASS if the kernel has no such knob) |
| `root_filesystem` | ext4 or xfs |
| `chrony` | `chronyc tracking` works |
| `apparmor` | enabled |
| `auditd` | installed (disabled by default by design, counted as PASS) |
| `package_open-iscsi`, `package_cryptsetup`, `package_dmsetup` | installed |
| `containerd_runtime` / `containerd_systemdcgroup` | `UNKNOWN` without containerd (FAIL with `STRICT_RUNTIME=1`); after install, `SystemdCgroup = true` |
| `nofile` | at least 1048576 |

The box does not include containerd, so `containerd_runtime` reporting `UNKNOWN` on a freshly booted box is expected. After installing a runtime, run again with `STRICT_RUNTIME=1` to check `containerd_systemdcgroup` as well.

## 2. Manual Checks

```bash
# Kernel modules
lsmod | grep -E 'br_netfilter|overlay|iscsi_tcp'

# XFS boxes: root mounted with prjquota
findmnt -no FSTYPE,OPTIONS / | grep prjquota

# IP forwarding
sysctl net.ipv4.ip_forward  # Output: 1

# cgroup v2 and bpffs
stat -fc %T /sys/fs/cgroup   # Output: cgroup2fs
mountpoint /sys/fs/bpf

# First-boot disk expansion result
cat /etc/vagrant-box/growroot.json
df -h /
```

## 3. Host-Side Regression Check (verify_box.sh)

The repository's `test-vm/verify_box.sh` runs the preflight inside the Vagrant VM. With `--rfp-profile` it also records package prerequisites, air-gapped install readiness, swap/cgroup/sysctl/module/time/security/filesystem/runtime hardening, DNS, SBOM and manifest checks in a machine-readable report. The Ubuntu arm64 boot check of a release candidate passes only with failures=0 on this profile. The arm64 boot checks were not run for v0.3.10, however, so its evidence has `boot.status` = `UNKNOWN` for those boxes ([Release & Distribution](/oss/en/kube-ready-box/release)).

```bash
cd test-vm/vmware
export VAGRANT_BOX=dasomel/ubuntu-24.04-ext4   # default is test/ubuntu-24.04; vagrant box add the box first
vagrant up
bash ../verify_box.sh vmware_desktop --rfp-profile
```

`test-vm/matrix.sh` runs the same check per provider, from VM creation to destroy. The remaining options such as `--air-gapped`, `--strict-runtime` and `--narwhal-output`, and the environment variables, are listed in the [Build & Release Tools Reference](/oss/en/kube-ready-box/tools-reference#test-vm-harness).

## 4. Node Readiness Attestation

`tools/node-readiness-attest.sh` produces `kube-ready-readiness/v1` evidence independently of any Kubernetes install (default output `/etc/vagrant-box/node-readiness.json`). It covers cgroup v2, swap, kernel modules, sysctls, bpffs, containerd SystemdCgroup (searching `/etc/containerd` only), runc/ctr, CSI prerequisites, chrony, AppArmor/seccomp/auditd, conntrack/network, nofile, root filesystem, architecture and provider. `STRICT_READINESS=1` also fails on `UNKNOWN`. The output path can be changed with `READINESS_OUTPUT` and the provider label with `VAGRANT_PROVIDER` (or `PROVIDER`); `KUBERNETES_VERSION` and `CONTAINERD_VERSION` are recorded under `kubernetes_compatibility` and `runtime_compatibility` (judged `UNKNOWN`, since there is no matrix of installed components).

- `tools/node-readiness-manifest.sh [box-info] [readiness] [output]`: writes an immutable manifest binding the box info and readiness report digests (default output `/etc/vagrant-box/node-readiness-manifest.json`). The first argument defaults to `/etc/vagrant-box/manifest.json`, which every box ships (changed in v0.3.9 from `info.json`, which no build creates).
- `tools/node-readiness-drift.sh [baseline] [current]`: re-measures after provisioning, compares with the baseline and reports changed state as `DRIFT` (exits 2 if a fresh report cannot be produced)
- The validator reads only local `/proc`, `/sys` and systemd state and installs or queries nothing, so it can be replayed offline.

The per-area tools that share this contract (`network/`, `storage/`, `time/`, `security/`, `observability/`, `sandbox/`) and the Rust verifier `kube-ready-verifier preflight` each emit versioned JSON evidence as well. For their commands and environment variables see [Readiness Modules & Evidence Contracts](/oss/en/kube-ready-box/readiness-modules).

## 5. Evidence Files Inside the Box

| File | Content |
|---|---|
| `/etc/vagrant-box/info.txt` | box information and license notes |
| `/etc/vagrant-box/manifest.json`, `packages.txt`, `components.tsv` | package inventory and manifest (`sbom-spdx.json` and `sbom-cyclonedx.json` too when the SBOM generator is available at build time) |
| `/etc/vagrant-box/growroot.json` | first-boot root expansion result |
| `/etc/vagrant-box/identity-attestation.json` | first-boot machine-id/SSH host key regeneration record |
| `/etc/vagrant-box/k8s-node-preflight-baseline.json` | build-time preflight result |
| `/etc/vagrant-box/kernel-modules-firmware.tsv`, `inventory-SHA256SUMS` | kernel module/firmware list and SHA-256 of the inventory files |
| `/etc/vagrant-box/identity-security-report.json` (Ubuntu) | check of SSH host keys, cloud-init and installer credential traces on the final image after cleanup |
| `/etc/vagrant-box/license-report.json`, `license-packages.tsv` (Ubuntu) | license policy verdict and per-package licenses |
| `/etc/vagrant-box/sandbox-manifest.json` | only when built with `SANDBOX_PROFILE=1`; gVisor version and install details |

## Rocky and NixOS

The Rocky boxes do not include `k8s-node-preflight`. The repository's `rocky/preflight.sh` checks SELinux enforcing, firewalld/NetworkManager, cgroup v2, swap, kernel modules, sysctls, bpffs, chrony, CSI tools and filesystem under the same PASS/FAIL/UNKNOWN contract. NixOS uses `nixos/preflight.sh`; for NixOS 0.2.5 its result matches the 0.2.x baseline (`containerd_systemdcgroup` FAIL, `runtime_runc` and `time_sync` UNKNOWN).
