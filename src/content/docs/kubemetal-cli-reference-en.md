---
title: Make Targets & Scripts Reference
description: Every make target and variable in the KubeMetal repository, the environment variables, and the operations and evaluation scripts you run outside the app, in one reference.
project: KubeMetal
path: kubemetal/cli-reference
order: 1808
lastModified: 2026-12-28
---

# Make Targets & Scripts Reference

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

When working with KubeMetal from source, `make help` is the entry point and the Makefile recipes are canonical. Inside the app the cluster VM size is derived from host RAM, but the Makefile's `cluster-up` uses the 64GB-host values (6 CPU / 12GB). Running plain `make` runs `help`.

## Development and Build

| Target | What it does |
|---|---|
| `install` | install frontend dependencies (pnpm) |
| `dev` | run the app in dev mode; vite starts through `beforeDevCommand` |
| `free-dev-port` | clean up only this project's leftover vite holding port 5173 (runs before `dev`) |
| `build` | `.app` + `.dmg` release bundle (`pnpm tauri build`) |
| `bin` | the executable only, without a bundle (`src-tauri/target/release/kubemetal`); always built through the tauri CLI |
| `app` | `.app` only (no dmg, safe in a headless shell); signs with a codesigning identity from the keychain when one exists |
| `install-app` | `app`, then replace `/Applications/KubeMetal.app` |
| `clean-light` | remove frontend output and the kubemetal crate fingerprint only (dependency cache kept); runs before `build`/`bin`/`app` |
| `clean` | remove the whole release build cache (full rebuild) |

## Tests and Quality Gates

| Target | What it does |
|---|---|
| `check` | `cargo check` |
| `test-frontend` | TypeScript compile + Node frontend regression tests |
| `test` | `test-frontend` + Rust library tests + Python (RAG, MLX, support bundle, CuMetal, kagent) + air-gap bundle-manifest and SBOM/digest-lock + simulated GPU + kubeconfig port-repair tests |
| `lint` | rustfmt check, clippy (`-D warnings`), tsc, DESIGN.md token lint, IPC type check, app-version and Tauri pair-version checks, Colima profile test, cross-object reference check of the K8s manifests (`scripts/ci/check_manifests.py`; also the `render.sh` output when `kubectl` is present) |
| `fmt` | apply rustfmt |
| `license-check` | bundled-dependency license policy gate (with self-test) |
| `verify` | `test` + `lint` + `license-check` + web build — the completion gate |
| `test-e2e` | synthetic data → fine-tune → kagent diagnosis → coding patch E2E suite |
| `vuln-check` | trivy HIGH/CRITICAL vulnerability scan (needs network, not part of `verify`) |
| `supply-chain-check` | cargo-deny Rust advisory and source policy check (needs network) |

## License and Dependency Reports

These are report tools for people to review, not gates.

| Target | What it does |
|---|---|
| `dependency-diff [BASE=<ref>] [TARGET=<ref>]` | dependency and license diff across an upgrade (default: previous tag..HEAD; builds in a git worktree, so it needs network) |
| `runtime-license-inventory [VENV=<path>] [OUT_DIR=<dir>]` | license inventory of the runtime packages installed in the user's MLX venv |
| `model-license-check MODELS="org/a org/b"` or `MODELS_FILE=<file>` | look up the licenses of model weights through the Hugging Face API (error if neither is given) |

## Cluster

| Target | What it does |
|---|---|
| `cluster-up` | start the dedicated-profile Colima (vz, virtiofs, 6 CPU / 12GB, pinned K3s API port) |
| `cluster-down` | stop Colima |
| `cluster-repair` | rewrite a kubeconfig whose stored K3s API port changed with the value measured on the running VM, then check it is stable |
| `status` | Colima status (JSON) and the pod list |
| `forward` | start 5001 MLflow / 8333 S3 / 8888 Filer / 8090 kagent UI port-forwards in the background and print each address's HTTP status |
| `forward-stop` | kill those port-forward processes |
| `sim-gpu-up GPUS=<1..8>` | advertise a scheduling-only fake `nvidia.com/gpu` on the managed node (default 1) |
| `sim-gpu-status` | what the node really reports for `nvidia.com/gpu` |
| `sim-gpu-verify` | check that a request of 1 → Running and N+1 → Pending |
| `sim-gpu-down` | withdraw the advertisement |

## Deployment and Integration

| Target | What it does |
|---|---|
| `preflight` | print reachability, StorageClasses, the ArgoCD Application owning the target namespace, Kyverno Enforce policies and host interfaces overlapping the node subnet (bridge candidates) |
| `render` | render the target-specific manifests to stdout only |
| `provision` | create the namespace, then apply the rendered manifests |
| `kagent-up` | install the kagent CRD chart → kagent chart (with the lightweight values) |
| `provision-all` | `provision` + `kagent-up` |
| `remote-reader-up REMOTE_CONTEXT=<context>` | connect an external cluster for L0 remote read |
| `remote-reader-down REMOTE_CONTEXT=<context>` | remove the remote-read connection from both clusters |
| `export-gitops NARWHAL_DIR=<path>` | drop only the rendered manifests and the ArgoCD Application file into the GitOps repository (no push, `BRIDGE_HOST` required) |

When `export-gitops` finishes, it prints the steps left for a person in the GitOps repository (enable `kubemetal` in values, add the images to the air-gap list, push).

### Deployment Variables

