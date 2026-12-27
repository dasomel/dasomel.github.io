---
title: ClusterDeck Overview
description: A macOS workstation access layer that keeps frequently recreated VM and Kubernetes environments reachable through stable Profiles, now with local VM inventory, local DNS, and endpoint access.
project: ClusterDeck
path: clusterdeck/overview
order: 1450
lastModified: 2026-12-23
---

# ClusterDeck Overview

> Based on ClusterDeck v0.10.0 (released 2026-12-22) · checked 2026-12-23

ClusterDeck stabilizes local access to frequently recreated VM and Kubernetes environments. The repository README still describes it as an **early MVP / source-first** project.

Its primary unit is a **Profile**, not an IP address. A Profile groups environment identity, hosts, SSH/bastion paths, remote kubeconfig location, a local Kubernetes context, and how names are resolved (`host_mapping`).

```text
Environment Profile
  ├─ Hosts (key / password auth)
  ├─ SSH alias / Bastion
  ├─ Remote kubeconfig
  ├─ Name resolution (off / hosts / local_dns)
  └─ Kubernetes verification
```

ClusterDeck is not a Kubernetes resource management console. Its product boundary ends when the environment is discoverable, reachable, and verified for tools such as `kubectl`. Absorbing InfraDeck in v0.5.0 widened that boundary by one axis: **observing** local VM inventory as a source of environments.

## First Verified Success

The desktop app starting is not the product outcome. A Profile reaches **first verified success** only when the same workflow proves all three layers:

1. **SSH** — ClusterDeck reaches the target host, directly or through the configured bastion.
2. **kubeconfig** — the remote kubeconfig is fetched and normalized into the local Profile without exposing credentials in logs or documentation.
3. **Kubernetes API** — the resulting context can make a real API call such as `kubectl get nodes`.

SSH succeeding while the Kubernetes API fails counts as a partial connection, not a successful Profile. The Clusters screen shows this flow as a five-step rail: `Discover → Bootstrap → SSH → Kubeconfig → Verify`.

## Screens

The v0.10.0 UI is a native SwiftUI app with five screens in the left navigation rail. A macOS menu bar extra also offers quick per-cluster actions.

| Screen | Shortcut | What it does |
|---|---|---|
| Overview | `⌘1` | Cluster summary, items that need attention, infrastructure at a glance |
| Infrastructure | `⌘2` | Local VM inventory (Colima, VirtualBox, VMware Fusion, Vagrant), Local Runtime panel, Set up cluster, delete |
| Clusters | `⌘3` | Per-Profile Connect / Sync, with Nodes, Endpoints, Trust, and Kubeconfig tabs |
| Kubeconfig | `⌘4` | `~/.kube/config` contexts and backups, ClusterDeck-managed kubeconfigs, Trusted CAs |
| Settings | `⌘,` | Choose the browser that opens URLs and the terminal for SSH sessions and VM shells |

## Current scope (v0.10.0)

Connection flow (the original MVP scope):

- Profile CRUD, host discovery, and SSH connectivity probes
- Optional public-key bootstrap and a per-host `key` / `password` auth mode
- SSH aliases and bastion paths (generated configs use an explicit `ProxyCommand` instead of `ProxyJump`)
- An app-managed SSH API tunnel for API servers reachable only behind a bastion
- Remote kubeconfig fetch and normalization, per-Profile local kubeconfig, verification with `kubectl get nodes`
- Merge into `~/.kube/config` only on request (with a backup first)

Added since:

- **Local VM inventory** — four observed providers, resource totals, evidence-based Kubernetes detection, one-click Set up cluster, Colima/Lima lifecycle (Start/Stop/Restart, shells), and confirmed deletes. → [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure)
- **Name resolution** — a managed `/etc/hosts` block, or built-in local DNS (`host_mapping: local_dns`) that also works for Safari and URLSession. → [Name resolution and local DNS](/oss/en/clusterdeck/local-dns)
- **Endpoint access** — APISIX, Ingress, Istio, Gateway API, and Service endpoint discovery, trusting private CAs in the login keychain, and revealing initial logins for known services. → [Endpoints, CA trust, and service login](/oss/en/clusterdeck/endpoints)
- **App conveniences** — a launch update check and **Check for Updates…** in the app menu and menu bar extra (installation stays manual), a menu bar extra with cluster status dots and Connect, browser and terminal choice, collapsible panel cards, a light/dark theme switch, and Overview attention items with navigation badges.

References: [Profile configuration reference](/oss/en/clusterdeck/configuration) (`profiles.yaml` fields, validation rules, environment variables) and [Screens and keyboard reference](/oss/en/clusterdeck/ui-reference) (shortcuts, per-tab actions, kubeconfig backup rules).

## The native rewrite in v0.10.0

v0.10.0 replaced the Tauri 2 + React shell with a Rust core plus SwiftUI and requires macOS 14 or later. The connection workflow and on-disk profile/state formats are the same, so existing Profiles keep working. Per the release notes, median figures from a same-machine A/B run on Apple Silicon (6 measured launches each) were 66 MB memory 10 s after launch (0.9.2: 135 MB), 99 MB peak (228 MB), and 0.06% idle CPU (0.34%). Method and caveats are in the repository's `docs/benchmarks/2026-12-17-tauri-vs-swiftui/`. For the structure see [Architecture](/oss/en/clusterdeck/architecture).

## Out of scope

- A general Kubernetes administration console or broad fleet management
- Lifecycle actions on VirtualBox and VMware Fusion VMs (observed only)
- Automatic update installation
- Platforms other than macOS (a portable Rust core is not taken as platform support)
