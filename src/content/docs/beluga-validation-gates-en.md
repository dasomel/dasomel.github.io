---
title: Validation & Security Gates
description: The static checks bundled by make validate, the layout of live tests 01–56, the GitHub Actions workflows and security gates G1–G29, the license policy and the NetworkPolicy scope.
project: Beluga
path: beluga/validation-gates
order: 1513
lastModified: 2026-12-28
---

# Validation & Security Gates

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Beluga splits verification into three layers: render and static contracts (`make validate`), live-state queries (`make test`), and CI gates enforced on PRs and releases. The repository's rule is that passing an earlier layer is never taken as proof of a later one.

## make validate

It runs without a cluster. The CI `validate` job runs `make validate-parallel`, which runs the same check list in parallel. Grouped by area, the v0.3.0 checks are:

| Area | Checks |
|---|---|
| Render | `helm template` of both charts, YAML syntax of `policies/`, `gitops/apps` and `gitops/values`, shell syntax of rendered Jobs (OpenFGA on and off) |
| Authn/authz contracts | Lakekeeper authorization render (15), Flink signer token-exchange render (17), OpenMetadata OIDC render (21), no plaintext identity endpoints (11), gateway SSO consistency (`check-gateway-sso.py`), no ROPC (`check-identity-bootstrap-ropc.py`), policy compiler seam (14) |
| Profiles and overlays | `BELUGA_PROFILE` validation (18), Kakao overlay (19), profile GitOps (26), declared sizing per profile |
| Supply chain | `VERSIONS.md` vs rendered image tags and digests, immutable tags, digest locks for charts, images, Dockerfile bases and bootstrap images, helm value override lock, upstream artifact SHA-256 pins, Vagrant box pin, dependency hashes and quarantine list, NOTICE consistency, license policy and license-change reviews |
| Security baseline | Rendered Kubernetes security baseline ratchet, NetworkPolicy coverage ratchet, per-namespace netpol render tests, certificate inventory and renewal policy, Kafka listener security, APISIX route rate limits and request size limits, access-log format, audit-logging controls, secrets in process arguments, security exception register, external endpoint inventory, control-evidence map |
| Data | Data standards, ODCS contracts, column lineage (including dbt) and sensitivity propagation, governance report, dbt source drift, source registration, API contract drift, intake reconciliation and external API extractor fixtures, CDC slot WAL settings ([Data Governance](/oss/en/beluga/data-governance)) |
| Operations | CNPG backup config, SeaweedFS volume limits, alerting pipeline and alert rule contracts, release verification matrix, time-source policy, k3s datastore, hook revisions, Flink SQL idempotency (13), asset inventory drift, `run-all.sh` completeness, Makefile vs documented CI stages |
| Manager | Audit DB render (`check-manager-db.py`), GitHub writer and Argo CD reader render (`check-manager-github.py`), live RBAC vs workload adapter targets, catalog reader render |
| Regression tests | QA report generator, live drift offline unit tests, release license inventory, live-test fail-closed portability, release evidence bundle and its dry run |

The license-change check compares against `LICENSE_BASE_REF` when it is given. A "ratchet" freezes existing violations in a baseline file and fails on new violations as well as on baseline entries that no longer occur. The Rust tools (`tools/`) are checked by `make tools-check`, outside `make validate`.

## Live tests (make test)

`tests/run-all.sh` runs the shell tests 01 through 56 in order (`tests/13-operations-agent-security.py` runs under `make test-agent` and `tests/15-k8s-security-baseline-inventory.py` under `make validate`). Some are static checks that also work without a cluster, but the suite as a whole assumes a live one. `tests/release-verification-matrix.yaml` declares what is release-critical: every `run-all.sh` entry except the opt-in tests below is.

