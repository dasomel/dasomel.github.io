---
title: "Siqoq"
description: "Simulation에서 edge hardware까지 동일한 semantic event와 action contract를 유지하는 Physical AI infrastructure 실험"
github: "https://github.com/dasomel/siqoq"
tags: ["Physical AI", "Edge AI", "Simulation", "ONNX Runtime", "Robotics", "OpenTelemetry"]
order: 12
type: "own"
featured: true
problem: "시뮬레이터, 노트북, 실제 센서와 actuator가 서로 다른 API와 실행 환경을 사용하면 perception-to-action 흐름을 재사용하고 검증하기 어려움"
solution: "Sensor·inference·transport·policy·action 구현을 adapter로 분리하고 semantic event/action contract를 안정적인 중심 경계로 유지"
---

> 기준 버전: Siqoq main 6edac62 (2026-12-21) · 2026-12-28 확인

## 프로젝트 소개

**Siqoq**는 물리적 하드웨어 없이도 Physical AI를 실험할 수 있는 오픈소스 인프라이자 playground입니다. 2026-08-25에 시작된 초기 단계 프로젝트로, README는 지금도 현재 상태를 **"Early bootstrap / architecture validation"** 으로 명시하고 있습니다. 패키지 버전은 `0.1.0.dev0`이며 release tag는 아직 없습니다.

일반적인 Physical AI 개발은 카메라, 엣지 GPU, 로봇 같은 실제 하드웨어를 처음부터 전제로 삼는 경우가 많습니다. Siqoq는 이 순서를 의도적으로 뒤집습니다.

1. 랩톱에서 시뮬레이션, recorded media, virtual sensor로 시작
2. 시뮬레이션 센서와 실제 센서 사이에 동일한 interface 유지
3. AI workload를 portable service/container로 실행
4. 동일한 workload를 Jetson, ARM, x86 같은 엣지 디바이스로 이동
5. perception → reasoning → action 루프 전체를 관찰
6. 소프트웨어 경로가 검증된 뒤에만 물리적 actuation 추가

