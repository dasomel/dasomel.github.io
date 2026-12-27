---
title: 빌드·릴리스 도구 레퍼런스
description: Makefile 타깃, packer/build.sh 옵션과 Packer 변수, 릴리스·CVE 스캔·카탈로그 도구, 공급망 가드, test-vm 하네스, GitHub Actions 워크플로 정리.
project: Kube-Ready-Box
path: kube-ready-box/tools-reference
order: 1406
lastModified: 2026-12-28
---

# 빌드·릴리스 도구 레퍼런스

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-28 확인

저장소에 있는 사용자·운영자용 명령을 한곳에 모았습니다. 빌드와 릴리스 흐름 자체는 [Packer 빌드 & 릴리스](/oss/kube-ready-box/operations), 노드 쪽 검증기는 [Readiness 모듈 & Evidence 계약](/oss/kube-ready-box/readiness-modules)에 있습니다.

## Makefile 타깃

포트폴리오 공통 이름으로 기존 도구를 감싼 얇은 래퍼입니다.

| 타깃 | 하는 일 |
|---|---|
| `make help` | 타깃 목록 |
| `make fmt` | `packer fmt -check -diff` |
| `make lint` | shellcheck(`--severity=warning`), `bash -n`, `template-consistency-check`, `host-mutation-guard`와 각 테스트, actionlint(설치돼 있을 때) |
| `make test` | Rust 검증기 `cargo check/test/build --locked --offline`과 CLI 계약 테스트, `kube-ready-contracts.sh` JSON 스모크, `tools/tests/*` 회귀 테스트. `sbom-license-gate-root-test`는 `dpkg-query`가 있을 때만 |
| `make security` | `unpinned-input-guard.sh`와 테스트. `ROOT=<추출한 이미지 루트>`를 주면 `image-identity-security-check.sh`도 실행 |
| `make license` | `ROOT`(기본 현재 시스템) 대상으로 `sbom-license-gate.sh` |
| `make sbom` | 안내만 출력. 패키지 inventory와 manifest는 빌드 중 게스트 안에서 `generate-sbom.sh`가 만듭니다(SPDX/CycloneDX SBOM은 게스트에 Trivy가 있을 때만). |
| `make build` / `make package` | `UBUNTU_VERSION`(기본 24.04), `FILESYSTEM`(기본 ext4)로 `packer/build.sh all` |
| `make e2e` | `test-vm/matrix.sh` |
| `make clean` | `packer/build.sh clean` (`*.box`, `output-*/`, `packer_cache/` 삭제) |
| `make release VERSION=... ACTION=init\|promote\|rollback\|verify` | `tools/release-promote.sh` (Makefile의 `VERSION` 기본값은 0.2.3) |
| `make research-check` | `scripts/research/check-research-evidence.py` |

## packer/build.sh

| 명령 | 동작 |
|---|---|
| `init` | `packer init .` (플러그인 설치) |
| `validate` | `packer validate -var ubuntu_version=...` 후 `tools/template-consistency-check.sh` |
| `virtualbox-amd64`, `virtualbox-arm64`, `vmware-amd64`, `vmware-arm64` | 해당 조합 하나 빌드 |
| `virtualbox`, `vmware` | 그 provider의 amd64·arm64를 병렬 빌드 |
| `all` | 호스트 아키텍처에서 가능한 두 조합을 병렬 빌드(arm64 호스트는 VMware·VirtualBox arm64, x86 호스트는 amd64 둘) |
| `clean` | `*.box`, `output-*/`, `packer_cache/` 삭제 |

| 옵션 / 환경변수 | 값 |
|---|---|
| `--fs=` / `--filesystem=` | `ext4`(기본) 또는 `xfs` |
| `--version=` 또는 `UBUNTU_VERSION` | `24.04`(기본) 또는 `26.04` |
| `--os=` | `ubuntu`(기본) 또는 `rocky`. Rocky는 arm64 대상만 |
| `ROCKY_VERSION` | 기본 `9`. Packer 변수 검증이 `9` 외 값을 거부합니다. |

