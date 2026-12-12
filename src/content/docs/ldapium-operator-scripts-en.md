---
title: Operator Scripts and Make Targets
description: Make targets, credential, backup and restore script options, dedicated replication identity commands, replication checks, LDIF migration dry-run, and benchmark and repository check scripts.
project: ldapium
path: ldapium/operator-scripts
order: 1710
lastModified: 2026-12-11
---

# Operator Scripts and Make Targets

> Based on ldapium v0.3.2 (released 2026-11-13, OpenLDAP 2.6.16) · checked 2026-12-11

This page lists the operator- and user-facing tools in the repository's `Makefile` and `scripts/`. CI-only helpers (for example `e2e-ldaps-probe.sh`) and test fixtures are left out. As a rule, no script takes a password as a command-line argument; they read it from a file or an environment variable.

## Make targets

`make` or `make help` prints the list.

| Target | Effect |
|---|---|
| `local-init` | If `.env` does not exist, creates it (umask 077) with `LDAP_ROOT_DN=dc=example,dc=org`, a generated admin password (24 bytes base64) and a session secret (48 bytes base64). Leaves an existing one alone |
| `local-up` / `local-down` / `local-logs` | Compose up (`--build -d`) / stop (volumes kept) / follow `ldap` and `ui` logs |
| `local-credentials` | `get-credentials.sh --local` |
| `frontend-dev` | Vite dev server at `http://127.0.0.1:5173` (needs `local-up` first) |
| `k8s-credentials` | `get-credentials.sh` (supports `KUBE_NAMESPACE`, `KUBE_RELEASE`) |
| `k8s-ui-forward` | Port-forwards the deployed UI Service to `127.0.0.1:8080` |
| `k8s-audit-export` | `export-audit-log.sh` output to stdout |
| `ldap-replication-load` | Optional JMeter read load on the local 3-node demo (`JMETER_PROPERTIES`, `LDAP_LOAD_THREADS`, `LDAP_LOAD_LOOPS`) |
| `bench-profile` | Large-scale benchmark profile (`BENCH_ENTRIES` default 1000000, `BENCH_OUT` default `.omc/bench-results`, `BENCH_IMAGE` default `ldapium:e2e`). Not part of `make check` |
| `check` | Lint, build, tests, chart lint and version/module/license checks in the same order as CI (registry checks excluded) |
| `licenses` | Regenerates `THIRD-PARTY-LICENSES.md` |
| `sbom` | Generates SPDX and CycloneDX SBOMs of the local images into `./sbom` (needs `syft`) |

## Credentials

`scripts/get-credentials.sh` follows the `secretKeyRef` that the running StatefulSet actually references, so it finds the right Secret whether the chart created it or `auth.existingSecret` is used.

| Option | Effect |
|---|---|
| `--local` | Reads from the running compose container. If the service is not up, uses `.env`; if the container cannot be read, fails unless `--allow-env` is given |
| `-n`, `-r` | Namespace, release |
| `--password-only` | Only the password, without a newline (for command substitution) |
| `--key NAME` | `LDAP_ADMIN_PASSWORD` (default) or `SESSION_SECRET` |
| `--ui-service` | Prints only `<namespace>/<service>` of the deployed UI |

```bash
ldapwhoami -x -D cn=admin,dc=example,dc=org -y <(./scripts/get-credentials.sh --password-only)
```

## Backup and restore script options

`scripts/backup.sh -b ROOT_DN [options]`

| Option | Default | Description |
|---|---|---|
| `-H`, `--url` | `LDAP_URL` or `ldap://localhost:389` | |
| `-D`, `--admin-dn` | `cn=admin,<root DN>` | |
| `--config-admin-dn` | `cn=admin,cn=config` | For the `cn=config` dump |
| `--password-file` / `--password-env` | `LDAP_ADMIN_PASSWORD` | |
| `-o`, `--output-dir` | `./ldap-backups` | Output directory |
| `-r`, `--retention-days` | `7` | Removes backups older than this |
| `--no-config` | | Skips the `cn=config` dump |
| `--no-record` | | Does not write a success record at `cn=backup,ou=operations,<root DN>` (a failed record only warns, and the backup still counts as successful) |

`scripts/restore.sh --backup-dir DIR [--manifest FILE] --target-config DIR --target-data DIR --confirm-offline [--force-empty]` does not connect to LDAP or start slapd, and runs only once `--confirm-offline` confirms the target is offline. It keeps the Base64 encoding of non-ASCII DNs and rejects unsupported encoding paths before emptying the target. `scripts/verify-backup.sh MANIFEST.sha256` checks files against the manifest. The procedure is in [Operations & Backup](/oss/en/ldapium/operations).

## Dedicated replication identity (`scripts/replication-identity.sh`)

Operator commands for moving to `replication.identity=dedicated`. They store no state and recompute it from the directory each time.

