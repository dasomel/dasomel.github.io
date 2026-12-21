---
title: 박스 개요
description: Kubernetes용 OS baseline을 미리 갖춘 Vagrant 베이스 박스(Ubuntu 24.04/26.04, Rocky 9, NixOS)의 지원 범위와 설계 원칙.
project: Kube-Ready-Box
path: kube-ready-box/overview
order: 1400
lastModified: 2026-12-21
---

# 박스 개요

> 기준 버전: Kube-Ready-Box v0.3.9 (2026-12-19 릴리스) · 2026-12-21 확인

**Kube-Ready-Box**는 로컬 VM에서 Kubernetes 클러스터를 바로 부트스트랩할 수 있도록 OS 수준 준비 작업을 이미지에 미리 넣어 둔 Vagrant 베이스 박스입니다. 중심은 Ubuntu 24.04 LTS(기본)와 26.04 LTS이며, 같은 readiness contract를 따르는 Rocky Linux 9 박스와 선언형 NixOS 박스도 같은 카탈로그로 배포합니다.

## 핵심 가치

1. **반복 준비 작업 제거**: VM을 만들 때마다 패키지 설치, 커널 모듈, sysctl, limits 설정을 되풀이하지 않고 바로 container runtime과 `kubeadm` 같은 설치 도구를 올릴 수 있습니다.
2. **Filesystem별 artifact 분리**: ext4와 XFS를 별도 박스로 제공합니다. XFS 박스는 루트 파일시스템을 `prjquota`로 마운트해 Kubernetes ephemeral storage quota(`--local-storage-capacity-isolation`)를 쓸 수 있습니다.
3. **Multi-Arch & Multi-Provider**: 템플릿은 AMD64/ARM64와 VirtualBox/VMware를 모두 정의합니다. 실제로 배포하는 조합은 부팅 검증을 통과한 것뿐입니다(아래 표).
4. **검증 기록을 함께 배포**: 박스마다 CVE 스캔과 부팅 검증 결과를 릴리스 evidence(JSON)로 남기고, 박스 안에는 SBOM과 preflight baseline을 둡니다.

## 현재 배포 박스 (v0.3.9)

| Box | 버전 | Provider (arch) |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4`, `dasomel/ubuntu-24.04-xfs` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-ext4` | 0.3.9 | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/ubuntu-26.04-xfs` | 0.3.9 (`virtualbox` amd64), 0.3.8 (`vmware_desktop` arm64) | `vmware_desktop` (arm64), `virtualbox` (amd64) |
| `dasomel/rocky-9-ext4`, `dasomel/rocky-9-xfs` | 0.1.7 | `vmware_desktop` (arm64) |
| `dasomel/nixos-kube-ready` | 0.2.5 | `libvirt` (arm64, macOS는 `vagrant-qemu`) |

- `ubuntu-26.04-xfs`의 `vmware_desktop` arm64 박스는 v0.3.9에서 설치기가 반복해서 멈춰 다시 빌드하지 못했습니다. 이 조합의 최신은 계속 0.3.8이며, 일일 Box CVE 스캔이 보고한 CVE를 그대로 가지고 있습니다.
- NixOS 0.2.5는 v0.3.9에서 다시 빌드하지 않았고 v0.3.8 릴리스의 asset으로 남아 있습니다.

- VMware amd64, VirtualBox arm64, Rocky/NixOS amd64 박스는 배포하지 않습니다. 템플릿은 있지만 GitHub x86 러너는 VMware를 돌릴 수 없고, arm64 빌드 호스트에서는 VirtualBox SSH를 검증할 수 없기 때문입니다.
- 가상 디스크는 1,000,000 MB(약 1TB) thin provisioning입니다. 루트 LV는 이미지 안에서 16 GiB이고 첫 부팅 때 디스크 전체로 확장됩니다. `.box` 다운로드 크기는 v0.3.8 박스 측정값으로 1.45–1.98 GiB(NixOS 0.97 GiB)입니다. v0.3.9 릴리스 기록에는 박스 크기가 없습니다.

## 포함하지 않는 것

Ubuntu와 Rocky 박스는 container runtime(containerd, CRI-O), Kubernetes(kubeadm, kubelet, kubectl), CNI를 포함하지 않습니다. 이 구성 요소는 박스를 쓰는 클러스터 프로젝트가 원하는 버전으로 설치합니다. NixOS 박스는 예외로, 선언형 구성에 `containerd`, `docker`, `kubectl`, `helm`, `cri-tools` 등을 미리 넣어 둡니다([NixOS 박스](/oss/kube-ready-box/nixos)).

## 더 보기

- [OS 튜닝 레퍼런스](/oss/kube-ready-box/os-tuning): 박스에 들어간 sysctl, 리소스 제한, 패키지, 디스크·NIC 설정
- [빌드·릴리스 도구 레퍼런스](/oss/kube-ready-box/tools-reference): Makefile, `build.sh`, 릴리스·스캔·공급망 도구, 워크플로
- [Readiness 모듈 & Evidence 계약](/oss/kube-ready-box/readiness-modules): 영역별 검증기, 집계기, Rust 검증기, sandbox profile
- [NixOS 박스](/oss/kube-ready-box/nixos): 선언형 구성, 빌드·포장, 하드닝 프로파일
