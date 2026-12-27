---
title: Siqoq Adapters and Python API
description: Classes, defaults, and behaviour of the sensor, inference, routing, transport, action, GPIO, and telemetry adapters.
project: Siqoq
path: siqoq/adapters
order: 1704
lastModified: 2026-12-28
---

# Siqoq Adapters and Python API

> Based on Siqoq main 6edac62 (2026-12-21) · checked 2026-12-28

This page lists which classes in `src/siqoq/` implement each layer of the [architecture](/oss/en/siqoq/architecture), down to constructor defaults and failure behaviour. Classes that need an optional extra defer the import to construction or `open()`, so importing the module always works on a base install.

## Semantic event (`siqoq.events`)

| Item | Content |
|---|---|
| `REQUIRED_FIELDS` | `type`, `source`, `object`, `confidence`, `timestamp`, `schema_version` |
| `OPTIONAL_FIELDS` | `correlation_id`, `metadata` |
| `PROVENANCE_SIMULATED` / `_RECORDED` / `_PHYSICAL` | `simulated`, `recorded`, `physical` |
| `SemanticEvent.detected(...)` | Builds an event with `type="object.detected"` and the current UTC time, and adds 1 to the `siqoq.events.emitted` counter |
| `to_json()` | Compact JSON without spaces; omits `correlation_id` when unset and `metadata` when empty |

The counter only increases in `detected()`. Paths that call the constructor directly, such as fixture replay or a fixed timestamp, do not increase it.

## Sensors

Sensors come in two layers. The event-level `SensorAdapter.read(count=...)` yields `SemanticEvent`s, while frame and spatial sensors return raw data through an `open()` → `read()` → `close()` lifecycle. All of the latter work as context managers, raise `RuntimeError` on `read()` before `open()`, and return `None` from `read()` once the source is exhausted.

### Event level (`siqoq.sensors`)

| Class | Defaults and behaviour |
|---|---|
| `GeneratedSensorAdapter` | `source="sim.camera.front"`, `object_name="person"`, `confidence=0.94`, `timestamp=None`. A fixed timestamp makes every run yield the same event sequence |
| `FixtureSensorAdapter` | Validates the JSONL at `path` as `SensorSample`s and converts them to events (fixture format in the [CLI Reference](/oss/en/siqoq/cli)) |

### Frame level (`siqoq.video_sensors`)

A `Frame` is a `FrameMetadata` (`source`, `index`, `timestamp`, `width`, `height`, `format`, default `raw`) plus `payload` bytes.

| Class | Defaults and behaviour |
|---|---|
| `RecordedVideoFileSensor` | `source="file.video.recorded"`. Instead of decoding real video it reads JSONL with `timestamp`, `width`, `height`, optional `format`, and `payload_b64` per line |
| `UsbWebcamFrameSensor` | `device=0`, `source="webcam.usb"`, `max_frames=None`, `width`/`height=None`. Imports `cv2` in `open()`, so it needs the `vision` extra. Raises `RuntimeError` if the device cannot be opened. Setting `width`/`height` calls `VideoCapture.set()`, which can reconfigure the device. Frame format is `bgr24` |
| `MockWebcamFrameSensor` | `source="webcam.mock.front"`, 4×4, `frame_count=3`. Deterministic payload filled with the frame index |

### Spatial (`siqoq.spatial_sensors`)

LiDAR, depth, and IMU share one generic `SpatialSensor[T]` protocol with the same lifecycle.

| Data | Fields |
|---|---|
| `LidarScan` | `source`, `index`, `timestamp`, `angle_min`, `angle_max`, `ranges` |
| `DepthFrame` | `source`, `index`, `timestamp`, `width`, `height`, `depths` (row-major) |
| `ImuSample` | `source`, `index`, `timestamp`, `linear_acceleration`, `angular_velocity` (three values each) |

| Class | Defaults |
|---|---|
| `MockLidarSensor` | `lidar.mock.front`, `num_ranges=4`, `scan_count=3`, angles -1.57 to 1.57 |
| `MockDepthSensor` | `depth.mock.front`, 2×2, `frame_count=3` |
| `MockImuSensor` | `imu.mock.body`, `sample_count=3`, acceleration 9.8 on the z axis |
| `FixtureLidarSensor` | `lidar.fixture.recorded`, JSONL lines with `timestamp`, `angle_min`, `angle_max`, `ranges` |
| `FixtureDepthSensor` | `depth.fixture.recorded`, JSONL lines with `timestamp`, `width`, `height`, `depths` |
| `FixtureImuSensor` | `imu.fixture.recorded`, JSONL lines with `timestamp`, `linear_acceleration`, `angular_velocity` |
| `RealLidarSensor` | `device="/dev/lidar0"`. `open()` raises `NotImplementedError` |

