---
title: Readiness 모듈 & Evidence 계약
description: network·storage·time·security·observability·sandbox 영역별 readiness 검증기, 통합 집계기 kube-ready-contracts, Rust 검증기 kube-ready-verifier의 명령·환경변수·evidence 스키마.
project: Kube-Ready-Box
path: kube-ready-box/readiness-modules
order: 1407
lastModified: 2026-12-27
---

# Readiness 모듈 & Evidence 계약

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-27 확인

[노드 검증 체크리스트](/oss/kube-ready-box/verification)의 `k8s-node-preflight`와 `node-readiness-attest.sh` 외에도, 저장소에는 영역별 검증기가 따로 있습니다. 모두 노드 안에서 실행하고 `/proc`, `/sys`, systemd, 패키지 DB만 읽으며, 결과를 versioned JSON 한 줄로 stdout에 냅니다. 이 스크립트들은 박스에 들어 있지 않으므로 저장소를 노드에 복사해서 실행합니다.

## 공통 판정 규칙

| 상태 | 의미 |
|---|---|
| `PASS` | 확인했고 요구조건을 충족 |
| `FAIL` | 확인했고 요구조건 위반 |
| `UNKNOWN` | 확인할 수 없음. 정상으로 세지 않음 |
| `SKIP` | 이 노드에 해당 없음(예: AppArmor 호스트의 SELinux 항목) |

문서의 `status`는 `FAIL`이 하나라도 있으면 `FAIL`, 아니면 `PASS`이고, `failures`와 `unknowns` 개수를 함께 기록합니다. 스크립트 종료 코드는 `status`가 PASS일 때만 0입니다. 예외로 observability profile은 `status`가 `PASS` 또는 `UNKNOWN`이고 `failures`/`unknowns` 개수를 기록하지 않으며, `UNKNOWN`이어도 종료 0입니다.

## 영역별 검증기

| 스크립트 | 스키마 | 주요 항목 | 환경변수 |
|---|---|---|---|
| `network/node-network-readiness.sh` | `kube-ready-network/v1` | `ip_forward`, IPv6 `forwarding`, `bridge_nf`, `firewall_backend`/`firewall_provider`/`firewall_state`/`firewall_rules`, `egress_chain_removed`(빌드용 `KUBE_READY_EGRESS` 체인이 남아 있으면 FAIL), `iptables_backend`, `conntrack`, `conntrack_pressure`(80% 초과 FAIL), 인터페이스 MTU, `dns_resolver`, `routing`, `dual_stack`, `cni_overlay_mtu`, `kube_proxy_nftables`, `kube_proxy_ipvs` | `CNI_OVERLAY_MTU`, `CNI_OVERLAY_OVERHEAD`(기본 50) |
| `storage/node-storage-readiness.sh` | `kube-ready-storage/v1` | `root_filesystem`, `lsblk`/`findmnt`/`blkid` 도구, `iscsiadm`/`mount.nfs`/`cryptsetup`/`dmsetup`/`lvm` 백엔드, `mount_propagation`, `capacity_threshold`(디스크·inode 90% 초과 FAIL), `growroot_evidence`, `lvm_monitor`, `storage_modules`, `quota_capability`, `mac_backend`, `expansion_test` | `STORAGE_TEST_DEVICE` |
| `time/node-time-readiness.sh` | `kube-ready-time/v1` | `chrony_installed`, `synchronized`, `offset`, `offset_budget`, `source_freshness`, `sources`, `clocksource`, `ptp`(미지원은 UNKNOWN), `timedatectl_sync`, `cert_clock_sanity` | `TIME_READINESS_MAX_OFFSET_SECONDS`(1.0), `TIME_READINESS_MAX_SOURCE_AGE_SECONDS`(3600), `TIME_READINESS_CERT_PATHS`, `TIME_READINESS_NOW` |
| `security/workload-security-check.sh` | `kube-ready-security/v1` | `apparmor`/`selinux`, `mac_backend`, `apparmor_profiles`, `selinux_policy`, `selinux_relabel`, `seccomp`, `seccomp_filter`, `lsm_stack`, `runtime_probe`, `runtime_version`, `privileged_workload` | `WORKLOAD_PRIVILEGED`(1이면 FAIL) |
| `observability/node-diagnostic-profile.sh` | `kube-ready-observability/v1` | CPU, 메모리, 디스크, inode, 네트워크 인터페이스·I/O, conntrack, 아키텍처, 진단 도구 버전(dpkg에서 읽음) | `DIAGNOSTIC_DURATION_SECONDS`(기본 10, 0–300), `DIAGNOSTIC_MAX_BYTES`(기본 10 MiB), `DIAGNOSTIC_OUTPUT`(기본 `/tmp/kube-ready-diagnostics.json`) |
| `rocky/preflight.sh` | `kube-ready-readiness/v1` | SELinux enforcing·config 일치, firewalld, NetworkManager, `iptables_backend`, cgroup v2, swap, 모듈(`dm_mod`, conntrack 포함), sysctl, bpffs, chrony, `iscsid_active`, CSI 도구, 파일시스템, Rocky 10 x86_64-v3 | |
| `nixos/preflight.sh` | `kube-ready-readiness/v1` | cgroup v2, swap, 모듈, sysctl, bpffs, containerd SystemdCgroup, runtime, AppArmor, seccomp, nofile, 시간 동기화, SSH, 파일시스템 | `VAGRANT_PROVIDER` 또는 `PROVIDER` |

