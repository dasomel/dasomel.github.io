---
title: App Setup & Installation
description: Installing the release .dmg or building from source, prerequisites, and the first-run order for the cluster and the MLX environment.
project: KubeMetal
path: kubemetal/getting-started
order: 1803
lastModified: 2026-12-28
---

# App Setup & Installation

> Based on KubeMetal v0.3.9 (released 2026-12-28) · checked 2026-12-28

The steps to install KubeMetal, run it for the first time and confirm that the local MLOps path works. If you are updating from an earlier version, see "After Updating to v0.3.9" in [Performance & Operations](/oss/en/kubemetal/operations).

## Requirements

- macOS 14 or later on Apple Silicon (there is no MLX compute path on Intel Macs)
- Homebrew
- colima, kubectl — `brew install colima kubectl`
- Python 3.11 or later for the MLX environment (without one, MLX setup stops and reports what it found and how to install one, e.g. `brew install python@3.13`)
  - The scan runs every `python3` and `python3.<N>` on the CLI search path, measures the real version and picks the newest stable release at 3.11 or later (pre-releases are skipped). To use a specific interpreter, set `KUBEMETAL_PYTHON=<absolute path>`. Its version is still checked, and if it does not qualify setup fails instead of falling back to another Python.
- syft — only needed to build air-gap bundles (for the required SBOMs). The machine that builds a bundle also needs `kubectl`.
- For source builds: Node 22+, pnpm, Rust (rustup — `rust-toolchain.toml` pins 1.100.1; Homebrew Rust has no rustup proxy and ignores the file). The desktop framework is the Tauri 2.13 line.

`krunkit` is not required for the default path (`vz` + host MLX). Dependencies of experimental backends are checked per backend.

## Option 1 — Install the Release .dmg

Download `KubeMetal-v<version>-aarch64.dmg` (for example `KubeMetal-v0.3.9-aarch64.dmg`) from GitHub Releases, open it and drag KubeMetal to Applications.

- Release builds are ad-hoc signed as a whole bundle and are **not notarized**. The first launch shows the unidentified-developer prompt, so open it with right-click → Open in Finder, or first run `xattr -cr /Applications/KubeMetal.app` in Terminal.
- The same release ships LICENSE, NOTICE and THIRD-PARTY-NOTICES.md, the SBOMs (CycloneDX, SPDX) and `release-manifest.json` (sha256 of every asset) as separate assets.
- At launch the app makes one unauthenticated request to GitHub to check for a newer stable release; "Check for Updates…" in the app menu does the same. When one exists it only opens the release page in your browser — nothing is downloaded or installed automatically.

> If you need to reach an external cluster on your LAN, you need a stable signing identity rather than ad-hoc signing. See the code-signing section of [External Cluster Integration](/oss/en/kubemetal/integration).

## Option 2 — Run from Source

```bash
git clone https://github.com/dasomel/kubemetal.git
cd kubemetal
pnpm install          # or: make install
pnpm tauri dev        # or: make dev — the vite dev server starts via beforeDevCommand
```

`make dev` first cleans up a leftover vite of this project holding port 5173; if the process belongs to another directory it stops without touching it.

For packaging, use one of:

```bash
make app           # .app only (skips dmg, safe in a headless shell)
make install-app   # builds the .app and installs it into /Applications
pnpm tauri build   # .app + .dmg
```

In a shell without a GUI session, the `.dmg` step can hang on the AppleScript that places Finder icons. `CI=true pnpm tauri build --bundles app,dmg` skips that step; the release workflow builds this way too.

## First-Run Order

1. **Start the cluster** — the **Start Apple vz-based K8s** button on the Dashboard starts the dedicated-profile VM with values derived from host RAM.
   ```bash
   colima --profile kubemetal start --cpu <N> --memory <M> \
     --vm-type=vz --mount-type=virtiofs --kubernetes --k3s-listen-port 36443
   ```
2. **Provision the MLOps stack** — the **Deploy MLOps Stack** button applies MLflow, SeaweedFS (+ S3 credential Secret), Prefect, the `mac-gpu-service` bridge and NetworkPolicies. Before applying, the app shows the resolved context, namespace and risk and asks for confirmation.
3. **Start port forwarding** — opens MLflow `5001`, SeaweedFS S3 `8333`, Filer `8888` and so on. If a preferred port is taken, it moves to another port in its range automatically.
4. **Install the MLX environment** — in MLX Studio → Environment, create `~/.kubemetal/venv`. It picks the newest stable installed Python at 3.11 or above and installs `mlx-lm` and `mlx-vlm[train]>=0.8.1`.
5. **Check with a small model** — download a small model in Model Hub, create the sample dataset (`~/.kubemetal/datasets/smoke`) on the Training sub-tab, run a short LoRA fine-tune, and confirm it is recorded in MLflow.

The repository's adoption guide recommends the same order — external-cluster integration comes after this local path is proven. A mocked adapter or a healthy pod alone is not taken as proof of native MLX/Metal behavior.

## The Same from the CLI

`make help` is the entry point and the Makefile recipes are canonical. All targets and variables are listed in the [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference).

```bash
make cluster-up       # start the dedicated-profile VM (6 CPU / 12GB — the 64GB-host value)
make provision        # apply the MLOps stack
make forward          # 5001 MLflow / 8333 S3 / 8888 Filer / 8090 kagent UI
make status           # cluster and pod status summary
make cluster-down
```

Related: [Usage](/oss/en/kubemetal/usage) · [MLOps Pipelines](/oss/en/kubemetal/mlops) · [Performance & Operations](/oss/en/kubemetal/operations) · [Make Targets & Scripts Reference](/oss/en/kubemetal/cli-reference)
