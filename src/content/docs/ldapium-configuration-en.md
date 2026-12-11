---
title: Configuration Reference
description: Tables of the server image environment variables and Helm chart values (directory, limits, hardening, overlay modules, TLS, replication, seed, helm test, storage, NetworkPolicy), taken from the code.
project: ldapium
path: ldapium/configuration
order: 1706
lastModified: 2026-12-11
---

# Configuration Reference

> Based on ldapium v0.3.2 (released 2026-11-13, OpenLDAP 2.6.16) · checked 2026-12-11

This page collects the settings that the server image (`image/entrypoint.sh`, `image/README.md`) and the Helm chart (`charts/ldapium/values.yaml`, `charts/ldapium/README.md`) accept. Management UI and machine-auth settings are in [Management UI and HTTP API](/oss/en/ldapium/management-ui) and [Machine Bearer Authentication](/oss/en/ldapium/machine-auth); audit and metrics settings are in [Audit and Observability](/oss/en/ldapium/audit-observability).

## When settings apply

Settings take effect at one of two points. If you do not tell them apart, you can change a value and see nothing happen.

| When | Settings |
|---|---|
| First bootstrap only | `LDAP_SIZE_LIMIT`, `LDAP_TIME_LIMIT`, `LDAP_DB_MAX_SIZE`, `LDAP_PASSWORD_HASH`, `LDAP_UNIQUE_ATTRIBUTES`, `LDAP_PASSWORD_POLICY_ENABLED`, `LDAP_PASSWORD_FAILURE_INTERVAL`, `LDAP_ANONYMOUS_READ_BASE`, `LDAP_AUDIT_ENABLED`, `LDAP_ACCESSLOG_ENABLED`, seed LDIF |
| Reconciled on every start | `ldap.limits.*` (idle/write timeout, pending, sockbuf, filter depth), `LDAP_TLS_EC_NAME`, the three hardening flags (`LDAP_REQUIRE_TLS` etc.), `LDAP_PPM_ENABLED`, overlay module toggles, the replication peer list |

When a reconciled value is turned off, the image removes it from `cn=config` only if it still matches the value the image wrote; values an operator added with `ldapmodify` are left alone. To change a bootstrap-only value later, edit it with `ldapmodify` or start from a new volume.

## Server image environment variables

With Helm, these variables are filled from chart values (right-hand column). With Docker Compose or `docker run`, set them yourself.

### Directory and administrator

| Variable | Default | Description | Chart value |
|---|---|---|---|
| `LDAP_ROOT_DN` | required | Must start with `dc=`; empty refuses to start | `ldap.rootDN` |
| `LDAP_ORG_NAME` | first `dc=` of the root DN | `o:` of the root entry | `ldap.orgName` |
| `LDAP_ADMIN_DN` | `cn=admin,<root DN>` | RDN must be `cn=` | `ldap.adminDN` |
| `LDAP_ADMIN_PASSWORD` / `_FILE` | generated | `_FILE` wins. If neither is set, a 64-digit hex value is generated on a new volume only and stored in `.credentials/ldap-admin-password` (600). With replication on, or when the existing config needs the original password, it refuses to start instead of generating | `auth.*` |
| `LDAP_ANONYMOUS_READ_BASE` | empty (whole DIT) | Narrows anonymous read (`entry`/`uid`/`objectClass`) to this subtree | `ldap.anonymousReadBase` |
| `LDAP_SEED_DIR` | `/opt/ldifs` | `ldapadd` of every `*.ldif` here in sorted order. Runs once, on the first bootstrap of the node that creates the base DIT; on failure the whole bootstrap is rolled back and retried on the next start | `seed.*` |
| `LDAP_LOG_LEVEL` | `stats` | Passed to `slapd -d` | `ldap.logLevel` |

### Database and connection limits

