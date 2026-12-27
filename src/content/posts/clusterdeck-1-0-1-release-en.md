---
title: "ClusterDeck 1.0.1: The First Stable Release"
description: "The first stable release, including the changes from 1.0.0-rc.1: what changed, what stayed the same, how to install it, and known limitations"
pubDate: 2026-12-28
tags: ["ClusterDeck", "Release", "macOS", "SwiftUI", "Rust", "Kubernetes", "Open Source"]
projects: ["clusterdeck"]
featured: false
draft: true
---

[ClusterDeck 1.0.1](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1) is out. It is the first stable release. It includes everything in 1.0.0-rc.1, and there is no separate 1.0.0 build.

ClusterDeck is a macOS app that ties access to frequently recreated VM and Kubernetes environments to a single Profile. I wrote about why I built it in [an earlier post](/en/posts/clusterdeck-why-i-built-it).

> **Before you update:** you need **macOS 14 or later**. If you go back to an older build without Vagrant support, `provider: vagrant` Profiles are hidden. Their data stays in `profiles.yaml`.

## What changed

These are the changes since [0.10.0](/en/posts/clusterdeck-0-10-0-release).

- **One-click Connect**: connect from the menu bar or Overview, with the result and retry shown in place. Profiles that need a password or bootstrap open the main window.
- **Progress and diagnosis**: Connect shows live progress with an Activity log. Connection Doctor checks the VM, SSH, kubeconfig, API, and DNS without changing anything, and offers one-click fixes.
- **`⌘K` command palette**: search clusters and run actions. The menu bar view adds cluster health and "Connect all failing".
- **Vagrant**: a Profile bound to a project can start its stopped VM after confirmation. Connect re-resolves the SSH endpoint.
- **Fast failure on stopped VMs**: Connect no longer hangs on unresponsive VMs or stale endpoints. According to the CHANGELOG, it went from about 100 seconds to about 30 against a stopped VM.
- **Accessibility**: colors now meet WCAG AA contrast, and VoiceOver labels and Reduce Motion are supported.
- **File permission hint**: if the SSH key is in `~/Documents`, `~/Desktop`, or `~/Downloads` and SSH times out with no output, Connect says macOS may be waiting for the Files & Folders permission.

## What stayed the same

Profiles and state files still live in `~/.clusterdeck/`, and upgrading does not wipe that directory. Releases are still ad-hoc signed, and you download and replace the app yourself.

Anything outside `~/.clusterdeck/` goes through a macOS permission prompt. CA trust, `/etc/hosts`, and local DNS work only when you opt in. One `Include` line is added to `~/.ssh/config`.

## Install

1. Download the file for your Mac from the [release page](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1). `SHA256SUMS.txt` is published alongside.
   - Apple Silicon: [ClusterDeck_1.0.1_aarch64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v1.0.1/ClusterDeck_1.0.1_aarch64.dmg)
   - Intel: [ClusterDeck_1.0.1_x64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v1.0.1/ClusterDeck_1.0.1_x64.dmg)
2. Quit any running older version, open the `.dmg`, and move the app to Applications.
3. The app is not signed with an Apple Developer ID, so macOS blocks the first launch. On macOS 15 or later, try to open it once, then click **Open Anyway** in **System Settings → Privacy & Security**. On macOS 14, right-click the app and choose **Open**. See the [first launch guide](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/COMPATIBILITY.md#32-first-launch-gatekeeper).

The connection flow is described in [Getting Started](/oss/en/clusterdeck/getting-started).

## Known limitations

- There is no Apple Developer ID signature or notarization.
- The Intel build is cross-compiled on Apple Silicon and has not been verified on Intel hardware.
- If your SSH key is in a protected folder such as `~/Documents`, you may need to grant the Files & Folders permission.

Please report problems on [GitHub Issues](https://github.com/dasomel/clusterdeck/issues). Reports from Intel Macs would be especially helpful. The full list of changes is in the [CHANGELOG](https://github.com/dasomel/clusterdeck/blob/v1.0.1/CHANGELOG.md).
