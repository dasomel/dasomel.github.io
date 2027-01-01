---
title: "AI Infrastructure Weekly · 2027-01-01 — vLLM 0.36, MLflow SSRF, and Heterogeneous Accelerators"
description: "An operational review of vLLM 0.36 KV and distributed-serving changes, the MLflow Judge SSRF advisory, and a Korean GPU/NPU orchestration demonstration."
pubDate: 2027-01-01
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "Inference", "GPU", "NPU", "Security"]
featured: false
draft: false
---

> AI-assisted research. Issue date: 2027-01-01. This review covers releases, security advisories, and ecosystem signals surfaced after the previous substantive briefing on 2026-12-25. Vendor and press-reported figures are not treated as independently verified measurements; unverified implementation and performance claims are excluded.

## This week's assessment

Three signals matter this week. vLLM 0.36.0 expands serving-runtime paths for KV cache, speculative decoding, weight loading, sleep/wake, and distributed inference. An MLflow SSRF advisory published on December 29 is a reminder to revisit scorer input validation and egress controls in MLOps environments running GenAI evaluations and Judges. Korean reporting on mixed GPU/NPU demonstrations highlights practical demand for accelerator-neutral orchestration, although public quantitative benchmarks remain insufficient.

No new stable Kubernetes, Kueue, or MLX release was verified during this review window (2026-12-26 to 2027-01-01). Kubernetes 1.38, MLflow 3.19, SGLang 1.0.1, and MLX 0.33.0 were covered in the previous issue and are not repeated.

## 1. vLLM 0.36.0 — Expanded KV-cache, speculative-decoding, and large-scale serving paths