| Number | Checks |
|---|---|
| 01–05 | Cluster health, Kafka/CDC ingest, Flink → Iceberg, Trino query, Airflow and Superset |
| 06–07 | Default deny on new tables, Trino OPA default-deny live regression |
| 08–10 | APISIX Admin API network restriction, SeaweedFS S3 authn/authz, SSO/identity boundary TLS |
| 11–13 | Plaintext identity endpoints (static), gateway route state consistency, Flink SQL idempotency |
| 14–19 | Policy compiler seam, Lakekeeper authz render, lakehouse default-deny enforcement, Flink signer, profiles, Kakao overlay |
| 20–22 | Gateway SSO and OIDC, OpenMetadata auth render, SSO login E2E |
| 23–26 | Manager audit DB, SSO change, GitHub PR, profile GitOps |
| 27–31 | dbt (needs `DBT_RUN_ID`), Iceberg maintenance (needs `MAINT_RUN_ID`), CDC slot WAL, Manager Lakekeeper assets (`MANAGER_LAKEKEEPER_LIVE=1`), alerting pipeline |
| 32–35 | Node clock, pipeline E2E (`PIPELINE_E2E=1`), PostgreSQL restore drill (`RESTORE_DRILL=1`), off-node backup copy |
| 36–38 | Cluster DNS upstream and HA, Airflow remote task logs |
| 39–47 | Live NetworkPolicy per namespace: orchestration, analytics, database, streaming, cert-manager, argocd, iam, platform-system, storage |
| 48–50 | Kafka TLS rejection checks, new-table default deny (`NEW_TABLE_DENY=1`), intake reconciliation |
| 51–55 | Audit logging, CA trust freshness, Manager quality reader identity, access trace, central log store |
| 56 | Query latency bounds (performance; regression bounds set from 9 runs on the 32 GB Vagrant lab, not an SLO) |

The opt-in tests (27, 28, 30, 33, 34, 49) SKIP with exit 0 without their variable, so they are not release-critical. Some other tests skip parts depending on the environment: 25 skips the PR stage without the GitHub App Secret or without `--create-pr`; 35, 38, 48 and 53 skip when their feature (backup copy, remote logs, TLS listener, quality reader) is off; 31 and 47 skip only the disabled items; 37 acts only with a Vagrant kubeconfig or `COREDNS_HA_ENABLE=1`. `EXPECTED_NODES` (default 4) sets the expected node count; on a single node run `EXPECTED_NODES=1 make test`.

## GitHub Actions workflows

| Workflow | Trigger | Content |
|---|---|---|
| `ci.yml` | push (main), PR | `dbt` (fixture build and publication gate), `tools` (Rust), `lint`, `validate` (lineage impact job summary, `make validate-parallel`, offline Airflow lock install) |
| `sast.yml` | push, PR | Trivy IaC scan of the rendered manifests for every deployed values combination (CRITICAL and HIGH blocking, HIGH debt ratchet), Trivy secret scan of the whole repo |
| `supply-chain.yml` | push, PR | dependabot config and `VERSIONS.md` present, no floating image tags in charts, Actions pinned to commit SHAs |
| `operations-agent-security.yml` | push, PR | Operations Agent policy and execution boundary |
| `manager-ci.yml`, `manager-images.yml` | changes under `manager/**` | Manager typecheck, tests and build; amd64/arm64 image builds, published to GHCR on merge to main |
| `flink-image.yml`, `dbt-image.yml`, `debezium-connect-image.yml` | Path-filtered PR and main push, manual | Build and publish the Beluga Flink, dbt and Debezium Connect images |
| `debezium-connect-pin.yml`, `image-source-mirror.yml` | Path-filtered | Smoke test of the pinned digest; publish distribution package source bundles |
| `research-evidence*.yml`, `cleanup-merged-branch.yml`, `openforge-status.yml` | Their own conditions | Research evidence, merged-branch cleanup, status publishing (not gates) |
| `docs-check.yml` | push, PR | English/Korean pairs for root user-facing docs; pairing and indexing of ADRs in `docs/adr/` |
| `release.yml` | SemVer tag push | Release gate, then evidence bundle and provenance |

