---
title: "AI Infrastructure Weekly · 2026-12-18 — Agent Session Scheduling and Workload-Aware Kubernetes"
description: "An analysis of SMetric, SpecSched, Kubernetes 1.38 Workload-Aware Scheduling Beta, and Kueue-Karpenter CapacityBuffers."
pubDate: 2026-12-18
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "GPU", "Scheduling", "Research"]
featured: false
draft: false
---

> AI-assisted research. Issue date: 2026-12-18. This review covers research updates and official releases from 12–18 December 2026, following the previous substantive briefing on 11 December. Papers are preprints; performance figures are author-reported; Alpha/Beta/GA status follows official project sources.

## This week's assessment

The main shift is that **AI workload scheduling is moving beyond Pod-level placement toward layered control that understands workload and session semantics.** SMetric updates session-centric routing that preserves KV locality while balancing replicas. SpecSched allocates speculative-decoding budgets by workflow critical path on a shared GPU. Kubernetes 1.38 brings the Workload-Aware Scheduling core to Beta, while Kueue exposes a CapacityBuffer path with Karpenter to narrow the gap between quota and actual node capacity.

## 1. SMetric v4 — Agent session locality and KV-aware load balancing

- First submitted: 2026-07-09
- Update: 2026-12-15, arXiv v4
- Source: [Paper and version history](https://arxiv.org/abs/2607.08565)

The two production traces analyzed by the paper show roughly 81–82% prefill-token reuse. Cache-aware routers can overload replicas holding a KV prefix; pure load balancing loses local KV hits and increases recomputation.

SMetric infers two signals from each request without a separate session ID or router-side per-session state: session turn, inferred from message count, and local KV hit, used to infer the likely replica for the previous turn. First turns are spread using load-aware routing; follow-up turns stick to the replica retaining their KV state. If that replica cannot meet the TTFT SLO, the session migrates to a less-loaded replica.

**Control-plane boundary:** Kubernetes places GPUs, nodes, and topology. The inference gateway/router chooses request-to-replica paths and preserves KV locality. A CPU-memory global KV tier can recover local misses, but bandwidth and transfer latency are finite.

**Reported results:** The authors report 9–15% higher peak TPS for prefill-decode-colocated serving and 9% higher peak prefill TPS for disaggregated serving on real-world traces. Evaluations include 32-instance Qwen3-30B-A3B and 8-instance Qwen3-235B-A22B-FP8 configurations. Adequately provisioned global-tier capacity is an important assumption.

These are author-reported measurements in an arXiv preprint, not independent replication or a general production guarantee. Turn inference can fail after history compaction, so low-confidence or low-hit requests should fall back to load balancing.

**Observe:** per-replica prefill queue, local/global KV hit ratio, KV transfer bytes/latency, session migration reason, TTFT/TPOT SLO misses, and replica load imbalance.

**Why read it:** It treats KV cache as a joint routing and capacity-planning signal, not merely a hit-rate metric.

## 2. SpecSched — A speculative-decoding control plane for single-GPU Agent DAGs

- Submitted: 2026-12-12, arXiv v1
- Sources: [Paper](https://arxiv.org/abs/2612.19820) · [llama.cpp](https://github.com/ggml-org/llama.cpp)

Existing speculative decoding chooses verification budgets for request- or batch-level token throughput. Agent workflows are DAGs, however, and a join waits for its slowest branch. Overspending verification budget on a non-critical branch can increase end-to-end Job Completion Time (JCT).

SpecSched inserts a control plane between the agent framework and inference engine. A workflow table stores the call DAG, role, depth, and serving objective. A critical-path predictor estimates each call's critical-path probability. A marginal-benefit annotator values one more verified token after accounting for delay imposed on other workflows in the batch. The budget scheduler selects candidates with positive marginal benefit at the current step and applies per-call tree masks in the engine.

The authors report an approximately 4.5K-LoC llama.cpp implementation and evaluation on RTX 5090 and NVIDIA DGX Spark with LATS, GoT, and MoA workflows. Reported results include 1.22–1.24× shorter mean JCT versus EAGLE-3, a gap within 4.8% of a hindsight-optimal schedule, up to 54% lower high-priority slowdown, up to 48% lower worst-case slowdown, and less than 0.6 ms control overhead per step.

These are author measurements in an arXiv v1. They do not establish performance on large multi-node serving or an MLX backend. Unlike SMetric's cross-replica routing, SpecSched allocates verification budget among workflows sharing one GPU; the approaches operate at different layers.

**Trade-off:** Operators must define JCT, priority, or fairness objectives. Incorrect critical-path estimates can starve branches and worsen tail latency, so objective-specific SLOs and starvation bounds need testing.

## 3. Kubernetes 1.38 — The Workload-Aware Scheduling core reaches Beta

- GA: 2026-12-16
- Feature deep dive: 2026-12-17
- Sources: [v1.38 release](https://kubernetes.io/blog/2026/12/16/kubernetes-v1-38-release/) · [WAS core Beta](https://kubernetes.io/blog/2026/12/17/kubernetes-v1-38-workload-aware-scheduling/) · [Release notes](https://kubernetes.io/releases/1.38/)

In v1.38, gang scheduling and Workload/PodGroup APIs remain Beta; workload-aware preemption remains Beta; topology-aware scheduling and CompositePodGroup graduate to Beta; controller integration building blocks and Job integration are Beta; Deployment integration is Alpha.

WAS treats Pods in distributed training and batch workloads as a workload, placing all or a minimum number together, respecting topology domains, and preempting at workload scope. CompositePodGroup combines child groups under a gang policy. The configurable PlacementFeasible extension point lets out-of-tree scheduler plugins contribute workload feasibility checks.

**Control-plane implications:** This gives controllers such as Kubeflow Trainer, JobSet, LeaderWorkerSet, and queueing systems such as Kueue common Kubernetes building blocks for gang and topology semantics. Related feature gates and the scheduling.k8s.io/v1beta1 API group are disabled by default. Deployment integration is Alpha; GA for the WAS core is targeted for v1.39.

Validate Pending reasons when gang minCount cannot be met, preemption/retry when topology is insufficient, victim cost and priority, PodGroup lifecycle on Job suspend/resume, and interactions with Kueue quota.

Device Binding Conditions also graduate to Stable. For devices requiring preparation, such as fabric-attached GPUs or reprogrammable FPGAs, the scheduler can wait for an external preparation condition before binding. Failed preparation can clear the allocation and trigger rescheduling. Correctness still depends on the device driver reporting state accurately.

**Evidence:** Official Kubernetes release and feature-stage documentation. This establishes API maturity and scheduler behavior, not a measured performance benchmark.

## 4. Kueue 0.21.2 + Karpenter CapacityBuffer

- Kueue-Karpenter design published: 2026-12-08
- Kueue v0.21.2: 2026-12-17
- Sources: [CapacityBuffer design](https://kubernetes.io/blog/2026/12/08/kueue-karpenter-capacitybuffers/) · [v0.21.2 release](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.2)

Kueue quota is a resource budget, not proof that nodes currently exist. A workload with quota for 16 GPUs can be admitted while no GPU nodes are present, leaving Pods Pending and holding quota. In a gang workload, early workers may occupy GPUs while waiting for the rest.

Kueue 0.21's CapacityBuffer AdmissionCheck uses Karpenter's CapacityBuffer API. Kueue reserves quota and creates a buffer matching the Pod shape; Karpenter provisions capacity; once the buffer reports enough room, Kueue admits the workload. If capacity is not obtained before timeout, quota is released and the workload is requeued.

Kueue owns quota/admission, Karpenter provisions nodes, CapacityBuffer connects Pod shape to required capacity, and kube-scheduler places Pods on ready nodes.

This is Alpha. The documented setup requires Kueue v0.21+ with alpha APIs and the CapacityBufferACC gate, plus Karpenter v1.14+ and its alpha gate. Kueue deletes the buffer after Pod creation, so it does not remain for the full workload lifetime. Karpenter may report room before new nodes are Ready, and a common signal distinguishing impossible capacity from delayed capacity is still missing.

The v0.21.2 patch adds integrationWebhooks.objectSelector so unmanaged objects do not depend on the job-integration webhook server's availability. It also optimizes MultiKueue SyncJob calls for multi-workload Jobs and changes TAS residual Pod accounting to event-driven updates. These are official release changes; no separate benchmark is claimed.

**Trade-off:** Test timeout, quota release, and node-readiness races in staging before relying on the Alpha integration.

## Project status

- Kubernetes v1.38.0: GA on 2026-12-16. v1.37.4 and v1.36.8 patch releases followed on 8 December.
- MLflow: no new stable release verified in this period; 3.18.1 is not repeated.
- SGLang 1.0.0: released on 4 December, before this review window.
- MLX: no new stable tag after 0.32.5 verified in this period. Repository activity is not treated as a stable release.
- Korean ecosystem: no domestic primary-source announcement was selected that materially changes this technical assessment.

## Priorities

### Read now

1. [Kubernetes v1.38 WAS](https://kubernetes.io/blog/2026/12/17/kubernetes-v1-38-workload-aware-scheduling/) — Beta gang, topology, and preemption APIs
2. [SMetric v4](https://arxiv.org/abs/2607.08565) — session-aware routing and KV locality
3. [SpecSched](https://arxiv.org/abs/2612.19820) — workflow-critical-path speculative budgets
4. [Kueue-Karpenter CapacityBuffers](https://kubernetes.io/blog/2026/12/08/kueue-karpenter-capacitybuffers/) — quota versus actual GPU-node capacity

### Test / prototype

| Experiment | Success metrics | Failure criteria |
|---|---|---|
| SMetric-style trace replay | Higher TPS within SLO, local KV hits preserved, no p95 TTFT regression | Global-tier traffic surge, replica imbalance, or more SLO misses |
| SpecSched-style local workflow replay | Lower mean JCT, improved priority/fairness, target control overhead below 1 ms/step | Low-priority starvation or worse worst-case slowdown |
| Kubernetes 1.38 WAS lab | Consistent gang minCount, topology, and preemption E2E; rollback works | Partial gang, duplicate quota, or orphan PodGroup |
| Kueue/Karpenter CapacityBuffer | Node readiness before admission; quota released on timeout | Buffer Ready while nodes are not ready, quota leak, or provisioning loop |

### Watch

- SMetric follow-up revisions and public router integration
- Independent SpecSched reproduction and backends beyond llama.cpp
- Kubernetes 1.39 WAS GA and JobSet/LeaderWorkerSet integration
- Kueue CapacityBuffer Beta graduation and ready-node status standardization
- Kueue 0.21.2 follow-up patches and Karpenter compatibility
- MLX stable releases and Apple Silicon speculative-decoding measurements

## Possible applications to public OSS

### Narwhal — proposal

- Add a Kubernetes 1.38 WAS compatibility/E2E profile.
- Validate gang, topology placement, and workload-aware preemption by feature gate.
- If a DRA driver using Device Binding Conditions is introduced, test device preparation and failure reporting.
- Evaluate Kueue 0.21.2 CapacityBuffer only when a GPU node-autoscaling environment is available.

This does not claim WAS, Kueue, or CapacityBuffer integration is already implemented in Narwhal. These are compatibility candidates.

### KubeMetal — proposal

- Use SpecSched as a reference for local single-GPU Agent workflow benchmarks.
- Reproduce on llama.cpp first; do not conflate results with an MLX backend.
- Record JCT, per-workflow slowdown, GPU utilization, and control overhead together.
- Keep regression tests on the pinned MLX version until a new stable release is verified.

### Beluga — conditional proposal

- No new feature directly changes the data platform's core behavior this week.
- If distributed Flink/Trino jobs require gang or topology constraints, evaluate Kubernetes WAS and Kueue.
- Avoid adding a scheduling layer until an actual workload requires it.

---

**Conclusion:** GPU scheduling can no longer be explained only by GPU counts and Pod placement. Agent-session KV locality, workflow critical paths, gang topology, and node capacity actually prepared by the autoscaler belong to distinct control layers. Keep those layers separate while observing them as one workload lifecycle.