| Subcommand | Effect |
|---|---|
| `ensure --base DN --admin-password-file F --out F` | Creates `cn=replication-policy,<base>` and `cn=replicator,<base>` once, as ordinary replicated writes, and hands the generated credential over in a new 0600 file. Refuses if they already exist or overlap a rootDN |
| `reconcile ... --current-password-file F` | After a restore, matches the identity entry's credential to the current value and verifies it with a TLS bind. Fails without creating anything if the identity or policy entry is missing |
| `rotate ... --new-password-file F --peer URI...` | Rolling credential rotation (R0-R4). Signals a wait with exit code 3 until every node's consumer has the new credential; running it again resumes |
| `rollback-admin ... --peer URI...` | Gate before going back to admin replication |
| `retire ... --yes` | Removes the identity entries |

Common options are `--uri` (default `ldaps://localhost:636`), `--admin-dn`, `--root-dn` (repeatable) and `--config-dir` (default `/etc/openldap/slapd.d`). List every node of the cluster in `--peer`.

`scripts/check-replication-identity.sh` is the standalone version of the same checks. `--uri`, `--base`, `--peer`, `--admin-password-file` and `--ca-file` are required, and it takes `--require-converged`, `--dedicated`, `--configuration-only`, `--canary`, `--divergence` (`--divergence-window-minutes` 45, `--divergence-grace-seconds` 5, `--divergence-max-candidates` 500) and `--container`. It compares stable-CSN data as seen by the admin and by the dedicated identity, and checks the identity configuration conditions and the consumer credential fingerprint.

## Migration dry-run (`scripts/migration-dryrun.sh`)

```bash
scripts/migration-dryrun.sh external.ldif --base-dn dc=example,dc=org \
  [--image ldapium:e2e] [--unique-attributes uid,mail] -o report.json
```

Validates an external LDIF with `slapadd -u` (a dry run that writes nothing) inside a throwaway container of the ldapium image, and produces a deterministic JSON consistency report. It analyses objectClasses, unknown attributes, `unique` overlay conflicts, structural objectClass requirements and the base DN boundary, and for LDIF produced by a SCIM bridge or IdP sync tool it checks `ldapium-attribute-mapping-schema-version` compatibility. The LDIF is copied in with `docker cp` instead of a bind mount, and the container runs as uid 999. Exit codes are 0 clean, 1 findings, 2 error. The step-by-step migration procedure (assess, load, rebuild Keycloak, cut over, roll back) is in the repository's `docs/migration.md`.

## Audit, drift and evidence scripts

| Script | Description |
|---|---|
| `export-audit-log.sh` | Unified NDJSON of auditlog, accesslog and replication diagnostics |
| `verify-audit-chain.py` | Verifies the hash chain of a `--chain` export |
| `ship-audit-log.sh` | Sends NDJSON in batches to an HTTPS endpoint |
| `detect-config-drift.sh` | `cn=config` baseline comparison |
| `detect-entry-drift.sh` | Entry data baseline comparison |
| `export-incident-evidence.sh` | Incident evidence bundle |
| `machine-revocation.sh` | Manages machine token revocation entries |
| `check-machine-write-acl.sh` | Checks the machine write ACL order (read-only) |

Options and output are in [Audit and Observability](/oss/en/ldapium/audit-observability) and [Machine Bearer Authentication](/oss/en/ldapium/machine-auth).

## Benchmarks

| Script | Measures |
|---|---|
| `bench-load.sh` | Time to load synthetic LDIF with offline `slapadd` into a really bootstrapped `cn=config` |
| `bench-search.sh` | Search throughput and latency distribution on the volume built by `bench-load.sh` |
| `bench-replication.sh` | Installs the chart with `replicaCount=3` in the current Kubernetes context and measures write throughput and replication convergence |
| `bench-lifecycle.sh` | Joiner/mover/leaver workload against a container loaded with N identities |
| `bench-profile.sh` | Runs generate, load, search and single-connection write latency in one go and writes JSON and Markdown reports |
| `bench-ldap-replication-load.sh` | JMeter read load on the local 3-node demo |

Results (1M/10M profiles, estimates for 30M and above, SLO criteria) are in the repository's `docs/scale-benchmarks.md` and `scripts/bench-results/`. They come from the author's local VM, so measure again on your own hardware.

## Repository and supply-chain checks

| Script | Description |
|---|---|
| `check-versions.sh` | Checks that the release version (chart `version`, default image tag, compose images) and the OpenLDAP version (chart `appVersion`, Dockerfile `OPENLDAP_VERSION`) each agree |
| `check-modules.sh` | Checks that the modules the Dockerfile builds, the modules the bootstrap LDIF loads and the UI deployment metadata agree |
| `check-base-images.sh` | Checks that every `FROM` is pinned by digest and that the digest is a manifest list covering every shipped architecture |
| `verify-chart-schema.sh` | Renders the chart's per-conditional-path profiles and validates them against the Kubernetes schema with kubeconform |
| `licenses.sh [--check]` | Regenerates the third-party license list, or checks freshness and the allow-list |
| `govulncheck.sh` | Go vulnerability check |
| `bundle-go-modules.sh` | Bundles the Go module cache of `ui/backend` into a tarball so source builds work in an air-gapped network |
| `rollback-dependency.sh --to REF` | Reverts `go.mod`/`go.sum` to a given git ref when a dependency is compromised |
| `upstream-its-watch.sh` | Checks the upstream status of OpenLDAP ITS#10664 weekly (#471) |
