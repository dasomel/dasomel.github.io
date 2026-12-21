---
title: Regression & Chaos Testing
description: Static regression checks drawn from the incident log, live cluster, SSO, and backup verification with script options, the CNCF conformance runner, Chaos Mesh experiments, k6 load tests, and the v1.6.0 verification results.
project: Narwhal
path: narwhal/testing
order: 1108
lastModified: 2026-12-21
---

# Regression & Chaos Testing

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal records integration failures by date in `docs/common/lessons-log.md` and turns their discriminators into regression checks. In the v1.6.0 source the lessons log holds 704 dated rows (532 as documented for v1.5.0).

<Mermaid chart={`flowchart LR
  INC["Incident"] --> LES["Lesson · discriminator\nlessons-log.md"]
  LES --> REG["Regression check\nregression-check-kakao.sh"]
  REG --> CI["CI static gate\n(push · PR)"]
  REG --> RT["--runtime\nlive cluster"]`} />

## 1. Verification Layers

| Layer | Script | Scope |
|---|---|---|
| CI regression (static) | `scripts/test/regression-check-kakao.sh --static` | Repository files only, no cluster needed |
| Component contract (T2) | `scripts/test/t2-component.sh <keycloak\|cnpg>` | Offline desired-state rendering checks; keycloak adds an optional local-container OIDC contract, cnpg is render-only |
| Cluster verification | `scripts/test/verify-cluster.sh` | 16 sections (nodes, VIP, etcd, Cilium, CNPG, Keycloak, monitoring, GitOps, mesh, and more) |
| SSO verification | `scripts/test/test-sso.sh` | Keycloak client scopes, token flows, per-app OIDC settings |
| Backup verification | `scripts/test/verify-backup.sh` | Velero, SeaweedFS, CNPG WAL, OpenBao snapshots; a restore simulation with `--restore` |
| Isolation verification | `scripts/test/verify-isolation.sh` | Routes, direct egress, and APT sources on an air-gapped install |
| CNCF conformance | `scripts/test/conformance/run-conformance.sh` | Sonobuoy-based Certified Kubernetes run and submission directory assembly (section 4) |

`.github/workflows/lint.yml` runs the static half on every push to main and every PR. The static part of the v1.6.0 script holds 592 checks numbered R1–R499 (suffixed variants such as R211b counted separately). Each check maps to a dated lessons-log row; incident and check counts differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites. Many checks also feed deliberately broken inputs (mutations) to the checker and confirm it rejects each one for the expected reason.

Examples of static checks added in v1.6.0:

| Area | Checks |
|---|---|
| Version pins | R488 (validates the `versions/*.yaml` manifests and each place that repeats them), R489 (the generated regions of `VERSIONS.md` equal a fresh generation), R496 (CNCF conformance pins), R497 (image, chart, and binary pins appear in `VERSIONS.md`), R498 (version claims in Compliance accept reasons match the kubeadm pins), R499 (rejects floating `targetRevision`s and unpinned install sources) |
| Secrets | R477 (no kcadm password flags), R478 (no `--from-literal` Secrets or `patch secret -p`) |
| Tenants | R474 (tenant namespace contract, 50 mutations) |
| Alerts | R468 (alert runbook links), R470 (CoreDNS SLI), R472 (certificate expiry tiers), R473 (admission webhooks), R458 (audit log retention and alerts). When promtool is installed, the alert expressions are evaluated per scenario |
| Policies | R480 (Kyverno CEL policies). `check-kyverno-cel-policies.py` runs the fixtures in `scripts/test/fixtures/kyverno/` with the Kyverno CLI (1.19 or later) |
| Provisioning | R462 (supported OS guard), R475 (kubeadm image tags), R476 (Phase 1 completion marker) |

### Script Options

