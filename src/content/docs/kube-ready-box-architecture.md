---
title: 시스템 구조
description: Ubuntu/Rocky 설치 ISO와 NixOS 선언형 구성에서 검증된 Kubernetes-ready Vagrant Box까지의 빌드 구조와 제품 경계.
project: Kube-Ready-Box
path: kube-ready-box/architecture
order: 1401
lastModified: 2026-12-28
---

# 시스템 구조

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-28 확인

<Mermaid chart={`flowchart LR
  ISO["Ubuntu live-server ISO<br/>(autoinstall)"] --> PACKER["Packer Templates"]
  RISO["Rocky 9 minimal ISO<br/>(kickstart)"] --> PACKER
  PACKER --> MODULES["Provisioning Scripts<br/>(packer/scripts)"]
  MODULES --> BOX["Provider Vagrant Box"]
  NIX["NixOS flake<br/>(configuration.nix)"] --> NBOX["libvirt Box<br/>(package-box.sh)"]
  BOX --> GATE["Release Gate<br/>(CVE scan + boot test)"]
  NBOX --> GATE
  GATE --> DIST["GitHub Release + Pages Catalog"]
  DIST --> CONSUMER["Kubernetes Installer / Cluster Project"]`} />

Kube Ready Box의 제품 경계는 **검증된 OS 이미지**입니다. Ubuntu와 Rocky 박스에는 container runtime, Kubernetes(kubeadm/kubelet/kubectl), CNI가 포함되지 않으며 사용하는 Cluster Project가 설치합니다.

## 이미지 소스

| 계열 | 소스 | 방식 |
|---|---|---|
| Ubuntu 24.04 / 26.04 | Ubuntu live-server ISO (24.04는 24.04.3 ISO) | Subiquity autoinstall(`packer/http/autoinstall-ext4`, `autoinstall-xfs`) 후 빌드 중 `apt-get full-upgrade` |
| Rocky Linux 9 | Rocky 9.8 minimal ISO (aarch64) | kickstart 설치 후 `dnf -y update`로 9.9까지 갱신 |
| NixOS | `nixos/` flake (`nixos-26.05` pin) | nixos-generators로 `raw-efi` 디스크 이미지를 만들고 `package-box.sh`로 libvirt 박스 포장 |

ISO와 checksum은 `packer/plugins.pkr.hcl`에 고정되어 있습니다. 소스 코드가 바뀌지 않아도 재빌드하면 그 시점의 배포판 보안 패치가 들어가며, 최근 릴리스(v0.3.5–v0.3.10)는 AppArmor를 수정한 v0.3.6을 빼면 CVE 재빌드이고, v0.3.9는 고정 `yq` 버전도 v4.55.1로 올렸습니다.

## Provisioning 순서 (Ubuntu)

Packer 템플릿(예: `vmware-arm64.pkr.hcl`)은 다음 순서로 스크립트를 실행합니다.

| 단계 | 스크립트 | 역할 |
|---|---|---|
| 준비 | `00-egress-restrict.sh`, `00-vagrant-setup.sh` | 선택적 빌드 egress 제한(`RESTRICT_BUILD_EGRESS=1`일 때만), Vagrant 사용자/키 |
| OS contract | `01-base.sh` ~ `06-nic-tuning.sh`, `ubuntu-tuning.sh` | 패키지 갱신, sysctl/limits, 도구 설치, K8s 전제조건, 디스크·NIC 튜닝 |
| 빌드 중 점검 | `07-check-tuning.sh`, `08-security-check.sh` | 튜닝·보안 설정 확인 |
| 증거 | `license-info.sh`, `generate-sbom.sh`, `09-k8s-node-preflight.sh` | `/etc/vagrant-box/info.txt`, 패키지 inventory(SPDX/CycloneDX SBOM은 게스트에 Trivy가 있을 때만), `k8s-node-preflight` 설치와 baseline 기록 |
| 선택 | `10-sandbox-runtime.sh` | `SANDBOX_PROFILE=1`일 때만 gVisor(runsc) 설치(기본 꺼짐) |
| 첫 부팅 준비 | `98-first-boot-identity.sh` | `kube-ready-first-boot.service` 설치(첫 부팅 때 machine-id·SSH host key 재생성, identity evidence 기록) |
| 마무리 | `99-cleanup.sh`, `100-image-security-evidence.sh` | 정리 후 최종 상태 기준 identity/license evidence 생성 |

Rocky 템플릿은 같은 구조에 `-rocky` 스크립트와 `09-kernel-prune-rocky.sh`를 쓰며, `07-check-tuning.sh`, `09-k8s-node-preflight.sh`, `100-image-security-evidence.sh`는 실행하지 않습니다. 단계별 설정 값은 [OS 튜닝 레퍼런스](/oss/kube-ready-box/os-tuning)에 있습니다.

## 저장소 계층

| 계층 | 위치 | 책임 |
|---|---|---|
| Image definition | `packer/`, `nixos/` | OS release, AMD64/ARM64, VirtualBox/VMware/libvirt, ext4/XFS 조합 |
| OS contract | `packer/scripts/`, `etc/` | Kernel module, sysctl, limits, package, 첫 부팅 disk 확장 |
| Capability modules | `network/`, `storage/`, `security/`, `time/`, `observability/`, `sandbox/` | 영역별 readiness 점검과 evidence |
| Validation | `test-vm/`, `tools/`, `rust/kube-ready-verifier/`, `rocky/`, `nixos/` | Provider 부팅 테스트, preflight, machine-readable evidence |
| Release | `tools/release/`, `site/boxes/`, `docs/releases/`, GitHub Actions | 후보 박스 게이트, 카탈로그, 릴리스별 evidence JSON, 일일 CVE 스캔 |

## 첫 부팅 동작

- `kube-ready-growroot.service`가 16 GiB 루트 LV를 디스크 전체(1TB thin disk)로 확장하고 결과를 `/etc/vagrant-box/growroot.json`에 남깁니다. `/swap.img`는 없습니다.
- machine-id와 SSH host key를 다시 만들고 `/etc/vagrant-box/identity-attestation.json`을 기록합니다. Secure Boot/TPM은 요구사항이 아니라 capability로 보고합니다.

## 불변 조건

- Kubernetes-ready와 Kubernetes-preinstalled를 구분합니다.
- ext4와 XFS는 동작 차이가 있으므로 별도 artifact로 유지합니다.
- AMD64와 ARM64는 같은 OS contract를 따르고 provider 예외를 문서화합니다.
- 배포되는 provider artifact마다 대응하는 검증 evidence가 있어야 합니다.
- Template validation만으로 실제 VM runtime 검증을 대체하지 않습니다. 확인하지 못한 항목은 `UNKNOWN`이며 PASS로 세지 않습니다.
