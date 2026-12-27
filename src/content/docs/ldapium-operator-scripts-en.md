---
title: Operator Scripts and Make Targets
description: Make targets, credential, backup and restore script options, dedicated replication identity commands, replication checks, LDIF migration dry-run, and benchmark and repository check scripts.
project: ldapium
path: ldapium/operator-scripts
order: 1710
lastModified: 2026-12-28
---

# Operator Scripts and Make Targets

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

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

From 0.4.0, `export-audit-log.sh`, `bench-replication.sh`, `detect-config-drift.sh` and `scripts/dev/keycloak-local.sh` send the LDAP password over stdin instead of a `-w` argument. `export-audit-log.sh` runs `kubectl exec -i`, and `detect-config-drift.sh` runs `kubectl exec -i` without `sh -c`.

The local Keycloak helper for development (`scripts/dev/keycloak-local.sh`) gives `cn=keycloak-svc` a new random password on every `up` (needs `openssl`) and sends it to `kcadm.sh` in a request body on stdin. An account created earlier with the fixed password gets a new one on the next `up`; if you will not run `up` again against that directory, delete the entry. It stops if an entry at that DN was not created by the helper.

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

From 0.4.0, `backup.sh` and `export-incident-evidence.sh` create their output with `umask 077` also when `--password-file` is used or no password is needed, and the chart's backup CronJob creates owner-only files. Verify, ship and restore as the same user (uid 999 for the CronJob's files) or as root, and check copy jobs that run as another uid. Existing files keep their mode, so run `chmod -R go-rwx` once on earlier output you keep. `restore.sh` marks the restored data as complete (`.first-sync`).

## Session log migration (`scripts/replication-sessionlog.sh`)

Removes the syncprov session log from multi-provider clusters created up to 0.3.3 (#524). It only uses `cn=config`, so run it from a `v0.4.0` or `v0.4.1` checkout against the running release before upgrading. It needs Python 3 and whichever of `kubectl`, `docker` or the OpenLDAP client tools matches the target. Single-replica installs are not affected.

| Subcommand | Effect |
|---|---|
| `status` | Session log setting per node. Warns `MIXED` when they differ |
| `check` | Compares every entry (`entryCSN` and user attributes) on every node. Prints attribute names, never values |
| `disable` | Only when all nodes are up and identical: removes `olcSpSessionlog` lowest serverID first, writes and removes one test entry, and compares again. Safe to re-run |

Choose one target: `-r <release>` (with `-n`), `--statefulset`, `--container` (once per node) or `--uri` (once per node). The password is read from the node container's environment, or the `--admin-password-file` value is passed over stdin; it never appears in an argument list. `--uri` requires `--admin-password-file`, and `ldap://` needs `--allow-cleartext`. Use `--config-password-file` if the `cn=config` admin password differs.

```bash
scripts/replication-sessionlog.sh status -n <ns> -r <release>
scripts/replication-sessionlog.sh check  -n <ns> -r <release>
scripts/replication-sessionlog.sh disable -n <ns> -r <release>
```

Stop writes during `check` and `disable` and take a backup first. Data is never repaired automatically. If it stops halfway, restart nothing and follow [Upgrading](/oss/en/ldapium/upgrading).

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

`scripts/check-replication-identity.sh` is the standalone version of the same checks. `--uri`, `--base`, `--admin-password-file` and `--ca-file` are required; the data comparison also needs `--identity-password-file`, and `--configuration-only` or `--dedicated` needs `--config-password-file`. Add other nodes with `--peer`. It takes `--require-converged`, `--dedicated`, `--configuration-only`, `--canary`, `--divergence` (`--divergence-window-minutes` 45, `--divergence-grace-seconds` 5, `--divergence-max-candidates` 500) and `--container`. It compares stable-CSN data as seen by the admin and by the dedicated identity, and checks the identity configuration conditions and the consumer credential fingerprint.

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

What changed in 0.4.0:

- `export-audit-log.sh` no longer loses records when the log or accesslog holds bytes that are not UTF-8 (on macOS the run aborted part-way). Such bytes appear as `\udc80`-`\udcff`, so consumers must accept or replace lone surrogates.
- The audit export parsers refuse, without decoding, a base64 value containing characters outside the base64 alphabet. Output for valid input is unchanged.
- `detect-config-drift.sh` and `export-incident-evidence.sh` could leave part of the replication password in their output when it contains a double quote, or all of it when it is not ASCII. **Take new baselines and delete the old ones**, and check evidence bundles from earlier versions before sharing them.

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
| `verify-chart-schema.sh` | Renders the chart's per-conditional-path profiles and validates them against the Kubernetes 1.32.0 and 1.37.4 schemas with kubeconform (`KUBERNETES_VERSIONS` overrides the list) |
| `licenses.sh [--check]` | Regenerates the third-party license list, or checks freshness and the allow-list |
| `govulncheck.sh` | Go vulnerability check |
| `bundle-go-modules.sh` | Bundles the Go module cache of `ui/backend` into a tarball so source builds work in an air-gapped network |
| `rollback-dependency.sh --to REF` | Reverts `go.mod`/`go.sum` to a given git ref when a dependency is compromised |
| `upstream-its-watch.sh` | Checks the upstream status of OpenLDAP ITS#10664 weekly (#471) |
