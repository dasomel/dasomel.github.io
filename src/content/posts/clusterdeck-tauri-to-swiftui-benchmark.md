---
title: "AI로 기술 스택을 갈아타 봤다: Tauri에서 SwiftUI로, 그리고 검증이 중요한 이유"
description: "전환은 쉬워졌지만 선택과 검증은 여전히 사람의 몫이었습니다. 메모리 차이의 정체는 WebKit 헬퍼였고, 벤치마크는 이식에서 생긴 CPU 회귀를 잡아냈으며, 검토 과정에서 제 측정 도구의 버그도 드러났습니다"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "AI", "Benchmark", "Architecture", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck의 목표는 처음부터 **맥 네이티브 앱**이었습니다. 백엔드는 Rust로 만들었고, 첫 시도로 UI를 Tauri 2 + React로 올렸습니다. 그리고 이번에 **Rust 코어는 그대로 두고 UI 셸만 SwiftUI로** 바꿨습니다.

예전 같았으면 이런 전환은 "다시 만드는 일"이라 엄두를 내기 어려웠을 겁니다. 이번에는 AI 덕분에 기존 구현을 다른 기술 스택으로 옮기는 비용이 크게 낮아졌다고 체감했습니다(정량으로 재지는 않았습니다). 잘 활용하면 기술 부채를 갚을 기회가 됩니다. 첫 선택에 묶여 있지 않고, 목표에 더 맞는 쪽으로 갈아탈 수 있으니까요.

작업하면서 제가 하는 일의 성격도 달라졌습니다. 사람의 일이 구현에서 아키텍처나 ADR 같은 더 상위의 결정으로 옮겨 가고 있다는 이야기를 들은 적이 있는데, 이번 작업이 딱 그랬습니다. 제가 한 일은 "UI 셸을 SwiftUI로 바꾸되 코어는 두자"는 결정을 [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)으로 남기고, 무엇을 검증할지 정하고, 결과를 판단하는 것이었습니다. 기계어와 어셈블리에서 C, C++, Java 같은 상위 언어로 올라가면서 사람이 레지스터가 아니라 설계를 생각하게 된 것과 닮았습니다. 다만 컴파일러는 대체로 같은 입력에 같은 출력을 내지만 LLM은 그렇지 않습니다. 추상화 계층이 올라간 만큼 검증은 오히려 사람이 더 직접 챙겨야 합니다. 이 글은 그 검증의 기록입니다.

먼저 결론입니다.

- 메모리가 절반인 이유는 "네이티브라서"가 아니라 **WebKit 헬퍼 프로세스 약 69 MB가 사라졌기 때문**입니다. 메인 프로세스 메모리는 거의 같습니다(오히려 SwiftUI가 조금 큼).
- 기동 속도(첫 창 약 220 ms)는 **차이가 없습니다.**
- AI와 함께 이식한 직후의 SwiftUI 빌드는 가만히 있는데 **코어 1개의 약 18%를** 썼습니다. 끝나지 않는 스켈레톤 애니메이션 하나가 원인이었고, 정적으로 바꾸자 0.06%가 됐습니다.
- 검토 과정에서 **제 측정 도구에도 버그**가 있었고, 첫 초안의 수치와 설명 일부가 틀렸다는 것을 알게 됐습니다. 아래에서 정정합니다.

## 무엇을 바꿨나

| | 이전 (Tauri) | 이후 (SwiftUI) |
|---|---|---|
| UI | TS/TSX 9.5k줄 + CSS 1.4k줄, WebKit | Swift 8.2k줄 (생성 바인딩 0.8k, 테스트 2.1k 별도) |
| Rust | 단일 `src-tauri` 크레이트 | `clusterdeck-core`(순수 Rust) + `clusterdeck-ffi`(UniFFI) |
| Cargo 패키지 | 446 | 202 |
| 번들 | 16.4 MB | 14.0 MB |

