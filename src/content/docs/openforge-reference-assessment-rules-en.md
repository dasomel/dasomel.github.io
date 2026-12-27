---
title: Assessment Rule Catalog
description: IDs, titles, weights and verdict criteria of the L1 repository (DOC, GOV, SEC, CI, REL, PLT), web asset (WEB), L2 execution (EXE) and L3 runtime (RT) rules produced by openforge assess.
project: OpenForge
path: openforge/reference/assessment-rules
order: 1057
lastModified: 2026-12-28
---

# Assessment Rule Catalog

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

This page lists every rule that `openforge assess` evaluates, by layer. L1 rules live in `rules/maturity-v0.1.json`; the rest are in the binary's code (`src/web_*.rs`, `src/execution.rs`, `src/runtime*.rs`). For commands and flags see the [CLI Reference](/oss/en/openforge/reference/cli); for scores and grades see [Maturity Assessment CLI](/oss/en/openforge/assessment).

## L1 repository rules (`maturity-v0.1`)

| ID | Category | Title | Weight | Check |
|---|---|---|---:|---|
| `DOC-001` | Documentation | README is present | 8 | file present |
| `DOC-002` | Documentation | Contribution guide is present | 5 | file present |
| `DOC-003` | Documentation | Change history is maintained | 4 | file present |
| `GOV-001` | Governance | Code of Conduct is present | 4 | file present |
| `GOV-002` | Governance | Issue templates are present | 4 | file present |
| `GOV-003` | Governance | Pull request template is present | 4 | file present |
| `SEC-001` | Security | Security policy is present | 8 | file present |
| `SEC-002` | Security | Dependency update automation is configured | 5 | file present |
| `SEC-003` | Security | Security scanning exists in CI (`codeql`, `trivy`, `gosec`, `govulncheck`, `grype`, `semgrep`, `dependency-review-action`) | 7 | content match |
| `CI-001` | CI/CD | CI workflows are present | 8 | file present |
| `CI-002` | CI/CD | Automated tests are referenced | 7 | content match |
| `CI-003` | CI/CD | Lint or static validation is referenced | 5 | content match |
| `REL-001` | Release | Release automation exists | 6 | content match |
| `REL-002` | Release | Versioning policy is documented | 4 | content match |
| `PLT-001` | Platform | Kubernetes packaging is present | 5 | file present |
| `PLT-002` | Platform | Health probes are defined | 5 | content match |
| `PLT-003` | Platform | Resource requests or limits are defined | 5 | content match |
| `PLT-004` | Platform | Network isolation policy is present | 5 | content match |
| `PLT-005` | Platform | Disruption protection is present | 5 | content match |
| `PLT-006` | Platform | Observability configuration is present | 5 | content match |

"File present" is an `any_file` check and "content match" a `contains` check. The exact globs and needles are in the rules file.

## Web asset rules (WEB)

| ID | Title | Weight | Verdict |
|---|---|---:|---|
| `WEB-001` | Images use lazy loading | 4 | Partial score from the share of image usages that have the feature |
| `WEB-002` | Images declare dimensions | 5 | Same |
| `WEB-003` | Responsive image strategy is present | 6 | Same |
| `WEB-004` | Modern image formats are referenced | 4 | Same |
| `WEB-005` | External images use an optimization or CDN path | 6 | Same |
| `WEB-006` | External image origins are constrained | 6 | Compares configured allowed origins with external image hosts |
| `WEB-007` | Image assets have immutable cache strategy evidence | 5 | Source or config contains `immutable` with `max-age=31536000` (or `s-maxage`), or a `/_next/static/` path |
| `WEB-008` | Runtime image endpoint returns immutable cache headers | 6 | One HEAD to `--web-cache-url`: success status with `immutable` and `max-age`/`s-maxage` of at least 86,400 seconds |
| `WEB-009` | Runtime cache effectiveness is observable | 6 | Two HEADs to `--web-cache-effectiveness-url`: a hit signal in the second response's `Age`, `X-Cache-Hits`, `Cache-Status`, `CF-Cache-Status` or `X-Cache` |

Image usages are found as `<img>`, `<Image>` and Markdown images in text files such as `html`, `jsx`, `tsx`, `vue`, `svelte`, `astro`, `md` and `mdx`. Without image usage the rules are `SKIP`. `WEB-008`/`WEB-009` request only the `http`/`https` URL the user supplies, reject URL user info, do not follow redirects, and use a 5-second connect and 10-second total timeout. Without the option they are `SKIP`.

## L2 execution rules (EXE, `--run-execution`)

| ID | Detected by | Command | Weight |
|---|---|---|---:|
| `EXE-RUST-001` | `Cargo.toml` | `cargo check --all-targets --all-features` | 8 |
| `EXE-RUST-002` | `Cargo.toml` | `cargo test --all-targets --all-features` | 8 |
| `EXE-RUST-003` | `Cargo.toml` | `cargo clippy --all-targets --all-features -- -D warnings` | 6 |
| `EXE-GO-001` | `go.mod` | `go build ./...` | 8 |
| `EXE-GO-002` | `go.mod` | `go test ./...` | 8 |
| `EXE-GO-003` | `go.mod` | `go vet ./...` | 6 |

When `Cargo.toml` exists only the Rust probes are used. Each finding records the command, exit code and the last eight lines of stdout/stderr as evidence. With execution off the probes are `SKIP`; without a supported ecosystem no EXE findings are produced.

