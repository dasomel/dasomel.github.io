---
title: "Tauri에서 SwiftUI로: Rust 코어는 두고 셸만 바꾸고 직접 재 봤습니다"
description: "메모리 차이의 정체는 WebKit 헬퍼였고, 벤치마크는 SwiftUI 이식에서 생긴 CPU 회귀와 측정 도구의 버그까지 잡아냈습니다"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "Benchmark", "Open Source", "DevTools", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck의 목표는 처음부터 **맥 네이티브 앱**이었습니다. 백엔드는 Rust로 만들었고, 첫 시도로 UI를 Tauri 2 + React로 올렸습니다. 이번에는 **Rust 코어는 그대로 두고 UI 셸만 SwiftUI로** 바꿨고([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)), 같은 코어·같은 버전·같은 머신에서 두 앱을 기동 테스트로 비교했습니다.

먼저 결론입니다.

- 메모리가 절반인 이유는 "네이티브라서"가 아니라 **WebKit 헬퍼 프로세스 약 69 MB가 사라졌기 때문**입니다. 메인 프로세스 메모리는 거의 같습니다(오히려 SwiftUI가 조금 큼).
- 기동 속도(첫 창 약 220 ms)는 **차이가 없습니다.**
- 이식 직후 SwiftUI 빌드는 가만히 있는데 **코어 1개의 약 18%** 를 썼습니다. 원인은 끝나지 않는 스켈레톤 애니메이션 하나였고, 정적으로 바꾸자 0.06%가 됐습니다.
- 이 과정에서 **제 측정 도구에도 버그**가 있어서 첫 측정의 Tauri CPU 수치가 틀렸다는 것을 알게 됐습니다. 아래에서 정정합니다.

## 무엇을 바꿨나

| | 이전 (Tauri) | 이후 (SwiftUI) |
|---|---|---|
| UI | TS/TSX 9.5k줄 + CSS 1.4k줄, WebKit | Swift 8.2k줄 (생성 바인딩 0.8k, 테스트 2.1k 별도) |
| Rust | 단일 `src-tauri` 크레이트 | `clusterdeck-core`(순수 Rust) + `clusterdeck-ffi`(UniFFI) |
| Cargo 패키지 | 446 | 202 |
| 번들 | 16.4 MB | 14.0 MB |

FFI 경계는 `invoke(command, args_json)` 하나의 비동기 디스패처입니다. 한 가지 함정이 있었습니다. 앱 바이너리가 로컬 DNS 응답기를 겸하기 때문에 `main.swift`가 UI보다 먼저 CLI 모드를 처리해야 합니다. 이걸 빠뜨린 첫 빌드는 DNS 자체 점검을 위해 자기 자신을 다시 실행했고, 그 인스턴스가 또 GUI를 띄우며 끝없이 프로세스를 늘렸습니다. 지금은 규칙과 테스트로 막아 두었습니다.

## 어떻게 쟀나

- Apple M6, macOS 27.3, 두 앱 모두 v0.9.2.
- 앱마다 워밍업 1회(버림) + 측정 6회, 한 번의 실행 안에서 **A/B 순서를 번갈아** 실행.
- LaunchServices로 실행해 22초 관측하고 `terminate`로 종료. 메모리는 `phys_footprint`, WebKit 헬퍼는 responsible-pid로 앱에 귀속.
- 측정은 두 세션입니다. **세션 1**은 회귀를 잡은 측정이고, **세션 2**는 도구를 고친 뒤 수정된 SwiftUI와 Tauri를 대조군으로 다시 잰 것입니다. 비교는 세션 2만 씁니다.

## 메모리: 차이의 전부는 헬퍼 프로세스

![메모리 구성](/images/clusterdeck/startup-bench/memory-breakdown.svg)

10초 시점 135 MB 대 66 MB입니다. 쪼개 보면 Tauri는 메인 59 MB + WebKit 헬퍼 69 MB + CLI 자식 7 MB, SwiftUI는 메인 64 MB + CLI 자식 2 MB입니다. 즉 **메인 프로세스만 보면 SwiftUI가 5 MB 더 큽니다.** "네이티브가 절반으로 줄인다"가 아니라 "WebView 프로세스 3개(GPU, Networking, WebContent)를 없앤다"가 정확한 설명입니다.

![10초 시점 메모리](/images/clusterdeck/startup-bench/memory-10s.svg)

피크(228 MB 대 99 MB)는 더 조심해서 읽어야 합니다. 시작할 때 뜨는 CLI 프로브(ruby, vagrant, system_profiler 등)의 타이밍이 섞여 있습니다. 또 Tauri는 2초에 약 172 MB였다가 20초에 약 125 MB로 줄어드는 반면, SwiftUI는 2초 약 64 MB에서 20초 64~80 MB로 오히려 조금 늘었습니다(실행 6회 중 2회는 80 MB대. 원인은 확인하지 못했습니다).

![피크 메모리](/images/clusterdeck/startup-bench/memory-peak.svg)

## CPU: 18%를 만든 애니메이션 하나

![CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

이식 직후의 SwiftUI는 가만히 있는데 코어 1개의 약 18%를 썼습니다(`top` 19%, `ps` 18.8%로 도구와 무관하게 확인). `sample`로 메인 스레드를 보니 SwiftUI/CoreAnimation 디스플레이 사이클이 쉬지 않고 돌고 있었습니다. 범인은 로딩 스켈레톤의 반복 펄스였습니다.

```swift
// before
.opacity(pulse ? 0.45 : 0.9)
.onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true } }

// after
.opacity(0.6)
```

인벤토리 조회(colima, vagrant, vmrun 등)가 오래 걸리면 스켈레톤이 계속 보이고, 그동안 매 프레임 커밋이 일어납니다. 정적으로 바꾼 뒤 CPU는 **0.06%**(0.01~0.40%)가 됐고, 같은 조건의 Tauri는 0.34%였습니다. 인벤토리 로딩이 실제로 22초를 넘겼는지는 직접 기록하지 못했습니다. 다만 한 번 스캔이 12초에 끝난 실행에서는 그 뒤 CPU가 곧바로 떨어졌고, 이것이 "스켈레톤이 보이는 동안만 문제"라는 설명과 맞습니다.

여기서 흥미로운 점은, **이전 React 앱에도 같은 종류의 스켈레톤**(`animation: shimmer 1.5s infinite`)이 있었는데 그쪽은 부담이 없었다는 것입니다. 같은 "반복되는 불투명도 애니메이션"이 WebKit에서는 거의 공짜였고 SwiftUI에서는 코어 18%였습니다. 다만 Tauri 쪽에서 스켈레톤이 측정 구간에 실제로 보였는지는 기록하지 않았으므로, "WebKit이 컴포지터에서 처리해서 싸다"는 가설일 뿐 증명하지는 못했습니다.

### 측정 도구의 버그 (정정)

세션 1에서 저는 "Tauri는 유휴 3.9%, 안정화 6.4초"라고 적었습니다. 리뷰 중 도구를 다시 보니, CPU를 **살아 있는 프로세스의 누적 CPU 합**으로 계산하고 있었습니다. 자식 프로세스가 끝나면 그 프로세스의 누적 CPU가 합계에서 빠지고, 부호 없는 뺄셈이라 값이 튈 수 있습니다. 프로세스를 많이 띄우는 쪽의 CPU와 안정화 시간이 왜곡됩니다. 프로세스별 최댓값을 유지하도록 고쳐서 다시 재자, Tauri 유휴는 **0.34%** 였습니다. 3.9%는 재현되지 않았고, 이 글에서는 폐기합니다. SwiftUI의 18% 회귀는 도구와 무관하게 확인돼서 그대로입니다.

## 기동 속도: 차이 없음

![안정화 시간](/images/clusterdeck/startup-bench/settle-time.svg)

첫 창 프레임은 220 ms 대 228 ms, 프로세스 출현은 82 ms 대 78 ms로 사실상 같습니다. CPU가 1초간 5% 아래로 내려가는 시점은 SwiftUI 약 1초, Tauri 중앙값 3.2초(1초대와 3~5초대로 갈립니다)인데, 이 값은 이 머신에서 인벤토리 조회가 얼마나 걸리느냐에 좌우됩니다. 그리고 `window_ms`는 창 프레임만 재므로 WebView가 콘텐츠를 그리기까지의 시간은 과소평가됩니다. "더 빨리 뜬다"고 말할 근거는 없습니다.

## 번들과 의존성

Cargo 패키지는 446개에서 202개로 줄었지만 배포 번들은 16.4 MB에서 14.0 MB로 2.4 MB만 줄었습니다. `node_modules` 147 MB는 개발 시점의 비용이지 배포물에 들어가지 않습니다. 실행 시점의 비용은 위에서 본 헬퍼 프로세스입니다.

## 아직 풀지 못한 것

- 세션 2의 SwiftUI 한 번의 실행에서 `terminate`가 15초 안에 끝나지 않아 강제 종료됐습니다. 이후 10번은 모두 66~108 ms로 정상 종료했고 재현하지 못했습니다. 종료 경로(터널 정리 등)가 첫 용의자입니다.
- 두 앱은 시작할 때 하는 일이 완전히 같지는 않습니다(업데이트 확인 `curl`이 Tauri 6회 모두에서, SwiftUI 1회에서만 관측).
- 상호작용 지연, 스크롤, 배터리, WebView의 콘텐츠 표시 시간은 재지 않았습니다.
- n=6, 머신 1대입니다. 상대 비교로만 읽어 주세요.

## 정리

1. **"네이티브라서 가볍다"가 아니라 "프로세스가 줄어서 가볍다"**: 메모리 이득은 WebKit 헬퍼에서 나옵니다. 메인 프로세스는 같습니다.
2. **같은 효과가 프레임워크마다 비용이 다릅니다.** 이식할 때는 정적인 화면의 메모리뿐 아니라 로딩 상태와 애니메이션의 CPU를 따로 재야 합니다.
3. **측정 도구도 검증 대상입니다.** 첫 측정의 Tauri 수치는 도구 버그였고, 대조군을 같은 실행 안에 두고 다른 모델의 리뷰를 받은 뒤에야 잡았습니다.
4. 원본 데이터와 도구를 남겨 두면 틀린 수치를 나중에 정정할 수 있습니다.

## 관련 링크

- 증적 요약: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- 원본 데이터: [세션 1](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [세션 2](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/raw.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/results.json)
- 측정 도구: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- 설계 결정: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
