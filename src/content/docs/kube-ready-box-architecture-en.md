---
title: System Architecture
description: Build architecture and product boundary from Ubuntu/Rocky installer ISOs and a declarative NixOS configuration to verified Kubernetes-ready Vagrant boxes.
project: Kube-Ready-Box
path: kube-ready-box/architecture
order: 1401
lastModified: 2026-12-28
---

# System Architecture

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

<Mermaid chart={`flowchart LR
  ISO["Ubuntu live-server ISO<br/>(autoinstall)"] --> PACKER["Packer Templates"]
  RISO["Rocky 9 minimal ISO<br/>(kickstart)"] --> PACKER
  PACKER --> MODULES["Provisioning Scripts<br/>(packer/scripts)"]
  MODULES --> BOX["Provider Vagrant Box"]
  NIX["NixOS flake<br/>(configuration.nix)"] --> NBOX["libvirt Box<br/>(package-box.sh)"]
  BOX --> GATE["Release Gate<br/>(CVE scan + boot test)"]
  NBOX --> GATE
  GATE --> DIST["GitHub Release + Pages Catalog"]
  DIST --> CONSUMER["Kubernetes Installer / Cluster Project"]`} />

The Kube Ready Box product boundary is a **verified OS image**. The Ubuntu and Rocky boxes do not bundle a container runtime, Kubernetes (kubeadm/kubelet/kubectl), or a CNI; the consuming cluster project installs them.

## Image Sources

| Family | Source | Method |
|---|---|---|
| Ubuntu 24.04 / 26.04 | Ubuntu live-server ISO (the 24.04.3 ISO for 24.04) | Subiquity autoinstall (`packer/http/autoinstall-ext4`, `autoinstall-xfs`), then `apt-get full-upgrade` during the build |
| Rocky Linux 9 | Rocky 9.8 minimal ISO (aarch64) | kickstart install, then `dnf -y update` brings it to 9.9 |
| NixOS | `nixos/` flake (pinned `nixos-26.05`) | nixos-generators builds a `raw-efi` disk image; `package-box.sh` wraps it as a libvirt box |

ISO URLs and checksums are pinned in `packer/plugins.pkr.hcl`. A rebuild picks up the distro security patches available at build time even without a source change; apart from v0.3.6 (an AppArmor fix), the recent releases (v0.3.5–v0.3.10) are CVE rebuilds, and v0.3.9 also bumps the pinned `yq` to v4.55.1.

## Provisioning Order (Ubuntu)

The Packer templates (for example `vmware-arm64.pkr.hcl`) run these scripts in order:

| Stage | Scripts | Role |
|---|---|---|
| Setup | `00-egress-restrict.sh`, `00-vagrant-setup.sh` | optional build egress allowlist (only with `RESTRICT_BUILD_EGRESS=1`), Vagrant user/key |
| OS contract | `01-base.sh` to `06-nic-tuning.sh`, `ubuntu-tuning.sh` | package upgrade, sysctl/limits, tools, K8s prerequisites, disk and NIC tuning |
| Build-time checks | `07-check-tuning.sh`, `08-security-check.sh` | verify tuning and security settings |
| Evidence | `license-info.sh`, `generate-sbom.sh`, `09-k8s-node-preflight.sh` | `/etc/vagrant-box/info.txt`, package inventory (SPDX/CycloneDX SBOM only when Trivy is in the guest), install `k8s-node-preflight` and record its baseline |
| Optional | `10-sandbox-runtime.sh` | installs gVisor (runsc) only with `SANDBOX_PROFILE=1` (off by default) |
| First-boot setup | `98-first-boot-identity.sh` | installs `kube-ready-first-boot.service` (regenerates machine-id and SSH host keys on first boot, writes identity evidence) |
| Finish | `99-cleanup.sh`, `100-image-security-evidence.sh` | clean up, then write identity/license evidence from the final image state |

The Rocky templates follow the same structure with the `-rocky` scripts plus `09-kernel-prune-rocky.sh`, and do not run `07-check-tuning.sh`, `09-k8s-node-preflight.sh` or `100-image-security-evidence.sh`. The values each step sets are in the [OS Tuning Reference](/oss/en/kube-ready-box/os-tuning).

## Repository Layers

| Layer | Location | Responsibility |
|---|---|---|
| Image definition | `packer/`, `nixos/` | OS release, AMD64/ARM64, VirtualBox/VMware/libvirt, and ext4/XFS matrix |
| OS contract | `packer/scripts/`, `etc/` | kernel modules, sysctl, limits, packages, first-boot disk expansion |
| Capability modules | `network/`, `storage/`, `security/`, `time/`, `observability/`, `sandbox/` | focused readiness checks and evidence |
| Validation | `test-vm/`, `tools/`, `rust/kube-ready-verifier/`, `rocky/`, `nixos/` | provider boot tests, preflight, machine-readable evidence |
| Release | `tools/release/`, `site/boxes/`, `docs/releases/`, GitHub Actions | candidate gate, catalogs, per-release evidence JSON, daily CVE scan |

## First Boot

- `kube-ready-growroot.service` grows the 16 GiB root LV to the whole disk (1 TB thin disk) and records the result in `/etc/vagrant-box/growroot.json`. There is no `/swap.img`.
- machine-id and SSH host keys are regenerated and `/etc/vagrant-box/identity-attestation.json` is written. Secure Boot/TPM are reported as capabilities, not required.

## Invariants

- Kubernetes-ready is distinct from Kubernetes-preinstalled.
- ext4 and XFS remain separate artifacts because their behavior differs.
- AMD64 and ARM64 follow one OS contract with documented provider exceptions.
- Every published provider artifact must have matching validation evidence.
- Template validation does not replace real VM runtime evidence. Anything not established is `UNKNOWN` and never counted as PASS.
