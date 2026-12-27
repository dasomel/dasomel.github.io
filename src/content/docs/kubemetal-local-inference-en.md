---
title: Local Inference Runtime
description: The oMLX/mlx-lm runtime layer on MLX Studio's Runtime sub-tab — runtime detection and capabilities, launch options, model-pool management, load preflight, API probe, connection profile and diagnostics, KV-cache cleanup, the K3s bridge, benchmarks and verification scripts.
project: KubeMetal
path: kubemetal/local-inference
order: 1807
lastModified: 2026-12-28
---

# Local Inference Runtime

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

This page covers the local inference runtime layer added in v0.3.0. Existing single-model serving (`mlx_lm.server` / mlx-vlm on the Serving & Chat sub-tab) stays as it is, and oMLX, when installed, is preferred as the multi-model runtime. oMLX is not a hard dependency: KubeMetal only detects it and never installs or upgrades it.

<Mermaid chart={`flowchart TB
  APP["Local clients<br/>agents · apps"] --> API["Local AI API boundary<br/>127.0.0.1:port"]
  POD["K3s workloads"] --> BR["mac-gpu-service → KubeMetal relay"]
  BR --> API
  API --> OMLX["oMLX (preferred)<br/>multi-model · tiered KV cache"]
  API --> MLXLM["mlx_lm.server (fallback)"]
  OMLX --> METAL["MLX / Metal<br/>unified memory"]
  MLXLM --> METAL`} />

## Runtime Adapters and Capabilities

The app knows two runtimes. The capabilities below are what the app **advertises** per runtime; whether a live endpoint really supports them is checked separately by the API probe on the Ops card.

| Runtime | Default port | Advertised capabilities | Install |
|---|---|---|---|
| **oMLX** | 8000 | OpenAI chat and Responses, Anthropic messages, embeddings, rerank, multi-model, load/unload, pinning, TTL, continuous batching, tiered KV cache, MCP | macOS app (`~/.omlx/bin/omlx`) or the Homebrew `jundot/omlx` tap (`brew install jundot/omlx/omlx`) |
| **mlx-lm** | 8080 | OpenAI chat | Installed by the MLX environment setup |

- The oMLX executable is looked up as `omlx` on the CLI search path, then `~/.omlx/bin/omlx`, `/opt/homebrew/bin/omlx` and `/usr/local/bin/omlx`.
- The shared runtime lifecycle (start/stop) only handles oMLX. mlx-lm stays on the existing Serving & Chat path.
- The runtime readiness card on the **Environment** sub-tab shows the oMLX detection result (version and executable path), install guidance and the last managed-runtime exit. An oMLX that is not installed shows as "Optional · not installed", not as an error.

## Launch Options

The values set on the runtime card of the **Runtime** sub-tab become `omlx serve` arguments as-is.

| Item | `omlx serve` argument | UI default | Constraint |
|---|---|---|---|
| Host | `--host 127.0.0.1` | fixed | cannot be changed |
| Port | `--port` | 8000 | — |
| Model directory | `--model-dir` | `~/.kubemetal/models` | an existing directory under the home directory |
| Max concurrent requests | `--max-concurrent-requests` | 4 | 1–1024 |
| Tiered KV cache | `--no-cache` when off | on | — |
| SSD cache path | `--paged-ssd-cache-dir` | `~/.omlx/cache` | under the home directory |
| SSD cache max size | `--paged-ssd-cache-max-size` | 20GB | digits, `.` and `K` `M` `G` `T` `B` only |
| Hot RAM cache max size | `--hot-cache-max-size` | 4GB | same as above |
| Memory guard | `--memory-guard <tier>` | `balanced` | one of `off`, `safe`, `balanced`, `aggressive` |

`omlx serve` has no pin flag, so pinning is set through the admin API after start. Runtime output goes to `~/.kubemetal/logs/omlx.log`, which the diagnostics read.

### Ownership Rules

- A second start is refused while an app-managed runtime is already running.
- If an inference server already answers on the requested port, the app does not take ownership of that process and refuses to start.
- Stop sends SIGTERM only to a process the app started in this session and whose PID it owns. If it does not exit within 90 seconds, an error says it is still shutting down and ownership is kept. The card has Stop and Restart buttons.
- Only one oMLX start, stop or revert runs at a time.