| Variable | Default | Description | Chart value |
|---|---|---|---|
| `LDAP_SIZE_LIMIT` | `10000` | `olcSizeLimit`. A number or `unlimited` | none |
| `LDAP_TIME_LIMIT` | `3600` | `olcTimeLimit` (seconds) | none |
| `LDAP_DB_MAX_SIZE` | `1073741824` | `olcDbMaxSize` (bytes). If left empty, the chart derives it from `persistence.data.size` | `ldap.dbMaxSize` |
| `LDAP_MAX_OPEN_FILES` | `4096` | Soft open-file limit applied before `exec slapd`. The connection table reserves about 680 bytes per fd, so raise the memory limit along with it | `ldap.maxOpenFiles` |
| `LDAP_IDLE_TIMEOUT` / `LDAP_WRITE_TIMEOUT` | `600` / `30` | `olcIdleTimeout` / `olcWriteTimeout` (seconds, `0` disables) | `ldap.limits.idleTimeout` / `writeTimeout` |
| `LDAP_CONN_MAX_PENDING` / `_AUTH` | `100` / `1000` | Pending requests per connection (anonymous/authenticated) | `ldap.limits.connMaxPending` / `connMaxPendingAuth` |
| `LDAP_SOCKBUF_MAX_INCOMING` / `_AUTH` | `262143` / `4194303` | Maximum incoming PDU size (anonymous/authenticated) | `ldap.limits.sockbufMaxIncoming` / `sockbufMaxIncomingAuth` |
| `LDAP_MAX_FILTER_DEPTH` | `20` | Rejects deeply nested search filters | `ldap.limits.maxFilterDepth` |
| `LDAP_PAGED_TOTAL_LIMIT` | unset | See "Paged search total limit" below | `ldap.limits.pagedTotal` |

`connMaxPending*` and `sockbufMaxIncoming*` only pin slapd's compiled defaults explicitly; they add no new limit. On an upgraded existing install, however, connections idle for more than 600 seconds are closed and filters deeper than 20 are rejected, so connection-pool clients without health checks may see one failure.

**Paged search total limit**: `olcSizeLimit` applies to the whole paged search, not to a page. `LDAP_PAGED_TOTAL_LIMIT` is a stateless opt-in.

- Unset: `olcLimits` is neither read nor changed.
- A positive integer (up to `2147483647`) or `unlimited`: one `users size.prtotal=<value>` rule is appended after the operator's rules, so authenticated non-admin identities can page past `LDAP_SIZE_LIMIT`. While it is on, the `users` selector is reserved.
- `off`: removes only that rule.

If applying or verifying fails, startup stops; `0`, leading zeros, negative and out-of-range values are rejected. When on, every authenticated user can page through everything the ACLs allow, so turn it on only when an API client must fetch full lists as a non-admin identity.

### Password hash and policy

| Variable | Default | Description | Chart value |
|---|---|---|---|
| `LDAP_PASSWORD_HASH` | `{ARGON2}` | `olcPasswordHash` on the frontend DB and the hash scheme for the bootstrap admin. Any slapd-supported value such as `{SSHA}` | `ldap.passwordHash` |
| `LDAP_PASSWORD_POLICY_ENABLED` | `true` | Creates, or omits, the `cn=default,ou=policies,<root DN>` policy entry and `olcPPolicyDefault` together | `ldap.passwordPolicyEnabled` |
| `LDAP_PASSWORD_MIN_LENGTH` | `8` | `pwdMinLength` | none |
| `LDAP_PASSWORD_MAX_FAILURE` | `5` | Failed binds before lockout (`pwdMaxFailure`) | none |
| `LDAP_PASSWORD_LOCKOUT_DURATION` | `900` | Lockout duration (seconds) | none |
| `LDAP_PASSWORD_FAILURE_INTERVAL` | `900` | Window in which failed binds are counted (seconds) | `ldap.passwordFailureInterval` |
| `LDAP_LASTBIND_ENABLED` / `_PRECISION` | `false` / `3600` | Records `pwdLastSuccess` on successful bind; minimum update interval per entry (seconds) | `ldap.lastBind.enabled` / `precision` |

- `ppolicy` runs with `olcPPolicyHashCleartext: TRUE`, so cleartext `userPassword` writes are hashed on store.
- The default Argon2 cost in this build is `m=7168,t=5,p=1` (7 MiB per hash, 5 iterations, 1 thread); account for it in CPU and memory sizing where login load is high.
- With replication and `ldap.lastBind.enabled=true` together, the chart refuses to render without `ldap.lastBind.allowWithReplication=true` (bind records during a partition reverted a password change made on another node).

### Hardening (opt-in, can break existing clients)

