---
title: MLOps Pipelines
description: KubeMetal's model lifecycle — download and staging, host MLX LoRA fine-tuning with verified adapter promotion, serving and the local inference runtime, Prefect evaluation and ingestion, and RAG.
project: KubeMetal
path: kubemetal/mlops
order: 1802
lastModified: 2026-12-28
---

# MLOps Pipelines

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

This is the lifecycle from downloading a model to fine-tuning, serving and evaluating it in KubeMetal. All heavy computation happens on the macOS host; tracking and storage happen in MLflow and SeaweedFS inside K3s.

<Mermaid chart={`flowchart LR
  HF["Hugging Face<br/>search"] --> DL["Staged download<br/>~/.kubemetal/model-downloads"]
  DL --> PROMO["Promote when complete<br/>~/.kubemetal/models"]
  PROMO --> UP["SeaweedFS S3 upload<br/>+ MLflow registration"]
  PROMO --> FT["MLX LoRA fine-tune<br/>(host)"]
  FT --> STG["Adapter staging<br/>manifest verify → promote"]
  STG --> SRV["Serving<br/>mlx_lm.server / oMLX"]
  SRV --> EVAL["Prefect evaluate<br/>lm-eval → MLflow"]
  FT -.-> LOG["MLflow<br/>kubemetal-finetune"]`} />

## 1. Model Download (Model Hub)

- Search Hugging Face, or jump straight to a preset for your memory band (16GB → 1–4B class, 32–48GB → 7–14B class, 64GB or more → 32B class or above, based on `mlx-community` 4-bit models). Sizes in search results are labelled as weight estimates.
- Downloads run in a per-attempt staging directory and are promoted to `~/.kubemetal/models/` only after every file has transferred. An existing name is refused, never overwritten.
- When a download starts, the real total size is computed and shown, and it does not start if the disk lacks room.
- Each file is retried and resumed; a failure does not delete files already fetched. Downloading the same model again resumes when the repository commit is unchanged. Failure reasons (curl exit code, HTTP status, error text) are shown as-is.
- A kept staging attempt can be removed one at a time from the **Download staging** card, after a confirmation that shows its ID, size and repository. An attempt used by a download of this or another KubeMetal instance is refused. For an attempt with no stopped-transfer record, the dialog also warns that an older KubeMetal build or a curl that is still exiting may be writing to it. A download starts only after taking a `flock` lock on the staging root, so it fails if `~/.kubemetal` is on a file system without `flock` support.
- A downloaded model can be uploaded to SeaweedFS S3 and registered in the MLflow Model Registry. Large uploads are streamed, and since v0.3.5 SeaweedFS stores its data on a persistent volume (PVC).

## 2. Preparing a Dataset

- mlx-lm training needs `train.jsonl` and `valid.jsonl` in the data folder. MLX Studio checks the folder and required files before starting and refuses with a reason when they are missing.
- To try the path on a fresh Mac, you can create a small sample dataset at `~/.kubemetal/datasets/smoke`. It is a pipeline smoke sample, not real training data, and an existing folder is never overwritten.
- Vision (mlx-vlm) training reads `train.jsonl` (optionally `valid.jsonl`) with images referenced by path.

## 3. Fine-Tuning (MLX Studio → Training)

| Item | Text (mlx-lm) | Vision (mlx-vlm) |
|---|---|---|
| Execution | Host process, LoRA | `mlx_vlm.train` (mlx-vlm 0.8.1 or later) |
| Resume from checkpoint | Resumes from a verified checkpoint | Shown as unavailable |
| Quantized models | — | Rejected before the run starts |
| Tracking | MLflow experiment `kubemetal-finetune` | Same |

Training output is not used directly.

1. Each attempt writes to `~/.kubemetal/adapter-staging/<attempt_id>/out/`.
2. Exit code 0, the expected output report and sha256 manifest verification must all pass.
3. The result is promoted exclusively to `~/.kubemetal/adapters/<name>`. Existing names are refused, and failed or stopped staging is kept.

This is the only fine-tune path. The fine-tune button on the Pipeline tab's Orchestration card starts the same in-app run, and the Prefect fine-tune flow was removed in v0.3.0. A staging card shows every attempt and its state read-only. A promoted adapter directory can be deleted from the LoRA fine-tune card; one used by serving, the last known good serving configuration or training is refused.

