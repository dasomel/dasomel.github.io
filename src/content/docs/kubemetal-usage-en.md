---
title: "Usage"
description: "How to run KubeMetal, what the eight tabs and the MLX Studio and kagent sub-tabs do, the model-to-serving workflow, and measured performance"
project: "KubeMetal"
path: kubemetal/usage
order: 1805
lastModified: 2026-12-28
---

# Usage

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

## Requirements

- macOS 14+ (Apple Silicon)
- Homebrew
- colima, kubectl — `brew install colima kubectl`
- Python 3.11 or later for the MLX environment
- syft — only for building air-gap bundles (building one also needs `kubectl`)
- For source builds: Node 22+ / pnpm, Rust (rustup)

Apple Silicon only. There is no MLX compute path on Intel Macs. For installation, see [App Setup & Installation](/oss/en/kubemetal/getting-started).

## App Layout — 8 Tabs

| Tab | Role |
|----|------|
| **Dashboard** | Real-time RAM/CPU monitoring, start/stop of the dedicated-profile Colima (vz) K8s cluster, MLOps stack provisioning, port-forward control, deploy-target card (external cluster preflight), component health panel (ready, pending, warning, failed, stopped or unknown with the cause, including a saved external deploy target) and support bundles |
| **kagent Ops** | Cluster AIOps — Diagnostics (kubectl) / Specialized model architecture / Agent management / MLOps E2E loop sub-tabs. Toggle the security, promql, observability and rca agents, connect the kagent UI (8090). The default integration path for external clusters (L1) |
| **Pipeline** | Stage cards from cluster startup → provisioning → model download → fine-tuning → MLflow registration → serving, plus the Orchestration card (Prefect server and runner, fine-tune run, lm-eval evaluation) |
| **Model Hub** | Recommended-size guide by memory, Hugging Face search → staged download (resumable) → SeaweedFS S3 upload → MLflow Model Registry registration, staged-download list (remove one attempt after confirmation), local model list |
| **MLX Studio** | Four sub-tabs — Environment / Runtime / Training / Serving & Chat (table below) |
| **Data** | Ingestion DAG (web·RSS / file / HF → chunking → LanceDB → SeaweedFS S3 backup), RAG search (dense, lexical, hybrid, exact, auto), DVC dataset version management |
| **Access Console** | Credential-free one-click access to provisioned services such as MLflow / SeaweedFS Filer, health status lookup, S3 API URL and credentials |
| **Air-Gap** | Download and offline install of an offline bundle (images, charts, binaries) for air-gapped networks, asset version verification |

### MLX Studio Sub-tabs

| Sub-tab | Cards |
|---|---|
| **Environment** | MLX environment install/rebuild (Python version check), GPU benchmark (shows the chip, GPU cores, macOS, MLX version and device it was measured on), inference runtime readiness, leftover MLX processes, CuMetal (experimental) detection, guided setup and smoke test |
| **Runtime** | oMLX local AI runtime (start/stop, model pool), K3s bridge, ops (preflight, cache), benchmark |
| **Training** | LoRA fine-tuning (dataset check, sample dataset, live progress/loss, checkpoint resume), guardrails, adapter staging |
| **Serving & Chat** | `mlx_lm.server` / mlx-vlm serving start/stop, revert from the recent start history, unresponsive-server notice, chat playground (request timeouts) |

Until the MLX environment is installed, the training and serving cards are shown as locked previews.

### Common Screen Elements

- **Header**: host memory use (used/total GB and percentage), GPU utilization when it can be read, a `VM: vz + virtiofs` badge, and a Korean/English toggle.
- **Sidebar**: next to the tab list, the chip name, CPU core count, GPU core count (when read) and memory. The hardware spec is read once per app run.
- **Status summary strip (Dashboard)**: appears with the label "All Stacks Ready" once the cluster, stack and integration are ready, and shows four dots for Cluster / Stack / Integration / Forwarding.

## How to Run

### 1. Launch the app

Open the app if you installed the release `.dmg`; from source, run `pnpm tauri dev` (or `make dev`).

### 2. Start the cluster

Pressing **Start Apple vz-based K8s** on the **Dashboard** runs the following with CPU/memory derived from detected host RAM.

```bash
colima --profile kubemetal start --cpu <N> --memory <M> --vm-type=vz \
  --mount-type=virtiofs --kubernetes --k3s-listen-port 36443
```

colima is not re-entrant — lifecycle operations run one at a time, and a second cluster change while one is in progress is rejected. Do not grow the VM beyond the derived profile.

### 3. Provision the MLOps stack

Pressing **Deploy MLOps Stack** confirms the target context, namespace and risk, then applies the MLflow / SeaweedFS (+ credential Secret) / Prefect / mac-gpu-bridge / NetworkPolicy manifests to the cluster.

### 4. Port forwarding

