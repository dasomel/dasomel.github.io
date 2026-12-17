---
title: "Switching a Tech Stack with AI: Tauri to SwiftUI, and Why Verification Matters"
description: "Switching got easier, but choosing and verifying stayed with people. The memory gap was WebKit helper processes, the benchmark caught a CPU regression from the port, and the review process exposed a bug in my own measurement tool"
pubDate: 2026-12-17
tags: ["Rust", "SwiftUI", "Tauri", "macOS", "AI", "Benchmark", "Architecture", "ClusterDeck"]
projects: ["clusterdeck"]
featured: false
draft: false
---

ClusterDeck always aimed to be a **native Mac app**. The backend is Rust, and the first UI attempt was Tauri 2 + React. This time I kept the **Rust core as is and replaced only the UI shell with SwiftUI**.

Not long ago a switch like this would have meant a rewrite, and I probably would not have tried. This time I felt that AI sharply lowered the cost of moving an existing implementation to another technology stack (I did not measure that). Used well, it is a chance to pay down technical debt: you are not locked into your first choice and can move to whatever fits the goal better.

My own work changed too. I have heard the argument that people's work is shifting from implementation to higher-level concerns such as architecture and decision records like ADRs, and this project felt exactly like that. What I did was record the decision "swap the UI shell for SwiftUI and keep the core" as [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md), decide what to verify, and judge the results. It resembles the move from machine code and assembly to higher-level languages such as C, C++ and Java, where people stopped thinking about registers and started thinking about design. One difference: a compiler is essentially deterministic, an LLM is not. As the abstraction layer rises, people have to own verification even more directly. This post is the record of that verification.

Short version:

- Memory is half, but not because of "native": **about 69 MB of WebKit helper processes disappeared.** Main-process memory is about the same (SwiftUI is slightly larger).
- Startup speed (first window around 220 ms) is **a tie.**
- Right after the AI-assisted port, the SwiftUI build burned **about 18% of a core while idle.** One endless skeleton animation was the cause; a static placeholder brought it to 0.06%.
- During review I found a **bug in my own measurement tool** and wrong numbers and explanations in my first draft. Corrected below.

## What changed

| | Before (Tauri) | After (SwiftUI) |
|---|---|---|
| UI | 9.5k lines TS/TSX + 1.4k CSS, WebKit | 8.2k lines Swift (0.8k generated bindings and 2.1k tests excluded) |
| Rust | single `src-tauri` crate | `clusterdeck-core` (pure Rust) + `clusterdeck-ffi` (UniFFI) |
| Cargo packages | 446 | 202 |
| Bundle | 16.4 MB | 14.0 MB |

The service layer was already separated from the UI, so on the Rust side it came down to splitting crates and adding an FFI boundary; most of the work was the shell. The FFI boundary is one async dispatcher, `invoke(command, args_json)`.

Already here I met "compiles and passes tests" versus "actually works". The app binary doubles as the local DNS responder, so `main.swift` must handle CLI mode before any UI, and the first ported build skipped that. It re-launched itself for the DNS self-test, and each instance started a GUI and spawned more, an endless process storm. The code compiled and the tests passed; the problem only showed when I ran the real binary. It is now spelled out in the ADR and repo rules, and `run_cli_mode` itself is unit-tested.

## Method

Whether the ported result can be trusted only measurement can tell, and deciding what and how to measure was up to me.

- Apple M6, macOS 27.3, both apps v0.9.2.
- Per app: 1 discarded warm-up + 6 measured launches in a single invocation, **alternating order**.
- Launch via LaunchServices, observe 22 s, quit through `terminate`. Memory is `phys_footprint`; WebKit helpers are attributed with responsible-pid.
- Two sessions: **session 1** caught the regression; **session 2** reran after fixing the tool, with the fixed SwiftUI build and Tauri as control. Comparisons use session 2 only. Why two were needed is explained below.

## Memory: the whole gap is helper processes

"Native is lighter" is a common claim, but you need to know the trade-offs of each choice to judge it. Breaking the numbers down:

![Memory breakdown](/images/clusterdeck/startup-bench/memory-breakdown.svg)

At 10 s: 135 MB vs 66 MB. Tauri is 59 MB main + 69 MB WebKit helpers + 7 MB other children (CLI probes and a WebKit audio sandbox helper); SwiftUI is 64 MB main + 2 MB CLI children. **The SwiftUI main process is 5 MB larger.** The accurate statement is "we removed three WebView processes (GPU, Networking, WebContent) and an audio helper", not "native halves memory". I could have written "native wins" from the same numbers, but you need to know why a WebView splits into processes to see this breakdown.

![Memory at 10 s](/images/clusterdeck/startup-bench/memory-10s.svg)

Read the peak (228 vs 99 MB) carefully: it includes short-lived CLI probes (ruby, vagrant, system_profiler) whose timing varies. Tauri shrinks from about 172 MB at 2 s to about 125 MB at 20 s; SwiftUI goes from about 64 MB to 64–80 MB (3 of 6 runs were at 79–80 MB at 20 s, cause not investigated).

![Peak memory](/images/clusterdeck/startup-bench/memory-peak.svg)

## CPU: the "same effect" ported by AI cost something different

![CPU](/images/clusterdeck/startup-bench/idle-cpu.svg)

