---
title: Data Governance & Quality Checks
description: The data standards registry, the ODCS data contract, static column lineage, the source registration preflight, API contract drift, the dbt quality gate and the run audit table.
project: Beluga
path: beluga/data-governance
order: 1511
lastModified: 2026-12-27
---

# Data Governance & Quality Checks

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

Most of Beluga's governance features are **static checks that compare SQL, JSON and YAML in the repository without a cluster**. All of them are part of `make validate` and run on stdlib Python. They do not sync a runtime catalog or measure real data, so a passing check means "the declaration matches the DDL", not that the data is actually in that state.

The repository's `docs/` also holds documents on PII classification enforcement, a data quality framework, data lifecycle, medallion layout and lineage metadata, but in v0.2.0 they are all **proposals**, so this page leaves them out.

## Data standards registry

`policies/data-standards.yaml` is the metadata source for six persisted tables (the five under access policy plus the CDC heartbeat).

| Area | Tables | DDL source |
|---|---|---|
| PostgreSQL source | `public.customers`, `public.orders`, `public.cdc_heartbeat` | `beluga-data/files/shop-schema.sql` |
| Iceberg canonical | `lake.customers`, `lake.orders`, `lake.events_enriched` | `lakekeeper.lake.*` in `beluga-data/files/flink-sql/*.sql` |

- Identifiers match `^[a-z][a-z0-9_]*$`, and the reserved word `timestamp` is forbidden. Suffix `_at` must be a timestamp and `_date` a date.
- Tables require `owner`, `classification`, `description`, `retention` and `freshness`; columns require `description` and `classification`. Classifications are `internal` and `pii`, and durations follow an ISO-8601 duration pattern. The completeness threshold is 100%.
- `scripts/ci/check-data-standards.py` strips SQL comments, parses every non-temporary `CREATE TABLE` in scope and matches it 1:1 against the registry. A new unregistered DDL, a stale registry entry, or a CTAS/`LIKE` that declares no columns fails.
- `baselines` is a ratchet for existing violations only. Every entry needs an issue and a reason and must match a current violation exactly; in v0.2.0 it is empty.

## Data contract (ODCS)

`contracts/lake.events_enriched.json` is the data contract for the per-user one-minute aggregate table, expressing ODCS v3.2.0 as JSON.

```bash
python3 scripts/ci/check-data-contracts.py               # check the default contract
python3 scripts/ci/check-data-contracts.py --self-test   # verify the checker with good, missing and tampered fixtures
python3 scripts/ci/check-data-contracts.py --contract other.json --root /path/to/checkout
```

The checker is a Beluga minimum profile, not a full ODCS schema validator. It checks required fields (`apiVersion`, `kind`, `id`, `version`, `status`, `name`, `domain`, purpose and limits, owner, column descriptions and classifications) and a `major.minor.patch` version, and requires the names and `physicalType` of `schema[].properties[]` to equal `lakekeeper.lake.events_enriched` in the Flink DDL exactly (order ignored). The parser supports only STRING, BIGINT, TIMESTAMP(3) and NOT ENFORCED primary keys; new syntax fails. Quality rules are still text expectations and are not executed.

## Static column lineage

```bash
python3 scripts/ci/check-column-lineage.py > /tmp/column-lineage.json
python3 scripts/ci/check-column-lineage.py --output docs/generated/column-lineage.json
python3 scripts/ci/check-column-lineage.py --check     # compare the committed report with a regeneration
```

It reads `gitops/**/*.sql` and `sql/**/*.sql` and works out which input columns feed each output column (`scripts/lineage/sql_lineage.py`). It supports Flink `INSERT INTO … SELECT` and Trino `CREATE [OR REPLACE] VIEW … AS SELECT`, simple arithmetic and CASE, flat JOINs, CAST, aggregates and string functions, and `TUMBLE_START/END`. CTEs, subqueries, UNION, window functions, `*` and ambiguous columns are recorded as `unknown` with a reason, which by itself does not fail. Row-selection dependencies such as WHERE and JOIN conditions are out of scope.

## Source registration preflight

`sources/shop/shop-cdc.json` is the registration manifest for the existing PostgreSQL CDC source. It holds the source identity, owner, class and mode, database, topic prefix, freshness and retention targets, source/table/column classifications and key fields, and no credentials.

```bash
python3 scripts/ci/check-source-onboarding.py
```

The checker reads the Debezium connector JSON and PUT connector name actually present in `03-strimzi-kafka.yaml` and the inline primary keys in `shop-schema.sql`, and requires the table list, topic prefix, keys and column classifications to match exactly. A parent classification must cover its PII children. Only shop PostgreSQL CDC is supported.

## API response contract drift

`contracts/apis/mock-rest/` is a fixture holding an OpenAPI contract and two documents that "assume the provider changed it". There is no real HTTP server.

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
2. In a negative build with an invalid status mixed in (`gate_negative`), requires the test to fail and Gold to be **skipped**. A nonzero exit alone does not pass.
3. Runs `parse --target trino` offline with a dummy JWT. A successful parse proves neither SQL execution nor an authenticated connection.

Critical tests (`order_id` not_null and unique, accepted status, no negative amounts or revenue) use `severity: error`. `dbt build` skips downstream nodes when an upstream test fails, but it does not roll back a model that failed its own tests.

Cluster runs use the `trino` target. Connection values come from `DBT_TRINO_HOST` (default `trino.analytics.svc.cluster.local`), `DBT_TRINO_PORT` (8443), `DBT_TRINO_HTTP_SCHEME` (https), `DBT_TRINO_USER` and `DBT_TRINO_CERT`; the token comes from `DBT_ENV_SECRET_TRINO_JWT`, which has no default.

### Run audit table

Every `dbt build` with node results appends one row per model, test and seed (failed and skipped included) to `gold_shop.dbt_run_audit` through `on-run-end` hooks. The table sits outside the model graph, so rebuilds keep earlier rows, and a failed audit write fails an otherwise successful build. The main columns are `invocation_id`, `run_started_at`, `dbt_version`, `target_name`, `project_git_revision` (the image's `BELUGA_DBT_GIT_SHA`), `orchestrator_run_id` (the Airflow `run_id`, default `manual`), `node_unique_id`, `resource_type`, `status`, `execution_time`, `rows_affected`, `failures` and `message`. `svc-dbt` can query it with its existing Gold SELECT grant.
