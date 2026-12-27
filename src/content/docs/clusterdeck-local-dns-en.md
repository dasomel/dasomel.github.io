---
title: ClusterDeck Name Resolution and Local DNS
description: The three host_mapping modes, the managed /etc/hosts block, and a built-in local DNS responder that also works for Safari.
project: ClusterDeck
path: clusterdeck/local-dns
order: 1454
lastModified: 2026-12-27
---

# ClusterDeck Name Resolution and Local DNS

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

How the Mac resolves cluster node and ingress host names is chosen per Profile with `host_mapping`. It replaced the old `manage_hosts_file: bool` in v0.5.0; existing files migrate automatically and a one-time backup is kept at `~/.clusterdeck/profiles.yaml.pre-local-dns.bak`.

| Mode | `host_mapping` | Mechanism | Admin prompt | Safari / URLSession |
|---|---|---|---|---|
| Off | `off` | No name mapping | None | n/a |
| Hosts | `hosts` | Per-Profile marker block in `/etc/hosts` | On every IP or endpoint change | Depends on the macOS setup |
| Local DNS | `local_dns` | User LaunchAgent responder + `/etc/resolver/<zone>` | Only when the zone set changes | Works |

## Why local DNS exists

macOS resolves names along two paths. libinfo (`getaddrinfo`), used by terminal tools, `curl`, `kubectl`, Chrome and others, honors `/etc/hosts`, but the Network.framework path used by Safari and `URLSession` ignores `/etc/hosts` on some setups. The result is an ingress host that works in the terminal but not in Safari. Both paths honor `/etc/resolver/<zone>`, so ClusterDeck uses those files to delegate zones to a loopback responder (ADR-0011).

## Hosts mode

- Nodes and the bastion get names of the form `<host>.<profile-id>.clusterdeck.internal`.
- Writes are confined to the `# >>> ClusterDeck BEGIN (profile: <id>) >>>` … `END` block, with one admin prompt per Connect. Cancelling the prompt fails only that stage; the rest of the pipeline continues.
- Right after the write, in the same privileged step, ClusterDeck flushes the DNS cache with `dscacheutil -flushcache` and an `mDNSResponder` HUP.
- When two Profiles map the same ingress host, the Endpoints tab shows which block wins and which loses, and **Resolve…** clears the shadowed blocks.
- Endpoints map to the cluster's LoadBalancer IP (or the control-plane address as a fallback). When that is wrong, as with private nodes behind an external LB, set the Profile's `gateway_address` (IP only) to send every discovered endpoint to that IP. For a local runtime whose ingress VIP is not routable from the Mac, `127.0.0.1` can target a host-side listener (ADR-0010).

## Local DNS mode

### Zones

- **Node alias zone**: a `local_dns` Profile automatically gets a `<label>.clusterdeck.internal` zone (the label is derived from the Profile id). No approval needed.
- **Ingress zones**: domains of discovered endpoints are served only after approval. The Endpoints tab has an Approve button per zone in the Suggested zones strip and on each endpoint row, usable without a prior Sync. Approving installs `/etc/resolver/<zone>` behind one admin prompt.
- **Private-TLD rule**: a zone must be lowercase ASCII with at least three labels and end in `.internal`, `.test`, `.example`, `.local`, `.home.arpa`, `.localhost`, or `.invalid`, so a tenant's ingress (say, `github.com`) cannot hijack a public domain. `clusterdeck.internal` and the legacy `clusterdeck.local` are reserved and cannot be approved.
- **One owner Profile per zone**: if several Profiles claim the same zone, it enters a conflict state and is not served.

### What gets installed

```text
~/Library/LaunchAgents/com.clusterdeck.dns.plist   # RunAtLoad, KeepAlive, runs as the user
~/.clusterdeck/bin/clusterdeck-dns                 # responder binary
~/.clusterdeck/dns/zones.json                      # zones and A records
~/.clusterdeck/dns/status.json, generation, endpoints.json
/etc/resolver/<zone>                               # marker + nameserver 127.0.0.1 + port 15353
```

The responder answers authoritatively on `127.0.0.1:15353` for approved zones only and does no recursion. Records live in the user-owned `zones.json`, so IP or endpoint changes need no admin prompt.

### Safeguards

- **Marker ownership**: resolver files without `# managed by ClusterDeck (profile: <id>)` are never modified; a foreign file with the same name only raises a warning.
- **Make-before-break**: resolver writes and hosts additions run before any removal in a single privileged script, so a failure midway still leaves a working mapping. Each file is written atomically as root.
- **Ownership gate**: resolver files are written or kept only while the LaunchAgent PID matches the actual loopback listener, because a resolver pointing at a dead responder stalls lookups for about 30 seconds. If the responder is gone or another process holds the port (D-DEAD), ClusterDeck prompts to remove the dangling resolver files.
- **Unprivileged recovery first (v1.0.1)**: at app start, when there is a `local_dns` Profile and a ClusterDeck resolver file, the app self-tests the binary, installs it with the plist, and reloads the LaunchAgent without privilege before removing any resolver file. The D-DEAD cleanup runs only if the responder still does not own the port; a confirmed other process on the port skips straight to it. Connect makes the same single recovery attempt for a dead agent and never prompts or removes files.
- **Startup wait**: after login or reboot the app can start before the LaunchAgent, so it waits up to 30 seconds for the responder before treating it as dead (v0.7.0).
- **Binary self-test**: a responder candidate must pass a side-effect-free `--dns-responder-selftest` (5-second bound) before it replaces the installed binary (v0.6.1; the comparison bug was fixed in v0.7.1).
- **Scoping**: on save, Sync, and delete, `/etc/resolver` changes are limited to that Profile, and invalid Profiles put ClusterDeck in a protection mode that blocks global cleanup.
- **Partial discovery**: when endpoint discovery fails or only partly succeeds, the last records are kept per resource kind and a warning is shown.

