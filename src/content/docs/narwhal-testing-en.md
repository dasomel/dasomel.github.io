---
title: Regression & Chaos Testing
description: Static regression checks drawn from the incident log, live cluster, SSO, and backup verification, Chaos Mesh experiments, and the v1.5.0 verification results.
project: Narwhal
path: narwhal/testing
order: 1108
lastModified: 2026-12-11
---

# Regression & Chaos Testing

> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11

Narwhal records integration failures by date in `docs/common/lessons-log.md` and turns their discriminators into regression checks. In the v1.5.0 source the lessons log holds 532 dated rows.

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

`.github/workflows/lint.yml` runs the static half on every push to main and every PR. The v1.5.0 script holds more than 400 static checks numbered R1–R345 (suffixed variants such as R211b counted separately). Each check maps to a dated lessons-log row; incident and check counts differ because several incidents share one check and incidents only observable live go into the cluster and SSO suites.

## 2. v1.5.0 Verification Results

Fresh installs on local Vagrant (2026-11-14, per the CHANGELOG):

| Topology | ArgoCD apps | `verify-cluster.sh` | `test-sso.sh` |
|---|---|---|---|
| HA 3+3 | 48/48 Synced/Healthy | FAIL 0 | 160/160 |
| single | 48/48 Synced/Healthy | FAIL 0 | 144/144 |

- HA needed manual recovery during provisioning (apt lists locks, a duplicate NAT address on master-2). The Trivy Secret was restored by hand before #670.
- single installed with one unattended `up.sh` run (about 38 minutes); `test-sso.sh` passed after re-running the fixed `12-gitea.sh` (#671). The #671 fix itself has not yet been verified by a full fresh install.
- On both topologies `verify-cluster.sh` reported 1 WARN (the VIP API check reads admin.conf as the `vagrant` user) while VIP `/healthz` returned 200.

## 3. Chaos Mesh Experiments

Chaos Mesh (chart 2.8.3) is deployed as an ArgoCD application, and `tests/chaos/experiments/` holds 7 experiments.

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
