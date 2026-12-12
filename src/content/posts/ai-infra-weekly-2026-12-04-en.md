---
title: "AI Infrastructure Weekly · 2026-12-04 — Agent Scheduling, GPU Resource Control, and Kubernetes 1.38"
description: "A technical review of agentic inference job scheduling, Kueue 0.21 DRA quota and API migration, and the Kubernetes 1.38 release candidate."
pubDate: 2026-12-04
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "GPU", "Research"]
featured: false
draft: false
---

> AI-assisted research. The issue date is 2026-12-04. The review prioritizes material publications and state changes from 28 November through 4 December 2026, following the previous substantive briefing on 27 November. Paper measurements, project releases, and proposed experiments are distinguished.

## This week's assessment

The main shift is that **agent-serving optimization is expanding from token throughput toward end-to-end job completion time, while Kubernetes GPU resource control is making DRA quota and capacity semantics more explicit.**

This was not a week with a succession of major stable GPU-serving releases. The material signals are the JS² paper, Kueue 0.21.0, and Kubernetes 1.38's release-candidate transition.

## 1. JS² — Joint optimization of agent scheduling and speculative decoding

- Published: 2026-11-28, arXiv v1
- Primary sources: [Paper](https://arxiv.org/abs/2611.38629) · [Implementation repository](https://github.com/Wenz0101/JS2)

### Contribution and architecture

JS² models an agent task as a job composed of multiple LLM calls interleaved with tool execution, rather than treating each model request independently. It starts from the observation that decoding dominates at low concurrency, while queueing delay becomes the primary bottleneck at high concurrency.

The system coordinates two controls:

1. It prioritizes agent tasks with fewer remaining LLM calls to reduce job completion time.
2. It selects speculative decoding (SD) or native decoding at iteration granularity using current batch conditions and near-future load estimates.

Separate CUDA Graphs for SD and non-SD paths reduce the overhead of leaving speculation disabled. Remaining steps are estimated from explicit plans, execution state inferred from prompts, and hierarchical matching against historical trajectories. The authors report implementations for both vLLM and SGLang.

### Control-plane and operational implications

Kubernetes Pod scheduling and Kueue cannot implement this policy by themselves. They manage GPU/Pod admission and cluster quotas; JS² operates inside an already-running serving replica, scheduling request iterations and agent jobs.

Keep the control planes distinct:

- Cluster scheduler: GPU, node, and topology placement
- Serving scheduler: request batches, agent-job priority, and SD path selection
- Agent runtime: remaining tool/LLM steps, deadlines, and cancellation state

An inaccurate remaining-step estimate can unfairly delay long jobs. A production design therefore needs confidence tracking, starvation prevention, and explicit cancellation/retry semantics.

### Evidence and maturity

The authors evaluate three models, four workloads, three workflows, two GPU platforms, and two real serving traces. They report up to a 2.10× improvement in average JCT over the best baseline. This is a measurement reported by the paper's authors, not an independent reproduction or a production SLA guarantee. It is an arXiv v1; workload mix and per-platform results should be examined before drawing conclusions.

**Why read it:** It demonstrates why optimizing agent serving as independent request throughput is incomplete. It provides a concrete basis for measuring queueing, job completion, and speculative acceptance together.

## 2. Kueue 0.21.0 — DRA capacity and quota semantics mature

- Released: 2026-11-30
- Primary sources: [Kueue v0.21.0 release](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.0) · [All releases](https://github.com/kubernetes-sigs/kueue/releases)

### Key changes

This minor release affects the DRA (Device Resource Allocation) and MultiKueue operating models. It should not be treated as a routine patch upgrade.

- Kueue CRDs and Go APIs remove `v1beta1`. Inspect CRD `status.storedVersions` and apply the provided `hack/migrate-to-v1beta2.sh` procedure.
- DRA prioritized lists graduate to Beta and are enabled by default.
- DRA consumable-capacity quota also graduates to Beta, allowing DeviceClass capacity dimensions to be represented as separate quota resources.
- A new capacity-provider configuration connects Dynamic Quota Orchestration with MultiKueue; the former `MultiKueueConfig.spec.quotaManagement` is deprecated and ignored.
- The ConcurrentAdmission Go API changes its migration mode to a pointer.
- Controller log keys and verbosity are aligned, potentially affecting existing log-based dashboards.

### Control-plane and operational implications

DRA consumable capacity provides a more expressive quota model than counting GPUs as indivisible devices. Operators must still align the meaning of capacity dimensions exposed by device drivers with the quota resources configured in ClusterQueues.

Before upgrading, verify:

1. Stored versions on all Kueue CRDs and API imports in Go clients/controllers
2. Duplicate counter/capacity sources in `resources.deviceClassMappings`
3. Dependent feature gates when `KueueDRAIntegration` is disabled
4. Whether external AdmissionChecks generate duplicate `podSetUpdates` entries per PodSet
5. Migration from MultiKueue quota automation to the new CapacityProvider configuration
6. Loki and Prometheus alert impact from log-key and verbosity changes

The 0.20.9 patch released in the same period also fixes ConcurrentAdmission behavior during LocalQueue moves, DRA resource matching, MultiKueue worker recovery, and quota release. Do not skip the intervening 0.20 patch notes when planning the upgrade.

### Evidence and maturity

These are implementation changes documented in Kueue's official release notes and signed release tag. This is a deployable project release rather than a research proposal, but Beta features still carry future API and feature-gate evolution risk.

**Why read it:** It makes the migration and controller contracts concrete for moving GPU quota from device counts toward capacity dimensions.

## 3. Kubernetes 1.38 — Release candidate after code freeze

- Status verified: 2026-12-03, v1.38.0-rc.0 and release-1.38 branch created
- Primary sources: [Kubernetes v1.38 release information](https://www.kubernetes.dev/resources/release/) · [v1.38.0-rc.0](https://github.com/kubernetes/kubernetes/releases/tag/v1.38.0-rc.0)

### This week's signal

The Kubernetes 1.38 release branch was created and RC0 was published on 3 December. General availability is scheduled for 16 December. This is the time to freeze platform compatibility testing, not to roll new features into production.

### Operational implications

- Verify supported versions for CNI, CSI, device plugins/DRA drivers, admission webhooks, operators, and authentication plugins.
- Review API removals/changes, deprecated fields, CRD conversion, and webhook compatibility.
- A platform such as Narwhal, where multiple operators and GitOps controllers interact, needs installation, upgrade, rollback, and restore tests—not only Kubernetes conformance.

### Evidence and maturity

The official release calendar and RC state are verified project signals. This review did not find evidence that a specific 1.38 feature improves performance for a particular AI workload. Interpret this item as an upgrade-readiness signal, not a performance claim.

## 4. MLflow, SGLang, and MLX — monitor changes rather than invent a new stable release

- [MLflow releases](https://github.com/mlflow/mlflow/releases)
- [SGLang releases](https://github.com/sgl-project/sglang/releases)
- [MLX releases](https://github.com/ml-explore/mlx/releases)

This review did not verify new stable releases of MLflow 3.19, SGLang 0.5.24, or MLX 0.32.6 during the period. The previous briefing's MLflow 3.18.0, SGLang 0.5.23, and MLX 0.32.5 are not repeated as new developments.

One MLflow pull request opened on 3 December adds cross-origin request blocking to AI Gateway routes. It has not been verified as merged or released, so it remains a security watch item only.

The official MLX 0.32.5 release dates to 25 November; no subsequent stable tag was verified in this period. For KubeMetal, regression testing of the pinned version's memory behavior, sampling determinism, and inference latency is preferable to an unverified upgrade.

## Priorities

### Read now

1. JS²: joint scheduling of agent job completion and speculative decoding
2. Kueue 0.21.0: v1beta1 removal, DRA capacity quota, and MultiKueue migration
3. Kubernetes 1.38 RC: prepare for the mid-December upgrade

### Test / prototype

| Target | Success metrics | Failure criteria |
|---|---|---|
| Serving trace replay inspired by JS² | Better mean JCT under the same load, with p95/p99 SLOs maintained | Mean improves while tail latency or starvation worsens |
| Kueue 0.21 upgrade rehearsal | CRD migration completes, quota accounting matches, zero duplicate Workload execution | storedVersions errors, quota leaks, or duplicate execution |
| Kubernetes 1.38 RC compatibility | CNI/CSI/DRA/operator E2E passes and rollback is possible | Critical operator/webhook failure or data-path interruption |
| Pinned-version MLX regression | Reproducible results and memory metrics for identical prompts/seeds | Nondeterminism, memory growth, or worse p95 latency |

### Watch

- Reproducibility of the JS² code and any upstream adoption in vLLM/SGLang
- Kueue 0.21.x patches and real deployments of DRA capacity dimensions
- Kubernetes 1.38 RC1 and GA on 16 December
- Merge/release status of the MLflow AI Gateway cross-origin PR
- Next stable SGLang and MLX releases

## Potential applications to public OSS

The following are **proposals based on this review**, not claims about existing project capabilities.

- **Narwhal:** Consider a separate Kueue 0.21 compatibility profile. Start with CRD migration, DRA quota accounting, and MultiKueue worker recovery tests. Do not describe an integration as complete until its actual support scope is verified.
- **KubeMetal:** Rather than porting the entire JS² runtime, instrument agent trace replay to separate request queueing, tool wait, decode time, and job completion time. Keep the current MLX version pinned until a new stable release is verified.
- **Beluga:** No directly applicable new data-platform feature was verified this week. If Kueue is introduced later, define quota and priority boundaries between existing data workloads such as Flink/Trino and GPU jobs first.

## Scope and exclusions

The review covered public papers, official releases, and repository changes from 28 November through 4 December. No unverified domestic release, NPU scheduler benchmark, new MLflow stable upgrade, or new Apple Silicon MLX benchmark was included. Vendor marketing figures and announcements from earlier periods were not presented as new results.
