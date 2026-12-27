---
title: ClusterDeck Screens and Keyboard Reference
description: Keyboard shortcuts, command palette, Overview attention rules, the tabs and actions of the Clusters and Kubeconfig screens, kubeconfig backup rules, theme and Demo switching, and the menu bar extra.
project: ClusterDeck
path: clusterdeck/ui-reference
order: 1457
lastModified: 2026-12-27
---

# ClusterDeck Screens and Keyboard Reference

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

The background for each screen lives on the other pages; this one is a quick reference for "what do I press where, and what changes". For the Infrastructure screen see [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure), and for the Endpoints and Trust tabs see [Endpoints, CA trust, and service login](/oss/en/clusterdeck/endpoints).

## Keyboard shortcuts

The shortcuts of the v1.0.1 SwiftUI app use `⌘`. Screen switching, refresh, and the command palette are in the **Go** menu, and **New Cluster** is in the **File** menu.

| Shortcut | Scope | Action |
|---|---|---|
| `⌘1` / `⌘2` / `⌘3` / `⌘4` | Global | Overview / Infrastructure / Clusters / Kubeconfig screen |
| `⌘,` | Global | Settings |
| `⌘K` | Global | Go → Command Palette…: opens and closes the command palette (not while a sheet is open) |
| `⌘R` | Global | Go → Refresh: clears status messages and re-reads **only the visible screen** |
| `⌘N` | Clusters | File → New Cluster: opens the new Profile editor (the menu item is disabled outside Clusters; nothing happens while the editor or a delete confirmation is open) |
| `↑` `↓` `Enter` `Esc` | Command palette | Move the selection, run, close |
| `⌘Enter` | Clusters detail | Connect / Sync |
| `Esc` | Sheets and dialogs | Cancel (the editor asks before discarding unsaved changes) |
| `/` | Infrastructure | Focuses the machine filter |
| `↑` `↓` `Home` `End` | Clusters Profile list | Move |
| `Enter` | Type-the-name confirm dialog | Confirms when the typed text matches |
| `⌘Q` | Menu bar extra | Quit the app |

## Navigation rail

- Shows the five screens and the current version (`v1.0.1`). The last screen you viewed is remembered.
- The Infrastructure and Clusters items carry a badge with the number of attention items. The badges follow the same rules as Needs attention on the Overview.
- The sun/moon icon switches between light and dark themes. With no choice made, the system setting is used.
- Collapsed panel cards and the theme choice are kept in the app's preferences (UserDefaults).

## Menu bar extra

The menu bar icon shows the worst state across all clusters (unreachable > needs attention > not verified > healthy). Opening it shows a status summary and one row per cluster.

| Element | Action |
|---|---|
| Status dot and name | Clicking the name opens it on Clusters in the main window |
| **Connect** (**Retry** after a failure) | With key auth and bootstrap off, connects in place and shows a result icon. If a password is needed, opens the main window and focuses the password field |
| Second line | The live step, the last result, or the health and time of the last verification |
| Icons on hover or keyboard focus | SSH terminal (a menu when there are several hosts), Diagnose, copy the `kubectl --context <id>` command. The right-click menu also copies the context name |
| **Connect all failing (N)** | Connects the unreachable key-auth clusters one at a time (stops at the first failure; **Cancel** stops after the one in flight) |

Below are **Open ClusterDeck**, **Check for Updates…** (**Update Available** when there is a newer release), **Settings**, and **Quit**. Service login Reveal is not offered from the menu bar or the command palette. Closing the main window does not quit the app.

## Command palette

`⌘K` opens a search overlay. With nothing typed it lists clusters, the main actions of the selected cluster, screen navigation, New Cluster, and Refresh.

| Category | Items |
|---|---|
| Cluster | Open |
| Action | Connect, Test connection, Diagnose, SSH terminal per host, open an endpoint discovered this session in the browser, copy context name, copy kubectl command |
| Go to | The five screens |
| App | New Cluster, Refresh |

## Overview

| Area | Content |
|---|---|
| Clusters | Per Profile: host count, `bastion`/`direct`, the verified Kubernetes version, and a mini step rail. Clicking the name opens it on Clusters; **Connect / Sync** runs in place with key auth and bootstrap off (showing a result icon and **Retry**), and otherwise goes to Clusters and focuses the password field. **Add** starts a new Profile |
| Needs attention | Warnings and failures computed by the rules below (the same judgment as the menu bar state), each with Open cluster / Open infrastructure |
| Infrastructure | Running VMs / total VMs, and allocated CPU and memory bars against host capacity. **Open** goes to Infrastructure |

With no Profiles, the empty screen offers **Detect local VMs** and **Add cluster manually**.

Needs attention rules (`Support/Attention.swift`):