| Script | Options |
|---|---|
| `regression-check-kakao.sh` | `--static`, `--runtime`, `--all` (default). `--json-report <path>` and `--md-report <path>` also write a report with check ID, result, time, run ID, and the repo commit |
| `verify-cluster.sh` | `--stage=phase1` (nodes, kube-vip, etcd, cilium, core), `--stage=phase2-infra` (nodes, network, tls, dns), `--stage=phase2-apps` (nodes, database, keycloak, monitoring, platform, istio, gitops, routes, podhealth), `--section=<name>`, `--quick`. Exits 1 on any failure |
| `test-sso.sh` | `--section=`: `tls`, `keycloak`, `scopes`, `clients`, `token`, `apps`, `rbac`, `acl`, `endpoints` |
| `verify-backup.sh` | `--section=`: `velero`, `seaweedfs`, `cnpg`, `openbao`, `restore`. `--restore` runs the restore simulation |
| `verify-isolation.sh` | `local` or `kakao`. Per node it checks the route, the networkd drop-in, direct egress, the mirror, APT sources, and (kakao) the metadata route. With `EXPECT=open` direct egress must succeed. The exit code is the number of failing nodes |
| `t2-component.sh` | `<keycloak\|cnpg> [--mode render\|runtime\|all] [--template <path>]`. The runtime stage never pulls images and fails when the required local image is absent. For cnpg, runtime and all exit 2 as not implemented |

On a Kakao cluster, pass `PROVIDER=kakao DOMAIN=kakao.narwhal.internal` to `verify-cluster.sh` and `DOMAIN=kakao.narwhal.internal` to `regression-check-kakao.sh`. The same checks also run through `make test` (static + JSON report) and `make e2e` (full). Single-item check scripts (`scripts/verify/`) are listed in the [Operator Tooling Reference](/oss/en/narwhal/reference).

## 2. v1.6.0 Verification Results

From the Verification section of the v1.6.0 CHANGELOG (measured on 2026-12-17 and 2026-12-21). Each result belongs to the run named next to it.

| Run | Result |
|---|---|
| Live upgrade (2026-12-17, long-lived local single-node cluster) | `upgrade-k8s.sh` from v1.36.8 to v1.37.4 to v1.38.0, both hops PASS. Node v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD apps 62/62 Synced/Healthy, 6/6 Certificates Ready, `test-sso.sh` 0 FAIL 0 WARN |
| Fresh install rehearsal (2026-12-21, disposable single-node VM, 60 GB NFS data disk) | `scripts/up.sh` from `main` at `fa07f168`. Phase 1 took 13 minutes, Phase 2 completed on its first attempt, under an hour in total. Node v1.38.0 Ready, Cilium v1.20.5, Argo CD apps 62/62 Synced/Healthy, Portal `narwhal-portal:1.2.0` with `/api/health/ready` 200 |
| ↳ `verify-cluster.sh` | 133 PASS / 0 FAIL / 3 WARN (after the Trivy step below) |
| ↳ `test-sso.sh` | 144 PASS / 0 FAIL |
| ↳ `verify-backup.sh` | 16 PASS / 1 FAIL / 4 WARN |
| Repository tests | The full `make test` run recorded in #1102 was 604 PASS, 0 FAIL on head `4ee4af65` (not repeated on the merge commit) |

- The three `verify-cluster.sh` WARNs are the known kubelet hardening gap (CIS 4.2.6/4.2.12/4.2.13), the VIP API endpoint not answering on a single node (the check falls back to the node-local address), and the OpenBao snapshot recipient.
- The one `verify-backup.sh` FAIL is the OpenBao snapshot recipient, which is activated per cluster (`docs/runbooks/openbao-snapshot-backup.md`).
- Right after a fresh install, `trivy-server` stays in CrashLoopBackOff and `verify-cluster.sh` reports 2 FAIL until the Trivy DB is in Harbor. After running the `trivy-db-refresh` Job by hand and restarting `trivy-server`, the check passed.
- An earlier launch from a reused bundle failed in Phase 1 because stale older chart files were installed (see the air-gap bundle section of [Day-2 Operations & DR](/oss/en/narwhal/operations)).
- HA (3+3), an air-gap install, a CNCF conformance run, and kube-bench were not exercised in this release.