- Apple Silicon에서 amd64 대상을 요청하면 즉시 종료합니다. VirtualBox arm64는 7.2.6 미만이면 경고 후 계속할지 묻고, VMware arm64는 Fusion이 설치되지 않았으면 종료합니다.
- 로그는 `packer/logs/build-<provider>-<arch>-<fs>-<시각>.log`에 남습니다.
- 빌드마다 출처 정보를 `PKR_VAR_commit_sha`(git HEAD), `PKR_VAR_build_id`(`GITHUB_RUN_ID` 또는 `local`과 시각), `PKR_VAR_workflow_run`(Actions run URL 또는 `local`), `PKR_VAR_box_version`(`git describe`)으로 넘겨 `manifest.json`과 `info.txt`에 기록합니다.

### Packer 변수 (`packer/plugins.pkr.hcl`)

| 변수 | 기본값 | 설명 |
|---|---|---|
| `ubuntu_version` | `24.04` | `24.04`, `26.04`만 허용 |
| `filesystem` | `ext4` | `ext4`, `xfs`만 허용 |
| `rocky_version` | `9` | `9`만 허용(10은 미구현) |
| `cpus` / `memory` | 2 / 2048 | 빌드 VM 자원. `vmware-arm64`와 Rocky 템플릿은 메모리를 4096으로 고정 |
| `disk_size` | 1000000 | MB 단위, thin provisioning |
| `headless` | true | `vmware-arm64`와 Rocky VMware 템플릿은 `false`로 고정 |
| `ssh_username` / `ssh_password` | `vagrant` / `vagrant` | 빌드용 계정 |
| `sandbox_profile` | `0` | `1`이면 `10-sandbox-runtime.sh`가 gVisor 설치 |
| `gvisor_release` | `latest` | `10-sandbox-runtime.sh`에 `GVISOR_RELEASE`로 전달 |
| `restrict_build_egress` | `0` | `1`이면 `00-egress-restrict.sh`가 빌드 egress 제한 |
| `commit_sha`, `build_id`, `workflow_run`, `box_version` | `unknown`, `local`, `local`, `0.2.3` | 출처 정보(보통 `build.sh`가 `PKR_VAR_*`로 덮어씀) |

`build.sh`에는 sandbox·egress 옵션이 없으므로 `PKR_VAR_sandbox_profile=1`처럼 환경변수로 줍니다. `10-sandbox-runtime.sh`는 gVisor `20261123.2`(스크립트 기본값)와 rollback 대상 `20261026.0`의 x86_64/aarch64 SHA-256을 코드에 고정하고, 그 밖의 릴리스는 `GVISOR_SHA256`이 없으면 설치 전에 중단합니다. Packer 변수 `gvisor_release`의 기본값 `latest`가 스크립트로 그대로 전달되므로 sandbox 빌드에서는 `PKR_VAR_gvisor_release=20261123.2`를 함께 지정해야 합니다(`latest`에는 고정 해시가 없음).

플러그인은 `virtualbox = 1.1.3`, `vmware = 2.1.4`, `vagrant = 1.1.7`로 정확한 버전에 고정되어 있습니다. CI용 `tools/packer-init.sh`는 `packer init`이 실패하면(VMware 플러그인 다운로드 504) 같은 버전을 `gh release download`로 받아 SHA256SUMS를 확인한 뒤 설치합니다(Linux x86_64 전용).

### 빌드 egress 제한

`RESTRICT_BUILD_EGRESS=1`(Packer 변수 `restrict_build_egress=1`)이면 provisioning 중 outbound를 ipset/iptables 체인 `KUBE_READY_EGRESS`와 dnsmasq로 허용 도메인에만 엽니다. 허용 목록은 Ubuntu/Rocky 미러, GitHub(`github.com`, `api.github.com`, `objects.githubusercontent.com` 등), `storage.googleapis.com`, NTP 서버입니다. `99-cleanup.sh`가 체인·ipset·dnsmasq와 `resolv.conf`를 원래대로 되돌립니다. 기본값이 꺼져 있는 이유는 전체 Packer VM 빌드에 대한 end-to-end 검증이 아직 없기 때문입니다.

## 릴리스 도구 (`tools/release/`)