- Official release: 2026-12-25 10:21 UTC (19:21 KST)
- Primary source: [vLLM v0.36.0 release](https://github.com/vllm-project/vllm/releases/tag/v0.36.0)

This release appeared after the previous December 25 briefing was produced. It contains 1,055 commits from 427 contributors. The most consequential changes span attention/KV cache, speculative decoding, runtime startup, and large-scale serving.

**Core contributions**
- Native FP8-KV attention on Hopper SM90 through FlashAttention 4
- NVFP4 KV cache for full-attention layers paired with FP8 for sliding-window layers
- Intel XPU XPU_ATTN backend and Extensible KV Cache
- ZAYA1.5 self-speculative decoding, Cohere DSpark drafts, and additional speculative-decoding paths
- Improvements to MoE/Mamba/SSM state and cache-block management
- Fast Start engine-to-engine model sharing, direct weight streaming to GPU, and direct weight reload
- KV offloading/tiering and connector/checksum/transfer improvements for prefill/decode disaggregation

**Architecture and control-plane implications**

A vLLM operating profile now needs to capture more than model and GPU type. It should include KV-cache representation, draft/verification path, offload tier, prefill/decode connectivity, and weight-loading mode. At the Kubernetes layer, manage these as an immutable serving profile—image digest, driver/CUDA/PyTorch, model revision, quantization, and KV policy—rather than scattering arbitrary flags across Pods.

KV offload and prefill/decode disaggregation can relieve GPU-memory pressure or separate resources by phase, but they introduce new bottlenecks in host memory, NIC and storage bandwidth, and transfer tail latency. Sleep/wake and weight reload may help share GPU capacity, but operators must validate KV-state correctness during preemption and connector lifecycle behavior.

**How to interpret performance evidence**

The release notes report, for specific NVIDIA configurations, an 11.8–12.0% E2E throughput improvement for GLM-5.3-Flash and 1.1–3.4× E2E throughput for Humming WNA16 linear. These are project-reported measurements for particular model/GPU/kernel combinations—not general workload guarantees or independent reproductions.

**Maturity:** Official stable release. Support still varies by backend, model, and quantization path; a release tag alone does not establish production compatibility.

**Operational validation:** Measure model loading and warmup, KV hits/offload bytes, TTFT/TPOT, p95/p99, GPU and host memory, NCCL/NIXL transfers, response correctness after preemption, repeated sleep/wake cycles, and rolling restarts.

**Why read it:** This is a substantial serving release showing that inference bottlenecks extend beyond GPU kernels to KV lifecycle, weight loading, interconnects, and control-plane lifecycle.

## 2. MLflow CVE-2026-161336 — SSRF risk in the GenAI Judge path

- Published: 2026-12-29
- Primary sources: [GitHub Security Advisory GHSA-hwcm-xw6r-m9gr](https://github.com/advisories/GHSA-hwcm-xw6r-m9gr) · [MLflow 3.18.1 release](https://github.com/mlflow/mlflow/releases/tag/v3.18.1) · [NVD CVE-2026-161336](https://nvd.nist.gov/vuln/detail/CVE-2026-161336)

The GitHub Advisory Database describes an SSRF issue in MLflow versions before 3.18.1: validation of api_base or base_url in GenAI Judge/scorer inference parameters was insufficient. Under conditions where an attacker can register or invoke scorers or run GenAI evaluations, the MLflow server could make requests to internal addresses and expose content returned in error responses.

The advisory is marked Moderate, CVSS 4.0 6.9, but the GitHub advisory itself is Unreviewed and its affected/patched package metadata is incomplete. Do not interpret it as a fully resolved version matrix. The explicit boundary in the advisory is “before 3.18.1,” and the 3.18.1 release is linked as a relevant fix reference.

**Architecture and control-plane implications**

An MLflow Tracking/Evaluation server is not merely a metadata store. If Judge and scorer execution can access arbitrary external endpoints, an evaluation workload can become an egress client with reachability into internal networks and cloud metadata endpoints.

Recommended controls:
- Keep MLflow at 3.18.1 or later and verify the deployed image/package version.
- Explicitly restrict whether scorer inputs may override endpoint URLs.
- Restrict evaluation-worker outbound traffic with an allowlist.
- Validate loopback, RFC1918, link-local, metadata IPs, and redirect destinations.
- Separate scorer registration, modification, and execution permissions; retain audit logs.
- Isolate evaluation in a dedicated namespace or worker pool.

**Operational trade-off:** Strict egress restrictions can block legitimate external Judge providers, so allow only required provider endpoints. Do not assume NetworkPolicy alone fully controls DNS rebinding or redirect destinations; consider an egress proxy and DNS policy.

**Maturity and evidence:** A public security advisory and registered CVE exist. However, the advisory is Unreviewed and its package-version metadata is incomplete. Assess actual exposure using the deployed MLflow version, scorer configuration, and network reachability.

**Why read it:** MLOps evaluation should not be modeled as trusted internal work; it is an execution workload that may call external endpoints and needs a threat model.

## 3. Korean GPU/NPU orchestration and distributed-inference demonstration — Operational demands for xPU orchestration

- Press coverage: 2026-12-30
- Reported events: 2026-12-15 data-center results event and a 2026-12-17 distributed-inference test
- Public sources: [ETNews report](https://www.etnews.com/20261230000420) · [Maeil Business Newspaper report](https://www.mk.co.kr/news/it/12245855)

According to press reports, IA Cloud used its xPU orchestration software to operate GPUs together with Rebellions and Furiosa AI NPUs at the Pohang Technopark AI Data Center testbed. The company said it demonstrated workload allocation by service characteristics, request batching, and fallback from an NPU to a GPU when an NPU fails.

The reports also describe a distributed-inference test using the A.X K2 model and REBEL-100 NPUs, with question analysis and answer generation assigned to separate NPU servers.

**Architecture and control-plane implications**

Treating GPUs and NPUs as interchangeable numeric resources through a Kubernetes device plugin is not sufficient. A practical platform needs contracts for:
- Accelerator capability and runtime/driver compatibility registry
- Model/operator backend eligibility and output compatibility
- Request-level routing and batch formation
- Placement and routing policies aware of power and latency objectives
- Accelerator health, failure isolation, and fallback routing
- Observability for power, temperature, memory, and tokens per joule

**Evidence limitations:** The sources reviewed are press reports based on company statements. Public, independently verifiable benchmarks for comparison baseline, workload, device count, power-measurement boundary, tokens/joule, p95/p99 latency, and NPU failover time were not found. This is a meaningful domestic ecosystem signal, but not evidence of a quantified performance advantage.

**Why read it:** It illustrates platform requirements for moving from GPU-only platform engineering toward accelerator-neutral platform engineering: capability discovery, runtime compatibility, fallback, and power-aware scheduling.

## Weekly status check

- **vLLM:** v0.36.0 stable, released 2026-12-25. The week's main serving release.
- **SGLang:** No new stable tag after v1.0.1 was verified during this window. Late-December main-branch activity is not treated as a release.
- **MLflow:** 3.19.0 was covered in the previous issue. This week's new signal is CVE-2026-161336, not a new 3.19.0 release.
- **Kubernetes/Kueue:** No new stable release was verified from December 26 through January 1.
- **MLX:** No new stable tag after 0.33.0 was verified.
- **Korean ecosystem:** Reports describe mixed GPU/NPU operation and NPU-to-NPU distributed inference, but reproducibility of public benchmarks remains unclear.

## Priorities

### Read now
1. [vLLM 0.36.0](https://github.com/vllm-project/vllm/releases/tag/v0.36.0) — KV cache, speculative decoding, and weight lifecycle
2. [MLflow CVE-2026-161336](https://github.com/advisories/GHSA-hwcm-xw6r-m9gr) — Judge/scorer egress threat model
3. [Korean xPU demonstration report](https://www.etnews.com/20261230000420) — heterogeneous accelerator operations; treat performance claims as vendor-reported

### Test / prototype

| Experiment | Success metrics | Failure criteria |
|---|---|---|
| vLLM 0.36 canary | Maintain TTFT/TPOT SLOs on the same workload; correct KV/offload behavior; stable restart | Response mismatch, OOM, p99 regression, or state damage after sleep/wake |
| KV tiering/P-D test | Lower GPU memory pressure and improve end-to-end throughput within transfer-p99 budget | NIC/host-memory bottleneck, tail-latency spike, or cache corruption |
| MLflow egress hardening | Block internal, link-local, and metadata endpoints while required provider calls still work | Redirect/DNS bypass or excessive evaluation-worker egress |
| xPU capability prototype | Correct model/backend eligibility, successful fallback, and measurable joules/token | Output incompatibility, failed fallback, or latency-SLO violation |

### Watch
- vLLM 0.36.x patches and KV connector/preemption correctness issues
- Follow-up MLflow CVE/NVD/project clarification and a clearer affected-version statement
- Subsequent stable SGLang and MLX releases
- Kubernetes DRA and heterogeneous accelerator capability standards
- Public benchmarks and SDK/runtime compatibility evidence for Korean NPU distributed inference

## Possible applications to public OSS

### Narwhal — proposal
- Organize vLLM 0.36 CUDA/ROCm/XPU image and driver compatibility as a separate validation profile.
- Consider observability tests for serving-runtime KV offload, preemption, and sleep/wake lifecycle.
- If MLflow evaluation workloads are present, add egress isolation and scorer-permission checks as security-profile candidates.

These are proposed compatibility and security tests, not claims that Narwhal already implements them.

### KubeMetal — proposal
- Do not infer vLLM 0.36 CPU/macOS or Apple Silicon support; keep it distinct from the MLX 0.33.0 backend.
- Keep the current pinned MLX version for local runs and benchmark separately when a new stable release is verified.
- If MLflow is used, separate evaluation-worker egress from trace/scorer permissions.

### Beluga — conditional proposal
- Consider heterogeneous GPU/NPU scheduling only if the actual accelerator fleet and runtime support are confirmed.
- There is not enough evidence to add NPU orchestration to the current Flink/Trino/Kafka data-processing path.

---

**Conclusion:** The material changes this week are the expansion of serving-runtime KV/weight lifecycle paths and a renewed focus on security boundaries around MLOps evaluation. Korean GPU/NPU demonstrations highlight the need for accelerator-neutral orchestration, but capability contracts, model compatibility, power/latency telemetry, and failure fallback should be standardized before relying on performance claims.
