---
title: "ClusterDeck 1.0.1 릴리스: 첫 안정 릴리스"
description: "1.0.0-rc.1의 변경을 포함한 첫 안정 릴리스입니다. 달라진 점, 그대로인 점, 설치 방법과 알려진 제약을 정리했습니다"
pubDate: 2026-12-28
tags: ["ClusterDeck", "Release", "macOS", "SwiftUI", "Rust", "Kubernetes", "Open Source"]
projects: ["clusterdeck"]
featured: false
draft: true
---

[ClusterDeck 1.0.1](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1)을 릴리스했습니다. 첫 안정 릴리스입니다. 1.0.0-rc.1의 모든 변경을 포함하며, 1.0.0 빌드는 따로 없습니다.

ClusterDeck은 자주 다시 만드는 VM·Kubernetes 환경에 접속하는 과정을 Profile 하나로 묶는 macOS 앱입니다. 만들게 된 배경은 [이전 글](/ko/posts/clusterdeck-why-i-built-it)에 적었습니다.

> **업데이트 전에 확인하세요.** **macOS 14 이상**이 필요합니다. Vagrant를 지원하지 않는 이전 빌드로 다시 내리면 `provider: vagrant` Profile이 숨겨집니다. 데이터는 `profiles.yaml`에 남습니다.

## 달라진 점

아래는 [0.10.0](/ko/posts/clusterdeck-0-10-0-release) 이후의 변경입니다.

- **원클릭 Connect**: 메뉴 막대나 Overview에서 바로 연결하고, 결과와 재시도를 그 자리에서 봅니다. 비밀번호나 bootstrap이 필요한 Profile은 메인 창을 엽니다.
- **진행 상황과 진단**: Connect 진행 상황을 Activity 로그로 보여 줍니다. Connection Doctor는 VM, SSH, kubeconfig, API, DNS를 읽기 전용으로 점검하고 원클릭 수정을 제안합니다.
- **`⌘K` 명령 팔레트**: 클러스터를 검색하고 작업을 실행합니다. 메뉴 막대에는 클러스터 상태와 "Connect all failing"이 추가됐습니다.
- **Vagrant**: 프로젝트에 연결된 Profile에서 멈춘 VM을 확인 후 시작할 수 있습니다. Connect할 때 SSH endpoint를 다시 확인합니다.
- **멈춘 VM에서 빠른 실패**: 응답 없는 VM이나 낡은 endpoint에서 오래 멈춰 있지 않습니다. CHANGELOG 기준으로 멈춘 VM에 대해 약 100초에서 약 30초로 줄었습니다.
- **접근성**: 색상을 WCAG AA 대비에 맞게 조정하고, VoiceOver 레이블과 Reduce Motion을 지원합니다.
- **파일 접근 권한 안내**: SSH 키가 `~/Documents`, `~/Desktop`, `~/Downloads`에 있고 출력 없이 SSH가 timeout되면, macOS의 Files & Folders 권한을 기다리는 중일 수 있다고 알려 줍니다.

## 그대로인 점

Profile과 상태 파일은 계속 `~/.clusterdeck/`에 있고, 업그레이드가 이 디렉터리를 지우지 않습니다. 릴리스는 여전히 ad-hoc 서명이며, 새 버전은 직접 내려받아 교체합니다.

`~/.clusterdeck/` 밖을 건드릴 때는 macOS의 권한 확인을 거칩니다. CA 신뢰 추가, `/etc/hosts`, 로컬 DNS는 직접 선택했을 때만 동작합니다. `~/.ssh/config`에는 `Include` 한 줄을 추가합니다.

## 설치

1. [릴리스 페이지](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1)에서 Mac에 맞는 파일을 받습니다. `SHA256SUMS.txt`도 함께 올라가 있습니다.
   - Apple Silicon: [ClusterDeck_1.0.1_aarch64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v1.0.1/ClusterDeck_1.0.1_aarch64.dmg)
   - Intel: [ClusterDeck_1.0.1_x64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v1.0.1/ClusterDeck_1.0.1_x64.dmg)
2. 이전 버전이 실행 중이면 종료하고, `.dmg`를 열어 앱을 Applications 폴더로 옮깁니다.
3. Apple Developer ID로 서명한 앱이 아니어서 처음 실행할 때 macOS가 차단합니다. macOS 15 이상에서는 한 번 실행을 시도한 뒤 **시스템 설정 → 개인정보 보호 및 보안**에서 **그래도 열기**를 누릅니다. macOS 14에서는 앱을 우클릭해 **열기**를 선택합니다. 자세한 내용은 [첫 실행 안내](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/COMPATIBILITY.md#32-first-launch-gatekeeper)에 있습니다.

연결 흐름은 [시작하기 문서](/oss/clusterdeck/getting-started)에 정리했습니다.

## 알려진 제약

- Apple Developer ID 서명과 공증이 없습니다.
- Intel용 빌드는 Apple Silicon에서 크로스 컴파일했고, Intel 하드웨어에서 실행 검증하지 않았습니다.
- SSH 키가 `~/Documents` 같은 보호 폴더에 있으면 Files & Folders 권한을 허용해야 할 수 있습니다.

문제가 있으면 [GitHub Issues](https://github.com/dasomel/clusterdeck/issues)에 남겨 주세요. Intel Mac에서 실행해 본 결과도 큰 도움이 됩니다. 전체 변경 내역은 [CHANGELOG](https://github.com/dasomel/clusterdeck/blob/v1.0.1/CHANGELOG.md)에 있습니다.
