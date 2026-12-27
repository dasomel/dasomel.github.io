---
title: "Release & Distribution"
description: "GitHub Release + GitHub Pages catalog distribution, v0.3.x release history, daily CVE scan, and deployment checklist"
project: "Kube-Ready-Box"
order: 303
lastModified: 2026-12-28
---

# Release & Distribution

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

## Distribution Strategy

Kube-Ready-Box ships `.box` files as **GitHub Release assets** and the Vagrant catalog JSON on **GitHub Pages** (one JSON per box name under `https://dasomel.github.io/kube-ready-box/boxes/`). Vagrant treats an HTTP URL as a catalog only when it returns `application/json`, so the catalog lives on Pages and points at the Release assets. Boxes are split by filesystem (ext4, xfs), and the catalog names are `ubuntu-24.04-ext4`, `ubuntu-24.04-xfs`, `ubuntu-26.04-ext4`, `ubuntu-26.04-xfs`, `rocky-9-ext4`, `rocky-9-xfs`, and `nixos-kube-ready`. See [box-distribution.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/box-distribution.md) for details.

The latest release is [v0.3.10](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.10) (2026-12-27). The 10 Ubuntu 0.3.10 and Rocky 0.1.8 boxes are assets of this release, while the latest `nixos-kube-ready` 0.2.5 is still the v0.3.8 asset.

