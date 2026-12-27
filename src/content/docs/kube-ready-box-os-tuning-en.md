---
title: OS Tuning Reference
description: The sysctl values, resource limits, kernel modules, packages, time sync, disk/NIC tuning and in-box info files that the Ubuntu and Rocky boxes get at build time.
project: Kube-Ready-Box
path: kube-ready-box/os-tuning
order: 1405
lastModified: 2026-12-28
---

# OS Tuning Reference

> Based on Kube-Ready-Box v0.3.10 (released 2026-12-27) · checked 2026-12-28

This page lists, file by file, the OS settings that the Packer provisioning scripts (`packer/scripts/`) put into the boxes. For the execution order see [System Architecture](/oss/en/kube-ready-box/architecture). All values come from the v0.3.10 scripts.

## Kernel parameters (sysctl)

### `/etc/sysctl.d/99-k8s-tuning.conf` (`02-os-tuning.sh`, Ubuntu and Rocky)

| Area | Key | Value |
|---|---|---|
| Socket backlog | `net.core.somaxconn`, `net.core.netdev_max_backlog` | 65535 |
| Socket buffers | `net.core.rmem_max`, `net.core.wmem_max` | 16777216 |
| | `net.core.rmem_default`, `net.core.wmem_default` | 262144 |
| TCP memory | `net.ipv4.tcp_rmem`, `net.ipv4.tcp_wmem` | `4096 262144 16777216` |
| TCP connections | `net.ipv4.tcp_max_syn_backlog` | 65535 |
| | `net.ipv4.tcp_tw_reuse` / `tcp_fin_timeout` | 1 / 15 |
| TCP keepalive | `tcp_keepalive_time` / `_probes` / `_intvl` | 300 / 5 / 15 |
| MTU probing | `net.ipv4.tcp_mtu_probing` | 1 |
| Memory | `vm.swappiness` | 0 |
| | `vm.overcommit_memory` / `vm.panic_on_oom` | 1 / 0 |
| | `vm.dirty_ratio` / `vm.dirty_background_ratio` | 40 / 10 |
| | `vm.min_free_kbytes` | 131072 |
| | `vm.max_map_count` | 1048576 |
| File system | `fs.file-max` | 2097152 |
| | `fs.inotify.max_user_watches` / `max_user_instances` | 524288 / 8192 |
| Processes | `kernel.pid_max` | 4194304 |
| ARP cache | `net.ipv4.neigh.default.gc_thresh1` / `2` / `3` | 4096 / 8192 / 16384 |
| conntrack | `net.netfilter.nf_conntrack_max` | 1048576 |
| | `nf_conntrack_tcp_timeout_established` / `_close_wait` | 86400 / 3600 |

The same file also carries CIS Benchmark style network hardening: `rp_filter=1`, ICMP redirects neither accepted nor sent (`accept_redirects`, `secure_redirects`, `send_redirects` = 0), source routing blocked (`accept_source_route=0`), `tcp_syncookies=1`, `icmp_echo_ignore_broadcasts=1`, `icmp_ignore_bogus_error_responses=1` and `log_martians=1`.

`vm.max_map_count=1048576` equals the Ubuntu 26.04 systemd default (`/usr/lib/sysctl.d/55-map-count.conf`); on 24.04 it raises the default of 65536.

### Kubernetes prerequisites (`04-k8s-prereq*.sh`)

| File | Content |
|---|---|
| `/etc/sysctl.d/k8s-network.conf` | `net.bridge.bridge-nf-call-iptables`, `net.bridge.bridge-nf-call-ip6tables`, `net.ipv4.ip_forward` = 1 |
| `/etc/sysctl.d/k8s-disable-ipv6.conf` | `disable_ipv6` = 1 for `all`, `default` and `lo` (IPv6 off) |
| `/etc/sysctl.d/20-apparmor.conf` (Ubuntu) | `kernel.apparmor_restrict_unprivileged_unconfined = 0`, only when the kernel has the key |

The box turns IPv6 off through sysctl. For an IPv6 or dual-stack cluster, remove or change that file and reboot.

## Resource limits

`/etc/security/limits.d/k8s.conf` sets soft and hard values for all users.

| Item | Value |
|---|---|
| `nofile` | 1048576 |
| `nproc` | 65535 |
| `memlock` | unlimited |

## Kernel modules and mounts

- `/etc/modules-load.d/k8s.conf`: `overlay`, `br_netfilter` (Rocky also adds `nf_conntrack` and `dm_mod`)
- `/etc/modules-load.d/iscsi.conf`: `iscsi_tcp`, with `iscsid` enabled (Ubuntu and Rocky)
- swap: `swapoff -a`, swap lines removed from fstab, the installer's `/swap.img` deleted
- bpffs: `bpffs /sys/fs/bpf bpf defaults 0 0` added to fstab
- `/etc/apt/keyrings` is created in advance for the Kubernetes apt repository (Ubuntu).

## Packages

### Removed or disabled (Ubuntu)

| Target | Action | Reason (per script comments) |
|---|---|---|
| `unattended-upgrades` | disabled, then purged | conflicts with kubelet Graceful Node Shutdown |
| `needrestart` | purged | Qualys LPE CVEs |
| `systemd-timesyncd` | disabled | replaced by chrony |
| `systemd-oomd` | disabled | Kubernetes does its own eviction |
| `auditd` | installed but disabled | for CIS; `max_log_file = 50`, `max_log_file_action = ROTATE`, `disk_full_action = SUSPEND` |

The build runs `apt-get full-upgrade`, then upgrades the kernel, AppArmor, sudo, OpenSSH, `libssh-4` and `libssl3t64` once more with `--only-upgrade`.

### Pre-installed tools (Ubuntu)

