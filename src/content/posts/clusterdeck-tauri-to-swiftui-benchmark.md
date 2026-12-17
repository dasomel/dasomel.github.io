---
title: "Tauri에서 SwiftUI로: Rust 코어는 두고 셸만 바꾸고 직접 재 봤습니다"
description: "맥 네이티브를 향한 두 번째 시도. 기동 테스트로 메모리는 절반이 됐고, 벤치마크가 유휴 CPU 회귀도 잡았습니다"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "Benchmark", "Open Source", "DevTools", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck의 목표는 처음부터 **맥 네이티브 앱**이었습니다. 백엔드는 Rust로 만들었고, 첫 시도로 UI를 Tauri 2 + React로 올려 "맥 네이티브에 가깝게" 만들어 보았습니다. 이번에는 그 목표를 끝까지 밀어붙여 **Rust 코어는 그대로 두고 UI 셸만 SwiftUI로** 바꿨습니다([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)). "네이티브가 가볍다"는 말은 흔하지만, 같은 코어·같은 버전·같은 머신에서 기동 테스트로 직접 재 봤고, 그 과정에서 **전환 과정에서 생긴 실제 회귀도 하나 잡았습니다.**

## 무엇을 바꿨나

| | 이전 (Tauri) | 이후 (SwiftUI) |
|---|---|---|
| UI | TS/TSX 9.5k줄 + CSS 1.4k줄, WebKit | Swift 8.2k줄 (+테스트 2.1k) |
| Rust | 단일 `src-tauri` 크레이트 | `clusterdeck-core`(순수 Rust) + `clusterdeck-ffi`(UniFFI) |
| 의존성 | Cargo 446 패키지, node_modules 147 MB | Cargo 202 패키지, JS 없음 |
| 번들 | 16.4 MB | 14.0 MB |
| 테스트 | Rust 765, 프런트 0 | Rust 773 + Swift 134 |

FFI 경계는 `invoke(command, args_json)` 하나의 비동기 디스패처입니다. 앱 바이너리가 로컬 DNS 응답기를 겸하므로 `main.swift`가 UI 이전에 `run_cli_mode`를 호출해야 합니다. (이걸 빠뜨려 첫 실행에서 자기 자신을 무한히 띄우는 문제를 겪었고, 그 뒤 규칙으로 못박았습니다.)

## 어떻게 쟀나

- 머신: Apple M6, macOS 27.3. 두 앱 모두 v0.9.2.
- 앱마다 워밍업 1회(버림) + 측정 6회, **A/B 순서를 번갈아** 실행해 드리프트를 상쇄.
- LaunchServices로 실행 → 22초 관측 → `terminate`로 정상 종료. 메모리는 `phys_footprint`, WebKit 헬퍼 프로세스는 responsible-pid로 앱에 귀속시켜 합산.
- 14회 전부 정상 종료, 잔여 프로세스·`ssh -N` 터널 0.
- 도구: `scripts/bench/`, 원본 데이터: [`raw.jsonl`](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl).

## 결과

### 메모리: 절반

![메모리 @10s](/images/clusterdeck/startup-bench/memory-10s.svg)

![메모리 피크](/images/clusterdeck/startup-bench/memory-peak.svg)

10초 시점 131 MB → 63 MB, 피크 229 MB → 102 MB. 차이의 대부분은 WebKit 헬퍼(GPU/Networking/WebContent) 약 66 MB와 그 피크입니다. 반면 **메인 프로세스만 보면 SwiftUI가 오히려 약간 큽니다**(60.8 vs 58.1 MB). UI가 같은 프로세스 안에 들어왔기 때문입니다.

### 유휴 CPU: 벤치마크가 회귀를 잡았다

