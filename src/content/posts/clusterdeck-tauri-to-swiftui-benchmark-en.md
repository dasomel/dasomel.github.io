---
title: "From Tauri to SwiftUI: Keeping the Rust Core, Swapping the Shell, and Measuring It"
description: "The memory gap was the WebKit helper processes, and the benchmark caught a CPU regression from the port, plus a bug in my own measurement tool"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "Benchmark", "Open Source", "DevTools", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck always aimed to be a **native Mac app**. The backend is Rust, and the first UI attempt was Tauri 2 + React. This time we kept the **Rust core as is and replaced only the UI shell with SwiftUI** ([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)), then compared both apps with startup tests (same core, same version, same machine).

Short version:

- Memory is half, but not because of "native": **about 69 MB of WebKit helper processes disappeared.** Main-process memory is about the same (SwiftUI is slightly larger).
- Startup speed (first window around 220 ms) is **a tie.**
- Right after the port, the SwiftUI build burned **about 18% of a core while idle.** One endless skeleton animation was the cause; a static placeholder brought it to 0.06%.
- **My measurement tool had a bug** that made the first Tauri CPU numbers wrong. Corrected below.

## What changed

| | Before (Tauri) | After (SwiftUI) |
|---|---|---|
| UI | 9.5k lines TS/TSX + 1.4k CSS, WebKit | 8.2k lines Swift (0.8k generated bindings and 2.1k tests excluded) |
| Rust | single `src-tauri` crate | `clusterdeck-core` (pure Rust) + `clusterdeck-ffi` (UniFFI) |
| Cargo packages | 446 | 202 |
| Bundle | 16.4 MB | 14.0 MB |

The FFI boundary is one async dispatcher, `invoke(command, args_json)`. One trap: the app binary doubles as the local DNS responder, so `main.swift` must handle CLI mode before any UI. The first build skipped that, re-launched itself for the DNS self-test, and each instance started a GUI and spawned more, an endless process storm. It is now guarded by a rule and tests.

## Method

- Apple M6, macOS 27.3, both apps v0.9.2.
- Per app: 1 discarded warm-up + 6 measured launches in a single invocation, **alternating order**.
- Launch via LaunchServices, observe 22 s, quit through `terminate`. Memory is `phys_footprint`; WebKit helpers are attributed with responsible-pid.
- Two sessions: **session 1** caught the regression; **session 2** reran after fixing the tool, with the fixed SwiftUI build and Tauri as control. Comparisons use session 2 only.

## Memory: the whole gap is helper processes

![Memory breakdown](/images/clusterdeck/startup-bench/memory-breakdown.svg)

At 10 s: 135 MB vs 66 MB. Tauri is 59 MB main + 69 MB WebKit helpers + 7 MB CLI children; SwiftUI is 64 MB main + 2 MB CLI children. **The SwiftUI main process is 5 MB larger.** The accurate statement is "we removed three WebView processes (GPU, Networking, WebContent)", not "native halves memory".

![Memory at 10 s](/images/clusterdeck/startup-bench/memory-10s.svg)

Read the peak (228 vs 99 MB) carefully: it includes short-lived CLI probes (ruby, vagrant, system_profiler) whose timing varies. Tauri shrinks from about 172 MB at 2 s to about 125 MB at 20 s; SwiftUI goes from about 64 MB to 64–80 MB (2 of 6 runs ended near 80 MB, cause not investigated).

![Peak memory](/images/clusterdeck/startup-bench/memory-peak.svg)

## CPU: one animation cost 18%

![CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

The freshly ported SwiftUI build used about 18% of a core while idle (`top` 19%, `ps` 18.8%, so independent of my tool). A `sample` of the main thread showed an unbroken SwiftUI/CoreAnimation display cycle. The cause was the loading skeleton's repeating pulse:

```swift
// before
.opacity(pulse ? 0.45 : 0.9)
.onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true } }

// after
.opacity(0.6)
```

When the inventory probes (colima, vagrant, vmrun and so on) are slow, the skeleton stays on screen and commits a frame every tick. After making it static, CPU was **0.06%** (0.01–0.40%); Tauri under the same conditions was 0.34%. I did not record whether the scan really outlived the 22 s window, but in the one run where it finished at 12 s the load dropped right afterwards, which fits "only while the skeleton is visible".

The interesting part: **the old React app had the same kind of skeleton** (`animation: shimmer 1.5s infinite`) and showed no such cost. The same repeating-opacity effect was nearly free in WebKit and 18% of a core in SwiftUI. I did not record whether the skeleton was visible in the Tauri measurement window, so "WebKit composites it cheaply" is a hypothesis, not a result.

### A bug in my tool (correction)

In session 1 I wrote "Tauri idles at 3.9%, settles in 6.4 s". Reviewing the tool, it computed CPU as the **sum of cumulative CPU of live processes**: when a child exits, its accumulated CPU leaves the sum (and with unsigned subtraction the value can jump). That distorts CPU and settle time for whichever app spawns more processes. After keeping each pid's maximum and remeasuring, Tauri idle was **0.34%**. The 3.9% did not reproduce, and I withdraw it. The SwiftUI regression does not depend on the tool.

## Startup speed: no difference

![Settle time](/images/clusterdeck/startup-bench/settle-time.svg)

First window frame is 220 vs 228 ms, process visible 82 vs 78 ms. CPU settles below 5% after about 1 s for SwiftUI and a median 3.2 s for Tauri (split between about 1 s and 3–5 s), but that depends on how long this machine's inventory probes take, and `window_ms` only measures the window frame, understating a WebView's time-to-content. There is no basis for claiming it launches faster.

## Bundle and dependencies

Cargo packages dropped from 446 to 202, but the shipped bundle only shrank from 16.4 to 14.0 MB. The 147 MB `node_modules` is a development cost, not shipped. The runtime cost is the helper processes above.

## Still open

- In one session-2 SwiftUI run, `terminate` did not finish within 15 s and the bench forced a quit. Ten follow-up launches all quit in 66–108 ms; I could not reproduce it. The shutdown path (tunnel cleanup) is the first suspect.
- The two apps do not do identical startup work (the update-check `curl` appeared in all 6 Tauri runs but only 1 SwiftUI run).
- Not measured: interaction latency, scrolling, battery, WebView time-to-content.
- n=6, one machine; read the numbers as relative.

## Takeaways

1. **"Lighter" comes from fewer processes, not from "native".** The gain is the WebKit helpers; the main process is equal.
2. **The same effect has different costs across frameworks.** When porting, measure loading states and animations separately, not just the static screen.
3. **Measurement tools need verification too.** My first Tauri numbers were a tool bug, caught by a same-invocation control and an independent model review.
4. Keeping raw data and tools lets you correct a wrong number later.

## Links

- Evidence summary: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- Raw data: [session 1](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [session 2](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/raw.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/results.json)
- Tools: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- Design: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
