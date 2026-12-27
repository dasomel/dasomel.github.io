---
title: Siqoq Development and Verification
description: Current executable Python foundation, CI and scenario verification paths, and principles for adapters.
project: Siqoq
path: siqoq/development
order: 1702
lastModified: 2026-12-28
---

# Siqoq Development and Verification

> Based on Siqoq main 6edac62 (2026-12-21) · checked 2026-12-28

```bash
git clone https://github.com/dasomel/siqoq.git
cd siqoq
python3.12 -m venv .venv
source .venv/bin/activate
make install   # pip install -e '.[dev]'
make verify    # ruff check . && pytest && python -m build
```

Python 3.12 or newer is required, and the base install has no runtime dependencies. New runtimes or devices should connect through adapters rather than changing the existing event/action contracts, and the same fixtures should be reusable across simulation and physical devices.

The `dev` extra requires at least `build>=1.6.1`, `pytest>=9.2`, and `ruff>=0.17.6`, and the build backend is `hatchling>=1.33`.

## Makefile targets

| Target | Action |
|---|---|
| `make install` / `make install-full` | Editable install of `.[dev]` / `.[dev,vision,transport,observability]` |
| `make verify` / `make verify-full` | ruff, pytest, package build; `-full` installs the optional extras first |
| `make lint`, `make test`, `make build` | Individual steps |
| `make container` | Build amd64+arm64 images with `docker buildx` |
| `make container-run` | Build the amd64 image as CI does, then run `siqoq demo` |
| `make container-run-native` | Build and run for the host architecture detected via `uname -m`, no emulation |
| `make research-check` | Validate `research/evidence/` records against the schema |

Without the optional extras, tests against the real ONNX/OpenCV, NATS/MQTT, and OpenTelemetry backends are skipped. A base-install run (Python 3.13) on 2026-12-11 gave 160 passed, 4 skipped.

## CI layout

<Mermaid chart={`flowchart LR
  PR["push / pull_request"] --> T["test job"]
  PR --> C["container job"]
  T --> L["ruff"] --> P["pytest + junit"] --> S["siqoq scenario run"] --> B["python -m build"]
  S --> A["artifact siqoq-simulation-evidence"]
  C --> X["buildx amd64 + arm64"] --> R["amd64 smoke: siqoq demo"]`} />

| Workflow | Trigger | Contents |
|---|---|---|
| `ci.yml` | push to main, every PR | test job and container job; duplicate runs for the same PR are cancelled via concurrency |
| `research-evidence.yml` | changes under `research/**` or `scripts/research/**` | `make research-check` |
| `research-evidence-backfill.yml` | every Monday 00:17 UTC, manual dispatch | Backfills GitHub Actions run history as evidence, validates it, and delivers it. With `EVIDENCE_DELIVERY` set to `push` (the current value) it pushes to main; with `pr` it opens a PR from the `bot/research-evidence-backfill` branch |
| `cleanup-merged-branch.yml` | after merge | Cleans up merged branches |

## Simulation regression gate

`tests/test_scenario_catalog.py` runs every entry in `examples/scenarios/catalog.json` and checks the outcome. Any failing entry fails `pytest` and therefore CI, so there is no separate gating job. The catalog has 7 entries.

| Entry | Expected outcome |
|---|---|
| `recorded-video-detection` | success, replays a recorded fixture |
| `simulated-camera-detection` | success, simulated input yields the same event contract |
| `sensor-disconnect` | `FileNotFoundError`, no fabricated events |
| `inference-fallback-on-bad-input` | `ValueError`, a malformed record is not turned into a detection |
| `action-rejected-by-safety-gate` | success, every action is `noop` |
| `scene-single-object`, `scene-multi-step-sequence` | success, deterministic scenes |

The development guide asks that PRs touching `sensors.py`, `policy.py`, `scenario.py`, `actuation.py`, `video_sensors.py`, or `spatial_sensors.py` confirm that CI's `pytest` step and the uploaded `siqoq-simulation-evidence` artifact are green before merging.

## Checking with the CLI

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

There are also `fleet list`, `fleet query`, `skills list`, and `skills classify`. Every option and input file format is listed in the [CLI Reference](/oss/en/siqoq/cli). `trace build` leaves out event metadata by default. `ui serve` binds to `127.0.0.1` and has no authentication, so putting an auth layer in front before exposing it on another address is the operator's job.

