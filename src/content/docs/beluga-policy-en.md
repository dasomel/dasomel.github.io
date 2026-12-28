---
title: Policy Declarations & Compiler
description: The YAML schema for groups, roles, resources and catalog grants in policies/, the masking, row-filter and procedure-grant rules, policyctl compilation and where the outputs are deployed.
project: Beluga
path: beluga/policy
order: 1510
lastModified: 2026-12-28
---

# Policy Declarations & Compiler

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

Beluga's access rights start from one set of YAML files in `policies/`. `policyctl` in `manager/packages/policy-compiler` compiles them into Trino OPA Rego, PostgreSQL grant DDL and a Keycloak role/group spec, and the outputs are committed as chart files and deployed through GitOps.

<Mermaid chart={`flowchart LR
  Y["policies/*.yaml"] --> C["policyctl compile"]
  C --> R["trino.rego"]
  C --> S["roles.sql"]
  C --> K["keycloak.json"]
  R --> OPA["beluga-platform files/opa/trino.rego · OPA"]
  S --> PG["beluga-data files/db-roles.sql · hook Job"]
  K --> T14["tests/14 · checked against the Keycloak declaration"]`} />

## Declaration files

| File | Required | Top-level keys |
|---|---|---|
| `roles.yaml` | yes | `roles` |
| `groups.yaml` | yes | `groups` |
| `resources.yaml` | yes | `resources`, optional `schemaGrants`, `procedureGrants` |
| `catalog.yaml` | no | `catalogGrants`, optional `queryOwnerGrants` |
| `logins.yaml` | no | `logins` (PostgreSQL login roles: `beluga-analyst`, `beluga-engineer` and `beluga-admin` on `shop`) |

Each file is read with a strict schema, so even a top-level typo such as `resourcs:` is an error. `policies/` also holds `data-standards.yaml`, `contract-approvals.json` and `column-lineage-sources.yaml` ([Data Governance](/oss/en/beluga/data-governance)) and `license-policy.yaml`, `quarantine.yaml`, `security-exceptions.yaml` and `asset-lifecycle.yaml` ([Validation Gates](/oss/en/beluga/validation-gates)), but those are not compiler inputs.

### Roles and groups

- Roles: `name` and optional `includes` (roles to inherit). v0.3.0 declares the inheritance chain `analysts` ← `engineers` ← `admins`, plus service roles without inheritance, `transformers` (dbt), `maintainers` (Iceberg maintenance) and `quality_readers` (Manager quality results). Inheritance becomes Keycloak composite roles.
- Groups: `name` and `roles`. Six groups of the same names each hold their role. In OpenLDAP, `svc-dbt` is a member of `transformers`, `svc-maintenance` of `maintainers` and `svc-manager-quality-reader` of `quality_readers`.

### Resource grants

```yaml
resources:
  - resource: lake.customers        # schema.table
    classification: pii             # public | internal | pii
    sensitiveColumns: [city, email, name]
    engine: trino                   # trino (default) | postgres
    grants:
      - roles: [engineers]
        privileges: [select, insert, update, delete]
        allowUnmasked: true
        # columnMask: { email: hash }   # hash | partial | null
        # rowFilter: "region = 'kr'"
```

The validation rules (error codes):

- A `pii` resource needs `sensitiveColumns` (`PII_NO_SENSITIVE_COLUMNS`), and each `select` grant must mask every sensitive column with `columnMask` or set `allowUnmasked: true` (`PII_UNMASKED`).
- Declare each resource in one entry only (`DUPLICATE_RESOURCE`); splitting it would bypass the masking-conflict check between grants (`CONFLICTING_MASK`).
- `rowFilter` accepts only the allowed grammar: AND and OR cannot be mixed and parentheses are not supported (`ROW_FILTER_REJECTED`).
- `engine: postgres` resources compile to standard table GRANTs only, so `columnMask` and `rowFilter` are not allowed (`POSTGRES_UNSUPPORTED_MASK`, `POSTGRES_UNSUPPORTED_ROW_FILTER`).
- Unknown roles, cyclic inheritance, invalid identifiers and role/login name collisions are errors too (`UNKNOWN_ROLE`, `CYCLIC_INHERITANCE`, `INVALID_IDENTIFIER`, `ROLE_NAME_COLLISION`, `LOGIN_NAME_COLLISION`).

