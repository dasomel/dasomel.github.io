---
title: "릴리스 & 배포"
description: "GitHub Release + GitHub Pages 카탈로그 배포, v0.3.x 릴리스 이력, 일일 CVE 스캔 및 배포 체크리스트"
project: "Kube-Ready-Box"
order: 303
lastModified: 2026-12-27
---

# 릴리스 & 배포

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-27 확인

## 배포 전략

Kube-Ready-Box는 `.box` 파일을 **GitHub Release asset**으로, Vagrant catalog JSON을 **GitHub Pages**(`https://dasomel.github.io/kube-ready-box/boxes/` 아래 박스 이름별 JSON)로 배포합니다. Vagrant는 HTTP URL이 `application/json`을 돌려줄 때만 카탈로그로 취급하기 때문에 카탈로그는 Pages에 두고 Release asset을 가리키게 합니다. 파일시스템(ext4, xfs)별로 Box를 분리하며 카탈로그 이름은 `ubuntu-24.04-ext4`, `ubuntu-24.04-xfs`, `ubuntu-26.04-ext4`, `ubuntu-26.04-xfs`, `rocky-9-ext4`, `rocky-9-xfs`, `nixos-kube-ready`입니다. 자세한 내용은 [box-distribution.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/box-distribution.md)를 참고하세요.

