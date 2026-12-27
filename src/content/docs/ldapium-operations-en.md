---
title: Operations & Backup
description: TLS renewal and two-step CA rotation, the ldapsearch-based backup CronJob with verification and offline restore, RPO/RTO, and upgrade runbooks.
project: ldapium
path: ldapium/operations
order: 1704
lastModified: 2026-12-28
---

# Operations & Backup

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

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

On a multi-provider install this rolling restart can also lose entries under writes (#545, of which 0.4.1 fixes only one cause, and #536, not fixed), so stop writes first and [compare the nodes](/oss/en/ldapium/troubleshooting) afterwards.

**Replacing the CA is two rotations.** First publish a `ca.crt` holding both the old and new CA and restart, so every pod trusts both; then swap in leaf certificates issued by the new CA and restart again; finally drop the old CA. Done in one step it breaks replication, because pods that have not restarted yet do not trust the certificate presented by pods that have.

## Backup

`backup.enabled=true` renders a CronJob that dumps the data tree and `cn=config` over the network with `ldapsearch` (`'*' '+'`, so operational attributes such as `entryUUID` and `entryCSN` are included), gzips them and writes them to a separate PVC. It works this way because the running server holds the `ReadWriteOnce` data PVC, so no second pod can run `slapcat` against it.

- Defaults: `backup.schedule: "0 2 * * *"`, `backup.retentionDays: 7`, `backup.persistence.size: 5Gi`, `concurrencyPolicy: Forbid`
- With `backup.recordToDirectory: true`, each successful run is recorded under `cn=backup,ou=operations,<rootDN>`, so the UI can show "last backup" with a plain LDAP read.
- When TLS is enabled, the backup Job connects over `ldaps://` too.
- Since v0.4.0 the files of the backup CronJob, `backup.sh` and the evidence export are **owner-only**. A copy job running as another uid fails; files already on the volume keep their mode.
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
# Run this not on your workstation but inside a server-image container that mounts
# -0's config/data PVCs and the backup PVC (mount restore.sh and verify-backup.sh too)
/bin/bash /scripts/restore.sh --backup-dir /backup \
  --target-config /etc/openldap/slapd.d --target-data /var/lib/openldap/data \
  --confirm-offline
```

CI (`backup-restore.yml`) runs the same command as root in a container without a network to verify a restore into empty volumes. If the target volumes still hold data, the restore is refused. **Adding `--force-empty` then deletes everything in the target config and data before restoring**, so use it only after confirming that slapd is stopped and that the backup passes `verify-backup.sh`.

The chart README also documents a manual path in a throwaway pod with the PVCs attached: `slapadd -n 0` (config), then `slapadd -n 1` (data), re-create the `.bootstrapped` marker, then `chown 999:999`. Since v0.4.0 the restored data must also be recorded as complete (`echo done > /var/lib/openldap/data/.first-sync`). `restore.sh` does it; with a leftover `pending` the node discards the data.

**Replicated restore**: restoring ordinal `-0` alone lets the other peers replicate their post-delete state back. Scale the StatefulSet to 0, delete the PVCs of every ordinal except `-0`, restore into `-0`, bring up only `-0` and verify, then scale back to the original count. The others copy from `-0` while closed (with an older image, add one at a time and compare entry counts). Do not start an empty `-0` with `replicaCount: 1` while claims of other ordinals exist: replication is off, it creates a new directory, and scaling up then deletes entries. Never `slapadd` the same backup onto every replica.

## RPO / RTO

- **RPO is the backup interval.** At the default schedule that is up to 24 hours; only a shorter schedule reduces it. For a single-node loss, RPO is the replication lag.
- **RTO**: `charts/ldapium/README.md` states that the 3-node backup → bad delete → restore → resync scenario in `backup-restore.yml` measures 46 seconds on a kind cluster holding a handful of entries. That is a floor, not a promise; in practice `slapadd` time, which grows with entry and index count, dominates, so measure against your own data.

## Upgrades

- v0.3.1 → v0.3.2 and v0.3.2 → v0.3.3 need no configuration change, only the image/chart version bump (CHANGELOG). Per-release actions are collected on [Upgrading](/oss/en/ldapium/upgrading).
- **0.4.0 → 0.4.1**: a multi-provider cluster keeps writes stopped until every node runs 0.4.1 and compares the nodes before and after. A standalone install needs only the usual pre-upgrade checks ([steps](/oss/en/ldapium/upgrading)).
- **0.3.3 or older → 0.4.1 needs action.** Multi-provider clusters must migrate off the session log before upgrading (#524), and every existing volume needs the self-service ACL rule replaced. Follow the [seven steps](/oss/en/ldapium/upgrading) in order.
- Patch upgrades within 2.6.x and chart-version bumps on the same OpenLDAP are verified in place on every CI run. 2.5.x → 2.6.x and image downgrades are not tested; treat them as a backup restore.
- Preflight: back up and verify → `helm upgrade --dry-run=client` and check the image → `scripts/check-versions.sh` → know the revision to roll back to. Rollback is `helm rollback <release>`.

## Replication caveats

- **Stop writes before any restart.** A restart under writes can silently lose entries (#545, only one cause fixed in 0.4.1) or bring deleted ones back (#536); not fixed. A consumer stalled beyond `LDAP_WRITE_TIMEOUT` (#546) a delete racing a change (#548), lost writes after a node clock is set back (#541) and a parent rename during a restart (#542) are not fixed either ([Troubleshooting](/oss/en/ldapium/troubleshooting)).
- A new multi-provider cluster is usable only after the last node has started, and serverID 1 waits for its peers (#528). A new or rebuilt node stays closed until its first copy is complete (#534). Check with a search of the base DN, not `helm install --wait` or Ready.
- A standalone or serverID 1 node that lost only its config volume refuses to start and leaves the database on the data volume untouched (#528).
- v0.4.0 adds the `LDAPiumReplicationPeerMissing` and `LDAPiumReplicationPeerUnreachable` alerts. During a partition the delta freezes, so lag and divergence alerts can stay quiet.
- Keep `ldap.lastBind.enabled` off on multi-provider installs; a bind recorded during a partition was observed reverting a password change made on another node.
- Watch lag and divergence with `LDAPiumReplicationLag` and `LDAPiumContextCSNDivergence` (alert rules from `metrics.prometheusRule.enabled`) and the opt-in `replication.check.divergence.enabled`.
- The `replication.check.*` CronJob (including divergence detection) renders only with `replication.identity=dedicated`. Clusters in `admin` mode are watched through the alert rules.
- A node whose data volume is gone while its config volume remains refuses to start in every mode (it reports the missing `olcDbDirectory`) and creates nothing. Delete **both** the data and config PVCs of that node and bring it up empty; it is refilled from its peers.

## Unlocking a locked account

After `pwdMaxFailure` (default 5) consecutive failures, the default password policy records `pwdAccountLockedTime`, and from then on even the correct password is rejected with `Invalid credentials (49)`. The lock clears after `pwdLockoutDuration` (default 900 seconds). To clear it at once, use unlock in the management UI (`POST /api/users/unlock`), or delete **only** `pwdAccountLockedTime`.

```bash
# PWF: a 0600 file holding the admin password (a -w argument is visible in ps)
ldapmodify -x -H "ldapi://%2Fvar%2Flib%2Fopenldap%2Frun%2Fldapi" -D "$LDAP_ADMIN_DN" -y "$PWF" <<'EOF2'
dn: uid=alice,ou=people,dc=example,dc=org
changetype: modify
delete: pwdAccountLockedTime
EOF2
```

`pwdFailureTime` is NO-USER-MODIFICATION, so putting it in the same modify makes the whole change fail with `Constraint violation (19)` and the account stays locked. Both lock and unlock propagate through replication.

## Dedicated replication identity transition (opt-in, partial)

By default (`replication.identity: admin`) every node binds for replication with the shared admin password. `prepare` and `dedicated` move an existing multi-provider cluster to a read-only identity, `cn=replicator,<rootDN>`. The project docs label this mode as "works, but not yet a supported operating mode" and state that restored clusters and the Kubernetes acceptance path are not verified.

| Mode | Behaviour |
|---|---|
| `admin` | Existing behaviour, unchanged |
| `prepare` | Installs the identity's read-only ACL as the first `olcAccess` and its `olcLimits`, but replication still binds as admin. Does not create the identity entries. A new serverID 1 bootstrap is refused (start new clusters with `admin`) |
| `dedicated` | Every node acts only as a consumer and binds as `cn=replicator` over verified LDAPS. It does not create the base DIT, so an empty node stays empty while it waits for peers |

Preconditions: TLS enabled with a CA that verifies every peer certificate (`tls.enabled`, `tls.existingSecret`, `tls.caFile`), no `LDAP_TLS_MUTUAL_AUTH`, no `olcAuthzRegexp`/`olcAuthIDRewrite`, no `authzTo`/`authzFrom` entries, and an admin DN different from the reserved DNs. If any of these fails, the image refuses to start. The `dedicated` replication password must be printable ASCII of at least 32 characters with at least 10 distinct characters, different from the admin password, and peers must be exactly of the form `ldaps://host[:port]`.

With `admin` (default) or `prepare`, do not use a double quote (`"`) in the admin or replication password: it is written wrongly into the replication settings (a known issue that remains in v0.4.1). From v0.4.0 users cannot write `authzTo`/`authzFrom`, but existing volumes need the [ACL rule replaced](/oss/en/ldapium/upgrading).

1. **prepare**: roll every node to `prepare` one at a time (no replication password yet).
2. **G1 configuration gate**: `scripts/check-replication-identity.sh --configuration-only` must report `PASS` on every node.
3. **ensure**: run `scripts/replication-identity.sh ensure --base <root> --admin-password-file ... --out <new 0600 file>` once against a live node, and store the resulting file in the Secret that `replication.existingSecret` will point to. The chart does not create this Secret.
4. **G2 permission and propagation gate**: check every node with `--identity-password-file --require-converged` and confirm exit code 0.
5. **dedicated**: set `replication.identity=dedicated` and `replication.existingSecret`, and leave `replication.bindDN` empty. Restart the nodes one at a time, re-running the `--dedicated` check. A wrong credential does not fail loudly; that consumer stops with rc 49.
6. **Rollback**: `replication-identity.sh rollback-admin` is the gate (it changes nothing, and passes only when every node has data, no node is resyncing and the admin password works on every peer). Then switch the identity and the Secret back to `admin` together. You cannot go from `dedicated` straight to `prepare`, and bringing up an empty serverID 1 as `admin` would create a new directory tree, so avoid it.

Use `rotate` to rotate the credential, and `reconcile` after restoring a backup taken before a rotation. Per-command options are in [Operator Scripts and Make Targets](/oss/en/ldapium/operator-scripts). Changing only the contents of `replication.existingSecret` does not restart pods, so put the new credential on the identity first, verify it, then do a controlled rollout.