The Rego gets a guard so that groups holding an `allowUnmasked` grant are not subject to other grants' masks and row filters. A `partial` mask replaces values whose length without spaces and control characters is 1 or 2 with `***`. `make validate` rejects `hash` and `partial` masks on columns that are not unbounded varchar (every query of the masked role would fail in Trino). The deployed policy declares no masks. A resource's classification and `sensitiveColumns` must also equal `data-standards.yaml`.

`resources.yaml` declares the `lake.*` sources and the dbt outputs `silver_shop.orders` and `gold_shop.daily_revenue` (analyst `select`), `gold_shop.dbt_run_audit` (`quality_readers` `select`), and PostgreSQL `public.orders` and `public.customers`. The sensitive columns of `lake.customers` and `public.customers` are `city`, `email` and `name`, and analysts are denied.

### Schema, procedure and catalog grants

| Block | Use | Constraints |
|---|---|---|
| `schemaGrants` | Operations that let `transformers` create and write tables and views in `iceberg`'s `silver_shop` and `gold_shop` | `catalog` must be `iceberg`, explicit schema identifiers, operations from a fixed set of 17 |
| `procedureGrants` | Lets `maintainers` run `optimize` and `expire_snapshots` on six tables (including `gold_shop.dbt_run_audit`) | Wildcard-free `schema.table` list, only those two procedures. Implies no data privileges |
| `catalogGrants` | Query entry to `iceberg` for `analysts` (ExecuteQuery, AccessCatalog, Show*, Filter*, ...) and ExecuteQuery and AccessCatalog for `quality_readers` | From a set of 12 query operations |
| `queryOwnerGrants` | Lets `admins` view and kill other users' Trino queries (`ViewQueryOwnedBy`, `FilterViewQueryOwnedBy`, `KillQueryOwnedBy`) | Only those three operations. Query text including literals is visible. No system table or procedure access |

## Running policyctl

```bash
cd manager
npm install
npm run policyctl -- compile "$PWD/../policies" --out /tmp/policy-out
# writes trino.rego, roles.sql and keycloak.json to /tmp/policy-out
```

`npm run policyctl` runs inside the policy-compiler workspace directory, so pass the policy directory as an absolute path (`tests/14` does the same). `compile` is the only subcommand and `--out` is required. Argument errors exit 2; declaration errors print a message without a stack trace and exit 1. The CLI's messages are in Korean.

| Output | Deployed to | How it is checked |
|---|---|---|
| `trino.rego` | `gitops/charts/beluga-platform/files/opa/trino.rego` (header: generated, do not edit). Default `allow := false` | `tests/14` requires 0 diff against a fresh compile |
| `roles.sql` | Generated Body of `gitops/charts/beluga-data/files/db-roles.sql` (policy roles, login roles, memberships and `CONNECT` from `logins.yaml`, table grants), applied by a hook Job | Byte-identical Generated Body. The hand-written epilogue may only hold the bootstrap wiring pinned by ADR-0013 |
| `keycloak.json` | Not deployed directly | `realmRoles` and `groups` must match the declaration exactly |

`tests/14-policy-compiler-seam.sh` runs these comparisons with the in-tree `manager/` compiler in `make validate` and CI, and also checks that it really fails when `trino.rego` or `db-roles.sql` is tampered with. The hand-written epilogue adds `beluga_admin` to `admins`, keeps `CONNECT` and `TEMPORARY` on `shop` for `admins` and revokes `CREATE`, so `beluga-admin` cannot create schemas, publications or extensions in `shop`.

OPA loads `kafka.rego` alongside `trino.rego` and writes decision logs to the console. The Kafka OPA authorizer (`strimzi.opaAuthorizer`) is off by default in v0.3.0.

## Policy summary in Manager

Manager's Policy view and `GET /api/v1/policies` show a snapshot compiled from the same declarations during build preparation (`overviewPolicy.generated.ts`, `npm run generate:overview-policy`). The API process does not read `policies/` at runtime, so a policy change shows up only after the Manager image is rebuilt. See the [Manager Web Console Guide](/oss/en/beluga/manager-console).
