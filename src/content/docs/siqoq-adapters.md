---
title: Siqoq 어댑터와 Python API
description: 센서·inference·routing·transport·action·GPIO·telemetry 어댑터의 클래스, 기본값과 동작.
project: Siqoq
path: siqoq/adapters
order: 1704
lastModified: 2026-12-28
---

# Siqoq 어댑터와 Python API

> 기준 버전: Siqoq main 6edac62 (2026-12-21) · 2026-12-28 확인

[아키텍처](/oss/siqoq/architecture)의 각 계층이 `src/siqoq/`에서 어떤 클래스로 구현되어 있는지, 생성자 기본값과 실패 방식까지 정리합니다. Optional extra가 필요한 클래스는 import를 생성 시점이나 `open()` 시점으로 미뤄서, base install에서도 모듈 import는 항상 됩니다.

## Semantic event (`siqoq.events`)

| 항목 | 내용 |
|---|---|
| `REQUIRED_FIELDS` | `type`, `source`, `object`, `confidence`, `timestamp`, `schema_version` |
| `OPTIONAL_FIELDS` | `correlation_id`, `metadata` |
| `PROVENANCE_SIMULATED` / `_RECORDED` / `_PHYSICAL` | `simulated`, `recorded`, `physical` |
| `SemanticEvent.detected(...)` | `type="object.detected"`와 현재 UTC 시각으로 event를 만들고 `siqoq.events.emitted` counter를 1 증가 |
| `to_json()` | 공백 없는 compact JSON, `correlation_id`가 없거나 `metadata`가 비면 키 생략 |

Counter는 `detected()`에서만 증가합니다. Fixture 재생이나 고정 timestamp 경로처럼 생성자를 직접 부르는 경우에는 증가하지 않습니다.

## 센서

센서는 두 층입니다. Event 단위의 `SensorAdapter.read(count=...)`는 `SemanticEvent`를 내고, frame/spatial 단위 센서는 `open()` → `read()` → `close()` 수명주기로 원시 데이터를 냅니다. 후자는 모두 context manager를 지원하고, `open()` 전에 `read()`하면 `RuntimeError`, 소스가 끝나면 `read()`가 `None`을 돌려줍니다.

### Event 단위 (`siqoq.sensors`)

| 클래스 | 기본값과 동작 |
|---|---|
| `GeneratedSensorAdapter` | `source="sim.camera.front"`, `object_name="person"`, `confidence=0.94`, `timestamp=None`. Timestamp를 고정하면 실행마다 같은 event 열을 냄 |
| `FixtureSensorAdapter` | `path`의 JSONL을 `SensorSample`로 검증한 뒤 event로 변환 ([CLI 레퍼런스](/oss/siqoq/cli)의 fixture 형식) |

### Frame 단위 (`siqoq.video_sensors`)

`Frame`은 `FrameMetadata`(`source`, `index`, `timestamp`, `width`, `height`, `format`, 기본 `raw`)와 `payload` 바이트로 이루어집니다.

| 클래스 | 기본값과 동작 |
|---|---|
| `RecordedVideoFileSensor` | `source="file.video.recorded"`. 실제 영상 디코딩 대신 한 줄에 `timestamp`, `width`, `height`, `format`(선택), `payload_b64`가 있는 JSONL을 읽음 |
| `UsbWebcamFrameSensor` | `device=0`, `source="webcam.usb"`, `max_frames=None`, `width`/`height=None`. `open()`에서 `cv2`를 import하므로 `vision` extra 필요. 장치를 못 열면 `RuntimeError`. `width`/`height`를 주면 `VideoCapture.set()`으로 장치 설정을 바꿀 수 있음. Frame format은 `bgr24` |
| `MockWebcamFrameSensor` | `source="webcam.mock.front"`, 4×4, `frame_count=3`. Frame마다 index 값으로 채운 결정론적 payload |

### Spatial (`siqoq.spatial_sensors`)

LiDAR·depth·IMU는 같은 수명주기를 공유하는 제네릭 `SpatialSensor[T]` protocol 하나로 표현됩니다.

| 데이터 | 필드 |
|---|---|
| `LidarScan` | `source`, `index`, `timestamp`, `angle_min`, `angle_max`, `ranges` |
| `DepthFrame` | `source`, `index`, `timestamp`, `width`, `height`, `depths`(row-major) |
| `ImuSample` | `source`, `index`, `timestamp`, `linear_acceleration`, `angular_velocity`(각각 3개 값) |

| 클래스 | 기본값 |
|---|---|
| `MockLidarSensor` | `lidar.mock.front`, `num_ranges=4`, `scan_count=3`, 각도 -1.57 ~ 1.57 |
| `MockDepthSensor` | `depth.mock.front`, 2×2, `frame_count=3` |
| `MockImuSensor` | `imu.mock.body`, `sample_count=3`, 가속도 z축 9.8 |
| `FixtureLidarSensor` | `lidar.fixture.recorded`, JSONL 한 줄에 `timestamp`, `angle_min`, `angle_max`, `ranges` |
| `FixtureDepthSensor` | `depth.fixture.recorded`, JSONL 한 줄에 `timestamp`, `width`, `height`, `depths` |
| `FixtureImuSensor` | `imu.fixture.recorded`, JSONL 한 줄에 `timestamp`, `linear_acceleration`, `angular_velocity` |
| `RealLidarSensor` | `device="/dev/lidar0"`. `open()`이 `NotImplementedError` |

## Inference (`siqoq.inference`)

