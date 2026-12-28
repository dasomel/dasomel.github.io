---
title: "KubeMetal"
description: "An Apple Silicon hybrid MLOps desktop app separating Kubernetes control from native macOS MLX compute"
github: "https://github.com/dasomel/kubemetal"
tags: ["Apple Silicon", "macOS", "Tauri", "Rust", "React", "Kubernetes", "K3s", "Colima", "MLX", "MLOps", "Prefect"]
order: 13
type: "own"
featured: true
problem: "Apple Silicon Metal compute cannot simply be treated as ordinary Linux VM compute, so an all-in-Kubernetes MLOps architecture leaves local hardware underused"
solution: "Run the MLOps control plane on K3s/Colima while executing GPU-bound MLX fine-tuning and serving as native macOS processes behind a Tauri desktop experience"
---

## Project Overview

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

**KubeMetal** is a hybrid desktop application that turns an Apple Silicon Mac into a local MLOps workstation.

The core idea is not to treat Kubernetes as the place where every job runs. **Control-plane and platform services such as MLflow, SeaweedFS and Prefect run in K3s on Colima**, while the actual ML computation that uses the Apple Silicon GPU/Metal runs **as macOS host processes**.

This avoids the limits of simply passing the GPU through to a Linux VM on Apple Silicon, while keeping the declarative deployment, service management and observability patterns Kubernetes provides.

## Control / Compute Separation

<Mermaid chart={`flowchart TB
  UI["KubeMetal Desktop<br/>Tauri v2 + React UI<br/>Dashboard · Pipeline · Model Hub · MLX Studio"]
  UI -->|"kubectl / helm / colima"| K8S["Kubernetes Control Plane<br/>K3s on Colima (profile kubemetal)<br/>MLflow · SeaweedFS · Prefect"]
  UI -->|"Tauri IPC"| HOST["macOS Host Compute<br/>MLX / Metal<br/>LoRA fine-tuning · mlx_lm.server · oMLX"]
  HOST -.->|"experiment logs / artifacts"| K8S
  K8S -.->|"mac-gpu-service bridge → loopback runtime"| HOST`} />

Kubernetes handles experiment tracking, artifact storage and orchestration, and compute-heavy model work happens on the host. The default, verified compute backend is `host-mlx`; CuMetal (`host-cumetal`) and the Colima krunkit GPU container (`krunkit-container`) are experimental, and remote accelerator clusters (`remote-kubernetes`) are an extension path.

## Eight User Workspaces

| Tab | Purpose |
|---|---|
| Dashboard | RAM/CPU, Colima cluster lifecycle, MLOps stack provisioning, port forwarding, health panel and support bundle |
| kagent Ops | Cluster diagnostics and AI agent management (security / promql / observability / rca) |
| Pipeline | cluster → provisioning → model → fine-tuning → registration → serving flow, Prefect orchestration and lm-eval evaluation |
| Model Hub | Hugging Face search → staged (resumable) download → SeaweedFS upload → MLflow registration |
| MLX Studio | Environment / Runtime (oMLX) / Training (LoRA, adapter staging) / Serving & Chat |
| Data | Ingestion DAG, chunking, LanceDB RAG (dense, BM25, hybrid, exact, auto), SeaweedFS backup, DVC |
| Access Console | Access to provisioned services such as MLflow / SeaweedFS |
| Air-Gap Management | Download, install and version verification of image/chart/binary offline bundles |

## External Kubernetes Integration

KubeMetal does not try to pull existing Kubernetes clusters into its local stack. The default path is **agent-only integration (L1)**.

<Mermaid chart={`flowchart TB
  EXT["Existing Kubernetes Cluster"] -->|"L1: kagent agent"| OPS["KubeMetal kagent Ops"]
  EXT -->|"L0: read-only ServiceAccount"| LOCALK["local kagent tool server"]
  LOCALK --> OPS
  OPS --> DIAG["diagnostics · security · PromQL · observability · RCA"]
  LOCAL["KubeMetal local k3s"] --> MLOPS["MLflow · SeaweedFS · Prefect"]
  EXT -.->|"observe / diagnose, do not re-provision"| LOCAL`} />

Real-world testing confirmed the diagnostics/preflight path on a 6-node K3s HA cluster, and the app's default integration model was settled as "attach the cluster as an observation/diagnostics target" rather than "redeploy the existing cluster". For clusters that cannot even take kagent, there is also **L0 remote read**: a single read-only ServiceAccount on the cluster, with local kagent doing the diagnosis.

Full-stack external deployment (L2) is offered separately as an opt-in path. It checks the target kubeconfig context, StorageClass, Kyverno policy, Argo CD ownership and host-bridge reachability beforehand, and refuses to render without a verified bridge address.

## Why a Signed macOS App Matters

KubeMetal is a desktop application that reaches Kubernetes APIs and the local network, so macOS network and code-signing boundaries are part of how it actually works.

Ad-hoc signing changes identity on every build, so local network permission is not pinned. The `.dmg` on GitHub releases is ad-hoc signed (not notarized): open it with right-click → Open on first launch, and build it yourself with a stable code-signing identity if you need LAN cluster access.

## Air-Gap and Supply Chain

KubeMetal includes air-gapped environments as something to manage from the desktop UI.

- container images (locked to registry digests)
- Helm charts
- binaries
- a required SBOM (SPDX) for every bundled image; bundles without a manifest are refused at install
- install applies only the rendered KubeMetal stack and refuses old-format bundles (the machine that builds a bundle needs `kubectl`)
- asset version verification