## 3. Chaos Mesh Experiments

Chaos Mesh (v2.8.10, chart 2.8.10) is deployed as an ArgoCD application, and `tests/chaos/experiments/` holds 7 experiments.

| Experiment | Kind | Target |
|---|---|---|
| `istiod-kill` | PodChaos | istiod in `istio-system` |
| `openbao-kill` | PodChaos | OpenBao in `storage` (auto-unseal recovery) |
| `keycloak-kill` | PodChaos | Keycloak in `iam` |
| `cnpg-primary-kill` | PodChaos | CNPG primary in `database` (failover) |
| `headlamp-kill` | PodChaos | Headlamp in `devtools` |
| `coredns-latency` | NetworkChaos | 500ms delay on one CoreDNS pod, 60 seconds |
| `worker-cpu-stress` | StressChaos | The stress target pod in `chaos-testing`, 60 seconds |

```bash
./tests/chaos/run-chaos.sh istiod-kill
```

`tests/chaos/RUNBOOK.md` records PASS results (2026-07-17) for six experiments, all except headlamp-kill. Since then Chaos Mesh has been scoped to the `chaos-testing` namespace (`clusterScoped: false`, D-OWN-CHAOS): experiment permissions and Secret reads are limited to that namespace, and the controller runs non-root as UID/GID 65532. In the 2026-11-26 live trial a PodChaos in `chaos-testing` applied and pod deletion in `devtools` was denied; NetworkChaos, StressChaos, Schedule, and Workflow were not exercised live. Of the experiment files only `worker-cpu-stress` targets `chaos-testing`, so the experiments aimed at other namespaces need to be rechecked against the current permission scope. `docs/common/test-strategy.md` notes that re-verification is blocked and that more than half of the failure-injection catalog is not implemented. Load tests live in `tests/k6/` (login flow, gateway fan-out, portal browsing).

```bash
./tests/chaos/run-chaos.sh list                 # list experiments
./tests/k6/run-k6.sh login-flow                 # login-flow | portal-browse | gateway-fanout | all
./tests/k6/run-k6.sh all --prom                 # send results via Prometheus remote write
```

Both runners first call `scripts/test/preflight-host.sh` to check host load, memory, and node state. `--prom` sends results through Prometheus remote write, and they can be viewed in the Grafana k6 Load Test dashboard.

## 4. Pinned CNCF Conformance Inputs (#453)

`scripts/test/conformance/pinned-versions.env` pins every value a Certified Kubernetes submission depends on in one place, and R496 blocks a change that bumps the default Kubernetes version but leaves this file behind.

| Key | Value |
|---|---|
| `K8S_VERSION` | `v1.38.0` (the server must report exactly this version) |
| `SONOBUOY_VERSION` | `v0.57.6` (a SHA256 per darwin/linux × arm64/amd64 tarball) |
| `CONFORMANCE_IMAGE` | `registry.k8s.io/conformance:v1.38.0`, pinned by its multi-arch index digest |
| `CONFORMANCE_TEST_COUNT` | `467` (the submission check requires exactly this many executed, unskipped tests) |
| `SUBMISSION_DIR`, `RUN_MODE` | `v1.38/narwhal`, `certified-conformance` |

```bash
scripts/test/conformance/run-conformance.sh dry-run      # lists the selected tests only (E2E_DRYRUN=true); not evidence
scripts/test/conformance/run-conformance.sh rehearse     # full e2e-plugin rehearsal; not evidence
scripts/test/conformance/run-conformance.sh run          # submission run: server version must equal K8S_VERSION, no Kyverno CRD
scripts/test/conformance/run-conformance.sh submission --tarball <file>   # assembles and verifies a local submission directory (submits nothing)
```

The v1.6.0 work is static preparation only: no conformance run was executed and nothing was submitted to cncf/k8s-conformance.