| Variable | Default | Meaning |
|---|---|---|
| `CONTEXT` | `colima-<profile>` | target kubeconfig context |
| `NAMESPACE` | `default` for the managed context, otherwise `kubemetal` | target namespace |
| `BRIDGE_HOST` | — | required for external clusters; the verified host bridge address |
| `STORAGE_CLASS` | the target's default StorageClass | StorageClass for PVCs |
| `IMAGE_REGISTRY` | — | internal registry/mirror that Docker Hub images are redirected to |
| `KUBEMETAL_COLIMA_PROFILE` | value in `scripts/colima-profile.txt` | managed Colima profile; names `default`, `colima` and anything starting with `colima-` are refused |

When the managed context is the target, rendering keeps the base bridge (`host.lima.internal`); otherwise it substitutes `BRIDGE_HOST`.

## Verification and Measurement

| Target | What it does |
|---|---|
| `verify-airgap` | verify the SBOMs, then confirm offline startup with an `imagePullPolicy: Never` probe |
| `airgap-sbom` | generate SPDX, digest and license evidence for the downloaded bundle images (needs syft, no pull) |
| `verify-airgap-sbom` | offline check of SBOM sha256 and digest lock |
| `verify-support-bundle BUNDLE=<dir> [MANIFEST_SHA256=<hex>]` | offline support bundle verification |
| `storage-benchmark STORAGE_BENCH_ARGS='--directory /tmp --size-mib 1'` | temporary-file write+fsync/read measurement, JSON output (use `-s` to hide the recipe echo) |

## Optional Developer Tools (CodeGraph)

These work only when the CodeGraph CLI is installed; otherwise they print install guidance and stop.

| Target | What it does |
|---|---|
| `index-code` | index codebase symbols and refresh the knowledge graph |
| `analyze-code` | index status and a symbol impact report |
| `serve-codegraph` | start the CodeGraph MCP server for AI agents |

## Environment Variables

| Variable | Read by | Meaning |
|---|---|---|
| `KUBEMETAL_COLIMA_PROFILE` | app, Makefile, scripts | managed Colima profile name (same constraints as above) |
| `KUBEMETAL_PYTHON` | app (MLX environment setup) | absolute path of the Python interpreter to use instead of the scan. Its version is still measured, and a value below 3.11 or a bad path is an error with no fallback. The way to use a pre-release Python on purpose, which the scan never picks |
| `AIRGAP_DIR` | air-gap download and install scripts | bundle directory (default `~/.kubemetal/airgap`) |
| `AIRGAP_ALLOW_UNVERIFIED=1` | offline install script | install a bundle without `manifest.sha256` with no integrity check. The default is to abort, and the `digests.lock`/SBOM checks are required regardless. A bundle made before v0.3.9 (no rendered `manifests/kubemetal-stack.yaml`) is refused whatever this value is; download it again on an internet-connected Mac that has `kubectl` |

## Scripts You Run Outside the App

Scripts the app runs internally can also be run directly. The local inference verification scripts are listed on the [Local Inference Runtime](/oss/en/kubemetal/local-inference) page.

### RAG and Data

```bash
# index / query / DVC commit (run with the MLX venv's Python)
python scripts/rag/rag_host.py index --docs-dir <dir> [--collection default] [--chunking fixed|heading|python|source]
python scripts/rag/rag_host.py query --query "<question>" [--top-k 3] [--mode dense|auto|lexical|hybrid|exact] [--rewrite]   # CLI default mode is dense
python scripts/rag/rag_host.py dvc-commit --data-dir <dir> [--bucket dvc-repo]

# ingestion pipeline
python scripts/data/ingest_host.py --source-type web|rss|hf|local --source-path <URL, dataset or folder> \
  [--chunk-size 500] [--chunk-overlap 50] [--dvc-backup] [--overwrite-existing]
```

- The default LanceDB path is `~/.kubemetal/lancedb`, the default embedding model is `sentence-transformers/all-MiniLM-L6-v2`, and the default DVC remote is the `dvc-repo` bucket at `http://127.0.0.1:8333` (SeaweedFS S3).
- S3 credentials come from the `KUBEMETAL_S3_ACCESS_KEY` / `KUBEMETAL_S3_SECRET_KEY` environment variables, not arguments.

There are retrieval-quality evaluation tools as well. Neither downloads a model.

| Script | Purpose |
|---|---|
| `scripts/rag/eval_retrieval.py` | recall@k, binary nDCG@k, MRR and per-query-type latency over a labeled query set (stdlib only; `--ks` defaults to 1,3,5, `--chunking` is fixed, heading or both, `--json` output) |
| `scripts/rag/eval_compare.py` | offline production retrieval comparison (`--fixture`, `--model-path`, `--repeats` default 5) |

### CuMetal (Experimental)

| Script | Purpose |
|---|---|
| `scripts/cumetal/matrix/run_matrix.sh <out.json> [probe …]` | CUDA compatibility matrix. Builds every probe through AOT (`cumetalc`) and JIT (clang CUDA), runs it 3 times and classifies fail-closed (a successful compile alone is never "supported"). Also writes a `.md` summary next to the JSON |
| `scripts/cumetal/benchmark/run_benchmark.py` | opt-in SGEMM timing. It takes no GPU reservation, so run it only on an idle Mac |
| `scripts/cumetal/regression/compare.py <before.json> <after.json> <out.json>` | offline comparison of two preserved matrix results and their evidence (no compiler, CuMetal, GPU or network) |

Related: [App Setup & Installation](/oss/en/kubemetal/getting-started) · [Performance & Operations](/oss/en/kubemetal/operations) · [External Cluster Integration](/oss/en/kubemetal/integration)
