---
title: Operations & Backup
description: TLS renewal and two-step CA rotation, the ldapsearch-based backup CronJob with verification and offline restore, RPO/RTO, and upgrade runbooks.
project: ldapium
path: ldapium/operations
order: 1704
lastModified: 2026-12-11
---

# Operations & Backup

> Based on ldapium v0.3.2 (released 2026-11-13, OpenLDAP 2.6.16) · checked 2026-12-11

This page summarizes the operating procedures in `charts/ldapium/README.md` and `docs/ha-profile.md`. Read the original runbooks before applying them.

## TLS

Setting `tls.enabled=true` with `tls.existingSecret` (keys `tls.crt`, `tls.key`, optional `ca.crt`) opens an LDAPS listener on 636 and, on a replicated install, moves `olcSyncrepl` to `ldaps://`. The certificate must cover both the Service name and the headless name (`*.<release>-ldapium-headless.<ns>.svc.<clusterDomain>`).

- Verification is strict (`LDAPTLS_REQCERT=demand`): an unknown CA or a name the certificate does not cover fails the connection instead of falling back to plaintext.
- A TLS 1.2 floor (`olcTLSProtocolMin: 3.3`) is always applied and cannot be lowered.
- The `tls` job in `e2e.yml` covers standalone and 3-node installs: strict verification, rejection of expired, misnamed and unknown-CA certificates, actual enforcement of the TLS 1.2 floor and the cipher baseline, replication converging over `ldaps://`, certificate rotation, and the two-step CA rotation.

### Renewing a certificate

`slapd` reads its key material only at startup, so a renewal is a Secret update plus a restart:

```bash
kubectl -n <ns> create secret generic <tls-secret> \
  --from-file=tls.crt=new.crt --from-file=tls.key=new.key --from-file=ca.crt=ca.crt \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n <ns> rollout restart statefulset/<fullname>
kubectl -n <ns> rollout status statefulset/<fullname>
```

With `replicaCount > 1` this is a rolling restart behind the PodDisruptionBudget and LDAPS keeps answering. A single replica is unavailable for one pod restart, so schedule a window.

**Replacing the CA is two rotations.** First publish a `ca.crt` holding both the old and new CA and restart, so every pod trusts both; then swap in leaf certificates issued by the new CA and restart again; finally drop the old CA. Done in one step it breaks replication, because pods that have not restarted yet do not trust the certificate presented by pods that have.

## Backup

`backup.enabled=true` renders a CronJob that dumps the data tree and `cn=config` over the network with `ldapsearch` (`'*' '+'`, so operational attributes such as `entryUUID` and `entryCSN` are included), gzips them and writes them to a separate PVC. It works this way because the running server holds the `ReadWriteOnce` data PVC, so no second pod can run `slapcat` against it.

- Defaults: `backup.schedule: "0 2 * * *"`, `backup.retentionDays: 7`, `backup.persistence.size: 5Gi`, `concurrencyPolicy: Forbid`
- With `backup.recordToDirectory: true`, each successful run is recorded under `cn=backup,ou=operations,<rootDN>`, so the UI can show "last backup" with a plain LDAP read.
- When TLS is enabled, the backup Job connects over `ldaps://` too.
- **Replication is not backup.** A bad delete reaches every replica within seconds.

Outside Kubernetes (`docker run`/Compose) the scripts do the same job:

```bash
export LDAP_ADMIN_PASSWORD=...   # or --password-file
./scripts/backup.sh -b dc=example,dc=org -o ./backups
./scripts/verify-backup.sh ./backups/manifest-<timestamp>.sha256
```

`backup.sh` writes a SHA-256 manifest; `verify-backup.sh` fails when the manifest or a listed file is missing or a checksum does not match.

## Restore

Restores run **offline** with `slapadd`, into **empty** volumes, so operational attributes are preserved. `scripts/restore.sh` never starts slapd or contacts LDAP, and refuses to run without `--confirm-offline`:

```bash
kubectl -n directory scale statefulset directory-ldapium --replicas=0
./scripts/restore.sh --backup-dir /path/to/backup \
  --target-config /etc/openldap/slapd.d --target-data /var/lib/openldap/data \
  --confirm-offline
```

The chart README also documents a manual path in a throwaway pod with the PVCs attached: `slapadd -n 0` (config), then `slapadd -n 1` (data), re-create the `.bootstrapped` marker, then `chown 999:999`.

**Replicated restore**: restoring ordinal `-0` alone lets the other peers replicate their post-delete state back. Scale the StatefulSet to 0, delete the PVCs of every ordinal except `-0`, restore into `-0`, bring up only `-0` and verify, then scale back to the original count. Never `slapadd` the same backup onto every replica.

## RPO / RTO

- **RPO is the backup interval.** At the default schedule that is up to 24 hours; only a shorter schedule reduces it. For a single-node loss, RPO is the replication lag.
- **RTO**: `charts/ldapium/README.md` states that the 3-node backup → bad delete → restore → resync scenario in `backup-restore.yml` measures 46 seconds on a kind cluster holding a handful of entries. That is a floor, not a promise; in practice `slapadd` time, which grows with entry and index count, dominates, so measure against your own data.

## Upgrades

- v0.3.1 → v0.3.2 needs no configuration change, only the image/chart version bump (CHANGELOG).
- Patch upgrades within 2.6.x and chart-version bumps on the same OpenLDAP are verified in place on every CI run. 2.5.x → 2.6.x and image downgrades are not tested; treat them as a backup restore.
- Preflight: back up and verify → `helm upgrade --dry-run=client` and check the image → `scripts/check-versions.sh` → know the revision to roll back to. Rollback is `helm rollback <release>`.

## Replication caveats

- Keep `ldap.lastBind.enabled` off on multi-provider installs; a bind recorded during a partition was observed reverting a password change made on another node.
- Watch lag and divergence with `LDAPiumReplicationLag` and `LDAPiumContextCSNDivergence` (alert rules from `metrics.prometheusRule.enabled`) and the opt-in `replication.check.divergence.enabled`.