이 방향은 Microsoft Physical AI Toolchain의 T0–T5 단계적 도입 모델에서 영감을 받았으며, Siqoq는 더 작고 벤더 중립적인 범위를 유지하기 위해 `S0`–`S5`라는 별도 이름의 성숙도 단계를 사용합니다([Maturity Tiers](https://github.com/dasomel/siqoq/blob/main/docs/maturity-tiers.md)).

## 2026-09 이후 변화 요약

지난 문서 갱신(2026-09-14) 이후 main에 78개 커밋이 들어왔습니다. 크게 세 시기로 나뉩니다.

| 시기 | 주요 변화 |
|---|---|
| 2026-09-17 ~ 09-23 | semantic event schema 버전 관리와 transport 추상화, recorded video/USB webcam 센서, ONNX Runtime inference adapter, scenario runner와 catalog, mock actuator·GPIO, LiDAR/depth/IMU mock 센서, capability discovery, ARM64 컨테이너, workload spec·fleet inventory·placement, local/cloud routing, skill catalog, decision trace, 로컬 웹 대시보드 |
| 2026-09-28 ~ 09-29 | 대시보드 `/guide` 페이지와 ko/en 전환, `/api/snapshot`의 쓰기 제거, webcam 재오픈 시 장치 핸들 누수 수정, 한/영 기초 문서(vision, landscape, research notes) |
| 2026-10 ~ 12 | `AGENTS.md` 중심의 agent 지침 재구성, sim-to-edge Agent Skill 재검증 기록, OpenForge research evidence 수집·검증 스크립트와 주간 GitHub Actions evidence backfill, 구현 상태·성숙도·spec 문서의 코드 대조, dev 도구 버전 하한 상향 |

`src/siqoq/` 코드의 마지막 변경은 2026-09-29(#80)이고, 그 뒤의 커밋은 문서·agent 지침·연구 evidence 수집에 해당합니다.

## 핵심 동작

<Mermaid chart={`flowchart LR
  S["Simulation or Sensor"] --> P["Perception Runtime"]
  P --> E["Semantic Events"]
  E --> R["Policy / Agent"]
  R --> G["Safety Gate"]
  G --> A["Action Adapter"]
  A --> W["Physical or Simulated World"]
  W -.->|feedback| S`} />

Semantic event와 action contract가 아키텍처의 안정적인 중심이며, 센서·transport·inference engine·하드웨어 드라이버는 그 뒤에서 교체 가능한 어댑터로 남습니다.

### 센서 계층

- Semantic event를 직접 내는 `GeneratedSensorAdapter`(synthetic)와 `FixtureSensorAdapter`(JSONL fixture)가 scenario runner의 입력입니다(`src/siqoq/sensors.py`).
- Frame 단위로는 `RecordedVideoFileSensor`, `MockWebcamFrameSensor`, 그리고 OpenCV `VideoCapture` 기반 `UsbWebcamFrameSensor`가 있습니다(`src/siqoq/video_sensors.py`). USB webcam은 `vision` extra가 필요하고 CI에서는 실제 장치로 실행되지 않습니다.
- LiDAR·depth·IMU는 mock과 fixture 어댑터가 있고, `RealLidarSensor`는 `NotImplementedError`를 내는 계약용 stub입니다(`src/siqoq/spatial_sensors.py`). CSI 카메라는 아직 없습니다.

### Inference 계층

`InferenceAdapter` protocol 아래 `MockInferenceAdapter`와 `OnnxCvInferenceAdapter`(OpenCV resize + ONNX Runtime session)가 있습니다(`src/siqoq/inference.py`). ONNX 어댑터의 모델 출력 해석은 의도적으로 비워 둔 확장 지점이라 현재는 빈 결과를 돌려주며, 실제 모델별 parsing은 subclass로 붙이게 되어 있습니다. TensorRT 경로는 평가 문서만 있습니다. base install은 의존성이 0개(`pyproject.toml`)이며 vision/transport/observability는 optional extra입니다.

### Semantic Event 계층

Raw frame을 그대로 API로 노출하지 않고 `object.detected` 같은 event로 정규화합니다(`src/siqoq/events.py`). `SemanticEvent`는 `SCHEMA_VERSION = 1`이며 필수 필드는 `type`, `source`, `object`, `confidence`, `timestamp`, `schema_version`, 선택 필드는 `correlation_id`, `metadata`입니다. `metadata["provenance"]`에 `simulated`/`recorded`/`physical`을 넣는 규약으로 출처를 구분합니다.

Transport는 `InMemoryTransport`, `StdoutTransport`, `FileTransport`가 기본이고, `transport` extra를 설치하면 `NatsTransport`(async)와 `MqttTransport`를 쓸 수 있습니다(`src/siqoq/transport.py`). 두 어댑터는 호출자가 이미 연결한 client를 감싸기만 하며, 브로커 연결·재연결 정책과 브로커 인프라는 저장소에 없습니다. CLI의 `demo`는 stdout transport를 사용합니다.

### Policy / Action 계층

Reasoning 컴포넌트가 하드웨어를 직접 제어하지 않도록 모든 action은 policy와 safety gate, 그리고 명시적 adapter를 통과합니다. `policy.decide()`는 event type만으로 결정하는 순수 함수이고, 결과 `MockAction`의 `mock` 필드는 항상 `True`입니다(Action Contract v0). `MockActuatorAdapter`가 유일한 actuator 구현이고, `RealGpioAdapter`는 `NotImplementedError`를 내는 stub입니다(`src/siqoq/policy.py`, `src/siqoq/actuation.py`, `src/siqoq/gpio.py`). ROS 2/MCU/실제 로봇 연동은 계약 문서와 평가 문서 단계입니다.

### Observability

`src/siqoq/telemetry.py`가 OpenTelemetry 기반 span·counter를 optional로 제공하고, extra가 없으면 no-op으로 동작합니다. GPU gauge는 `nvidia-smi`가 PATH에 있는지만 확인하며 실제 사용률 parsing은 후속 작업으로 남아 있습니다. `src/siqoq/trace.py`는 event와 action result를 `correlation_id`로 묶은 decision trace를 만들고, event `metadata`는 기본으로 제외(redaction)합니다.

## Fleet / Workload 계층 (single-process, hardware-free)

<Mermaid chart={`flowchart TB
  WL["Workload Spec"] --> PL["Placement Check"]
  CAP["Capability Discovery"] --> PL
  PL --> FI["Fleet Inventory"]
  FI --> FO["Fleet Observe"]
  FO --> UI["Read-only Web Dashboard"]`} />

Kubernetes/K3s 없이 fleet 개념을 검증하기 위한 계층입니다.

- `src/siqoq/capabilities.py` — OS/arch와 extra 설치 여부, `nvidia-smi` 존재 여부를 boolean으로 담은 `RuntimeCapabilities`
- `src/siqoq/workload.py` — scenario config와 필요한 capability를 선언하는 JSON workload spec과 검증
- `src/siqoq/placement.py` — 노드별 capability와 요구 조건을 비교한 eligible/rejected 판정
- `src/siqoq/fleet.py` — JSONL fleet inventory 조회와 노드별 scenario 결과 집계
- `src/siqoq/routing.py` — `local`/`cloud`/`auto` 라우팅. cloud 어댑터는 네트워크를 쓰지 않는 mock
- `src/siqoq/skills.py` — event type과 skill 이름을 잇는 catalog. 현재 항목은 `object-detection` 하나
- `src/siqoq/ui.py` — `siqoq ui serve`로 띄우는 read-only 로컬 웹 대시보드

이 계층은 모두 단일 프로세스에서 동작하는 **모델/시뮬레이션 수준**이며, 실제 GitOps 배포나 멀티노드 fleet 운영을 증명하지 않습니다.

### 로컬 웹 대시보드

`siqoq ui serve`는 표준 라이브러리 `http.server`만 쓰며 기본으로 `127.0.0.1`에 바인딩됩니다. `/`(대시보드), `/guide`(core loop와 배포 모드를 설명하는 정적 페이지), `/api/snapshot`(JSON), `/assets/*`만 허용 목록으로 제공하고 쓰기 endpoint는 없습니다. 화면 문자열은 EN/한국어 전환을 지원합니다. 인증 기능이 없으므로 localhost 밖으로 노출하는 것은 운영자 책임으로 남겨 두고 있습니다.

## 시작하기

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e '.[dev]'
siqoq demo
```

첫 데모는 카메라나 가속기 없이 생성된 synthetic event만으로 동작합니다. 검증은 Makefile로 통일되어 있습니다.

```bash
make install    # pip install -e '.[dev]'
make verify     # ruff check . && pytest && python -m build
make install-full && make verify-full   # vision/transport/observability extra 포함
```

CLI로 시나리오, capability, workload, fleet, placement, skill, trace, 대시보드를 직접 실행할 수 있습니다.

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

`amd64`/`arm64` 멀티스테이지 `Dockerfile`도 제공됩니다. CI는 두 아키텍처를 모두 빌드하지만 실제 실행 검증(smoke test)은 `amd64`에서만 수행하고, `arm64`는 QEMU로 빌드만 검증합니다.

```bash
make container-run          # CI와 동일하게 amd64로 build + run
make container-run-native   # 호스트 아키텍처로 에뮬레이션 없이 build + run
```

## 현재 상태 — 구현된 것과 계획인 것

`docs/testing.md`는 "`make verify`가 통과했다고 해서 카메라·디바이스, ONNX/TensorRT, NATS/MQTT, ROS 2, Kubernetes/K3s, 실제 actuator 동작이 증명되는 것은 아니다"라고 명시합니다. 아래 구분은 main `6edac62`의 코드와 테스트를 근거로 합니다.

**구현되어 테스트로 뒷받침되는 것 (모두 mock/fixture/simulation 수준):**

- Python 패키지, 버전이 붙은 semantic event 모델, CLI(`src/siqoq/cli.py`)
- Generated/fixture/recorded video 센서, LiDAR/depth/IMU mock·fixture 어댑터
- Deterministic scenario runner와 7개 항목의 `examples/scenarios/catalog.json`(정상 감지, 시뮬레이션 카메라, 센서 단절, 잘못된 입력, safety gate 거부, 단일·다단계 scene). `tests/test_scenario_catalog.py`가 CI `pytest` 단계에서 함께 검증
- Mock policy/safety gate, mock actuator, mock GPIO/relay
- Capability discovery, workload spec, placement 판정, fleet inventory 조회·집계, local/cloud 라우팅(cloud는 mock)
- Skill catalog, redaction을 포함한 decision trace, optional OpenTelemetry
- Read-only 로컬 웹 대시보드와 `/guide` 페이지
- 21개 pytest 테스트 파일. base install(Python 3.13)에서 2026-12-11에 직접 실행한 결과 160 passed, 4 skipped(optional extra가 필요한 테스트)
- CI: ruff + pytest + build, scenario 실행 결과를 `siqoq-simulation-evidence` artifact로 업로드, amd64/arm64 컨테이너 빌드

**코드는 있지만 실제 환경에서 검증되지 않은 것:**

- `UsbWebcamFrameSensor`(실제 USB 장치), `OnnxCvInferenceAdapter`(모델 출력 parsing 미구현), `NatsTransport`/`MqttTransport`(실제 브로커)

**아직 계획이며 저장소에 구현되지 않은 것:**

- Isaac Sim/Gazebo 실제 연동(`docs/evaluations/`에 평가 문서만 존재)
- CSI 카메라, 실제 LiDAR 드라이버, 실제 NVIDIA Jetson에서의 TensorRT 가속
- 실제 ROS 2 bridge와 MCU/로봇 연동, 실제 GPIO 접근
- 실제 Kubernetes/K3s 배포, GitOps 롤아웃, 멀티노드 fleet 운영
- smolvm 같은 실행 sandbox(Phase A 평가 문서만 존재), 디지털 트윈 플랫폼(개념 평가 문서만 존재)
- Windows 지원(평가 문서만 존재)

S0–S5 모델 기준으로는 S0(랩톱/synthetic data)와 S2(시뮬레이션/결정론적 시나리오)의 소프트웨어 경로가 테스트로 뒷받침되고, S1(실제 USB 센서)은 어댑터 코드만 있으며, S3(엣지 하드웨어), S4(실제 물리 actuation), S5(실제 멀티노드 fleet)는 인터페이스와 mock 경로만 준비된 상태입니다.

## 개발 방식과 연구 evidence

- `AGENTS.md`가 agent 지침의 기준이며, 센서·inference·event·edge 이식성 작업에는 `.agents/skills/siqoq-sim-to-edge-workflow/SKILL.md`를 함께 읽도록 합니다. 이 skill의 `verified` 범위는 하드웨어 없는 시뮬레이션/랩톱 경로로 한정됩니다.
- 위험도가 큰 변경(Class C/D)은 OpenForge 변경 관리 모델에 따라 `templates/change/CHANGE.md`와 `TASKS.md`를 사용합니다.
- `research/evidence/`에 OpenForge Research Evidence 표준의 JSONL 기록을 쌓고, `make research-check`로 schema를 검증합니다. 매주 월요일 GitHub Actions 실행 이력을 backfill하는 workflow가 2026-11부터 동작합니다.

## 상세 기술 문서

| 목적 | 문서 |
|---|---|
| 제품 경계와 현재 상태 | [Overview](/oss/siqoq/overview/) |
| 안정적인 contract와 adapter 구조 | [Architecture](/oss/siqoq/architecture/) |
| 실제 개발 및 검증 범위 | [Development](/oss/siqoq/development/) |
| CLI 명령과 옵션 | [CLI 레퍼런스](/oss/siqoq/cli/) |
| 어댑터와 Python API | [어댑터와 Python API](/oss/siqoq/adapters/) |
| 로컬 웹 대시보드 | [대시보드](/oss/siqoq/dashboard/) |

## 프로젝트 관계

<Mermaid chart={`flowchart LR
  OF["OpenForge"] -->|standards, agent 지침, research evidence| SQ["Siqoq"]
  SQ -->|category Physical AI/Edge AI, role experiment| OF`} />

Siqoq는 문서 우선 변경, 작은 리뷰 가능한 이슈, 초기부터의 CI, 의존성 위생, 보안 리포팅 같은 [OpenForge](https://github.com/dasomel/openforge)의 엔지니어링 관행과 변경 관리·research evidence 표준을 따릅니다. 반대로 OpenForge의 portfolio registry(`portfolio/projects.json`)에도 Siqoq가 `category: Physical AI / Edge AI`, `role: experiment`, `development_status: active`로 등록되어 있어, 다른 프로젝트들과 같은 evidence 기반 portfolio governance 아래 놓입니다.

## Links

- [GitHub Repository](https://github.com/dasomel/siqoq)
