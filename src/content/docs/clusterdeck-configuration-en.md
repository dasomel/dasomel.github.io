---
title: ClusterDeck Profile Configuration Reference
description: profiles.yaml fields and defaults, validation rules, kubeconfig candidate paths, generated SSH aliases, environment variables, what Profile deletion cleans up, and downgrade notes.
project: ClusterDeck
path: clusterdeck/configuration
order: 1456
lastModified: 2026-12-27
---

# ClusterDeck Profile Configuration Reference

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

Profiles are usually created in the Clusters screen editor or with Infrastructure's Set up cluster, but the store itself is one file, `~/.clusterdeck/profiles.yaml`. This page lists that file's fields, the defaults and validation rules the app applies, and the surrounding files a Profile touches, as the code defines them.

## File shape

Under `profiles:` sits a **map keyed by Profile id**. The key is the id, so the body has no `id` field.

```yaml
profiles:
  cka-lab:
    name: CKA Lab
    hosts:
      - name: cka-m1
        address: 192.0.2.10
        port: 22
        user: root
        identity_file: ~/.ssh/cka
        auth: key
    bastion: null
    bootstrap:
      enabled: false
      retries: 3
      retry_delay_secs: 5
    kubeconfig:
      remote_path: /etc/kubernetes/admin.conf
      control_plane: cka-m1
      local_path: ~/.clusterdeck/kubeconfigs/cka-lab.yaml
      context: cka-lab
    manage_hosts_file: false
    host_mapping: local_dns
    trusted_cas: []
```

The addresses are documentation example ranges.

- The older shape, a `profiles:` **list**, is read only; every save is refused while the file is in that shape (with an error asking you to convert it to a map keyed by profile id).
- A save replaces only the known keys of the edited Profile and writes unknown keys and other Profile entries back unchanged. Comments and formatting are not preserved (a stated limitation in `profile_document.rs`).
- Entries that fail validation are left out of the list but never removed from the file.

## Fields

### Profile

| Key | Type | Default | Meaning |
|---|---|---|---|
| `name` | string | (required) | Display name |
| `hosts` | list | `[]` | Node hosts. The editor requires at least one |
| `bastion` | object or `null` | `null` | Jump host. When set, every host goes through it |
| `bootstrap` | object | `enabled: false`, `retries: 3`, `retry_delay_secs: 5` | Deploys a public key with a one-time password. `retries` and `retry_delay_secs` also set the total number of Connect's per-host SSH probe attempts (minimum 1) and the interval between them (Test connection tries once) |
| `kubeconfig` | object or `null` | `null` | The remote kubeconfig to fetch |
| `host_mapping` | `off` / `hosts` / `local_dns` | `off` | Name resolution mode ([Name resolution and local DNS](/oss/en/clusterdeck/local-dns)) |
| `manage_hosts_file` | bool | `false` | Legacy key. Read only when `host_mapping` is absent; written as `true` alongside it when `host_mapping == hosts` |
| `approved_dns_zones` | list of strings | omitted when empty | Approved local DNS ingress zones |
| `trusted_cas` | list | `[]` | Records of CAs trusted in the login keychain |
| `gateway_address` | IP | omitted when unset | IP every discovered endpoint maps to |
| `sso_username_template` | string | omitted when unset (acts as `{key}`) | Keycloak realm username mapping |
| `local_runtime` | object | omitted when unset | Origin of a Profile created from Colima/Lima/Vagrant |

### `hosts[]` and `bastion`

| Key | Default | Meaning |
|---|---|---|
| `name` | (required) | Host name, used in the SSH alias and node alias |
| `address` | (required) | IP or host name |
| `port` | `22` | SSH port |
| `user` | (required) | SSH user |
| `identity_file` | none | Private key path. Empty means OpenSSH's default behavior |
| `auth` | `key` | Hosts only. `key` or `password`. `password` is rejected for a Profile with a bastion |

