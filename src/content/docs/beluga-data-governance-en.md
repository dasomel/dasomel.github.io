---
title: Data Governance & Quality Checks
description: The data standards registry, the ODCS data contract, static column lineage, the source registration preflight, API contract drift, the dbt quality gate and the run audit table.
project: Beluga
path: beluga/data-governance
order: 1511
lastModified: 2026-12-28
---

# Data Governance & Quality Checks

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Most of Beluga's governance features are **static checks that compare SQL, JSON and YAML in the repository without a cluster**. All of them are part of `make validate` and run on stdlib Python. They do not sync a runtime catalog or measure real data, so a passing check means "the declaration matches the DDL", not that the data is actually in that state.

The repository's `docs/` also holds documents on PII classification enforcement and lineage metadata (both partly implemented) and on a data quality framework, data lifecycle, medallion layout and a data contract standard, but the documents themselves are **proposals**. This page covers only what `make validate` and the code contain.

## Data standards registry

`policies/data-standards.yaml` is the metadata source for eight tables (the seven under access policy plus the CDC heartbeat) and six transport nodes (3 Kafka topics, 3 Flink jobs). `gold_shop.dbt_run_audit`, retained for 90 days, is declared separately in `run_metadata_tables`.

| Area | Tables | DDL source |
|---|---|---|
| PostgreSQL source | `public.customers`, `public.orders`, `public.cdc_heartbeat` | `beluga-data/files/shop-schema.sql` |
| Iceberg canonical | `lake.customers`, `lake.orders`, `lake.events_enriched` | `lakekeeper.lake.*` in `beluga-data/files/flink-sql/*.sql` |
| dbt outputs | `silver_shop.orders`, `gold_shop.daily_revenue` | `dbt/models/schema.yml` |

- Identifiers match `^[a-z][a-z0-9_]*$`, and the reserved word `timestamp` is forbidden. Suffix `_at` must be a timestamp and `_date` a date.
- Tables require `owner`, `steward`, `classification`, `description`, `retention` and `freshness`; columns require `description` and `classification`. Classifications are `internal` and `pii`, and durations follow an ISO-8601 duration pattern. The completeness threshold is 100%.
- Every table and transport declares `root: <reason>` or `derived_from`. The checker compares the declared edges with those derived from Flink SQL, dbt models and the Debezium connector JSON (unsupported syntax fails), and fails when a `pii` input is classified lower without a `declassified_by` note. Classification and `sensitiveColumns` must also match `resources.yaml`.
- `scripts/ci/check-data-standards.py` strips SQL comments, parses every non-temporary `CREATE TABLE` in scope and matches it 1:1 against the registry. A new unregistered DDL, a stale registry entry, or a CTAS/`LIKE` that declares no columns fails.
- `baselines` is a ratchet for existing violations only. Every entry needs an issue and a reason and must match a current violation exactly; in v0.3.0 it is empty.

## Data contract (ODCS)

`contracts/` holds two ODCS v3.2.0 contracts as JSON: the per-user one-minute aggregate `lake.events_enriched` and the dbt Gold table `gold_shop.daily_revenue` (1.0.0, draft). The Gold table is also enforced by a dbt model contract (`contract.enforced`) in `dbt/models/schema.yml`. That enforcement has been confirmed only on DuckDB, not proven on live Trino.

```bash
python3 scripts/ci/check-data-contracts.py               # check every contracts/*.json
python3 scripts/ci/check-data-contracts.py --self-test   # verify the checker with good, missing and tampered fixtures
python3 scripts/ci/check-data-contracts.py --contract other.json --root /path/to/checkout
```

The checker is a Beluga minimum profile, not a full ODCS schema validator. It checks required fields (`apiVersion`, `kind`, `id`, `version`, `status`, `name`, `domain`, purpose and limits, owner, column descriptions and classifications) and a `major.minor.patch` version, compares column names and types with the contract's `beluga.schemaSource` (Flink DDL or dbt `schema.yml`) and requires owner, classification and retention to match the registry. Quality rules are still text expectations and are not executed.

- Compatibility is checked against a git base (`--base-ref`, default `origin/main`): a new column needs a minor bump; removing a column or changing or narrowing a type needs a major bump. Without a base it is skipped locally and fails in CI.
- **Lowering a classification (such as `pii` → `internal`) or removing or shortening retention is refused regardless of the version bump.** The only exception is a `pii` → `internal` downgrade or a shortened day-based retention of the same contract with an approval record (approver, reason, date) added to `policies/contract-approvals.json` in the same change. The approval list is currently empty, and this is a procedural control, not identity proof.
- `check-dbt-source-drift.py` fails when `dbt/models/sources.yml` drifts from the Flink sink DDL and the PostgreSQL origin.

## Static column lineage

```bash
python3 scripts/ci/check-column-lineage.py > /tmp/column-lineage.json
python3 scripts/ci/check-column-lineage.py --output docs/generated/column-lineage.json
python3 scripts/ci/check-column-lineage.py --check     # compare the committed report with a regeneration
```