A fine-tuning run counts as finished only when all of its processes have exited. Until then it shows as stopping, and a new run, an MLX environment rebuild and the GPU benchmark are refused. If a leftover process cannot be identified, the app shows the error and waits until it exits or you end it outside the app.

Guardrails apply while training — the training process is paused under memory pressure, on battery (opt-in) and at thermal state `serious` or above (opt-in). See [Performance & Operations](/oss/en/kubemetal/operations). The guardrail history also records orphaned-process termination, MLflow run cleanup and unexpected training exits. At startup the app looks for MLX processes left over from an earlier session and records the result there; it does not stop them. After the Mac wakes from sleep, the training and serving tabs say when a process has not been confirmed yet.

## 4. Serving and the Local Inference Runtime

MLX Studio keeps two serving modes apart.

- **Existing serving (Serving & Chat sub-tab)**: single-model `mlx_lm.server` / mlx-vlm serving and a chat playground. Default port 8080 (first free port in 8080–8099). An adapter whose manifest no longer matches is refused. Since v0.3.9, adapter serving with `mlx_lm.server` goes through the app's launcher, which applies the adapter to requests that put the served model path in `model`, as the chat playground does; serving fails if the app cannot show that the adapter was applied. Earlier versions could answer with the base model while showing the adapter as served ([#344](https://github.com/dasomel/kubemetal/issues/344)), so test again anything you judged from adapter answers in those versions.
- **Local AI runtime (Runtime sub-tab)**: when installed, oMLX is the preferred runtime. It is always started and stopped on `127.0.0.1`, with model-pool load/unload, pin and TTL, maximum concurrency, tiered SSD/RAM KV cache and memory guard settings. Without oMLX, `mlx_lm.server` is the fallback.

Before a model load, a host-resource preflight refuses the load when memory pressure is `critical`, the thermal state is `serious` or above, or the estimated model memory exceeds 90% of the Metal wired limit. The same sub-tab covers the private bridge for K3s pods, a reproducible benchmark including streaming TTFT (exported as an evidence manifest), and KV-cache disk usage inspection with guarded cleanup.

Clients treat the runtime purely as an API endpoint — OpenAI-compatible `http://127.0.0.1:<port>/v1` locally, and inside K3s, once the bridge is on, `http://mac-gpu-service:<bridge-port>/v1`.

Launch options, model-pool management, the API probe, connection profile and diagnostics, cache cleanup and the verification scripts of the local inference runtime are covered separately on [Local Inference Runtime](/oss/en/kubemetal/local-inference).

### Serving History and Revert

- The app keeps the last 20 server starts (MLX and oMLX together) in `~/.kubemetal/serving-config-history.json`, across app restarts. You can revert to any entry after a confirmation.
- An MLX server is marked verified only if it answers a one-token test request within 3 minutes. **Revert to Previous** uses the newest verified entry that differs from the current one; an unverified entry needs an extra warning to be confirmed.
- If the target configuration does not start, the app tries to start the previous one again.

### Unresponsive-Server Notice

MLX Studio tells you when a verified mlx-lm or mlx-vlm server fails to answer `/v1/models` 3 times in a row (15-second interval). It only notifies: the app does not stop or restart the server by itself, and the stop button in the notice asks for confirmation. A server that did not answer the test request within about 3 minutes of starting is not watched, and neither are oMLX servers.

### Chat Playground

The chat playground on the Serving & Chat sub-tab sends streaming requests to the running server.

- Settings: streaming on/off, temperature (default 0.7), max tokens (default 512), system prompt and preset prompt buttons.
- **RAG context injection** (on by default): before sending, it runs a RAG search (top-K default 3) and prepends at most 3 chunks, 2,000 characters in total, with their sources. A chunk that does not fit is marked as truncated, and if the search fails the message is sent without context. A badge on the sent message shows which sources were injected.
- **Request timeouts**: adjustable limits, by default 60s for the first response (TTFT; 5–600s) and 30s for a stalled stream (5–300s) when streaming, and 600s for the whole reply (5–3600s) when not. A request much slower than that model's usual latency (5 or more samples) is marked. Only playground requests are measured.
- **Image attachments**: open only while serving with mlx-vlm (drag and drop or paste). `mlx_lm.server` does not take image input.

## 5. Evaluation and Ingestion (Prefect)

