---
title: ClusterDeck Getting Started
description: Installing v0.9.2 (.dmg or from source) and the Profile-oriented SSH/kubeconfig connection flow.
project: ClusterDeck
path: clusterdeck/getting-started
order: 1452
lastModified: 2026-12-11
---

# ClusterDeck Getting Started

> Based on ClusterDeck v0.9.2 (released 2026-11-25) · checked 2026-12-11

The current scope is macOS-first, built with Tauri 2, Rust, React, and TypeScript.

## Install

### Release .dmg

Download the Apple Silicon (`aarch64`) or Intel (`x64`) `.dmg` from the [v0.9.2 release](https://github.com/dasomel/clusterdeck/releases/tag/v0.9.2). Both builds are produced on an Apple Silicon CI runner; per the CHANGELOG's known limitations, the Intel build has not been launched on Intel hardware.

Builds are ad-hoc signed (`signingIdentity: "-"`) with no Apple Developer ID signature or notarization. If macOS shows an "unidentified developer" warning on first launch, right-click the app and choose Open, or copy it to `/Applications` and clear the quarantine attribute:

```bash
xattr -d com.apple.quarantine /Applications/ClusterDeck.app
```

File-access permissions such as Documents may need re-granting after an update. New versions are checked at launch and from **ClusterDeck → Check for Updates…** in the menu bar, but downloading and replacing the app stays manual.

### From source

You need Node.js 24 or later, pnpm, and a Rust toolchain.

```bash
pnpm install
pnpm tauri dev
```

Basic validation is a frontend production build plus a Rust backend check. The repository's `make verify` runs `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, and `pnpm build` in order.

```bash
pnpm build
cargo check --manifest-path src-tauri/Cargo.toml
make verify
```

## Adding a cluster

There are three ways to create a Profile:

1. **Clusters → Add cluster** (`⌘N`) for manual entry. The editor's **Detect local VM** finds Colima, Lima, and Vagrant machines and prefills the host fields; nothing is written until you save.
2. **Infrastructure → Set up cluster** saves and selects a Profile directly from an observed local VM environment. See [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure).
3. The empty **Overview** screen also offers Detect local VMs / Add cluster manually.

Since v0.9.2, when a Vagrant VM's private IP cannot be determined, ClusterDeck no longer fills the host with a volatile `127.0.0.1:<forwarded port>`; it asks you to start the VM, add a `private_network`, use Set up cluster, or type the IP.

## Connection flow

On the Clusters screen, **Connect / Sync** (`⌘Enter`) runs the following in sequence while the rail shows `Discover → Bootstrap → SSH → Kubeconfig → Verify`:

1. Probe SSH connectivity for every host in the Profile (Profiles created from Colima/Lima re-resolve the current SSH address and port each time).
2. Optionally deploy a public key using a one-time password (key-auth hosts only).
3. Write the alias and bastion `ProxyCommand` to `~/.clusterdeck/ssh/<id>.conf`.
4. Fetch the kubeconfig from the control-plane host and normalize it around the Profile; for an API behind a bastion, start the SSH API tunnel.
5. Verify the Kubernetes API with the local Profile kubeconfig.
6. Discover endpoints and refresh the `/etc/hosts` block or local DNS according to `host_mapping`.

**Test connection** checks only the SSH step and keeps the last Kubeconfig/Verify result. To use the cluster from plain `kubectl`, press **Merge to ~/.kube/config** on the Kubeconfig tab; a backup is written to `~/.kube/bak/` first.

Manual cross-check during development:

```bash
ssh <profile-host> true
kubectl --kubeconfig ~/.clusterdeck/kubeconfigs/<id>.yaml get nodes
```

## Settings

Settings (`⌘,`) chooses the browser that opens URLs and the terminal for SSH sessions and VM shells. Only installed apps are offered, and the choice is stored as a bundle id in `~/.clusterdeck/settings.json` (0600).

- Browsers: Safari, Chrome, Firefox, Edge, Brave, Arc, Vivaldi, Opera, Whale, Orion, Zen
- Terminals: Terminal, iTerm2, Ghostty, WezTerm, kitty, Alacritty, Tabby

If a chosen app is later removed, ClusterDeck falls back to the system default and shows a notice.

## Security notes

Never place real IPs, passwords, private keys, kubeconfigs, bearer tokens, or certificates in public documentation, issues, or screenshots. Bootstrap and password-auth passwords stay only briefly in frontend state and are never stored or logged.

To remove everything ClusterDeck added: untrust its CAs (Keychain Access or ClusterDeck's Trusted CAs), delete the marker block from `/etc/hosts` and marker files from `/etc/resolver/` if you opted in, then remove the Include line from `~/.ssh/config` and delete `~/.clusterdeck/`. If you used local DNS, see [Name resolution and local DNS](/oss/en/clusterdeck/local-dns) for removing the LaunchAgent.
