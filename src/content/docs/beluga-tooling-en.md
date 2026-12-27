---
title: Operations Tooling Reference
description: make targets, host scripts and bootstrap options, the read-only Operations Agent, the live drift check, and the release evidence, QA, sizing and asset inventory tools.
project: Beluga
path: beluga/tooling
order: 1512
lastModified: 2026-12-27
---

# Operations Tooling Reference

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

This page collects the operator tools in the repository's root `Makefile` and `scripts/`. Tools that read the cluster are meant to use a repo-local or isolated kubeconfig, not the shared `~/.kube/config`.

## make targets

| Target | What it does | Cluster |
|---|---|---|
| `make up` | `scripts/up.sh`: uses the profile in `configs/cluster.env` (default 64) and brings up VMs, k3s, networking, DNS and Argo CD | creates |
| `make down` | `vagrant destroy -f` | deletes |
| `make status` | `vagrant status`, plus nodes and all pods when `.kube/config` exists | reads |
| `make test` | `tests/run-all.sh`, live checks 01–31 | needed |
| `make validate` | Bundle of render, static contract, supply-chain and governance checks ([Validation Gates](/oss/en/beluga/validation-gates)) | not needed |
| `make lint` | shellcheck over `scripts/`, `tests/`, `demo/`, `csp/`, and `helm lint` on both charts | not needed |
| `make dbt-check` | dbt DuckDB fixture build with the Gold blocking gate and an offline Trino parse; `DBT_BIN` selectable | not needed |
| `make test-agent` | Operations Agent policy and security unit checks | not needed |
| `make test-qa-report` | Regression checks for the release QA report generator | not needed |
| `make drift-live` | Read-only live GitOps drift check; pass options via `DRIFT_ARGS` | reads |
| `make release-evidence` | Builds the release evidence bundle (`RELEASE_VERSION` and `RELEASE_COMMIT` required; output `RELEASE_OUT`, default `dist/evidence`) | not needed |
| `make release-evidence-verify` | Verifies a bundle offline; also checks the commit when `RELEASE_COMMIT` is set | not needed |
| `make release-evidence-dryrun` | Builds and verifies a `v0.0.0` bundle in a temp directory, then discards it | not needed |
| `make clean` | Deletes `.kube/` | none |

`release-evidence` passes the `RELEASE_*` values as environment variables of the recipe shell instead of letting make expand them into the command line, and the scripts revalidate both with a strict regex. `DRIFT_ARGS` is expanded unquoted, so put only trusted local input there.

## Host scripts

| Command | Options |
|---|---|
| `bash scripts/hosts.sh` | No option or `--status`: show state; `--apply`: register the block in `/etc/hosts` idempotently (sudo, with backup and DNS flush); `--on`/`--enable`, `--off`/`--disable`: toggle the block's comments; `--remove`: remove the block; `--print`: print the block |
| `bash scripts/credentials.sh` | Reads per-service URLs, accounts and passwords live from Secrets. `--raw` prints only `key=value` |
| `bash scripts/kubeconfig.sh` | Fetches the k3s admin kubeconfig from master-1, rewrites the server address to the node IP and writes `.kube/config`. `--merge` also merges it into `~/.kube/config` as context `beluga` |
| `bash scripts/generate-sbom.sh` | Scans the container images actually running in the cluster with trivy and writes one SPDX JSON per image under `sbom/`. `--check` exits non-zero if any scan fails |

`hosts.sh` keeps one block per `BASE_DOMAIN`, so the Vagrant (`local.beluga.internal`) and Kakao (`kakao.beluga.internal`) blocks do not overwrite each other. The Kakao kubeconfig is created by `csp/kakao-cloud/scripts/kakao-kubeconfig.sh`.

### Bootstrap environment and partial reruns

| Variable or file | Meaning |
|---|---|
| `BELUGA_PROFILE` | Only `32`, `48` or `64`. In v0.2.0 `BELUGA_PROFILE=64` in `configs/cluster.env` overwrites the environment variable, so edit the file to change it |
| `configs/cluster.env` | Provider, subnet (`192.168.77.x`), node IPs, MetalLB range, k3s channel, Vagrant box, `BASE_DOMAIN` |
| `BELUGA_ENV_OVERRIDE_FILE` | Node override file path (default `/etc/beluga/cluster.override.env`, written by cloud-init on cloud nodes) |
| `BELUGA_PROXY_ENV_FILE` | Proxy environment file (default `/etc/default/beluga-proxy`); when present it propagates into the k3s service env |
| `BELUGA_APP_OF_APPS` | Root Application file or directory; refused if it does not exist |

`scripts/gitops/01-argocd-bootstrap.sh` has two partial-rerun options. Both require the Secret `beluga-credentials` to exist already.

- `--argocd-oidc-only`: skips the Argo CD install and only reconciles the SSO Secrets (APISIX OIDC client and session secrets, Argo CD client secret) and the Argo CD OIDC integration. Existing values are never regenerated.
- `--manager-db-secrets-only`: only checks for and creates the `manager-db-owner` and `manager-db-writer` Secrets.

## Operations Agent (read-only PoC)

