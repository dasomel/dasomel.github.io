---
title: "From Tauri to SwiftUI: Keeping the Rust Core, Swapping the Shell, and Measuring It"
description: "A second attempt at a native Mac app. Startup tests show half the memory, and the benchmark also caught an idle-CPU regression"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "Benchmark", "Open Source", "DevTools", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck always aimed to be a **native Mac app**. The backend was written in Rust, and as a first attempt the UI went on top as Tauri 2 + React to get as close to native as possible. This time we pushed that goal through: we kept the **Rust core as is and replaced only the UI shell with SwiftUI** ([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)). "Native is lighter" is a common claim, so we ran startup tests on both builds (same core, same version, same machine). The test also **caught a real regression introduced by the port.**

## Method

- Apple M6, macOS 27.3, both apps v0.9.2.
- Per app: 1 discarded warm-up + 6 measured launches, **interleaved with alternating order** to cancel drift.
- Launch via LaunchServices, observe 22 s, quit through `terminate`. Memory is `phys_footprint`; WebKit helpers are attributed to the app via responsible-pid.
- All 14 launches quit cleanly with 0 leftover processes and 0 `ssh -N` tunnels.
- Tools: `scripts/bench/`; raw data: [`raw.jsonl`](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl).

## Results

| Metric (median) | Tauri | SwiftUI (before fix) | SwiftUI (after fix, n=3) |
|---|---|---|---|
| Memory @10 s | 131 MB | 63 MB | 62 MB |
| Peak memory | 229 MB | 102 MB | 98 MB |
| Idle CPU (% of one core) | 3.9 | 18.3 | 0.07 |
| CPU settled (below 5% for 1 s) | 6.4 s | not reached in 5/6 | ~1 s |
| First window | 229 ms | 226 ms | – |
| Quit | 94 ms | 96 ms | 91 ms |
| Helper processes (max) | 9 | 5 | – |

![Memory at 10 s](/images/clusterdeck/startup-bench/memory-10s.svg)

![Peak memory](/images/clusterdeck/startup-bench/memory-peak.svg)

Memory is about half, mostly because the ~66 MB of WebKit helpers disappear. Looking at the **main process alone, SwiftUI is slightly larger** (60.8 vs 58.1 MB), since the UI now lives in-process.

### The benchmark caught a regression

![Idle CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

The first SwiftUI build idled at **~18% of a core** (Tauri: 3.9%). A single early trial had shown 0.23%, which would have led to the wrong conclusion. A `sample` of the main thread showed a continuous display cycle caused by the loading skeleton's `repeatForever` pulse: when the inventory probe takes longer than the window, the skeleton animates forever and re-lays-out every frame. In React the same effect was a CSS animation handled by the compositor. A static placeholder brought idle CPU to **0.07%**.

![CPU settle time](/images/clusterdeck/startup-bench/settle-time.svg)

First-window time is a tie (229 vs 226 ms). **Startup speed itself did not improve.**

## Pros and cons

**SwiftUI:** about half the memory, no WebKit helpers, near-zero idle CPU after the fix, fewer dependencies and a smaller bundle (202 vs 446 Cargo packages, no node_modules). Costs: no first-window gain, slightly higher main-process memory, a rewritten UI whose parity rests on tests, macOS-only.

**Tauri:** no rewrite risk, and it was a sound first attempt at a Mac app on a Rust backend. Costs: up to 9 helper processes, 2x memory, steady ~4% idle CPU, slow settle.

## Limits

n=6, one machine, load average 3.1 at start; numbers are relative. Only 3 post-fix runs. Interaction latency, scrolling smoothness and battery were not measured. Settle time depends on this machine's slow inventory probes.

## Takeaways

0. The Tauri shell was a valid first attempt at a Mac app on a Rust backend, and it kept the core separate from the UI, which is why this migration could be a shell swap.

1. Don't conclude from a single measurement (0.23% once, 18% repeated).
2. Native is not automatically light; one endless animation can cost more than a WebView.
3. Keep the evidence (raw JSONL, tools, environment): [`docs/benchmarks/2026-12-17-tauri-vs-swiftui/`](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)

## Links

- Evidence summary: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- Raw data: [raw.jsonl](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [raw-after-fix.jsonl](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw-after-fix.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/results.json)
- Charts: [memory-10s](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/memory-10s.svg) · [memory-peak](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/memory-peak.svg) · [idle-cpu](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/idle-cpu.svg) · [settle-time](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/charts/settle-time.svg)
- Tools: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- Fix location: [Theme/Containers.swift](https://github.com/dasomel/clusterdeck/blob/main/macos/ClusterDeckApp/Sources/ClusterDeckApp/Theme/Containers.swift) (`CDSkeleton`)
- Design: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
