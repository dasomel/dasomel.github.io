---
title: 노드 검증 체크리스트
description: 박스에 내장된 k8s-node-preflight, verify_box.sh RFP profile, Node Readiness Attestation과 박스 안 evidence 파일로 노드 준비 상태를 확인하는 방법.
project: Kube-Ready-Box
path: kube-ready-box/verification
order: 1404
lastModified: 2026-12-28
---

# 노드 검증 체크리스트

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-28 확인

Kube-Ready-Box 부팅 직후 노드가 Kubernetes 요구조건을 충족하는지 검증하는 방법입니다. 판정은 `PASS`, `FAIL`, `UNKNOWN`(확인 불가), `SKIP`(해당 없음)으로 나뉘며, `UNKNOWN`은 정상으로 취급하지 않습니다.

## 1. 박스 내장 preflight (Ubuntu)

Ubuntu 박스에는 `/usr/local/bin/k8s-node-preflight`가 설치되어 있고, 빌드 시점 결과가 `/etc/vagrant-box/k8s-node-preflight-baseline.json`에 남아 있습니다.

```bash
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight text"
vagrant ssh -c "sudo /usr/local/bin/k8s-node-preflight json"   # schema: kube-ready-node-preflight/v1
```

| 항목 | 기대값 |
|---|---|
| `cgroup_v2` | `/sys/fs/cgroup/cgroup.controllers` 존재 |
| `swap` | swap 비활성 |
| `module_overlay`, `module_br_netfilter`, `module_iscsi_tcp` | 로드됨 |
| `bpffs` | `/sys/fs/bpf` 마운트 |
| `sysctl_net_ipv4_ip_forward`, `sysctl_net_bridge_bridge-nf-call-iptables`, `...-ip6tables` | 1 |
| `sysctl_kernel_apparmor_restrict_unprivileged_unconfined` | 0 (커널에 설정이 없으면 PASS) |
| `root_filesystem` | ext4 또는 xfs |
| `chrony` | `chronyc tracking` 동작 |
| `apparmor` | 활성 |
| `auditd` | 설치됨(기본 비활성은 의도된 상태로 PASS) |
| `package_open-iscsi`, `package_cryptsetup`, `package_dmsetup` | 설치됨 |
| `containerd_runtime` / `containerd_systemdcgroup` | containerd가 없으면 `UNKNOWN`(`STRICT_RUNTIME=1`이면 FAIL), 설치 후에는 `SystemdCgroup = true` |
| `nofile` | 1048576 이상 |

박스에는 containerd가 포함되지 않으므로 갓 부팅한 박스에서 `containerd_runtime`이 `UNKNOWN`인 것은 정상입니다. runtime을 설치한 뒤에는 `STRICT_RUNTIME=1`로 다시 실행해 `containerd_systemdcgroup`까지 확인합니다.

## 2. 수동 점검 명령

```bash
# 커널 모듈
lsmod | grep -E 'br_netfilter|overlay|iscsi_tcp'

# XFS 박스: 루트가 prjquota로 마운트됐는지
findmnt -no FSTYPE,OPTIONS / | grep prjquota

# IP 포워딩
sysctl net.ipv4.ip_forward  # 출력: 1

# cgroup v2와 bpffs
stat -fc %T /sys/fs/cgroup   # 출력: cgroup2fs
mountpoint /sys/fs/bpf

# 첫 부팅 디스크 확장 결과
cat /etc/vagrant-box/growroot.json
df -h /
```

## 3. Host 쪽 회귀 검증 (verify_box.sh)

저장소의 `test-vm/verify_box.sh`는 Vagrant VM 안에서 preflight를 실행하고, `--rfp-profile`을 주면 패키지 전제조건, air-gapped 설치 가능 여부, swap/cgroup/sysctl/module/time/security/filesystem/runtime 하드닝, DNS, SBOM, manifest 점검을 machine-readable 리포트로 남깁니다. 릴리스 후보의 Ubuntu arm64 부팅 검증은 이 profile에서 failures=0이어야 통과합니다. 다만 v0.3.10의 arm64 박스는 부팅 검사를 실행하지 않아 evidence의 `boot.status`가 `UNKNOWN`입니다([릴리스 & 배포](/oss/kube-ready-box/release)).

```bash
cd test-vm/vmware
export VAGRANT_BOX=dasomel/ubuntu-24.04-ext4   # 기본값 test/ubuntu-24.04. 박스를 먼저 vagrant box add
vagrant up
bash ../verify_box.sh vmware_desktop --rfp-profile
```

