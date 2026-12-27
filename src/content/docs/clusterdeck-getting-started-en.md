---
title: ClusterDeck Getting Started
description: Installing v0.10.0 (.dmg or from source) and the Profile-oriented SSH/kubeconfig connection flow.
project: ClusterDeck
path: clusterdeck/getting-started
order: 1452
lastModified: 2026-12-23
---

# ClusterDeck Getting Started

> Based on ClusterDeck v0.10.0 (released 2026-12-22) · checked 2026-12-23

The current scope is macOS-first and requires **macOS 14 or later**. The app is a Rust core with a native SwiftUI shell (UniFFI).

## Install

### Release .dmg

Download the Apple Silicon (`aarch64`) or Intel (`x64`) `.dmg` from the [v0.10.0 release](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0). Both builds are produced on an Apple Silicon CI runner (x64 is cross-compiled) and the x64 build has not been run on Intel hardware.

Builds are ad-hoc signed (`codesign --sign -` in `scripts/build-app.sh`) with no Apple Developer ID signature or notarization, so macOS shows an "unidentified developer" warning on first launch. On macOS 15 or later, try to open the app once, then click **Open Anyway** in System Settings → Privacy & Security; on macOS 14, right-click the app and choose Open. The repository's `docs/COMPATIBILITY.md` describes copying it to `/Applications` and clearing the quarantine attribute:

```bash
xattr -d com.apple.quarantine /Applications/ClusterDeck.app
```

File-access permissions such as Documents may need re-granting after an update. New versions are checked at launch and from **Check for Updates…** in the app menu or menu bar extra, but downloading and replacing the app stays manual.

The v0.10.0 bundle's `Info.plist` declares a minimum system version of 14.0 and `NSAppleEventsUsageDescription` (opening Terminal and asking for administrator approval to change `/etc/hosts` and `/etc/resolver`).

Upgrading from 0.9.2 keeps your existing `~/.clusterdeck/`: the on-disk profile and state formats are unchanged.

### From source

You need macOS 14 or later, Xcode (Swift 6), and a Rust toolchain.

```bash
make dev        # build ClusterDeck.app and launch it
make release    # ad-hoc signed .app and .dmg in dist-app/
```

The validation gate is `make verify`, which runs `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, `swift test`, and the app build in order (CI runs the same stages).

`Makefile` targets (also listed by `make help`):

| Target | Runs |
|---|---|
| `dev` | `build`, then launches `dist-app/ClusterDeck.app` |
| `build` | `scripts/build-app.sh --no-dmg` (release, ad-hoc signed `.app`) |
| `release` / `dmg` | `scripts/build-app.sh --dmg` (`.app` and `.dmg` for this machine's architecture) |
| `bindings` | Builds the FFI static library and regenerates the UniFFI Swift bindings |
| `swift-test` | `bindings`, then `swift test` for the SwiftUI app |
| `swift-test-ci` | `swift-test` with the same Xcode 16.4 as CI (override the path with `CI_XCODE`) |
| `verify` | `format` → `lint` → `test` → `swift-test` → `build` |
| `format` / `fmt` | `cargo fmt --all -- --check` / apply formatting |
| `lint` | Workspace-wide `cargo clippy --all-targets --all-features -D warnings` |
| `test` | Workspace-wide `cargo test --all-targets --all-features` |
| `clean` | `cargo clean` and removes SwiftPM `.build` and `dist-app/` |
| `evidence` | Runs the verify stages and records only per-stage duration and result in `research/evidence/<YYYY-MM>.jsonl` (no output content) |
| `research-check` | Validates the `research/evidence` records against their schema |

For contributors changing the connection flow (SSH, bastion, kubeconfig, verification), an Agent Skill lives in `.agents/skills/clusterdeck-connection-workflow/`. It describes a workflow that keeps process execution behind `CommandRunner`, validates input, stays within the user config files ClusterDeck owns, and requires real SSH/kubectl evidence.

## Adding a cluster

There are three ways to create a Profile:

1. **Clusters → Add cluster** (`⌘N`) for manual entry. The editor's **Detect local VM** finds Colima, Lima, and Vagrant machines and prefills the host fields; nothing is written until you save.
2. **Infrastructure → Set up cluster** saves and selects a Profile directly from an observed local VM environment. See [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure).
3. The empty **Overview** screen also offers Detect local VMs / Add cluster manually.

Which `profiles.yaml` field each editor input becomes, with defaults and validation rules, is listed in the [Profile configuration reference](/oss/en/clusterdeck/configuration).

Since v0.9.2, when a Vagrant VM's private IP cannot be determined, ClusterDeck no longer fills the host with a volatile `127.0.0.1:<forwarded port>`; it asks you to start the VM, add a `private_network`, use Set up cluster, or type the IP.

## Connection flow

On the Clusters screen, **Connect / Sync** (`⌘Enter`) runs the following in sequence while the rail shows `Discover → Bootstrap → SSH → Kubeconfig → Verify`:

1. Probe SSH connectivity for every host in the Profile (Profiles created from Colima/Lima re-resolve the current SSH address and port each time).
2. Optionally deploy a public key using a one-time password (key-auth hosts only).
3. Write the aliases (`<id>-<host name>`, `<id>-bastion`) and bastion `ProxyCommand` to `~/.clusterdeck/ssh/<id>.conf`.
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

If a chosen app is later removed, ClusterDeck falls back to the system default and shows a notice. For shortcuts and per-screen actions, see the [Screens and keyboard reference](/oss/en/clusterdeck/ui-reference).

## Security notes

Never place real IPs, passwords, private keys, kubeconfigs, bearer tokens, or certificates in public documentation, issues, or screenshots. Bootstrap and password-auth passwords stay only briefly in the UI's in-memory state and are never stored or logged.

To remove everything ClusterDeck added: untrust its CAs (Keychain Access or ClusterDeck's Trusted CAs), delete the marker block from `/etc/hosts` and marker files from `/etc/resolver/` if you opted in, then remove the Include line from `~/.ssh/config` and delete `~/.clusterdeck/`. If you used local DNS, see [Name resolution and local DNS](/oss/en/clusterdeck/local-dns) for removing the LaunchAgent.