## L3 runtime rules (RT, `--runtime`)

| ID | Category | Title |
|---|---|---|
| `RT-000` | Runtime | `SKIP` placeholder recorded when runtime assessment is off |
| `RT-001` | Runtime Availability | All Kubernetes nodes are Ready |
| `RT-002` | Runtime Availability | Workloads meet desired availability |
| `RT-003` | Runtime Reliability | Containers define health probes |
| `RT-004` | Runtime Operations | Containers define requests and limits |
| `RT-005` | Runtime Reliability | PodDisruptionBudget workload coverage |
| `RT-006` | Runtime Security | NetworkPolicy workload coverage |
| `RT-007` | Runtime Compatibility | No deprecated Kubernetes APIs are actively requested (apiserver `/metrics`) |
| `RT-008` | Runtime Security | No non-system subjects are bound to `cluster-admin` |
| `RT-009` | Runtime Security | No high-risk wildcard or RBAC escalation privileges for non-system subjects |
| `RT-010` | Runtime Security | No high-risk Pod security settings (`privileged`, `allowPrivilegeEscalation`, `hostNetwork`/`hostPID`/`hostIPC`, `hostPath`, dangerous capabilities and more) |
| `RT-011` | Runtime Storage | PersistentVolumeClaims are healthy and bound |
| `RT-012` | Runtime Reliability | cert-manager certificates have at least 30 days left |
| `RT-013` | Runtime Recovery | A successful Velero backup within 168 hours (7 days) |
| `RT-014` | Runtime Observability | Prometheus instances are available |
| `RT-015` | Runtime GitOps | Argo CD Applications `Synced`/`Healthy`, Flux Kustomizations and HelmReleases `Ready` |
| `RT-016` | Runtime Recovery | A completed Velero restore within 30 days |
| `RT-017` | Runtime Observability | Prometheus scrape targets are healthy |
| `RT-018` | Runtime Observability | Alertmanager is available |
| `RT-019` | Runtime Storage | CSI drivers are registered and VolumeAttachments are healthy |
| `RT-020` | Runtime Storage | CSI node plugins are registered across Ready nodes |
| `RT-021` | Runtime Recovery | Declared post-restore functional probes succeed |
| `RT-022` | Runtime Scheduling | No Pods are blocked by scheduler constraints |
| `RT-023` | Runtime Capacity | Nodes report no active resource pressure conditions |
| `RT-024` | Runtime Availability | Replicated workloads declare topology distribution protection |
| `RT-025` | Runtime Stability | No containers with 5 or more restarts or `OOMKilled` termination |
| `RT-026` | Runtime Saturation | Container CPU and memory usage below 90% of limits |
| `RT-027` | Runtime Capacity | Node CPU and memory usage below 85% of allocatable |
| `RT-028` | Runtime Autoscaling | HPA control loops are healthy |
| `RT-029` | Runtime Autoscaling | HPA current replicas satisfy desired replicas |
| `RT-030` | Runtime Autoscaling | HPAs retain headroom below `maxReplicas` (not `ScalingLimited`) |
| `RT-031` | Runtime Rollout Safety | Deployment rollouts are progressing |
| `RT-032` | Runtime Rollout Safety | Deployments have no unavailable replicas |
| `RT-033` | Runtime Rollout Safety | Deployments declare explicit rolling update budgets |
| `RT-034` | Runtime Workload Health | Deployments expose an observed rollout revision |
| `RT-035` | Runtime Workload Health | StatefulSet rollouts are converged and ready |
| `RT-036` | Runtime Workload Health | Jobs and CronJobs report healthy execution state |

- `--namespace` applies to namespaced checks such as workloads, Pods, PVCs, certificates and backups, not to cluster-scoped checks such as nodes, RBAC, CSI, GitOps, observability and restore (`RT-016`).
- When a CRD (cert-manager, Velero, Prometheus Operator, Argo CD, Flux) or `metrics.k8s.io` is missing, the rule stays `SKIP` instead of lowering the score.
- Healthy/degraded expectations for `RT-001`–`RT-030` are calibrated in CI against recorded responses in `examples/calibration/runtime-*.json` and `examples/runtime-fixtures/` (see [Workflow and Automation Reference](/oss/en/openforge/reference/workflows)).

## Canonical Source

- [`rules/maturity-v0.1.json`](https://github.com/dasomel/openforge/blob/main/rules/maturity-v0.1.json)
- [Web Asset / Image Delivery](https://github.com/dasomel/openforge/blob/main/docs/web-asset-image-delivery.md) · [Runtime Web Cache Verification](https://github.com/dasomel/openforge/blob/main/docs/web-cache-runtime-verification.md) · [Runtime Cache Effectiveness](https://github.com/dasomel/openforge/blob/main/docs/web-cache-effectiveness.md)
- [Runtime CSI Health](https://github.com/dasomel/openforge/blob/main/docs/runtime-csi-health.md) · [Alertmanager Health](https://github.com/dasomel/openforge/blob/main/docs/runtime-alertmanager-health.md) · [Post-Restore Verification](https://github.com/dasomel/openforge/blob/main/docs/runtime-post-restore-verification.md)
- [`src/`](https://github.com/dasomel/openforge/tree/main/src)