`bastion` has the same shape without `auth`.

### `kubeconfig`

| Key | Meaning |
|---|---|
| `remote_path` | Remote path tried first. Required in the editor; an empty string in the file means only the candidate list below is tried |
| `control_plane` | `name` of the host to read the kubeconfig from |
| `local_path` | Auto-managed value the editor fills as `~/.clusterdeck/kubeconfigs/<id>.yaml` |
| `context` | Context name after normalization. The editor's **Import from local kubeconfig → Load contexts** lets you pick a context name from the local kubeconfig |

`remote_path` is tried first; if it fails, these candidates are read in order:

```text
/etc/rancher/k3s/k3s.yaml
/etc/rancher/rke2/rke2.yaml
/etc/kubernetes/admin.conf
/var/lib/k0s/pki/admin.conf
~/.kube/config
/var/lib/microk8s/credentials/client.config
```

### `trusted_cas[]`

Values ClusterDeck records when it adds trust; not meant for hand-editing: `secret_ref`, `fingerprint_sha256`, `fingerprint_sha1`, `subject_cn`, `not_after`, `trusted_at`. The fingerprints drive each CA's `New` / `Trusted` / `Rotated` status ([Endpoints, CA trust, and service login](/oss/en/clusterdeck/endpoints)).

### `local_runtime`

`provider` (`colima`, `lima`, or `vagrant`) and `instance`. `instance` is the instance name for Colima/Lima and the absolute project directory for Vagrant. When present, the VM's current SSH address and port are re-resolved before every Connect and Test (for Vagrant, `vagrant ssh-config` runs only when `Vagrantfile` and `.vagrant/machines/` exist). Filling a Colima/Lima/Vagrant host with the editor's **Detect local VM**, or creating the Profile with Set up cluster, records it. A Profile mixing hosts from several Vagrant projects is not bound.

## Editor sections and fields

In v1.0.1 the editor opens as a sheet from the Clusters screen, and each section maps to these fields.

| Section | Inputs | Field |
|---|---|---|
| Profile Identity | Profile name, Profile ID (fixed after creation) | `name`, map key |
| Hosts | Name, Address, Port, User, Identity file (disabled for Password auth), Auth | `hosts[]` |
| Bastion | **Use a bastion host** | `bastion` |
| Bootstrap | **Enable password bootstrap**, Retries, Retry delay (seconds) | `bootstrap` |
| Kubeconfig | **Fetch kubeconfig from this profile**, Remote path (default `/etc/kubernetes/admin.conf`), Control plane host, Context name | `kubeconfig` |
| Networking | Host name mapping (Off / Manage /etc/hosts file entries / Local DNS), Gateway public address | `host_mapping`, `gateway_address` |
| Single sign-on | SSO username template | `sso_username_template` |

Closing with unsaved changes asks whether to discard them. The core re-validates on save and its error text is shown as is.

## Validation rules

These rules apply on save (and when the file is read).

