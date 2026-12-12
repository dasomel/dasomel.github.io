---
title: Policy Declarations & Compiler
description: The YAML schema for groups, roles, resources and catalog grants in policies/, the masking, row-filter and procedure-grant rules, policyctl compilation and where the outputs are deployed.
project: Beluga
path: beluga/policy
order: 1510
lastModified: 2026-12-11
---

# Policy Declarations & Compiler

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-11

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
| `catalog.yaml` | no | `catalogGrants` |
| `logins.yaml` | no | `logins` (PostgreSQL login roles; not present in v0.2.0 `policies/`) |

Each file is read with a strict schema, so even a top-level typo such as `resourcs:` is an error. `policies/` also holds `data-standards.yaml` ([Data Governance](/oss/en/beluga/data-governance)) and `license-policy.yaml` ([Validation Gates](/oss/en/beluga/validation-gates)), but those are not compiler inputs.

### Roles and groups

- Roles: `name` and optional `includes` (roles to inherit). v0.2.0 declares the inheritance chain `analysts` ← `engineers` ← `admins`, plus service roles without inheritance, `transformers` (dbt) and `maintainers` (Iceberg maintenance). Inheritance becomes Keycloak composite roles.
- Groups: `name` and `roles`. Five groups of the same names each hold their role. In OpenLDAP, `svc-dbt` is a member of `transformers` and `svc-maintenance` of `maintainers`.

### Resource grants

```yaml
resources:
  - resource: lake.customers        # schema.table
    classification: pii             # public | internal | pii
    sensitiveColumns: [email]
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

The Rego gets a guard so that groups holding an `allowUnmasked` grant are not subject to other grants' masks and row filters.

### Schema, procedure and catalog grants

| Block | Use | Constraints |
|---|---|---|
| `schemaGrants` | Operations that let `transformers` create and write tables and views in `iceberg`'s `silver_shop` and `gold_shop` | `catalog` must be `iceberg`, explicit schema identifiers, operations from a fixed set of 17 |
| `procedureGrants` | Lets `maintainers` run `optimize` and `expire_snapshots` on five tables | Wildcard-free `schema.table` list, only those two procedures. Implies no data privileges |
| `catalogGrants` | Query entry to `iceberg` for `analysts` (ExecuteQuery, AccessCatalog, Show*, Filter*, ...) | From a set of 12 query operations |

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
| `roles.sql` | Generated Body of `gitops/charts/beluga-data/files/db-roles.sql`, applied by a hook Job | Byte-identical Generated Body, no `REVOKE` or `ALTER DEFAULT PRIVILEGES` that would break default deny |
| `keycloak.json` | Not deployed directly | `realmRoles` and `groups` must match the declaration exactly |

`tests/14-policy-compiler-seam.sh` runs these comparisons with the in-tree `manager/` compiler in `make validate` and CI, and also checks that it really fails when `trino.rego` or `db-roles.sql` is tampered with.

OPA loads `kafka.rego` alongside `trino.rego`, but the Kafka OPA authorizer (`strimzi.opaAuthorizer`) is off by default in v0.2.0.

## Policy summary in Manager

Manager's Policy view and `GET /api/v1/policies` show a snapshot compiled from the same declarations during build preparation (`overviewPolicy.generated.ts`, `npm run generate:overview-policy`). The API process does not read `policies/` at runtime, so a policy change shows up only after the Manager image is rebuilt. See the [Manager Web Console Guide](/oss/en/beluga/manager-console).