| Variable | Chart value | Effect | Constraints |
|---|---|---|---|
| `LDAP_REQUIRE_TLS` | `ldap.hardening.requireTls` | `olcSecurity: ssf=128` rejects cleartext TCP binds and operations; `olcLocalSSF: 128` keeps `ldapi://` working | Needs TLS. Refuses to start if any peer is not `ldaps://`. The chart fails to render with `metrics.enabled` (the exporter connects over loopback cleartext) |
| `LDAP_DISALLOW_ANON_BIND` | `ldap.hardening.disallowAnonBind` | `olcDisallows: bind_anon` | Cannot be combined with `ldap.anonymousReadBase`. Render fails when `ui.enabled` and `ui.ldap.userSearchFilter` is not empty |
| `LDAP_REQUIRE_AUTHC` | `ldap.hardening.requireAuthc` | `olcRequires: authc` | Same as above |

`disallowAnonBind` and `requireAuthc` block the anonymous uid-to-DN lookup that SSSD, Keycloak federation and UI uid login rely on. Moving those clients to a bind DN is up to the operator. With `requireTls` on and `ui.ldap.url` set to cleartext `ldap://`, the chart refuses to render unless `ui.ldap.startTLS=true` (and `ui.ldap.tlsCACert` for a private CA).

### Overlay modules

| Variable | Default | Chart value | Description |
|---|---|---|---|
| `LDAP_UNIQUE_ATTRIBUTES` | `uid,mail` | `ldap.uniqueAttributes` | Targets of the `unique` overlay. Empty means the overlay is not created (bootstrap only) |
| `LDAP_PPM_ENABLED` / `LDAP_PPM_MIN_CLASSES` | `true` / `1` | `ldap.modules.ppmEnabled` / `ppmMinClasses` | Password quality check (built without cracklib). `0`-`4`; only ASCII character classes count, so 2 or more rejects passwords made only of Hangul. Restart once with `false` before downgrading to an older image |
| `LDAP_DEREF_ENABLED` | `true` | `ldap.modules.derefEnabled` | Group member dereference in a single search |
| `LDAP_CONSTRAINT_ENABLED` / `_MAIL_REGEX` | `true` / `^[^@[:space:]]+@[^@[:space:]]+$` | `ldap.modules.constraintEnabled` / `constraintMailRegex` | Rejects malformed `mail` writes. Not applied to replication updates |
| `LDAP_NESTGROUP_ENABLED` | `false` | `ldap.modules.nestgroupEnabled` | Nested groups. `LDAP_NESTGROUP_BASE`, `LDAP_NESTGROUP_FLAGS` (default `member-filter memberof-filter`); `*-values` flags are rejected with replication |
| `LDAP_DYNLIST_ENABLED` | `false` | `ldap.modules.dynlistEnabled` | Dynamic groups (`groupOfURLs`), loads the `dyngroup` schema. Rejected with replication |
| `LDAP_SSSVLV_MAIN_ENABLED` | `false` | `ldap.modules.sssvlvMainEnabled` | Server-side sort/VLV. `LDAP_SSSVLV_MAX`/`_MAX_KEYS`/`_MAX_PER_CONN` default `10`/`5`/`5` |
| `LDAP_OTP_ENABLED` | `false` | `ldap.modules.otpEnabled` | TOTP overlay; needs per-user enrolment |

### TLS and mTLS

| Variable | Default | Description | Chart value |
|---|---|---|---|
| `LDAP_TLS_ENABLED` | `false` | `ldaps:///` listener | `tls.enabled` |
| `LDAP_TLS_CERT_FILE` / `_KEY_FILE` / `_CA_FILE` | none | Certificate, key and CA paths | `tls.certFile` / `keyFile` / `caFile` |
| `LDAP_TLS_EC_NAME` | unset | `olcTLSECName`. Validated at start with `openssl ecparam -list_curves`. Pinning one curve can drop clients that only use X25519/P-256 | `tls.ecName` |
| `LDAP_TLS_MUTUAL_AUTH` | `false` | Client certificate verification and SASL `EXTERNAL`. `olcTLSVerifyClient: try`, so a certificate is not required and password binds keep working. Needs TLS and a CA file | none |
| `LDAP_TLS_AUTHZ_REGEXP` / `LDAP_TLS_AUTHZ_DN` | `^cn=([^,]+)$` / `uid=$1,<root DN>` | `olcAuthzRegexp` mapping the certificate subject DN to a directory DN | none |

