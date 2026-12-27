---
title: Audit and Observability
description: auditlog and accesslog auditing, unified NDJSON export with hash-chain verification, SIEM shipping, the Prometheus exporter with alert rules and a Grafana dashboard, cn=config and entry drift detection, and the incident evidence bundle.
project: ldapium
path: ldapium/audit-observability
order: 1709
lastModified: 2026-12-28
---

# Audit and Observability

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

All of ldapium's audit and observability features are off by default. Records add real log volume and disk usage, so a directory that never reads its audit trail does not pay that cost. This page is based on the Audit and Observability sections of `charts/ldapium/README.md`, `docs/audit-event-schema.md` and `docs/incident-evidence.md`.

## Audit logs

### Writes: auditlog

`audit.enabled=true` (image `LDAP_AUDIT_ENABLED`) turns on the `auditlog` overlay. Every add, modify, modrdn and delete leaves an LDIF record with the bound identity, source address and connection number.

```text
# modify 1787326667 dc=example,dc=org cn=admin,dc=example,dc=org IP=10.244.0.7:51220 conn=1001
dn: uid=alice,ou=people,dc=example,dc=org
changetype: modify
replace: sn
sn: Audited
```

Records go to `/dev/stdout` (`audit.file`) by default, so the container log collector handles retention, rotation and shipping. The overlay has no rotation, the data PVC is `ReadWriteOnce`, and an emptyDir disappears with the pod, so decide on rotation before switching to a file.

### Reads and binds: accesslog

`audit.accessLog.enabled=true` (image `LDAP_ACCESSLOG_ENABLED`) creates a second mdb database, `cn=accesslog`, on the data PVC and logs searches and binds. Failed binds are logged too (`olcAccessLogSuccess: FALSE`).

