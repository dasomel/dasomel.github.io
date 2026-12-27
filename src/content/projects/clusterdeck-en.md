---
title: "ClusterDeck"
description: "A macOS desktop tool that discovers frequently recreated VM/Kubernetes environments and ties SSH and kubeconfig access, local VM inventory, and local DNS around stable Profiles"
github: "https://github.com/dasomel/clusterdeck"
tags: ["macOS", "SwiftUI", "Swift", "Rust", "UniFFI", "SSH", "Kubernetes", "kubeconfig", "ProxyJump", "Local DNS", "Colima", "Vagrant"]
order: 5
type: "own"
featured: true
problem: "Frequently recreated VM and Kubernetes labs change IP addresses, forcing users to rebuild SSH aliases, bastion/ProxyJump paths, remote kubeconfigs, local contexts, and browser-facing host names by hand"
solution: "Keep a stable Profile identity while automating host discovery → SSH bootstrap → alias/bastion → kubeconfig fetch/normalization → Kubernetes connectivity verification in one macOS desktop workflow, create Profiles straight from local VM inventory, and resolve cluster hosts in Safari through local DNS"
---

## Overview

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

**ClusterDeck** is a macOS-first desktop tool for keeping local access to frequently recreated VM and Kubernetes environments stable.

It is not a general Kubernetes management console. Its boundary is the **workstation access layer**: discover a remote environment, make SSH access usable, fetch and normalize kubeconfig, then verify Kubernetes connectivity. Absorbing InfraDeck in v0.5.0 extended that boundary to observing local VM inventory.

```text
IP / Host Discovery
      ↓
SSH Connectivity
      ↓
SSH Bootstrap (optional)
      ↓
SSH Alias / Bastion
      ↓
Remote kubeconfig Fetch
      ↓
kubeconfig Normalization
      ↓
Local Profile
      ↓
Kubernetes Connectivity Check
```

## Design

- **Rust core** (`clusterdeck-core`), separate from the UI, for filesystem, process execution, SSH orchestration, and kubeconfig handling. External commands run as argv through `CommandRunner`, and discovery commands are bounded by timeouts and output caps.
- **SwiftUI shell** with five screens (Overview, Infrastructure, Clusters, Kubeconfig, Settings) and a menu bar extra. It handles presentation only and calls the core through UniFFI. Up to v0.9.2 the UI was Tauri 2 + React ([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)).
- **Native OpenSSH first** instead of reimplementing SSH. Bastions are reached through an explicit `ProxyCommand` in generated configs, and API servers behind a bastion through an app-managed SSH tunnel.
- **Profile-oriented identity** so users think in environments rather than changing IP addresses.
- **ClusterDeck-owned configuration** under `~/.clusterdeck/` without overwriting the user's `~/.ssh/config` or `~/.kube/config`.

## Features (v1.0.1)

