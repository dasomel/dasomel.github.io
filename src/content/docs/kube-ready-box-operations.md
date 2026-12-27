---
title: Packer 빌드 & 릴리스
description: build.sh 기반 Packer 빌드, tools/release 릴리스 빌드·후보 게이트, GitHub Release/Pages 배포와 일일 CVE 스캔.
project: Kube-Ready-Box
path: kube-ready-box/operations
order: 1403
lastModified: 2026-12-27
---

# Packer 빌드 & 릴리스

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-27 확인

Packer 박스 빌드와 GitHub Release/Pages 배포 파이프라인입니다.

## Packer 빌드 명령어

빌드는 `packer/build.sh`로 실행합니다. 템플릿은 provider·아키텍처별 파일(`vmware-arm64.pkr.hcl`, `virtualbox-amd64.pkr.hcl`, `rocky-vmware-arm64.pkr.hcl` 등)이고 Ubuntu 버전과 파일시스템은 옵션으로 고릅니다.

```bash
cd packer

# Packer 플러그인 설치
./build.sh init

# 템플릿 검증 (template-consistency-check 포함)
./build.sh validate
./build.sh validate --version=26.04

# Ubuntu 24.04 (기본) ARM64 VMware, ext4 / xfs
./build.sh vmware-arm64
./build.sh vmware-arm64 --fs=xfs

# Ubuntu 26.04
./build.sh vmware-arm64 --version=26.04 --fs=xfs

# Intel/AMD 호스트에서 VirtualBox AMD64
./build.sh virtualbox-amd64 --version=26.04

# Rocky 9 (arm64만 지원)
./build.sh --os=rocky vmware-arm64 --fs=xfs
```

- 요구사항: Packer 1.10+ (CI는 1.15.4 고정), VMware Fusion 또는 VirtualBox 7.1+, 박스당 20GB 이상 디스크.
- 타임아웃: `ssh_timeout` 1시간(`vmware-arm64`와 Rocky 템플릿은 2시간), CI job 90분.
- `RESTRICT_BUILD_EGRESS=1`을 주면 빌드 중 외부 접속을 allowlist 도메인으로 제한합니다(기본은 제한 없음).
- NixOS 박스는 Packer가 아니라 `nixos/` flake로 디스크 이미지를 만들고 `package-box.sh`로 포장합니다.

## 릴리스 빌드 흐름

릴리스용 박스는 `tools/release/`의 스크립트로 만들고 검증합니다. 기존 버전은 덮어쓰지 않고 항상 새 버전을 만듭니다.

<Mermaid chart={`flowchart LR
  AMD["build-amd64.yml<br/>(GitHub x86 러너, VirtualBox)"] --> DIST["packer/dist/*.box"]
  ARM["tools/release/build-arm64.sh<br/>(로컬 Apple Silicon, VMware)"] --> DIST
  DIST --> GATE["verify-candidate.sh<br/>(Trivy scan → boot)"]
  GATE --> EVI["evidence.py<br/>(BOX-SHA256SUMS + evidence JSON)"]
  EVI --> REL["GitHub Release asset"]
  REL --> CAT["box-catalog.py → site/boxes<br/>(pages.yml 배포)"]`} />

1. **amd64**: `build-amd64.yml`을 Ubuntu 24.04와 26.04로 dispatch합니다. GitHub x86 러너(`ubuntu-22.04`)에서 VirtualBox로 빌드한 뒤 같은 러너에서 `vagrant up` 부팅 테스트까지 통과한 박스만 artifact로 받습니다.
2. **arm64**: `tools/release/build-arm64.sh --ubuntu-version 0.3.10 --rocky-version 0.1.8`이 대상을 하나씩 직렬로 빌드합니다. 대상마다 한 번 재시도하고, 이미 `packer/dist`에 있는 대상은 건너뜁니다. v0.3.10부터는 Ubuntu 26.04 시도 직전에 `wait-dhcp-lease.py`로 이전 빌드 VM의 낡은 VMware DHCP 임대가 만료되기를 기다리며, 기다릴 수 없으면 그 대상은 재시도 없이 실패합니다.
3. **후보 게이트**: `tools/release/verify-candidate.sh`가 박스마다 Trivy 스캔(PASS만 통과)과 VMware Fusion 부팅 검증(guest check, `vagrant reload`)을 실행합니다. amd64의 부팅 증거는 1번의 CI run입니다. v0.3.10 태그 이후 main에서는 다른 VMware VM이 떠 있으면 부팅 검증을 시작하지 않고, `vagrant up` 직후 게스트 MAC이 새 VM의 vmx MAC과 같은지 확인합니다.
4. **증거**: `tools/release/evidence.py`가 `BOX-SHA256SUMS`와 `v<버전>-evidence.json`을 만들고, 스캔이나 부팅이 하나라도 PASS가 아니면 거부합니다. 예외는 v0.3.10 태그 이후 추가된 `--boot-not-run <short>=<이유>`로, 지정한 arm64 박스의 부팅을 `UNKNOWN`으로 기록합니다(PASS로 세지 않음). v0.3.10의 arm64 박스 6개가 이 상태입니다. evidence는 `docs/releases/`에 커밋됩니다.
5. **배포**: draft Release에 `.box`, `BOX-SHA256SUMS`, evidence JSON을 올리고 업로드된 asset digest를 로컬 SHA-256과 비교한 뒤 publish합니다. `tools/box-catalog.py`로 `site/boxes/` 카탈로그를 갱신해 main에 머지하면 `pages.yml`이 GitHub Pages에 배포합니다.

Rust 검증기 `kube-ready-verifier`는 `v*` 태그마다 `release-verifier.yml`이 x86_64/aarch64 바이너리와 별도 `SHA256SUMS`를 릴리스에 올립니다. 각 스크립트의 옵션, Packer 변수, 공급망 가드와 워크플로 목록은 [빌드·릴리스 도구 레퍼런스](/oss/kube-ready-box/tools-reference)에 있습니다.

## 배포와 일일 CVE 스캔

- `.box`는 GitHub Release asset, Vagrant catalog JSON은 `https://dasomel.github.io/kube-ready-box/boxes/` 아래 박스 이름별 JSON입니다. 카탈로그 checksum은 Release에 올린 바로 그 파일의 SHA-256이어야 합니다.
- 최신 릴리스는 [v0.3.10](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.10)(2026-12-27)로 Ubuntu 0.3.10과 Rocky 9 0.1.8 박스 10개를 담고 있습니다(arm64 부팅 검사는 미실행). NixOS 0.2.5는 v0.3.8 asset 그대로입니다. 버전 이력은 [릴리스 & 배포](/oss/kube-ready-box/release)를 참고하세요.
- `.github/workflows/box-cve-scan.yml`은 **매일**(01:17 UTC) 실행됩니다. 카탈로그가 가리키는 박스를 내려받아 SHA-256을 확인하고, 디스크에서 추출한 패키지 DB와 허용 목록의 단독 바이너리(`yq`, gVisor 구성 요소)를 Trivy로 스캔합니다. 수정 가능한 CRITICAL/HIGH가 있으면 실패하며 이것이 재빌드 신호입니다. 결과는 `security` 이슈 하나로 동기화됩니다(FAIL/UNKNOWN이면 열거나 갱신, 모든 박스가 PASS일 때만 닫음).
- Vagrant Cloud 업로드 경로(`upload-boxes.sh`, `nixos/upload-nixos.sh`, `packer/scripts/upload-all.sh`)는 폐기되었고, CI의 `Publish to Vagrant Cloud` 작업은 2026-11-04에 제거됐습니다.
