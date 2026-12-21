---
title: NixOS 박스
description: 선언형 NixOS 박스(dasomel/nixos-kube-ready)의 구성 내용, nixos/build.sh·package-box.sh 빌드와 포장, 하드닝 프로파일, 오프라인 빌드와 AppArmor VM 테스트.
project: Kube-Ready-Box
path: kube-ready-box/nixos
order: 1408
lastModified: 2026-12-21
---

# NixOS 박스

> 기준 버전: Kube-Ready-Box v0.3.9 (2026-12-19 릴리스) · 2026-12-21 확인

`dasomel/nixos-kube-ready`(최신 0.2.5, libvirt/arm64)는 Ubuntu·Rocky 박스와 같은 readiness contract를 NixOS 선언형 구성(`nixos/configuration.nix`)으로 구현한 박스입니다. 0.2.5는 v0.3.8 릴리스의 asset이며 v0.3.9에서는 다시 빌드하지 않았습니다. 사용 방법은 [Vagrantfile 가이드](/oss/kube-ready-box/getting-started)의 NixOS 절을 참고하세요.

## 구성 내용

| 영역 | 설정 |
|---|---|
| nixpkgs | flake 입력 `nixos-26.05`(`flake.lock`으로 고정), 커널 6.18.66 |
| 커널 모듈 | `overlay`, `br_netfilter`, `iscsi_tcp` |
| sysctl | Ubuntu의 `02-os-tuning.sh`·`04-k8s-prereq.sh`와 같은 bridge/forwarding, 소켓·TCP, 메모리, inotify, ARP, `nf_conntrack_max` 값과 IPv6 비활성. CIS 네트워크 하드닝은 `rp_filter`, redirect 차단, `tcp_syncookies`, `icmp_echo_ignore_broadcasts`만 포함 |
| swap | 없음(`swapDevices = []`) |
| bpffs | `/sys/fs/bpf`에 `bpf` 파일시스템 마운트 |
| 네트워크 | DHCP, 호스트명 `kube-ready-nixos`, NixOS 방화벽 꺼짐(CNI가 iptables/nftables 관리) |
| 리소스 제한 | PAM `nofile` 1048576, `nproc` 65535, `memlock` unlimited |
| LSM | AppArmor 활성, `apparmor-profiles` 포함 |
| 런타임 | `containerd`와 `docker`(`docker_29`)가 켜져 있음. Docker가 AppArmor 프로파일을 적용하도록 `/sbin/apparmor_parser` 링크를 만듦 |
| CSI | `openiscsi` 서비스 활성 |
| 계정 | `vagrant`(wheel, docker, containerd 그룹), Vagrant insecure 공개키, 비밀번호 없는 sudo, OpenSSH root 로그인·비밀번호 인증 허용 |
| 패키지 | `kubectl`, `kubernetes-helm`, `cri-tools`, `iptables`, `ipset`, `ipvsadm`, `ebtables`, `socat`, `conntrack-tools`, `openiscsi`, `cryptsetup`, `lvm2`, `curl`, `wget`, `git`, `jq`, `htop`, `nettools`, `pciutils`, `usbutils` |

Ubuntu·Rocky와 달리 container runtime과 Kubernetes CLI가 미리 들어 있습니다. 기본 프로파일은 Vagrant·CI 편의를 위해 insecure key와 비밀번호 로그인을 그대로 두므로, 외부에 노출되는 용도라면 아래 하드닝 프로파일로 빌드하세요. `nixpkgs.config.allowUnsupportedSystem = true`는 aarch64 평가를 통과시키기 위한 설정이라, 산출물은 부팅 검증을 거친 뒤 써야 합니다.

## 빌드와 포장

nixos-generators는 디스크 이미지까지만 만들고, Vagrant 박스 포장은 `package-box.sh`가 합니다. ARM64에서는 nixos-generators의 `vagrant-virtualbox`(i686 패키지 요구), `vagrant-libvirt`(없는 포맷), `qcow-efi`(KVM 필요)를 만들 수 없기 때문입니다.

```bash
# 1. 디스크 이미지 (raw-efi)
./nixos/build.sh raw

# 2. Vagrant 박스로 포장
./nixos/package-box.sh                     # libvirt 박스 (기본)
./nixos/package-box.sh -p vmware_desktop   # vmdk -> VMware 박스

# 부가: SPDX 2.3 SBOM (박스에 내장되지 않고 dist/에 별도 파일)
VERSION=0.2.5 ./nixos/build.sh sbom
```

