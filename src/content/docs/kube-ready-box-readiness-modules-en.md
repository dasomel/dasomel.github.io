---
title: Readiness Modules & Evidence Contracts
description: Commands, environment variables and evidence schemas of the per-area readiness validators (network, storage, time, security, observability, sandbox), the kube-ready-contracts aggregator and the kube-ready-verifier Rust CLI.
project: Kube-Ready-Box
path: kube-ready-box/readiness-modules
order: 1407
lastModified: 2026-12-27
---

# Readiness Modules & Evidence Contracts

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-27

Besides `k8s-node-preflight` and `node-readiness-attest.sh` from [Node Verification](/oss/en/kube-ready-box/verification), the repository has separate validators per area. They all run inside the node, read only `/proc`, `/sys`, systemd and the package database, and print one line of versioned JSON to stdout. These scripts are not inside the box, so copy the repository to the node and run them from there.

## Common status rules

| Status | Meaning |
|---|---|
| `PASS` | Checked and the requirement holds |
| `FAIL` | Checked and the requirement is violated |
| `UNKNOWN` | Could not be checked; never counted as healthy |
| `SKIP` | Not applicable to this node (for example SELinux items on an AppArmor host) |

A document's `status` is `FAIL` if any check failed and `PASS` otherwise, and it records the `failures` and `unknowns` counts. A script exits 0 only when `status` is PASS. The observability profile is the exception: its `status` is `PASS` or `UNKNOWN`, it records no `failures`/`unknowns` counts, and it exits 0 even on `UNKNOWN`.

## Per-area validators

| Script | Schema | Main checks | Environment |
|---|---|---|---|
| `network/node-network-readiness.sh` | `kube-ready-network/v1` | `ip_forward`, IPv6 `forwarding`, `bridge_nf`, `firewall_backend`/`firewall_provider`/`firewall_state`/`firewall_rules`, `egress_chain_removed` (FAIL if the build-time `KUBE_READY_EGRESS` chain is still there), `iptables_backend`, `conntrack`, `conntrack_pressure` (FAIL above 80%), interface MTU, `dns_resolver`, `routing`, `dual_stack`, `cni_overlay_mtu`, `kube_proxy_nftables`, `kube_proxy_ipvs` | `CNI_OVERLAY_MTU`, `CNI_OVERLAY_OVERHEAD` (default 50) |
| `storage/node-storage-readiness.sh` | `kube-ready-storage/v1` | `root_filesystem`, `lsblk`/`findmnt`/`blkid` tools, `iscsiadm`/`mount.nfs`/`cryptsetup`/`dmsetup`/`lvm` backends, `mount_propagation`, `capacity_threshold` (disk or inode use above 90% is FAIL), `growroot_evidence`, `lvm_monitor`, `storage_modules`, `quota_capability`, `mac_backend`, `expansion_test` | `STORAGE_TEST_DEVICE` |
| `time/node-time-readiness.sh` | `kube-ready-time/v1` | `chrony_installed`, `synchronized`, `offset`, `offset_budget`, `source_freshness`, `sources`, `clocksource`, `ptp` (unsupported is UNKNOWN), `timedatectl_sync`, `cert_clock_sanity` | `TIME_READINESS_MAX_OFFSET_SECONDS` (1.0), `TIME_READINESS_MAX_SOURCE_AGE_SECONDS` (3600), `TIME_READINESS_CERT_PATHS`, `TIME_READINESS_NOW` |
| `security/workload-security-check.sh` | `kube-ready-security/v1` | `apparmor`/`selinux`, `mac_backend`, `apparmor_profiles`, `selinux_policy`, `selinux_relabel`, `seccomp`, `seccomp_filter`, `lsm_stack`, `runtime_probe`, `runtime_version`, `privileged_workload` | `WORKLOAD_PRIVILEGED` (1 makes it FAIL) |
| `observability/node-diagnostic-profile.sh` | `kube-ready-observability/v1` | CPU, memory, disk, inodes, network interfaces and I/O, conntrack, architecture, diagnostic tool versions (read from dpkg) | `DIAGNOSTIC_DURATION_SECONDS` (default 10, 0–300), `DIAGNOSTIC_MAX_BYTES` (default 10 MiB), `DIAGNOSTIC_OUTPUT` (default `/tmp/kube-ready-diagnostics.json`) |
| `rocky/preflight.sh` | `kube-ready-readiness/v1` | SELinux enforcing and config consistency, firewalld, NetworkManager, `iptables_backend`, cgroup v2, swap, modules (including `dm_mod` and conntrack), sysctl, bpffs, chrony, `iscsid_active`, CSI tools, filesystem, Rocky 10 x86_64-v3 | |
| `nixos/preflight.sh` | `kube-ready-readiness/v1` | cgroup v2, swap, modules, sysctl, bpffs, containerd SystemdCgroup, runtime, AppArmor, seccomp, nofile, time sync, SSH, filesystem | `VAGRANT_PROVIDER` or `PROVIDER` |