`InferenceAdapter.infer(frame, source=...)`는 `Detection`(`object_name`, `confidence`, `source`) 목록을 돌려줍니다. `Detection.to_semantic_event()`가 `SemanticEvent.detected()`로 이어집니다.

| 클래스 | 동작 |
|---|---|
| `MockInferenceAdapter` | frame 내용과 무관하게 고정 목록을 반환. 기본은 `person`, `0.9` 한 건이며, 결과의 `source`는 호출 시 넘긴 값으로 바뀜 |
| `OnnxCvInferenceAdapter` | `model_path`, `input_size=(224, 224)`. 생성 시 `cv2`, `onnxruntime`을 import하고 `InferenceSession`을 만듦. 전처리는 resize뿐이고 `_parse_outputs()`가 빈 목록을 돌려주므로, 실제 모델은 subclass나 wrapper로 출력 해석을 붙여야 함 |

## Inference routing (`siqoq.routing`)

`InferenceRouter(local_adapter, cloud_adapter=None, policy=RoutingPolicy(...))`가 frame마다 adapter를 고릅니다.

| `RoutingPolicy.mode` | 동작 |
|---|---|
| `local` (기본) | 항상 local adapter |
| `cloud` | cloud adapter 사용. 없으면 local로 넘어가지 않고 `RuntimeError` |
| `auto` | cloud adapter가 주어졌으면 cloud, 아니면 local |

그 외 mode 값은 `ValueError`입니다. `MockCloudInferenceAdapter`는 네트워크 호출 없이 항상 빈 목록을 돌려주는 모양만 있는 stub이고, 실제 cloud backend는 없습니다.

## Transport (`siqoq.transport`)

모든 transport는 `EventPublisher.publish(event, subject=None)` protocol을 따르고, 연결 수명주기는 호출하는 쪽이 관리합니다.

| 클래스 | 기본 subject | 동작 |
|---|---|---|
| `InMemoryTransport` | `siqoq.events` | `published` 목록에 `(subject, event)`를 순서대로 저장, `clear()` 제공 |
| `StdoutTransport` | 없음 | stream(기본 stdout)에 JSON 한 줄. `subject`는 무시 |
| `FileTransport` | 없음 | 파일에 JSON 한 줄씩 append |
| `NatsTransport` | `siqoq.events` | 이미 연결된 `nats` client를 받음. `publish_async()`만 동작하고 `publish()`는 `RuntimeError` |
| `MqttTransport` | `siqoq/events` | 이미 연결된 `paho-mqtt` client를 받아 `client.publish()` 호출 |

NATS/MQTT 클래스는 `transport` extra가 없으면 생성 시 `RuntimeError`를 냅니다.

## Action과 safety gate (`siqoq.policy`, `siqoq.actuation`)

| 항목 | 동작 |
|---|---|
| `decide(event, minimum_confidence=0.0, safety_gate=None)` | `object.detected`는 `log_detection`, 나머지는 `noop`. `minimum_confidence`가 0~1 밖이면 `ValueError` |
| `SafetyGate(allow_mock_actions=True).approve(action)` | `allow_mock_actions`가 참이고 action이 `noop`이 아닐 때만 승인 |
| `MockActuatorAdapter.execute(action)` | `mock=False`면 `rejected`, `noop`이면 `noop`, 그 외 `executed`. I/O 없음 |
| `decide_and_execute(event, adapter=..., ...)` | 결정과 실행을 잇는 유일한 함수. 결과에 event의 `correlation_id`를 옮겨 담음 |
| `ActionResult.to_json()` | `correlation_id`가 없으면 키 생략 |

## GPIO (`siqoq.gpio`)

| 클래스 | 동작 |
|---|---|
| `MockGpioAdapter` | 메모리 dict에 pin 상태 저장, 설정하지 않은 pin은 `False`. `open()`/`close()` 때 상태 초기화, `open()` 전 호출은 `RuntimeError` |
| `RealGpioAdapter` | `chip="/dev/gpiochip0"`. `open()`, `set_pin()`, `read_pin()`이 `NotImplementedError` |

## Telemetry (`siqoq.telemetry`)

`observability` extra가 없으면 span·counter·gauge 계측은 no-op이 됩니다. 계측 이름은 `siqoq`입니다.

| 이름 | 종류 | 내용 |
|---|---|---|
| `siqoq.events.emitted` | Counter | `SemanticEvent.detected()` 호출마다 1, attribute `source`, `type` |
| `siqoq.gpu.utilization` | Observable gauge | `get_gpu_utilization_gauge()`를 호출해야 등록되며 패키지 안에서는 호출하지 않음. 실제 사용률 파싱이 없어 관측값을 내지 않음 |
| `siqoq.demo.generate_event` | Span | `siqoq demo` 실행 시 |

`is_available()`은 extra 설치 여부를, `gpu_is_present()`는 `nvidia-smi`가 PATH에 있는지만 알려줍니다. Exporter나 SDK provider 설정 코드는 없으므로 수집 대상은 호출하는 쪽에서 OpenTelemetry SDK로 구성해야 합니다.

## Decision trace (`siqoq.trace`)

`build_trace(event, result=None, include_metadata=False)`는 event와 `ActionResult`를 `DecisionTrace`로 묶습니다. 짝이 맞는지는 호출하는 쪽을 신뢰하며 목록에서 `correlation_id`로 찾아주지는 않습니다. `metadata`는 `include_metadata=True`이고 비어 있지 않을 때만 담깁니다.