The chart has no mTLS setting. The project docs warn that a certificate the CA trusts but that is not mapped can still authenticate as its raw subject, so keep the CA's scope narrow.

### Replication

| Variable | Default | Description | Chart value |
|---|---|---|---|
| `LDAP_REPLICATION_ENABLED` | `false` | N-way multi-provider | `replication.enabled` (if unset, on automatically when `replicaCount > 1`) |
| `LDAP_REPLICATION_PEERS` | required with replication | LDAP URLs of every node including itself (comma-separated) | generated by the chart from the headless Service |
| `LDAP_SERVER_ID` | hostname `-<N>` + 1 | `1`..`4095`. Refuses to start if the hostname does not end in `-<N>` | StatefulSet ordinal |
| `LDAP_REPLICATION_BIND_DN` | admin DN | Peer bind identity | `replication.bindDN` |
| `LDAP_REPLICATION_PASSWORD` / `_FILE` | admin password | | `replication.existingSecret` / `existingSecretKey` (dedicated only) |
| `LDAP_REPLICATION_RETRY` | `5 10 30 +` | `olcSyncrepl retry=` | `replication.retry` |
| `LDAP_REPLICATION_INTERVAL` | `00:00:00:10` | `olcSyncrepl interval=` | `replication.interval` |
| `LDAP_REPLICATION_IDENTITY` | `admin` | `admin` / `prepare` / `dedicated`. See "Dedicated replication identity transition" in [Operations & Backup](/oss/en/ldapium/operations) | `replication.identity` |

`replication.clusterDomain` (default `cluster.local`) is used to build peer FQDNs and the UI's default `LDAP_URL`.

### Audit

| Variable | Default | Chart value |
|---|---|---|
| `LDAP_AUDIT_ENABLED` / `LDAP_AUDIT_FILE` | `false` / `/dev/stdout` | `audit.enabled` / `audit.file` |
| `LDAP_ACCESSLOG_ENABLED` / `_OPS` / `_PURGE_DAYS` | `false` / `reads bind` / `30` | `audit.accessLog.enabled` / `ops` / `purgeDays` |

Details are in [Audit and Observability](/oss/en/ldapium/audit-observability).

## Helm chart values (server side)

Chart values other than the `ldap.*`, `tls.*`, `replication.*` and `audit.*` values in the tables above.

| Value | Default | Description |
|---|---|---|
| `replicaCount` | `1` | Greater than 1 turns replication on automatically |
| `image.repository` / `tag` / `pullPolicy` | `ghcr.io/dasomel/ldapium` / `""` / `IfNotPresent` | An empty tag means the chart version |
| `imagePullSecrets`, `nameOverride`, `fullnameOverride` | empty | |
| `serviceAccount.create` / `name` / `annotations` | `true` / `""` / `{}` | Also controls the UI ServiceAccount when `ui.enabled` |
| `podAnnotations` / `podLabels` | `{}` | Server pod only |
| `auth.adminPassword` / `existingSecret` / `existingSecretKey` | `""` / `""` / `admin-password` | One of the first two is required for offline rendering |
| `persistence.config.size` / `persistence.data.size` | `1Gi` / `2Gi` | PVCs for `slapd.d` and MDB data. `storageClassName` `""`, `accessModes` `[ReadWriteOnce]` |
| `resources` | requests `100m`/`256Mi`, limits memory `256Mi` | No CPU limit |
| `podSecurityContext` / `securityContext` | fsGroup `999`, uid/gid `999`, non-root, all capabilities dropped, read-only rootfs, `RuntimeDefault` seccomp | `/tmp` and the ldapi run directory are emptyDir |
| `service.type` / `ldapPort` / `ldapsPort` | `ClusterIP` / `389` / `636` | `ldaps` is exposed only when `tls.enabled` |
| `pdb.enabled` / `minAvailable` | `true` / `1` | Rendered only when `replicaCount > 1` |
| `topologySpreadConstraints` | `[]` | When empty and `replicaCount > 1`, a hostname spread default is injected |
| `nodeSelector` / `tolerations` / `affinity` | empty | |
| `startupProbe` | period `5`, failure `60` | All three probes run `ldapwhoami` over the ldapi socket |
| `livenessProbe` / `readinessProbe` | period `10`, timeout `5`, failure `3` | |
| `seed.enabled` / `seed.ldifs` | `false` / `{}` | A filename-to-LDIF map mounted as a ConfigMap at `LDAP_SEED_DIR`. The project ships no default sample data |
| `tests.enabled` / `write` / `timeoutSeconds` | `true` / `true` / `60` | `helm test` pod. With `write=false`, read checks only |
| `networkPolicy.enabled` | `false` | See below |
| `networkPolicy.ingressFrom` | `[{podSelector: {}}]` | Peers allowed on 389/636. An empty list would mean allow-all, so it fails to render |
| `networkPolicy.monitoringNamespaceSelector` | `kubernetes.io/metadata.name: monitoring` | Namespace allowed to scrape 9330 when `metrics.enabled` |