`scripts/agent/operations_agent.py` is a first implementation of an execution boundary that collects diagnostic evidence **without changing** the cluster. It never runs free-form shell or model-generated commands; only code-owned, fixed argv arrays reach the executor.

| Tool ID | Command | Risk class | Executable |
|---|---|---|---|
| `cluster.nodes` | `kubectl get nodes -o json` | read-only-diagnostic | yes |
| `cluster.pods` | `kubectl get pods -A -o json` | read-only-diagnostic | yes |
| `cluster.events` | `kubectl get events -A -o json` | read-only-diagnostic | yes |
| `gitops.applications` | `kubectl get applications.argoproj.io -n argocd -o json` | read-only-diagnostic | yes |
| `data.mutate` | none | data-mutation | no |
| `external.http` | none | external-egress | no |
| `platform.privileged` | none | privileged-platform-operation | no |

The policy file is `configs/operations-agent-policy.json` (`mode: read-only-poc`). Policy can classify or disable known tools but cannot inject command text, and an approval flag does not make a disabled class executable.

```bash
python3 scripts/agent/operations_agent.py list-tools
python3 scripts/agent/operations_agent.py plan --tool cluster.pods --correlation-id incident-001
kubectl --context=beluga config view --minify --flatten > /tmp/beluga-kubeconfig.yaml
python3 scripts/agent/operations_agent.py run --tool cluster.pods --correlation-id incident-001 \
  --kubeconfig /tmp/beluga-kubeconfig.yaml --evidence-out /tmp/beluga-agent-evidence.json
```

- `plan` resolves the request to a fixed tool without executing and prints the canonical invocation digest and the authorization decision. A denial exits 3.
- `run` requires `--kubeconfig` and refuses the shared `~/.kube/config`. It always runs with `--context beluga --request-timeout=15s`; a failed command exits 4 and a policy or input error exits 2.
- The evidence JSON (`beluga-agent-evidence/v1`) stores SHA-256 hashes and byte counts of stdout and stderr instead of raw output, plus the exit code and authorization decision. For `cluster.pods` it records findings that count Failed/Unknown phases, waiting reasons and scheduling failures.
- Denied requests end as `denied-before-executor`. Results are observations, not proof of root cause, and remediation stays proposal-only.

In CI, `.github/workflows/operations-agent-security.yml` keeps checking this contract.

## Live GitOps drift check

```bash
KUBECONFIG=.kube/config make drift-live
make drift-live DRIFT_ARGS='--expect-revision <sha> --out /tmp/drift.json'
```

`scripts/ops/check-live-drift.py` calls only `kubectl get … -o json`, compares the live cluster with Git and classifies each finding as `expected`, `tolerated` or `unauthorized`.

| Kind | Target |
|---|---|
| `sync` | An Application is not Synced, or is synced to a revision other than the expected one. The default expectation is the local `origin/main`, which must equal `git ls-remote origin main` |
| `resource` | A tracked resource is OutOfSync. `tolerated` when the Application's `ignoreDifferences` matches it or when it has no status, like hooks |
| `image` | A live Deployment/StatefulSet/DaemonSet/CronJob container image differs from the chart render |
| `missing` | A declared Application or workload is absent |
| `undeclared` | A workload Argo tracks that is absent from the chart render |
| `health` | Progressing, Degraded and so on; not drift, so `tolerated` |

Exit codes are 0 (no unauthorized drift), 1 (unauthorized drift) and 2 (cluster unreachable, malformed input, or unverifiable expected revision). `--skip-if-unreachable` turns an unreachable cluster into 0. RBAC, NetworkPolicy, Service and ConfigMap/Secret contents are not compared, and workloads that are neither rendered from the charts nor tracked by Argo (operators and the like) only appear under `skipped`. For offline analysis it also takes `--from-file`, `--apps-file`, `--workloads-file` and `--declared-file`.

## Release and report tools

| Tool | What it does |
|---|---|
| `scripts/release/evidence_bundle.py build` / `verify` | Bundles a CycloneDX SBOM, the release license inventory, the declared-state asset inventory and checksums, and verifies them offline |
| `scripts/release/verify_required_checks.py` | Checks that the release commit's `sast.yml` push run on main succeeded |
| `scripts/generate_release_license_inventory.py` | Writes Markdown and JSON license inventories from `VERSIONS.md`, `NOTICE` and the license policy |
| `scripts/generate_release_qa_report.py --input … --output …` | Generates a deterministic QA report from a recorded verification evidence JSON |
| `scripts/generate_sizing_report.py` | Renders both charts and sums the **declared** requests and limits per profile. `--check` exits 1 when capacity is exceeded; also `--json`, `--out`, `--env-file` |
| `scripts/generate_platform_asset_inventory.py` | Generates and drift-checks the declared-state asset inventory (`--write`, `--check`, `--json`) |

The QA report input has `report` (name, `release` or `periodic` type, 40-character commit, date, environment, owner), `checks` and optional `findings`. Evidence for all five categories (functional, security, data-quality, performance, operations) must be present, and a category that does not apply is recorded as `waived` with an approver, reason, expiry and the exact commit. The report computes `READY` or `NOT READY` but is not itself the release approval, and the generator neither runs checks nor guesses results.

The sizing report and asset inventory cover declared state only and do not measure live usage or cost.