최신 릴리스는 [v0.3.10](https://github.com/dasomel/kube-ready-box/releases/tag/v0.3.10)(2026-12-27)입니다. Ubuntu 0.3.10과 Rocky 0.1.8 박스 10개가 이 릴리스의 asset이고, `nixos-kube-ready` 0.2.5는 v0.3.8 asset이 그대로 최신입니다.

**이 릴리스의 arm64 박스는 부팅 검사를 실행하지 않았습니다**(evidence `boot.status` = `UNKNOWN`). amd64 박스의 부팅 증거는 `build-amd64.yml` run [52030609245](https://github.com/dasomel/kube-ready-box/actions/runs/52030609245)(24.04)와 [51736360819](https://github.com/dasomel/kube-ready-box/actions/runs/51736360819)(26.04)입니다. 당시 같은 vmnet을 쓰는 다른 VM(narwhal `master-1`)이 떠 있어 `vagrant up`이 새 VM 대신 그 VM에 접속했습니다([mistakes-log #36](https://github.com/dasomel/kube-ready-box/blob/main/docs/mistakes-log.md)).

| Box | 버전 | Provider | Arch | Kernel | 크기 |
|---|---|---|---|---|---|
| `ubuntu-24.04-ext4` / `-xfs` | 0.3.10 | vmware_desktop | arm64 | 6.8.0-163-generic | 1.53 / 1.56 GiB |
| `ubuntu-24.04-ext4` / `-xfs` | 0.3.10 | virtualbox | amd64 | 6.8.0-163-generic | 1.58 / 1.65 GiB |
| `ubuntu-26.04-ext4` / `-xfs` | 0.3.10 | vmware_desktop | arm64 | 7.0.0-56-generic | 1.74 / 1.98 GiB |
| `ubuntu-26.04-ext4` / `-xfs` | 0.3.10 | virtualbox | amd64 | 7.0.0-56-generic | 1.70 / 1.90 GiB |
| `rocky-9-ext4` / `-xfs` | 0.1.8 | vmware_desktop | arm64 | 5.14.0-741.38.1.el9_9 | 1.82 / 1.98 GiB |
| `nixos-kube-ready` | 0.2.5 | libvirt | arm64 | 6.18.66 | 0.97 GiB |

Release에는 `.box`와 함께 `BOX-SHA256SUMS`와 구조화된 `v0.3.10-evidence.json`이 올라갑니다. 이전 버전은 각자의 릴리스 asset으로 남고, 카탈로그에는 Ubuntu 0.3.0–0.3.9, Rocky 0.1.1–0.1.7 등 이전 버전도 계속 나열됩니다. VMware amd64, VirtualBox arm64, Rocky/NixOS amd64 박스는 없습니다.

## v0.3.x 릴리스 이력

v0.3.1 이후 릴리스는 대부분 일일 CVE 스캔이 트리거한 보안 재빌드입니다. 소스 변경 없이 빌드 중 `apt-get full-upgrade` / `dnf -y update`가 배포판 수정을 가져오는 경우가 많습니다.

| 릴리스 | 날짜 | 박스 | 주요 내용 |
|---|---|---|---|
| v0.3.0 | 2026-11-01 | Ubuntu 0.3.0, Rocky 0.1.1, NixOS 0.2.2 | 배포 채널을 GitHub Release + Pages로 이전, CVE 재빌드 |
| v0.3.1 | 2026-11-02 | Ubuntu 0.3.1 | 설치기가 GRUB에 남긴 커널 인자와 설치용 커널 잔재 제거. 2026-11-03 VirtualBox amd64 박스 추가 |
| v0.3.2 | 2026-11-08 | Ubuntu 0.3.2, Rocky 0.1.2 | `apt` CVE와 Rocky 커널 errata. 일일 Box CVE 스캔과 보안 이슈 자동 동기화 도입 |
| v0.3.3 | 2026-11-10 | Ubuntu 0.3.3, Rocky 0.1.3 | 단독 바이너리 스캔 도입 후 `yq` v4.54.3으로 교체. readiness 점검 확장 |
| v0.3.4 | 2026-11-16 | Ubuntu 0.3.4, NixOS 0.2.3 | glibc·perl MEDIUM 수정, NixOS 커널 갱신 |
| v0.3.5 | 2026-11-23 | Ubuntu 0.3.5, Rocky 0.1.4, NixOS 0.2.4 | 전 박스 재빌드(Rocky Linux 9.9). 릴리스 도구 `tools/release/` 도입 |
| v0.3.6 | 2026-11-27 | Ubuntu 0.3.6 | Ubuntu 26.04 AppArmor 설정이 컨테이너 내부 signal을 막는 문제 수정 |
| v0.3.7 | 2026-11-28 | Rocky 0.1.5, Ubuntu 26.04 0.3.7 | Rocky 커널 HIGH·openssh, 26.04 `binutils` MEDIUM |
| v0.3.8 | 2026-12-08 | Ubuntu 0.3.8, Rocky 0.1.6, NixOS 0.2.5 | Rocky 커널 CRITICAL/HIGH와 sqlite·git, Ubuntu MEDIUM backlog(rsync, sqlite, openssl 등)와 새 커널, NixOS 커널 6.18.66 |
| v0.3.9 | 2026-12-19 | Ubuntu 0.3.9, Rocky 0.1.7 | `yq` v4.55.1(CVE-2026-97054), Ubuntu 24.04 shadow CVE-2026-150246, Rocky 커널·glibc·expat·dbus HIGH/CRITICAL. `ubuntu-26.04-xfs` arm64는 12-21 추가 |
| v0.3.10 | 2026-12-27 | Ubuntu 0.3.10, Rocky 0.1.8 | Ubuntu 커널 6.8.0-163(24.04)·7.0.0-56(26.04), Rocky grub2·samba/ldb/talloc·sqlite·shadow-utils HIGH. arm64 부팅 검사 미실행 |

날짜는 CHANGELOG 기준입니다(v0.3.9의 GitHub 게시 시각은 2026-12-18 UTC, v0.3.10은 두 날짜가 2026-12-27로 같음). 상세 내용은 [CHANGELOG](https://github.com/dasomel/kube-ready-box/blob/main/CHANGELOG.md)와 [security-response.md](https://github.com/dasomel/kube-ready-box/blob/main/docs/security-response.md)를 참고하세요.

## Vagrant Cloud 종료와 마이그레이션

HashiCorp가 HCP Vagrant(Vagrant Cloud)를 종료합니다. 신규 box/registry 생성은 2026-10-01에 중단됐고, 지원은 2026-11-02에 종료됐으며, 호스팅된 모든 box(기존 `dasomel/*` 포함)는 2026-12-31 이후 삭제됩니다([공지](https://developer.hashicorp.com/hcp/docs/vagrant/hcp-vagrant-eol)). 이전의 HCP Service Principal 인증과 `vagrant cloud publish` 기반 업로드 파이프라인은 더 이상 사용하지 않습니다.

Ubuntu 버전 라인은 0.3.0으로 초기화됐습니다. 1.1.0은 Vagrant Cloud에만 올라간 마지막 버전이며 Vagrant는 1.1.0을 0.3.x보다 높게 취급하므로, 기존 사용자는 `vagrant box remove dasomel/<box> --box-version 1.1.0`을 먼저 실행해야 합니다. 저장소의 `v1.1.0` 태그(2026-07)는 이 Vagrant Cloud 시절 버전이며, 현재 릴리스 라인은 v0.3.x입니다. Rocky와 NixOS는 각자의 버전 라인을 씁니다.

```ruby
config.vm.box     = "dasomel/ubuntu-24.04-ext4"
config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"
```

## 배포 파이프라인

<Mermaid chart={`flowchart TB
  subgraph BUILD["빌드 (arm64 로컬 · amd64 CI)"]
    BOX(["Box 아티팩트"])
    GATE["후보 게이트<br/>(Trivy scan + boot)"]
    SUM["BOX-SHA256SUMS<br/>+ evidence JSON"]
    BOX --> GATE --> SUM
  end

  subgraph DIST["배포"]
    REL["GitHub Release<br/>(.box assets)"]
    CAT["GitHub Pages<br/>(boxes/*.json catalog)"]
    REL --> CAT
  end

  subgraph SCAN["CVE 스캔"]
    CVE["box-cve-scan.yml<br/>(daily)"]
    ISSUE["security 이슈 동기화"]
    CVE --> ISSUE
  end

  SUM --> REL
  CAT -->|"download + checksum"| CVE

  style BOX fill:#f9fafb,stroke:#d1d5db,color:#111
  style GATE fill:#f0fdf4,stroke:#059669,color:#111
  style SUM fill:#f0fdf4,stroke:#059669,color:#111
  style REL fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style CAT fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#111
  style CVE fill:#f0fdf4,stroke:#059669,color:#111
  style ISSUE fill:#f9fafb,stroke:#d1d5db,color:#111
  style BUILD fill:#fafafa,stroke:#d1d5db,color:#374151
  style DIST fill:#fff,stroke:#9ca3af,color:#111
  style SCAN fill:#fafafa,stroke:#d1d5db,color:#374151
`} />

## 일일 CVE 스캔

`.github/workflows/box-cve-scan.yml` 워크플로우가 매일(01:17 UTC) 그리고 수동/PR로 실행되어 다음을 수행합니다.

- `site/boxes/*.json` 카탈로그가 가리키는 박스를 내려받고 SHA-256을 검증합니다.
- 디스크에서 dpkg/rpm 패키지 DB를 추출해 Trivy로 스캔합니다(배포판이 수정한 CVE만 대상). 허용 목록의 단독 바이너리(`yq`, gVisor `runsc`·shim)도 스캔하며, `yq` 스캔 입력이 없으면 `UNKNOWN`입니다.
- 수정 가능한 CRITICAL/HIGH가 발견되면 실행이 실패하며, 이는 재빌드 신호입니다. MEDIUM backlog도 재빌드 때 함께 정리합니다(v0.3.4, v0.3.7, v0.3.8).
- 결과는 `security` 이슈 하나로 동기화됩니다. FAIL/UNKNOWN이면 이슈를 열거나 갱신하고, 모든 박스가 PASS일 때만 닫습니다.
- NixOS 박스는 dpkg/rpm DB가 없어 `UNKNOWN`으로 보고됩니다. `UNKNOWN`은 정상으로 취급하지 않습니다.

v0.3.10은 2026-12-24에 배포판이 공개한 수정 때문에 Box CVE 스캔 [#150](https://github.com/dasomel/kube-ready-box/issues/150)이 실패해 다시 빌드했습니다. v0.3.10 evidence에서 Ubuntu·Rocky 10개는 모두 스캔 PASS(수정 가능한 CRITICAL/HIGH 0건)이고, 부팅 상태는 amd64 4개가 PASS, arm64 6개가 `UNKNOWN`입니다. 게시 뒤 실행한 스캔 [52042260960](https://github.com/dasomel/kube-ready-box/actions/runs/52042260960)도 10개 모두 PASS였습니다. 스캔 예외 목록은 비어 있습니다.

## 배포 체크리스트

### 릴리스 전 (Pre-release)
- [ ] amd64: `build-amd64.yml`을 24.04 / 26.04로 실행해 빌드·부팅 테스트 통과
- [ ] arm64: `tools/release/build-arm64.sh`로 직렬 빌드
- [ ] 박스마다 `tools/release/verify-candidate.sh` 통과 (scan PASS, arm64 boot PASS. 부팅 전 `vmrun list`로 다른 VM이 없는지 확인하며, 부팅 검사를 못 돌리면 evidence에 `UNKNOWN`으로 남김)
- [ ] `tools/release/evidence.py`로 `BOX-SHA256SUMS`와 evidence JSON 생성, `docs/releases/`에 커밋
- [ ] CHANGELOG.md와 `docs/security-response.md`에 새 버전 기록
- [ ] 박스 버전이 기존에 배포된 버전보다 높은지 확인 (이미 공개된 버전은 덮어쓰지 않음)

### 릴리스 후 (Post-release)
- [ ] draft Release에 올린 asset digest가 로컬 SHA-256과 일치하는지 확인 후 publish
- [ ] `tools/box-catalog.py verify site/boxes` 후 카탈로그 PR 머지 (`pages.yml` 배포)
- [ ] `curl -sI <카탈로그 URL>`이 `content-type: application/json`인지 확인
- [ ] 깨끗한 환경에서 `vagrant box add <카탈로그 URL>`과 `vagrant up` 테스트
- [ ] 다음 날 `box-cve-scan` 결과 확인 (CRITICAL/HIGH 시 재빌드)