| 명령 | 내용 |
|---|---|
| `build.sh raw` | `--format raw-efi` 이미지. 결과가 디렉터리면 안쪽 이미지 파일만 `dist/`로 복사 |
| `build.sh virtualbox` / `build.sh qemu` | `vagrant-virtualbox` / `vagrant-libvirt` 포맷(위 제약으로 ARM64에서는 불가) |
| `build.sh sbom` | NixOS system closure로 SPDX SBOM 생성. git commit, `VERSION`(기본 0.1.0), `flake.lock` SHA-256을 annotation으로 기록 |
| `build.sh validate` | `configuration.nix` 문법 확인(Nix 필요) |
| `package-box.sh [-p libvirt\|vmware_desktop] [IMAGE_PATH]` | libvirt는 raw를 qcow2 박스로, vmware_desktop은 vmdk를 vmx+vmdk 박스로 포장(`qemu-img` 필요) |

파일 이름 규칙(`dasomel-nixos-kube-ready-<arch>-<provider>.box` 등)은 `nixos/box-common.sh` 한 곳에서 정의해 세 스크립트가 공유합니다. libvirt 박스는 Linux의 vagrant-libvirt와 macOS의 vagrant-qemu(`box_format: "libvirt"`)가 같이 씁니다. vmware_desktop 박스는 부팅 검증을 했지만 배포하지 않습니다.

### Nix가 없는 호스트

저장소 README는 Docker 컨테이너(`nixos/nix`)에서 `nixos-generators`를 실행하는 경로를 안내합니다. nixpkgs 리비전을 `flake.lock`과 같은 값으로 고정하고, Docker Desktop VM에는 `/dev/kvm`이 없으므로 `system-features = kvm ...`을 nix.conf에 선언해야 빌드가 시작됩니다. 이 경우 가속 없이 돌아 로그에 `Invalid argument` 오류가 많이 찍히지만 빌드와 부팅은 확인됐습니다. `-v nixcache:/nix`로 스토어를 유지하면 재빌드가 빨라집니다.

### 오프라인 빌드

`nixos/offline-build.sh`는 네트워크를 요청하지 않습니다. 정확한 flake 입력이 채워진 Nix store/cache를 호출자가 미리 준비해야 하며, `nix flake metadata --offline`, `nix flake check --offline`, `nix build --offline '.#packages.x86_64-linux.vagrant-virtualbox'`를 차례로 실행합니다.

## 하드닝 프로파일

`nixos/hardened-profile.nix`는 운영용 SSH·보안 오버레이입니다.

```bash
HARDENED=1 HARDENED_SSH_KEY="ssh-ed25519 AAAA..." ./nixos/build.sh raw
```

| 항목 | 기본 프로파일 | 하드닝 프로파일 |
|---|---|---|
| `PermitRootLogin` | yes | no |
| 비밀번호·keyboard-interactive 인증 | 허용 | 끔 |
| `vagrant` 공개키 | Vagrant insecure key | `kubeReady.hardenedAuthorizedKeys`로 받은 키만 |
| sudo | 비밀번호 없음 | `kubeReady.hardenedPasswordHash`를 주면 비밀번호 요구, 없으면 비밀번호 없음 유지 |
| 표시 | | `/etc/kube-ready/profile`에 `hardened` |

`hardenedAuthorizedKeys`가 비어 있으면 로그인할 수 없는 이미지가 되므로 nix assertion이 빌드를 거부합니다.

## 검증

- 노드 안에서는 저장소의 `nixos/preflight.sh`(`kube-ready-readiness/v1`)로 점검합니다. 0.2.5 박스의 결과는 [노드 검증 체크리스트](/oss/kube-ready-box/verification)에 있습니다.
- `nix flake check`는 `configuration`(nixosSystem 평가)을 확인하고, x86_64에서는 `apparmor-vm` 테스트도 실행합니다. 이 테스트는 KVM이 필요한 2노드 NixOS VM 테스트로, `enabled` 노드에서 AppArmor 활성과 containerd 프로파일 적용을, `disabled` 노드(`apparmor=0`)에서 거부 사례를 확인합니다. GitHub Actions의 `nixos-apparmor-vm-test.yml`이 관련 PR에서 실행합니다.
- `box-cve-scan`은 NixOS 박스를 스캔하지 못하고(dpkg/rpm DB 없음) `UNKNOWN`으로 보고합니다. 보안 갱신은 nixpkgs pin을 올려 추적합니다.