### Start History and Revert

- oMLX starts are kept, together with MLX serving, in the history of the last 20 starts, and the runtime card can revert to one after a confirmation.
- Only a start whose `/health` answered 200 is marked verified. An unverified entry needs an extra warning to be confirmed.
- A revert checks the target's paths, options and port first, so a refused one leaves the running server untouched. If the target does not start, the app tries to start the previous configuration again.
- oMLX servers are not covered by the unresponsive-server notice.

### API Key

The API key lives only in UI memory (the session); it is never put in process arguments, logs or generated profiles.

- `/v1/*` requests send it as an `Authorization: Bearer` header.
- oMLX `/admin/api/*` does not accept the bearer token and authenticates with a session cookie, so the app logs in first and then sends admin requests with the cookie.
- If no key is set on the server yet, admin requests fail and show oMLX's own message. Setting the first key is a one-time step the user does on oMLX's own admin page; KubeMetal never calls the key-setup endpoint.

## Model Pool

The model pool on the runtime card shows the models the running runtime reports, their load state, pinned/default flags and aliases. The list reads the admin API first and falls back to unauthenticated `/v1/models` when there is no key or the login fails.

| Action | Detail |
|---|---|
| Load / unload | A host-resource preflight (below) runs before a load; a denied load is never sent |
| Pin / unpin | Pin the model in the pool |
| Set default | Mark the default model |
| TTL | Idle TTL in seconds |
| Alias | up to 128 characters, no line breaks |

Setting changes are sent as **sparse updates**: unchanged fields are not sent as JSON `null`, so changing one setting does not reset the others.

### Model Load Preflight

The estimated memory is the model size the runtime reports, or the estimate in the request when there is none.

| Condition | Decision |
|---|---|
| Memory pressure `critical` | deny |
| Thermal state `serious` / `critical` | deny |
| Estimated model memory above 90% of the Metal wired limit (`iogpu.wired_limit_mb`) | deny |
| Memory pressure `warn` or unmeasurable (`unknown`) | warn and continue |
| Thermal state `fair` | warn and continue |
| Fine-tuning in progress | warn and continue (also warns when the estimate exceeds half of the guarded budget) |

Warnings are prepended to the load result message.

## Ops Card

### API Capability Probe

Sends a one-token request to four paths on the given endpoint — `/v1/chat/completions`, `/v1/messages`, `/v1/embeddings` and `/v1/rerank`. Anything other than 404/405 counts as the route being present (auth, model and validation errors also prove the route exists), and the result shows the status code and a response excerpt next to the advertised capability.

### Connection Profile

Builds connection values so agents and apps treat the runtime purely as an API endpoint. The host endpoint must start with `http://127.0.0.1:` or `http://localhost:`; anything else is refused.

```text
OPENAI_BASE_URL=http://127.0.0.1:<port>/v1
OPENAI_API_KEY=<set-at-runtime>          # only when a key is configured
ANTHROPIC_BASE_URL=http://127.0.0.1:<port>  # only for runtimes that advertise Anthropic messages
ANTHROPIC_API_KEY=<set-at-runtime>       # same runtimes, only when a key is configured
```

When the bridge is on, the K3s base URL is shown as well. The profile never holds a real key, and it notes that tool-calling support is an inference capability, separate from authorization to execute tools.

### Runtime Diagnostics

Reads the last 512 KiB of `~/.kubemetal/logs/omlx.log` for known patterns and shows the Metal wired limit and physical memory alongside. Each finding carries the most recent matching line as evidence.

| Code | Severity | Meaning |
|---|---|---|
| `metal-oom` | critical | Metal out of memory |
| `prefill-memory-guard` | warning | a long-context request hit the prefill memory guard |
| `metal-cap-conflict` | warning | Metal wired-limit conflict (the app does not change this sysctl) |
| `tiered-cache-evidence` | info | tiered/prefix cache reuse observed |
| `model-eviction-evidence` | info | model or cache eviction observed |
| `no-known-runtime-alerts` | info | no known pattern — not a statement that the runtime is healthy |