## What a green run does and does not prove

| Command | Proves | Does not prove |
|---|---|---|
| `make verify` | Lint clean, unit tests pass, package builds | Any real hardware, device, or network path |
| `siqoq scenario run` | Deterministic simulated/fixture pipeline | Real camera, inference, or actuator behavior |
| `make container` | Images build for both architectures | Behavior on real arm64 hardware (QEMU build only) |

## Rules for hardware work

Hardware support is implemented behind an adapter and ships with a simulator, a fake/mock, or recorded test data, so CI and day-to-day development stay independent of device availability. The real-device classes (`RealGpioAdapter`, `RealLidarSensor`) remain stubs that raise `NotImplementedError` because no dependency has been approved for them.

## Agents and change management

- `AGENTS.md` is the reference for product/architecture boundaries and verification rules. Changes to sensor/event schemas, public APIs, hardware dependencies, cloud/model routing, actuator behavior, or filesystem/network authority are treated as design changes.
- Work on sensors, inference, events, or edge portability follows `.agents/skills/siqoq-sim-to-edge-workflow/SKILL.md`. The skill is marked `verified`, but that covers only the hardware-free simulation/laptop path (including the missing-fixture and malformed-record failure paths).
- Class C/D changes produce a change package from `templates/change/CHANGE.md` and `TASKS.md`.

## Research evidence

`research/evidence/` keeps monthly JSONL records of builds, tests, runtime runs, agent tasks, and similar events. `scripts/research/record-evidence.py` runs a command and appends one record, and `check-research-evidence.py` validates against the OpenForge v1 schema. The rules are to keep simulation/recorded-input evidence separate from physical-device evidence and to preserve failed and partial results.

```bash
python3 -m pip install 'jsonschema==4.25.1'   # same version as CI
python3 scripts/research/record-evidence.py --task "make verify" --event-type test -- make verify
make research-check
```

| Script | Main options and behaviour |
|---|---|
| `record-evidence.py` | `--task` and `--event-type` are required. Event types are `build`, `test`, `install`, `deploy`, `runtime`, `recovery`, `agent_task`, `release`, `benchmark`; `verification` is stored as `test`. `agent_task` needs `--human-interventions` and `--review-corrections`. Also `--environment`, `--attempt` (default 1), `--ci-retries` (default 0), and fixed metadata options such as `--pass-count`. The command goes after `--` |
| `check-research-evidence.py` | `--root` (default current directory). Needs the `jsonschema` package, which is not in the `dev` extra. Only lines registered in `research/evidence/known-invalid.json` by file, line, SHA-256, and reason may fail validation |
| `backfill-actions-evidence.py` | `--repo-root`, `--output-dir`, `--since YYYY-MM-DD`, `--exclude-path` (repeatable), `--dry-run`. Reads run history through `gh api`, skips `(gh_run_id, gh_run_attempt)` pairs already present, and writes only if every record validates |

`record-evidence.py` sets `pass`/`fail` from the command's exit code (`cancelled` on Ctrl+C), and the output location can be changed with the `RESEARCH_EVIDENCE_DIR` environment variable (default `research/evidence`). The environment label is generated from the runner OS and architecture on GitHub Actions, and from the OS and machine name locally. A secret pattern in the task or environment label makes it refuse the record, and secret patterns in string metadata are replaced with `[REDACTED]`. Records are appended, and a newly created file gets mode 0600.

## Model and policy artifact loading rules

`docs/security/model-and-policy-loading.md` sets out, as a draft, the rules a loader must follow before running downloaded model weights or policy/config artifacts: only formats without embedded code (`pickle` and the like are prohibited), pinning by digest or immutable revision, provenance recording, integrity verification before load with a hard failure, a source allowlist, no remote code execution, least privilege, an offline path, and fail-closed behaviour on actuator paths. The signature scheme, a concrete allowlist, and key management are still undecided. Today `OnnxCvInferenceAdapter` opens a local ONNX file as is, and none of these verification steps is implemented yet.

## Completion evidence

- interface or event schema tests
- matching fixture results across simulator/recorded input and physical adapters
- perception → event → decision → action result correlation
- functional parity between accelerator paths and the CPU baseline
- explicit separation between hardware-required work and mock-only verification
