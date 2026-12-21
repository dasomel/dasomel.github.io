---
title: "Kube-Ready-Box"
description: "Kubernetes를 위한 Ubuntu 24.04/26.04 LTS Vagrant Base Box · ARM64/AMD64 · ext4/XFS · Rocky 9 · NixOS"
github: "https://github.com/dasomel/kube-ready-box"
tags: ["Kubernetes", "Vagrant", "Packer", "Ubuntu", "Rocky Linux", "NixOS", "ARM64", "AMD64", "XFS", "ext4", "VMware", "VirtualBox"]
order: 9
type: "own"
featured: true
problem: "로컬 Kubernetes 클러스터를 반복해서 만들 때 OS 튜닝, kernel modules, networking, storage prerequisites를 매번 준비해야 하고 ARM64/AMD64와 provider별 차이까지 별도로 관리해야 함"
solution: "Packer로 Kubernetes용 OS base image를 사전 구성하고, CVE 스캔과 부팅 검증을 통과한 박스만 GitHub Release와 GitHub Pages 카탈로그로 배포해 동일한 OS baseline을 여러 로컬 클러스터 프로젝트에서 반복 사용"
---

## 프로젝트 소개

> 기준 버전: Kube-Ready-Box v0.3.9 (2026-12-19 릴리스) · 2026-12-21 확인

**Kube-Ready-Box**는 Kubernetes를 로컬 VM 환경에서 빠르게 부트스트랩하기 위한 Vagrant Base Box 프로젝트입니다.

이 프로젝트의 핵심은 Kubernetes 자체를 포함하는 것이 아니라, Kubernetes가 올라가기 전에 필요한 **운영체제 수준의 준비 상태(OS readiness)**를 하나의 재현 가능한 이미지로 만드는 것입니다.

