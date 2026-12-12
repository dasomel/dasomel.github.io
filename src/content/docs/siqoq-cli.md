---
title: Siqoq CLI 레퍼런스
description: siqoq 명령·옵션과 명령이 읽는 JSON/JSONL 입력 형식, 출력 형식 정리.
project: Siqoq
path: siqoq/cli
order: 1703
lastModified: 2026-12-11
---

# Siqoq CLI 레퍼런스

> 기준 버전: Siqoq main ce73e0a (2026-12-07) · 2026-12-11 확인

`siqoq` 명령은 `pyproject.toml`의 `[project.scripts]`에 `siqoq.cli:main`으로 등록됩니다. 모든 하위 명령은 결과를 stdout에 JSON으로 출력하고, 하드웨어·네트워크 없이 로컬 파일만 읽습니다. 예외는 `ui serve`로, 로컬 HTTP 서버를 띄웁니다([로컬 웹 대시보드](/oss/siqoq/dashboard) 참고).

## 명령 일람

| 명령 | 필수 옵션 | 선택 옵션 | 출력 |
|---|---|---|---|
| `siqoq demo` | 없음 | 없음 | `SemanticEvent` 1건을 JSON 한 줄로 출력 (`sim.camera.front`, `person`, `0.94`) |
| `siqoq capabilities` | 없음 | 없음 | 현재 프로세스의 `RuntimeCapabilities` 7개 필드 |
| `siqoq scenario run` | `--config` | 없음 | `ScenarioSummary` JSON 한 줄 |
| `siqoq workload validate` | `--spec` | 없음 | `name`, `satisfiable`, `reasons` |
| `siqoq fleet list` | `--inventory` | 없음 | inventory 항목 전체 (`node_id`, `capabilities`, `last_seen`) |
| `siqoq fleet query` | `--inventory` | `--require` (반복 가능) | 조건을 만족하는 `node_id` 배열 |
| `siqoq fleet observe` | `--results-dir` | 없음 | 노드별 결과 집계 JSON 한 줄 |
| `siqoq placement check` | `--nodes` | `--require` (반복 가능) | `eligible` 배열과 노드별 `rejected` 사유 |
| `siqoq skills list` | 없음 | 없음 | 내장 skill catalog (`name`, `event_types`, `description`) |
| `siqoq skills classify` | `--event-type` | 없음 | 해당 event type을 처리하는 skill 이름 배열 |
| `siqoq trace build` | `--event-json` | `--action-json`, `--include-metadata` | `DecisionTrace` JSON 한 줄 |
| `siqoq ui serve` | 없음 | `--host` (기본 `127.0.0.1`), `--port` (기본 `8000`), `--fleet-inventory`, `--fleet-results-dir`, `--scenario-catalog` | Ctrl+C까지 대시보드 서빙 |

## 동작상 주의점

- `--require`는 capability 필드 이름을 받으며, 지정한 값은 모두 `true`여야 하는 조건으로 바뀝니다. 지정하지 않으면 `fleet query`는 모든 노드를, `placement check`는 모든 노드를 `eligible`로 돌려줍니다.
- `fleet query`와 `placement check`에 `RuntimeCapabilities`에 없는 이름을 주면 `AttributeError` traceback과 함께 0이 아닌 코드로 끝납니다. 반면 `workload validate`는 모르는 키를 `reasons`의 한 항목으로 보고합니다.
- `workload validate`와 `placement check`는 조건을 만족하지 못해도 종료 코드 0을 돌려줍니다. 스크립트에서는 각각 `satisfiable`과 `eligible` 값을 확인해야 합니다.
- `skills classify`는 `--event-type`만으로 임시 event를 만들어 분류합니다. 현재 catalog에서는 `object.detected`만 `object-detection`으로 매칭되고 나머지는 빈 배열입니다.
- `trace build`는 event JSON의 키를 그대로 `SemanticEvent` 필드로 넘기므로, 정의되지 않은 키가 있으면 실패합니다. `--include-metadata` 없이는 event의 `metadata`가 출력에서 빠집니다.
- `demo`는 observability extra가 설치되어 있으면 `siqoq.demo.generate_event` span 안에서 event를 만듭니다.

## Scenario 설정 (`scenario run --config`)

| 키 | 필수 | 기본값 | 의미 |
|---|---|---|---|
| `adapter` | 예 | | `generated`(합성 event) 또는 `fixture`(JSONL 재생). 그 외 값은 `ValueError` |
| `steps` | 예 | | 읽을 event 수. fixture는 파일이 더 짧으면 거기서 멈춤 |
| `source_path` | `fixture`일 때 | 없음 | fixture JSONL 경로. 없으면 `ValueError`, 파일이 없으면 `FileNotFoundError` |
| `output_path` | 아니요 | 없음 | 지정하면 각 event를 JSONL 한 줄씩 기록(파일을 새로 씀) |
| `minimum_confidence` | 아니요 | `0.0` | 이보다 낮은 confidence는 `noop`. 0~1 범위 밖이면 `ValueError` |
| `allow_mock_actions` | 아니요 | `true` | `false`면 safety gate가 모든 action을 `noop`으로 바꿈 |

경로는 명령을 실행한 현재 디렉터리 기준으로 해석됩니다. 예제 설정의 `source_path`가 `tests/fixtures/...` 형태이므로 저장소 루트에서 실행해야 합니다.

출력 `ScenarioSummary` 필드는 `event_count`, `type_counts`, `action_counts`, `sequence_hash`(각 event JSON과 줄바꿈을 이어 붙인 SHA-256), `duration_seconds`입니다. `duration_seconds`는 머신 부하에 따라 달라지는 참고값이며 benchmark가 아닙니다.

### Fixture JSONL 레코드

