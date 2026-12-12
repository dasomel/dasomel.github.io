---
title: Troubleshooting
description: Symptom-first ldapium troubleshooting. Server start-up refusals, TLS, replication, backup and restore, UI login and SSO, API errors, machine bearer auth, Helm and air-gapped installs.
project: ldapium
path: ldapium/troubleshooting
order: 1711
lastModified: 2026-12-12
---

# Troubleshooting

> Based on ldapium v0.3.2 (released 2026-11-13, OpenLDAP 2.6.16) · checked 2026-12-12

This page summarizes [docs/troubleshooting.md](https://github.com/dasomel/ldapium/blob/main/docs/troubleshooting.md) from the repository as symptom → cause → fix. The original was added on main after v0.3.2, so only the messages and settings that exist in v0.3.2 are carried over here. `<ns>` is the namespace, `<release>` the Helm release name, and `<fullname>` the resource prefix (`<release>-ldapium` by default).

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
- **`LDAPiumReplicationLag` (30 s) / `LDAPiumContextCSNDivergence` (300 s).** Suspect a TLS mismatch, DNS, disk, clock skew or a network partition. Compare `ldapsearch -b <root DN> -s base contextCSN` on each node, fix the cause, then restart the lagging pod.
- **One entry differs between providers and no alert fires.** Writing the same entry on two providers within milliseconds can leave one node with a wrong entry on stock OpenLDAP 2.6.15/2.6.16 (syncrepl defect, ITS#10664), while `contextCSN` looks the same on both. The v0.3.2 image carries a patch for it. The clue is `be_modify <dn> (122)` in the log; rewrite the entry from the provider with the later `entryCSN` to converge. For periodic detection, use `replication.check.divergence.enabled`.
- **A password change or lockout made on another node was undone.** The `pwdLastSuccess` write from `ldap.lastBind.enabled` can win last-write-wins. Keep it off on multi-provider deployments.
- **The replication check CronJob does not render.** It needs `replication.identity=dedicated` and `replication.check.image.repository` (a derived image with python3). Job exit 1 is a defect; exit 2 means no verdict (for example, an unreachable node).

## Backup and restore

- **Checking a backup.** A good Job log ends with `wrote manifest-<ts>.sha256 and verified both dumps against it`. Verify files with `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256`. Run one now with `kubectl -n <ns> create job --from=cronjob/<fullname>-backup preflight-backup`.
- **`LDAPiumBackupFailed`/`LDAPiumBackupStale` never fire.** Both rules need kube-state-metrics.
- **A backup setting from a newer chart is off.** `--reuse-values` sends new keys as empty. Upgrade with your full values file.
- **A restored replicated cluster lost the restore.** Restoring `-0` alone lets the other replicas win. Scale to 0, delete every claim except `-0`'s, restore and verify `-0` alone, then scale up.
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
