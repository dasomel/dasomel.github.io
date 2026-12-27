---
title: Packer Builds & Releases
description: Packer builds with build.sh, tools/release release builds and candidate gate, GitHub Release/Pages distribution, and the daily CVE scan.
project: Kube-Ready-Box
path: kube-ready-box/operations
order: 1403
lastModified: 2026-12-28
---

# Packer Builds & Releases

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

The Packer box build and the GitHub Release/Pages distribution pipeline.

## Packer Build Commands

Builds run through `packer/build.sh`. Templates are one file per provider and architecture (`vmware-arm64.pkr.hcl`, `virtualbox-amd64.pkr.hcl`, `rocky-vmware-arm64.pkr.hcl`, and so on); the Ubuntu version and filesystem are options.

```bash
cd packer

# Install Packer plugins
./build.sh init

# Validate templates (includes the template consistency check)
./build.sh validate
./build.sh validate --version=26.04

# Ubuntu 24.04 (default) ARM64 VMware, ext4 / xfs
./build.sh vmware-arm64
./build.sh vmware-arm64 --fs=xfs

# Ubuntu 26.04
./build.sh vmware-arm64 --version=26.04 --fs=xfs

# VirtualBox AMD64 on an Intel/AMD host
./build.sh virtualbox-amd64 --version=26.04

# Rocky 9 (arm64 only)
./build.sh --os=rocky vmware-arm64 --fs=xfs
```

- Requirements: Packer 1.10+ (CI pins 1.15.4), VMware Fusion or VirtualBox 7.1+, 20 GB+ disk per box.
- Timeouts: `ssh_timeout` 1h (2h for `vmware-arm64` and the Rocky templates), CI job 90 minutes.
- `RESTRICT_BUILD_EGRESS=1` limits build-time egress to an allowlist of domains (unrestricted by default).
- The NixOS box is not built by Packer: the `nixos/` flake builds a disk image and `package-box.sh` wraps it.

## Release Build Flow

Release boxes are built and checked with the scripts in `tools/release/`. Published versions are never overwritten; a rebuild always gets a new version.

<Mermaid chart={`flowchart LR
  AMD["build-amd64.yml<br/>(GitHub x86 runner, VirtualBox)"] --> DIST["packer/dist/*.box"]
  ARM["tools/release/build-arm64.sh<br/>(local Apple Silicon, VMware)"] --> DIST
  DIST --> GATE["verify-candidate.sh<br/>(Trivy scan → boot)"]
  GATE --> EVI["evidence.py<br/>(BOX-SHA256SUMS + evidence JSON)"]
  EVI --> REL["GitHub Release asset"]
  REL --> CAT["box-catalog.py → site/boxes<br/>(deployed by pages.yml)"]`} />

1. **amd64**: dispatch `build-amd64.yml` for Ubuntu 24.04 and 26.04. It builds with VirtualBox on GitHub's x86 runners (`ubuntu-22.04`) and boot-tests with `vagrant up` on the same runner; only boxes that pass are taken as artifacts.
2. **arm64**: `tools/release/build-arm64.sh --ubuntu-version 0.3.10 --rocky-version 0.1.8` builds the targets one at a time, retries each target once, and skips targets already in `packer/dist`. Since v0.3.10, each Ubuntu 26.04 attempt is preceded by `wait-dhcp-lease.py`, which waits for a stale VMware DHCP lease of the previous build VM to expire; if it cannot wait that long, the target fails without a retry.
3. **Candidate gate**: `tools/release/verify-candidate.sh` runs a Trivy scan (only PASS passes) and a VMware Fusion boot check (guest check, `vagrant reload`) per box. For amd64 the boot evidence is the CI run from step 1. On main after the v0.3.10 tag, the boot check does not start while another VMware VM is running, and right after `vagrant up` it checks that the guest MAC equals the new VM's vmx MAC.
4. **Evidence**: `tools/release/evidence.py` writes `BOX-SHA256SUMS` and `v<version>-evidence.json` and refuses if any scan or boot is not PASS. The exception, added after the v0.3.10 tag, is `--boot-not-run <short>=<reason>`, which records the boot of that arm64 box as `UNKNOWN` (never counted as PASS); the 6 arm64 boxes of v0.3.10 are in that state. The evidence is committed under `docs/releases/`.
5. **Publish**: upload the `.box` files, `BOX-SHA256SUMS` and the evidence JSON to a draft Release, compare the uploaded asset digests with the local SHA-256, then publish. `tools/box-catalog.py` updates the `site/boxes/` catalogs; merging to main lets `pages.yml` deploy GitHub Pages.

For the Rust verifier `kube-ready-verifier`, `release-verifier.yml` attaches x86_64/aarch64 binaries and a separate `SHA256SUMS` on every `v*` tag. Script options, Packer variables, supply-chain guards and the workflow list are in the [Build & Release Tools Reference](/oss/en/kube-ready-box/tools-reference).

## Distribution and Daily CVE Scan

- `.box` files are GitHub Release assets; the Vagrant catalog JSON lives under `https://dasomel.github.io/kube-ready-box/boxes/`, one JSON per box name. A catalog checksum must be the SHA-256 of the exact file attached to the Release.
- The latest release is [v0.3.10](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.10) (2026-12-27), holding 10 boxes: Ubuntu 0.3.10 and Rocky 9 0.1.8 (arm64 boot checks not run). NixOS 0.2.5 remains a v0.3.8 asset. See [Release & Distribution](/oss/en/kube-ready-box/release) for the version history.
- `.github/workflows/box-cve-scan.yml` runs **daily** (01:17 UTC). It downloads the boxes the catalogs point to, checks their SHA-256, and runs Trivy on the package database extracted from the disk plus allowlisted standalone binaries (`yq`, gVisor components). A fixable CRITICAL/HIGH fails the run, which is the rebuild signal. Results are synced to a single `security` issue (opened or updated on FAIL/UNKNOWN, closed only when every box scans PASS).
- The Vagrant Cloud upload paths (`upload-boxes.sh`, `nixos/upload-nixos.sh`, `packer/scripts/upload-all.sh`) are deprecated, and the CI `Publish to Vagrant Cloud` jobs were removed on 2026-11-04.