**NetworkPolicy**: when on, the server pods get default-deny ingress, and only the following is allowed: 389/636 from `ingressFrom` (default: every pod in the same namespace), the chart's own server pods (replication), the UI pods when `ui.enabled`, the backup pods when `backup.enabled`, the check pods (636) when `replication.check.enabled`, and 9330 from the monitoring namespace when `metrics.enabled`. Egress is not restricted, and on a CNI that does not enforce NetworkPolicy it has no effect. When narrowing `ingressFrom`, include every namespace with LDAP clients, such as an SSSD gateway or Keycloak.

### Replication check CronJob

| Value | Default | Description |
|---|---|---|
| `replication.check.enabled` | `false` | Needs `replication.identity=dedicated` and `replication.check.image.*`; otherwise render fails |
| `replication.check.schedule` | `*/30 * * * *` | |
| `replication.check.requireConverged` | `true` | Convergence gate. `false` only warns |
| `replication.check.canary` | `false` | Each run writes one `cn=ridcheck-*` entry, checks that it replicated, then deletes it |
| `replication.check.divergence.enabled` / `windowMinutes` / `graceSeconds` / `maxCandidates` | `false` / `45` / `5` / `500` | Detects state divergence between providers (#434). `windowMinutes` must be at least the schedule interval plus grace |
| `replication.check.image.repository` / `tag` | `""` / `""` | An image with `python3` and `ldapsearch`. The server image has no Python |
| `replication.check.activeDeadlineSeconds` / `failedJobsHistoryLimit` | `600` / `3` | If failed Jobs are cleaned up immediately no alert fires, so keep failed history at 1 or more |

This CronJob mounts the admin Secret as 0400, so narrow RBAC in the namespace. Read the result from the Job exit code (0 pass, 1 defect, 2 no evidence) and the pod log (counts and fixed messages only). To run it once on demand, use `kubectl create job --from=cronjob/<fullname>-replication-check manual-1`.

## Combinations the chart refuses to render

The chart blocks invalid combinations at render time, not at install time. The main ones confirmed in the code and README:

- Offline rendering (`helm template`, `--dry-run=client`, GitOps) without an admin password or `auth.existingSecret`, or without a UI session secret (`ui.session.secret` or `existingSecret`)
- `ldap.hardening.requireTls` with `tls.enabled` off or with `metrics.enabled` on
- `disallowAnonBind`/`requireAuthc` together with `ldap.anonymousReadBase` or the UI uid login filter
- With replication: `ldap.lastBind.enabled` (without the allow flag), `ldap.modules.dynlistEnabled`
- `networkPolicy.ingressFrom: []`
- `replication.check.enabled` when `replication.identity` is not `dedicated`
- `ui.metrics.enabled` with an empty `ui.metrics.networkPolicy.from` or with `ui.metrics.port` set to `8080`
- A malformed `ui.basePath`, or ingress paths that do not start with that prefix
- `ui.machineAuth.write.enabled` when any of `ui.machineAuth.enabled`, `ui.idempotency.enabled` or `ui.replicaCount=1` is not met

The repository's `values.schema.json` also checks value formats at render time (for example, `1.5`, `0` and negative values for `ldap.limits.pagedTotal` are rejected).
