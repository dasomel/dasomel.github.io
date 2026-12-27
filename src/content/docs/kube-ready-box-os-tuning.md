---
title: OS 튜닝 레퍼런스
description: Ubuntu·Rocky 박스에 빌드 시점에 들어가는 sysctl, 리소스 제한, 커널 모듈, 패키지, 시간 동기화, 디스크·NIC 튜닝과 박스 안 안내 파일 정리.
project: Kube-Ready-Box
path: kube-ready-box/os-tuning
order: 1405
lastModified: 2026-12-28
---

# OS 튜닝 레퍼런스

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-28 확인

Packer provisioning 스크립트(`packer/scripts/`)가 박스에 넣는 OS 설정을 파일 단위로 정리했습니다. 실행 순서는 [시스템 구조](/oss/kube-ready-box/architecture)를 참고하세요. 값은 모두 v0.3.10 스크립트 기준입니다.

## 커널 파라미터 (sysctl)

### `/etc/sysctl.d/99-k8s-tuning.conf` (`02-os-tuning.sh`, Ubuntu·Rocky 공통)

| 영역 | 키 | 값 |
|---|---|---|
| 소켓 대기열 | `net.core.somaxconn`, `net.core.netdev_max_backlog` | 65535 |
| 소켓 버퍼 | `net.core.rmem_max`, `net.core.wmem_max` | 16777216 |
| | `net.core.rmem_default`, `net.core.wmem_default` | 262144 |
| TCP 메모리 | `net.ipv4.tcp_rmem`, `net.ipv4.tcp_wmem` | `4096 262144 16777216` |
| TCP 연결 | `net.ipv4.tcp_max_syn_backlog` | 65535 |
| | `net.ipv4.tcp_tw_reuse` / `tcp_fin_timeout` | 1 / 15 |
| TCP keepalive | `tcp_keepalive_time` / `_probes` / `_intvl` | 300 / 5 / 15 |
| MTU 탐색 | `net.ipv4.tcp_mtu_probing` | 1 |
| 메모리 | `vm.swappiness` | 0 |
| | `vm.overcommit_memory` / `vm.panic_on_oom` | 1 / 0 |
| | `vm.dirty_ratio` / `vm.dirty_background_ratio` | 40 / 10 |
| | `vm.min_free_kbytes` | 131072 |
| | `vm.max_map_count` | 1048576 |
| 파일 시스템 | `fs.file-max` | 2097152 |
| | `fs.inotify.max_user_watches` / `max_user_instances` | 524288 / 8192 |
| 프로세스 | `kernel.pid_max` | 4194304 |
| ARP 캐시 | `net.ipv4.neigh.default.gc_thresh1` / `2` / `3` | 4096 / 8192 / 16384 |
| conntrack | `net.netfilter.nf_conntrack_max` | 1048576 |
| | `nf_conntrack_tcp_timeout_established` / `_close_wait` | 86400 / 3600 |

같은 파일에 CIS Benchmark 계열 네트워크 하드닝도 들어 있습니다. `rp_filter=1`, ICMP redirect 수신·전송 차단(`accept_redirects`, `secure_redirects`, `send_redirects` = 0), source routing 차단(`accept_source_route=0`), `tcp_syncookies=1`, `icmp_echo_ignore_broadcasts=1`, `icmp_ignore_bogus_error_responses=1`, `log_martians=1`입니다.

`vm.max_map_count=1048576`은 Ubuntu 26.04 systemd 기본값(`/usr/lib/sysctl.d/55-map-count.conf`)과 같은 값입니다. 24.04에서는 기본 65536에서 올리는 효과가 있습니다.

### Kubernetes 전제조건 (`04-k8s-prereq*.sh`)

| 파일 | 내용 |
|---|---|
| `/etc/sysctl.d/k8s-network.conf` | `net.bridge.bridge-nf-call-iptables`, `net.bridge.bridge-nf-call-ip6tables`, `net.ipv4.ip_forward` = 1 |
| `/etc/sysctl.d/k8s-disable-ipv6.conf` | `net.ipv6.conf.all`, `default`, `lo`의 `disable_ipv6` = 1 (IPv6 비활성) |
| `/etc/sysctl.d/20-apparmor.conf` (Ubuntu) | 커널에 키가 있을 때만 `kernel.apparmor_restrict_unprivileged_unconfined = 0` |

박스는 IPv6를 sysctl로 끕니다. IPv6나 dual-stack 클러스터를 쓰려면 이 파일을 지우거나 값을 바꾼 뒤 재부팅해야 합니다.

