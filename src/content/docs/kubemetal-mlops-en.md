---
title: MLOps Pipelines
description: KubeMetal's model lifecycle — download and staging, host MLX LoRA fine-tuning with verified adapter promotion, serving and the local inference runtime, Prefect evaluation and ingestion, and RAG.
project: KubeMetal
path: kubemetal/mlops
order: 1802
lastModified: 2026-12-27
---

# MLOps Pipelines

> Based on KubeMetal v0.3.8 (released 2026-12-07) · checked 2026-12-27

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

Guardrails apply while training — the training process is paused under memory pressure, on battery (opt-in) and at thermal state `serious` or above (opt-in). See [Performance & Operations](/oss/en/kubemetal/operations).

## 4. Serving and the Local Inference Runtime

MLX Studio keeps two serving modes apart.

- **Existing serving (Serving & Chat sub-tab)**: single-model `mlx_lm.server` / mlx-vlm serving and a chat playground. Default port 8080 (first free port in 8080–8099). An adapter whose manifest no longer matches is refused, and serving can be rolled back to the last configuration that passed its health check. In v0.3.8, however, even when `mlx_lm.server` is started with an adapter, requests that put the model path in `model`, as the chat playground does, are answered by the base model ([#344](https://github.com/dasomel/kubemetal/issues/344)).
- **Local AI runtime (Runtime sub-tab)**: when installed, oMLX is the preferred runtime. It is always started and stopped on `127.0.0.1`, with model-pool load/unload, pin and TTL, maximum concurrency, tiered SSD/RAM KV cache and memory guard settings. Without oMLX, `mlx_lm.server` is the fallback.

Before a model load, a host-resource preflight refuses the load when memory pressure is `critical`, the thermal state is `serious` or above, or the estimated model memory exceeds 90% of the Metal wired limit. The same sub-tab covers the private bridge for K3s pods, a reproducible benchmark including streaming TTFT (exported as an evidence manifest), and KV-cache disk usage inspection with guarded cleanup.

Clients treat the runtime purely as an API endpoint — OpenAI-compatible `http://127.0.0.1:<port>/v1` locally, and inside K3s, once the bridge is on, `http://mac-gpu-service:<bridge-port>/v1`.

Launch options, model-pool management, the API probe, connection profile and diagnostics, cache cleanup and the verification scripts of the local inference runtime are covered separately on [Local Inference Runtime](/oss/en/kubemetal/local-inference).

### Chat Playground

The chat playground on the Serving & Chat sub-tab sends streaming requests to the running server.

- Settings: streaming on/off, temperature (default 0.7), max tokens (default 512), system prompt and preset prompt buttons.
- **RAG context injection** (on by default): before sending, it runs a RAG search (top-K default 3) and prepends at most 3 chunks, 2,000 characters in total, with their sources. A chunk that does not fit is marked as truncated, and if the search fails the message is sent without context. A badge on the sent message shows which sources were injected.
- **Image attachments**: open only while serving with mlx-vlm (drag and drop or paste). `mlx_lm.server` does not take image input.

## 5. Evaluation and Ingestion (Prefect)

The Prefect server runs in K3s and the flow runner on the host. Prefect owns two flows.

- **evaluate**: runs `lm-eval` against the model being served (default task `gsm8k`) and records results in the MLflow experiment `kubemetal-eval`. In v0.3.8, however, the target is the first entry of the serving server's `/v1/models`, so with other MLX models in the Hugging Face cache a model other than the served one can be evaluated ([#345](https://github.com/dasomel/kubemetal/issues/345)).
- **ingest**: collects data from web/RSS, Hugging Face datasets or a local folder, chunks it, indexes it into LanceDB, and optionally backs it up with DVC.

The Orchestration card on the Pipeline tab covers the following.

- **Environment install**: installs Prefect (`pip install -U prefect`) and the evaluation stack (`lm-eval[api]`) into the MLX venv. Refused without an MLX environment and during an environment rebuild.
- **Runner start/stop**: the host flow runner gets the Prefect API address from the port the port-forward actually took.
- **Run an evaluation**: pick the task (default `gsm8k`) and the sample limit (`limit`, at least 1, flow default 8), and the `evaluate` deployment runs against `http://127.0.0.1:<port>/v1` of the serving port. Without port forwarding or a runner it fails and says why.
- **Results and history**: the 5 most recent flow runs and per-run, per-task metrics from the MLflow `kubemetal-eval` experiment.

## 6. Data and RAG (Data Tab)

- The ingestion DAG card, RAG card and DVC card live on the Data tab.
- Default chunking is fixed-length (500 characters, 50 overlap); heading-aware and Python-source-aware chunking are opt-in. The default embedding model is `sentence-transformers/all-MiniLM-L6-v2`.
- Retrieval modes are dense, lexical (BM25), hybrid, exact (exact filename/path match) and auto. Auto explains which mode it picked and routes Korean questions to hybrid. The opt-in local query rewrite falls back to the original query on timeout.
- Every ingestion writes a provenance manifest with source hashes, chunking settings, the embedding model and the device used, and files skipped or unreadable during indexing are reported.
- Ingesting a **different dataset version** into an existing collection is refused (overwrite guard). The app has no override; only running the script directly with `--overwrite-existing` allows it.
- The RAG environment install adds `lancedb`, `sentence-transformers` and `dvc[s3]` to the MLX venv. The index lives in `~/.kubemetal/lancedb`, and the folder to index, the local ingestion folder and the DVC data directory must be under the home directory.
- Web/RSS ingestion URLs must be `http`/`https`, and internal targets such as `localhost`, `.internal`, `.local`, loopback and private addresses are refused.
- Ingested collections can be listed again afterwards.
- **DVC**: commits the data directory (the LanceDB directory by default) and pushes it to the `dvc-repo` bucket on SeaweedFS S3. S3 credentials reach the child process through environment variables, not command arguments. The DVC card shows whether DVC is initialized, the remote URL, the current tag and the list of version tags.

Related: [Architecture](/oss/en/kubemetal/architecture) · [Usage](/oss/en/kubemetal/usage) · [Performance & Operations](/oss/en/kubemetal/operations) · [Local Inference Runtime](/oss/en/kubemetal/local-inference)
