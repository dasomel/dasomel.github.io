---
title: System Architecture
description: How the Tauri v2 Rust backend splits work between the Colima K3s control plane and native MLX compute on the macOS host — execution zones, ports, bridge, state directories and security boundaries.
project: KubeMetal
path: kubemetal/architecture
order: 1801
lastModified: 2026-12-28
---

# System Architecture

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

KubeMetal's architecture ties the desktop UI, macOS host compute and a K3s control plane on Colima into one app. The key is the division of roles: **Kubernetes owns platform services and lifecycle, the macOS host owns Apple Silicon compute**.

<Mermaid chart={`flowchart TB
  UI["KubeMetal Desktop UI<br/>React 19 · Tailwind CSS 4 · Vite"]
  UI -->|"Tauri v2 IPC"| RS["Rust backend<br/>drives colima · kubectl · helm CLIs<br/>sysinfo · guardrails · port management"]
  RS -->|"colima --profile kubemetal"| VM["Colima VM (vz + virtiofs)<br/>K3s · context colima-kubemetal"]
  VM --> STACK["MLflow · SeaweedFS · Prefect<br/>mac-gpu-service (ExternalName)"]
  RS -->|"spawns host processes"| HOST["macOS host compute<br/>~/.kubemetal/venv<br/>mlx-lm · mlx-vlm · oMLX"]
  HOST -.->|"experiment logs · artifacts"| STACK
  STACK -.->|"bridge → 127.0.0.1 runtime"| HOST`} />

## Execution Zones

| Zone | What runs there | Notes |
|---|---|---|
| Desktop UI | React 19 + TypeScript, Tailwind CSS 4 | Eight tabs, Korean/English UI |
| Rust backend | Tauri v2 commands (IPC) | Runs `colima`, `kubectl` and `helm` as external commands and checks results by measurement |
| K3s control plane | MLflow, SeaweedFS (S3 + Filer), Prefect server, `mac-gpu-service` | The manifest list's single source is `scripts/k8s/kustomization.yaml` |
| macOS host | MLX training (`mlx_lm`, `mlx_vlm.train`), serving (`mlx_lm.server`, oMLX), Prefect flow runner, RAG indexing | All GPU work runs outside the VM |

v0.3.9 adds these rules to the host execution path.

- Serving an adapter with mlx-lm goes through `scripts/mlx/serve_mlx_lm.py`, which refuses to serve if it cannot show that the adapter is applied.
- Evaluation passes the model, adapter and PID of the mlx-lm server the app started, and the runner checks before and after that it is the same server. If it cannot, the run fails and nothing is recorded in MLflow. oMLX, mlx-vlm and servers started outside the app cannot be evaluated this way.
- A fine-tuning run is judged finished only when its whole process group is gone.

The cluster VM is sized from detected host RAM. The app's recommendation is 64GB or more → 12GB/6 CPU, 32GB or more → 8GB/4 CPU, below that → 4GB/2 CPU, and the backend clamps again to a per-RAM-band ceiling (4/8/12GB) and the host's core count.

## Dedicated Colima Profile

The managed VM runs in the `kubemetal` profile, and the VM/Kubernetes context is `colima-kubemetal`. The single source for the profile definition is `scripts/colima-profile.txt`, read by Rust, the Makefile and scripts alike. `KUBEMETAL_COLIMA_PROFILE` can override it, but `default`, `colima` and names starting with `colima-` are rejected explicitly.

- New VMs pin the K3s API port to **36443** (`scripts/colima-k3s-port.txt`). A cluster that crash-loops after a stored port change is fixed with `make cluster-repair`.
- An existing `default` VM is neither migrated nor managed. If both VMs run, their RAM allocations add up.
- A saved deploy target whose context is `colima` is now treated as **a different, external cluster** and follows the L1 agent-only rules.

## Port Map

Host ports are owned by `services/ports.rs` as the single source; when a preferred port is taken, the app moves to a free port within the range.

| Target | Preferred | Range | Kind |
|---|---|---|---|
| MLflow | 5001 | 5001–5010 | port-forward (`svc/mlflow` 5000) |
| SeaweedFS S3 API | 8333 | 8333–8343 | port-forward |
| SeaweedFS Filer UI | 8888 | 8888–8898 | port-forward |
| Prefect | 4200 | 4200–4210 | port-forward |
| kagent UI | 8090 | 8090–8099 | port-forward (`kagent` ns) |
| Model serving (`mlx_lm.server`) | 8080 | 8080–8099 | host process |
| oMLX runtime | 8000 (default) | — | host process, always `127.0.0.1` |

## Pod → Host Path (Bridge)

When a workload in K3s calls the host model, it goes through `mac-gpu-service` (ExternalName → `host.lima.internal`). Since v0.3.0 a TCP relay started by the app connects a bridge port on loopback (colima) or on the deploy target's verified bridge address to `127.0.0.1:<runtime-port>`, so the inference runtime stays bound to loopback.

<Mermaid chart={`flowchart LR
  POD["K3s workload"] --> SVC["mac-gpu-service<br/>ExternalName"]
  SVC --> RELAY["KubeMetal TCP relay<br/>loopback or verified address:bridge port"]
  RELAY --> RT["127.0.0.1:runtime port<br/>oMLX / mlx_lm.server"]`} />

- The relay is byte-transparent, so HTTP/SSE streaming passes through unchanged.
- Binding to `0.0.0.0` or a public address is rejected. For external clusters only an address verified reachable by preflight is used.

## State Directories

Host-side state lives under `~/.kubemetal/`.

| Path | Purpose |
|---|---|
| `~/.kubemetal/venv` | MLX Python virtualenv (built with Python 3.11 or later) |
| `~/.kubemetal/models` | Promoted local models (also the default oMLX model directory) |
| `~/.kubemetal/model-downloads/` | Per-attempt download staging |
| `~/.kubemetal/adapter-staging/<attempt_id>/out/` | Fine-tune output staging |
| `~/.kubemetal/adapters/<name>` | Adapters promoted after verification |
| `~/.kubemetal/datasets` | Training datasets (sample at `datasets/smoke`) |
| `~/.kubemetal/serving-config-history.json` | Serving start history (up to 20 entries, used for revert) |

## Security Boundaries

- **Cluster pods**: MLflow, SeaweedFS and Prefect run as non-root with a read-only root filesystem and all capabilities dropped, under a default-deny NetworkPolicy (ADR-0003, the OpenForge `standard` profile scoped to the K3s node). The one exception is Prefect's `volume-permissions` init container, which runs as root (`CHOWN`, `FOWNER`, `DAC_OVERRIDE`) to migrate the ownership of an existing PVC.
- **Host processes**: MLX training and inference are not pods, so Kubernetes RBAC/PSA does not apply. The Rust backend's external-command path resolution and execution limits cover this boundary.
- **Inference runtime**: oMLX is always started on `127.0.0.1`, and the app stops only processes it started in the current session and whose PID it owns. API keys stay in UI memory and never go into process arguments or logs.
- **Cluster-change confirmation**: before provisioning, stopping the cluster or installing kagent, the app shows the resolved context, namespace and risk and asks for explicit confirmation; a second cluster change while one is running is rejected.

## Design Records

Design decisions are tracked in the repository's decision registry (D1…) and ADRs: Tauri desktop architecture (0001), OpenForge audit exceptions (0002), K8s security baseline (0003) and Rust dependency supply-chain policy (0004).

Related: [Overview](/oss/en/kubemetal/overview) · [MLOps Pipelines](/oss/en/kubemetal/mlops) · [External Cluster Integration](/oss/en/kubemetal/integration)
