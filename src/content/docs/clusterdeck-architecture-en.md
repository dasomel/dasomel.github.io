---
title: ClusterDeck Architecture
description: Local systems architecture across the SwiftUI shell, Rust core, OpenSSH, kubeconfig, local DNS, and keychain trust boundaries.
project: ClusterDeck
path: clusterdeck/architecture
order: 1451
lastModified: 2026-12-27
---

# ClusterDeck Architecture

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

ClusterDeck keeps every security-sensitive local systems operation (process execution, file writes, network calls) in the Rust core, while the SwiftUI shell presents Profile and connection state. v0.10.0 replaced the Tauri 2 + React shell with a native SwiftUI shell ([ADR-0016](https://github.com/dasomel/clusterdeck/blob/v0.10.0/docs/adr/0016-rust-core-swiftui-native-shell.md)). The app no longer embeds a WebView or a Node toolchain, and the connection workflow, privileged operations, and on-disk profile/state formats were unchanged at that point. v1.0.1 also requires macOS 14 or later.

| Layer | Location | Role |
|---|---|---|
| SwiftUI shell (Swift 6) | `macos/ClusterDeckApp` | Main window and menu bar extra (`MenuBarExtra`), presentation |
| FFI | `crates/clusterdeck-ffi` | UniFFI bindings: one async `invoke(command, args_json)` plus `startup()` / `shutdown()` |
| Core | `crates/clusterdeck-core` | All services and command orchestration, with no UI framework dependency |

Command names and argument keys are strings at the boundary; the Swift `ClusterDeckAPI` wrapper is the single typed layer. At launch `startup()` reaps orphaned tunnels, restores tunnels, and runs the local DNS check; on quit `shutdown()` stops the tunnels. A panic inside a command comes back as an error instead of aborting the app.

v1.0.1 adds the `get_connect_progress` and `diagnose_profile` commands ([ADR-0017](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/adr/0017-connect-progress-and-doctor.md)). Progress is polled, not pushed, and the core keeps only an in-memory per-Profile log (at most 200 events) that Connect, Test, Verify, and kubeconfig fetch each reset. The Doctor only diagnoses: it writes no `profiles.yaml`, SSH config, hosts file, resolver file, or state, and starts no API tunnel. Messages never carry passwords, keys, tokens, or kubeconfig content.

<Mermaid chart={`flowchart TB
  UI["SwiftUI shell (Swift 6)<br/>Overview · Infrastructure · Clusters · Kubeconfig · Settings"]
  UI -->|UniFFI: invoke command, JSON| CORE
  subgraph CORE["Rust application core"]
    PROF["Profile store (lossless YAML)"]
    CONN["Connection: SSH · bootstrap · bastion · progress · doctor"]
    KUBE["Kubeconfig fetch · normalize · merge"]
    TUN["SSH API tunnel"]
    EP["Endpoint discovery · CA trust · service login"]
    DNS["Hosts block · local DNS"]
    INV["VM inventory · local runtime lifecycle"]
    UPD["Update check · app settings"]
  end
  CORE --> RUN["CommandRunner (bounded process execution)"]
  RUN --> TOOLS["ssh · kubectl · curl · security · osascript · colima · limactl · vagrant · VBoxManage · vmrun"]
  CORE --> FS["~/.clusterdeck/ and opt-in system files"]
`} />

## Services

Main modules under `crates/clusterdeck-core/src/services/`:

| Area | Modules | Role |
|---|---|---|
| Profiles | `store`, `profile_document`, `config` | Read/write `profiles.yaml`, schema migration |
| Connection | `ssh`, `ssh_config`, `discovery`, `verify`, `progress`, `recreate`, `doctor` | SSH probe and bootstrap, alias generation, `kubectl` verification, progress log, recreation detection, diagnosis |
| kubeconfig | `kubeconfig`, `kube_import` | Fetch and normalize, `~/.kube/config` merge and backups, reading existing contexts |
| Tunnel | `tunnel` | SSH local forwarding for API servers behind a bastion |
| Endpoints | `k8s_endpoints`, `endpoint_cache`, `ca_trust`, `service_login` | Endpoint discovery, CA trust, revealing logins |
| Name resolution | `hosts_file`, `resolver_files`, `local_dns` | `/etc/hosts` block, `/etc/resolver`, DNS responder |
| Infrastructure | `inventory`, `local_runtime*` | VM inventory, Colima/Lima lifecycle, starting Vagrant projects, delete plans |
| Other | `update_check`, `app_settings`, `clipboard`, `validate`, `process` | Update check, browser/terminal settings, input validation, process execution |

## Process execution boundary

Every external command goes through `CommandRunner` and runs as argv, never as a built shell string. Discovery commands such as provider CLIs use `run_bounded`: a 10-second timeout, a 2 MiB cap on each of stdout and stderr, `LC_ALL=C`, null stdin, and `kill_on_drop`. Names joined into file paths pass `is_safe_path_segment`, which rejects `/`, `..`, a leading `-`, NUL, and newlines. v1.0.1 also bounds SSH processes (key auth: 15 s direct, 30 s through a bastion) and sends keepalives (`ServerAliveInterval=5`, `ServerAliveCountMax=2`, `ConnectionAttempts=1`) so an unresponsive VM cannot hang them.

An app launched from Finder or the Dock does not inherit the shell `PATH`, so ClusterDeck resolves CLIs from fixed directories and then the absolute entries of `$PATH`.

## SSH boundary

ClusterDeck uses native OpenSSH rather than its own SSH client. It never rewrites `~/.ssh/config`; it adds a single Include line and manages only its own files.

```text
~/.ssh/config
  Include ~/.clusterdeck/ssh/*.conf
```

- **Bastion**: since v0.5.0 generated configs use an explicit `ProxyCommand` instead of `ProxyJump`, because on Terminal's `ssh://` path OpenSSH 10.3 broke the implicit ProxyJump command. The bastion hop also carries the bastion's own key (`-i`, `IdentitiesOnly=yes`).
- **Auth mode**: per host, `key` (default) or `password`. Password mode passes the secret only through `sshpass -e` and the `SSHPASS` environment variable, never in argv, config, logs, or YAML, and is bounded by a 30-second timeout. Password mode is refused for Profiles with a bastion.
- **known_hosts**: when a recreated VM's host key changes, ClusterDeck prunes it with `ssh-keygen -R`; since v0.6.0 pruning is serialized process-wide so concurrent runs cannot undo each other's removals.

## Local runtime re-resolution

A Profile with `local_runtime` re-checks its current endpoint before SSH. Colima/Lima read the provider listing; Vagrant runs `vagrant ssh-config` (`VAGRANT_CWD`). A `Vagrantfile` is Ruby code, so it runs only when the directory is absolute, free of `..`, canonical, and holds both a `Vagrantfile` and `.vagrant/machines/`; otherwise the saved endpoint is used. The gate does not verify the file's content. A changed host key, endpoint, or cluster CA/API server that Connect healed is recorded in the status field `recreated` with host names, addresses, and ports only (CA and server are compared as in-memory hashes). The notice is kept for up to 7 days.

## kubeconfig boundary

ClusterDeck reads the kubeconfig from a remote control-plane host over SSH exec (`sudo -n cat`, falling back to `cat`), parses and validates it, then normalizes the endpoint and cluster/user/context names around the Profile. It reads the Profile's `remote_path` first and, if that fails, tries the default locations for k3s, RKE2, kubeadm, k0s, `~/.kube/config`, and MicroK8s in order (list in the [Profile configuration reference](/oss/en/clusterdeck/configuration)). Candidates without auth settings or with broken context references are skipped. The result lives at `~/.clusterdeck/kubeconfigs/<id>.yaml` (0600).

ClusterDeck does not write `~/.kube/config` on its own. When the user explicitly merges a Profile from the Clusters screen, it first writes a backup to `~/.kube/bak/` and upserts only that Profile's entries by name. For a Profile that is already merged, later Connect runs and tunnel restores refresh only that Profile's entries. The Kubeconfig screen switches and deletes contexts and restores or deletes backups.

## Bastion API tunnel

When the control plane sits on a private address behind a bastion, the fetched kubeconfig's server is unusable from the Mac. ClusterDeck starts a background `ssh -N -L 127.0.0.1:<port>:<host>:<port>` tunnel through the generated Profile SSH config and rewrites the stored kubeconfig server to loopback while keeping `tls-server-name` set to the original host.

- The local port is derived from an FNV-1a hash of the Profile id within a 1000-port range starting at 16443, with a fallback on collision.
- To protect loopback traffic, tunnels are used only with kubeconfigs that pin an inline CA certificate.
- Tunnel metadata lives in `~/.clusterdeck/tunnels/`. On startup ClusterDeck reaps orphaned tunnels with a PID-reuse check, then restores tunnels for previously connected bastion Profiles in the background. Tunnels live only while the app runs.

## Trust boundary (outside `~/.clusterdeck/`)

| Target | When | How |
|---|---|---|
| Login keychain | Opt-in per CA | Adds trust to the login keychain (never System), scoped to the SSL/TLS policy, behind a macOS auth prompt |
| `/etc/hosts` | `host_mapping: hosts` | Writes only the `# >>> ClusterDeck BEGIN (profile: <id>) >>>` marker block, via an admin prompt |
| `/etc/resolver/<zone>` | `host_mapping: local_dns` | Writes only files carrying `# managed by ClusterDeck (profile: <id>)` |
| `~/Library/LaunchAgents/com.clusterdeck.dns.plist` | When local DNS is used | User LaunchAgent, loopback responder on `127.0.0.1:15353` |
| `~/.ssh/config` | Always | One Include line |
| `~/.kube/config` | On explicit merge | Backup first, then upsert only that Profile's entries |

The only outbound call ClusterDeck makes on its own is the launch update check: one unauthenticated GET to the GitHub Releases API with no identifiers beyond `User-Agent: ClusterDeck/<version>`. A newer release is opened in the browser; nothing is installed.

## Local state

```text
~/.clusterdeck/
├── profiles.yaml      # Profile store (keeps unknown keys and invalid Profiles)
├── state.json         # verification cache (with recreation notice), tunnel targets
├── settings.json      # browser/terminal choice (0600)
├── ssh/<id>.conf      # per-Profile SSH config
├── kubeconfigs/<id>.yaml
├── tunnels/<id>.json
├── bin/clusterdeck-dns
└── dns/               # zones.json, status.json, generation, endpoints.json
```

`profiles.yaml` is written atomically (temp file, then rename), and saves carry a fingerprint so concurrent edits cannot overwrite each other. Unknown fields and Profiles that fail validation are kept across saves and deletes; while such Profiles exist, ClusterDeck runs in a protection mode that blocks sweeping resolver cleanup.

## Verification

The rail on the Clusters screen separates five steps:

```text
Discover → Bootstrap → SSH → Kubeconfig → Verify
```

If `kubectl` fails (for example when macOS Local Network Privacy blocks a Homebrew `kubectl`), Kubernetes verification retries once through `/usr/bin/curl`. That path verifies TLS with `--cacert` and never uses `-k`, ignores `~/.curlrc` (`-q`), and passes a bearer token through an owner-only header file instead of argv. Since v0.9.1, Test connection updates only the SSH step and keeps the last persisted Kubeconfig/Verify result. In v1.0.1, however, a stopped or unresponsive VM, or every checked host being unreachable, marks the saved status down so an old green result does not linger.