Releases likewise ship license notices, SBOMs (CycloneDX, SPDX) and a `release-manifest.json` with the sha256 of every asset alongside the `.dmg`, gated on license policy and HIGH/CRITICAL vulnerabilities. The aim is a control surface that extends to an **edge / disconnected MLOps workstation**, not just a "local ML launcher".

## What the Measurements Mean

Measured values serve as a reference for the project's hardware characteristics.

The following packaged-app measurements on an Apple M4 Pro / 64GB system (2026-07-27–28) are documented:

- VLM serving: about **196–198 tok/s**
- VLM TTFT: **442–767 ms**
- LoRA fine-tuning: **674.5M trainable params**, peak memory **8.7GB**
- 64GB host profile: K8s VM at about 12GB / 6 CPU

These are not benchmarks guaranteeing absolute performance for a model, but a **local MLOps baseline for separating host-native compute from a VM control plane**. The app has since gained a local inference benchmark (including streaming TTFT) and a GPU matmul benchmark, so the same measurements can be repeated in-app.

## Development Environment

```bash
git clone https://github.com/dasomel/kubemetal.git
cd kubemetal
pnpm install
pnpm tauri dev
```

Requirements are macOS 14+ on Apple Silicon, Homebrew, Colima, kubectl, Node 22+, pnpm and the Rust toolchain, plus Python 3.11 or later for the MLX environment.

## Development Status

The latest release is **v0.3.9** (2026-12-28, `KubeMetal-v0.3.9-aarch64.dmg`, Apple Silicon). After v0.1.0 (2026-07-30) → v0.2.0 (2026-08-09) → v0.3.0 (2026-11-27), v0.3.x patches continue.

Per the README, Phases 1–3 are complete.

- Tauri v2 + Colima lifecycle, sysinfo-based monitoring
- MLflow / SeaweedFS provisioning and automatic wiring
- Model Hub, host MLX LoRA fine-tuning, model serving, pipeline visualization, unified access console
- packaged `.app` / `.dmg`, memory pressure / battery / sleep / thermal guardrails

Main additions in v0.3.x:

- dedicated Colima profile (`kubemetal`) and a pinned K3s API port
- oMLX-first local inference runtime, a private K3s → host bridge, KV-cache inspection
- training output staging → manifest verification → promotion, checkpoint resume, serving rollback
- resource admission gates before training, serving and model loads
- health panel, support bundles, cleanup of leftover MLX processes
- cluster pods running non-root with a read-only root filesystem and default-deny NetworkPolicy

Compute-backend research (CuMetal, K3s scheduling of krunkit GPU containers, policy-aware routing) is ongoing, and Kubernetes DRA/Kueue integration is deferred until a real schedulable accelerator resource has been demonstrated.

v0.3.9 released the following.

- fixed mlx-lm adapter serving answering with the base model; evaluation from the app runs exactly the served model and adapter or fails
- a history of the last 20 server starts with revert, a notify-only serving response watch, and six-state health with causes
- better Korean RAG retrieval (lexical and hybrid), such as identifiers followed by particles, decomposed Hangul and full-width letters
- air-gap install applies only the rendered stack and refuses old-format bundles

If you are updating from an earlier version, rebuild air-gap bundles, re-test adapters, re-run evaluations and restart the Prefect runner. See [Performance & Operations](/oss/en/kubemetal/operations) for the steps.

**Known issues in v0.3.9** (fixed on main, not released)

- A DVC backup of a folder is shown as successful although nothing is uploaded ([#386](https://github.com/dasomel/kubemetal/issues/386)). Copy the data folder yourself before you delete any original ([MLOps doc](/oss/en/kubemetal/mlops)).
- If you change the deploy target while port forwarding is on, the kagent UI, model and data uploads, and MLflow records can go to the previous cluster ([#387](https://github.com/dasomel/kubemetal/issues/387), [#392](https://github.com/dasomel/kubemetal/issues/392)). Stop forwarding before you change the target ([integration doc](/oss/en/kubemetal/integration)).

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [KubeMetal Overview](/oss/en/kubemetal/overview) | Product scope and control/compute separation |
| Architecture | [System Architecture](/oss/en/kubemetal/architecture) | Tauri ↔ K3s ↔ host MLX boundaries, ports, bridge |
| MLOps | [MLOps Pipelines](/oss/en/kubemetal/mlops) | Model lifecycle, fine-tuning, serving, RAG |
| Getting Started | [App Setup & Installation](/oss/en/kubemetal/getting-started) | Installation and first run |
| Operations | [Performance & Operations](/oss/en/kubemetal/operations) | Guardrails, diagnostics, quality gates |
| Usage | [Usage Guide](/oss/en/kubemetal/usage) | Desktop workflow |
| Integration | [External Cluster Integration](/oss/en/kubemetal/integration) | L0/L1/L2 integration model |

## Project Relationship

<Mermaid chart={`flowchart TB
  READY["Kube-Ready-Box / Kubernetes experience"] --> NARWHAL["Narwhal · cloud-native IDP"]
  MAC["Apple Silicon Mac"] --> KUBE["KubeMetal"]
  KUBE --> CTRL["Kubernetes control plane"]
  KUBE --> MLX["native MLX compute"]
  CTRL --> EDGE["local / edge MLOps"]
  MLX --> EDGE
  KUBE -.->|"L1·L2 measured verification · GitOps export"| NARWHAL`} />
