---
title: Siqoq CLI Reference
description: The siqoq commands and options, the JSON/JSONL input formats they read, and their output.
project: Siqoq
path: siqoq/cli
order: 1703
lastModified: 2026-12-11
---

# Siqoq CLI Reference

> Based on Siqoq main ce73e0a (2026-12-07) · checked 2026-12-11

The `siqoq` command is registered in `pyproject.toml` under `[project.scripts]` as `siqoq.cli:main`. Every subcommand prints its result to stdout as JSON and reads only local files, with no hardware or network. The exception is `ui serve`, which starts a local HTTP server (see [Local Web Dashboard](/oss/en/siqoq/dashboard)).

## Commands

| Command | Required options | Optional | Output |
|---|---|---|---|
| `siqoq demo` | none | none | One `SemanticEvent` as a JSON line (`sim.camera.front`, `person`, `0.94`) |
| `siqoq capabilities` | none | none | The current process's seven `RuntimeCapabilities` fields |
| `siqoq scenario run` | `--config` | none | One `ScenarioSummary` JSON line |
| `siqoq workload validate` | `--spec` | none | `name`, `satisfiable`, `reasons` |
| `siqoq fleet list` | `--inventory` | none | All inventory entries (`node_id`, `capabilities`, `last_seen`) |
| `siqoq fleet query` | `--inventory` | `--require` (repeatable) | Array of matching `node_id`s |
| `siqoq fleet observe` | `--results-dir` | none | One JSON line aggregating per-node results |
| `siqoq placement check` | `--nodes` | `--require` (repeatable) | `eligible` array and per-node `rejected` reasons |
| `siqoq skills list` | none | none | Built-in skill catalog (`name`, `event_types`, `description`) |
| `siqoq skills classify` | `--event-type` | none | Array of skill names that handle the event type |
| `siqoq trace build` | `--event-json` | `--action-json`, `--include-metadata` | One `DecisionTrace` JSON line |
| `siqoq ui serve` | none | `--host` (default `127.0.0.1`), `--port` (default `8000`), `--fleet-inventory`, `--fleet-results-dir`, `--scenario-catalog` | Serves the dashboard until Ctrl+C |

## Behaviour to note

- `--require` takes a capability field name and turns each one into a "must be `true`" condition. Without it, `fleet query` returns every node and `placement check` lists every node as `eligible`.
- Passing a name that is not a `RuntimeCapabilities` field to `fleet query` or `placement check` ends with an `AttributeError` traceback and a non-zero exit. `workload validate`, by contrast, reports an unknown key as one entry in `reasons`.
- `workload validate` and `placement check` exit with 0 even when the requirement is not met. Scripts must check `satisfiable` and `eligible` respectively.
- `skills classify` builds a throwaway event from `--event-type` alone. In the current catalog only `object.detected` matches (`object-detection`); anything else returns an empty array.
- `trace build` passes the event JSON keys straight into `SemanticEvent`, so an undefined key makes it fail. Without `--include-metadata`, the event `metadata` is left out of the output.
- With the observability extra installed, `demo` creates its event inside a `siqoq.demo.generate_event` span.

## Scenario config (`scenario run --config`)

| Key | Required | Default | Meaning |
|---|---|---|---|
| `adapter` | yes | | `generated` (synthetic events) or `fixture` (JSONL replay); any other value raises `ValueError` |
| `steps` | yes | | Number of events to read; a fixture stops early if the file is shorter |
| `source_path` | for `fixture` | none | Fixture JSONL path; missing key raises `ValueError`, missing file `FileNotFoundError` |
| `output_path` | no | none | When set, each event is written as one JSONL line (the file is rewritten) |
| `minimum_confidence` | no | `0.0` | Confidence below this becomes `noop`; outside 0 to 1 raises `ValueError` |
| `allow_mock_actions` | no | `true` | `false` makes the safety gate turn every action into `noop` |

Paths resolve against the current working directory. The example configs use `source_path` values like `tests/fixtures/...`, so run them from the repository root.

