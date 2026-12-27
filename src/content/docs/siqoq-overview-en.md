---
title: Siqoq Overview
description: Goals and current implementation boundary of simulation-to-edge Physical AI infrastructure.
project: Siqoq
path: siqoq/overview
order: 1700
lastModified: 2026-12-28
---

# Siqoq Overview

> Based on Siqoq main 6edac62 (2026-12-21) · checked 2026-12-28

Siqoq does not replace model-training frameworks, robot SDKs, ROS 2, or Kubernetes. It connects them where useful while stabilizing contracts between simulation and real edge runtimes. The README labels the current state "Early bootstrap / architecture validation"; the package version is `0.1.0.dev0` and there are no release tags.

## Problems being addressed

- simulated and real cameras creating different downstream APIs
- accelerator choices leaking into application logic
- policy or agent code calling hardware actuators without an explicit safety boundary
- inability to trace the complete perception-to-action loop

## Implemented versus planned

Many items that the 2026-09 docs listed as "next validation" or "planned" have since landed as mock/fixture-level code with tests. No path has yet been verified on real devices, brokers, or clusters.

| State | Scope |
|---|---|
| Implemented and backed by tests | Python package and CLI, `SemanticEvent` schema v1, generated/fixture/recorded-video sensors, mock/fixture LiDAR, depth, and IMU sensors, deterministic scenario runner and 7-entry catalog, mock policy, safety gate, actuator, and GPIO, capability discovery, workload spec, placement, fleet inventory and result aggregation, local/cloud routing (cloud is a mock), skill catalog, decision trace, optional OpenTelemetry, read-only local web dashboard, amd64/arm64 container builds |
| Code exists, not verified in a real environment | `UsbWebcamFrameSensor` (real USB device), `OnnxCvInferenceAdapter` (model output parsing not implemented), `NatsTransport`/`MqttTransport` (real brokers), running the arm64 image on real hardware |
| Planned or evaluation documents only | Isaac Sim/Gazebo, Jetson/TensorRT, ROS 2 bridge, MCU and real GPIO, K3s/Kubernetes and GitOps, execution sandbox (smolvm), digital twin, LeRobot and MCP bridge, Windows support |

The last change under `src/siqoq/` is from 2026-09-29; later commits cover docs, agent instructions, dev tool version floors, and research evidence collection. The repository's `docs/IMPLEMENTATION-STATUS.md` records the implemented scope against the code; it was refreshed on 2026-12-11 against `ce73e0a`.

## Position on the maturity tiers

<Mermaid chart={`flowchart LR
  S0["S0 Laptop / generated, recorded"] --> S1["S1 Laptop / real USB sensor"]
  S0 --> S2["S2 Simulation / deterministic scenarios"]
  S1 --> S3["S3 Edge / Jetson, ARM, x86"]
  S2 --> S3
  S3 --> S4["S4 Physical action"]
  S4 --> S5["S5 Fleet / GitOps"]`} />

| Tier | Current state |
|---|---|
| S0 | Backed by tests (`siqoq demo`, generated/fixture input) |
| S1 | USB webcam adapter code only, no real-device evidence |
| S2 | Backed by tests (the scenario catalog runs in CI's `pytest`) |
| S3 | arm64 image only build-verified under QEMU; Jetson profile is an evaluation document |
| S4 | Only a mock actuator and mock GPIO; real GPIO/LiDAR are `NotImplementedError` stubs |
| S5 | Only a single-process fleet model; no real multi-node or GitOps |

## Evaluation documents

`docs/evaluations/` holds evaluations written to scope work before implementing it: Isaac Sim, Gazebo, ROS 2 bridge, TensorRT, Jetson deployment profile, K3s/Kubernetes, LeRobot, MCP bridge, Windows support, digital-twin validation, a smolvm-based execution sandbox (Phase A), the sim-to-edge skill re-verification, and a replay record of the hardware-free sim-to-edge workflow. The smolvm evaluation confirms that the current code has no dynamic code-execution path and records the conclusion that a sandbox would be new infrastructure introduced ahead of a feature that does not exist yet.

The documentation describes the target architecture without presenting planned work as executable behavior.

## Documents

| Document | Content |
|---|---|
| [Architecture](/oss/en/siqoq/architecture) | Contracts and layers, scenario and fleet models, deployment modes |
| [Development and Verification](/oss/en/siqoq/development) | Install, Makefile, CI, regression gate, research evidence |
| [CLI Reference](/oss/en/siqoq/cli) | Commands, options, input file formats, running in a container |
| [Adapters and Python API](/oss/en/siqoq/adapters) | Sensor, inference, transport, action, and telemetry classes |
| [Local Web Dashboard](/oss/en/siqoq/dashboard) | Screens, API, and security boundary of `ui serve` |