## 리소스 제한

`/etc/security/limits.d/k8s.conf`에 모든 사용자 대상 soft/hard 값을 둡니다.

| 항목 | 값 |
|---|---|
| `nofile` | 1048576 |
| `nproc` | 65535 |
| `memlock` | unlimited |

## 커널 모듈과 마운트

- `/etc/modules-load.d/k8s.conf`: `overlay`, `br_netfilter` (Rocky는 `nf_conntrack`, `dm_mod`도 추가)
- `/etc/modules-load.d/iscsi.conf`: `iscsi_tcp`, `iscsid` 활성(Ubuntu·Rocky)
- swap: `swapoff -a`, fstab의 swap 줄 삭제, 설치기가 만든 `/swap.img` 삭제
- bpffs: fstab에 `bpffs /sys/fs/bpf bpf defaults 0 0` 추가
- `/etc/apt/keyrings` 디렉터리를 미리 만들어 둡니다(Kubernetes apt 저장소 추가용, Ubuntu).

## 패키지

### 제거하거나 끈 것 (Ubuntu)

| 대상 | 처리 | 이유(스크립트 주석 기준) |
|---|---|---|
| `unattended-upgrades` | 비활성 후 purge | kubelet Graceful Node Shutdown과 충돌 |
| `needrestart` | purge | Qualys LPE CVE |
| `systemd-timesyncd` | 비활성 | chrony로 대체 |
| `systemd-oomd` | 비활성 | Kubernetes 자체 eviction 사용 |
| `auditd` | 설치하되 비활성 | CIS 대응용. `max_log_file = 50`, `max_log_file_action = ROTATE`, `disk_full_action = SUSPEND` 설정 |

빌드 중 `apt-get full-upgrade`를 실행하고, 커널·AppArmor·sudo·OpenSSH·`libssh-4`·`libssl3t64`는 `--only-upgrade`로 한 번 더 최신화합니다.

### 미리 설치된 도구 (Ubuntu)

| 분류 | 패키지 |
|---|---|
| 기본 | `apt-transport-https`, `ca-certificates`, `curl`, `gnupg`, `lsb-release`, `software-properties-common`, `wget`, `vim`, `git`, `net-tools`, `rsync`, `open-vm-tools`, `chrony` |
| Kubernetes 전제 | `socat`, `conntrack`, `ipset`, `ipvsadm`, `ebtables`, `open-iscsi`, `cryptsetup`, `dmsetup` |
| Kubernetes 생태계 | `jq`, `yq`, `bzip2`, `tar`, `bash-completion`, `nfs-common`, `sshpass`, `apparmor-utils` |
| 모니터링 | `sysstat`, `iotop`, `iftop`, `nload`, `nethogs`, `dool` |
| 네트워크 진단 | `ethtool`, `tcpdump`, `nmap` |
| 성능·eBPF | `linux-tools-common`, `linux-tools-generic`, `linux-tools-$(uname -r)`, `bpfcc-tools`, `bpftrace` (설치 가능할 때) |

배포판 패키지가 아닌 두 도구는 버전과 SHA-256을 스크립트에 고정합니다.

| 도구 | 고정 버전 | 설치 위치 | override |
|---|---|---|---|
| `yq` (mikefarah) | v4.55.1, amd64/arm64 체크섬 고정 | `/usr/local/bin/yq` | `YQ_VERSION`, `YQ_SHA256` |
| `dool` | 1.3.8 `.deb` | dpkg | `DOOL_VERSION`, `DOOL_SHA256` |

GitHub `releases/download` 경로가 실패하면 `api.github.com`의 asset API로 한 번 더 받습니다. 어느 경로든 `sha256sum -c`가 통과해야 설치하고, 고정 체크섬이 없는 아키텍처면 설치를 거부합니다.

## 시간 동기화

chrony를 쓰고, Ubuntu 박스는 `/etc/chrony/sources.d/kr-ntp.sources`에 다음 서버를 `iburst`로 넣습니다: `time.bora.net`, `time.kriss.re.kr`, `ntp.kornet.net`, `ntp.ubuntu.com`. 한국 외 지역에서 쓰려면 이 파일을 바꾸면 됩니다.

## systemd·메모리