### KV-Cache Inspection and Cleanup

- **Inspect**: recursively counts size, files and directories of the cache directory. Symbolic links are not followed, and unreadable entries mark the result as partial.
- **Cleanup**: only files older than the retention period (default 168 hours, minimum 1 hour). A dry-run preview of the candidate file count and size comes first, and the real delete button opens only after it. Cleanup is unavailable while an app-managed runtime is running.
- The cleanup path must be under the home directory, the home directory itself is refused, and one path component must be `cache` or contain `kv-cache`/`kv_cache`.

The cache is treated as a disposable performance artifact, never as model provenance or conversation history. The cache compatibility check (a backend command) says to treat the cache as cold whenever the runtime, runtime version, model id, revision, digest, quantization or cache format version changed or is unknown.

## K3s Bridge

The bridge card takes the bind host (default `127.0.0.1`), the bridge port (default 18000) and the target loopback port (default 8000) separately. A TCP relay inside the app connects `<bind host>:<bridge port>` to `127.0.0.1:<target port>` byte for byte, so OpenAI and Anthropic streaming pass through unchanged.

- The bind host must be an IP literal and is accepted **only if it is loopback or exactly the deploy target's verified bridge address**. Other private addresses are refused because they may be a real LAN interface.
- On colima (vz), `host.lima.internal:<bridge port>` inside the VM reaches a relay bound to loopback.
- One bridge at a time, and port 0 is refused. The base URL for K3s clients is `http://mac-gpu-service:<bridge port>/v1`.

## Benchmark

The benchmark card takes the runtime, endpoint, model, request count, concurrency, streaming, cache state (`cold` / `warm` / `ssd-restore` / `unknown`) and model provenance (repo, revision, digest, quantization, runtime PID, cache path), and **builds the CLI command to copy**. The measurement itself is done by a stdlib-only script, so it also runs offline.

```bash
python3 scripts/mlx/benchmark_local_inference.py \
  --runtime omlx --endpoint 'http://127.0.0.1:8000' --model '<model id>' \
  --requests 8 --concurrency 1 --cache-state warm --stream \
  --output evidence/local-inference/omlx-warm-c1.json
```

With `--stream` it also measures TTFT over SSE. The default prompt is a short Kubernetes explanation request and `--max-tokens` defaults to 128.

## Verification Scripts

The repository ships on-device verification scripts. None of them starts the runtime itself; start it from the app first.

| Script | Purpose |
|---|---|
| `scripts/mlx/benchmark_local_inference.py` | throughput, latency and TTFT, JSON evidence output |
| `scripts/mlx/compare_local_inference_benchmarks.py <baseline> <candidate>` | compares two results per metric (never collapsed into one score). Latency and throughput regression tolerance defaults to 15%; a different measurement profile fails the comparison (`--allow-profile-difference` turns it into a warning) |
| `scripts/mlx/verify_omlx_multi_model.py --model-a … --model-b …` | repeats load → request → switch → unload for two models through HTTP APIs only (`--cycles` default 2) |
| `scripts/mlx/run_local_inference_acceptance.sh` | runs the static gate (`make verify`, skipped with `SKIP_STATIC=1`) through benchmark, multi-model and (optional) bridge checks in one go; tuned with environment variables such as `RUNTIME`, `ENDPOINT`, `MODEL_A`, `MODEL_B`, `CACHE_STATE`, `RUN_BRIDGE`, `EVIDENCE_DIR` |
| `scripts/mlx/verify_local_inference_bridge.sh` | calls the same service from macOS loopback, the bridge address and inside the Colima VM (`TARGET_PORT`, `BRIDGE_HOST`, `BRIDGE_PORT`) |
| `scripts/mlx/verify_local_inference_airgap.sh` | checks that the loopback runtime works without DNS, proxy or model hub |
| `scripts/mlx/evidence_export.py` (`export` / `verify`) | exports an evidence manifest to a file and verifies it against the originals (runs no collector) |

Related: [MLOps Pipelines](/oss/en/kubemetal/mlops) · [Performance & Operations](/oss/en/kubemetal/operations) · [System Architecture](/oss/en/kubemetal/architecture)
