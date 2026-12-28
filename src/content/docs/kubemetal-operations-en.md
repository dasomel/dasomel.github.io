---
title: Performance & Operations
description: Memory-pressure, battery and thermal guardrails with pre-start resource gates, recommended model sizes by memory, the health panel and support bundles, cluster repair and quality gates.
project: KubeMetal
path: kubemetal/operations
order: 1804
lastModified: 2026-12-28
---

# Performance & Operations

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

The K8s VM and host MLX work share Apple Silicon unified memory, so operating KubeMetal centers on guardrails: "don't start new work when resources are already in a bad state, and pause training that is already running".

## After Updating to v0.3.9

If you are coming from v0.3.8 or earlier, check the following.

1. **Rebuild air-gap bundles** — a bundle made with an earlier version is refused before anything is changed. Download the packages again on the internet-connected machine. That machine needs `kubectl` (and syft for the SBOMs).
2. **Re-test fine-tuned adapters** — in earlier versions, serving an adapter with mlx-lm could answer with the base model while showing the adapter as served. Test again anything you judged from adapter answers.
3. **Re-run evaluations** — earlier evaluations could measure a different model from the one being served. Re-run them before relying on recorded numbers.
4. **End a Prefect runner started before the update, then start it again** — the app shows it as not running and cannot stop it, but the process may still be alive. End the `host_runner.py` process in Terminal, then start the runner again from the app.
   ```bash
   pkill -f 'scripts/prefect/host_runner\.py'
   ```
5. **Check a cluster installed from an old bundle** — earlier installs also applied files that are not part of the stack. In the cluster you installed into (context `colima-kubemetal`, or `colima` if you installed with 0.2.x or earlier):
   - Remove the Deployment `e2e-broken-nginx` in namespace `default` if present.
   - For the Agent `security-agent` in namespace `kagent`: if you had enabled it in the app, turn it off and on again to restore the app's definition. Otherwise remove it with `kubectl --context <context> delete agent.kagent.dev security-agent -n kagent`.

## Recommended Model Size by Memory

These are the bands used by the Model Hub guide card (search presets for `mlx-community` 4-bit instruct models).

| Host memory | Recommended size | App-recommended VM size |
|---|---|---|
| 16GB class | 1–4B class | 4GB / 2 CPU |
| 32–48GB | 7–14B class | 8GB / 4 CPU |
| 64GB or more | 32B class or above | 12GB / 6 CPU |

Memory given to the VM is memory host MLX can no longer use. Compute runs outside the VM, so there is no reason to grow the VM beyond the derived size.

## Training Guardrails

A watch loop is attached to the training process and pauses it (SIGSTOP) automatically when conditions match. Serving is never paused automatically, so when both run, serving structurally takes priority.

| Signal | Measured via (no sudo) | Action |
|---|---|---|
| Memory pressure | `sysctl kern.memorystatus_vm_pressure_level` | Always pause at `critical`; at `warn`, pause until a manual resume |
| On battery | `pmset -g batt` | Opt-in — pause on battery when enabled |
| Thermal | `NSProcessInfo.thermalState` | Opt-in — pause at `serious` or above (`fair` is common under load and excluded) |
| Sleep prevention | `caffeinate -dims -w <PID>` | Held while the training process lives |

GPU utilization comes from a sudo-free `ioreg -c IOAccelerator` parse instead of `powermetrics`. An unreadable GPU value is shown as unavailable, not as 0. The guardrail card's recent history shows pause, resume and wake events with correlation IDs and keeps only the latest 50 in app-process memory. From v0.3.9 it also records the startup scan for leftover MLX processes, orphaned-process termination, MLflow run cleanup and unexpected training exits. After the Mac wakes from sleep, the training and serving tabs say when a process has not been confirmed yet.

A fine-tuning run counts as finished only when **all** of its processes have exited. Until then it shows as stopping, and a new run, an environment rebuild and the GPU benchmark are refused. If a leftover process cannot be identified, the app shows the error and waits until it exits or you end it outside the app.