영역별 세부 판정:

- **network**: `cni_overlay_mtu`는 `CNI_OVERLAY_MTU + CNI_OVERLAY_OVERHEAD`가 기본 경로 인터페이스 MTU 안에 들어가면 PASS입니다. 값을 주지 않으면 `UNKNOWN not-requested`입니다. overhead 50은 IPv4 VXLAN 기준이며 Geneve 50, IPIP 20, WireGuard 60을 쓰려면 직접 지정합니다. kube-proxy 두 항목은 capability만 보고하고 FAIL을 내지 않습니다.
- **storage**: 도구가 설치돼 있다는 사실로 CSI 마운트·재연결·확장을 증명하지 않습니다. 실제 확장 테스트는 `STORAGE_TEST_DEVICE`로 블록 장치를 줘도 `UNKNOWN`(라이브 테스트 필요)이고, 블록 장치가 아니면 FAIL입니다. `growroot_evidence`는 `growroot.json`의 `status`가 명시적으로 PASS일 때만 PASS입니다.
- **time**: chrony가 설치돼 있는 것과 실제로 동기화된 것을 구분합니다. `cert_clock_sanity`는 `openssl`로 `/etc/kubernetes/pki/*.crt`, `/var/lib/kubelet/pki/*.crt`(기본)의 첫 인증서 유효기간 안에 현재 시각이 있는지 봅니다. 만료·아직 유효하지 않음은 FAIL, 인증서가 없거나 파싱할 수 없으면 UNKNOWN입니다.
- **security**: `/etc/os-release`의 `ID`와 `ID_LIKE`로 AppArmor 계열(Ubuntu, Debian, NixOS)과 SELinux 계열(Rocky, RHEL, Alma, Fedora, CentOS)을 고릅니다. 고유 LSM이 꺼져 있거나 SELinux가 Permissive/Disabled면 무조건 FAIL입니다. `selinux_relabel`은 `/var/lib/kubelet`과 `/var/lib/containerd`를 담는 마운트에 `seclabel`이 있는지 보고, AppArmor 호스트에서는 SKIP입니다. `lsm_stack`은 `/sys/kernel/security/lsm`을 그대로 보고하며 FAIL을 내지 않습니다.
- **observability**: 선택 profile입니다. 상시 에이전트, 패킷 캡처, eBPF 추적을 켜지 않고, 원본 명령 출력은 담지 않습니다(`raw_output: "excluded-by-default"`). 수집 시간 301초 이상은 수집 전에 종료 2로 거부하고, 크기 한도를 넘는 evidence는 잘라내지 않고 쓰기를 거부합니다. 핵심 수집기가 하나도 측정하지 못하면 `status`가 UNKNOWN입니다.

## 통합 집계기: kube-ready-contracts.sh

`tools/kube-ready-contracts.sh`는 위 검증기를 차례로 실행하고 각 리포트의 마지막 줄 JSON을 모아 `kube-ready-contracts/v1` 문서 하나로 만듭니다. 기본 출력은 `/etc/vagrant-box/kube-ready-contracts.json`(`CONTRACT_OUTPUT`으로 변경)입니다.