| Category | Packages |
|---|---|
| Base | `apt-transport-https`, `ca-certificates`, `curl`, `gnupg`, `lsb-release`, `software-properties-common`, `wget`, `vim`, `git`, `net-tools`, `rsync`, `open-vm-tools`, `chrony` |
| Kubernetes prerequisites | `socat`, `conntrack`, `ipset`, `ipvsadm`, `ebtables`, `open-iscsi`, `cryptsetup`, `dmsetup` |
| Kubernetes ecosystem | `jq`, `yq`, `bzip2`, `tar`, `bash-completion`, `nfs-common`, `sshpass`, `apparmor-utils` |
| Monitoring | `sysstat`, `iotop`, `iftop`, `nload`, `nethogs`, `dool` |
| Network diagnostics | `ethtool`, `tcpdump`, `nmap` |
| Performance / eBPF | `linux-tools-common`, `linux-tools-generic`, `linux-tools-$(uname -r)`, `bpfcc-tools`, `bpftrace` (when available) |

Two tools that are not distribution packages are pinned to a version and SHA-256 in the scripts.

| Tool | Pinned version | Installed to | Override |
|---|---|---|---|
| `yq` (mikefarah) | v4.55.1, amd64/arm64 checksums pinned | `/usr/local/bin/yq` | `YQ_VERSION`, `YQ_SHA256` |
| `dool` | 1.3.8 `.deb` | dpkg | `DOOL_VERSION`, `DOOL_SHA256` |

If the GitHub `releases/download` path fails, the script fetches the same asset once more through the `api.github.com` asset API. Either way it installs only after `sha256sum -c` passes, and it refuses to install on an architecture without a pinned checksum.

## Time sync

The boxes use chrony; the Ubuntu boxes add these servers (`iburst`) in `/etc/chrony/sources.d/kr-ntp.sources`: `time.bora.net`, `time.kriss.re.kr`, `ntp.kornet.net`, `ntp.ubuntu.com`. Outside Korea, edit that file.

## systemd and memory

- `/etc/systemd/journald.conf.d/size-limit.conf`: `SystemMaxUse=500M`, `SystemKeepFree=1G`, `MaxRetentionSec=1week`
- Transparent Huge Pages: `enabled` and `defrag` are written as `madvise`. This is a direct sysfs write, so it applies to the build VM only; no persistent config file is created.
- CFS scheduler tunables (`sched_min_granularity_ns` and similar) are not set, because kernel 6.6+ replaced CFS with EEVDF and those keys left sysctl.

## Disk (`05-disk-tuning*.sh`)

| Item | Content |
|---|---|
| Root growth | `kube-ready-growroot.service` grows the 16 GiB root LV to the whole disk on first boot, writes `/etc/vagrant-box/growroot.json` (`kube-ready-growroot/v1`) and then removes itself. |
| Mount options | `defaults` in fstab becomes `defaults,noatime,nodiratime`. |
| XFS boxes | `prjquota` added to the xfs root line, `rootflags=prjquota` added to GRUB `GRUB_CMDLINE_LINUX`, initramfs regenerated (Rocky uses `grubby` and `dracut`) |
| I/O scheduler | `none` (fallback `noop`) for `sd*` and `nvme*`, read-ahead 256 KB |

The I/O scheduler and read-ahead values are written to the build VM's sysfs; there is no persistent setting such as a udev rule. Check the live value on a booted node with `/sys/block/<disk>/queue/scheduler`.

## NIC (`06-nic-tuning.sh`)

On the default-route interface the script tries `ethtool` ring buffers `rx/tx 4096`, `tso/gso/gro on` and interrupt coalescing `rx-usecs/tx-usecs 50`. Virtual NICs that do not support a setting are skipped, and this too is applied at build time only.

Networking on the Ubuntu boxes is the netplan written by autoinstall (`packer/http/autoinstall-ext4`, `autoinstall-xfs`): DHCPv4 on interfaces named `en*`.

## In-box info files

| Location | Content |
|---|---|
| `/etc/vagrant-box/info.txt` | Box information and license notice (`license-info.sh`) |
| `/etc/update-motd.d/99-vagrant-box-info` (Ubuntu) / `/etc/motd` (Rocky) | Login banner with the OS name and a pointer to `cat /etc/vagrant-box/info.txt` |
| `/usr/local/bin/k8s-node-preflight` (Ubuntu) | Node preflight; see [Node Verification](/oss/en/kube-ready-box/verification) |

The build log keeps the output of `07-check-tuning.sh`, which prints swap, key sysctl values, ulimits, modules, the cgroup version and the disk scheduler/read-ahead. The script itself is not copied into the box.

## Rocky Linux 9 differences

The Rocky templates reuse `02-os-tuning.sh` and `06-nic-tuning.sh` as is and swap the rest for `-rocky` scripts.

- `rocky-tuning.sh`: sets SELinux to `enforcing` and creates `/.autorelabel`, enables `firewalld` and allows the `ssh` service, enables `NetworkManager`, installs `iptables-nft`. THP, `systemd-oomd` and journald settings match Ubuntu.
- Packages: `epel-release`, `iscsi-initiator-utils`, `cryptsetup`, `device-mapper`, `audit` (installed but disabled), the pinned `yq`
- Time sync: keeps the Rocky default NTP pool of the `chronyd` that Kickstart enables; no Korean NTP server file is added.
- `09-kernel-prune-rocky.sh`: after `dnf -y update`, keeps only the newest kernel by RPM version order and removes the rest. It runs before SBOM and package-list generation and fails the build if pruning goes wrong.
- `07-check-tuning.sh`, `09-k8s-node-preflight.sh` and `100-image-security-evidence.sh` are not in the Rocky templates. Rocky is checked with the repository's `rocky/preflight.sh`.