The freshly ported SwiftUI build used about 18% of a core while idle (`top` 19%, `ps` 18.8%, so independent of my tool). It was invisible until I measured. A `sample` of the main thread showed an unbroken SwiftUI/CoreAnimation display cycle, and the cause was the loading skeleton's repeating pulse:

```swift
// before
.opacity(pulse ? 0.45 : 0.9)
.onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true } }

// after
.opacity(0.6)
```

When porting the React skeleton to SwiftUI, the effect "repeating opacity animation" carried over, but its cost did not. When the inventory probes (colima, vagrant, vmrun and so on) are slow, the skeleton stays on screen and commits a frame every tick. After making it static, CPU was **0.06%** (0.01–0.40%); Tauri under the same conditions was 0.34%. I did not record whether the scan really outlived the 22 s window, In one session-1 run, CPU fell below 5% at about 12 s (4.3% average over 10–22 s) while the other five stayed near 18%. That likely coincides with the scan finishing, but I did not record scan timing.

Breadth alone did not solve this. Once I noticed the number was odd, I had to read the `sample` output and dig deep at one point.

The old React app had the same kind of skeleton (`animation: shimmer 1.5s infinite`) without such a cost. I did not record whether it was visible in the Tauri measurement window, so "WebKit composites it cheaply" is a hypothesis, not a result.

### A bug in my tool, and errors in my first draft (correction)

In session 1 I wrote "Tauri idles at 3.9%, settles in 6.4 s", and my first draft (written with AI) also claimed the React skeleton is free because the compositor handles it. The post was published once, then reviewed by another model and fixed. In that review I reread the tool and found the problem: it computed CPU as the **sum of cumulative CPU of live processes**, so when a child exits its accumulated CPU leaves the sum (and with unsigned subtraction the value can jump). That distorts CPU and settle time for whichever app spawns more processes.

After keeping each pid's maximum and remeasuring with Tauri as a same-invocation control, Tauri idle was **0.34%**. The 3.9% did not reproduce, and I withdraw it. The compositor claim was never proven, so it is now a hypothesis. The SwiftUI regression does not depend on the tool.

## Startup speed: no difference

![Settle time](/images/clusterdeck/startup-bench/settle-time.svg)

First window frame is 220 vs 228 ms, process visible 82 vs 78 ms. CPU settles below 5% after about 1 s for SwiftUI and a median 3.2 s for Tauri (split between about 1 s and 3–5 s), but that depends on how long this machine's inventory probes take, and `window_ms` only measures the window frame, understating a WebView's time-to-content. There is no basis for claiming it launches faster.

## Bundle and dependencies

Cargo packages dropped from 446 to 202, but the shipped bundle only shrank from 16.4 to 14.0 MB. The 147 MB `node_modules` is a development cost, not shipped. The runtime cost is the helper processes above. You can say technical debt went down, but what users feel and what developers feel are different stories.

## Still open

- In one of the six session-2 SwiftUI runs, `terminate` did not finish within 15 s and the bench forced a quit. Ten separate follow-up launches (8 s each) all quit in 66–108 ms; I could not reproduce it. The shutdown path (tunnel cleanup) is the first suspect.
- The two apps do not do identical startup work (in session 1 the update-check `curl` appeared in all 6 Tauri runs but only 1 SwiftUI run; in session 2 SwiftUI showed it in 5 of 6).
- Not measured: interaction latency, scrolling, battery, WebView time-to-content. This time I again had to build a measurement tool and measure twice.
- n=6, one machine; read the numbers as relative.

## Takeaways

The easier switching a stack gets, the more choosing and verifying matter, and those stay with people.

- **Lighter because of fewer processes.** Not "native is light": the memory gain is the WebKit helpers. The main process is similar (SwiftUI about 5 MB larger).
- **The same effect has different costs across frameworks.** When porting, measure loading states and animations separately, not just the static screen.
- **Everything made with AI needs verification.** Code regressions surfaced through measurement and running the real binary; errors in prose and the tool surfaced through another model's review and a controlled remeasurement. Moving code got cheaper, but in my experience verification cost did not shrink.
- **Most people use similar LLMs, yet I believe results differ with the user.** Giving the context ("the goal was a native Mac app"), doubting a number ("is that really the cause?"), and asking for a second model's check all influenced the outcome.
- **Get broad exposure, and go deep where needed.** Every technology choice has trade-offs, and you need to know them to judge what the AI hands back. Going deep in one area is valuable, but I think getting exposure to many things and reviewing broadly while building with AI leads to better results. This is one project's experience, so generalize with care.

## Links

- Evidence summary: [summary.md](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/summary.md)
- Raw data: [session 1](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/raw.jsonl) · [session 2](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/raw.jsonl) · [results.json](https://github.com/dasomel/clusterdeck/blob/main/docs/benchmarks/2026-12-17-tauri-vs-swiftui/rerun-fixed-tool/results.json)
- Tools: [run_startup_bench.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/run_startup_bench.py) · [startup_bench.swift](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/startup_bench.swift) · [make_charts.py](https://github.com/dasomel/clusterdeck/blob/main/scripts/bench/make_charts.py)
- Design: [ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md) · [ARCHITECTURE](https://github.com/dasomel/clusterdeck/blob/main/docs/ARCHITECTURE.md)
