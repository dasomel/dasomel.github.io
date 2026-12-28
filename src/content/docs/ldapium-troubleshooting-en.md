---
title: Troubleshooting
description: Symptom-first ldapium troubleshooting. Server start-up refusals, TLS, replication, backup and restore, UI login and SSO, API errors, machine bearer auth, Helm and air-gapped installs.
project: ldapium
path: ldapium/troubleshooting
order: 1711
lastModified: 2026-12-28
---

# Troubleshooting

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

This page summarizes [docs/troubleshooting.md](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md) from the repository as symptom → cause → fix. The original is the v0.4.1 one. `<ns>` is the namespace, `<release>` the Helm release name, and `<fullname>` the resource prefix (`<release>-ldapium` by default).

## Before you restart a replicated node

**In a multi-provider cluster, restarting one node while others are written to can silently lose acknowledged entries on one node or all of them ([#545](https://github.com/dasomel/ldapium/issues/545)), or bring deleted entries back ([#536](https://github.com/dasomel/ldapium/issues/536); a returned account can log in on that node). There is no complete fix.** `contextCSN` ends up equal and the replication alerts stay silent. A restart, crash, upgrade, drain or eviction all count; single-node installs are not affected. #545 was tested on 0.3.3; that 0.3.3 has #536 is inferred from the code. Releases up to and including 0.4.0 have no fix. 0.4.1 and later carry a patch against one cause of #545 (the issue is still open). It has to be on every node, repairs nothing already lost, and does not address #536. A node restored from an older volume can still miss entries, in two cases deleted entries can come back where they did not before, and a consumer with a size limit may now get error 4 ([limits](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits)). The upgrade to 0.4.1 still runs unpatched nodes, so restart the same way.

- Take a backup, verify it, and keep it where retention cannot delete it (the files contain password hashes).
- **Stop writes**: applications, sync jobs, UI and API users, and logins that write password-policy state (failed binds, `lastBind`). This is the only real protection.
- Do not restart while the network between nodes is disturbed; restart by hand one node at a time and compare before the next.
- Compare with `scripts/replication-sessionlog.sh check -n <ns> -r <release>` from a checkout of `v0.4.0` or later (on Docker, `--container` for every node). An entry lost on all nodes shows only against a backup. Repair commands are in the [original](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#repair).

### Open problems in v0.4.1

- [#545](https://github.com/dasomel/ldapium/issues/545): restarting a node in a multi-provider cluster while others are written to can still lose entries. 0.4.1 fixes only one cause. [#536](https://github.com/dasomel/ldapium/issues/536) (deleted entries coming back) also remains.
- [#557](https://github.com/dasomel/ldapium/issues/557): with a session log, deletes made on a node that is catching up may not reach a peer. [Remove](/oss/en/ldapium/upgrading) the session log.
- [#541](https://github.com/dasomel/ldapium/issues/541): when the clock of the node with the lowest serverID is set back, its new writes may not reach the peers, while `contextCSN` looks equal. **Keep the clocks of all nodes synchronized with NTP.** A difference of 2 seconds between nodes is enough to lose a change of an entry that was just changed on another node ([requirement](https://github.com/dasomel/ldapium/blob/main/docs/ha-profile.md#required-synchronized-clocks)). Slew clocks, and never step one back while writes are allowed. If a clock already went back, stop writes, correct the clock, and compare the nodes **before** you restart any of them. Repair and allow writes only after real time has passed the newest `contextCSN` of every node, and only when a new comparison shows no difference.
- [#542](https://github.com/dasomel/ldapium/issues/542): renaming a parent entry with many children while a node restarts can leave children missing on a node. Avoid it, and compare the nodes if you did it.
- [#554](https://github.com/dasomel/ldapium/issues/554): slapd can crash when it is stopped while still starting. No data loss is known.
- [#546](https://github.com/dasomel/ldapium/issues/546): a consumer that stops reading for longer than `LDAP_WRITE_TIMEOUT` (frozen or CPU-starved) can stop receiving changes until it or the provider restarts. Found in stress tests.
- [#548](https://github.com/dasomel/ldapium/issues/548): deleting an entry on one node while another changes it can leave the nodes different for good. Found in stress tests.
- **LDAP transactions can damage data** ([#560](https://github.com/dasomel/ldapium/issues/560), standalone installs included): when an RFC 5805 transaction (for example `ldapmodify -E txn=commit`) fails, changes it already made can stay on the other nodes, and `member`, `owner` or `manager` references can be removed or changed. `contextCSN` is equal and no alert fires. **Do not use transactions on 0.4.1 or older.** main now refuses a change inside a transaction with result 53; this is not released yet. Clients that send only ordinary changes are not affected.

  **If transactions may have been used, check before you upgrade, restart or replace a node.** The only good copy may be on the node the transaction was sent to, and replacing that node can destroy it.

  1. Save the logs of every node to files, then search for ` TXN ` (`TXN START`, `TXN END`). No match does not prove that none were sent.
  2. Stop writes and back up every node, out of reach of the backup retention.
  3. Multi-provider: compare and repair the nodes. Do not pick a copy by its newer `entryCSN` here, because the failed transaction's changes are the newer ones.
  4. On every node, standalone too, look for group references that name no entry. A removed reference shows only against a backup made before the transaction. The commands are in the [upstream guide](https://github.com/dasomel/ldapium/blob/main/docs/troubleshooting.md#ldap-transactions).

- **Passwords with a double quote**: in a multi-provider cluster with replication identity `admin` (default) or `prepare`, an admin or replication password containing `"` is written wrongly into the replication settings, so a node gets no copy or does not start. Use a password without `"`. Also in 0.3.3.
- **A node stays closed after its first copy** ([#552](https://github.com/dasomel/ldapium/issues/552), v0.4.0 only, fixed in v0.4.1, rare): if a new or rebuilt node stays closed and its log has neither `first synchronisation complete` nor `starting slapd`, read its state file. If you still run 0.4.0, tell it apart as follows.

  ```bash
  kubectl -n <ns> exec <pod> -- cat /var/lib/openldap/data/.first-sync
  ```

  - `done`, and still closed a minute later: this is the hang. Restart the container or delete the pod, but not its PVCs; the copy is kept.
  - `pending`: it is still copying or comparing, which can take long without a log line. Do not restart it, or the copy begins again.
  - Anything else (`unknown`, no such file): not this hang. Go by the log symptoms below.

Fixed in v0.4.0: changes lost through the session log (#524, though existing clusters need the [migration](/oss/en/ldapium/upgrading)), an empty serverID 1 creating a new directory (#528), a copying node making peers delete good entries (#534), the slapd crash on stop (#539), and not noticing a vanished provider for about two hours (part of #526). Fixed in v0.4.1: a catching-up node making a peer believe it had received entries that were never sent (one cause of #545), and a node staying closed after its first copy (#552).

## First steps

```bash
kubectl -n <ns> get pods -l app.kubernetes.io/name=ldapium -o wide
kubectl -n <ns> logs <fullname>-0 -c openldap --previous   # why a crash-looping server exited
kubectl -n <ns> logs deploy/<fullname>-ui -c ui              # UI start-up refusals and request logs
helm test <release> --namespace <ns> --logs                  # end-to-end directory check
```

- The image's start-up refusals print `[entrypoint] ERROR: <reason>` and exit 1 before slapd starts.
- `helm test` writes and deletes a scratch entry, checks that the `memberof` and `unique` overlays are loaded, and checks that a replicated write reaches every pod. A failed test pod is kept on purpose so its log can be read.
- For a status snapshot to attach to an issue, use `scripts/export-incident-evidence.sh`.

## Server start-up refusals

The entrypoint validates every environment variable before it touches a volume, so a bad setting usually shows up as one `ERROR:` line and a crash loop. The variables are described in the [Configuration Reference](/oss/en/ldapium/configuration).

| Log line (abridged) | Cause | Fix |
|---|---|---|
| `LDAP_ADMIN_DN must sit under LDAP_ROOT_DN ... escape the commas` | `helm --set` split the DN on its commas | Escape commas as `\,` or use a values file |
| `LDAP_REPLICATION_ENABLED requires an explicit shared LDAP_ADMIN_PASSWORD` | Replication on, no admin password | Give every node the same password |
| `existing LDAP configuration requires its original admin password` | Existing config volume, no password | Supply the original password |
| `LDAP_ACCESSLOG_OPS contains extended or all` | accesslog aborts slapd on Password Modify (#398) | Use `writes reads bind` |
| `LDAP_SERVER_ID (N) exceeds the number of entries in LDAP_REPLICATION_PEERS (M)` | serverID is the node's position in the peer list | List every node, self included, in ordinal order |
| `... is non-empty but unmarked` | The bootstrap marker was removed during a hand restore | Recreate it as in the chart README restore steps |
| `the configuration volume (...) is kept but the database directory ... is missing` | Only the data volume was lost (#387) | Delete **both** claims of that ordinal and let it resync from peers; restore a standalone node |
| `already holds a database but /etc/openldap/slapd.d is empty` | Standalone or serverID 1 lost only its config volume (#528). Nothing was changed | **Keep the data volume** and copy it first. If another node holds the directory, check counts, then delete both volumes of this node; otherwise follow the [upstream recovery](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#a-database-without-its-configuration) |
| `holds files but no database (data.mdb)` | The database (or `accesslog`) directory has files but no `data.mdb` | Move the named files out of the volume (a lone `lock.mdb` can be deleted). Do not copy files in while a `.bootstrapping` file exists |

Some problems produce no `ERROR:` line:

- **A setting has no effect on an existing volume.** TLS, `LDAP_SIZE_LIMIT`, `LDAP_PASSWORD_HASH`, password policy, `LDAP_DB_MAX_SIZE`, and the audit and accesslog settings are written at bootstrap only. After that, edit `cn=config` by hand.
- **`lt_dlopen(/usr/lib/openldap/ppm.so) failed` after rolling back to an older image.** Restart once on the newer image with `ldap.modules.ppmEnabled=false` (and every opt-in module off), then roll back; or restore a backup.
- **Writes start failing.** `LDAPiumMDBUsageHigh` fires at 80 % of the map size. `ldap.dbMaxSize` only grows with a restart.

## TLS

- **Handshake fails.** Verification is strict (`LDAPTLS_REQCERT=demand`): an unknown CA, an expired certificate or a name the certificate does not cover is refused, never downgraded to plaintext. The certificate needs both the Service name and the headless name (`*.<fullname>-headless.<ns>.svc.<clusterDomain>`). Check with `openssl x509 -in tls.crt -noout -subject -ext subjectAltName -dates`.
- **`tls.enabled=true` on an existing install did nothing.** TLS settings are bootstrap-only too. Start from a fresh volume or edit `olcTLS*` by hand.
- **A renewed certificate is not served.** slapd reads key material only at start-up, so a `rollout restart` is needed. Replacing the CA in one step breaks replication; follow the two-step rotation in [Operations & Backup](/oss/en/ldapium/operations).
- **The chart refuses `ldap.hardening.requireTls`.** TLS must be enabled first, and it cannot be combined with `metrics.enabled` (the exporter binds over plaintext `ldap://127.0.0.1:389`).
- **No certificate expiry alert.** `LDAPiumTLSCertificateExpiringSoon` is rendered only when `tlsCertificateExpirationExpr` is set.

## Replication

- **A consumer stalls silently with `rc 49`.** With the default admin identity, the replication password differs from the admin password. The entrypoint logs `WARNING: LDAP_REPLICATION_PASSWORD differs from the admin password ...` but still starts. With the `dedicated` identity, the `cn=replicator` password and the Secret disagree; use `scripts/replication-identity.sh reconcile`.
- **`LDAPiumReplicationLag` (30 s) / `LDAPiumContextCSNDivergence` (300 s).** Suspect a TLS mismatch, DNS, disk, clock skew or a network partition. Compare `ldapsearch -b <root DN> -s base contextCSN` on each node, fix the cause, then stop writes, restart the lagging pod and compare the nodes.
- **One entry differs between providers and no alert fires.** Writing the same entry on two providers within milliseconds can leave one node with a wrong entry on stock OpenLDAP 2.6.15/2.6.16 (syncrepl defect, ITS#10664), while `contextCSN` looks the same on both. Since v0.3.0 the default image build carries a patch for it (#548, a delete racing a change, is separate and not fixed). The clue is `be_modify <dn> (122)` in the log; rewrite the entry from the provider with the later `entryCSN` to converge. For periodic detection, use `replication.check.divergence.enabled`.
- **A password change or lockout made on another node was undone.** The `pwdLastSuccess` write from `ldap.lastBind.enabled` can win last-write-wins. Keep it off on multi-provider deployments.
- **The replication check CronJob does not render.** It needs `replication.identity=dedicated` and `replication.check.image.repository` (a derived image with python3). Job exit 1 is a defect; exit 2 means no verdict (for example, an unreachable node).
- **A consumer receives nothing from a restarted provider and logs no error.** The connection is half open (#526). Since v0.4.0 `olcSyncrepl` carries `keepalive=10:3:5`, so it reconnects after about 25 seconds. Earlier releases wait about two hours: restart the consumer while the network is stable, compare the DN lists, then upgrade. A frozen provider whose kernel still answers is not detected.
- **`LDAPiumReplicationPeerMissing`.** This provider has writes of its own that a peer never received (or the exporter restarted while the peer was unreachable). Check `contextCSN`, the peer's syncrepl errors and `dial failed` in the `metrics` container. With TLS, a peer certificate without a SAN also causes it.
- **`LDAPiumReplicationPeerUnreachable`.** The exporter keeps failing to connect or bind (partition, peer down, untrusted certificate, rejected password). The delta freezes at its last value, so lag alerts can stay quiet. If both sides took writes, do not rely on `contextCSN`; compare the nodes.
- **A restarted provider lacks changes while `contextCSN` is equal.** The session log created by releases up to 0.3.3 (#524). Check with `scripts/replication-sessionlog.sh status` and `check` and follow the [migration](/oss/en/ldapium/upgrading). Never remove the attribute from one node only.
- **A new node exits with `session log: cannot tell what these peers use` or `session log: not asking ...`.** It will not guess a setting that could differ from its peers. Do not run `helm upgrade` or a rolling restart; follow the [upstream procedure](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/upgrading.md#a-node-that-refuses-to-start).
- **Pod 0 is Ready but every bind fails with `49`, and the log says `WAITING: not creating a new directory`.** serverID 1 is on an empty volume and not every peer is proven empty (#528). Start the named peers (normal in a new install until all pods are up), or fix the password, `ldaps://` or peer list. Only for a new cluster where no node holds data, run `touch /var/lib/openldap/run/confirm-new-cluster` inside the container once.
- **A node serves nothing and logs `first synchronisation` or `WAITING: ... closed`.** It is taking its first copy (#534). Meanwhile user binds get `49` and writes `53`, and peer logs show the refusals. If a 0.4.0 node stays closed although the copy is complete, check #552 above. For `these peers did not answer`, start them; for `the copy does not match its peers`, compare the DN lists and rebuild the short node. Use `confirm-first-sync` only when a peer is lost for good, losing whatever only it held. If a closed pod holds a rolling update, run `helm upgrade` (or `helm rollback`) and delete the pod ([original](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#an-unfinished-first-synchronisation)).
- **Adding empty nodes while an older image is running.** Start the node with data first, add empty nodes one at a time and compare entry counts.

## Backup and restore

- **Another user cannot read the backup files.** Since v0.4.0 the files of `backup.sh`, the evidence export and the backup CronJob are owner-only. Read them as that user or root.
- **Checking a backup.** A good Job log ends with `wrote manifest-<ts>.sha256 and verified both dumps against it`. Verify files with `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256`. Run one now with `kubectl -n <ns> create job --from=cronjob/<fullname>-backup preflight-backup`.
- **`LDAPiumBackupFailed`/`LDAPiumBackupStale` never fire.** Both rules need kube-state-metrics.
- **A backup setting from a newer chart is off.** `--reuse-values` sends new keys as empty. Upgrade with your full values file.
- **A restored replicated cluster lost the restore.** Restoring `-0` alone lets the other replicas win. Scale to 0, delete every claim except `-0`'s, restore and verify `-0` alone, then scale up. Do not start an empty `-0` with `replicaCount: 1` while claims of other ordinals exist (replication is off and it creates a new directory). A manual `slapadd` also needs `echo done > .first-sync` (`restore.sh` does it).
- **`scripts/restore.sh` refuses.** `--confirm-offline is required` means stop slapd and pass the flag; `target config/data is not empty` means restore into empty directories (`--force-empty` only after confirming the target is offline). For `backup manifest not found`, check `--backup-dir` or pass `--manifest`.

## UI login and SSO

- **The UI does not start.** The log names the rejected variable. Common ones are a `SESSION_SECRET` shorter than 32 bytes, a secret file path with loose permissions, and an invalid `UI_BASE_PATH`.
- **Ready but not working.** The readiness probe never touches LDAP. Check with `GET /api/health/ldap` (200/503).
- **Only bare-uid login fails.** Resolving a uid to a DN is an anonymous search, so it fails when anonymous access is blocked. Log in with the full DN or allow anonymous search.
- **Many users get 429 `login_rate_limited` at once.** The limit is per IP; behind a proxy that `UI_TRUSTED_PROXIES` does not list, everyone shares one budget.
- **Saving returns 403 `origin_mismatch`.** The proxy must preserve `Host` and send `X-Forwarded-Proto: https`. There is no switch to turn this off.
- **`/login?sso_error=not_authorized`.** The Keycloak user lacks `SSO_ADMIN_ROLE` (default `ldap-admin`). `directory_account_not_found` means `preferred_username` did not resolve to exactly one LDAP `uid`.
- **404 after setting `UI_BASE_PATH`.** The proxy must not strip the prefix, and the IdP redirect URI must include it.

## API errors and machine auth

Look up the `requestId` from the `/api` error envelope in the UI log. For 412 `revision_conflict`, re-read and retry with the new `etag`; for 422 `size_limit_exceeded`, narrow with `q` or set `ldap.limits.pagedTotal`; for 409 `backup_busy`, wait for the running backup. The full code list is in [Management UI and HTTP API](/oss/en/ldapium/management-ui).

Machine bearer auth is off by default ([Machine Bearer Authentication](/oss/en/ldapium/machine-auth)). If the UI does not start after enabling it, the usual causes are `UI_TRUSTED_PROXIES` left at the default `private`, or `MACHINE_OIDC_AUDIENCE` set to `account`.

| Symptom | Cause and fix |
|---|---|
| Every call is 401 `token_invalid` | Missing audience mapper, issuer URL mismatch (a trailing `/` counts), or client missing from `MACHINE_ALLOWED_CLIENTS`. Check the `reason` in the audit log |
| Writes are 403 `scope_denied` | The machine write switch is off by default. Expected |
| 503 with `Retry-After` | Issuer JWKS/discovery unreachable, or the machine LDAP bind failed. Cookie login is unaffected |
| A disabled client's token still works | Issued tokens stay valid until they expire. Remove it from `MACHINE_ALLOWED_CLIENTS` and replace every UI replica |

## Helm and air-gapped installs

| Symptom | Fix |
|---|---|
| `cannot generate the admin password in an offline render` | With `helm template`, ArgoCD, `--dry-run=client` or a new namespace, set `auth.existingSecret` or `auth.adminPassword` |
| `admin Secret not found on upgrade` | Restore the Secret or pass the **original** password |
| `helm install --wait` hangs with `backup.enabled=true` | The backup PVC stays `Pending` until the first run. Wait on the StatefulSet `rollout status` instead |
| Admin password fails after reinstalling under another release name | The kept Secret belongs to the old release. Pass the original password |

**`helm rollback --wait` times out after a failed upgrade** because of `OrderedReady`: delete the pod still running the bad image.

```bash
helm rollback <release> -n <ns> --timeout 5m
kubectl -n <ns> delete pod <pod-still-on-the-bad-image> --wait=false
kubectl -n <ns> rollout status statefulset/<fullname> --timeout=5m
```

In an air gap, do not install a bundle that fails `scripts/offline-install.sh --verify-only`. If pods hit image errors after install, load the archives with the runtime's own tool (`ctr -n k8s.io images import` and the like); `imagePullPolicy=Never` means there is no fallback to pulling. The full procedure is in [Air-Gap Deployment](/oss/en/ldapium/air-gap).