The Prefect server runs in K3s and the flow runner on the host. Prefect owns two flows.

- **evaluate**: runs `lm-eval` (default task `gsm8k`) against the `mlx_lm.server` the app itself started, with exactly the model and adapter it serves, and records results in the MLflow experiment `kubemetal-eval`. Servers started by hand or left from an earlier app session, oMLX and mlx-vlm cannot be evaluated; restart serving from MLX Studio. The server is checked before and after the run, and if it cannot be confirmed the evaluation fails and records nothing. Earlier versions could evaluate a model other than the served one ([#345](https://github.com/dasomel/kubemetal/issues/345)), so re-run evaluations recorded then before relying on their numbers.
- **ingest**: collects data from web/RSS, Hugging Face datasets or a local folder, chunks it, indexes it into LanceDB, and optionally backs it up with DVC (for v0.3.9 or older, see the warning under DVC below).

The Orchestration card on the Pipeline tab covers the following.

- **Environment install**: installs Prefect (`pip install -U prefect`) and the evaluation stack (`lm-eval[api]`) into the MLX venv. Refused without an MLX environment and during an environment rebuild.
- **Runner start/stop**: the host flow runner gets the Prefect API address from the port the port-forward actually took. A runner started before the update may still be running although the app shows it as not running and cannot stop it; end it with `pkill -f 'scripts/prefect/host_runner\.py'`, then start it again from the app.
- **Run an evaluation**: pick the task (default `gsm8k`) and the sample limit (`limit`, at least 1, flow default 8), and the evaluation deployment (`served-model`) runs against `http://127.0.0.1:<port>/v1` of the port the app is serving on. Without port forwarding or a runner it fails and says why.
- **Results and history**: the 5 most recent flow runs and per-run, per-task metrics from the MLflow `kubemetal-eval` experiment.

## 6. Data and RAG (Data Tab)

- The ingestion DAG card, RAG card and DVC card live on the Data tab.
- Default chunking is fixed-length (500 characters, 50 overlap); heading-aware and Python-source-aware chunking are opt-in. Heading-aware chunking splits an over-budget table between rows and repeats the header in each piece. The default embedding model is `sentence-transformers/all-MiniLM-L6-v2`.
- Retrieval modes are dense, lexical (BM25), hybrid, exact (exact filename/path match) and auto. Auto explains which mode it picked and routes Korean questions to hybrid (v0.3.9 recognizes more question forms). Lexical and hybrid search also find identifiers followed by Korean particles (e.g. `D26은`), decomposed Hangul and full-width letters; dense search is unchanged. The opt-in local query rewrite falls back to the original query on timeout.
- Every ingestion writes a provenance manifest with source hashes, chunking settings, the embedding model and the device used, and files skipped or unreadable during indexing are reported.
- Ingesting a **different dataset version** into an existing collection is refused (overwrite guard). The app has no override; only running the script directly with `--overwrite-existing` allows it.
- The RAG environment install adds `lancedb`, `sentence-transformers` and `dvc[s3]` to the MLX venv. The index lives in `~/.kubemetal/lancedb`, and the folder to index, the local ingestion folder and the DVC data directory must be under the home directory.
- Web/RSS ingestion URLs must be `http`/`https`, and internal targets such as `localhost`, `.internal`, `.local`, loopback and private addresses are refused.
- Ingested collections can be listed again afterwards.
- **DVC**: commits the data directory (the LanceDB directory by default) and pushes it to the `dvc-repo` bucket on SeaweedFS S3. S3 credentials reach the child process through environment variables, not command arguments. The DVC card shows whether DVC is initialized, the remote URL, the current tag and the list of version tags.
  - **Do not trust a DVC backup shown as successful on v0.3.9 or older** ([#386](https://github.com/dasomel/kubemetal/issues/386)). When you back up a folder, including the default LanceDB directory, the inner `dvc add` fails and the `dvc push` with nothing to upload is reported as success, so the data never reaches the remote. The automatic backup of the ingest job does not check `dvc add` either. **Copy the data folder yourself before you delete any original.** The fix is on main and not released yet.

Related: [Architecture](/oss/en/kubemetal/architecture) · [Usage](/oss/en/kubemetal/usage) · [Performance & Operations](/oss/en/kubemetal/operations) · [Local Inference Runtime](/oss/en/kubemetal/local-inference)
