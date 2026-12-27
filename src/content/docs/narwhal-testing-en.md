---
title: Regression & Chaos Testing
description: Static regression checks drawn from the incident log, live cluster, SSO, and backup verification with script options, Chaos Mesh experiments, k6 load tests, and the v1.6.0 verification results.
project: Narwhal
path: narwhal/testing
order: 1108
lastModified: 2026-12-28
---

# Regression & Chaos Testing

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Narwhal records integration failures by date in `docs/common/lessons-log.md` and turns their discriminators into regression checks. In the v1.6.0 source the lessons log holds 704 dated rows.

<Mermaid chart={`flowchart LR
  INC["Incident"] --> LES["Lesson · discriminator\nlessons-log.md"]
  LES --> REG["Regression check\nregression-check-kakao.sh"]
  REG --> CI["CI static gate\n(push · PR)"]
  REG --> RT["--runtime\nlive cluster"]`} />

## 1. Verification Layers

| Layer | Script | Scope |
|---|---|---|
| CI regression (static) | `scripts/test/regression-check-kakao.sh --static` | Repository files only, no cluster needed |
| Cluster verification | `scripts/test/verify-cluster.sh` | 17 sections (nodes, VIP, etcd, Cilium, CNPG, Keycloak, monitoring, GitOps, mesh, and more) |
| SSO verification | `scripts/test/test-sso.sh` | Keycloak client scopes, token flows, per-app OIDC settings |
| Backup verification | `scripts/test/verify-backup.sh` | Velero, SeaweedFS, CNPG WAL; a restore simulation with `--restore` |
| Isolation verification | `scripts/test/verify-isolation.sh` | Routes, direct egress, and APT sources on an air-gapped install |

`.github/workflows/lint.yml` runs the static half on every push to main and every PR. The v1.6.0 script holds more than 590 static checks numbered R1–R499 (suffixed variants such as R211b counted separately). Each check maps to a dated lessons-log row; incident and check counts differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites.

### Script Options

| Script | Options |
|---|---|
| `regression-check-kakao.sh` | `--static`, `--runtime`, `--all` (default). `--json-report <path>` and `--md-report <path>` also write a report with check ID, result, time, run ID, and the repo commit |
| `verify-cluster.sh` | `--stage=phase1` (nodes, kube-vip, etcd, cilium, core), `--stage=phase2-infra` (nodes, network, tls, dns), `--stage=phase2-apps` (nodes, database, keycloak, monitoring, platform, istio, gitops, routes, podhealth), `--section=<name>`, `--quick`. Exits 1 on any failure |
| `test-sso.sh` | `--section=`: `tls`, `keycloak`, `scopes`, `clients`, `token`, `apps`, `rbac`, `acl`, `endpoints` |
| `verify-backup.sh` | `--section=`: `velero`, `seaweedfs`, `cnpg`, `openbao`, `restore`. `--restore` is a restore simulation, but in v1.6.0 an invalid field (`namespaceMappings`) makes the API reject the restore request, so it proves nothing (fixed on main, [PR #1208](https://github.com/dasomel/narwhal/pull/1208), not released) |
| `verify-isolation.sh` | `local` or `kakao`. Per node it checks the route, the networkd drop-in, direct egress, the mirror, APT sources, and (kakao) the metadata route. With `EXPECT=open` direct egress must succeed. The exit code is the number of failing nodes |

On a Kakao cluster, pass `PROVIDER=kakao DOMAIN=kakao.narwhal.internal` to `verify-cluster.sh` and `DOMAIN=kakao.narwhal.internal` to `regression-check-kakao.sh`. The same checks also run through `make test` (static + JSON report) and `make e2e` (full). Single-item check scripts (`scripts/verify/`) are listed in the [Operator Tooling Reference](/oss/en/narwhal/reference).

## 2. v1.6.0 Verification Results

Results recorded in the CHANGELOG, on the local single topology:

| Run | ArgoCD apps | `verify-cluster.sh` | `test-sso.sh` |
|---|---|---|---|
| Live upgrade (2026-12-17, v1.36.8 → v1.37.4 → v1.38.0) | 62/62 Synced/Healthy | not recorded | FAIL 0 |
| Fresh-install rehearsal (2026-12-21) | 62/62 Synced/Healthy | 133 PASS / 0 FAIL / 3 WARN | 144/144 |

- The rehearsal installed a disposable single-node VM (60GB NFS disk) with `up.sh` in under an hour. Portal 1.2.0 answered `/api/health/ready` with 200.
- The `verify-cluster.sh` result is after copying the Trivy DB into Harbor; before that, `trivy-server` causes 2 FAILs.
- `verify-backup.sh` reported 16 PASS / 1 FAIL / 4 WARN; the FAIL is the OpenBao snapshot recipient, activated separately per cluster.
- `make test` was 604 PASS / 0 FAIL on the pre-merge commit and was not repeated on the merge commit.
- HA (3+3), an air-gapped install, and CNCF conformance were not run.

## 3. Chaos Mesh Experiments

Chaos Mesh (chart 2.8.10) is deployed as an ArgoCD application, and `tests/chaos/experiments/` holds 7 experiments.

| Experiment | Kind | Target |
|---|---|---|
| `istiod-kill` | PodChaos | istiod in `istio-system` |
| `openbao-kill` | PodChaos | OpenBao in `storage` (auto-unseal recovery) |
| `keycloak-kill` | PodChaos | Keycloak in `iam` |
| `cnpg-primary-kill` | PodChaos | CNPG primary in `database` (failover) |
| `headlamp-kill` | PodChaos | Headlamp in `devtools` |
| `coredns-latency` | NetworkChaos | 500ms delay on one CoreDNS pod, 60 seconds |
| `worker-cpu-stress` | StressChaos | Worker CPU load, 60 seconds |

```bash
./tests/chaos/run-chaos.sh istiod-kill
```

`tests/chaos/RUNBOOK.md` records PASS results (2026-07-17) for six experiments, all except headlamp-kill. `docs/common/test-strategy.md` notes that re-verification has been blocked since then and that more than half of the failure-injection catalog is not implemented. Load tests live in `tests/k6/` (login flow, gateway fan-out, portal browsing).

```bash
./tests/chaos/run-chaos.sh list                 # list experiments
./tests/k6/run-k6.sh login-flow                 # login-flow | portal-browse | gateway-fanout | all
./tests/k6/run-k6.sh all --prom                 # send results via Prometheus remote write
```

Both runners first call `scripts/test/preflight-host.sh` to check host load, memory, and node state. `--prom` sends results through Prometheus remote write, and they can be viewed in the Grafana k6 Load Test dashboard.
