---
title: Siqoq 아키텍처
description: Semantic event와 action contract를 중심으로 한 simulation-to-reality 구조.
project: Siqoq
path: siqoq/architecture
order: 1701
lastModified: 2026-12-28
---

# Siqoq 아키텍처

> 기준 버전: Siqoq main 6edac62 (2026-12-21) · 2026-12-28 확인

<Mermaid chart={`flowchart TB
  INPUT["Frame / Sensor Sample"] --> NORMALIZE["Sensor Adapter"]
  NORMALIZE --> INFERENCE["Inference Runtime"]
  INFERENCE --> EVENT["Semantic Event"]
  EVENT --> DECISION["Policy / Agent"]
  DECISION --> SAFETY["Safety Gate"]
  SAFETY --> ACTION["Action Adapter"]
  ACTION -. "telemetry / feedback" .-> INPUT`} />

## 안정적인 중심 경계

`Sensor Adapter → Semantic Event`와 `Validated Action → Action Adapter`가 핵심 contract입니다. Laptop, simulation, edge, fleet mode는 이 contract를 유지하면서 입력 장치, inference engine, transport와 배포 방식을 교체합니다. 각 contract는 `docs/specs/`에 v0 문서로 정리되어 있고, 코드의 버전 상수와 맞춰 둡니다.

| Contract | 코드 기준 | 상태 |
|---|---|---|
| Semantic Event | `siqoq.events.SCHEMA_VERSION = 1` | 필수 필드 6개, 선택 필드 2개, 추가만 허용하는 호환 규칙 |
| Sensor / Simulation adapter | `siqoq.sensors.CONTRACT_VERSION = 0` | generated와 fixture 어댑터가 같은 protocol을 구현 |
| Action | `siqoq.policy.CONTRACT_VERSION = 0` | `MockAction.mock`이 항상 `True`로 고정된 mock 전용 |
| MCU boundary | 문서만 존재 | MCU 어댑터 미구현 |
| Workload / Skill / Decision trace / Web dashboard | 각 모듈과 spec 문서 | v0, 추가만 허용 |

## 계층별 책임과 현재 구현

| 계층 | 책임 | 현재 구현 (`src/siqoq/`) |
|---|---|---|
| Sensor adapter | recorded media, UVC camera, simulated sensor를 같은 입력 contract로 정규화 | `sensors.py`(generated, fixture), `video_sensors.py`(recorded video, mock/USB webcam), `spatial_sensors.py`(LiDAR·depth·IMU mock/fixture, real LiDAR stub) |
| Inference runtime | CPU baseline부터 accelerator adapter까지 model execution 캡슐화 | `inference.py`의 `MockInferenceAdapter`, `OnnxCvInferenceAdapter`(출력 parsing은 확장 지점) |
| Semantic event | raw frame 대신 downstream이 소비할 의미 단위 제공 | `events.py`의 `SemanticEvent`, provenance 규약 |
| Transport | in-process/stdout, NATS, MQTT를 교체 가능하게 유지 | `transport.py`의 in-memory, stdout, file, NATS(async), MQTT |
| Policy / agent | deterministic policy, local agent, optional cloud-assisted reasoning | `policy.py`의 `decide()`, `routing.py`의 local/cloud/auto 라우터 |
| Safety gate | action allow/deny와 실행 조건 검증 | `policy.py`의 `SafetyGate`, 최소 confidence |
| Action adapter | mock, GPIO/relay, ROS 2, MCU/hardware 실행 경계 | `actuation.py`의 `MockActuatorAdapter`, `gpio.py`의 mock GPIO와 real stub |
| Observability | sensor read부터 action result까지 trace와 metric 연결 | `telemetry.py`(optional OpenTelemetry), `trace.py`(decision trace) |

클래스별 기본값과 실패 방식은 [어댑터와 Python API](/oss/siqoq/adapters)에 정리했습니다.

## Semantic event 흐름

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

`correlation_id`와 `metadata`는 값이 있을 때만 직렬화됩니다. `metadata["provenance"]`에는 `simulated`, `recorded`, `physical` 중 하나를 넣는 규약이며, 새 필수 필드가 아니므로 schema 버전을 올리지 않습니다. `SemanticEvent.detected()`로 event를 만들 때 OpenTelemetry counter `siqoq.events.emitted`가 함께 증가하고, extra가 없으면 no-op입니다. 생성자를 직접 부르는 fixture 경로에서는 증가하지 않습니다.