| 명령 | 옵션 | 비고 |
|---|---|---|
| `build-arm64.sh` | `--ubuntu-version X.Y.Z`, `--rocky-version X.Y.Z`, `--only '<os> <os-version> <fs>'`, `--dry-run` | 직렬 빌드, 대상마다 1회 재시도, `packer/dist`에 이미 있으면 건너뜀. 로그 `packer/logs/release-*-try<N>.out`. 종료 코드는 실패한 대상 수(사용법 오류 64) |
| `verify-candidate.sh <box>` | `--stage scan\|boot\|all`, `--evidence-dir DIR`, `--dry-run` | 파일 이름은 `<short>-<provider>-<arch>-<version>.box`. `all`에서 scan이 PASS가 아니면 boot를 건너뜀. boot는 `vmware_desktop`/arm64만 로컬 실행. 종료 0 통과, 1 FAIL, 2 UNKNOWN·사용법, 3 실행된 단계 없음. v0.3.10 태그 이후 main에서는 다른 VMware VM이 떠 있거나 게스트 MAC이 새 VM과 다르면 boot를 거부 |
| `setup-scan-vm.sh` | `--dry-run`, `SCAN_LIMA`(기본 `krbscan`) | macOS에서 스캔용 Lima VM(vz, 2 CPU, 4 GiB, 40 GiB) 생성. Trivy는 `box-cve-scan.yml`에 고정한 버전·SHA-256과 일치할 때만 설치 |
| `evidence.py` | `--release`, `--source-commit`, `--trigger`(필수), `--dist`, `--evidence-dir`, `--out-dir`, `--ci-run SHORT=RUN_ID`, `--expect-version FAMILY=VER`, `--extra-image JSON`, `--observed-at`, `--boot-not-run SHORT=REASON`(v0.3.10 태그 이후) | `BOX-SHA256SUMS`와 evidence JSON 생성. `--boot-not-run`으로 지정한 arm64 박스는 boot `UNKNOWN` |
| `wait-dhcp-lease.py` | `--leases`, `--mac`, `--packer-log`, `--max-wait`(기본 2100초), `--grace`, `--check` | 이전 빌드 VM의 VMware DHCP 임대 만료를 기다림(`build-arm64.sh`의 Ubuntu 26.04 시도 전에 실행). 종료 0 통과, 1 max-wait 초과, 3 `--check`에서 활성 임대, 64 사용법 오류 |

## 카탈로그와 CVE 스캔 도구

| 명령 | 사용법 |
|---|---|
| `tools/box-catalog.py add` | `--catalog`, `--name`, `--version`, `--provider`, `--arch`, `--url`, `--box`(필수), `--description`, `--replace`. 같은 version+provider+arch에 다른 checksum이 있으면 `--replace` 없이는 실패 |
| `tools/box-catalog.py verify DIR` | `--box-dir`로 로컬 `.box`와 checksum 대조 |
| `tools/box-cve-scan.sh <catalog.json> <work-dir>` | 카탈로그 최신 버전을 받아 체크섬 확인 후 Trivy 스캔. 환경변수 `BOX_FILE`(로컬 박스 사용), `FAIL_ON`(기본 `CRITICAL,HIGH`), `TRIVY`, `PROVIDER`/`ARCH`. 결과 `trivy.json`, `summary.json`. 종료 0 PASS, 1 FAIL, 2 UNKNOWN |
| `sudo tools/box-pkgdb-extract.sh <disk-image> <out-dir>` | vmdk/qcow2/raw 디스크를 읽기 전용으로 마운트해 os-release, dpkg status, rpmdb, 박스 manifest와 허용 목록 단독 바이너리만 꺼냄. 비어 있지 않은 출력 디렉터리는 거부, 호스트당 한 번에 하나(lock) |
| `tools/box-cve-report.py <summaries-dir> <expected-count> <run-url>` | 박스별 `summary.json`으로 이슈 본문 생성. 종료 0 전부 PASS, 1 FAIL/UNKNOWN/누락, 2 사용법, 3 내부 오류 |

수용된 예외는 `tools/box-cve-scan.trivyignore.yaml`에만 둘 수 있고 환경변수로 바꿀 수 없습니다. 항목은 바이너리 경로로 범위를 좁히고 `expired_at`이 지나면 억제가 풀립니다. v0.3.10 시점 예외 목록은 비어 있습니다.

