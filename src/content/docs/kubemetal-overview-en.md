---
title: KubeMetal Overview
description: An Apple Silicon-only hybrid MLOps desktop app — how it separates the Kubernetes control plane from native macOS MLX compute in one app, and what it covers today.
project: KubeMetal
path: kubemetal/overview
order: 1800
lastModified: 2026-12-28
---

# KubeMetal Overview

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

**KubeMetal** is a hybrid MLOps desktop application for Apple Silicon Macs only. It brings a standard Kubernetes control plane and native MLX compute on the macOS host together in a single Tauri v2 (Rust) + React/TypeScript app.

## Core Concept — Control / Compute Separation

KubeMetal physically separates control and compute.

- **Control plane**: MLflow, SeaweedFS and Prefect run as pods in a lightweight K3s cluster on Colima (`vz` + `virtiofs`).
- **Compute**: MLX fine-tuning and model serving run as **macOS host processes** spawned directly by the Tauri/Rust backend.

MLX is a native Apple Silicon/macOS runtime, and KubeMetal does not assume Metal GPU access from a K8s pod inside a Linux VM. Kubernetes therefore handles experiment tracking, artifact storage and orchestration, while GPU-bound computation runs on the host, outside the VM.

## Compute Backend Direction

In the v0.3 line, the project documents a move toward an explicit `ComputeBackend` contract instead of assuming every AI workload goes through one runtime.

| Backend | Role | Status |
|---|---|---|
| `host-mlx` | Native macOS MLX fine-tuning / serving | **Default / verified** |
| `host-cumetal` | CUDA-compatibility experiments on Apple Silicon | Experimental |
| `krunkit-container` | Colima krunkit GPU-container path | Experimental — K3s scheduling unverified |
| `remote-kubernetes` | Remote NVIDIA/NPU accelerator cluster | Extension path |

GPU access from a VM or container does not by itself mean K3s can discover, allocate, schedule or isolate that GPU as a resource, so DRA/Kueue integration is deferred until a real schedulable accelerator resource has been demonstrated.

## App Layout

The app has eight tabs — Dashboard, kagent Ops, Pipeline, Model Hub, MLX Studio, Data, Access Console and Air-Gap. MLX Studio is further split into Environment / Runtime / Training / Serving & Chat sub-tabs. The [Usage](/oss/en/kubemetal/usage) page describes each tab.

## What Changed Since v0.2.0 (Summary)

- **Dedicated Colima profile**: the managed VM runs in a `kubemetal` profile (context `colima-kubemetal`), and new VMs pin the K3s API port to 36443. An existing `default` VM is left untouched.
- **Local inference runtime**: oMLX is the preferred runtime with `mlx_lm.server` as the fallback. A private bridge lets K3s pods call the loopback-only runtime, plus a benchmark panel and KV-cache inspection.
- **Verified training output**: fine-tune output becomes an adapter only after staging → sha256 manifest verification → exclusive promotion, and mlx-lm runs can resume from a checkpoint.
- **Host resource gates**: starting a model load, a fine-tune or serving can be refused based on memory pressure and thermal state.
- **Operational visibility**: a dashboard health panel, support bundles with secrets redacted, detection of leftover MLX processes, and a GPU benchmark.
- **Security and supply chain**: cluster pods run as non-root with a read-only root filesystem and a default-deny NetworkPolicy (only Prefect's volume-permission init container runs as root); releases and air-gap bundles carry SBOMs and digest locks.
- **Distribution**: release assets are a single `.dmg` plus license notices, SBOMs and `release-manifest.json`. The app is ad-hoc signed and not notarized.

## What Changed in v0.3.9 (Summary)

- **Accurate serving and evaluation**: serving fails if a fine-tuned adapter cannot be shown to be applied, and evaluation from the app runs only against exactly the model and adapter served by the mlx-lm server the app started.
- **Serving operations**: a history of the last 20 server starts with confirmed revert (oMLX included), a notice when a server stops answering, and request timeouts in the playground.
- **Status display**: the dashboard health summary shows six states per component, with causes.
- **Air-gap**: install applies only the rendered KubeMetal stack and refuses bundles from earlier versions.

If you are updating from an earlier version, first read "After Updating to v0.3.9" in [Performance & Operations](/oss/en/kubemetal/operations).

## Relationship to External Clusters

The stack's home is the app's own K3s. An existing cluster is, by default, attached only as an observation/diagnostics target with the kagent agent installed (L1). There is also a diagnosis-only path through a single read-only ServiceAccount (L0) and an opt-in path that deploys the whole MLOps stack (L2). See [External Cluster Integration](/oss/en/kubemetal/integration).

Related: [System Architecture](/oss/en/kubemetal/architecture) · [App Setup & Installation](/oss/en/kubemetal/getting-started) · [MLOps Pipelines](/oss/en/kubemetal/mlops) · [Performance & Operations](/oss/en/kubemetal/operations) · [Local Inference Runtime](/oss/en/kubemetal/local-inference) · [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference)