## Policy와 action 경계

<Mermaid chart={`flowchart LR
  EV["SemanticEvent"] --> DEC["policy.decide()"]
  DEC --> GATE["SafetyGate.approve()"]
  GATE --> MA["MockAction (mock=True)"]
  MA --> ACT["MockActuatorAdapter"]
  ACT --> RES["ActionResult"]
  EV --> TR["build_trace()"]
  RES --> TR`} />

- `decide()`는 event type만으로 action을 고르는 순수 함수입니다. 현재 매핑은 `object.detected → log_detection` 하나이고, 나머지는 `noop`입니다. Confidence가 기준보다 낮거나 safety gate가 거부하면 `noop`이 됩니다.
- `policy.py`는 `actuation.py`를 import하지 않도록 분리되어 있습니다. 실제 하드웨어 어댑터 추가는 별도 승인과 안전 검토가 필요한 설계 변경으로 문서화되어 있습니다.
- `MockActuatorAdapter`는 I/O 없이 `executed`, `noop`, `rejected` 중 하나를 돌려줍니다.
- `build_trace()`는 event와 `ActionResult`를 한 레코드로 묶고, `include_metadata=True`가 아니면 event `metadata`를 넣지 않습니다.

## Scenario 실행 경로

<Mermaid chart={`flowchart LR
  CFG["ScenarioConfig JSON"] --> AD["generated / fixture adapter"]
  AD --> EV["SemanticEvent stream"]
  EV --> POL["decide() + SafetyGate"]
  POL --> SUM["ScenarioSummary"]
  EV -.-> OUT["events JSONL (optional)"]`} />

`run_scenario()`는 sensor adapter에서 event를 읽어 policy에 통과시키고, event 수·type별 개수·action별 개수·event 순서의 SHA-256 `sequence_hash`·소요 시간을 요약합니다. Catalog runner는 기대 결과가 `error`인 항목에 대해 `FileNotFoundError`, `ValueError`만 허용 목록으로 매칭합니다. 현재 scenario 경로는 mock policy 결정에서 끝납니다. adapter가 event를 직접 생성하므로 frame → inference 단계가 없고, transport와 actuator adapter도 아직 연결되어 있지 않습니다.

## Fleet / workload 모델

| 모듈 | 역할 |
|---|---|
| `capabilities.py` | `RuntimeCapabilities`: `os_name`, `arch`, vision·NATS·MQTT·observability extra 설치 여부, `nvidia-smi` 존재 여부. 확인할 수 없는 값은 `False` |
| `workload.py` | `WorkloadSpec`: 이름, scenario config 경로, 정확히 일치해야 하는 capability, 강제하지 않는 resource hint |
| `placement.py` | 노드별 capability를 요구 조건과 비교해 eligible 목록과 거부 사유 반환 |
| `fleet.py` | JSONL inventory 조회, 결과 디렉터리의 `ScenarioSummary` 집계 |
| `skills.py` | event type과 skill 이름 연결, 현재 `object-detection` 한 항목 |
| `ui.py` | `/`, `/guide`, `/api/snapshot`, `/assets/*`만 제공하는 read-only 대시보드 ([로컬 웹 대시보드](/oss/siqoq/dashboard)) |

모두 단일 프로세스와 로컬 파일 위에서 동작합니다. GitOps 배포 흐름, edge 배포 bundle, 롤백 관측성은 `docs/specs/`에 문서로만 정리되어 있습니다.

## 배포 모드

| Mode | Input | Runtime | Transport | Output | 저장소 상태 |
|---|---|---|---|---|---|
| Laptop | recorded media 또는 webcam | CPU baseline | in-process/stdout | mock 또는 local action | 구현 (webcam은 실장치 미검증) |
| Simulation | Isaac Sim 또는 Gazebo | CPU/GPU | pluggable event bus | virtual actuator | generated/fixture scenario만 구현, 시뮬레이터는 평가 문서 |
| Edge | physical sensors | ONNX 또는 accelerator adapter | NATS/MQTT/local | hardware adapter | arm64 이미지 빌드만 검증 |
| Fleet | 여러 edge node | declarative workload | managed messaging | GitOps 관리 어댑터 | 단일 프로세스 모델만 존재 |
