---
title: ClusterDeck Screens and Keyboard Reference
description: Keyboard shortcuts, Overview attention rules, the tabs and actions of the Clusters and Kubeconfig screens, kubeconfig backup rules, and theme and Demo switching.
project: ClusterDeck
path: clusterdeck/ui-reference
order: 1457
lastModified: 2026-12-11
---

# ClusterDeck Screens and Keyboard Reference

> Based on ClusterDeck v0.9.2 (released 2026-11-25) · checked 2026-12-11

The background for each screen lives on the other pages; this one is a quick reference for "what do I press where, and what changes". For the Infrastructure screen see [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure), and for the Endpoints and Trust tabs see [Endpoints, CA trust, and service login](/oss/en/clusterdeck/endpoints).

## Keyboard shortcuts

`Ctrl` works in place of `⌘` as well.

| Shortcut | Scope | Action |
|---|---|---|
| `⌘1` / `⌘2` / `⌘3` / `⌘4` | Global | Overview / Infrastructure / Clusters / Kubeconfig screen |
| `⌘,` | Global | Settings |
| `⌘R` | Global | Refreshes app state instead of reloading the webview (clears status messages, re-reads the Profile list and inventory) |
| `⌘N` | Global | Goes to Clusters; on the Clusters screen, opens the new Profile editor |
| `⌘Enter` | Clusters detail | Connect / Sync |
| `Esc` | Clusters, dialogs | Closes the open editor or dialog |
| `/` | Infrastructure | Focuses the machine filter |
| `↑` `↓` `Home` `End`, `Enter` / `Space` | Clusters Profile list | Move, select |
| `←` `→` `Home` `End` | Tabs | Move between tabs |
| `Enter` | Type-the-name confirm dialog | Confirms when the typed text matches |

While a dialog is open, the screen shortcuts `⌘N`, `⌘Enter`, and `Esc` do not fire, and focus cycles only within the dialog.

## Navigation rail

- Shows the five screen icons and the current version (`v0.9.2`).
- The Infrastructure and Clusters icons carry a badge with the number of attention items (below) for that screen.
- The sun/moon icon switches between light and dark themes. The choice is kept in the webview's `localStorage`; with no choice made, the system setting is used.

## Overview

| Area | Content |
|---|---|
| Fleet | Per Profile: host count, `bastion`/`direct`, the verified Kubernetes version, and a mini step rail. Clicking the name opens it on Clusters; **Connect / Sync** goes to Clusters and focuses the Connect button |
| Needs attention | Warnings and failures computed by the rules below, each with Open cluster / Open infrastructure |
| Infrastructure | Running VMs / total VMs, and allocated CPU and memory bars against host capacity. **Open** goes to Infrastructure |

With no Profiles, the empty screen offers **Detect local VMs** and **Add cluster manually**.

Needs attention rules (`src/lib/attention.ts`):

| Subject | Condition | Severity |
|---|---|---|
| Profile | No hosts at all | Warning |
| Profile | SSH failed in the last verification | Failure |
| Profile | SSH succeeded but Kubernetes API verification failed for a Profile with a kubeconfig | Warning |
| VM | A Vagrant entry is `stale` | Warning |
| Host | Memory allocated to running VMs exceeds host memory | Warning |
| Host | Allocated CPUs exceed host cores | Warning |
| Provider | Discovery status is `error` | Failure |

## Infrastructure

The **Live / Demo** switch at the top toggles between real discovery and the synthetic Demo inventory; the choice is kept in `localStorage`. The filter matches name, environment, and IP, and `/` jumps to it. For everything else see [Infrastructure and local VMs](/oss/en/clusterdeck/infrastructure).

## Clusters

### Header

| Button | Action |
|---|---|
| **Test connection** | Checks only SSH reachability of every host (one attempt, no retries) |
| **Connect / Sync** (`⌘Enter`) | SSH bootstrap, kubeconfig fetch, verification, endpoint sync |
| Edit | Profile editor |
| Delete | Deletes the Profile after confirmation (for what is cleaned up, see the [Profile configuration reference](/oss/en/clusterdeck/configuration)) |

When a host uses `auth: password`, an **SSH Password** field appears in the header; when `bootstrap.enabled` is set, a **Bootstrap Password** field appears. Neither is saved, and both are cleared after each attempt.

### Tabs

| Tab | Content |
|---|---|
| Nodes | Per host: address and port with SSH reachability, copy address, **open SSH session** (in the terminal from Settings), copy bastion address |
| Endpoints | **Scan Endpoints**, **Sync to /etc/hosts** or **Sync to local DNS**, **Clear /etc/hosts** or **Remove from local DNS**, copy/open node aliases (`*.<id>.clusterdeck.internal`) and the bastion FQDN, copy/open each endpoint in the browser, zone approval, Reveal login |
| Trust | New / Trusted / Rotated status and warnings for discovered CAs, **Trust CA** (for Rotated, **Update Trust**: untrust, then trust), removing trust |
| Kubeconfig | Reveal this Profile's managed kubeconfig in Finder, **Merge to ~/.kube/config** (backs up, merges, and switches current-context to this Profile), jump to the Kubeconfig screen |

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
| Contexts | Context name, cluster server, user, and a current marker. The switch button changes only `current-context`. **Delete** asks for confirmation, writes a backup, and removes only the context entry (if it was current, the first remaining context becomes current, or `current-context` is removed when none remain). Cluster and user entries stay |
| Backups | Backups in `~/.kube/bak/` (file name, modified time, size). **Move current config to ~/.kube/bak** *moves* the current file, so `~/.kube/config` is gone afterwards. Restore backs up the current file first and then overwrites it. Delete, and reveal the backup folder in Finder |
| Managed | Per Profile: whether `~/.clusterdeck/kubeconfigs/<id>.yaml` exists, its server, and size. Reveal in Finder |
| Trusted CAs | CAs trusted across all Profiles (CN, Profile, expiry, trusted date) and removal |

Backup files are named `config.<YYYYMMDD_HHMMSS>` (local time), with nanoseconds appended if a name already exists in the same second. Before restoring, the backup is checked to parse as kubeconfig YAML. Merge, context deletion, and restore all write a backup first, and files are written to a temp file and renamed.

## Settings

Two fields choose the browser and the terminal for SSH, each starting with the system default. Installed apps are found by bundle id through Spotlight (`mdfind`) first, then fixed locations such as `/Applications`, `/System/Applications/Utilities`, and `~/Applications`. After installing an app, use **Rescan installed applications** to find it. For the supported app list see [Getting started](/oss/en/clusterdeck/getting-started).
