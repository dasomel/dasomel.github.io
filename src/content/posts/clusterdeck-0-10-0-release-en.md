---
title: "ClusterDeck 0.10.0: Now a Native SwiftUI App"
description: "The first release with the UI moved from Tauri + React to SwiftUI: what changed, what stayed the same, how to install it, and known limitations"
pubDate: 2026-12-22
tags: ["ClusterDeck", "Release", "macOS", "SwiftUI", "Rust", "Kubernetes", "Open Source"]
projects: ["clusterdeck"]
featured: false
draft: false
---

[ClusterDeck 0.10.0](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0) is out. It is the first version with the UI moved from Tauri 2 + React to **SwiftUI**.

![The new ClusterDeck 0.10.0 app icon](/images/clusterdeck/app-icon-0.10.0.png)

ClusterDeck is a macOS app that ties access to frequently recreated VM and Kubernetes environments to a single Profile. It handles host discovery, SSH setup, fetching the kubeconfig, and checking the connection. I wrote about why I built it in [an earlier post](/en/posts/clusterdeck-why-i-built-it).

> **Before you update:** 0.10.0 requires **macOS 14 or later**.

## What changed

- **Native SwiftUI app**: the app no longer contains a WebView. The Rust code that handles SSH and kubeconfig is now a core separate from the UI.
- **Lower memory use**: memory 10 seconds after launch dropped from 135 MB to 66 MB, mostly because the WebKit helper processes are gone. The first window appears no faster than before.
- **Menu bar extra**: see each cluster's last verified status from the menu bar, then open it or jump to its connect screen.
- **New app icon**: redrawn as stacked glass cards with a cluster graph.

The memory figures are medians of 6 launches each on one Mac, comparing a pre-release SwiftUI build with the previous Tauri app. The method and its limits are in the [benchmark post](/en/posts/clusterdeck-tauri-to-swiftui-benchmark).

## What stayed the same

The flow from discovery to SSH setup, kubeconfig, and verification is the same. The format of the Profile and state files in `~/.clusterdeck/` has not changed either, so you do not need to recreate your Profiles.

## Install

1. Download the file for your Mac from the [release page](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0).
   - Apple Silicon: [ClusterDeck_0.10.0_aarch64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v0.10.0/ClusterDeck_0.10.0_aarch64.dmg)
   - Intel: [ClusterDeck_0.10.0_x64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v0.10.0/ClusterDeck_0.10.0_x64.dmg)
2. Quit any running older version, open the `.dmg`, and move the app to Applications.
3. The app is not signed with an Apple Developer ID, so macOS blocks the first launch. On macOS 15 or later, try to open it once, then click **Open Anyway** in **System Settings → Privacy & Security**. On macOS 14, right-click the app and choose **Open**.

## Known limitations

- The Intel build is cross-compiled on Apple Silicon and has not been run on an Intel Mac.
- During benchmarking, the app once took more than 15 seconds to quit and had to be force-quit. It did not happen again in 10 further launches, and the cause is still unknown.

Please report problems on [GitHub Issues](https://github.com/dasomel/clusterdeck/issues). Reports from Intel Macs would be especially helpful. The full list of changes is in the [CHANGELOG](https://github.com/dasomel/clusterdeck/blob/main/CHANGELOG.md).
