---
title: Validation & Security Gates
description: The static checks bundled by make validate, the layout of live tests 01–31, the GitHub Actions workflows and security gates G1–G24, the license policy and the NetworkPolicy scope.
project: Beluga
path: beluga/validation-gates
order: 1513
lastModified: 2026-12-27
---

# Validation & Security Gates

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

Beluga splits verification into three layers: render and static contracts (`make validate`), live-state queries (`make test`), and CI gates enforced on PRs and releases. The repository's rule is that passing an earlier layer is never taken as proof of a later one.

## make validate

It runs without a cluster, and the CI `validate` job runs the same target. Grouped by area, the v0.2.0 checks are:

| Area | Checks |
|---|---|
| Render | `helm template` of both charts, YAML syntax of `policies/`, `gitops/apps` and `gitops/values`, shell syntax of rendered Jobs (OpenFGA on and off) |
| Authn/authz contracts | Lakekeeper authorization render (15), Flink signer token-exchange render (17), OpenMetadata OIDC render (21), no plaintext identity endpoints (11), gateway SSO consistency (`check-gateway-sso.py`), no ROPC (`check-identity-bootstrap-ropc.py`), policy compiler seam (14) |
| Profiles and overlays | `BELUGA_PROFILE` validation (18), Kakao overlay (19), profile GitOps (26), declared sizing per profile |
| Supply chain | `VERSIONS.md` vs rendered image tags, immutable tags (pinned tag or digest), chart and image pin ratchet, upstream artifact SHA-256 pins, dependency hashes, NOTICE consistency, license policy and license-change reviews |
| Security baseline | Rendered Kubernetes security baseline ratchet, NetworkPolicy coverage ratchet, certificate inventory and renewal policy, Kafka listener security, APISIX route rate limits and request size limits, external endpoint inventory, security control-evidence map |
| Data | Data standards, ODCS contract, column lineage, source registration, API contract drift, CDC slot WAL settings ([Data Governance](/oss/en/beluga/data-governance)) |
| Operations | CNPG backup config, SeaweedFS volume limits, alerting pipeline, hook revisions, Flink SQL idempotency (13), asset inventory drift, `run-all.sh` completeness, Makefile vs documented CI stages |
| Manager | Audit DB render (`check-manager-db.py`), GitHub writer and Argo CD reader render (`check-manager-github.py`), live RBAC vs workload adapter targets, catalog reader render |
| Regression tests | QA report generator, live drift offline unit tests, release license inventory, live-test fail-closed portability, release evidence bundle and its dry run |

The license-change check compares against `LICENSE_BASE_REF` when it is given. A "ratchet" freezes existing violations in a baseline file and fails on new violations as well as on baseline entries that no longer occur.

## Live tests (make test)

`tests/run-all.sh` runs 01 through 31 in order. Some are static checks that also work without a cluster, but the suite as a whole assumes a live one.

| Number | Checks |
|---|---|
| 01–05 | Cluster health, Kafka/CDC ingest, Flink → Iceberg, Trino query, Airflow and Superset |
| 06–07 | Default deny on new tables, Trino OPA default-deny live regression |
| 08–10 | APISIX Admin API network restriction, SeaweedFS S3 authn/authz, SSO/identity boundary TLS |
| 11–13 | Plaintext identity endpoints (static), gateway route state consistency, Flink SQL idempotency |
| 14–19 | Policy compiler seam, Lakekeeper authz render, lakehouse default-deny enforcement, Flink signer, profiles, Kakao overlay |
| 20–22 | Gateway SSO and OIDC, OpenMetadata auth render, SSO login E2E |
| 23–26 | Manager audit DB, SSO change, GitHub PR, profile GitOps |
| 27–31 | dbt (`DBT_RUN_ID`), Iceberg maintenance (`MAINT_RUN_ID`), CDC slot WAL, Manager Lakekeeper assets (`MANAGER_LAKEKEEPER_LIVE=1`), alerting pipeline |

