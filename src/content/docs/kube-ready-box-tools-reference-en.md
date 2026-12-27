---
title: Build & Release Tools Reference
description: Makefile targets, packer/build.sh options and Packer variables, release/CVE-scan/catalog tools, supply-chain guards, the test-vm harness and the GitHub Actions workflows.
project: Kube-Ready-Box
path: kube-ready-box/tools-reference
order: 1406
lastModified: 2026-12-28
---

# Build & Release Tools Reference

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

This page collects the user- and operator-facing commands in the repository. The build and release flow itself is in [Packer Builds & Releases](/oss/en/kube-ready-box/operations), and the node-side validators are in [Readiness Modules & Evidence Contracts](/oss/en/kube-ready-box/readiness-modules).

## Makefile targets

Thin wrappers that give the existing tools the portfolio's common target names.

| Target | What it does |
|---|---|
| `make help` | List targets |
| `make fmt` | `packer fmt -check -diff` |
| `make lint` | shellcheck (`--severity=warning`), `bash -n`, `template-consistency-check`, `host-mutation-guard` and their tests, actionlint (when installed) |
| `make test` | Rust verifier `cargo check/test/build --locked --offline` plus its CLI contract test, a `kube-ready-contracts.sh` JSON smoke run, and the `tools/tests/*` regression tests. `sbom-license-gate-root-test` runs only when `dpkg-query` exists |
| `make security` | `unpinned-input-guard.sh` and its test. With `ROOT=<extracted image root>` it also runs `image-identity-security-check.sh` |
| `make license` | `sbom-license-gate.sh` against `ROOT` (default: the running system) |
| `make sbom` | Prints guidance only. `generate-sbom.sh` writes the package inventory and manifest inside the guest during the build (SPDX/CycloneDX SBOM only when Trivy is in the guest). |
| `make build` / `make package` | `packer/build.sh all` with `UBUNTU_VERSION` (default 24.04) and `FILESYSTEM` (default ext4) |
| `make e2e` | `test-vm/matrix.sh` |
| `make clean` | `packer/build.sh clean` (removes `*.box`, `output-*/`, `packer_cache/`) |
| `make release VERSION=... ACTION=init\|promote\|rollback\|verify` | `tools/release-promote.sh` (the Makefile's `VERSION` default is 0.2.3) |
| `make research-check` | `scripts/research/check-research-evidence.py` |

## packer/build.sh

| Command | Behavior |
|---|---|
| `init` | `packer init .` (install plugins) |
| `validate` | `packer validate -var ubuntu_version=...`, then `tools/template-consistency-check.sh` |
| `virtualbox-amd64`, `virtualbox-arm64`, `vmware-amd64`, `vmware-arm64` | Build that one combination |
| `virtualbox`, `vmware` | Build amd64 and arm64 of that provider in parallel |
| `all` | Build the two combinations the host architecture can run, in parallel (arm64 host: VMware and VirtualBox arm64; x86 host: both amd64) |
| `clean` | Remove `*.box`, `output-*/`, `packer_cache/` |

| Option / environment variable | Values |
|---|---|
| `--fs=` / `--filesystem=` | `ext4` (default) or `xfs` |
| `--version=` or `UBUNTU_VERSION` | `24.04` (default) or `26.04` |
| `--os=` | `ubuntu` (default) or `rocky`; Rocky has arm64 targets only |
| `ROCKY_VERSION` | Default `9`; Packer variable validation rejects anything else. |

- Requesting an amd64 target on Apple Silicon exits immediately. VirtualBox arm64 below 7.2.6 prints a warning and asks whether to continue; VMware arm64 exits if Fusion is not installed.
- Logs go to `packer/logs/build-<provider>-<arch>-<fs>-<timestamp>.log`.
- Each build passes provenance as `PKR_VAR_commit_sha` (git HEAD), `PKR_VAR_build_id` (`GITHUB_RUN_ID` or `local`, plus a timestamp), `PKR_VAR_workflow_run` (Actions run URL or `local`) and `PKR_VAR_box_version` (`git describe`), which end up in `manifest.json` and `info.txt`.

### Packer variables (`packer/plugins.pkr.hcl`)

| Variable | Default | Notes |
|---|---|---|
| `ubuntu_version` | `24.04` | Only `24.04` and `26.04` allowed |
| `filesystem` | `ext4` | Only `ext4` and `xfs` allowed |
| `rocky_version` | `9` | Only `9` allowed (10 not implemented) |
| `cpus` / `memory` | 2 / 2048 | Build VM resources. `vmware-arm64` and the Rocky templates hardcode 4096 MB of memory |
| `disk_size` | 1000000 | In MB, thin-provisioned |
| `headless` | true | `vmware-arm64` and the Rocky VMware template hardcode `false` |
| `ssh_username` / `ssh_password` | `vagrant` / `vagrant` | Build account |
| `sandbox_profile` | `0` | `1` makes `10-sandbox-runtime.sh` install gVisor |
| `gvisor_release` | `latest` | Passed to `10-sandbox-runtime.sh` as `GVISOR_RELEASE` |
| `restrict_build_egress` | `0` | `1` makes `00-egress-restrict.sh` restrict build egress |
| `commit_sha`, `build_id`, `workflow_run`, `box_version` | `unknown`, `local`, `local`, `0.2.3` | Provenance (normally overridden by `build.sh` via `PKR_VAR_*`) |

`build.sh` has no sandbox or egress option, so pass them as environment variables such as `PKR_VAR_sandbox_profile=1`. `10-sandbox-runtime.sh` pins x86_64 and aarch64 SHA-256 values for gVisor `20261123.2` (the script default) and the rollback target `20261026.0`, and stops before installing any other release unless `GVISOR_SHA256` is set. The Packer variable `gvisor_release` defaults to `latest` and is passed to the script as is, so a sandbox build also needs `PKR_VAR_gvisor_release=20261123.2` (`latest` has no pinned hash).

Plugins are pinned to exact versions: `virtualbox = 1.1.3`, `vmware = 2.1.4`, `vagrant = 1.1.7`. The CI helper `tools/packer-init.sh` falls back, when `packer init` fails (VMware plugin download returning 504), to fetching the same version with `gh release download`, checking its SHA256SUMS and installing it (Linux x86_64 only).

### Build egress restriction

With `RESTRICT_BUILD_EGRESS=1` (Packer variable `restrict_build_egress=1`), outbound traffic during provisioning is limited to allowed domains through an ipset/iptables chain `KUBE_READY_EGRESS` and dnsmasq. The allowlist covers the Ubuntu/Rocky mirrors, GitHub (`github.com`, `api.github.com`, `objects.githubusercontent.com` and others), `storage.googleapis.com` and the NTP servers. `99-cleanup.sh` restores the chain, ipset, dnsmasq and `resolv.conf`. It is off by default because there is no end-to-end verification yet against a full Packer VM build.

## Release tools (`tools/release/`)

| Command | Options | Notes |
|---|---|---|
| `build-arm64.sh` | `--ubuntu-version X.Y.Z`, `--rocky-version X.Y.Z`, `--only '<os> <os-version> <fs>'`, `--dry-run` | Serial builds, one retry per target, targets already in `packer/dist` skipped. Logs in `packer/logs/release-*-try<N>.out`. Exit code is the number of failed targets (usage error 64) |
| `verify-candidate.sh <box>` | `--stage scan\|boot\|all`, `--evidence-dir DIR`, `--dry-run` | File name must be `<short>-<provider>-<arch>-<version>.box`. With `all`, boot is skipped unless scan is PASS. Boot runs locally for `vmware_desktop`/arm64 only. Exit 0 pass, 1 FAIL, 2 UNKNOWN/usage, 3 no stage ran. On main after the v0.3.10 tag, boot is refused if another VMware VM is running or the guest MAC is not the new VM's |
| `setup-scan-vm.sh` | `--dry-run`, `SCAN_LIMA` (default `krbscan`) | Creates the Lima scan VM on macOS (vz, 2 CPU, 4 GiB, 40 GiB). Trivy is installed only when it matches the version and SHA-256 pinned in `box-cve-scan.yml` |
| `evidence.py` | `--release`, `--source-commit`, `--trigger` (required), `--dist`, `--evidence-dir`, `--out-dir`, `--ci-run SHORT=RUN_ID`, `--expect-version FAMILY=VER`, `--extra-image JSON`, `--observed-at`, `--boot-not-run SHORT=REASON` (after the v0.3.10 tag) | Writes `BOX-SHA256SUMS` and the evidence JSON; an arm64 box named by `--boot-not-run` gets boot `UNKNOWN` |
| `wait-dhcp-lease.py` | `--leases`, `--mac`, `--packer-log`, `--max-wait` (default 2100 s), `--grace`, `--check` | Waits for the VMware DHCP lease of the previous build VM to expire (run by `build-arm64.sh` before Ubuntu 26.04 attempts). Exit 0 pass, 1 max-wait exceeded, 3 active lease with `--check`, 64 usage |

## Catalog and CVE scan tools

| Command | Usage |
|---|---|
| `tools/box-catalog.py add` | `--catalog`, `--name`, `--version`, `--provider`, `--arch`, `--url`, `--box` (required), `--description`, `--replace`. Fails without `--replace` when the same version+provider+arch already has a different checksum |
| `tools/box-catalog.py verify DIR` | `--box-dir` checks local `.box` files against the checksums |
| `tools/box-cve-scan.sh <catalog.json> <work-dir>` | Downloads the catalog's latest version, checks its checksum and scans it with Trivy. Environment: `BOX_FILE` (use a local box), `FAIL_ON` (default `CRITICAL,HIGH`), `TRIVY`, `PROVIDER`/`ARCH`. Writes `trivy.json`, `summary.json`. Exit 0 PASS, 1 FAIL, 2 UNKNOWN |
| `sudo tools/box-pkgdb-extract.sh <disk-image> <out-dir>` | Mounts a vmdk/qcow2/raw disk read-only and copies out only os-release, dpkg status, rpmdb, the box manifest and allowlisted standalone binaries. Refuses a non-empty output dir; one extraction per host at a time (lock) |
| `tools/box-cve-report.py <summaries-dir> <expected-count> <run-url>` | Builds the issue body from per-box `summary.json` files. Exit 0 all PASS, 1 FAIL/UNKNOWN/missing, 2 usage, 3 internal error |

Accepted exceptions can live only in `tools/box-cve-scan.trivyignore.yaml` and cannot be changed through environment variables. Entries are scoped to binary paths and stop suppressing once `expired_at` passes. The list is empty at v0.3.10.

## release-promote state machine

`tools/release-promote.sh` (`VERSION=vX.Y.Z tools/release-promote.sh <init|promote|rollback|verify>`) is a separate tool that keeps immutable release state under `release-evidence/<VERSION>/`. The v0.3.x GitHub Release flow uses `tools/release/`.

<Mermaid chart={`flowchart LR
  C["candidate"] -->|"promote: 5 evidence files"| S["staging"]
  S -->|"promote: + full matrix PASS"| P["production"]
  C -.->|"rollback"| R["rolled_back"]
  S -.->|"rollback"| R
  P -.->|"rollback"| R`} />

| Subcommand | Behavior |
|---|---|
| `init` | Writes `release-state.env` (stage=candidate) and `required-matrix.txt`. The matrix comes from `PROVIDER_MATRIX` (default: virtualbox/vmware × amd64/arm64 × ext4/xfs, 8 targets) |
| `promote` | Advances one stage. The 5 evidence files (`verification.json`, `SHA256SUMS`, `sbom.json`, `security-report.json`, `license-report.json`) must exist and be valid, and `status` in `security-report` and `license-report` must be PASS (`ALLOW_UNKNOWN_EVIDENCE=1` lets UNKNOWN through). Going to production also requires every matrix target to be PASS in `verification.json` `cases` |
| `rollback` | Rolls back to `PREVIOUS_VERSION` (a version that reached staging or production). `ROLLBACK_REASON` (default `operator-requested`). Writes `release-evidence/rollback/rollback-pin.env` and `history.tsv`; the current version becomes `rolled_back` |
| `verify` | Re-checks the state file, version, stage, matrix and evidence |

With `RUN_RUST_VERIFIER=1`, `kube-ready-verifier verify-evidence` cross-checks the same evidence and any disagreement fails. Stage transitions accumulate in `promotion-log.tsv`.

## Supply-chain and image guards

| Tool | What it does |
|---|---|
| `tools/unpinned-input-guard.sh` | Fails when curl/wget in shell scripts point at a branch HEAD (`/master/`, `/main/`, `/HEAD/`) or `/releases/latest`, or when a Packer plugin version constraint is open. An `unpinned-guard:allow` marker on the same line exempts it |
| `tools/host-mutation-guard.sh` | Statically finds commands in shipped sources that change firewall or LSM state (`iptables`, `nft`, `ufw`, `firewall-cmd`, `setenforce`, `aa-disable`, `systemctl stop/disable apparmor` and others) and NixOS `security.apparmor.enable`/`networking.firewall.enable = false`, and fails. Read-only invocations are allowed; `.github/workflows` is not scanned |
| `tools/image-identity-security-check.sh <root>` | Checks an extracted image root for SSH host private keys, cloud-init instance state and credential traces in installer user-data, without printing values. Refuses `/` unless `ALLOW_HOST_ROOT=1` |
| `tools/sbom-license-gate.sh` | Judges dpkg package licenses against `etc/license-policy.conf` (allowlist, `DENY_LICENSES`, `DENY_PACKAGES`) and `etc/license-exceptions.tsv`, writing `license-report.json`. When `ROOT` is not `/` it reads that image's dpkg admindir. Environment: `EVIDENCE_DIR`, `POLICY_FILE`, `EXCEPTIONS_FILE`, `OUTPUT` |
| `tools/sbom-upgrade-diff.py OLD NEW` | Compares the package inventories of two releases (SPDX/CycloneDX JSON or a text list). `--markdown` prints a table, JSON by default. Input errors exit 2 |
| `tools/template-consistency-check.sh` | Fails when templates of the same OS family (Ubuntu/Rocky) differ in provisioner script order, catching omissions `packer validate` cannot see |
| `tools/airgap-bundle.sh prepare\|verify\|list` | `UBUNTU_VERSION`, `ARCH`, `BUNDLE_ROOT` (default `build-inputs`). `prepare` downloads the pinned ISO (checked against upstream SHA256SUMS), apt packages and the Ubuntu archive keyring, then writes `manifest.env` and `SHA256SUMS`. `verify` checks integrity offline only |

## test-vm harness

| Command | Options |
|---|---|
| `bash test-vm/verify_box.sh <provider>` | `--rfp-profile`, `--air-gapped` (includes the RFP profile and checks offline installability), `--strict-runtime`, `--narwhal-output FILE` (save the RFP report to a file). The same can be set with `RFP_PROFILE`, `AIR_GAPPED`, `STRICT_RUNTIME`, `NARWHAL_OUTPUT` |
| `bash test-vm/matrix.sh` | `MATRIX='provider\|box,...'` (or `PROVIDER`, `BOX`), `STRICT_RUNTIME` (default 0), `RFP_PROFILE` (default 1), `OUTPUT` (default `matrix-evidence.json`, schema `kube-ready-vm-matrix/v1`) |
| `test-vm/lima/prepare-image.sh <box> <qcow2>` → `test-vm/lima/run.sh <qcow2>` | PoC that converts an Ubuntu arm64 box to qcow2 and runs box checks and a single-node kubeadm cluster on lima (vz). `LIMA_NAME`, `LIMA_CPUS` (4), `LIMA_MEMORY` (6GiB), `LIMA_DISK` (1000GiB), `POD_CIDR`, `KEEP=1` |

The Lima path is a PoC; the only distribution format is the Vagrant box. A 2026-11-08 run with a 26.04 box got through kubeadm init, Flannel and Service DNS.

## GitHub Actions workflows

| Workflow | Trigger | Content |
|---|---|---|
| `validate.yml` | PR, push to main | packer fmt/validate, shellcheck, supply-chain guards and negative tests, Rust verifier, contract syntax, licenses, readiness negative tests |
| `build-amd64.yml` | Manual (`ubuntu_version`, `filesystem`=ext4/xfs/both) | VirtualBox build and boot test on the `ubuntu-22.04` runner |
| `build-arm64.yml` | Manual (`ubuntu_version`, `provider`=vmware/virtualbox/both, `filesystem`) | Self-hosted macOS ARM64 runner |
| `build-nixos.yml` | Manual (`format`=vagrant-virtualbox/vagrant-libvirt/raw-efi) | NixOS image build |
| `box-cve-scan.yml` | Daily 01:17 UTC, manual, PRs touching it | CVE scan of the catalog boxes and `security` issue sync. NixOS is reported UNKNOWN by the `not-covered` job |
| `pages.yml` | Push to main (catalog changes), manual | GitHub Pages deploy |
| `release-verifier.yml` | `v*` tags, manual | Publishes `kube-ready-verifier` x86_64/aarch64 binaries and `SHA256SUMS` |
| `nixos-apparmor-vm-test.yml` | Related PRs, manual | NixOS AppArmor VM test |
| `sandbox-enforcement-evidence.yml` | Related PRs, push to main | Sandbox evidence contract test |
| `agent-contract.yml`, `research-evidence.yml`, `research-evidence-backfill.yml` (Mondays 00:17 UTC), `publish-project-status.yml`, `publish-openforge-status.yml`, `cleanup-merged-branch.yml` | Various | Agent contract checks, research evidence recording/backfill, portfolio status publishing, merged-branch cleanup |