| 환경변수 | 효과 |
|---|---|
| 기본 실행 | readiness(`node-readiness-attest.sh`), network, storage, time, security |
| `RUN_ROCKY_PROFILE=1` / `RUN_NIXOS_PROFILE=1` | Rocky / NixOS preflight 추가 |
| `RUN_OBSERVABILITY_PROFILE=1` | observability profile 추가(`DIAGNOSTIC_DURATION_SECONDS` 기본 1) |
| `RUN_LICENSE_GATE=1` | `sbom-license-gate.sh` 추가 |
| `RUN_RUST_VERIFIER=1` | `kube-ready-verifier preflight` 추가(`KUBE_READY_VERIFIER_BIN`으로 경로 지정) |
| `KUBE_READY_EXECUTION_TARGET` | 실행 대상을 선언. `smolvm`이면 `full_image_conformance`를 false로 기록 |
| `ALLOW_MISSING_EVIDENCE=1` | 파싱 가능한 evidence를 만들지 못한 리포트가 있어도 종료 0 |

문서에는 `reports`(이름, 종료 코드, evidence), `evidence_missing`, `offline: true`, `execution_context`(커널, `systemd-detect-virt` 결과, 선언 대상)가 들어갑니다. `full_image_conformance`는 true가 될 수 없고 smolvm이 아니면 `UNKNOWN`입니다. 개별 리포트의 `status=FAIL`은 집계기를 실패시키지 않고, evidence를 아예 만들지 못한 리포트만 실패로 봅니다.

## Rust 검증기: kube-ready-verifier

표준 라이브러리만 쓰는 선택형 Rust CLI(crate 버전 0.1.0)입니다. 패키지를 설치하지 않고, artifact 검증 경로는 네트워크를 열지 않습니다.

```text
kube-ready-verifier preflight [--strict-runtime] [--require-sandbox=gvisor|kata]
kube-ready-verifier verify-sha256 SHA256SUMS
kube-ready-verifier verify-evidence RELEASE_DIR
```

| 명령 | 내용 |
|---|---|
| `preflight` | 노드 baseline(cgroup v2, swap, 모듈, sysctl, bpffs, nofile, 파일시스템), runtime(containerd SystemdCgroup, runc, `--strict-runtime`이면 엄격), AppArmor·seccomp·auditd·시간 동기화, sandbox(`--require-sandbox`로 runsc 또는 Kata 요구), 아키텍처·provider를 점검해 `kube-ready-evidence/v1`의 `node-preflight` 문서 출력. FAIL이 있으면 종료 1 |
| `verify-sha256` | 체크섬 목록 검증(형식이 어긋난 줄이 있으면 FAIL) |
| `verify-evidence` | `release-promote.sh`가 요구하는 evidence 5종을 같은 규칙으로 구조 검증하는 독립 교차 검증기(`SHA256SUMS`의 CRLF 거부). 서명·출처 검증은 하지 않음 |

사용법 오류는 종료 2입니다. 바이너리는 `v*` 태그 릴리스에 `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`용과 `SHA256SUMS`로 올라갑니다. `sha256sum -c SHA256SUMS --ignore-missing`으로 확인한 뒤 실행하세요. Cosign/GPG 서명은 게시하지 않으므로 체크섬은 무결성만 보장합니다. 소스에서는 `rust/kube-ready-verifier/verify.sh`가 `cargo build --release --offline` 후 바로 실행합니다. `tools/bench-verifier.sh`(`ITERATIONS` 기본 20)는 bash attest와 Rust 검증기의 실행 시간을 비교하는 정보용 벤치마크입니다.

## Sandbox(gVisor) 노드 profile

박스는 사용자 코드를 실행하지 않고 sandbox 실행에 필요한 노드 capability와 evidence만 제공합니다.

| Profile | 내용 |
|---|---|
| `standard` | 기존 containerd/runc. sandbox runtime 불필요 |
| `sandbox` | runsc(gVisor) runtime handler와 Kubernetes `RuntimeClass` |
| `hardened-sandbox` | sandbox에 노드 taint/label, 제한적인 seccomp/capability baseline, NetworkPolicy 요구를 더함 |