`test-vm/matrix.sh`는 같은 검증을 provider별로 VM 생성부터 삭제까지 실행합니다. `--air-gapped`, `--strict-runtime`, `--narwhal-output` 같은 나머지 옵션과 환경변수는 [빌드·릴리스 도구 레퍼런스](/oss/kube-ready-box/tools-reference#test-vm-하네스)에 정리했습니다.

## 4. Node Readiness Attestation

`tools/node-readiness-attest.sh`는 Kubernetes 설치와 독립적으로 `kube-ready-readiness/v1` evidence를 만듭니다(기본 출력 `/etc/vagrant-box/node-readiness.json`). 점검 범위는 cgroup v2, swap, 커널 모듈, sysctl, bpffs, containerd SystemdCgroup(`/etc/containerd`만 탐색), runc/ctr, CSI 전제조건, chrony, AppArmor/seccomp/auditd, conntrack/network, nofile, 루트 파일시스템, 아키텍처와 provider입니다. `STRICT_READINESS=1`이면 `UNKNOWN`도 실패로 처리합니다. 출력 경로는 `READINESS_OUTPUT`, provider 표기는 `VAGRANT_PROVIDER`(또는 `PROVIDER`)로 바꿀 수 있고, `KUBERNETES_VERSION`·`CONTAINERD_VERSION`을 주면 `kubernetes_compatibility`·`runtime_compatibility`에 기록됩니다(설치된 구성 요소 매트릭스가 없으므로 판정은 `UNKNOWN`).

- `tools/node-readiness-manifest.sh [박스정보] [readiness] [출력]`: 박스 정보와 readiness 리포트의 digest를 묶은 immutable manifest 생성(기본 출력 `/etc/vagrant-box/node-readiness-manifest.json`). 첫 인자 기본값은 모든 박스에 있는 `/etc/vagrant-box/manifest.json`입니다(v0.3.9에서 만들어지지 않는 `info.json`에서 변경).
- `tools/node-readiness-drift.sh [baseline] [current]`: 프로비저닝 이후 다시 측정해 baseline과 비교하고 바뀐 상태를 `DRIFT`로 보고(새 리포트를 만들 수 없으면 종료 코드 2)
- 검증기는 로컬 `/proc`, `/sys`, systemd 상태만 읽고 패키지 설치나 온라인 조회를 하지 않아 오프라인에서 재현할 수 있습니다.

같은 계약을 쓰는 영역별 도구(`network/`, `storage/`, `time/`, `security/`, `observability/`, `sandbox/`)와 Rust 검증기 `kube-ready-verifier preflight`도 각각 versioned JSON evidence를 냅니다. 명령과 환경변수는 [Readiness 모듈 & Evidence 계약](/oss/kube-ready-box/readiness-modules)을 참고하세요.

## 5. 박스 안 evidence 파일

| 파일 | 내용 |
|---|---|
| `/etc/vagrant-box/info.txt` | 박스 정보와 라이선스 안내 |
| `/etc/vagrant-box/manifest.json`, `packages.txt`, `components.tsv` | 패키지 inventory와 manifest(SBOM 생성기가 있으면 `sbom-spdx.json`, `sbom-cyclonedx.json`도 생성) |
| `/etc/vagrant-box/growroot.json` | 첫 부팅 루트 확장 결과 |
| `/etc/vagrant-box/identity-attestation.json` | 첫 부팅 machine-id/SSH host key 재생성 기록 |
| `/etc/vagrant-box/k8s-node-preflight-baseline.json` | 빌드 시점 preflight 결과 |
| `/etc/vagrant-box/kernel-modules-firmware.tsv`, `inventory-SHA256SUMS` | 커널 모듈·펌웨어 목록과 inventory 파일들의 SHA-256 |
| `/etc/vagrant-box/identity-security-report.json` (Ubuntu) | 정리 후 최종 이미지 기준 SSH host key·cloud-init·설치기 자격 증명 흔적 점검 결과 |
| `/etc/vagrant-box/license-report.json`, `license-packages.tsv` (Ubuntu) | 라이선스 정책 판정 결과와 패키지별 라이선스 |
| `/etc/vagrant-box/sandbox-manifest.json` | `SANDBOX_PROFILE=1`로 빌드했을 때만. gVisor 버전과 설치 정보 |

## Rocky와 NixOS

Rocky 박스에는 `k8s-node-preflight`가 들어 있지 않습니다. 대신 저장소의 `rocky/preflight.sh`가 SELinux enforcing, firewalld/NetworkManager, cgroup v2, swap, 커널 모듈, sysctl, bpffs, chrony, CSI 도구, 파일시스템을 같은 PASS/FAIL/UNKNOWN 계약으로 점검합니다. NixOS는 `nixos/preflight.sh`를 쓰며, NixOS 0.2.5 기준 결과는 0.2.x baseline과 같습니다(`containerd_systemdcgroup` FAIL, `runtime_runc`·`time_sync` UNKNOWN).
