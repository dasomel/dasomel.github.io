---
title: "ClusterDeck 0.10.0 릴리스: SwiftUI 네이티브 앱으로 바뀌었습니다"
description: "UI를 Tauri + React에서 SwiftUI로 교체한 첫 릴리스입니다. 달라진 점, 그대로인 점, 설치 방법과 알려진 제약을 정리했습니다"
pubDate: 2026-12-22
tags: ["ClusterDeck", "Release", "macOS", "SwiftUI", "Rust", "Kubernetes", "Open Source"]
projects: ["clusterdeck"]
featured: false
draft: false
---

[ClusterDeck 0.10.0](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0)을 릴리스했습니다. UI를 Tauri 2 + React에서 **SwiftUI**로 교체한 첫 버전입니다.

![ClusterDeck 0.10.0의 새 앱 아이콘](/images/clusterdeck/app-icon-0.10.0.png)

ClusterDeck은 자주 다시 만드는 VM·Kubernetes 환경에 접속하는 과정을 Profile 하나로 묶는 macOS 앱입니다. 호스트 발견부터 SSH 설정, kubeconfig 가져오기, 연결 확인까지 처리합니다. 만들게 된 배경은 [이전 글](/ko/posts/clusterdeck-why-i-built-it)에 적었습니다.

> **업데이트 전에 확인하세요.** 0.10.0부터 **macOS 14 이상**이 필요합니다.

## 달라진 점

- **SwiftUI 네이티브 앱**: 앱에 WebView가 더 이상 들어가지 않습니다. SSH와 kubeconfig를 다루는 Rust 코드는 UI와 분리된 코어로 정리했습니다.
- **메모리 사용량 감소**: 실행 10초 뒤 메모리가 135 MB에서 66 MB로 줄었습니다. 대부분 WebKit 헬퍼 프로세스가 사라진 효과입니다. 첫 창이 뜨는 속도는 이전과 차이가 없습니다.
- **메뉴 막대 추가**: 메뉴 막대에서 클러스터별 마지막 확인 상태를 보고 바로 열거나 연결 화면으로 이동할 수 있습니다.
- **새 앱 아이콘**: 겹친 유리 카드와 클러스터 그래프로 다시 그렸습니다.

메모리 수치는 릴리스 전 SwiftUI 빌드와 기존 Tauri 앱을 Mac 한 대에서 6회씩 측정한 중앙값입니다. 측정 방법과 한계는 [벤치마크 글](/ko/posts/clusterdeck-tauri-to-swiftui-benchmark)에 있습니다.

## 그대로인 점

발견 → SSH 설정 → kubeconfig → 확인으로 이어지는 흐름은 같습니다. `~/.clusterdeck/`에 저장하는 Profile과 상태 파일의 형식도 바뀌지 않았으므로 Profile을 다시 만들 필요가 없습니다.

## 설치

1. [릴리스 페이지](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0)에서 Mac에 맞는 파일을 받습니다.
   - Apple Silicon: [ClusterDeck_0.10.0_aarch64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v0.10.0/ClusterDeck_0.10.0_aarch64.dmg)
   - Intel: [ClusterDeck_0.10.0_x64.dmg](https://github.com/dasomel/clusterdeck/releases/download/v0.10.0/ClusterDeck_0.10.0_x64.dmg)
2. 이전 버전이 실행 중이면 종료하고, `.dmg`를 열어 앱을 Applications 폴더로 옮깁니다.
3. Apple Developer ID로 서명한 앱이 아니어서 처음 실행할 때 macOS가 차단합니다. macOS 15 이상에서는 한 번 실행을 시도한 뒤 **시스템 설정 → 개인정보 보호 및 보안**에서 **그래도 열기**를 누릅니다. macOS 14에서는 앱을 우클릭해 **열기**를 선택합니다.

## 알려진 제약

- Intel용 빌드는 Apple Silicon에서 크로스 컴파일했고, Intel Mac에서 실행해 보지 못했습니다.
- 측정 중 앱 종료가 15초 넘게 걸려 강제 종료한 일이 한 번 있었습니다. 이후 10번 더 실행했을 때는 재현되지 않았고, 원인은 아직 모릅니다.

문제가 있으면 [GitHub Issues](https://github.com/dasomel/clusterdeck/issues)에 남겨 주세요. Intel Mac에서 실행해 본 결과도 큰 도움이 됩니다. 전체 변경 내역은 [CHANGELOG](https://github.com/dasomel/clusterdeck/blob/main/CHANGELOG.md)에 있습니다.