## Pre-Start Resource Gates

When things are already in a bad state, new work is not started at all.

- **Starting a fine-tune or serving**: refused when memory pressure is `critical` or could not be measured (`unknown`) — a measurement failure fails closed. With thermal pause enabled, `serious`/`critical` is refused too.
- **oMLX model load**: refused on memory pressure `critical`, thermal state `serious`/`critical` (regardless of the thermal-pause setting), or an estimated model memory above 90% of the Metal wired limit (`iogpu.wired_limit_mb`). Memory pressure `warn` or unmeasurable, thermal state `fair`, or active training add a warning and the load continues. The full decision table is on [Local Inference Runtime](/oss/en/kubemetal/local-inference).

The Metal wired limit is read only. When runtime logs show a limit conflict the app reports it as a diagnosis, but KubeMetal never changes this privileged sysctl automatically.

## Status and Diagnostics

- **Health panel (Dashboard)**: shows the status of each component and marks values as stale when a refresh fails. Unmeasured or not-ready components are not reported as healthy. The rules are in "Health Summary Verdict" below.
- **Support bundle**: generated from the health panel, with secrets redacted, a file manifest and a capture of host capabilities. The bundle just created, or another bundle by path, can be verified right in the panel; verify offline with `make verify-support-bundle BUNDLE=<dir>`. See "Support Bundle Contents" below.
- **Leftover MLX processes**: training or serving processes left after the app exits are listed and can be terminated one at a time after re-verification. MLflow runs of stopped trainings are marked as killed. At startup the app also looks for processes left from an earlier session and records the result in the guardrail history without stopping them.
- **Serving response watch**: MLX Studio tells you when a running mlx-lm or mlx-vlm server stops answering. It only notifies; the app does not stop or restart the server. A server that has not answered a test request within about 3 minutes of starting, and oMLX servers, are not watched.
- **GPU benchmark**: measures matrix-multiply throughput and refuses to run while training or serving uses the GPU. The result shows the machine it was measured on (chip, GPU cores, macOS and MLX versions, device) and can be copied or exported as JSON.
- **Storage I/O measurement**: `make -s storage-benchmark STORAGE_BENCH_ARGS='--directory /tmp --size-mib 1'` — a standalone, stdlib-only CLI.

### Health Summary Verdict

The health summary queries cluster status, guardrail status and kagent diagnostics and combines them, and also judges a saved external deploy target if there is one. A failure in one does not hide the others, and the failed part keeps its error message. From v0.3.9 each component shows one of six states with its cause.

| State | Main causes |
|---|---|
| `ready` | nothing wrong |
| `pending` | MLOps stack or kagent pods are starting |
| `warning` | memory pressure `warn` or unmeasurable, thermal state `serious`/`critical` or unavailable, MLflow artifact store not wired |
| `failed` | probe failed, Kubernetes inactive, stack not ready, memory pressure `critical`, pod issues, kagent not ready, kagent not installed on an L1 target |
| `stopped` | Colima stopped, stack not provisioned, kagent not installed (opt-in) |
| `unknown` | nothing was observed |

The overall state follows the worst component (`failed` > `warning` > `pending` > `unknown` > `stopped` > `ready`). It is `unknown` when nothing could be observed. A missing opt-in kagent does not count against the overall verdict. Values kept from before a failed refresh are marked as stale. Every summary carries a correlation ID and an observation time, and the panel can copy the correlation ID. The same ID is kept in the support bundle, so bundle verification also shows which health summary it links to (linked / not linked / mismatch / invalid link).

### Support Bundle Contents