It reads `gitops/**/*.sql`, `sql/**/*.sql` and the dbt models and works out which input columns feed each output column (`scripts/lineage/`, `extractor_version` 2). For dbt models it resolves `ref()`/`source()` without dbt and flattens CTEs, so lineage reaches Silver and Gold. Unsupported Jinja or SQL is recorded as `unknown` with a reason. Row-selection dependencies such as WHERE and JOIN conditions are out of scope. All of it is static evidence, not runtime lineage.

Checks and reports that use lineage:

- `check-column-lineage-sensitivity.py`: fails when a `pii` column flows into a lower classification or an unresolved path has no reviewed allowlist entry.
- `check-governance-report.py --check`: fails when `docs/generated/governance-report.json` (owner, steward, classification, retention, lineage and contract versions, built from the registry and contracts) is stale. Freshness is not measured and is written as `not-measured`.
- CI's `column-lineage-pr-impact`: writes the columns a PR changes and their downstream impact to the job summary. Informational, never fails, and shows "Cannot determine" when it cannot analyze.

## Source registration preflight

`sources/shop/shop-cdc.json` is the registration manifest for the existing PostgreSQL CDC source. It holds the source identity, owner, class and mode, database, topic prefix, freshness and retention targets, source/table/column classifications and key fields, and no credentials.

```bash
python3 scripts/ci/check-source-onboarding.py
```

The checker reads the Debezium connector JSON and PUT connector name actually present in `03-strimzi-kafka.yaml` and the inline primary keys in `shop-schema.sql`, requires the table list, topic prefix, keys and column classifications to match exactly, and also compares owner, steward, classification, column set, retention and freshness with the `data-standards.yaml` registry. A parent classification must cover its PII children. Only shop PostgreSQL CDC is supported.

## API response contract drift

`contracts/apis/mock-rest/` is a fixture holding an OpenAPI contract and two documents that "assume the provider changed it". `contracts/apis/mock-legacy/` is an example JSON Schema contract for an API without OpenAPI. There is no real HTTP server. `make validate` checks every `contracts/apis/<dir>` with `--all`: a breaking change needs a version bump, and deleting a contract, unrecognized files and symlinks are refused.

```bash
python3 scripts/ci/check-api-contract-drift.py   # optional field added → NON_BREAKING, exit 0
python3 scripts/ci/check-api-contract-drift.py \
  --declared contracts/apis/mock-rest/openapi.json \
  --observed contracts/apis/mock-rest/observed-breaking.json   # field removed, type changed → BREAKING, exit 1
```

It compares OpenAPI 3.0/3.1 JSON per operation, response status, media type and nested field. Removing a field, changing a type, dropping a required guarantee, removing or renaming an operation, adding or removing a response status, and removing a media type are breaking; missing input, broken JSON or an unsupported schema exit 2.

## dbt quality gate

`make dbt-check` (`scripts/ci/check-dbt-project.py`) validates the dbt project against DuckDB fixtures without a cluster. `DBT_BIN` selects the dbt executable.

```bash
python3.12 -m venv .venv-dbt
.venv-dbt/bin/python -m pip install --require-hashes -r requirements-dbt-ci.txt -r images/dbt/requirements.txt
DBT_BIN=.venv-dbt/bin/dbt make dbt-check
```

1. Runs `dbt build` on the valid fixture and checks the exact Gold expectations.
2. In a negative build with an invalid status mixed in (`gate_negative`), requires the test to fail and Gold to be **skipped**. A nonzero exit alone does not pass. Two negative builds that drop or retype a column in the Gold SQL must fail with a dbt contract error.
3. Runs `parse --target trino` offline with a dummy JWT. A successful parse proves neither SQL execution nor an authenticated connection.

Critical tests (`order_id` not_null and unique, accepted status, no negative amounts or revenue) use `severity: error`. `dbt build` skips downstream nodes when an upstream test fails, but it does not roll back a model that failed its own tests. `dbt/models/exposures.yml` declares only the consumer that exists in the repository (the Superset "Beluga Overview" dashboard reading `lake.orders`).

Cluster runs use the `trino` target. Connection values come from `DBT_TRINO_HOST` (default `trino.analytics.svc.cluster.local`), `DBT_TRINO_PORT` (8443), `DBT_TRINO_HTTP_SCHEME` (https), `DBT_TRINO_USER` and `DBT_TRINO_CERT`; the token comes from `DBT_ENV_SECRET_TRINO_JWT`, which has no default.

### Run audit table

Every `dbt build` with node results appends one row per model, test and seed (failed and skipped included) to `gold_shop.dbt_run_audit` through `on-run-end` hooks. The table sits outside the model graph, so rebuilds keep earlier rows, and a failed audit write fails an otherwise successful build. The last hook deletes rows older than 90 days (irreversible once the previous Iceberg snapshots expire after 7 days), and the table is part of the hourly maintenance DAG. The main columns are `invocation_id`, `run_started_at`, `dbt_version`, `target_name`, `project_git_revision` (the image's `BELUGA_DBT_GIT_SHA`), `orchestrator_run_id` (the Airflow `run_id`, default `manual`), `node_unique_id`, `resource_type`, `status`, `execution_time`, `rows_affected`, `failures` and `message`. `svc-dbt` can query it with its existing Gold SELECT grant, and Manager's `svc-manager-quality-reader` reads only this table to show the last test results in the catalog as "passed", "failed" or "cannot determine".
