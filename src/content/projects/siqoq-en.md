---
title: "Siqoq"
description: "A Physical AI infrastructure experiment that preserves semantic event and action contracts from simulation to edge hardware"
github: "https://github.com/dasomel/siqoq"
tags: ["Physical AI", "Edge AI", "Simulation", "ONNX Runtime", "Robotics", "OpenTelemetry"]
order: 12
type: "own"
featured: true
problem: "Perception-to-action workflows become difficult to reuse and verify when simulators, laptops, sensors, and actuators expose unrelated APIs and runtime assumptions"
solution: "Separate sensor, inference, transport, policy, and action implementations behind adapters while keeping semantic event and action contracts stable"
---

> Based on Siqoq main 6edac62 (2026-12-21) · checked 2026-12-23

## Project Overview

**Siqoq** is an open-source infrastructure and playground for experimenting with Physical AI without requiring physical hardware. Started on 2026-08-25, it is an early-stage project whose README still labels its current state as **"Early bootstrap / architecture validation."** The package version is `0.1.0.dev0` and there are no release tags yet.

Physical AI development often becomes hardware-dependent too early, assuming cameras, edge GPUs, and robots from the start. Siqoq intentionally reverses that order:

1. Start on a laptop with simulation, recorded media, and virtual sensors.
2. Keep interfaces stable between simulated and physical sensors.
3. Run AI workloads as portable services/containers.
4. Move the same workloads to edge devices such as Jetson, ARM, or x86.
5. Observe the full perception → reasoning → action loop.
6. Add physical actuation only after the software path is validated.

This direction is inspired by the Microsoft Physical AI Toolchain's T0–T5 graduated adoption path, and Siqoq keeps a smaller, vendor-neutral scope with its own `S0`–`S5` maturity tier names (see [Maturity Tiers](https://github.com/dasomel/siqoq/blob/main/docs/maturity-tiers.md)).

## What Changed Since 2026-09

Since the last docs update (2026-09-14), 78 commits have landed on main. They fall into three periods.

| Period | Main changes |
|---|---|
| 2026-09-17 to 09-23 | Versioned semantic event schema and transport abstraction, recorded-video/USB-webcam sensors, ONNX Runtime inference adapter, scenario runner and catalog, mock actuator and GPIO, mock LiDAR/depth/IMU sensors, capability discovery, ARM64 container, workload spec, fleet inventory and placement, local/cloud routing, skill catalog, decision trace, local web dashboard |
| 2026-09-28 to 09-29 | Dashboard `/guide` page and ko/en switch, `/api/snapshot` made write-free, fix for a device-handle leak when re-opening the webcam, bilingual foundation docs (vision, landscape, research notes) |
| 2026-10 to 12 | Agent instructions restructured around `AGENTS.md`, re-verification record for the sim-to-edge Agent Skill, OpenForge research evidence recorder/validator scripts, a weekly GitHub Actions evidence backfill, implementation-status/maturity/spec docs checked against the code, and higher dev tool version floors |