Per-area details:

- **network**: `cni_overlay_mtu` is PASS when `CNI_OVERLAY_MTU + CNI_OVERLAY_OVERHEAD` fits in the default-route interface MTU, and `UNKNOWN not-requested` when no value is given. The overhead of 50 assumes VXLAN over IPv4; set it yourself for Geneve (50), IPIP (20) or WireGuard (60). The two kube-proxy items report capability only and never FAIL.
- **storage**: an installed tool is not taken as proof of CSI mount, reconnect or expansion. Even with a block device in `STORAGE_TEST_DEVICE`, the expansion test is `UNKNOWN` (a live test is required); a path that is not a block device is FAIL. `growroot_evidence` is PASS only when `growroot.json` says PASS explicitly.
- **time**: chrony being installed is kept apart from actually being synchronized. `cert_clock_sanity` uses `openssl` to check that the current time lies within the first certificate of each file in `/etc/kubernetes/pki/*.crt` and `/var/lib/kubelet/pki/*.crt` (default). Expired or not-yet-valid is FAIL; no certificate or an unparseable one is UNKNOWN.
- **security**: the AppArmor family (Ubuntu, Debian, NixOS) or SELinux family (Rocky, RHEL, Alma, Fedora, CentOS) is chosen from `ID` and `ID_LIKE` in `/etc/os-release`. A disabled native LSM, or SELinux in Permissive/Disabled, is always FAIL. `selinux_relabel` checks that the mounts holding `/var/lib/kubelet` and `/var/lib/containerd` carry `seclabel`, and is SKIP on AppArmor hosts. `lsm_stack` reports `/sys/kernel/security/lsm` as is and never FAILs.
- **observability**: an optional profile. It does not enable resident agents, packet capture or eBPF tracing, and it keeps no raw command output (`raw_output: "excluded-by-default"`). A duration of 301 seconds or more is rejected with exit 2 before collecting, and evidence larger than the size bound is refused rather than truncated. If none of the core collectors could measure anything, `status` is UNKNOWN.

## Aggregator: kube-ready-contracts.sh

`tools/kube-ready-contracts.sh` runs the validators above in turn, takes the last JSON line of each report and combines them into one `kube-ready-contracts/v1` document. The default output is `/etc/vagrant-box/kube-ready-contracts.json` (change it with `CONTRACT_OUTPUT`).

| Environment variable | Effect |
|---|---|
| default run | readiness (`node-readiness-attest.sh`), network, storage, time, security |
| `RUN_ROCKY_PROFILE=1` / `RUN_NIXOS_PROFILE=1` | Add the Rocky / NixOS preflight |
| `RUN_OBSERVABILITY_PROFILE=1` | Add the observability profile (`DIAGNOSTIC_DURATION_SECONDS` defaults to 1 here) |
| `RUN_LICENSE_GATE=1` | Add `sbom-license-gate.sh` |
| `RUN_RUST_VERIFIER=1` | Add `kube-ready-verifier preflight` (path via `KUBE_READY_VERIFIER_BIN`) |
| `KUBE_READY_EXECUTION_TARGET` | Declares the execution target; `smolvm` records `full_image_conformance` as false |
| `ALLOW_MISSING_EVIDENCE=1` | Exit 0 even if some report produced no parseable evidence |

The document holds `reports` (name, exit code, evidence), `evidence_missing`, `offline: true` and `execution_context` (kernel, `systemd-detect-virt` output, declared target). `full_image_conformance` can never be true; outside smolvm it is `UNKNOWN`. A report with `status=FAIL` does not fail the aggregator; only a report that produced no evidence at all does.

## Rust verifier: kube-ready-verifier

An optional Rust CLI (crate version 0.1.0) that uses only the standard library. It installs no packages, and the artifact verification path opens no network connections.

```text
kube-ready-verifier preflight [--strict-runtime] [--require-sandbox=gvisor|kata]
kube-ready-verifier verify-sha256 SHA256SUMS
kube-ready-verifier verify-evidence RELEASE_DIR
```

| Command | Content |
|---|---|
| `preflight` | Checks the node baseline (cgroup v2, swap, modules, sysctl, bpffs, nofile, filesystem), runtime (containerd SystemdCgroup, runc; strict with `--strict-runtime`), AppArmor, seccomp, auditd, time sync, sandbox (`--require-sandbox` requires runsc or Kata) and architecture/provider, then prints a `node-preflight` document in `kube-ready-evidence/v1`. Exits 1 if anything FAILs |
| `verify-sha256` | Verifies a checksum list (any malformed line is a FAIL) |
| `verify-evidence` | An independent cross-check that structurally validates the 5 evidence files `release-promote.sh` requires, using the same rules (CRLF in `SHA256SUMS` is rejected). No signature or provenance verification |

