---
title: "AI Infrastructure Weekly · 2026 W50 — Agent pod right-sizing and inference runtime boundaries"
description: "An analysis of KAIROS pre-scheduling resource estimation, Kueue DRA quota, SGLang and vLLM runtime changes, and MLflow tracing security and reliability."
pubDate: 2026-12-11
tags: ["AI Infrastructure", "Kubernetes", "MLOps", "GPU", "Research"]
featured: false
draft: false
---

> AI-assisted research. This issue verifies primary sources published from 2026-12-05 through 2026-12-11. Paper measurements, project-reported release benchmarks, and operational recommendations are distinguished. No personal or customer information is included.

## This week's assessment

The important shift is that resource management for agentic AI is no longer limited to GPU inference pods. Agent harnesses consume CPU, DRAM, and storage, with demand changing sharply between tool execution and inference. In parallel, inference runtimes are making API compatibility, administrator authentication, KV tiering, and accelerator backends more explicit.

## 1. KAIROS — right-size the agent harness before scheduling

**Published:** 2026-12-05 · **Evidence:** arXiv preprint v1

- [Paper: An AI-Native Multi-Agent Resource Provisioning Framework for Right-Sizing Agentic AI Workloads on Kubernetes](https://arxiv.org/abs/2612.08643)
- [llm-d](https://llm-d.ai/) · [Kubernetes VPA](https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler)

KAIROS targets over-requesting in CPU/DRAM-side agent harness pods rather than GPU inference replicas. Monitoring-based VPA typically needs a scheduled pod before it can observe usage, so it may not rescue a workload that remains Pending because its initial resource request is inflated.

### Architecture and control plane

Four cooperating agents divide the work:

1. Interface Agent: quickly screens the manifest when a Pod is created.
2. Planner Agent: when over-requesting is suspected, analyzes the entry command, imported libraries, tools, environment, prompts, and workload code to estimate demand.
3. Monitoring Agent: observes running Pod usage and calibrates estimates.
4. Control Agent: coordinates specialists through event-graph search and steers workload consolidation and node power-state policy.

The implementation keeps screening on the admission path short and performs detailed analysis only when needed. KAIROS works with llm-d and uses kubectl-ai, KWOK, and kubectl in its workload analysis and validation flow.

### Measurements and interpretation

The authors evaluated a three-node bare-metal GPU cluster (Kubernetes 1.34, llm-d 0.7, A100) at low, medium, and high load. Against the best baseline, the paper reports energy reductions of 24.3%, 18.9%, and 9.5%, and job-completion increases of 16%, 37%, and 2.19x. At high load, disabling node power-state control raises completions to 2.58x but consumes 24.5% more energy than the baseline. The authors report no OOM kills or unexpected Pod/Job restarts in their runs.

These are author-reported experiments, not independent replication or fleet-scale evidence. The testbed has three nodes and root-level power-state control. The paper says the implementation will be open-sourced, but a reproducible public implementation was not verified in this review.

### Operational trade-offs

- Pre-scheduling prediction can reduce Pending time, but underestimation can cause OOMs and tail-latency regressions.
- Source analysis can expose private code and prompts to an admission component. Do not allow arbitrary code execution, external search, or unrestricted LLM tools on the admission path.
- A safer design is deterministic screening → isolated read-only analysis → resource recommendation → policy-bound validation → normal scheduler admission. The LLM should not directly create Pods or expand privileges.
- Avoid overlapping responsibilities with VPA/HPA/Kueue. A KAIROS-like component should provide resource recommendations and workload profiles while final admission remains with established policy layers.

**Assessment:** The most valuable preprint this week. Use it to design experiments for pre-scheduling CPU/memory sizing of agent harnesses, not as a deployable implementation.

## 2. Inference runtime hardening: SGLang 1.0 and vLLM 0.35.0

### SGLang 1.0.0

**Released:** 2026-12-04 · [Official release](https://github.com/sgl-project/sglang/releases/tag/v1.0.0)

SGLang 1.0 is primarily a stabilization release that clarifies 1.x compatibility boundaries rather than inventing a new feature set.

- Some unsupported settings previously adjusted or ignored with warnings in 0.5 now fail at startup or return 4xx.
- Deprecated flags and environment variables are removed.
- Admin routes require a separate `--admin-api-key`.
- `sgl-router 0.1.0` replaces the previous model gateway; the Rust frontend covers most HTTP APIs.
- An opt-in Paged Experts path serves MoE models larger than GPU memory on a consumer GPU.

The release notes report up to 59% more throughput per GPU for DeepSeek-V4.1-Flash PD on GB300 and up to 49% faster first tokens with long shared prefixes. These are project-reported results for specific hardware, models, and configurations, not general workload guarantees.

**Operational implications:** Upgrading from 0.5 to 1.0 is not just an image swap. Inventory launch flags, environment variables, gateway endpoints, and admin credentials; validate reject-on-unknown behavior in staging. Separate admin API keys from inference API keys and protect them with Secrets and NetworkPolicy.

### vLLM 0.35.0

**Released:** 2026-12-08 · [Official release](https://github.com/vllm-project/vllm/releases/tag/v0.35.0)

Major platform changes include:

- Default release images move to Python 3.14.
- Default CUDA build moves to 13.2.1; ROCm images and wheels move to 10.1.
- CPU/XPU artifacts and arm64 CPU wheels are available.
- GDS KV offloading, async CPU-tier initialization, and Mooncake-based KV/EP paths expand.
- `/health_generate` readiness endpoint and Rust frontend APIs expand.
- The release includes 24 security PRs hardening input/media/archive/path validation.

The release notes contain many model-specific benchmark figures across GB300, Hopper, and MI355X. Treat them as project/vendor measurements for those configurations; do not generalize them to other GPU generations.

**Operational implications:** Python, CUDA, ROCm, FlashInfer, and AITER move together. Validate image digests rather than replacing only wheels. Pin GPU Operator driver compatibility, custom kernels, NIXL/Mooncake, tokenizer, and model revisions. Evaluate `/health_generate` as a generation-readiness gate rather than a simple HTTP liveness probe.

**Assessment:** Both are stable releases. SGLang's primary risk is API/config migration; vLLM's is the toolchain and accelerator matrix. Canary them separately rather than upgrading both at once.

## 3. Kueue 0.21.1 — DRA quota and workload lifecycle correctness

**Released:** 2026-12-10 · [Official v0.21.1 release](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.1)

Version 0.21.1 includes scheduler, DRA, MultiKueue, topology-aware scheduling, and observability fixes after 0.21.0, plus Helm upgrade guidance.

Notable changes:

- Recomputes quota charges for pending Workloads when a DRA ResourceClaimTemplate is deleted and recreated under the same name.
- Fixes MultiKueue quota retention or premature cleanup around worker preemption/re-admission, worker disconnects, and remote Job deletion.
- Includes Spark 3.0+ driver/executor template init containers in quota reservations.
- Fixes a KueueViz authorization bypass on non-WebSocket API routes using a WebSocket Upgrade header.
- Fixes stale Cohort subtree quota/reservation metrics.
- Improves preemption candidate selection and WorkloadPriorityClass reconciliation.

**Upgrade cautions:** Helm `--reuse-values` may retain old image tags. For the first upgrade, `--reset-then-reuse-values` or explicit image tags may be required. Check ClusterQueue headroom because Spark template init-container requests are now included in quota. A negative `timeSharing.negativeBoost` previously had inverted semantics and must be changed to a positive value.

**Control-plane implications:** DRA device allocation and Kueue quota accounting are not the same state. Test ResourceClaimTemplate recreation, Workload re-admission, and MultiKueue worker failures as lifecycle scenarios. If KueueViz is exposed externally, upgrade with this authorization fix and run a separate auth regression suite.

**Maturity:** Official stable patch with concrete bug-fix notes. The correctness and security fixes—not benchmark claims—are the reason to act.

## 4. MLflow 3.18.1 — tracing integrity and gateway security

**Released:** 2026-12-09 · [Official release](https://github.com/mlflow/mlflow/releases/tag/v3.18.1)

This patch matters more for production tracing and gateway hardening than for feature expansion.

- Inserts `log_spans()` in request_id order to avoid SQL trace primary-key deadlocks.
- Fixes OTLP export dropping tagged root spans.
- Caps decompressed OTLP trace request body size.
- Applies cross-origin request blocking to AI Gateway routes.
- Restricts the Assistant session directory to the server user.
- Strengthens DENY trace handling and serialized scorer validation.
- Adds an experimental `inference.batchable` argument to model logging.

**Operational implications:** If MLflow traces feed agent quality gates, lost, duplicated, or reordered traces can corrupt evaluation evidence. After upgrading to 3.18.1, test OTLP exporters, root-span preservation, request_id ordering, rejection of oversized compressed payloads, Gateway CORS, and authorization.

**Maturity:** Official patch release. The `inference.batchable` field is experimental metadata; it is not proof of actual serving batch compatibility.

## 5. Kubernetes 1.38 RC1 and supported-branch patches

- [v1.38.0-rc.1](https://github.com/kubernetes/kubernetes/releases/tag/v1.38.0-rc.1) · 2026-12-10
- [Release calendar](https://www.kubernetes.dev/resources/release/)
- [v1.38 deprecation notice](https://kubernetes.io/blog/2026/11/23/kubernetes-v1-38-sneak-peek/)
- [v1.37.4 / v1.36.8 / v1.35.12 patch history](https://kubernetes.io/releases/)

Kubernetes 1.38 GA is scheduled for December 16; RC1 is still a pre-release. On December 8, patch releases 1.37.4, 1.36.8, and 1.35.12 were published.

For 1.38, review deprecations including removal of older kubectl WebSocket opt-out environment variables. Do not put an RC directly into production. Validate CNI/CSI, device plugins and DRA, admission webhooks, CRD conversion, and GitOps controllers through staging upgrade and rollback matrices.

**Maturity:** Official release candidate and official patch releases. RC is not equivalent to GA.

## Read now

1. [KAIROS](https://arxiv.org/abs/2612.08643) — why agent harness CPU/DRAM sizing belongs before admission
2. [Kueue 0.21.1](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.1) — DRA/MultiKueue quota correctness and security fixes
3. [SGLang 1.0.0](https://github.com/sgl-project/sglang/releases/tag/v1.0.0) — config rejection and admin API separation
4. [vLLM 0.35.0](https://github.com/vllm-project/vllm/releases/tag/v0.35.0) — Python/CUDA/ROCm toolchain changes
5. [MLflow 3.18.1](https://github.com/mlflow/mlflow/releases/tag/v3.18.1) — trace integrity and gateway hardening

## Test / prototype

| Experiment | Success metrics | Failure criteria |
|---|---|---|
| Agent harness resource profiling | Better CPU/memory request-to-usage ratio; lower Pending P95 | OOM, restarts, or job-completion regression |
| Kueue 0.21.1 migration | DRA quota matches actual Pod allocation; zero duplicate worker jobs | Quota leak, under-reservation, duplicate job |
| SGLang 1.0 canary | Deprecated/invalid config fails clearly; admin auth is separate | Unauthorized admin access or silent workload behavior change |
| vLLM 0.35 canary | Generation readiness works; TTFT/TPOT SLOs hold | CUDA/driver mismatch, OOM, p99 regression |
| MLflow 3.18.1 | Root spans preserved; zero OTLP export loss; CORS/size policies pass | Trace loss, authorization bypass, increased gateway 5xx |

## Watch

- KAIROS public implementation and replication on larger clusters and varied agent harnesses
- SGLang 1.x follow-up patches and router/frontend compatibility
- vLLM 0.35 operations with CUDA 13.2/Python 3.14 and per-accelerator performance
- Kueue 0.21.x DRA/MultiKueue lifecycle fixes
- Kubernetes 1.38 GA and final deprecation list
- MLflow 3.19+ tracing/evaluation lifecycle

## Possible OSS applications

- **Narwhal — proposal:** Consider an independent compatibility profile for Kueue 0.21.1 DRA quota, MultiKueue failover, and KueueViz auth regression. This does not imply Kueue integration is currently implemented in Narwhal.
- **KubeMetal — proposal:** Validate the MLflow 3.18.1 tracing stack. Evaluate vLLM 0.35 CPU/macOS arm64 artifacts only as a CPU baseline, not as a GPU-accelerated path. MLX does not provide the same Metal runtime as vLLM.
- **Beluga — limited:** No new feature from this week's changes has a direct immediate application. If GPU-backed data/agent jobs are introduced later, Kueue quota and harness right-sizing can be designed together.

These are proposals, not claims of existing project capabilities.

## Scope and exclusions

This review prioritized papers, official releases, and Kubernetes release material published from 2026-12-05 through 2026-12-11. No new MLX core stable release was verified during this window, so version 0.32.5 is not repeated. No Korean ecosystem update with a verifiable primary source and architecture-level impact was selected for this cutoff. Unverified reports and benchmarks were excluded.