> **On v0.3.9 or older, check a bundle yourself before you send it** ([#404](https://github.com/dasomel/kubemetal/issues/404), [#406](https://github.com/dasomel/kubemetal/issues/406)). Some passwords written in an address (`user:password@host`) are not masked: addresses without a leading part such as `http://`, and passwords that contain a space, a quote, `/`, `?`, `#` and similar. Passwords inside JSON nested in JSON, or in debug output (`Some("…")`, tuples), can be left too. Search the bundle files for `@`, `password`, `token`, `secret` and `auth`, and look for values that are left. If a bundle you already sent held one, change that password. The fix is on main and not released yet.

Bundles are written under the app data directory as `support-bundles/support-bundle-<timestamp>`.

| File | Contents |
|---|---|
| `app_info.json` | app, OS and version information |
| `health_summary.json` | the health summary (records the failure when it was unavailable) |
| `capability_matrix.json` | hardware spec and deploy-target mode |
| `logs/…` | recent logs from `~/.kubemetal/logs/` |
| `manifest.json` | file list with sha256, plus omitted files and why |

- Tokens, kubeconfig key and certificate data, Authorization headers and API keys are redacted, and the user's home path is replaced with `~`.
- Binary or non-UTF-8 files and files over 10 MiB cannot be scanned, so they are left out (fail-closed) and recorded in the manifest with an `omitted` reason.
- Verification recomputes the sha256 of every file the manifest lists and refuses path traversal and symbolic links. The bundle holds no hash of `manifest.json` itself, so if you kept its digest separately, pass `MANIFEST_SHA256=<hex>` to `make verify-support-bundle` to check it.

## Cluster Operations

```bash
make status                 # cluster and pod status summary
make cluster-repair         # fix kubeconfig when a changed stored K3s API port causes a crash loop
make sim-gpu-up GPUS=2      # advertise a fake nvidia.com/gpu on the app's own K3s node (1..8)
make sim-gpu-verify         # check request 1 → Running, N+1 → Pending
make sim-gpu-down
```

The simulated GPU is for scheduling tests only. It allocates no real GPU, runs no compute in the cluster, and is allowed only on the managed Colima context.

What to know about stored data:

- Since v0.3.5 SeaweedFS keeps its data on a persistent volume (50Gi request). Data uploaded under earlier versions is not carried over; re-run provisioning to apply it.
- MLflow keeps artifacts in SeaweedFS (`s3://mlflow/`), but its backend store is sqlite on the pod's `emptyDir`. Operate on the assumption that experiment and run metadata do not survive the pod being recreated.

## Quality Gates

`make help` is the entry point. The completion gates are:

```bash
make verify              # test + lint (rustfmt, clippy, tsc, DESIGN token lint, IPC type check, manifest reference check) + license-check + web build
make verify-airgap       # offline boot probe (imagePullPolicy: Never)
make verify-airgap-sbom  # verify sha256 and digest locks of the air-gap bundle SBOMs (offline)
make vuln-check          # HIGH/CRITICAL vulnerability scan of bundled dependencies
make supply-chain-check  # Rust dependency advisories and source policy
```

A release publishes a single `.dmg` as the app download, the license notices and SBOMs as separate assets, and `release-manifest.json` with the sha256 of every asset. License policy and HIGH/CRITICAL vulnerabilities gate the release.

## Troubleshooting

When in doubt about what the app shows, check directly from the CLI.

```bash
source scripts/colima-profile.sh
colima --profile "$KUBEMETAL_COLIMA_PROFILE" status --json
kubectl --context "$COLIMA_CONTEXT" get pods -n default
```

- Port forwards die with their parent process. If access drops suddenly, first check that the process owning the forward is alive.
- If serving a recent model fails with "Model type … not supported", the MLX environment may have been built on the old system Python 3.9. Use "Rebuild environment" on the environment card — it is refused while training or serving runs, replaces the environment only after the new one is verified, and keeps the previous one as a backup. If the app closed mid-rebuild, the next setup or rebuild restores the previous environment.

Related: [Architecture](/oss/en/kubemetal/architecture) · [MLOps Pipelines](/oss/en/kubemetal/mlops) · [Usage](/oss/en/kubemetal/usage) · [Local Inference Runtime](/oss/en/kubemetal/local-inference) · [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference)