Usage errors exit 2. Each `v*` tag release carries binaries for `x86_64-unknown-linux-gnu` and `aarch64-unknown-linux-gnu` with a `SHA256SUMS` file; check them with `sha256sum -c SHA256SUMS --ignore-missing` before running. No Cosign/GPG signatures are published, so the checksum proves integrity only. From source, `rust/kube-ready-verifier/verify.sh` runs `cargo build --release --offline` and then the binary. `tools/bench-verifier.sh` (`ITERATIONS` default 20) is an informational benchmark comparing the run time of the bash attest script and the Rust verifier.

## Sandbox (gVisor) node profile

The box does not run user code; it only provides the node capability and evidence needed for sandboxed execution.

| Profile | Content |
|---|---|
| `standard` | Existing containerd/runc; no sandbox runtime required |
| `sandbox` | runsc (gVisor) runtime handler plus a Kubernetes `RuntimeClass` |
| `hardened-sandbox` | sandbox plus a node taint/label, a restrictive seccomp/capability baseline and NetworkPolicy requirements |

- **Baking it into the image**: with `SANDBOX_PROFILE=1` at build time, `10-sandbox-runtime.sh` installs `/usr/local/bin/runsc`, `containerd-shim-runsc-v1` and helpers from a gVisor tarball checked against a pinned hash, and writes `/etc/vagrant-box/sandbox-manifest.json`. The containerd snippet goes to `/etc/containerd/conf.d/50-runsc.toml` as a reference; containerd does not read that directory on its own, so connect it through `imports` in `config.toml`. If `config.toml` already exists, the runsc handler is appended to it. For the Packer variables see [Build & Release Tools Reference](/oss/en/kube-ready-box/tools-reference).
- **Node check**: `sudo ./sandbox/preflight-sandbox.sh` (`SANDBOX_PROFILE` default `standard`, `SANDBOX_REPORT` default `/tmp/kube-ready-box-sandbox.json`; the report has `schema_version: 1` and no `schema` field). A missing runsc or containerd handler is UNKNOWN for standard and FAIL for the other profiles. It also checks user namespaces, `pid_max` and `overlay`/`br_netfilter`.
- **Artifact info**: `sandbox/artifact-manifest.sh` (`RUNSC_PATH`, `RUNTIME_CONFIG`) records the runsc version and digest.
- **Cluster manifests**: `sandbox/runtimeclass.yaml` defines `RuntimeClass` `gvisor` (handler `runsc`, pod overhead CPU 10m and memory 16Mi, nodeSelector `kube-ready-box/sandbox: "true"` and a NoSchedule toleration for the same key). `sandbox/network-policy.yaml` limits default egress in the `sandbox` namespace to DNS (UDP/TCP 53) toward `kube-system`.
- **Cluster verification**: `sandbox/smoke-test.sh` checks that the RuntimeClass exists and starts a `busybox:1.36` pod with RuntimeDefault seccomp, no privilege escalation and all capabilities dropped (exit 3 if the RuntimeClass is missing). `sandbox/verify-sandbox-evidence.sh` (`RUNTIME_CLASS` default `gvisor`, `NAMESPACE` default `kube-ready-sandbox-test`, `IMAGE` default `busybox:1.36`, `OUTPUT` default `sandbox-evidence.json`) uses `kubectl` to start a test pod and checks the RuntimeClass declaration and support, actual sandboxed execution, `NoNewPrivs: 1` and `Seccomp: 2` (RuntimeDefault), negative tests and resources. `RESOLUTION_ID` and `INVOCATION_DIGEST` only record correlation IDs from an upper layer.

## Evidence schemas

| Schema | Produced by |
|---|---|
| `kube-ready-node-preflight/v1` | The in-box `k8s-node-preflight` |
| `kube-ready-readiness/v1` | `node-readiness-attest.sh`, manifest, drift, `rocky/preflight.sh`, `nixos/preflight.sh` |
| `kube-ready-growroot/v1` | First-boot root growth (`/etc/vagrant-box/growroot.json`) |
| `kube-ready-identity/v1` | First-boot identity regeneration (`/etc/vagrant-box/identity-attestation.json`) |
| `kube-ready-network/v1`, `-storage/v1`, `-time/v1`, `-security/v1`, `-observability/v1` | Per-area validators |
| `kube-ready-sandbox/v1` | `sandbox/verify-sandbox-evidence.sh`, `sandbox/artifact-manifest.sh`, and `10-sandbox-runtime.sh` at build time (`sandbox-manifest.json`) |
| `kube-ready-contracts/v1` | `tools/kube-ready-contracts.sh` |
| `kube-ready-evidence/v1` | `kube-ready-verifier` |
| `kube-ready-vm-matrix/v1` | `test-vm/matrix.sh` |
