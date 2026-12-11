---
title: Siqoq 개발 및 검증
description: 현재 실행 가능한 Python 기반, CI·scenario 검증 경로와 adapter 구현 원칙.
project: Siqoq
path: siqoq/development
order: 1702
lastModified: 2026-12-11
---

# Siqoq 개발 및 검증

> 기준 버전: Siqoq main ce73e0a (2026-12-07) · 2026-12-11 확인

```bash
git clone https://github.com/dasomel/siqoq.git
cd siqoq
python3.12 -m venv .venv
source .venv/bin/activate
make install   # pip install -e '.[dev]'
make verify    # ruff check . && pytest && python -m build
```

Python 3.12 이상이 필요하고, base install은 런타임 의존성이 없습니다. 새 runtime이나 device를 추가할 때는 기존 event/action contract를 변경하기보다 adapter로 연결하고, simulation과 실제 장치에서 같은 fixture를 재사용할 수 있어야 합니다.

## Makefile 대상

| 대상 | 동작 |
|---|---|
| `make install` / `make install-full` | `.[dev]` / `.[dev,vision,transport,observability]` editable 설치 |
| `make verify` / `make verify-full` | ruff, pytest, 패키지 빌드. `-full`은 optional extra를 설치한 뒤 실행 |
| `make lint`, `make test`, `make build` | 개별 단계 |
| `make container` | `docker buildx`로 amd64+arm64 이미지 빌드 |
| `make container-run` | CI와 같은 amd64 이미지 빌드 후 `siqoq demo` 실행 |
| `make container-run-native` | `uname -m`으로 감지한 호스트 아키텍처로 에뮬레이션 없이 빌드·실행 |
| `make research-check` | `research/evidence/` 기록을 schema로 검증 |

Optional extra가 없으면 ONNX/OpenCV, NATS/MQTT, OpenTelemetry 실제 backend 테스트는 skip됩니다. 2026-12-11에 base install(Python 3.13)로 직접 실행한 결과는 160 passed, 4 skipped였습니다.

## CI 구성

<Mermaid chart={`flowchart LR
  PR["push / pull_request"] --> T["test job"]
  PR --> C["container job"]
  T --> L["ruff"] --> P["pytest + junit"] --> S["siqoq scenario run"] --> B["python -m build"]
  S --> A["artifact siqoq-simulation-evidence"]
  C --> X["buildx amd64 + arm64"] --> R["amd64 smoke: siqoq demo"]`} />

| Workflow | 실행 조건 | 내용 |
|---|---|---|
| `ci.yml` | main push, 모든 PR | test job과 container job. 같은 PR의 중복 실행은 concurrency로 취소 |
| `research-evidence.yml` | `research/**`, `scripts/research/**` 변경 시 | `make research-check` |
| `research-evidence-backfill.yml` | 매주 월요일 00:17 UTC, 수동 실행 | GitHub Actions 실행 이력을 evidence로 backfill한 뒤 검증하고 main에 push |
| `cleanup-merged-branch.yml` | merge 후 | merge된 브랜치 정리 |

## Simulation 회귀 게이트

`tests/test_scenario_catalog.py`가 `examples/scenarios/catalog.json`의 모든 항목을 실행하고 결과를 확인합니다. 한 항목이라도 실패하면 `pytest`가 실패하고 CI도 실패하므로 별도 gating job은 두지 않습니다. Catalog는 7개 항목입니다.

| 항목 | 기대 결과 |
|---|---|
| `recorded-video-detection` | 성공, recorded fixture 재생 |
| `simulated-camera-detection` | 성공, simulated 입력이 같은 event contract를 냄 |
| `sensor-disconnect` | `FileNotFoundError`, event를 지어내지 않음 |
| `inference-fallback-on-bad-input` | `ValueError`, 잘못된 레코드를 감지로 바꾸지 않음 |
| `action-rejected-by-safety-gate` | 성공, 모든 action이 `noop` |
| `scene-single-object`, `scene-multi-step-sequence` | 성공, 결정론적 scene |