- **Connection**: per-host key/password auth, optional key bootstrap, bastions, kubeconfig fetch and normalization, `kubectl` verification, and a merge into `~/.kube/config` only on request (after a backup). One-click Connect from the menu bar and Overview, and fast failure on stopped or unresponsive VMs
- **Diagnosis and recovery**: live Connect progress with an Activity log, a read-only Connection Doctor that checks VM, SSH, kubeconfig, API, and DNS, and a notice when a recreated VM or cluster was repaired
- **Local VM inventory**: observes Colima, VirtualBox, VMware Fusion, and Vagrant, with resource totals, evidence-based Kubernetes detection (Profile detection checks guests, Lima included, for kubeconfig files), one-click Set up cluster, Colima/Lima Start/Stop/Restart and shells, starting a Profile's Vagrant VMs and re-resolving their SSH endpoint on Connect, two-step confirmed deletes, and a Demo mode
- **Name resolution**: an `/etc/hosts` marker block, or local DNS via `/etc/resolver` and a loopback responder that also works for Safari
- **Endpoints**: APISIX, Ingress, Istio, Gateway API, and Service discovery, private CA trust, and revealing initial logins for Argo CD, Grafana, Harbor, Gitea, Superset, and Keycloak (within the user's own RBAC)
- **App**: the `⌘K` command palette, cluster health, quick actions, and **Connect all failing** in the menu bar, launch update check (installation stays manual), browser and terminal choice, WCAG AA contrast, VoiceOver, and Reduce Motion

## Security boundary

Initial passwords are used only for bootstrap and password auth and are never stored or logged. Generated kubeconfigs are 0600, and destructive merges to user-managed SSH/Kubernetes configuration are avoided.

Outside `~/.clusterdeck/`, ClusterDeck touches only the following, each opt-in or confined to its own marked block or file:

- **Login Keychain** — trusting a cluster's CA (per discovered endpoint, or from Kubeconfig → Trusted CAs) adds it to your **login keychain** (never System), scoped to the SSL/TLS trust policy only. Remove it in Keychain Access.app or from ClusterDeck.
- **`/etc/hosts`** — off by default, opt-in per Profile (`host_mapping: hosts`). Writes stay inside one marked block per Profile (`# >>> ClusterDeck BEGIN (profile: <id>) >>>`) via an admin-privileged prompt.
- **Local DNS** — opt-in per Profile (`host_mapping: local_dns`). ClusterDeck writes only marker-owned `/etc/resolver/<zone>` files (`# managed by ClusterDeck (profile: <id>)`) via an admin-privileged prompt and runs a loopback-only responder on `127.0.0.1:15353` as the user LaunchAgent `com.clusterdeck.dns`. Since v0.6.0 node aliases use `*.clusterdeck.internal`.
- **`~/.ssh/config`** — gets a single `Include ~/.clusterdeck/ssh/*.conf` line.
- **`~/.kube/config`** — only when you press Merge: a backup goes to `~/.kube/bak/`, then only that Profile's entries are updated.

The only outbound call ClusterDeck makes on its own is an unauthenticated update check to the GitHub Releases API at launch, sending nothing beyond the app name and version.

## Download

The latest release, [v1.0.1](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1) (2026-12-27), is the first stable release and contains everything in 1.0.0-rc.1 (there is no separate 1.0.0 build). It ships as `ClusterDeck_1.0.1_aarch64.dmg` for Apple Silicon Macs and `ClusterDeck_1.0.1_x64.dmg` for Intel Macs. It requires **macOS 14 or later**. Both builds are produced on an Apple Silicon CI runner; the Intel build has not been launched on Intel hardware. Builds are unsigned ad-hoc builds, so macOS blocks the first launch. On macOS 15 or later, try to open the app once, then click **Open Anyway** in System Settings → Privacy & Security; on macOS 14, right-click the app and choose **Open**. See [First Launch (Gatekeeper)](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/COMPATIBILITY.md#32-first-launch-gatekeeper) for details. If your SSH key is in a protected folder such as `~/Documents`, macOS may also need the Files & Folders permission. Downgrading to a build without Vagrant support hides `provider: vagrant` Profiles (the data stays in `profiles.yaml`).

Main changes since v0.5.0:

| Version | Date | Change |
|---|---|---|
| v0.6.0 | 2026-11-04 | Node aliases and zones move from `.clusterdeck.local` to `.clusterdeck.internal` (BREAKING); VMware Vagrant address and host-key fixes |
| v0.6.1 | 2026-11-05 | DNS responder self-test before replacement; no false warning for leaf certificates without an EKU |
| v0.7.0 | 2026-11-15 | Update check and Check for Updates… menu, collapsible panel cards, local DNS kept across reboot |
| v0.7.1 | 2026-11-16 | Fix the DNS responder not refreshing after an app update |
| v0.8.0 | 2026-11-16 | Reveal initial service logins, hardened curl path, Profile names `<name> (<Provider>)` |
| v0.8.1–0.8.2 | 2026-11-16, 11-18 | Grafana/Gitea Secret resolution, k3s inside Colima, Keycloak permanent admin and realm users |
| v0.8.3 | 2026-11-22 | Browser/terminal Settings, SSH endpoint refresh after a Colima/Lima restart |
| v0.9.0 | 2026-11-23 | Delete local runtimes, inventory machines, and environment groups |
| v0.9.1–0.9.2 | 2026-11-25 | Test connection no longer overwrites verification; no auto-filled Vagrant loopback address |
| v0.10.0 | 2026-12-22 | UI moved from Tauri + React to SwiftUI, macOS 14 or later required, menu bar extra, new app icon |
| v1.0.1 | 2026-12-27 | First stable release: one-click Connect, Connection Doctor, `⌘K` command palette, starting Vagrant VMs, accessibility work, Files & Folders permission hint |

## Development

```bash
make dev        # build ClusterDeck.app and launch it
make release    # .app and .dmg in dist-app/
make verify     # cargo fmt/clippy/test, swift test, app build
```

Building from source requires macOS 14 or later, Xcode (Swift 6), and a Rust toolchain. To keep macOS privacy grants across local rebuilds, set `CLUSTERDECK_SIGN_IDENTITY` to a stable signing identity.

## Documentation

| Topic | Page |
|---|---|
| Overview | [Overview](/oss/en/clusterdeck/overview) |
| Architecture | [Architecture](/oss/en/clusterdeck/architecture) |
| Getting Started | [Getting Started](/oss/en/clusterdeck/getting-started) |
| Infrastructure | [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure) |
| Local DNS | [Name resolution and local DNS](/oss/en/clusterdeck/local-dns) |
| Endpoints | [Endpoints, CA trust, and service login](/oss/en/clusterdeck/endpoints) |

## Project relationships

```text
Local VM / Kubernetes labs
        ↓
    ClusterDeck
        ↓
SSH / Bastion / kubeconfig access
        ↓
Narwhal · Beluga · test clusters
```