- **이미지에 넣기**: 빌드 시 `SANDBOX_PROFILE=1`이면 `10-sandbox-runtime.sh`가 고정 해시로 확인한 gVisor tarball에서 `/usr/local/bin/runsc`, `containerd-shim-runsc-v1`, helper를 설치하고 `/etc/vagrant-box/sandbox-manifest.json`을 씁니다. containerd 설정은 `/etc/containerd/conf.d/50-runsc.toml`에 참조용으로 두며, containerd가 이 디렉터리를 자동으로 읽지 않으므로 `config.toml`의 `imports`로 연결해야 합니다. 이미 `config.toml`이 있으면 runsc 핸들러를 덧붙입니다. Packer 변수 지정은 [빌드·릴리스 도구 레퍼런스](/oss/kube-ready-box/tools-reference)를 참고하세요.
- **노드 점검**: `sudo ./sandbox/preflight-sandbox.sh`(`SANDBOX_PROFILE` 기본 `standard`, `SANDBOX_REPORT` 기본 `/tmp/kube-ready-box-sandbox.json`, 리포트는 `schema` 필드 없이 `schema_version: 1`). runsc가 없거나 containerd 핸들러가 없으면 standard에서는 UNKNOWN, 그 외 profile에서는 FAIL입니다. user namespace, `pid_max`, `overlay`/`br_netfilter`도 봅니다.
- **artifact 정보**: `sandbox/artifact-manifest.sh`(`RUNSC_PATH`, `RUNTIME_CONFIG`)가 runsc 버전·digest를 기록합니다.
- **클러스터 매니페스트**: `sandbox/runtimeclass.yaml`은 `RuntimeClass` `gvisor`(handler `runsc`, pod overhead CPU 10m·메모리 16Mi, nodeSelector `kube-ready-box/sandbox: "true"`와 같은 키의 NoSchedule toleration)입니다. `sandbox/network-policy.yaml`은 `sandbox` 네임스페이스의 기본 egress를 `kube-system`으로 가는 DNS(UDP/TCP 53)만 허용합니다.
- **클러스터 검증**: `sandbox/smoke-test.sh`는 RuntimeClass가 있는지 확인한 뒤 RuntimeDefault seccomp, 권한 상승 금지, capability 전부 제거로 `busybox:1.36` pod를 띄워 봅니다(RuntimeClass가 없으면 종료 3). `sandbox/verify-sandbox-evidence.sh`(`RUNTIME_CLASS` 기본 `gvisor`, `NAMESPACE` 기본 `kube-ready-sandbox-test`, `IMAGE` 기본 `busybox:1.36`, `OUTPUT` 기본 `sandbox-evidence.json`)가 `kubectl`로 테스트 pod를 띄워 RuntimeClass 선언·지원, 실제 sandbox 실행, `NoNewPrivs: 1`과 `Seccomp: 2`(RuntimeDefault), negative 테스트, 리소스를 확인합니다. `RESOLUTION_ID`, `INVOCATION_DIGEST`는 상위 계층의 상관 ID를 기록만 합니다.

## Evidence 스키마 목록

| 스키마 | 만드는 곳 |
|---|---|
| `kube-ready-node-preflight/v1` | 박스 내장 `k8s-node-preflight` |
| `kube-ready-readiness/v1` | `node-readiness-attest.sh`, manifest, drift, `rocky/preflight.sh`, `nixos/preflight.sh` |
| `kube-ready-growroot/v1` | 첫 부팅 루트 확장 (`/etc/vagrant-box/growroot.json`) |
| `kube-ready-identity/v1` | 첫 부팅 identity 재생성 (`/etc/vagrant-box/identity-attestation.json`) |
| `kube-ready-network/v1`, `-storage/v1`, `-time/v1`, `-security/v1`, `-observability/v1` | 영역별 검증기 |
| `kube-ready-sandbox/v1` | `sandbox/verify-sandbox-evidence.sh`, `sandbox/artifact-manifest.sh`, 빌드 시 `10-sandbox-runtime.sh`(`sandbox-manifest.json`) |
| `kube-ready-contracts/v1` | `tools/kube-ready-contracts.sh` |
| `kube-ready-evidence/v1` | `kube-ready-verifier` |
| `kube-ready-vm-matrix/v1` | `test-vm/matrix.sh` |