**The arm64 boot checks were not run for this release** (evidence `boot.status` = `UNKNOWN`). Boot evidence for the amd64 boxes is `build-amd64.yml` runs [52030609245](https://github.com/dasomel/kube-ready-box/actions/runs/52030609245) (24.04) and [51736360819](https://github.com/dasomel/kube-ready-box/actions/runs/51736360819) (26.04). Another VM on the same vmnet (narwhal `master-1`) was running, and `vagrant up` reached it instead of the new VM ([mistakes-log #36](https://github.com/dasomel/kube-ready-box/blob/main/docs/mistakes-log.md)).

| Box | Version | Provider | Arch | Kernel | Size |
|---|---|---|---|---|---|
| `ubuntu-24.04-ext4` / `-xfs` | 0.3.10 | vmware_desktop | arm64 | 6.8.0-163-generic | 1.53 / 1.56 GiB |
| `ubuntu-24.04-ext4` / `-xfs` | 0.3.10 | virtualbox | amd64 | 6.8.0-163-generic | 1.58 / 1.65 GiB |
| `ubuntu-26.04-ext4` / `-xfs` | 0.3.10 | vmware_desktop | arm64 | 7.0.0-56-generic | 1.74 / 1.98 GiB |
| `ubuntu-26.04-ext4` / `-xfs` | 0.3.10 | virtualbox | amd64 | 7.0.0-56-generic | 1.70 / 1.90 GiB |
| `rocky-9-ext4` / `-xfs` | 0.1.8 | vmware_desktop | arm64 | 5.14.0-741.38.1.el9_9 | 1.82 / 1.98 GiB |
| `nixos-kube-ready` | 0.2.5 | libvirt | arm64 | 6.18.66 | 0.97 GiB |

The Release also carries `BOX-SHA256SUMS` and a structured `v0.3.10-evidence.json`. Earlier versions stay assets of their own releases, and the catalogs still list them (Ubuntu 0.3.0–0.3.9, Rocky 0.1.1–0.1.7, and so on). There are no VMware amd64, VirtualBox arm64, or Rocky/NixOS amd64 boxes.

## v0.3.x Release History

Since v0.3.1 most releases are security rebuilds triggered by the daily CVE scan. Often no source change is needed: the build's `apt-get full-upgrade` / `dnf -y update` picks up the distro fixes.

| Release | Date | Boxes | Highlights |
|---|---|---|---|
| v0.3.0 | 2026-11-01 | Ubuntu 0.3.0, Rocky 0.1.1, NixOS 0.2.2 | moved distribution to GitHub Release + Pages, CVE rebuild |
| v0.3.1 | 2026-11-02 | Ubuntu 0.3.1 | removed the installer's kernel arguments from GRUB and the leftover installer kernel; VirtualBox amd64 boxes added on 2026-11-03 |
| v0.3.2 | 2026-11-08 | Ubuntu 0.3.2, Rocky 0.1.2 | `apt` CVE and Rocky kernel errata; introduced the daily Box CVE scan and security issue sync |
| v0.3.3 | 2026-11-10 | Ubuntu 0.3.3, Rocky 0.1.3 | `yq` v4.54.3 after standalone-binary scanning was added; extended readiness checks |
| v0.3.4 | 2026-11-16 | Ubuntu 0.3.4, NixOS 0.2.3 | glibc and perl MEDIUM fixes, NixOS kernel refresh |
| v0.3.5 | 2026-11-23 | Ubuntu 0.3.5, Rocky 0.1.4, NixOS 0.2.4 | rebuild of all boxes (Rocky Linux 9.9); introduced the `tools/release/` tooling |
| v0.3.6 | 2026-11-27 | Ubuntu 0.3.6 | fixed an Ubuntu 26.04 AppArmor setting that blocked signals inside containers |
| v0.3.7 | 2026-11-28 | Rocky 0.1.5, Ubuntu 26.04 0.3.7 | Rocky kernel HIGH and openssh, 26.04 `binutils` MEDIUM |
| v0.3.8 | 2026-12-08 | Ubuntu 0.3.8, Rocky 0.1.6, NixOS 0.2.5 | Rocky kernel CRITICAL/HIGH plus sqlite and git, Ubuntu MEDIUM backlog (rsync, sqlite, openssl, ...) and new kernels, NixOS kernel 6.18.66 |
| v0.3.9 | 2026-12-19 | Ubuntu 0.3.9, Rocky 0.1.7 | `yq` v4.55.1 (CVE-2026-97054), Ubuntu 24.04 shadow CVE-2026-150246, Rocky kernel, glibc, expat and dbus HIGH/CRITICAL; `ubuntu-26.04-xfs` arm64 added on 12-21 |
| v0.3.10 | 2026-12-27 | Ubuntu 0.3.10, Rocky 0.1.8 | Ubuntu kernels 6.8.0-163 (24.04) and 7.0.0-56 (26.04), Rocky grub2, samba/ldb/talloc, sqlite and shadow-utils HIGH; arm64 boot checks not run |

Dates follow the CHANGELOG (v0.3.9 was published on GitHub at 2026-12-18 UTC; for v0.3.10 both dates are 2026-12-27). For details see the [CHANGELOG](https://github.com/dasomel/kube-ready-box/blob/main/CHANGELOG.md) and [security-response.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/security-response.md).

## Vagrant Cloud Shutdown and Migration

HashiCorp is shutting down HCP Vagrant (Vagrant Cloud). New box/registry creation stopped on 2026-10-01, support ended on 2026-11-02, and all hosted boxes (including the existing `dasomel/*` ones) are deleted after 2026-12-31 ([announcement](https://developer.hashicorp.com/hcp/docs/vagrant/hcp-vagrant-eol)). The previous HCP Service Principal authentication and `vagrant cloud publish` upload pipeline are no longer used.

The Ubuntu version line was reset to 0.3.0. 1.1.0 was the last Vagrant Cloud-only upload, and Vagrant ranks 1.1.0 above 0.3.x, so existing users must first run `vagrant box remove dasomel/<box> --box-version 1.1.0`. The repository's `v1.1.0` tag (2026-07) belongs to that Vagrant Cloud era; the current release line is v0.3.x. Rocky and NixOS keep their own version lines.

```ruby
config.vm.box     = "dasomel/ubuntu-24.04-ext4"
config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"
```

## Deployment Pipeline

<Mermaid chart={`flowchart TB
  subgraph BUILD["Build (arm64 local · amd64 CI)"]
    BOX(["Box Artifact"])
    GATE["Candidate gate<br/>(Trivy scan + boot)"]
    SUM["BOX-SHA256SUMS<br/>+ evidence JSON"]
    BOX --> GATE --> SUM
  end

  subgraph DIST["Distribution"]
    REL["GitHub Release<br/>(.box assets)"]
    CAT["GitHub Pages<br/>(boxes/*.json catalog)"]
    REL --> CAT
  end

  subgraph SCAN["CVE Scan"]
    CVE["box-cve-scan.yml<br/>(daily)"]
    ISSUE["security issue sync"]
    CVE --> ISSUE
  end

  SUM --> REL
  CAT -->|"download + checksum"| CVE

  style BOX fill:#f9fafb,stroke:#d1d5db,color:#111
  style GATE fill:#f0fdf4,stroke:#059669,color:#111
  style SUM fill:#f0fdf4,stroke:#059669,color:#111
  style REL fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style CAT fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style CVE fill:#f0fdf4,stroke:#059669,color:#111
  style ISSUE fill:#f9fafb,stroke:#d1d5db,color:#111
  style BUILD fill:#fafafa,stroke:#d1d5db,color:#374151
  style DIST fill:#fff,stroke:#9ca3af,color:#111
  style SCAN fill:#fafafa,stroke:#d1d5db,color:#374151
`} />

## Daily CVE Scan

The `.github/workflows/box-cve-scan.yml` workflow runs daily (01:17 UTC), on demand and on pull requests, and:

- Downloads the boxes that the `site/boxes/*.json` catalogs point to and verifies their SHA-256.
- Extracts the dpkg/rpm package database from the disk and scans it with Trivy (distro-fixed CVEs only). It also scans allowlisted standalone binaries (`yq`, gVisor `runsc` and shim); a missing `yq` scan input is `UNKNOWN`.
- Fails the run on any fixable CRITICAL/HIGH, which is the rebuild signal. MEDIUM backlogs are cleared in the same rebuilds (v0.3.4, v0.3.7, v0.3.8).
- Syncs the result to a single `security` issue: opened or updated on FAIL/UNKNOWN, closed only when every box scans PASS.
- Reports the NixOS box as `UNKNOWN` because it has no dpkg/rpm database. `UNKNOWN` is never treated as healthy.

v0.3.10 was rebuilt because fixes the distros published on 2026-12-24 failed the Box CVE scan ([#150](https://github.com/dasomel/kube-ready-box/issues/150)). In the v0.3.10 evidence all 10 Ubuntu and Rocky images scanned PASS (0 fixable CRITICAL/HIGH); boot status is PASS for the 4 amd64 images and `UNKNOWN` for the 6 arm64 images. The post-release scan [52042260960](https://github.com/dasomel/kube-ready-box/actions/runs/52042260960) also passed on all 10. The scan exception list is empty.

## Deployment Checklist

### Pre-release
- [ ] amd64: run `build-amd64.yml` for 24.04 / 26.04 and pass build and boot test
- [ ] arm64: serial build with `tools/release/build-arm64.sh`
- [ ] Each box passes `tools/release/verify-candidate.sh` (scan PASS, arm64 boot PASS; check with `vmrun list` that no other VM is running first, and record `UNKNOWN` in the evidence if the boot check cannot be run)
- [ ] Generate `BOX-SHA256SUMS` and the evidence JSON with `tools/release/evidence.py`, commit it under `docs/releases/`
- [ ] Record the new version in CHANGELOG.md and `docs/security-response.md`
- [ ] Confirm the box version is higher than any published version (published versions are never overwritten)

### Post-release
- [ ] Confirm the draft Release asset digests match the local SHA-256, then publish
- [ ] Run `tools/box-catalog.py verify site/boxes` and merge the catalog PR (`pages.yml` deploys)
- [ ] Confirm `curl -sI <catalog URL>` returns `content-type: application/json`
- [ ] Test `vagrant box add <catalog URL>` and `vagrant up` from a clean machine
- [ ] Check the next `box-cve-scan` result (rebuild on CRITICAL/HIGH)
