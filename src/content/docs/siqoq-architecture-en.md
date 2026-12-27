---
title: Siqoq Architecture
description: Simulation-to-reality architecture centered on semantic event and action contracts.
project: Siqoq
path: siqoq/architecture
order: 1701
lastModified: 2026-12-28
---

# Siqoq Architecture

> Based on Siqoq main 6edac62 (2026-12-21) · checked 2026-12-28

<Mermaid chart={`flowchart TB
  INPUT["Frame / Sensor Sample"] --> NORMALIZE["Sensor Adapter"]
  NORMALIZE --> INFERENCE["Inference Runtime"]
  INFERENCE --> EVENT["Semantic Event"]
  EVENT --> DECISION["Policy / Agent"]
  DECISION --> SAFETY["Safety Gate"]
  SAFETY --> ACTION["Action Adapter"]
  ACTION -. "telemetry / feedback" .-> INPUT`} />

## Stable center boundary

`Sensor Adapter → Semantic Event` and `Validated Action → Action Adapter` are the core contracts. Laptop, simulation, edge, and fleet modes preserve these contracts while replacing input devices, inference engines, transports, and deployment methods. Each contract has a v0 document under `docs/specs/`, kept in step with a version constant in the code.

| Contract | In code | State |
|---|---|---|
| Semantic Event | `siqoq.events.SCHEMA_VERSION = 1` | 6 required fields, 2 optional fields, additive-only compatibility rule |
| Sensor / Simulation adapter | `siqoq.sensors.CONTRACT_VERSION = 0` | generated and fixture adapters implement the same protocol |
| Action | `siqoq.policy.CONTRACT_VERSION = 0` | mock-only, with `MockAction.mock` pinned to `True` |
| MCU boundary | document only | no MCU adapter implemented |
| Workload / Skill / Decision trace / Web dashboard | each module and its spec | v0, additive only |

## Layer responsibilities and current implementation

| Layer | Responsibility | Current implementation (`src/siqoq/`) |
|---|---|---|
| Sensor adapter | Normalize recorded media, UVC cameras, and simulated sensors into one input contract | `sensors.py` (generated, fixture), `video_sensors.py` (recorded video, mock/USB webcam), `spatial_sensors.py` (mock/fixture LiDAR, depth, IMU, real LiDAR stub) |
| Inference runtime | Encapsulate model execution from CPU baselines to accelerator adapters | `inference.py`: `MockInferenceAdapter`, `OnnxCvInferenceAdapter` (output parsing is an extension point) |
| Semantic event | Provide meaningful downstream units instead of raw frames | `events.py`: `SemanticEvent`, provenance convention |
| Transport | Keep in-process/stdout, NATS, and MQTT replaceable | `transport.py`: in-memory, stdout, file, NATS (async), MQTT |
| Policy / agent | Support deterministic policy, local agents, and optional cloud-assisted reasoning | `policy.py`: `decide()`; `routing.py`: local/cloud/auto router |
| Safety gate | Validate action allow/deny decisions and execution conditions | `policy.py`: `SafetyGate`, minimum confidence |
| Action adapter | Isolate mock, GPIO/relay, ROS 2, and MCU/hardware execution | `actuation.py`: `MockActuatorAdapter`; `gpio.py`: mock GPIO and real stub |
| Observability | Connect traces and metrics from sensor read to action result | `telemetry.py` (optional OpenTelemetry), `trace.py` (decision trace) |

Per-class defaults and failure behaviour are listed in [Adapters and Python API](/oss/en/siqoq/adapters).

## Semantic event flow

```json
{
  "type": "object.detected",
  "source": "sim.camera.front",
  "object": "person",
  "confidence": 0.94,
  "timestamp": "...",
  "schema_version": 1
}
```

`correlation_id` and `metadata` are serialized only when set. By convention `metadata["provenance"]` holds one of `simulated`, `recorded`, or `physical`; since it is not a new required field, it does not bump the schema version. Creating an event through `SemanticEvent.detected()` also increments the OpenTelemetry counter `siqoq.events.emitted`, which is a no-op without the extra. Fixture paths that call the constructor directly do not increment it.

## Policy and action boundary

<Mermaid chart={`flowchart LR
  EV["SemanticEvent"] --> DEC["policy.decide()"]
  DEC --> GATE["SafetyGate.approve()"]
  GATE --> MA["MockAction (mock=True)"]
  MA --> ACT["MockActuatorAdapter"]
  ACT --> RES["ActionResult"]
  EV --> TR["build_trace()"]
  RES --> TR`} />

- `decide()` is a pure function that picks an action from the event type alone. The only mapping today is `object.detected → log_detection`; everything else is `noop`. A confidence below the threshold or a safety-gate rejection also yields `noop`.
- `policy.py` is kept from importing `actuation.py`. Adding a real hardware adapter is documented as a design change that needs separate authorization and a safety review.
- `MockActuatorAdapter` returns one of `executed`, `noop`, or `rejected` with no I/O.
- `build_trace()` combines an event and an `ActionResult` into one record and leaves out the event `metadata` unless `include_metadata=True`.

## Scenario execution path

<Mermaid chart={`flowchart LR
  CFG["ScenarioConfig JSON"] --> AD["generated / fixture adapter"]
  AD --> EV["SemanticEvent stream"]
  EV --> POL["decide() + SafetyGate"]
  POL --> SUM["ScenarioSummary"]
  EV -.-> OUT["events JSONL (optional)"]`} />

`run_scenario()` reads events from a sensor adapter, passes them through the policy, and summarizes the event count, counts per type and per action, a SHA-256 `sequence_hash` over the event order, and the elapsed time. For entries whose expected outcome is `error`, the catalog runner matches only an allowlist of `FileNotFoundError` and `ValueError`. Today the scenario path stops at the mock policy decision. Its adapters generate events directly, so there is no frame → inference step, and transports and the actuator adapter are not wired in yet.

## Fleet / workload model

| Module | Role |
|---|---|
| `capabilities.py` | `RuntimeCapabilities`: `os_name`, `arch`, whether the vision, NATS, MQTT, and observability extras are installed, and whether `nvidia-smi` exists; anything unverifiable is `False` |
| `workload.py` | `WorkloadSpec`: name, scenario config path, capabilities that must match exactly, and non-enforced resource hints |
| `placement.py` | Compares each node's capabilities with the requirements and returns eligible nodes and rejection reasons |
| `fleet.py` | JSONL inventory queries and aggregation of `ScenarioSummary` files in a results directory |
| `skills.py` | Links event types to skill names; currently one entry, `object-detection` |
| `ui.py` | Read-only dashboard serving only `/`, `/guide`, `/api/snapshot`, and `/assets/*` ([Local Web Dashboard](/oss/en/siqoq/dashboard)) |

All of it runs in one process over local files. GitOps deployment flow, edge deployment bundles, and rollback observability exist only as documents under `docs/specs/`.

## Deployment modes

| Mode | Input | Runtime | Transport | Output | Repository state |
|---|---|---|---|---|---|
| Laptop | Recorded media or webcam | CPU baseline | In-process/stdout | Mock or local action | Implemented (webcam not verified on a real device) |
| Simulation | Isaac Sim or Gazebo | CPU/GPU | Pluggable event bus | Virtual actuator | Only generated/fixture scenarios; simulators are evaluation documents |
| Edge | Physical sensors | ONNX or accelerator adapter | NATS/MQTT/local | Hardware adapter | arm64 image build-verified only |
| Fleet | Multiple edge nodes | Declarative workloads | Managed messaging | GitOps-managed adapters | Single-process model only |