| Value | Default | Description |
|---|---|---|
| `audit.accessLog.ops` | image `reads bind`; `writes reads bind` when `ui.enabled` | Adding `extended` or `all` makes the image refuse to start (in OpenLDAP 2.6.15/2.6.16, accesslog aborts slapd on the first Password Modify, #398) |
| `audit.accessLog.purgeDays` | `30` | The overlay purges old records every hour |

Only `cn=admin,cn=accesslog` can read `cn=accesslog`. To use it from the management UI's History screen, add read access as described in [Management UI and HTTP API](/oss/en/ldapium/management-ui).

```bash
ldapsearch -x -D cn=admin,cn=accesslog -y <password-file> -b cn=accesslog \
  "(objectClass=auditBind)" reqStart reqDN reqResult
```

### Unified export (`scripts/export-audit-log.sh`)

Exports auditlog (container logs of every pod), accesslog (an LDAP bind to every pod) and replication's dropped-CSN diagnostic lines as normalized NDJSON, one record per line. With replication, each provider holds only the events it processed, so the script walks every pod of the StatefulSet.

```bash
./scripts/export-audit-log.sh -n <namespace> -r <release>
make k8s-audit-export KUBE_NAMESPACE=<namespace>
```

| Option | Effect |
|---|---|
| `-n`, `-r` | Namespace, release (only when one namespace has several installs) |
| `--writes-only` / `--reads-only` | auditlog and replication diagnostics only / accesslog only (pods with it off are skipped with a warning) |
| `--legacy` | The flat pre-#24 format without the common envelope |
| `--chain` | Adds SHA-256 `prevHash` and `hash` to each record so tampering can be detected |

Each record has an envelope of `schemaVersion`, `seq`, `time` (RFC3339 UTC), `actor`, `target`, `op`, `result`, `objectId`, `correlationId` and `privileged`, with the original fields kept under `raw`. Sensitive values in search filters and changed-attribute lists are masked or cleaned. `replication-conflict-raw` is a raw diagnostic that mixes real same-entry conflicts with harmless duplicates from N-way relaying, so a single line does not by itself mean data loss.

Bytes in log or directory text that are not UTF-8 are written as `\udcNN` (`\udc80`-`\udcff`), and a parser that insists on well-formed Unicode can reject the line. With `--chain`, verify hashes before replacing them. Also, `auditlog` and `replication-conflict-raw` records come from the container log, which carries slapd's debug text too (some of it client-supplied), so the export is not proof against forged lines. Confirm a record that matters against the directory or an independent source (`accesslog` records are read from `cn=accesslog`).

### Chain verification and SIEM shipping

```bash
./scripts/export-audit-log.sh --chain > audit.ndjson
python3 scripts/verify-audit-chain.py audit.ndjson [--expected-head <hash>]
./scripts/ship-audit-log.sh -f audit.ndjson --sink-url https://siem.example/ingest --token-file /etc/siem/token
```

- `verify-audit-chain.py`: reads a file or stdin and verifies the chain, using `--manifest-line` (default `export-audit-log:v1`) as the genesis and `--expected-head` to compare the last hash.
- `ship-audit-log.sh`: sends NDJSON in batches to an HTTPS endpoint. It supports at-least-once delivery, idempotent resend through a cursor file (`--cursor-file`, default `.audit-ship-cursor.json`), an `X-Ldapium-Batch-Id` header, exponential backoff retries (`--max-retries` 3, `--initial-backoff` 0.5, `--max-backoff` 10, `--backoff-factor` 2) and a dead-letter file (`.audit-dead-letter.ndjson`). `--batch-size` defaults to 50, and cleartext HTTP needs `--allow-insecure-http`. The endpoint can also be given in the `SIEM_SINK_URL` or `AUDIT_SINK_URL` environment variable.
- No always-on real-time shipping daemon is provided; that is left to the platform's log forwarder.

The UI backend also writes a structured `auth` event line for every login result and an `event=machine_access` line for every machine request.

## Metrics and alerts

### Enabling

`metrics.enabled=true` adds an exporter sidecar (port 9330) to the server pods. The sidecar reuses the server image and binds as `cn=monitoring,cn=Monitor` over loopback `ldap://`, so it cannot be combined with `ldap.hardening.requireTls`. Since 0.4.0 the server image carries `openldap_exporter` v2.9.32 (was v2.9.18). With replication, `ldaps://` peers are verified against `tls.caFile` (only that CA when set, only the image public roots when empty). The sidecar gets the CA file alone, never `tls.key`, and peer certificates need a SAN (a CN alone is rejected). Before this, with a private CA it could not connect to peers, so replication metrics and alerts had no data. Restart the pods after a CA change. With the Prometheus Operator you can also turn on:

| Value | Creates |
|---|---|
| `metrics.serviceMonitor.enabled` | ServiceMonitor (`interval` `30s`, `scrapeTimeout` `10s`) |
| `metrics.prometheusRule.enabled` | PrometheusRule |
| `metrics.grafanaDashboard.enabled` | A ConfigMap labelled `grafana_dashboard: "1"` ("LDAPium Overview": scrape, replication delta, Monitor counters and MDB page panels) |
| `metrics.resources` | Sidecar resources |

The `metrics` block has no defaults in the chart's `values.yaml`; a working example is in `charts/ldapium/examples/metrics-values.yaml`. Some alert thresholds have no default in the templates, so starting from that example file is the safer choice.

```yaml
metrics:
  enabled: true
  serviceMonitor: { enabled: true, interval: 30s, scrapeTimeout: 10s }
  prometheusRule:
    enabled: true
    replicationLagThreshold: 30
    replicationLagFor: 5m
    replicationDivergenceThreshold: 300
    replicationDivergenceFor: 5m
    replicationPeerMissingFor: 15m
    replicationPeerUnreachableFor: 10m
    exporterDownFor: 5m
    connectionSaturationPercent: 80
    backupMaxAgeSeconds: 93600
    backupFailureFor: 5m
    tlsCertificateExpirationExpr: ""
    tlsExpiryWarningSeconds: 2592000
  grafanaDashboard: { enabled: true }
```

### Exposed metrics

| Metric | Meaning |
|---|---|
| `up{service=<fullname>-metrics}` | Whether the exporter answers |
| `openldap_monitor_counter_object{dn="cn=Current,cn=Connections,cn=Monitor"}` | Current connections |
| `openldap_monitor_counter_object{dn="cn=Max File Descriptors,cn=Connections,cn=Monitor"}` | Connection ceiling |
| `openldap_replication_delta{replica=...}` | contextCSN difference between this provider and a peer (seconds) |
| `openldap_pages_used` / `openldap_pages_max` | MDB page usage and map size |
| `kube_job_status_failed` / `kube_job_status_completion_time` | Backup and check Job results (from kube-state-metrics, outside the chart) |

### Alert rules

| Alert | Condition | Rendered when |
|---|---|---|
| `LDAPiumExporterDown` | No scrape for `exporterDownFor` (default 5m) | always |
| `LDAPiumReplicationLag` | A peer more than `replicationLagThreshold` seconds behind for `replicationLagFor` | always |
| `LDAPiumContextCSNDivergence` | Absolute contextCSN difference above `replicationDivergenceThreshold` (default 300) for `replicationDivergenceFor` | always |
| `LDAPiumReplicationPeerMissing` | A provider has its own `contextCSN` but no replication delta for a configured peer for `replicationPeerMissingFor` (default 15m); critical | replication, serverID 1-9 |
| `LDAPiumReplicationPeerUnreachable` | The exporter keeps failing to connect or bind for `replicationPeerUnreachableFor` (default 10m); critical | replication |
| `LDAPiumConnectionSaturation` | Connections above `connectionSaturationPercent`% of the fd ceiling for 10 minutes | always |
| `LDAPiumMDBUsageHigh` | MDB pages above 80% for 15 minutes | always |
| `LDAPiumBackupFailed` | Backup Job failure lasting `backupFailureFor` | `backup.enabled` |
| `LDAPiumBackupStale` | Last successful backup older than `backupMaxAgeSeconds` for 10 minutes | `backup.enabled` |
| `LDAPiumReplicationCheckFailed` | Latest replication check Job failed for `replicationCheckFailureFor` (default 5m) | `replication.check.enabled` |
| `LDAPiumTLSCertificateExpiringSoon` | Less than `tlsExpiryWarningSeconds` until expiry | when `tlsCertificateExpirationExpr` is set |

- The two replication peer alerts cover what the lag and divergence alerts cannot see: the exporter has no series for a peer that never received anything, and it keeps the last delta during a network partition. `PeerMissing` needs the `service` and `pod` target labels (added by Prometheus Operator) and does not catch a peer that is wiped or stops answering after one successful read until the exporter restarts. `PeerUnreachable` cannot name the server, so test each peer from the alert's `pod`. Keep `serviceMonitor.interval` at 60s or less, and raise the hold time if a rolling restart of the other replicas takes more than about 7 minutes. A peer that accepts the connection and hangs is not covered.
- Backup and check alerts never fire on a cluster without kube-state-metrics.
- No certificate expiry metric is built in, so point PromQL at a controller's metric such as cert-manager's; if left empty, there is no expiry alert.
- If `LDAPiumMDBUsageHigh` fires, plan a restart first, because `ldap.dbMaxSize` (the map size) cannot grow while slapd is running.
- The repository's `tests/prometheus/alerts_test.yaml` checks the rules rendered from the chart with `promtool`, and `scripts/render-alert-rules.sh` turns the PrometheusRule into a plain Prometheus rules file.
- Rules, dashboard and runbook table all ship as repository files, so nothing needs to be fetched from outside in an air-gapped network.

### UI metrics

Management UI process metrics (`ldapium_ui_*`) are separate from the server exporter. They are turned on with `ui.metrics.enabled` and described under "CORS and /metrics" in [Management UI and HTTP API](/oss/en/ldapium/management-ui).

## Drift detection

### cn=config

Each pod's entrypoint renders `cn=config` once at bootstrap, so any later change can only come from an operator's direct `ldapmodify`. `scripts/detect-config-drift.sh` compares the `cn=config` snapshots of every pod against a baseline.

```bash
./scripts/detect-config-drift.sh -n <namespace> -r <release> --baseline > baseline.ldif
./scripts/detect-config-drift.sh -n <namespace> -r <release> --check baseline.ldif
```

The exit code of `--check` is the signal (0 no change, 1 drift or a pod unreachable). It excludes `entryUUID`, `entryCSN` and creator/modifier names and times, which differ per bootstrap, and `olcRootPW`, which is hashed with a new salt each time; `credentials=` in `olcSyncrepl` is masked with a fixed string. From 0.4.0 an `olcSyncrepl` returned as base64 because it is not ASCII is decoded and masked too. Baselines and evidence from earlier versions can still hold part or all of the password, so take new baselines and delete the old ones. The `keepalive=10:3:5` added by the upgrade is also reported as drift once. Because one baseline holds every pod, a pod that differs from its siblings is caught too.

### Entry data

`scripts/detect-entry-drift.sh` fetches a subtree as LDIF, drops operational attributes (`entryCSN`, `entryUUID`, `modifyTimestamp`, `modifiersName`, `createTimestamp`, `creatorsName`, `contextCSN`, `structuralObjectClass`), replaces `userPassword` with `<redacted>`, sorts attributes and entries, and compares with a baseline.

```bash
./scripts/detect-entry-drift.sh -n <namespace> -r <release> --baseline-out baseline.ldif
./scripts/detect-entry-drift.sh -n <namespace> -r <release> --check baseline.ldif
```

Exit codes are 0 no change, 1 drift, 2 error.

## Incident evidence bundle

`scripts/export-incident-evidence.sh` builds a redacted, deterministic snapshot that a person or an offline/local LLM analysis tool can read without write access or a separate bind. No ChatOps bot, AI service or automated remediation runner is provided; this script and its output are the whole boundary.

```bash
./scripts/export-incident-evidence.sh -b dc=example,dc=org \
  --password-env LDAP_ADMIN_PASSWORD -o ./incident-evidence [--tar]
```

| File | Contents |
|---|---|
| `manifest.json` | `schemaVersion`, `generatedAt`, sha256 per section, findings |
| `health.json` | Anonymous bind/ping result and latency |
| `monitor.json` | `cn=Monitor` counters |
| `replication.json` | contextCSN per provider, whether `olcSyncrepl` is present, maximum lag |
| `config-drift.txt` | `detect-config-drift.sh` result, or no baseline |
| `backup.json` | Time and age of the last `backup.sh` manifest |
| `audit-tail.ndjson` | The last N records from `export-audit-log.sh` (default 200) |
| `tls.json` | Server certificate subject, issuer, notAfter and days left |

Connection options are the same as `backup.sh` (`-H`, `-D`, `-b`, `--password-file`/`--password-env`). From 0.4.0 the bundle files are created with `umask 077`, and if the replication data cannot be redacted the section is marked `unavailable` instead of being written unredacted. `audit-tail.ndjson` inherits the export limit on forged lines noted above. Each section can take offline input such as `--monitor-ldif`, `--replication-ldif`, `--audit-log-file`, `--cert-file`, `--backup-dir` or `--config-drift-baseline`, and `--fixed-time` makes repeated runs byte-identical.

| Finding | Condition | Default |
|---|---|---|
| `replication-lag` | Maximum contextCSN difference between providers | 30 seconds |
| `tls-cert-expiry` | Days left on the certificate | 30 days |
| `backup-stale` | Age of the last backup manifest | 93600 seconds |
| `auth-failure-burst` | Failed binds within a window | 5 within 300 seconds |