`FixtureSensorAdapter`가 읽는 한 줄은 JSON 객체 하나입니다. 빈 줄은 건너뜁니다.

| 필드 | 필수 | 검증 |
|---|---|---|
| `timestamp`, `source`, `object` | 예 | 비어 있지 않은 문자열 |
| `confidence` | 예 | 0 이상 1 이하의 숫자 (bool 불가) |
| `type` | 아니요 | 비어 있지 않은 문자열, 기본 `object.detected` |

JSON이 깨졌거나 필드가 빠지면 줄 번호가 들어간 `ValueError`가 납니다. Catalog의 `inference-fallback-on-bad-input` 항목이 이 경로를 확인합니다.

## Scenario catalog 형식

Catalog는 `{"scenarios": [...]}` 형태의 JSON입니다. 각 항목의 `config_path`는 catalog 파일이 있는 디렉터리 기준으로 해석되고, 그 설정 안의 `source_path`는 여전히 현재 디렉터리 기준입니다. Catalog runner는 CLI 하위 명령으로 노출되어 있지 않고, `tests/test_scenario_catalog.py`와 대시보드의 `/api/snapshot`에서 사용됩니다.

| 키 | 필수 | 기본값 | 의미 |
|---|---|---|---|
| `id`, `description`, `config_path` | 예 | | 식별자, 설명, scenario 설정 경로 |
| `expected_outcome` | 예 | | `success` 또는 `error` |
| `error_type` | `error`일 때 | 없음 | `FileNotFoundError` 또는 `ValueError`만 허용 |
| `min_event_count` | 아니요 | 없음 | 성공 시 최소 event 수 |
| `expect_all_actions_rejected` | 아니요 | `false` | `true`면 `noop` 외 action이 하나라도 있으면 실패 |
| `kind` | 아니요 | `scenario` | `scene`이면 버전이 붙은 시뮬레이션 장면 |
| `version` | `scene`일 때 | 없음 | scene 자체의 버전 문자열 (예제는 `1.0.0`) |

## Workload spec (`workload validate --spec`)

| 키 | 필수 | 의미 |
|---|---|---|
| `name` | 예 | workload 이름 |
| `scenario_config_path` | 예 | 실행할 scenario 설정 경로. 검증 단계에서 파일 존재는 확인하지 않음 |
| `required_capabilities` | 아니요 (기본 빈 객체) | capability 이름과 `true`/`false`. 값이 정확히 같아야 하며, `false`는 해당 capability가 없어야 한다는 뜻 |
| `resource_hints` | 아니요 | 자유 형식 참고값. 검증에 쓰이지 않음 |

검증은 이 명령을 실행한 노드의 `siqoq capabilities` 결과와 비교합니다.

## Capability 필드

`capabilities`, fleet inventory, `--nodes` 파일이 공유하는 필드입니다.

| 필드 | 판정 방식 |
|---|---|
| `os_name`, `arch` | `platform.system()`, `platform.machine()` |
| `vision_extra_available` | `cv2`와 `onnxruntime`이 모두 import 가능 |
| `transport_nats_available` | `nats` import 가능 |
| `transport_mqtt_available` | `paho.mqtt.client` import 가능 |
| `observability_extra_available` | `opentelemetry` import 가능 |
| `gpu_probe_tool_available` | `nvidia-smi`가 PATH에 있음. 실행하지는 않음 |

## Fleet과 placement 입력

| 입력 | 형식 |
|---|---|
| `--nodes` (placement) | 노드 이름을 키로, 위 7개 capability 필드를 값으로 갖는 JSON 객체. 결과는 노드 이름순 |
| `--inventory` (fleet) | 한 줄에 `{"node_id", "capabilities", "last_seen"}` 하나인 JSONL. 빈 줄은 건너뜀 |
| `--results-dir` (fleet observe) | 디렉터리의 `*.json`을 이름순으로 읽음. 각 파일은 `ScenarioSummary` JSON이며 `event_count`가 필요 |

`fleet observe`는 JSON을 읽지 못한 파일을 stderr 경고와 함께 건너뛰고, `node_count`, `total_events`, `event_type_totals`, `action_outcome_totals`를 출력합니다.

## Trace 입력

| 파일 | 필드 |
|---|---|
| `--event-json` | `SemanticEvent` 필드: `type`, `source`, `object`, `confidence`, `timestamp` 필수, `schema_version`, `correlation_id`, `metadata` 선택 |
| `--action-json` | `action`, `event_type`, `outcome`, `timestamp` 필수, `correlation_id` 선택 |

출력 `DecisionTrace`는 `event_type`, `event_source`, `event_confidence`, `event_timestamp`를 항상 담고, `correlation_id`, `action`, `action_outcome`, `action_timestamp`, `metadata`는 값이 있을 때만 담습니다.

## 컨테이너에서 실행

`Dockerfile`은 `python:3.12-slim` 기반 multi-stage 빌드로 base 패키지만 설치합니다(optional extra 없음). `ENTRYPOINT`는 `siqoq`, 기본 `CMD`는 `demo`이고 `WORKDIR`은 `/app`입니다. 다른 하위 명령은 인자로 넘깁니다.

```bash
docker run --rm siqoq:amd64 capabilities
docker run --rm \
  -v "$PWD/examples:/app/examples" \
  -v "$PWD/tests/fixtures:/app/tests/fixtures" \
  siqoq:amd64 scenario run --config examples/scenario.json
```

`examples/scenario.json`은 `tests/fixtures/recorded_detections.jsonl`을 읽으므로 fixture 디렉터리도 함께 마운트해야 합니다. `output_path`로 지정한 `scenario-events.jsonl`은 컨테이너 안 `/app`에 쓰입니다.