![유휴 CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

처음 측정한 SwiftUI는 **가만히 있는데 코어 1개의 약 18%** 를 썼습니다(Tauri는 3.9%). 한 번 재 봤을 땐 0.23%였기 때문에 "더 가볍다"고 결론 내릴 뻔했는데, 반복 측정하자 드러났습니다.

`sample`로 메인 스레드를 보니 SwiftUI 디스플레이 사이클이 계속 돌고 있었습니다. 원인은 로딩 스켈레톤(`CDSkeleton`)의 `repeatForever` 펄스였습니다. 인벤토리 조회(colima/vagrant/vmrun 등)가 22초보다 오래 걸리는 환경에서는 스켈레톤이 계속 애니메이션되며 매 프레임 레이아웃을 다시 했습니다. React 쪽은 같은 효과가 CSS 애니메이션이라 컴포지터에서 처리돼 거의 공짜였습니다. **이식하면서 "같은 효과"가 비용이 같지 않다**는 사례입니다.

정적 placeholder로 바꾸자 유휴 CPU는 **0.07%** 가 됐습니다.

![CPU 안정화 시간](/images/clusterdeck/startup-bench/settle-time.svg)

"CPU가 1초간 5% 미만" 기준으로는, 수정 전 SwiftUI는 6회 중 5회가 끝내 안정화되지 못했고 Tauri는 중앙값 6.4초였습니다. 수정 후에는 약 1초입니다.

### 같은 것

첫 창 표시 시간은 사실상 동률입니다(229 ms vs 226 ms), 종료 시간도 동일합니다(약 95 ms). **기동 속도 자체가 빨라진 것은 아닙니다.**

## 장단점 정리

**SwiftUI**
- 장점: 메모리 약 1/2, WebKit 헬퍼 0개, 수정 후 유휴 CPU ≈ 0, 의존성·번들 감소
- 단점: 첫 창 시간 이득 없음, 메인 프로세스 메모리는 소폭 증가, UI를 새로 작성했으므로 동등성은 테스트로만 보증, macOS 전용(현재 ad-hoc 서명)

**Tauri**
- 장점: 전환 위험이 없는 기존 구현, 웹 기술로 빠르게 맥 앱 형태를 만든 첫 시도로서 충분했음
- 단점: WebKit 헬퍼 최대 9개, 메모리 2배, 상시 약 4% CPU, 느린 안정화

## 한계

n=6, 머신 1대, 측정 시작 시 load average 3.1. 수치는 절대값이 아니라 상대 비교용입니다. 수정 후 측정은 3회뿐입니다. 상호작용 지연·스크롤 부드러움·배터리는 재지 않았습니다. 안정화 시간은 이 환경의 느린 인벤토리 조회에 좌우됩니다.

## 교훈

0. 웹 셸(Tauri)은 Rust 백엔드로 맥 앱을 만드는 첫 시도로 유효했고, 그 덕에 코어를 UI와 분리해 두었기 때문에 이번 전환이 "셸 교체"로 끝날 수 있었습니다.

1. **한 번 잰 숫자로 결론 내지 말 것.** 단발 측정은 0.23%, 반복 측정은 18%였습니다.
2. **네이티브 = 자동으로 가벼움이 아닙니다.** 끝나지 않는 애니메이션 하나가 WebView보다 비싸질 수 있습니다.
3. 증적(원본 JSONL, 도구, 환경)을 함께 남기면 회귀를 사후에 설명할 수 있습니다: [`docs/benchmarks/2026-12-17-tauri-vs-swiftui/`](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)

## 관련 링크

- 증적 요약: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- 원본 데이터: [raw.jsonl](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [raw-after-fix.jsonl](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw-after-fix.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/results.json)
- 그래프: [memory-10s](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/memory-10s.svg) · [memory-peak](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/memory-peak.svg) · [idle-cpu](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/idle-cpu.svg) · [settle-time](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/settle-time.svg)
- 측정 도구: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- 수정 위치: [Theme/Containers.swift](https://github.com/dasomel/clusterdeck/blob/main/macos/ClusterDeckApp/Sources/ClusterDeckApp/Theme/Containers.swift) (`CDSkeleton`)
- 설계 결정: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