### From `.local` to `.internal` (v0.6.0, BREAKING)

macOS waits about 5 seconds on every negative answer (NXDOMAIN) under mDNS `.local` (measured 5003–5043 ms versus 1–2 ms under `.internal`). Node aliases and Profile zones therefore moved from `*.clusterdeck.local` to `*.clusterdeck.internal`. The next apply removes ClusterDeck's own legacy resolver files and hosts lines (one admin prompt); bookmarks, SSH settings, and scripts that use the old names must be updated by hand.

## Troubleshooting

```bash
launchctl print gui/$(id -u)/com.clusterdeck.dns
cat ~/.clusterdeck/dns/status.json
dig @127.0.0.1 -p 15353 <host>.<zone>
cat ~/.clusterdeck/dns/agent.err.log
```

The Endpoints tab shows the name-resolution mode, whether the responder runs with its PID and generation, and each zone's state (served, not served, owned by another Profile, conflict).

## Manual removal

Remove the resolver files before stopping the responder so lookups do not stall.

```bash
for f in /etc/resolver/*; do
  if [ -f "$f" ] && [ ! -L "$f" ] && head -n 1 "$f" | grep -q "^# managed by ClusterDeck (profile: "; then
    sudo rm "$f"
  fi
done
sudo dscacheutil -flushcache
sudo killall -HUP mDNSResponder
launchctl bootout gui/$(id -u)/com.clusterdeck.dns 2>/dev/null || true
rm -f ~/Library/LaunchAgents/com.clusterdeck.dns.plist ~/.clusterdeck/bin/clusterdeck-dns
rm -rf ~/.clusterdeck/dns
```

## Responder binary and arguments

`~/.clusterdeck/bin/clusterdeck-dns` is not a separate program but a copy of the ClusterDeck app executable (the SwiftUI binary), which handles the arguments below before creating any UI. It is copied again only when its SHA-256 differs, and the same executable runs as the responder instead of the GUI when given these arguments:

| Argument | Default | Meaning |
|---|---|---|
| `--dns-responder` | - | Responder mode |
| `--zones <path>` | (required) | Zone and A-record file (`zones.json`) |
| `--status <path>` | `status.json` next to the zones file | Where status is written |
| `--port <port>` | `15353` | Loopback listening port |
| `--dns-responder-selftest` | - | Must be used alone. Changes nothing, prints `clusterdeck-dns-responder-ok v1`, and exits |

The LaunchAgent plist runs the binary as `--dns-responder --zones ~/.clusterdeck/dns/zones.json --status ~/.clusterdeck/dns/status.json --port 15353` and sends standard error to `~/.clusterdeck/dns/agent.err.log`.

## Real-Mac verification scripts

Per the CHANGELOG, some local DNS lifecycle paths (the agent surviving logout/login, port-squatter cleanup, cancelling the admin prompt, removing the last local DNS Profile) are covered by unit tests but not yet verified on a real Mac (#95). The repository's `scripts/` directory has scripts for this. None of them use `sudo` or write to `/etc`, `~/.clusterdeck`, or `~/Library`.

| Script | Purpose |
|---|---|
| `test-real-mac-local-dns.sh [--teardown] [--expect-failure <host>]... [<host>[=<ipv4>]]...` | Read-only checks: the LaunchAgent is running, `status.json`, ownership of port 15353, managed resolver files, `dig`, then the Safari-path probe. `--teardown` checks that the agent, port, and resolver files are all gone after **Remove from local DNS**. `CLUSTERDECK_DNS_DIR` overrides the dns directory |
| `verify-local-dns-lifecycle.sh <command>` | Guided run of the #95 items: `snapshot`, `restore-check <dir>`, `item1-before` / `item1-after <dir>` (logout/login), `item3` (port squatter; after an explicit `y` it boots out the agent and starts a temporary squatter), `item4` (cancelled prompt), `item5` (removing the last Profile), `safari`. Privileged changes are left to the UI |
| `verify-safari-resolution.swift <hostname> [--expect-ip <ipv4>] [--expect-failure]` | Checks resolution through the Network.framework / URLSession path. Exit codes: 0 pass, 2 resolver stall, 3 wrong IP, 4 unexpected result, 5 URLSession probe failed |

```bash
scripts/test-real-mac-local-dns.sh argocd.lab.example.internal=192.0.2.20
swift scripts/verify-safari-resolution.swift argocd.lab.example.internal --expect-ip 192.0.2.20
```

Snapshots contain private infrastructure data, so keep them local.