## Security gates G1–G29

The repository's `docs/security-gates.md` lists each control with where it runs and whether it blocks. In summary:

| Gate | Content |
|---|---|
| G1–G3 | IaC misconfiguration CRITICAL and HIGH on rendered manifests, HIGH debt ratchet |
| G4 | Repository secret scan (HIGH and CRITICAL) |
| G5 | shellcheck, `helm lint` |
| G6 | runAsNonRoot, privilege escalation, read-only root, seccomp, capability drop, privileged/host*/hostPath baseline ratchet, Namespace Pod Security `audit`/`warn` labels and `baseline` compliance of rendered pods (no `enforce`) |
| G7 | A real default-deny ingress and egress in every workload namespace (the baseline is empty) |
| G8–G9 | TLS certificate inventory; Kafka listener TLS and authentication (plaintext 9092 only in the insecure development profile) |
| G10 | Rate limit on externally reachable APISIX routes; global request-body limit at the gateway |
| G11–G14 | Identity bootstrap hygiene, plaintext identity endpoints, authorization render contracts, policy compiler seam |
| G15–G17 | Image tag immutability, digest and artifact pins, supply-chain workflow, dependency update automation (github-actions, npm, docker and pip; weekly, 14-day cooldown; security fixes skip it) |
| G18 | License and NOTICE compliance |
| G19–G22 | External endpoint ratchet, backup and data standards, Operations Agent boundary, control-evidence map consistency |
| G23 | An `independent-review` commit status from a non-author reviewer before merge |
| G24 | Release gate: tagged commit on main, newest `sast.yml` push run for that commit succeeded, `make lint` and `make validate`, re-check of the verified run's Trivy reports, then evidence bundle build, verification and provenance |
| G25 | Egress blocking in every CI job (Harden-Runner block mode, wildcard-free allow lists) |
| G26 | Reviewed dependency quarantine list (`policies/quarantine.yaml`, currently empty) |
| G27 | Security exception register (`policies/security-exceptions.yaml`): form, expiry and evidence paths |
| G28 | Privileged-activity logging controls such as OPA decision logs and Keycloak events |
| G29 | No secret values passed in process arguments |

## License policy

The approved list in `policies/license-policy.yaml` is Apache-2.0, PostgreSQL License, OpenLDAP Public License 2.8, curl License, PSF License 2.0 and AGPL-3.0. AGPL-3.0 is an exception approved for Grafana only; every component/new-license pair needs a `license_change_reviews` entry with an approver and rationale to pass `check-license-change.py`.

## NetworkPolicy scope (v0.3.0)

In v0.3.0 the charts' workload namespaces `storage`, `governance`, `lakehouse`, `orchestration`, `analytics`, `database`, `streaming`, `iam` and `platform-system` have namespace-wide default deny (ingress and egress) plus allow policies for the needed flows, and `cert-manager`, `argocd` and `log-collection` do too. `kube-system`, `metallb-system` and `cnpg-system` are out of scope. API-server and FQDN allowances are CiliumNetworkPolicies, so Cilium is required. `tests/16` and `39`–`47` check the policies live (`governance` has no live script).

The APISIX gateway's global request-body limit is `client_max_body_size: 50m`, and the Manager (API 20 rps, burst 40; web 50 rps, burst 100) and Grafana (50 rps, burst 100) routes have `limit-req`.

## Known limits and what was not run

- The only live evidence is one Vagrant lab with the 32 GB profile rebuilt on 2026-12-28; the acceptance result for the tagged commit is recorded in issue #757.
- Not run: manual UI compatibility checks, the PR stage of `tests/25` (no GitHub App Secret), and upgrade, rollback and load tests. The verification matrix also records upgrade as a gap.
- Kafka broker authorization is off, topics have a single replica, and restoring an etcd snapshot has not been tested.