## Inference (`siqoq.inference`)

`InferenceAdapter.infer(frame, source=...)` returns a list of `Detection`s (`object_name`, `confidence`, `source`). `Detection.to_semantic_event()` leads to `SemanticEvent.detected()`.

| Class | Behaviour |
|---|---|
| `MockInferenceAdapter` | Returns a fixed list regardless of the frame. The default is one `person` at `0.9`; each result's `source` is replaced with the value passed in |
| `OnnxCvInferenceAdapter` | `model_path`, `input_size=(224, 224)`. Imports `cv2` and `onnxruntime` and creates an `InferenceSession` on construction. Preprocessing is only a resize and `_parse_outputs()` returns an empty list, so a real model needs a subclass or wrapper to interpret its output |

## Inference routing (`siqoq.routing`)

`InferenceRouter(local_adapter, cloud_adapter=None, policy=RoutingPolicy(...))` picks an adapter for each frame.

| `RoutingPolicy.mode` | Behaviour |
|---|---|
| `local` (default) | Always the local adapter |
| `cloud` | The cloud adapter; without one it raises `RuntimeError` rather than falling back to local |
| `auto` | Cloud if a cloud adapter was given, otherwise local |

Any other mode raises `ValueError`. `MockCloudInferenceAdapter` is a shape-only stub that always returns an empty list with no network call; there is no real cloud backend.

## Transport (`siqoq.transport`)

Every transport follows the `EventPublisher.publish(event, subject=None)` protocol, and the caller owns the connection lifecycle.

| Class | Default subject | Behaviour |
|---|---|---|
| `InMemoryTransport` | `siqoq.events` | Stores `(subject, event)` in order in `published`; provides `clear()` |
| `StdoutTransport` | none | One JSON line to a stream (stdout by default); ignores `subject` |
| `FileTransport` | none | Appends one JSON line per event to a file |
| `NatsTransport` | `siqoq.events` | Takes an already connected `nats` client. Only `publish_async()` works; `publish()` raises `RuntimeError` |
| `MqttTransport` | `siqoq/events` | Takes an already connected `paho-mqtt` client and calls `client.publish()` |

Without the `transport` extra, the NATS/MQTT classes raise `RuntimeError` on construction.

## Action and safety gate (`siqoq.policy`, `siqoq.actuation`)

| Item | Behaviour |
|---|---|
| `decide(event, minimum_confidence=0.0, safety_gate=None)` | `object.detected` maps to `log_detection`, everything else to `noop`. `minimum_confidence` outside 0 to 1 raises `ValueError` |
| `SafetyGate(allow_mock_actions=True).approve(action)` | Approves only when `allow_mock_actions` is true and the action is not `noop` |
| `MockActuatorAdapter.execute(action)` | `rejected` when `mock=False`, `noop` for `noop`, otherwise `executed`. No I/O |
| `decide_and_execute(event, adapter=..., ...)` | The only function that connects a decision to execution; copies the event's `correlation_id` into the result |
| `ActionResult.to_json()` | Omits `correlation_id` when unset |

## GPIO (`siqoq.gpio`)

| Class | Behaviour |
|---|---|
| `MockGpioAdapter` | Keeps pin states in an in-memory dict; unset pins read `False`. State resets on `open()`/`close()`, and calls before `open()` raise `RuntimeError` |
| `RealGpioAdapter` | `chip="/dev/gpiochip0"`. `open()`, `set_pin()`, and `read_pin()` raise `NotImplementedError` |

## Telemetry (`siqoq.telemetry`)

Without the `observability` extra the span, counter, and gauge instrumentation is a no-op. The instrumentation name is `siqoq`.

| Name | Kind | Content |
|---|---|---|
| `siqoq.events.emitted` | Counter | 1 per `SemanticEvent.detected()` call, attributes `source` and `type` |
| `siqoq.gpu.utilization` | Observable gauge | Registered only when `get_gpu_utilization_gauge()` is called, which nothing in the package does. Emits no observations because real utilization parsing does not exist |
| `siqoq.demo.generate_event` | Span | When `siqoq demo` runs |

`is_available()` reports whether the extra is installed, and `gpu_is_present()` only whether `nvidia-smi` is on PATH. There is no exporter or SDK provider setup code, so the caller has to configure the OpenTelemetry SDK for collection.

## Decision trace (`siqoq.trace`)

`build_trace(event, result=None, include_metadata=False)` combines an event and an `ActionResult` into a `DecisionTrace`. It trusts the caller to pass a matching pair and does not search a list by `correlation_id`. `metadata` is included only when `include_metadata=True` and it is not empty.
