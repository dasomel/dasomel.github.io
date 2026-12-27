---
title: ClusterDeck Infrastructure and Local VMs
description: Observing Colima, VirtualBox, VMware Fusion, and Vagrant VM inventory, Set up cluster, Colima/Lima lifecycle, starting Vagrant VMs, and delete.
project: ClusterDeck
path: clusterdeck/infrastructure
order: 1453
lastModified: 2026-12-27
---

# ClusterDeck Infrastructure and Local VMs

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

In v0.5.0 the formerly separate InfraDeck was absorbed into ClusterDeck (ADR-0008). The Infrastructure screen (`⌘2`) observes local VMs on the Mac per provider and lets you create a Profile straight from an observed environment. No standalone `infradeck` CLI ships, to avoid widening the public Rust library API.

## What each provider reports

Discovery commands are read-only and run under `run_bounded` (10-second timeout, 2 MiB per stream, no shell). Install only the providers you use.

| Provider | Discovery source | Data | Limitations |
|---|---|---|---|
| Colima | `colima list --json` | Profile, state, CPU/RAM/disk capacity, data-disk usage, creation time, address | Kubernetes status from the shared detection below |
| VirtualBox | `VBoxManage list vms`, `showvminfo`, `showmediuminfo`, `guestproperty` | Registered VM, UUID, state, CPU/RAM, disk capacity/usage, creation time, guest IPs while running | IP only when the guest reports one |
| VMware Fusion | bundled `vmrun -T fusion list`, VMX files | Running VMs, CPU/RAM, VMDK capacity/usage, creation time, `getGuestIPAddress` | Stopped standalone VMs are not listed; IP needs VMware Tools |
| Vagrant | `vagrant global-status`, `.vagrant/.../id`, `vagrant ssh-config` | Project, state, orchestrator/runtime relationship, VMX/disk data for VMware | Entries whose project or `.vagrant` is gone are `stale` |

The top of the screen shows provider status (available / not-installed / error) and totals comparing the CPU, memory, and disk allocated to running VMs with host capacity. You can filter by name, environment, or IP.

## Identity and address rules

- **Merge only on exact id**: runtime (VirtualBox, VMware) and orchestrator (Vagrant) observations merge only when `runtime:runtime_id` matches exactly. Machines are never merged by name.
- **Vagrant state correction**: the cached `global-status` is checked against actual provider state; entries that are really stopped become `stopped`, and entries whose `.vagrant` metadata is gone become `stale`.
- **VMware Vagrant addresses**: static IP first, then the private IP probed over SSH, then the ssh-config address. Floating VIPs (kube-vip, keepalived; `deprecated` or `/32` addresses) are ignored (v0.8.1). Other providers keep their previous order.
- **k3s inside Colima**: when Colima's own Kubernetes is disabled and k3s is installed in the guest, discovery finds `/etc/rancher/k3s/k3s.yaml` in the guest and uses it as the kubeconfig source (v0.8.1).

## Kubernetes detection

Inventory detection uses evidence only and never reads credentials. It compares against server hosts in local kubeconfigs and, for running VMs with an IP that do not match, sends a 500 ms TCP probe to port 6443. Results are `kubeconfig server`, `API server reachable (6443)`, `not detected`, or `unknown` for VMs that are not probed because they have no IP or are not running.