`sensors.py`, `policy.py`, `scenario.py`, `actuation.py`, `video_sensors.py`, `spatial_sensors.py`를 바꾸는 PR은 merge 전에 CI `pytest` 단계와 업로드된 `siqoq-simulation-evidence` artifact가 green인지 확인하도록 개발 가이드가 요구합니다.

## CLI로 직접 확인하기

```bash
siqoq demo
siqoq scenario run --config examples/scenarios/scene_multi_step_sequence.json
siqoq capabilities
siqoq workload validate --spec examples/workloads/fixture_detection_workload.json
siqoq fleet observe --results-dir examples/fleet/results
siqoq placement check --nodes examples/nodes.json --require vision_extra_available
siqoq trace build --event-json <path> [--action-json <path>] [--include-metadata]
siqoq ui serve --fleet-inventory examples/fleet/inventory.jsonl --scenario-catalog examples/scenarios/catalog.json
```

`trace build`는 기본으로 event metadata를 제외합니다. `ui serve`는 `127.0.0.1`에 바인딩되고 인증이 없으므로, 다른 주소로 노출할 때는 앞단에 인증 계층을 두는 것이 운영자 몫입니다.

## Green 결과가 증명하는 것과 아닌 것

| 명령 | 증명하는 것 | 증명하지 않는 것 |
|---|---|---|
| `make verify` | lint 통과, unit test 통과, 패키지 빌드 | 실제 하드웨어·장치·네트워크 경로 |
| `siqoq scenario run` | 결정론적 simulated/fixture 파이프라인 | 실제 카메라·inference·actuator 동작 |
| `make container` | 두 아키텍처 이미지 빌드 | 실제 arm64 하드웨어에서의 동작 (QEMU 빌드만) |

## Hardware 관련 작업 규칙

Hardware 지원은 adapter 뒤에 구현하고 simulator, fake/mock, recorded test data 중 하나를 함께 제공해야 합니다. 그래서 CI와 기본 개발은 장치 유무와 무관하게 유지됩니다. 실제 장치용 클래스(`RealGpioAdapter`, `RealLidarSensor`)는 승인된 의존성이 없다는 이유로 `NotImplementedError`를 내는 stub으로 남아 있습니다.

## Agent와 변경 관리

- `AGENTS.md`가 product/architecture 경계와 검증 규칙의 기준입니다. Sensor/event schema, public API, hardware 의존성, cloud/model routing, actuator 동작, filesystem/network 권한 변경은 설계 변경으로 다룹니다.
- 센서·inference·event·edge 이식성 작업은 `.agents/skills/siqoq-sim-to-edge-workflow/SKILL.md`를 따릅니다. 이 skill은 `verified` 상태이지만, 그 범위는 하드웨어 없는 시뮬레이션/랩톱 경로(누락 fixture, 잘못된 레코드 실패 경로 포함)로 한정됩니다.
- Class C/D 변경은 `templates/change/CHANGE.md`와 `TASKS.md`로 변경 패키지를 만듭니다.

## Research evidence

`research/evidence/`에 월별 JSONL로 build·test·runtime·agent task 등의 기록을 남깁니다. `scripts/research/record-evidence.py`는 명령을 실행하고 한 줄을 추가하며, `check-research-evidence.py`는 OpenForge v1 schema로 검증합니다. 시뮬레이션/녹화 입력 evidence와 실제 장치 evidence를 구분하고, 실패·부분 결과도 보존하는 것이 원칙입니다.

## 완료 증거

- interface 또는 event schema test
- simulator/recorded input과 실제 adapter의 동일 fixture 결과
- perception → event → decision → action result correlation
- accelerator 경로와 CPU baseline의 기능 동등성
- hardware가 필요한 항목과 mock에서만 검증된 항목의 명시적 구분