The last change under `src/siqoq/` is from 2026-09-29 (#80); later commits cover docs, agent instructions, and research evidence collection.

## Core Loop

<Mermaid chart={`flowchart LR
  S["Simulation or Sensor"] --> P["Perception Runtime"]
  P --> E["Semantic Events"]
  E --> R["Policy / Agent"]
  R --> G["Safety Gate"]
  G --> A["Action Adapter"]
  A --> W["Physical or Simulated World"]
  W -.->|feedback| S`} />

The semantic event and action contracts are the stable center of the architecture; sensors, transports, inference engines, and hardware drivers remain replaceable adapters behind them.

### Sensor layer

- `GeneratedSensorAdapter` (synthetic) and `FixtureSensorAdapter` (JSONL fixtures) emit semantic events directly and feed the scenario runner (`src/siqoq/sensors.py`).
- At the frame level there are `RecordedVideoFileSensor`, `MockWebcamFrameSensor`, and the OpenCV `VideoCapture`-based `UsbWebcamFrameSensor` (`src/siqoq/video_sensors.py`). The USB webcam needs the `vision` extra and is not run against a real device in CI.
- LiDAR, depth, and IMU have mock and fixture adapters; `RealLidarSensor` is a contract stub that raises `NotImplementedError` (`src/siqoq/spatial_sensors.py`). There is no CSI camera adapter yet.

### Inference layer

Under the `InferenceAdapter` protocol there are `MockInferenceAdapter` and `OnnxCvInferenceAdapter` (OpenCV resize plus an ONNX Runtime session) (`src/siqoq/inference.py`). Model output parsing in the ONNX adapter is a deliberately empty extension point that currently returns no detections; model-specific parsing is meant to be added in a subclass. TensorRT exists only as an evaluation document. The base install has zero dependencies (`pyproject.toml`), with vision/transport/observability as optional extras.

### Semantic event layer

Raw frames are not exposed as the API; they are normalized into events such as `object.detected` (`src/siqoq/events.py`). `SemanticEvent` uses `SCHEMA_VERSION = 1`; required fields are `type`, `source`, `object`, `confidence`, `timestamp`, and `schema_version`, and optional fields are `correlation_id` and `metadata`. A convention of setting `metadata["provenance"]` to `simulated`/`recorded`/`physical` marks where an event came from.

The default transports are `InMemoryTransport`, `StdoutTransport`, and `FileTransport`; with the `transport` extra, `NatsTransport` (async) and `MqttTransport` are available (`src/siqoq/transport.py`). Both only wrap a client the caller has already connected; broker connection/reconnect policy and broker infrastructure are not in the repository. The CLI `demo` uses the stdout transport.

### Policy / action layer

So reasoning components never directly control hardware, every action passes through the policy, the safety gate, and an explicit adapter. `policy.decide()` is a pure function of the event type, and the resulting `MockAction` always has `mock` set to `True` (Action Contract v0). `MockActuatorAdapter` is the only actuator implementation, and `RealGpioAdapter` is a stub that raises `NotImplementedError` (`src/siqoq/policy.py`, `src/siqoq/actuation.py`, `src/siqoq/gpio.py`). ROS 2, MCU, and real robot integration are at the contract-document and evaluation stage.

### Observability

`src/siqoq/telemetry.py` provides optional OpenTelemetry spans and counters and falls back to no-ops without the extra. The GPU gauge only checks whether `nvidia-smi` is on PATH; real utilization parsing is left as follow-up work. `src/siqoq/trace.py` builds a decision trace that links an event and an action result by `correlation_id`, leaving out the event `metadata` by default (redaction).

## Fleet / Workload Layer (single-process, hardware-free)

<Mermaid chart={`flowchart TB
  WL["Workload Spec"] --> PL["Placement Check"]
  CAP["Capability Discovery"] --> PL
  PL --> FI["Fleet Inventory"]
  FI --> FO["Fleet Observe"]
  FO --> UI["Read-only Web Dashboard"]`} />

This layer validates fleet concepts without Kubernetes/K3s:

- `src/siqoq/capabilities.py` — `RuntimeCapabilities`: OS/arch plus booleans for installed extras and whether `nvidia-smi` exists
- `src/siqoq/workload.py` — a JSON workload spec naming a scenario config and required capabilities, plus validation
- `src/siqoq/placement.py` — eligible/rejected decisions comparing each node's capabilities with the requirements
- `src/siqoq/fleet.py` — JSONL fleet inventory queries and aggregation of per-node scenario results
- `src/siqoq/routing.py` — `local`/`cloud`/`auto` routing; the cloud adapter is a mock with no network access
- `src/siqoq/skills.py` — a catalog linking event types to skill names; it currently has one entry, `object-detection`
- `src/siqoq/ui.py` — a read-only local web dashboard served via `siqoq ui serve`

All of this runs in a single process at a **model/simulation level** and does not prove real GitOps deployment or multi-node fleet operation.

### Local web dashboard

`siqoq ui serve` uses only the standard-library `http.server` and binds to `127.0.0.1` by default. It serves an allowlist of `/` (dashboard), `/guide` (a static page explaining the core loop and deployment modes), `/api/snapshot` (JSON), and `/assets/*`, with no write endpoint. UI strings switch between EN and Korean. There is no authentication, so exposing it beyond localhost is left to the operator.

## Getting Started

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e '.[dev]'
siqoq demo
```

The first demo runs on generated synthetic events with no camera or accelerator required. Verification is unified through the Makefile.

```bash
make install    # pip install -e '.[dev]'
make verify     # ruff check . && pytest && python -m build
make install-full && make verify-full   # includes vision/transport/observability extras
```

The CLI can run scenarios, capability checks, workloads, fleet operations, placement, skills, traces, and the dashboard directly.

```bash
siqoq scenario run --config examples/scenario.json
siqoq capabilities
siqoq workload validate --spec examples/workloads/fixture_detection_workload.json
siqoq fleet list --inventory examples/fleet/inventory.jsonl
siqoq fleet query --inventory examples/fleet/inventory.jsonl --require vision_extra_available
siqoq fleet observe --results-dir examples/fleet/results
siqoq placement check --nodes examples/nodes.json --require vision_extra_available
siqoq skills list
siqoq skills classify --event-type object.detected
siqoq trace build --event-json <path> [--action-json <path>] [--include-metadata]
siqoq ui serve [--host 127.0.0.1] [--port 8000] [--fleet-inventory <path>] [--fleet-results-dir <path>] [--scenario-catalog <path>]
```

A multi-stage `Dockerfile` builds `amd64`/`arm64` images. CI builds both architectures but only run-tests (smoke-tests) `amd64`; `arm64` is build-verified only, via QEMU.

```bash
make container-run          # amd64 build + run, matching CI
make container-run-native   # build + run for the host architecture, no emulation
```

## Current Status — Implemented vs. Planned

`docs/testing.md` states plainly that "a passing `make verify` does not prove camera/device, ONNX/TensorRT, NATS/MQTT, ROS 2, Kubernetes/K3s, or real actuator behavior." The split below is based on the code and tests at main `6edac62`.

**Implemented and backed by tests (all at mock/fixture/simulation level):**

- Python package, versioned semantic event model, CLI (`src/siqoq/cli.py`)
- Generated/fixture/recorded-video sensors, mock and fixture LiDAR/depth/IMU adapters
- A deterministic scenario runner and a 7-entry `examples/scenarios/catalog.json` (normal detection, simulated camera, sensor disconnect, malformed input, safety-gate rejection, single- and multi-step scenes), checked by `tests/test_scenario_catalog.py` in CI's `pytest` step
- Mock policy/safety gate, mock actuator, mock GPIO/relay
- Capability discovery, workload spec, placement checks, fleet inventory query/aggregation, local/cloud routing (cloud is a mock)
- Skill catalog, decision trace with redaction, optional OpenTelemetry
- Read-only local web dashboard and `/guide` page
- 21 pytest test files; a base-install run (Python 3.13) on 2026-12-11 gave 160 passed, 4 skipped (tests that need optional extras)
- CI: ruff + pytest + build, scenario output uploaded as the `siqoq-simulation-evidence` artifact, amd64/arm64 container builds

**Code exists but is not verified in a real environment:**

- `UsbWebcamFrameSensor` (real USB device), `OnnxCvInferenceAdapter` (model output parsing not implemented), `NatsTransport`/`MqttTransport` (real brokers)

**Still planned, not implemented in the repository:**

- Real Isaac Sim/Gazebo integration (only evaluation documents under `docs/evaluations/`)
- CSI cameras, a real LiDAR driver, and TensorRT acceleration on real NVIDIA Jetson hardware
- A real ROS 2 bridge, MCU/robot integration, and real GPIO access
- Real Kubernetes/K3s deployment, GitOps rollout, and multi-node fleet operation
- An execution sandbox such as smolvm (Phase A evaluation only) and a digital-twin platform (concept evaluation only)
- Windows support (evaluation document only)

Against the S0–S5 model, the software paths for S0 (laptop/synthetic data) and S2 (simulation/deterministic scenarios) are backed by tests, S1 (real USB sensor) has adapter code only, and S3 (edge hardware), S4 (real physical actuation), and S5 (real multi-node fleet) have only interfaces and mock paths in place.

## Development Practice and Research Evidence

- `AGENTS.md` is the reference for agent instructions; work on sensors, inference, events, or edge portability also loads `.agents/skills/siqoq-sim-to-edge-workflow/SKILL.md`. The skill's `verified` scope is limited to the hardware-free simulation/laptop path.
- Higher-risk changes (Class C/D) use `templates/change/CHANGE.md` and `TASKS.md`, following the OpenForge change-management model.
- `research/evidence/` accumulates JSONL records under the OpenForge Research Evidence standard, validated against its schema with `make research-check`. A workflow that backfills GitHub Actions run history every Monday has been running since 2026-11.

## Documentation

| Goal | Document |
|---|---|
| Product boundary and current status | [Overview](/oss/en/siqoq/overview/) |
| Stable contracts and adapter structure | [Architecture](/oss/en/siqoq/architecture/) |
| Executable development and verification scope | [Development](/oss/en/siqoq/development/) |
| CLI commands and options | [CLI Reference](/oss/en/siqoq/cli/) |
| Adapters and Python API | [Adapters and Python API](/oss/en/siqoq/adapters/) |
| Local web dashboard | [Dashboard](/oss/en/siqoq/dashboard/) |

## Project Relationship

<Mermaid chart={`flowchart LR
  OF["OpenForge"] -->|standards, agent conventions, research evidence| SQ["Siqoq"]
  SQ -->|category Physical AI/Edge AI, role experiment| OF`} />

Siqoq follows [OpenForge](https://github.com/dasomel/openforge)'s engineering conventions (documentation-first changes, small reviewable issues, CI from the beginning, dependency hygiene, security reporting) as well as its change-management and research evidence standards. In return, Siqoq is registered in OpenForge's portfolio registry (`portfolio/projects.json`) with `category: Physical AI / Edge AI`, `role: experiment`, and `development_status: active`, placing it under the same evidence-based portfolio governance as the other projects.

## Links

- [GitHub Repository](https://github.com/dasomel/siqoq)