| Target | Rule |
|---|---|
| Profile id | Letters, digits, `-`, `_`, at most 64 characters. The editor allows only lowercase when creating |
| Host/bastion `name`, `user`, `address`, `identity_file` | Non-empty, no leading `-`, no newlines |
| `gateway_address` | Must be an IP; unspecified addresses such as `0.0.0.0` and `::` are rejected |
| `sso_username_template` | Exactly one `{key}`, everything else letters, digits, `.` `_` `@` `-`, at most 64 bytes |
| `local_runtime.instance` | Colima/Lima: starts with a letter or digit; letters, digits, `.` `_` `-`; at most 64 characters. Vagrant: an absolute path with no `..` or control characters that, if it exists, equals its canonical form (no symlinks) |
| `kubeconfig.remote_path` | Empty is allowed. Otherwise starts with `/` or `~/`, no `'` `\` `!`, control characters, or `..` segments, at most 4096 characters. Rejected only at save time; an older stored value never makes a Profile disappear from the list |
| Local DNS zone | Lowercase, at least three labels, ends in a private TLD ([Name resolution and local DNS](/oss/en/clusterdeck/local-dns)) |

The editor also requires a name, address, and user for every host, the same three for the bastion when enabled, and the remote path, control plane, and context when the kubeconfig is enabled. Empty port and bootstrap number fields are saved as 22, 3, and 5.

## Generated SSH config

`~/.clusterdeck/ssh/<id>.conf` is rewritten on Connect, when opening an SSH session, and when a `local_runtime` Profile's SSH address or port is found to have changed.

| Alias | Target |
|---|---|
| `<id>-<host name>` | Each host, through a `ProxyCommand` when a bastion is set |
| `<id>-bastion` | The bastion |

Every block carries `StrictHostKeyChecking accept-new`, so a terminal can use names like `ssh cka-lab-cka-m1` directly. The SSH button on the Nodes tab opens `ssh <alias>` in the terminal chosen in Settings (with no terminal chosen, it hands `ssh://<alias>` to the system default handler). Before opening it checks the host key once so a recreated VM's stale known_hosts entry is pruned.

## Environment variables

ClusterDeck has no environment variables of its own; it reads these standard ones (for the build script's `CLUSTERDECK_SIGN_IDENTITY`, see [Getting started](/oss/en/clusterdeck/getting-started)). Note that an app launched from Finder or the Dock does not inherit your shell environment.

| Variable | Used by |
|---|---|
| `KUBECONFIG` | Infrastructure's Kubernetes detection compares the servers in every `:`-separated path. The editor's Load contexts reads only the first path. Falls back to `~/.kube/config` |
| `COLIMA_HOME` | Location of Colima data disk details |
| `VAGRANT_HOME` | Location of the machine index used for identity checks before a Vagrant delete (default `~/.vagrant.d`) |

The Kubeconfig screen and Merge always target `~/.kube/config`, regardless of `KUBECONFIG`.

## What deleting a Profile cleans up

Deleting a Profile on the Clusters screen also removes:

- This Profile's marker block in `/etc/hosts` (if any)
- `~/.clusterdeck/ssh/<id>.conf` and `~/.clusterdeck/kubeconfigs/<id>.yaml`
- A running SSH API tunnel and the verification result in `state.json`
- This Profile's entries in the endpoint cache
- For a `local_dns` Profile, it re-applies local DNS so the Profile's zones are withdrawn

Contexts already merged into `~/.kube/config` and CAs trusted in the login keychain are not removed. Clean those up separately on the Contexts and Trusted CAs tabs of the Kubeconfig screen if needed.

## Upgrades and downgrades

Per `docs/COMPATIBILITY.md`, upgrades never wipe `~/.clusterdeck/`, and new fields carry defaults so older files keep loading. The SwiftUI move in v0.10.0 did not change the on-disk profile or state formats, and v1.0.1 adds an optional recreation-notice field to the status (older builds ignore it and drop it on their next save).

- **Going back below 0.5.0**: older versions do not know `host_mapping`. Because ClusterDeck keeps writing `manage_hosts_file`, Hosts-mode Profiles keep working, but Local DNS mode is treated as Off. The `~/.clusterdeck/profiles.yaml.pre-local-dns.bak` kept by the 0.5.0 migration can be restored.
- **Going back below 0.4.0**: isolated kubeconfigs (`~/.clusterdeck/kubeconfigs/`) are not used, so you may need to press Connect again to fetch the kubeconfig.
- **Going back below 0.6.0**: node aliases are created as `*.clusterdeck.local` again.
- **Going back to a build without Vagrant support**: a `provider: vagrant` Profile is treated as invalid and hidden, and its data stays in `profiles.yaml`. While it is there, such a build keeps resolver protection on and refuses to create a Profile from an environment. Upgrade again, or remove that Profile's `local_runtime` block.