## release-promote 상태 기계

`tools/release-promote.sh`(`VERSION=vX.Y.Z tools/release-promote.sh <init|promote|rollback|verify>`)는 `release-evidence/<VERSION>/` 아래에 불변 릴리스 상태를 관리하는 별도 도구입니다. v0.3.x GitHub Release 흐름은 `tools/release/`를 씁니다.

<Mermaid chart={`flowchart LR
  C["candidate"] -->|"promote: evidence 5종"| S["staging"]
  S -->|"promote: + matrix 전부 PASS"| P["production"]
  C -.->|"rollback"| R["rolled_back"]
  S -.->|"rollback"| R
  P -.->|"rollback"| R`} />

| 하위 명령 | 동작 |
|---|---|
| `init` | `release-state.env`(stage=candidate)와 `required-matrix.txt` 생성. 매트릭스는 `PROVIDER_MATRIX`(기본: virtualbox/vmware × amd64/arm64 × ext4/xfs 8개) |
| `promote` | 한 단계씩 전진. evidence 5종(`verification.json`, `SHA256SUMS`, `sbom.json`, `security-report.json`, `license-report.json`)이 있고 유효해야 하며, `security-report`·`license-report`의 `status`는 PASS만 통과(`ALLOW_UNKNOWN_EVIDENCE=1`이면 UNKNOWN 허용). production으로 갈 때는 `verification.json`의 `cases`에 매트릭스 대상이 모두 PASS여야 함 |
| `rollback` | `PREVIOUS_VERSION`(staging 또는 production이었던 버전)으로 되돌림. `ROLLBACK_REASON`(기본 `operator-requested`). `release-evidence/rollback/rollback-pin.env`와 `history.tsv` 기록, 현재 버전은 `rolled_back` |
| `verify` | 상태 파일, 버전, stage, 매트릭스, evidence를 다시 점검 |

`RUN_RUST_VERIFIER=1`이면 `kube-ready-verifier verify-evidence`로 같은 evidence를 교차 검증하고, 결과가 다르면 실패합니다. 단계 전환은 `promotion-log.tsv`에 쌓입니다.

## 공급망·이미지 가드

| 도구 | 하는 일 |
|---|---|
| `tools/unpinned-input-guard.sh` | 셸 스크립트의 curl/wget이 브랜치 HEAD(`/master/`, `/main/`, `/HEAD/`)나 `/releases/latest`를 가리키거나 Packer 플러그인 버전 제약이 열려 있으면 실패. 같은 줄의 `unpinned-guard:allow` 표시는 예외 |
| `tools/host-mutation-guard.sh` | 배포되는 소스에서 방화벽·LSM을 바꾸는 명령(`iptables`, `nft`, `ufw`, `firewall-cmd`, `setenforce`, `aa-disable`, `systemctl stop/disable apparmor` 등)과 NixOS의 `security.apparmor.enable`/`networking.firewall.enable = false`를 정적으로 찾아 실패. 읽기 전용 호출은 허용하고, `.github/workflows`는 검사하지 않음 |
| `tools/image-identity-security-check.sh <root>` | 추출한 이미지 루트에서 SSH host 개인키, cloud-init 인스턴스 상태, 설치기 user-data의 자격 증명 흔적을 점검. 값은 출력하지 않음. `/`를 가리키면 `ALLOW_HOST_ROOT=1` 없이는 거부 |
| `tools/sbom-license-gate.sh` | dpkg 패키지 라이선스를 `etc/license-policy.conf`(허용 목록·`DENY_LICENSES`·`DENY_PACKAGES`)와 `etc/license-exceptions.tsv`로 판정해 `license-report.json` 생성. `ROOT`가 `/`가 아니면 그 이미지의 dpkg admindir를 읽음. 환경변수 `EVIDENCE_DIR`, `POLICY_FILE`, `EXCEPTIONS_FILE`, `OUTPUT` |
| `tools/sbom-upgrade-diff.py OLD NEW` | 두 릴리스의 패키지 inventory(SPDX/CycloneDX JSON 또는 텍스트 목록) 비교. `--markdown`이면 표, 기본은 JSON. 입력 오류는 종료 2 |
| `tools/template-consistency-check.sh` | 같은 OS 계열(Ubuntu/Rocky) 템플릿들의 provisioner 스크립트 순서가 다르면 실패 (`packer validate`가 못 잡는 누락 방지) |
| `tools/airgap-bundle.sh prepare\|verify\|list` | `UBUNTU_VERSION`, `ARCH`, `BUNDLE_ROOT`(기본 `build-inputs`). `prepare`는 고정 ISO(업스트림 SHA256SUMS로 확인), apt 패키지, Ubuntu archive keyring을 받아 `manifest.env`와 `SHA256SUMS` 작성. `verify`는 네트워크 없이 무결성만 확인 |