| Subject | Condition | Severity |
|---|---|---|
| Profile | No hosts at all | Warning |
| Profile | No host is reachable (this session's probe, else SSH failed in the last verification) | Failure |
| Profile | Connect failed in this session | Failure |
| Profile | Only some hosts unreachable in this session's probe | Warning |
| Profile | SSH succeeded but Kubernetes API verification failed for a Profile with a kubeconfig | Warning |
| VM | A Vagrant entry is `stale` | Warning |
| Host | Memory allocated to running VMs exceeds host memory | Warning |
| Host | Allocated CPUs exceed host cores | Warning |
| Provider | Discovery status is `error` | Failure |

## Infrastructure

The **Live / Demo** switch at the top toggles between real discovery and the synthetic Demo inventory; the choice is kept in the app's preferences (UserDefaults). The filter matches name, environment, and IP, and `/` jumps to it. For everything else see [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure).

## Clusters

### Header

| Button | Action |
|---|---|
| **Diagnose** | Opens the Connection Doctor sheet ([Getting started](/oss/en/clusterdeck/getting-started)) |
| **Test connection** | Checks only SSH reachability of every host (one attempt, no retries) |
| **Connect / Sync** (`⌘Enter`) | SSH bootstrap, kubeconfig fetch, verification, endpoint sync |
| Edit | Profile editor |
| Delete | Deletes the Profile after confirmation (for what is cleaned up, see the [Profile configuration reference](/oss/en/clusterdeck/configuration)) |

When a host uses `auth: password`, an **SSH Password** field appears in the header; when `bootstrap.enabled` is set, a **Bootstrap Password** field appears. Neither is saved, and both are cleared after each attempt, and also when you leave the screen or close the window. The Connect button is disabled while **Connect all failing** runs.

Below the header come, in order, the recreation notice (dismissible), the step rail, the latest progress message with elapsed time, and a collapsible **Activity** log (**Copy all**). The selected tab is kept as you switch between clusters.

### Tabs

| Tab | Content |
|---|---|
| Nodes | Per host: address and port with SSH reachability, copy address, **open SSH session** (in the terminal from Settings), copy bastion address |
| Endpoints | **Scan Endpoints**, **Sync to /etc/hosts** or **Sync to local DNS**, **Clear /etc/hosts** or **Remove from local DNS**, copy/open node aliases (`*.<id>.clusterdeck.internal`) and the bastion FQDN, copy/open each endpoint in the browser, zone approval, Reveal login |
| Trust | CA Untrusted / CA Trusted / CA Changed status and warnings for discovered CAs, **Trust CA** (for CA Changed, **Update Trust**: untrust, then trust), **Remove** to revoke trust. With no CA, a **Scan endpoints** button |
| Kubeconfig | Reveal this Profile's managed kubeconfig in Finder, **Merge to ~/.kube/config** (backs up, merges, and switches current-context to this Profile), **Manage ~/.kube/config** jumps to the Kubeconfig screen. With no kubeconfig defined, an **Edit cluster** button |

For a Profile with `host_mapping: off`, the Sync button is disabled with a hint to choose Hosts or Local DNS first.

In local DNS mode, the Endpoints tab shows why a name is not served:

| Label | Reason |
|---|---|
| Not served (outside approved zones) | The name is outside the approved zones; approve one via Suggested zones |
| Served by another profile | Another Profile's zone already serves the name |
| Not served (invalid DNS name) | The host cannot be used as a DNS name |
| Not served (invalid IPv4 address) | The IPv4 to map is not valid |

## Kubeconfig screen

This screen manages `~/.kube/config` (regardless of `KUBECONFIG`) and ClusterDeck's managed files. The header can reveal `~/.kube/config` in Finder.

| Tab | Actions |
|---|---|
| Contexts | Context name, cluster server, user, and a current marker. The **Show raw kubeconfig** switch shows the raw file (v0.10.0). The switch button changes only `current-context`. **Delete** asks for confirmation, writes a backup, and removes only the context entry (if it was current, the first remaining context becomes current, or `current-context` is removed when none remain). Cluster and user entries stay |
| Backups | Backups in `~/.kube/bak/` (file name, modified time, size). **Move current config to ~/.kube/bak** *moves* the current file, so `~/.kube/config` is gone afterwards. Restore backs up the current file first and then overwrites it. Delete, and reveal the backup folder in Finder |
| Managed | Per Profile: whether `~/.clusterdeck/kubeconfigs/<id>.yaml` exists, its server, and size. Reveal in Finder |
| Trusted CAs | CAs trusted across all Profiles (CN, Profile, expiry, trusted date) and removal |

Backup files are named `config.<YYYYMMDD_HHMMSS>` (local time), with nanoseconds appended if a name already exists in the same second. Before restoring, the backup is checked to parse as kubeconfig YAML. Merge, context deletion, and restore all write a backup first, and files are written to a temp file and renamed.

## Settings

Two fields choose the browser and the terminal for SSH, starting with **System default** for the browser and **Terminal (default)** for the terminal. Installed apps are found by bundle id through Spotlight (`mdfind`) first, then fixed locations such as `/Applications`, `/System/Applications/Utilities`, and `~/Applications`. After installing an app, use **Rescan installed applications** to find it. For the supported app list see [Getting started](/oss/en/clusterdeck/getting-started).

## Accessibility

v1.0.1 adjusts colors to meet WCAG AA contrast (the light-mode accent and warning colors are visibly different) and adds hover states, focus rings, glyphs alongside status colors, VoiceOver labels, and Reduce Motion support.