The `ScenarioSummary` output has `event_count`, `type_counts`, `action_counts`, `sequence_hash` (SHA-256 over each event's JSON followed by a newline), and `duration_seconds`. `duration_seconds` is a rough value that varies with machine load, not a benchmark.

### Fixture JSONL records

Each line read by `FixtureSensorAdapter` is one JSON object. Blank lines are skipped.

| Field | Required | Validation |
|---|---|---|
| `timestamp`, `source`, `object` | yes | Non-empty strings |
| `confidence` | yes | Number from 0 to 1 (not a bool) |
| `type` | no | Non-empty string, default `object.detected` |

Broken JSON or a missing field raises a `ValueError` that names the line number. The catalog entry `inference-fallback-on-bad-input` checks this path.

## Scenario catalog format

A catalog is JSON of the form `{"scenarios": [...]}`. Each entry's `config_path` resolves against the directory holding the catalog file, while `source_path` inside that config still resolves against the current directory. The catalog runner is not exposed as a CLI subcommand; `tests/test_scenario_catalog.py` and the dashboard's `/api/snapshot` use it.

| Key | Required | Default | Meaning |
|---|---|---|---|
| `id`, `description`, `config_path` | yes | | Identifier, description, scenario config path |
| `expected_outcome` | yes | | `success` or `error` |
| `error_type` | for `error` | none | Only `FileNotFoundError` or `ValueError` |
| `min_event_count` | no | none | Minimum event count on success |
| `expect_all_actions_rejected` | no | `false` | When `true`, any action other than `noop` fails the entry |
| `kind` | no | `scenario` | `scene` marks a versioned simulated scene |
| `version` | for `scene` | none | The scene's own version string (`1.0.0` in the examples) |

## Workload spec (`workload validate --spec`)

| Key | Required | Meaning |
|---|---|---|
| `name` | yes | Workload name |
| `scenario_config_path` | yes | Scenario config to run; validation does not check that the file exists |
| `required_capabilities` | no (default empty object) | Capability names with `true`/`false`; the value must match exactly, and `false` means the capability must be absent |
| `resource_hints` | no | Free-form advisory values, not used in validation |

Validation compares against `siqoq capabilities` on the node that runs the command.

## Capability fields

These fields are shared by `capabilities`, the fleet inventory, and the `--nodes` file.

| Field | How it is determined |
|---|---|
| `os_name`, `arch` | `platform.system()`, `platform.machine()` |
| `vision_extra_available` | Both `cv2` and `onnxruntime` are importable |
| `transport_nats_available` | `nats` is importable |
| `transport_mqtt_available` | `paho.mqtt.client` is importable |
| `observability_extra_available` | `opentelemetry` is importable |
| `gpu_probe_tool_available` | `nvidia-smi` is on PATH; it is never run |

## Fleet and placement inputs

| Input | Format |
|---|---|
| `--nodes` (placement) | JSON object keyed by node name, each value holding the seven capability fields above; results are sorted by node name |
| `--inventory` (fleet) | JSONL with one `{"node_id", "capabilities", "last_seen"}` per line; blank lines are skipped |
| `--results-dir` (fleet observe) | Reads `*.json` in the directory in name order; each file is a `ScenarioSummary` JSON and needs `event_count` |

`fleet observe` skips a file it cannot parse as JSON with a warning on stderr, and prints `node_count`, `total_events`, `event_type_totals`, and `action_outcome_totals`.

## Trace inputs

| File | Fields |
|---|---|
| `--event-json` | `SemanticEvent` fields: `type`, `source`, `object`, `confidence`, `timestamp` required; `schema_version`, `correlation_id`, `metadata` optional |
| `--action-json` | `action`, `event_type`, `outcome`, `timestamp` required; `correlation_id` optional |

The `DecisionTrace` output always carries `event_type`, `event_source`, `event_confidence`, and `event_timestamp`, and includes `correlation_id`, `action`, `action_outcome`, `action_timestamp`, and `metadata` only when they have a value.

## Running in a container

The `Dockerfile` is a multi-stage build on `python:3.12-slim` that installs only the base package (no optional extras). `ENTRYPOINT` is `siqoq`, the default `CMD` is `demo`, and `WORKDIR` is `/app`. Pass other subcommands as arguments.

```bash
docker run --rm siqoq:amd64 capabilities
docker run --rm \
  -v "$PWD/examples:/app/examples" \
  -v "$PWD/tests/fixtures:/app/tests/fixtures" \
  siqoq:amd64 scenario run --config examples/scenario.json
```

`examples/scenario.json` reads `tests/fixtures/recorded_detections.jsonl`, so the fixture directory has to be mounted too. The `scenario-events.jsonl` named in `output_path` is written to `/app` inside the container.