중심은 Ubuntu **24.04 LTS**(기본)와 **26.04 LTS**이며 ext4와 XFS filesystem variant를 분리합니다. 같은 readiness contract를 따르는 **Rocky Linux 9** 박스와 선언형 **NixOS** 박스도 함께 배포합니다. Ubuntu 박스는 arm64(`vmware_desktop`)와 amd64(`virtualbox`)로, Rocky는 arm64(`vmware_desktop`)로, NixOS는 arm64(`libvirt`)로 배포합니다. 최신 릴리스 v0.3.9는 Ubuntu 0.3.9와 Rocky 0.1.7을 담고 있으며, `ubuntu-26.04-xfs` arm64와 NixOS는 이전 버전에 머물러 있습니다(자세한 내용은 [현재 상태](#현재-상태) 참고).

> Kube-Ready-Box는 Kubernetes installer가 아닙니다. `kubelet`, `kubeadm`, `kubectl`, CNI 및 container runtime은 사용자가 원하는 버전을 선택해 이후 설치합니다(NixOS 박스는 containerd·kubectl 등을 선언형 구성에 포함).

## 왜 필요한가

Narwhal, Beluga와 같은 로컬 Kubernetes 프로젝트에서는 VM을 만들 때마다 다음 작업이 반복됩니다.

```text
Ubuntu / Rocky 설치 이미지
      ↓
filesystem / disk 준비
      ↓
kernel modules / sysctl
      ↓
network / conntrack / buffers
      ↓
CSI / iSCSI / NFS prerequisite
      ↓
time synchronization
      ↓
monitoring / diagnostics tools
      ↓
Kubernetes bootstrap
```

Kube-Ready-Box는 이 중 **Kubernetes가 요구하는 OS baseline을 이미지 단계에서 표준화**합니다. 결과적으로 각 상위 프로젝트는 cluster bootstrap 로직에만 집중할 수 있습니다.

## 제공 이미지

| OS | Filesystem | 주요 용도 |
|---|---|---|
| Ubuntu 24.04 LTS | ext4 | 기본 안정형 로컬 Kubernetes 노드 |
| Ubuntu 24.04 LTS | XFS | storage/quota 및 대용량 workload |
| Ubuntu 26.04 LTS | ext4 | 최신 LTS / cgroup v2-only 환경 |
| Ubuntu 26.04 LTS | XFS | 최신 LTS + project quota 활용 |
| Rocky Linux 9 | ext4 / XFS | dnf·SELinux·firewalld 기반 노드 (arm64) |
| NixOS | — | 선언형 불변 노드 (`nixos-kube-ready`, libvirt arm64) |

배포 카탈로그(GitHub Pages)의 box 이름은 다음과 같습니다.

```text
ubuntu-24.04-ext4   ubuntu-24.04-xfs
ubuntu-26.04-ext4   ubuntu-26.04-xfs
rocky-9-ext4        rocky-9-xfs
nixos-kube-ready
```

`.box` 파일은 GitHub Release asset으로, Vagrant catalog JSON은 GitHub Pages로 제공합니다. 자세한 내용은 [box-distribution.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/box-distribution.md)를 참고하세요.

## Kubernetes Readiness Baseline

이미지는 다음과 같은 OS 수준 준비 작업을 포함합니다.

- swap 비활성화
- Kubernetes에 필요한 kernel modules (`br_netfilter`, `overlay`, `iscsi_tcp`)
- IP forwarding / bridge networking, `vm.max_map_count=1048576`, inotify·nofile limits
- conntrack 및 network buffer 튜닝, NIC ring buffer, disk I/O scheduler·read-ahead
- `/sys/fs/bpf` 영구 마운트 (Cilium eBPF 리소스 유지)
- `open-iscsi`(+`iscsid` 활성화), `cryptsetup`, `dmsetup` — Longhorn V1 요구사항 · `nfs-common`
- `chrony` 기반 시간 동기화 — Ubuntu 25.10+/26.04 기본값인 `systemd-timesyncd`를 대체, 한국 NTP 서버를 `/etc/chrony/sources.d/kr-ntp.sources`로 사전 구성 (etcd clock-skew 민감성 대응)
- 보안 하드닝: `needrestart` 제거(Qualys 로컬 권한상승 CVE 대응), `unattended-upgrades` 완전 purge(kubelet Graceful Node Shutdown 충돌 방지), `auditd` 설치 후 비활성화(CIS 대응, I/O 제한 포함), `apparmor-utils` 추가
- Ubuntu 26.04 AppArmor 대응: `kernel.apparmor_restrict_unprivileged_unconfined = 0` (0.3.6부터, 컨테이너 내부 signal 거부 문제 방지)
- netplan `dhcp-identifier: mac` (26.04 설치 후 IP 변경으로 인한 SSH timeout 방지)
- `jq`, `yq`, network diagnostics(`ipvsadm`, `conntrack`, `tcpdump` 등), performance tools(`bpfcc-tools`, `bpftrace` 등)
- 자동 disk/partition/LVM/filesystem 확장: 1TB thin-provisioned 디스크, root LV는 이미지에서 16 GiB이며 첫 부팅 때 `kube-ready-growroot.service`가 전체 디스크로 확장
- 첫 부팅 시 machine-id와 SSH host key 재생성, SBOM·패키지 inventory와 `k8s-node-preflight` 내장

## 24.04와 26.04의 차이

26.04는 cgroup v2-only 환경이며 containerd/kubelet의 systemd cgroup 설정을 명시적으로 맞춰야 합니다. 반대로 24.04는 보다 보수적인 기본값으로 안정적인 로컬 Kubernetes 개발 환경을 제공합니다.

| 항목 | Ubuntu 24.04 | Ubuntu 26.04 |
|---|---|---|
| Kernel (박스 0.3.9) | 6.8 (`6.8.0-155-generic`) | 7.0 (`7.0.0-48-generic`) |
| init / cgroup | systemd 255, cgroup v2 기본 | systemd 259, v2-only (cgroup v1 제거) |
| 배포판 containerd | 1.7 | 2.2 / runc 1.4 |
| 기본 선택 | 안정성 중심 (기본값) | 최신 커널/플랫폼 기능 |
| Kubernetes 주의점 | 일반적인 설정 | `SystemdCgroup=true` 확인 |

## Build Pipeline

```text
Ubuntu live-server ISO (autoinstall) / Rocky minimal ISO (kickstart)
       ↓
     Packer (packer/build.sh, tools/release/build-arm64.sh, build-amd64.yml)
       ↓
OS configuration + filesystem tuning
       ↓
후보 게이트: Trivy CVE 스캔 + provider 부팅 검증
       ↓
Vagrant Box + BOX-SHA256SUMS + evidence JSON
       ↓
GitHub Release (.box) + GitHub Pages (catalog JSON)
       ↓
Narwhal / Beluga / local K8s projects
```

arm64 `vmware_desktop` 박스는 Apple Silicon에서 로컬로, amd64 `virtualbox` 박스는 GitHub x86 러너에서 빌드하고 같은 러너에서 부팅 테스트를 통과한 것만 씁니다. NixOS는 flake로 디스크 이미지를 만든 뒤 libvirt 박스로 포장합니다. 배포 후에는 `box-cve-scan.yml`이 매일 배포된 박스를 다시 스캔합니다.

## Filesystem 선택

### ext4
일반적인 Kubernetes 개발 환경과 범용 workload에 적합합니다. Shrink와 일반 Linux tooling 호환성이 필요한 경우 유리합니다.

### XFS
대용량 데이터와 Kubernetes storage/quota 실험에 적합합니다. 루트가 `prjquota`로 마운트되어 `--local-storage-capacity-isolation`을 쓸 수 있고, NFS Quota Agent와 함께 사용할 경우 XFS Project Quota를 활용할 수 있습니다.

## 시작하기

Vagrantfile에 box 이름과 catalog URL을 지정합니다.

```ruby
config.vm.box     = "dasomel/ubuntu-24.04-ext4"
config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"
```

```bash
vagrant up --provider=vmware_desktop   # Apple Silicon
vagrant up --provider=virtualbox       # Intel/AMD
```

XFS / quota 환경이나 Ubuntu 26.04, Rocky는 box 이름과 catalog JSON을 `ubuntu-24.04-xfs`, `ubuntu-26.04-ext4`, `rocky-9-xfs` 등으로 바꿔 사용합니다.

> 과거에 Vagrant Cloud에서 1.1.0을 받았다면 Vagrant가 1.1.0을 0.3.x보다 높은 버전으로 취급하므로 먼저 `vagrant box remove dasomel/<box> --box-version 1.1.0`을 실행하세요.

사용 후에는 box 자체가 Kubernetes cluster를 제공하는 것이 아니라는 점을 전제로 containerd, kubelet, kubeadm 또는 원하는 Kubernetes 배포판을 추가합니다.

## 검증

```bash
vagrant ssh -c "cat /etc/vagrant-box/info.txt"
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight text"
```

검증 포인트는 단순히 VM이 boot되는지가 아니라, kernel setting, network readiness, filesystem 및 Kubernetes prerequisite가 의도한 baseline과 일치하는지입니다. 결과는 `PASS`/`FAIL`/`UNKNOWN`으로 구분하며 확인하지 못한 항목을 정상으로 세지 않습니다. 자세한 항목은 [노드 검증 체크리스트](/oss/kube-ready-box/verification)를 참고하세요.

## 현재 상태

최신 릴리스는 [**v0.3.9**](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.9)(2026-12-19)입니다. Box CVE 스캔 #136에 대응한 재빌드로, `yq`를 v4.55.1(Go 1.27.5)로 올려 CVE-2026-97054를 해소하고 Ubuntu 24.04 shadow `login`/`passwd`(CVE-2026-150246)와 Rocky 커널·glibc·expat·dbus의 HIGH/CRITICAL 수정을 반영했습니다. Ubuntu 0.3.9와 Rocky 9 0.1.7 박스 9개가 이 릴리스의 asset이며, 모두 Trivy 게이트(수정 가능한 CRITICAL/HIGH 0건)와 부팅 검증을 통과했습니다.

| Box | 최신 버전 | Provider (arch) |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4`, `dasomel/ubuntu-24.04-xfs`, `dasomel/ubuntu-26.04-ext4` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-xfs` | 0.3.9 (`virtualbox` amd64), 0.3.8 (`vmware_desktop` arm64) | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/rocky-9-ext4`, `dasomel/rocky-9-xfs` | 0.1.7 | `vmware_desktop` (arm64) |
| `dasomel/nixos-kube-ready` | 0.2.5 | `libvirt` (arm64) |

`ubuntu-26.04-xfs`의 `vmware_desktop` arm64 박스는 설치기가 반복해서 멈춰 다시 빌드하지 못했습니다. 0.3.8에 머물러 있어 스캔이 보고하는 CVE를 그대로 가지고 있습니다. NixOS 0.2.5는 v0.3.8 릴리스의 asset으로 남아 있고, Trivy로 스캔할 수 없어 스캔 상태가 `UNKNOWN`입니다.

v0.3.0(2026-11-01) 이후 v0.3.9까지 10번의 릴리스가 있었고, 대부분 일일 CVE 스캔이 트리거한 보안 재빌드입니다. 기능 변화로는 일일 스캔과 보안 이슈 자동 동기화(v0.3.2), 단독 바이너리 스캔과 readiness 점검 확장(v0.3.3), 릴리스 도구 `tools/release/`(v0.3.5), Ubuntu 26.04 AppArmor 수정(v0.3.6)이 있습니다. 릴리스별 내용은 [릴리스 & 배포](/ko/docs/kube-ready-box-release) 문서를 참고하세요.

HashiCorp가 HCP Vagrant(Vagrant Cloud)를 종료합니다. 신규 box/registry 생성은 2026-10-01에 중단됐고, 지원은 2026-11-02에 종료됐으며, 호스팅된 모든 box는 2026-12-31 이후 삭제됩니다([공지](https://developer.hashicorp.com/hcp/docs/vagrant/hcp-vagrant-eol)). 그래서 v0.3.0부터 배포 채널을 GitHub Release와 GitHub Pages로 옮겼고, Ubuntu 버전 라인도 Vagrant Cloud 전용이던 1.1.0에서 0.3.x로 초기화했습니다.

| Provider | AMD64 | ARM64 | 비고 |
|---|---|---|---|
| VirtualBox | ✅ (Ubuntu) | 템플릿만* | AMD64는 GitHub x86 러너에서 빌드·부팅 검증; *빌드 호스트에서 VirtualBox SSH를 검증할 수 없어 미배포(로컬 빌드는 VirtualBox 7.1+) |
| VMware Fusion | 템플릿만* | ✅ (Ubuntu, Rocky) | Apple Silicon 지원; *러너에서 VMware를 돌릴 수 없어 미배포 (로컬 빌드는 가능) |
| libvirt / qemu | — | ✅ (NixOS) | Apple Silicon은 `vagrant-qemu` 경유 |

- Packer 1.10+ (CI는 1.15.4 고정), 빌드 타임아웃은 `ssh_timeout` 1시간(`vmware-arm64`와 Rocky는 2시간), CI job 타임아웃 90분입니다.

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [박스 개요](/oss/kube-ready-box/overview) | 프로젝트 목적과 지원 범위 |
| Architecture | [시스템 구조](/oss/kube-ready-box/architecture) | ISO → Packer → Box → 릴리스 게이트 흐름 |
| Getting Started | [Vagrantfile 가이드](/oss/kube-ready-box/getting-started) | 카탈로그 URL, provider와 filesystem 선택 |
| Usage | [사용법](/oss/kube-ready-box/usage) | Provider 설정과 K8s post-install |
| Operations | [빌드/릴리스](/oss/kube-ready-box/operations) | Packer와 릴리스 도구, GitHub Release/Pages 배포 |
| Release | [릴리스 & 배포](/ko/docs/kube-ready-box-release) | 릴리스 이력, 일일 CVE 스캔, 체크리스트 |
| Verification | [검증](/oss/kube-ready-box/verification) | OS readiness와 release validation |

## 프로젝트 관계

```text
kube-ready-box
       ↓
  local Kubernetes node baseline
       ├── Narwhal
       ├── Beluga
       └── KubeMetal / other K8s projects
              ↓
       higher-level platform
```