Pressing **Start Port Forwarding** makes the following addresses reachable. If a preferred port is already taken, the app moves to a free port within its range and shows the actual address.

- MLflow: `http://127.0.0.1:5001`
- SeaweedFS S3 API: `http://127.0.0.1:8333` (not for browsers — check its URL and credentials in the Access Console)
- SeaweedFS Filer UI: `http://127.0.0.1:8888`
- Prefect: `http://127.0.0.1:4200`

Port forwards die with their parent process. If access drops suddenly, first check that the process owning the forward is still alive.

### 5. Install the MLX environment

In **MLX Studio → Environment**, install the host venv (`~/.kubemetal/venv`). It uses the newest installed Python at 3.11 or above.

### 6. Model download → fine-tuning → serving

Download a model in **Model Hub**, fine-tune in **MLX Studio → Training**, and serve in **Serving & Chat**. Fine-tune output must pass staging and manifest verification before it is promoted to `~/.kubemetal/adapters/<name>` and becomes selectable for serving. Track the overall flow in the **Pipeline** tab and service access in the **Access Console** tab.

<Mermaid chart={`flowchart LR
  HF["Hugging Face<br/>model search"] --> DL["Staged download<br/>(resumable)"]
  DL --> UP["SeaweedFS S3<br/>upload"]
  UP --> REG["MLflow<br/>Model Registry"]
  DL --> FT["MLX LoRA<br/>fine-tuning (host)"]
  FT --> STG["Adapter staging<br/>verify → promote"]
  FT --> LOG["MLflow<br/>experiment log"]
  STG --> SRV["mlx_lm.server<br/>serving :8080"]

  style HF fill:#f9fafb,stroke:#d1d5db,color:#111
  style DL fill:#eff6ff,stroke:#2563eb,color:#111
  style UP fill:#f0fdf4,stroke:#059669,color:#111
  style REG fill:#f0fdf4,stroke:#059669,color:#111
  style FT fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#111
  style STG fill:#eff6ff,stroke:#2563eb,color:#111
  style LOG fill:#f0fdf4,stroke:#059669,color:#111
  style SRV fill:#eff6ff,stroke:#2563eb,color:#111
`} />

Step-by-step details are in [MLOps Pipelines](/oss/en/kubemetal/mlops).

After moving to v0.3.9, test again any fine-tuned adapter you served with `mlx_lm.server` and re-run evaluations recorded earlier. Air-gap bundles made with earlier versions are refused and have to be rebuilt.

## Measured Performance (reference)

Measured on an Apple M4 Pro / 64GB via the packaged app on 2026-07-27–28 (as recorded in the README). Results vary by model, prompt and hardware. Vision training later moved to `mlx_vlm.train` (mlx-vlm 0.8.1 or later) in v0.3.6, so the training numbers below record the earlier path.

| Item | Measured value | Condition |
|------|--------|------|
| VLM serving throughput | 196–198 tok/s (server-reported) | Qwen2-VL-2B-Instruct-4bit, mlx-vlm 0.6.7, OCR request with an image |
| VLM serving TTFT | 442–767 ms | Same as above |
| LoRA fine-tuning (including vision stack) | 674.5M trainable params (30.5%), peak memory 8.7GB | Qwen2-VL-2B bf16, `--train-vision` |
| K8s VM overhead | Auto-derived from host RAM (64GB host → VM 12GB/6 CPU) | Compute runs on the host, outside the VM |

## Command-Line Gates

`make help` is the entry point and the recipes are canonical. Two gates are worth knowing by name.

```bash
make verify          # test + lint (rustfmt, clippy, tsc, design lint, IPC type check, manifest cross-reference check) + license policy + web build
make verify-airgap   # offline boot probe
```

## Build / Packaging

```bash
make app           # .app bundle only (auto-signed if a codesigning identity is in the keychain)
pnpm tauri build   # produces .app / .dmg bundles
```

Output:

- `src-tauri/target/release/bundle/macos/KubeMetal.app`
- a `.dmg` under `src-tauri/target/release/bundle/dmg/`

GitHub releases publish `KubeMetal-<tag>-aarch64.dmg` (ad-hoc signed, not notarized). A packaged app that reaches a LAN cluster needs a stable code-signing identity — see [External Cluster Integration](/oss/en/kubemetal/integration) for why.

## Troubleshooting

When you doubt the state the app shows, check directly via the CLI.

```bash
source scripts/colima-profile.sh
colima --profile "$KUBEMETAL_COLIMA_PROFILE" status --json
kubectl --context "$COLIMA_CONTEXT" get pods -n default

# external cluster
kubectl --context <context> get pods -n kubemetal
```

Related: [Architecture](/oss/en/kubemetal/architecture) · [External Cluster Integration](/oss/en/kubemetal/integration) · [Performance & Operations](/oss/en/kubemetal/operations) · [Local Inference Runtime](/oss/en/kubemetal/local-inference) · [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference)