Separately, detection for a Profile (the editor's **Detect local VM** and Set up cluster) since v1.0.1 uses key-auth SSH into running guests only to check whether a kubeconfig file exists: k3s, RKE2, kubeadm, and k0s for Lima and Vagrant, k3s for Colima (Set up cluster uses the k3s path for Colima as is). Detection commands are time-bounded.

## Set up cluster

Vagrant and Colima environment groups get a **Set up cluster** button. Pressing it saves and selects the Profile immediately (superseding ADR-0005 D1, editor prefill only, for this flow).

- Profile ids are deterministic: Vagrant uses `vagrant-<basename slug>-<6 hex of the project path sha256>`, Colima uses `colima-<name slug>`. Names follow `<name> (<Provider>)` (v0.8.0).
- For Vagrant, the control plane is the machine where a kubeconfig file is found (a name such as `master`, `control`, or `cp` wins among several); otherwise the name rule, then the first host.
- A Vagrant Profile records its project directory as `local_runtime`, so Connect re-resolves the SSH endpoint. If exactly one Profile is already bound to the same environment (even under another id), it is updated and keeps its settings.
- If a Profile with the same id exists, only `hosts[].address` and `port` are updated and missing hosts appended; custom settings, trusted CAs, and kubeconfig definitions are kept.
- If a Profile with a different id already uses the same IP and port, ClusterDeck refuses with an error instead of overwriting it.
- Older `vagrant-<project>` Profiles from the earlier detection flow are updated in place only when host names match exactly and every host key lives in that project's `.vagrant/machines/`.

## Local Runtime panel

The Local Runtime panel on the Infrastructure screen lists Colima, Lima, and Vagrant instances and offers these actions for Colima/Lima only (ADR-0007):

- Start / Stop / Restart (a per-instance lock rejects concurrent operations; Stop and Restart ask for confirmation)
- Open a VM shell
- Open a host shell scoped to the instance's Docker/kube context — without running a global `docker context use` or `kubectl config use-context`
- Copy runtime info as plain text (this one is also offered for Vagrant instances)

Every action re-checks the instance name against a fresh discovery listing, so an arbitrary name from the UI never reaches CLI argv. When a Colima/Lima restart changes the SSH port, the stored host and `~/.clusterdeck/ssh/<id>.conf` are updated together, and with the VM stopped, Connect, Test, and SSH session fail fast with a "start it first" error (v0.8.3).

## Starting a stopped Vagrant VM (v1.0.1)

For a Profile bound to a Vagrant project, **Start VM** in the Connection Doctor runs `vagrant up` after confirmation (no machine name, `VAGRANT_CWD=<project dir>`). It starts every autostart machine of the project, evaluates the `Vagrantfile` (provisioners included), and can take several minutes (bounded at 10; on expiry the process is killed, which can leave machines half-provisioned). The Local Runtime panel has no Start/Stop/Restart or shell for Vagrant ([ADR-0012](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/adr/0012-local-runtime-delete.md)).

## Delete (v0.9.0)

Deletes cannot be undone, so ADR-0012 tightly defines target identity and confirmation.

| Where | Targets | Execution |
|---|---|---|
| Local Runtime panel | Colima / Lima instances | `colima delete --force --profile <name>` (no `--data`, so the data disk is kept), `limactl delete --force <name>` |
| Inventory row | Colima profiles, Vagrant machines (running or stopped) | For Vagrant, `vagrant destroy -f <machine name>` with `VAGRANT_CWD=<project dir>` |
| Environment group | Every machine of one environment group | Each machine is re-checked right before it is destroyed; the run stops at the first mismatch |

- Two-step confirmation: the dialog explains the consequence, then requires typing the exact name. It lists the real targets, and if state changes before you confirm, nothing is deleted.
- Vagrant machines are identified by (project directory, machine name), not by id, because Vagrant resolves ids by prefix and could hit the wrong VM. The destroy runs only when the local `.vagrant` identity matches the confirmed plan and the name is not a prefix of another Vagrant id, with a pinned Vagrant environment.
- Removing a stale Vagrant entry uses `vagrant global-status --prune`, which removes every stale cache entry, so the dialog lists all of them.
- Delete and Start/Stop/Restart share one lock and exclude each other.

## Demo mode

A synthetic inventory (a 3-node Vagrant/VMware cluster) lets you explore the app without running any host CLI. On demo data, Set up cluster is disabled ("nothing to connect") and no local state changes.

## Not yet implemented

Per `docs/ROADMAP-infrastructure.md`: observing stopped standalone VMware Fusion VMs, per-field source/freshness recording, and versioned credential-free manifest import. VirtualBox and VMware Fusion VMs are observed only, with no lifecycle actions.