## test-vm 하네스

| 명령 | 옵션 |
|---|---|
| `bash test-vm/verify_box.sh <provider>` | `--rfp-profile`, `--air-gapped`(RFP profile 포함, 오프라인 설치 가능성까지 점검), `--strict-runtime`, `--narwhal-output FILE`(RFP 리포트를 파일로 저장). 같은 값을 `RFP_PROFILE`, `AIR_GAPPED`, `STRICT_RUNTIME`, `NARWHAL_OUTPUT`로도 줄 수 있음 |
| `bash test-vm/matrix.sh` | `MATRIX='provider\|box,...'`(또는 `PROVIDER`, `BOX`), `STRICT_RUNTIME`(기본 0), `RFP_PROFILE`(기본 1), `OUTPUT`(기본 `matrix-evidence.json`, 스키마 `kube-ready-vm-matrix/v1`) |
| `test-vm/lima/prepare-image.sh <box> <qcow2>` → `test-vm/lima/run.sh <qcow2>` | Ubuntu arm64 박스를 qcow2로 바꿔 lima(vz)에서 박스 검증과 단일 노드 kubeadm 클러스터를 확인하는 PoC. `LIMA_NAME`, `LIMA_CPUS`(4), `LIMA_MEMORY`(6GiB), `LIMA_DISK`(1000GiB), `POD_CIDR`, `KEEP=1` |

Lima 경로는 PoC이며 배포 형식은 Vagrant 박스뿐입니다. 2026-11-08 실행에서 26.04 박스로 kubeadm 초기화, Flannel, Service DNS까지 확인했습니다.

## GitHub Actions 워크플로

| 워크플로 | 트리거 | 내용 |
|---|---|---|
| `validate.yml` | PR, main push | packer fmt/validate, shellcheck, 공급망 가드와 negative 테스트, Rust 검증기, contract 문법, 라이선스, readiness negative 테스트 |
| `build-amd64.yml` | 수동(`ubuntu_version`, `filesystem`=ext4/xfs/both) | `ubuntu-22.04` 러너에서 VirtualBox 빌드와 부팅 테스트 |
| `build-arm64.yml` | 수동(`ubuntu_version`, `provider`=vmware/virtualbox/both, `filesystem`) | self-hosted macOS ARM64 러너 |
| `build-nixos.yml` | 수동(`format`=vagrant-virtualbox/vagrant-libvirt/raw-efi) | NixOS 이미지 빌드 |
| `box-cve-scan.yml` | 매일 01:17 UTC, 수동, 관련 파일 PR | 카탈로그 박스 CVE 스캔과 `security` 이슈 동기화. NixOS는 `not-covered` 작업이 UNKNOWN으로 보고 |
| `pages.yml` | main push(카탈로그 변경), 수동 | GitHub Pages 배포 |
| `release-verifier.yml` | `v*` 태그, 수동 | `kube-ready-verifier` x86_64/aarch64 바이너리와 `SHA256SUMS` 게시 |
| `nixos-apparmor-vm-test.yml` | 관련 PR, 수동 | NixOS AppArmor VM 테스트 |
| `sandbox-enforcement-evidence.yml` | 관련 PR, main push | sandbox evidence 계약 테스트 |
| `agent-contract.yml`, `research-evidence.yml`, `research-evidence-backfill.yml`(매주 월 00:17 UTC), `publish-project-status.yml`, `publish-openforge-status.yml`, `cleanup-merged-branch.yml` | 각각 | 에이전트 계약 검증, 연구 evidence 기록·백필, 포트폴리오 상태 게시, 머지된 브랜치 정리 |
