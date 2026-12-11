---
title: Performance & Operations
description: Memory-pressure, battery and thermal guardrails with pre-start resource gates, recommended model sizes by memory, the health panel and support bundles, cluster repair and quality gates.
project: KubeMetal
path: kubemetal/operations
order: 1804
lastModified: 2026-12-11
---

# Performance & Operations

> Based on KubeMetal v0.3.8 (released 2026-12-07) · checked 2026-12-11

The K8s VM and host MLX work share Apple Silicon unified memory, so operating KubeMetal centers on guardrails: "don't start new work when resources are already in a bad state, and pause training that is already running".

## Recommended Model Size by Memory

These are the bands used by the Model Hub guide card (search presets for `mlx-community` 4-bit instruct models).

| Host memory | Recommended size | App-recommended VM size |
|---|---|---|
| 16GB class | 1–4B class | 4GB / 2 CPU |
| 32–48GB | 7–14B class | 8GB / 4 CPU |
| 64GB or more | 32B class or above | 12GB / 6 CPU |

Memory given to the VM is memory host MLX can no longer use. Compute runs outside the VM, so there is no reason to grow the VM beyond the derived size.

## Training Guardrails

A watch loop is attached to the training process and pauses it (SIGSTOP) automatically when conditions match. Serving is never paused automatically, so when both run, serving structurally takes priority.

| Signal | Measured via (no sudo) | Action |
|---|---|---|
| Memory pressure | `sysctl kern.memorystatus_vm_pressure_level` | Always pause at `critical`; at `warn`, pause until a manual resume |
| On battery | `pmset -g batt` | Opt-in — pause on battery when enabled |
| Thermal | `NSProcessInfo.thermalState` | Opt-in — pause at `serious` or above (`fair` is common under load and excluded) |
| Sleep prevention | `caffeinate -dims -w <PID>` | Held while the training process lives |

GPU utilization comes from a sudo-free `ioreg -c IOAccelerator` parse instead of `powermetrics`. An unreadable GPU value is shown as unavailable, not as 0. The guardrail card's recent history shows pause, resume and wake events with correlation IDs and keeps only the latest 50 in app-process memory.

## Pre-Start Resource Gates

When things are already in a bad state, new work is not started at all.

- **Starting a fine-tune or serving**: refused when memory pressure is `critical` or could not be measured (`unknown`) — a measurement failure fails closed. With thermal pause enabled, `serious`/`critical` is refused too.
- **oMLX model load**: in addition, refused when the estimated model memory exceeds 90% of the Metal wired limit (`iogpu.wired_limit_mb`); a warning is added while training is active.

The Metal wired limit is read only. When runtime logs show a limit conflict the app reports it as a diagnosis, but KubeMetal never changes this privileged sysctl automatically.

## Status and Diagnostics

- **Health panel (Dashboard)**: shows the status of each component and marks values as stale when a refresh fails. Unmeasured or not-ready components are not reported as healthy.
- **Support bundle**: generated from the health panel, with secrets redacted, a file manifest and a capture of host capabilities. Verify offline with `make verify-support-bundle BUNDLE=<dir>`.
- **Leftover MLX processes**: training or serving processes left after the app exits are listed and can be terminated one at a time after re-verification. MLflow runs of stopped trainings are marked as killed.
- **GPU benchmark**: measures matrix-multiply throughput and refuses to run while training or serving uses the GPU. Results can be copied or exported as JSON.
- **Storage I/O measurement**: `make -s storage-benchmark STORAGE_BENCH_ARGS='--directory /tmp --size-mib 1'` — a standalone, stdlib-only CLI.

## Cluster Operations

```bash
make status                 # cluster and pod status summary
make cluster-repair         # fix kubeconfig when a changed stored K3s API port causes a crash loop
make sim-gpu-up GPUS=2      # advertise a fake nvidia.com/gpu on the app's own K3s node (1..8)
make sim-gpu-verify         # check request 1 → Running, N+1 → Pending
make sim-gpu-down
```

The simulated GPU is for scheduling tests only. It allocates no real GPU, runs no compute in the cluster, and is allowed only on the managed Colima context.

What to know about stored data:

- Since v0.3.5 SeaweedFS keeps its data on a persistent volume (50Gi request). Data uploaded under earlier versions is not carried over; re-run provisioning to apply it.
- MLflow keeps artifacts in SeaweedFS (`s3://mlflow/`), but its backend store is sqlite on the pod's `emptyDir`. Operate on the assumption that experiment and run metadata do not survive the pod being recreated.

## Quality Gates

`make help` is the entry point. The completion gates are:

```bash
make verify              # test + lint (rustfmt, clippy, tsc, DESIGN token lint, IPC type check) + license-check + web build
make verify-airgap       # offline boot probe (imagePullPolicy: Never)
make verify-airgap-sbom  # verify sha256 and digest locks of the air-gap bundle SBOMs (offline)
make vuln-check          # HIGH/CRITICAL vulnerability scan of bundled dependencies
make supply-chain-check  # Rust dependency advisories and source policy
```

A release publishes a single `.dmg` as the app download, the license notices and SBOMs as separate assets, and `release-manifest.json` with the sha256 of every asset. License policy and HIGH/CRITICAL vulnerabilities gate the release.

## Troubleshooting

When in doubt about what the app shows, check directly from the CLI.

```bash
source scripts/colima-profile.sh
colima --profile "$KUBEMETAL_COLIMA_PROFILE" status --json
kubectl --context "$COLIMA_CONTEXT" get pods -n default
```

- Port forwards die with their parent process. If access drops suddenly, first check that the process owning the forward is alive.
- If serving a recent model fails with "Model type … not supported", the MLX environment may have been built on the old system Python 3.9. Use "Rebuild environment" on the environment card — it is refused while training or serving runs, replaces the environment only after the new one is verified, and keeps the previous one as a backup. If the app closed mid-rebuild, the next setup or rebuild restores the previous environment.

Related: [Architecture](/oss/en/kubemetal/architecture) · [MLOps Pipelines](/oss/en/kubemetal/mlops) · [Usage](/oss/en/kubemetal/usage)