서비스 계층이 이미 UI와 분리돼 있었기 때문에, Rust 쪽은 크레이트를 나누고 FFI 경계를 붙이는 정도로 끝났고 대부분의 작업은 셸이었습니다. FFI 경계는 `invoke(command, args_json)` 하나의 비동기 디스패처입니다.

여기서 이미 "컴파일되고 테스트를 통과한다"와 "실제로 동작한다"가 다르다는 것을 한 번 겪었습니다. 앱 바이너리는 로컬 DNS 응답기를 겸하기 때문에 `main.swift`가 UI보다 먼저 CLI 모드를 처리해야 하는데, 이식된 첫 빌드는 이걸 빠뜨렸습니다. DNS 자체 점검을 위해 자기 자신을 다시 실행했고, 그 인스턴스가 또 GUI를 띄우며 프로세스를 끝없이 늘렸습니다. 코드는 컴파일되고 테스트도 통과했지만, 실제 바이너리를 돌려 보기 전에는 보이지 않는 문제였습니다. 지금은 ADR과 저장소 규칙으로 명시했고, `run_cli_mode` 자체는 단위 테스트로 확인합니다.

## 어떻게 측정했나

이식된 결과를 믿을 수 있는지는 결국 측정해 봐야 압니다. 무엇을 어떻게 잴지는 사람이 정해야 했습니다.

- Apple M6, macOS 27.3, 두 앱 모두 v0.9.2.
- 앱마다 워밍업 1회(버림) + 측정 6회, 한 번의 실행 안에서 **A/B 순서를 번갈아** 실행.
- LaunchServices로 실행해 22초 관측하고 `terminate`로 종료. 메모리는 `phys_footprint`, WebKit 헬퍼는 responsible-pid로 앱에 귀속.
- 측정은 두 세션입니다. **세션 1**은 회귀를 잡은 측정이고, **세션 2**는 도구를 고친 뒤 수정된 SwiftUI와 Tauri를 대조군으로 다시 잰 것입니다. 비교는 세션 2만 씁니다. 왜 두 번이 필요했는지는 뒤에서 설명합니다.

## 메모리: 차이의 전부는 헬퍼 프로세스

숫자를 쪼개 보면 이렇습니다.

![메모리 구성](/images/clusterdeck/startup-bench/memory-breakdown.svg)

10초 시점 135 MB 대 66 MB입니다. Tauri는 메인 59 MB + WebKit 헬퍼 69 MB + 기타 자식 7 MB(CLI 프로브와 WebKit의 오디오 샌드박스 헬퍼), SwiftUI는 메인 64 MB + CLI 자식 2 MB입니다. 즉 **메인 프로세스만 보면 SwiftUI가 5 MB 더 큽니다.** "네이티브라서 메모리가 절반"이 아니라 "WebView 프로세스 3개(GPU, Networking, WebContent)와 오디오 헬퍼를 없앴다"가 정확한 설명입니다. 같은 숫자를 보고도 "네이티브의 승리"라고 쓸 수 있었지만, 웹뷰가 왜 프로세스를 나누는지 알고 있어야 이 분해가 눈에 들어옵니다.

![10초 시점 메모리](/images/clusterdeck/startup-bench/memory-10s.svg)

피크(228 MB 대 99 MB)는 더 조심해서 읽어야 합니다. 시작할 때 뜨는 CLI 프로브(ruby, vagrant, system_profiler 등)의 타이밍이 섞여 있습니다. 또 Tauri는 2초에 약 172 MB였다가 20초에 약 125 MB로 줄어드는 반면, SwiftUI는 2초 약 64 MB에서 20초 64–80 MB로 오히려 조금 늘었습니다(6회 중 3회는 20초에 79–80 MB였고, 원인은 조사하지 않았습니다).

![피크 메모리](/images/clusterdeck/startup-bench/memory-peak.svg)

## CPU: AI가 옮긴 "같은 효과"의 비용이 달랐다

![CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

이식 직후의 SwiftUI는 가만히 있는데 코어 1개의 약 18%를 썼습니다(`top` 19%, `ps` 18.8%로 도구와 무관하게 확인). 측정하기 전에는 보이지 않던 회귀입니다. `sample`로 메인 스레드를 보니 SwiftUI/CoreAnimation 디스플레이 사이클이 쉬지 않고 돌고 있었고, 범인은 로딩 스켈레톤의 반복 펄스였습니다.

```swift
// before
.opacity(pulse ? 0.45 : 0.9)
.onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true } }

// after
.opacity(0.6)
```

React 쪽의 스켈레톤을 SwiftUI로 옮기면서 "반복되는 불투명도 애니메이션"이라는 효과는 그대로 따라왔지만, 비용까지 같지는 않았습니다. 인벤토리 조회(colima, vagrant, vmrun 등)가 오래 걸리면 스켈레톤이 계속 보이고, 그동안 매 프레임 커밋이 일어납니다. 정적으로 바꾼 뒤 CPU는 **0.06%**(0.01–0.40%)가 됐고, 같은 조건의 Tauri는 0.34%였습니다. 인벤토리 로딩이 실제로 22초를 넘겼는지는 직접 기록하지 못했습니다. 다만 세션 1의 한 실행에서는 CPU가 약 12초에 5% 아래로 떨어졌고(10–22초 평균 4.3%), 나머지 다섯 번은 22초 내내 18% 안팎이었습니다. 스캔이 끝난 시점과 맞물렸을 가능성이 크지만 스캔 시각 자체는 기록하지 않았습니다.

이 문제는 넓게 아는 것만으로는 풀리지 않았습니다. 숫자가 이상하다는 것을 알아챈 뒤에는 `sample` 결과를 읽고 한 지점을 깊게 파고들어야 했습니다.

이전 React 앱에도 같은 종류의 스켈레톤(`animation: shimmer 1.5s infinite`)이 있었지만 그쪽은 부담이 없었습니다. 다만 Tauri 쪽에서 스켈레톤이 측정 구간에 실제로 보였는지는 기록하지 않았으므로, "WebKit이 컴포지터에서 처리해서 싸다"는 가설일 뿐 증명하지는 못했습니다.

### 측정 도구의 버그, 그리고 첫 초안의 오류 (정정)

세션 1에서 저는 "Tauri는 유휴 3.9%, 안정화 6.4초"라고 적었고, 첫 초안에는 "React의 스켈레톤은 컴포지터가 처리해서 공짜"라는 단정도 있었습니다(AI와 함께 쓴 초안입니다). 이 글은 한 번 공개됐다가 다른 모델의 교차 검토를 받고 고쳤습니다. 검토에서 도구 코드를 다시 읽다가 문제를 찾았습니다. 도구가 CPU를 **살아 있는 프로세스의 누적 CPU 합**으로 계산하고 있었고, 자식 프로세스가 끝나면 그 프로세스의 누적 CPU가 합계에서 빠지며, 부호 없는 뺄셈이라 값이 튈 수 있었습니다. 프로세스를 많이 띄우는 쪽의 CPU와 안정화 시간이 왜곡됩니다.

프로세스별 최댓값을 유지하도록 고치고, Tauri를 같은 실행 안의 대조군으로 두고 다시 재자 Tauri 유휴는 **0.34%였습니다.** 3.9%는 재현되지 않았고 폐기합니다. 컴포지터 단정도 증명하지 못했으니 가설로 낮췄습니다. SwiftUI의 18% 회귀는 도구와 무관하게 확인돼서 그대로입니다.

## 기동 속도: 차이 없음

![안정화 시간](/images/clusterdeck/startup-bench/settle-time.svg)

첫 창 프레임은 220 ms 대 228 ms, 프로세스 출현은 82 ms 대 78 ms로 사실상 같습니다. CPU가 1초간 5% 아래로 내려가는 시점은 SwiftUI 약 1초, Tauri 중앙값 3.2초(1초대와 3–5초대로 갈립니다)인데, 이 값은 이 머신에서 인벤토리 조회가 얼마나 걸리느냐에 좌우됩니다. 그리고 `window_ms`는 창 프레임만 재므로 WebView가 콘텐츠를 그리기까지의 시간은 과소평가됩니다. "더 빨리 뜬다"고 말할 근거는 없습니다.

## 번들과 의존성

Cargo 패키지는 446개에서 202개로 줄었지만 배포 번들은 16.4 MB에서 14.0 MB로 2.4 MB만 줄었습니다. `node_modules` 147 MB는 개발 시점의 비용이지 배포물에 들어가지 않습니다. 실행 시점의 비용은 위에서 본 헬퍼 프로세스입니다. 기술 부채를 줄였다고 말할 수는 있지만, 사용자가 체감하는 이득과 개발자가 체감하는 이득은 다른 이야기입니다.

## 아직 풀지 못한 것

- 세션 2에서 SwiftUI를 측정한 6번 중 한 번은 `terminate`가 15초 안에 끝나지 않아 강제 종료됐습니다. 따로 10번 더 실행했을 때는 모두 66–108 ms에 정상 종료돼 재현하지 못했습니다. 종료 경로(터널 정리 등)가 첫 용의자입니다.
- 두 앱은 시작할 때 하는 일이 완전히 같지는 않습니다(업데이트 확인 `curl`은 세션 1에서 Tauri 6회 모두, SwiftUI는 1회에서만 관측됐고 세션 2에서는 SwiftUI도 6회 중 5회에서 관측됐습니다).
- 상호작용 지연, 스크롤, 배터리, WebView의 콘텐츠 표시 시간은 재지 않았습니다. 이번에도 측정 도구를 만들고 두 번 재야 했습니다.
- n=6, 머신 1대입니다. 상대 비교로만 읽어 주세요.

## 정리

기술 스택을 바꾸는 일이 쉬워질수록, 선택과 검증은 더 중요해집니다. 그리고 그 몫은 결국 사람에게 있습니다.

- **프로세스가 줄어서 가볍다.** "네이티브라서 가볍다"가 아니라, 메모리 이득은 WebKit 헬퍼에서 나옵니다. 메인 프로세스는 비슷합니다(SwiftUI가 약 5 MB 큼).
- **같은 효과가 프레임워크마다 비용이 다르다.** 이식할 때는 정적인 화면의 메모리뿐 아니라 로딩 상태와 애니메이션의 CPU를 따로 재야 합니다.
- **AI와 함께 만든 것은 전부 검증 대상이다.** 코드의 회귀는 측정과 실제 실행으로, 글과 측정 도구의 오류는 다른 모델의 교차 검토와 대조군 재측정으로 드러났습니다. 코드를 옮기는 비용은 싸졌지만, 제 체감으로는 검증 비용은 줄지 않았습니다.
- **비슷한 LLM을 써도 결과는 사용자에 따라 다르다고 생각합니다.** "맥 네이티브가 목표였다"는 맥락을 주는 일, 숫자를 보고 "정말 그게 원인인가"를 의심하는 일, "다른 모델로도 확인해 보라"고 요구하는 일이 결과에 영향을 줬습니다.
- **넓게 접하고, 필요한 곳에서 깊게 판다.** 기술 선택에는 늘 장단점이 있고, 그걸 알고 있어야 AI가 내놓은 결과를 평가할 수 있습니다. 한 분야를 깊이 아는 것도 좋지만, 가능한 한 많은 것을 접하고 넓게 검토하면서 AI와 함께 만드는 편이 더 좋은 결과로 이어진다고 생각합니다. 한 프로젝트에서 얻은 경험이니 일반화는 조심해야 합니다.

## 관련 링크

- 증적 요약: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- 원본 데이터: [세션 1](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [세션 2](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/raw.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/results.json)
- 측정 도구: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- 설계 결정: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