`EXPECTED_NODES` (default 4) sets the expected node count; on a single node run `EXPECTED_NODES=1 make test`.

## GitHub Actions workflows

| Workflow | Trigger | Content |
|---|---|---|
| `ci.yml` | push, PR | `dbt` (fixture build and publication gate), `lint`, `validate` |
| `sast.yml` | push, PR | Trivy IaC scan of the rendered manifests for every deployed values combination (CRITICAL and HIGH blocking, HIGH debt ratchet), Trivy secret scan of the whole repo |
| `supply-chain.yml` | push, PR | dependabot config and `VERSIONS.md` present, no floating image tags in charts, Actions pinned to commit SHAs |
| `operations-agent-security.yml` | push, PR | Operations Agent policy and execution boundary |
| `manager-ci.yml`, `manager-images.yml` | changes under `manager/**` | Manager typecheck, tests and build; amd64/arm64 image builds, published to GHCR on merge to main |
| `flink-image.yml`, `dbt-image.yml` | push, PR, manual | Build and publish the Beluga Flink and dbt images |
| `docs-check.yml` | push, PR | English/Korean pairs for root user-facing docs; pairing and indexing of ADRs in `docs/adr/` |
| `release.yml` | SemVer tag push | Release gate, then evidence bundle and provenance |

## Security gates G1–G24

The repository's `docs/security-gates.md` lists each control with where it runs and whether it blocks. In summary:

| Gate | Content |
|---|---|
| G1–G3 | IaC misconfiguration CRITICAL and HIGH on rendered manifests, HIGH debt ratchet |
| G4 | Repository secret scan (HIGH and CRITICAL) |
| G5 | shellcheck, `helm lint` |
| G6 | runAsNonRoot, privilege escalation, read-only root, seccomp, capability drop, privileged/host*/hostPath baseline ratchet |
| G7 | A real default-deny ingress policy in every workload namespace (six baselined namespaces excepted); covered namespaces also need default-deny egress |
| G8–G9 | TLS certificate inventory; Kafka listener TLS and authentication (two known plaintext/anonymous listeners frozen) |
| G10 | Rate limit on externally reachable APISIX routes; global request-body limit at the gateway |
| G11–G14 | Identity bootstrap hygiene, plaintext identity endpoints, authorization render contracts, policy compiler seam |
| G15–G17 | Image tag immutability and pins, supply-chain workflow, dependency update automation (github-actions ecosystem, weekly) |
| G18 | License and NOTICE compliance |
| G19–G22 | External endpoint ratchet, backup and data standards, Operations Agent boundary, control-evidence map consistency |
| G23 | An `independent-review` commit status from a non-author reviewer before merge |
| G24 | Release gate: tagged commit on main, newest `sast.yml` push run for that commit succeeded, `make lint` and `make validate`, then evidence bundle build, verification and provenance |

## License policy

The approved list in `policies/license-policy.yaml` is Apache-2.0, PostgreSQL License, OpenLDAP Public License 2.8, curl License, PSF License 2.0 and AGPL-3.0. AGPL-3.0 is an exception approved for Grafana only; every component/new-license pair needs a `license_change_reviews` entry with an approver and rationale to pass `check-license-change.py`.

## NetworkPolicy scope (v0.2.0)

In v0.2.0, namespace-wide default deny (ingress and egress) exists in `governance`, `lakehouse` and `storage`. `lakehouse` separately allows cluster DNS, Lakekeeper ingress and egress, and egress for the migrate and bootstrap Jobs, and `tests/16` checks enforcement live. OpenFGA, `manager-db` and the observability components also have individual NetworkPolicies. The remaining namespaces are in the G7 baseline; the work to widen coverage is on main after v0.2.0.

The APISIX gateway's global request-body limit is `client_max_body_size: 50m`, and the Manager (API 20 rps, burst 40; web 50 rps, burst 100) and Grafana (50 rps, burst 100) routes have `limit-req`.