- `/etc/systemd/journald.conf.d/size-limit.conf`: `SystemMaxUse=500M`, `SystemKeepFree=1G`, `MaxRetentionSec=1week`
- Transparent Huge Pages: `enabled`와 `defrag`를 `madvise`로 씁니다. sysfs에 직접 쓰는 방식이라 빌드 VM에만 적용되며, 영구 설정 파일은 만들지 않습니다.
- CFS 스케줄러 튜너블(`sched_min_granularity_ns` 등)은 커널 6.6 이후 EEVDF로 바뀌며 sysctl에서 빠졌기 때문에 설정하지 않습니다.

## 디스크 (`05-disk-tuning*.sh`)

| 항목 | 내용 |
|---|---|
| 루트 확장 | `kube-ready-growroot.service`가 첫 부팅 때 16 GiB 루트 LV를 디스크 전체로 늘리고 `/etc/vagrant-box/growroot.json`(`kube-ready-growroot/v1`)을 남긴 뒤 서비스를 지웁니다. |
| 마운트 옵션 | fstab의 `defaults`를 `defaults,noatime,nodiratime`으로 바꿉니다. |
| XFS 박스 | 루트 xfs 줄에 `prjquota` 추가, GRUB `GRUB_CMDLINE_LINUX`에 `rootflags=prjquota` 추가, initramfs 재생성 (Rocky는 `grubby`와 `dracut` 사용) |
| I/O 스케줄러 | `sd*`, `nvme*`를 `none`(안 되면 `noop`)으로, read-ahead 256 KB |

I/O 스케줄러와 read-ahead는 빌드 VM의 sysfs에 쓰는 값이고 udev 규칙 같은 영구 설정은 없습니다. 부팅한 노드의 실제 값은 `/sys/block/<디스크>/queue/scheduler`로 확인하세요.

## NIC (`06-nic-tuning.sh`)

기본 경로 인터페이스에 `ethtool`로 ring buffer `rx/tx 4096`, `tso/gso/gro on`, interrupt coalescing `rx-usecs/tx-usecs 50`을 시도합니다. 가상 NIC에서 지원하지 않으면 건너뛰며, 이것도 빌드 시점 적용입니다.

Ubuntu 박스의 네트워크는 autoinstall(`packer/http/autoinstall-ext4`, `autoinstall-xfs`)이 만든 netplan으로, 이름이 `en*`인 인터페이스에 DHCPv4를 씁니다.

## 박스 안 안내 파일

| 위치 | 내용 |
|---|---|
| `/etc/vagrant-box/info.txt` | 박스 정보와 라이선스 안내 (`license-info.sh`) |
| `/etc/update-motd.d/99-vagrant-box-info` (Ubuntu) / `/etc/motd` (Rocky) | 로그인 배너. OS 이름과 `cat /etc/vagrant-box/info.txt` 안내 |
| `/usr/local/bin/k8s-node-preflight` (Ubuntu) | 노드 preflight. 사용법은 [노드 검증 체크리스트](/oss/kube-ready-box/verification) |

빌드 로그에는 `07-check-tuning.sh`가 swap, 주요 sysctl, ulimit, 모듈, cgroup 버전, 디스크 스케줄러·read-ahead를 출력한 결과가 남습니다. 이 스크립트 자체는 박스에 복사되지 않습니다.

## Rocky Linux 9 차이

Rocky 템플릿도 `02-os-tuning.sh`와 `06-nic-tuning.sh`를 그대로 쓰고, 나머지는 `-rocky` 스크립트로 바꿉니다.

- `rocky-tuning.sh`: SELinux를 `enforcing`으로 설정하고 `/.autorelabel` 생성, `firewalld`를 켜고 `ssh` 서비스 허용, `NetworkManager` 활성, `iptables-nft` 설치. THP·`systemd-oomd`·journald 설정은 Ubuntu와 같습니다.
- 패키지: `epel-release`, `iscsi-initiator-utils`, `cryptsetup`, `device-mapper`, `audit`(설치하되 비활성), 고정 버전 `yq`
- 시간 동기화: Kickstart가 켠 `chronyd`의 Rocky 기본 NTP pool을 그대로 쓰며 한국 NTP 서버 파일을 넣지 않습니다.
- `09-kernel-prune-rocky.sh`: `dnf -y update` 뒤 RPM 버전 순으로 가장 새 커널 하나만 남기고 나머지를 지웁니다. SBOM·패키지 목록 생성보다 먼저 실행되며, 정리가 어긋나면 빌드를 실패시킵니다.
- `07-check-tuning.sh`, `09-k8s-node-preflight.sh`, `100-image-security-evidence.sh`는 Rocky 템플릿에 없습니다. Rocky 점검은 저장소의 `rocky/preflight.sh`로 합니다.
