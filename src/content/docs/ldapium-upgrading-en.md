---
title: Upgrading
description: Moving ldapium from one release to the next. Preflight, helm upgrade and verification, rollback and the downgrade rule, Compose and air-gap paths, and per-release actions including 0.1.x → 0.2.0.
project: ldapium
path: ldapium/upgrading
order: 1712
lastModified: 2026-12-21
---

# Upgrading

> Based on ldapium v0.3.3 (released 2026-12-15, OpenLDAP 2.6.16) · checked 2026-12-21

This page summarizes [docs/upgrading.md](https://github.com/dasomel/ldapium/blob/v0.3.3/docs/upgrading.md) from the repository: the upgrade procedure and what each release asks of an operator. The original shipped with v0.3.3. The reference is the Upgrades section of the chart README; when the two disagree, the chart README wins. `<ns>` is the namespace, `<release>` the Helm release name, `<fullname>` the resource prefix (`<release>-ldapium` by default) and `<new>` the target version.

## Which number is which

- **One git tag `vX.Y.Z` publishes the chart and both images under the same version.** `image.tag` and `ui.image.tag` default to the chart version when empty, so upgrading the chart upgrades both images.
- **`appVersion` is the OpenLDAP release compiled into the server image** (`2.6.16` in chart 0.3.3). It is never used as an image tag.
- While the project is on 0.x, a minor release may break compatibility; the CHANGELOG says so when it does.

## Before every upgrade

These are the steps `.github/workflows/upgrade-e2e.yml` runs as gates, in this order.

1. **Take a backup and verify it.** It is the only thing that helps if a rollback is not enough.

   ```bash
   kubectl -n <ns> create job --from=cronjob/<fullname>-backup pre-upgrade-backup
   kubectl -n <ns> wait --for=condition=complete job/pre-upgrade-backup --timeout=10m
   kubectl -n <ns> logs job/pre-upgrade-backup | grep 'verified both dumps against it'
   ```

   The CronJob exists only with `backup.enabled=true`. Without it, run `scripts/backup.sh`, then check that `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256` prints `backup integrity verified`. Keep the backup outside the cluster you are upgrading.

2. **Render the upgrade before applying it** and confirm the image tags you expect are in the output.

   ```bash
   helm upgrade <release> oci://ghcr.io/dasomel/charts/ldapium --version <new> \
     -n <ns> -f values.yaml --dry-run=client
   ```

   If it stops with `cannot generate the admin password in an offline render`, pass the credentials explicitly or use `--dry-run=server`.

3. **From a checkout of the repository, run `./scripts/check-versions.sh`.** It fails when the chart version, the default image tags, `docker-compose.yml` and `appVersion` disagree.
4. **Read the actions for every release in between** (table below).
5. **Know your rollback.** `helm history <release> -n <ns>` lists the revisions; after a failed upgrade, `helm rollback <release>` with no revision goes to the previous one.

## Upgrading with Helm

```bash
helm upgrade <release> oci://ghcr.io/dasomel/charts/ldapium --version <new> \
  -n <ns> -f values.yaml
kubectl -n <ns> rollout status statefulset/<fullname>
helm test <release> -n <ns> --logs
```

- **Pass your full values file instead of `--reuse-values`.** Chart keys added since the installed revision arrive empty rather than at their new default. A backup CronJob running with an empty `RECORD_TO_DIRECTORY=`, the feature silently off, was a real case.
- **With `backup.enabled=true`, wait on the StatefulSet rather than `--wait`.** Under a `WaitForFirstConsumer` storage class the backup PVC stays `Pending` until the CronJob first runs, so `--wait` sits there until it times out.
- **What it costs.** With `replicaCount > 1` pods are replaced one at a time behind the PodDisruptionBudget, so a writable endpoint stays up. A single replica is down for one pod restart; schedule the window.
- **What is tested.** An OpenLDAP patch release inside 2.6.x and a chart version forward on the same OpenLDAP are upgraded in place on every CI run. A major jump such as 2.5.x → 2.6.x is not tested; treat it as a restore. Dropping an overlay or module that the live `cn=config` still references stops slapd from starting and stalls the rollout.
- **Settings that do not follow.** TLS, size and time limits, password hash, unique attributes, password policy, `LDAP_DB_MAX_SIZE`, audit and accesslog settings and the anonymous read base are written at first bootstrap only, so changing them on an existing volume does nothing. Hardening and module settings such as ppm are reconciled on every start ([Configuration Reference](/oss/en/ldapium/configuration)).

## Docker Compose

`docker-compose.yml` pins the images through `OPENLDAP_IMAGE` and `UI_IMAGE` (overridable in `.env`; see `.env.example`). After a verified backup, set both to the new version and run `docker compose pull` and `docker compose up -d`. The `ldap-config` and `ldap-data` named volumes are kept. The per-release actions apply the same way, with the environment variable in place of the chart value.

## Air-gapped installs

Build a bundle for the new version and upgrade with the same script ([Air-Gap Deployment](/oss/en/ldapium/air-gap)).

```bash
scripts/offline-install.sh --bundle ./bundle-<new> --verify-only
scripts/offline-install.sh --bundle ./bundle-<new> --release <release> \
  --namespace <ns> --upgrade ...
```

Rollback needs no network either: the previous revision's images are still on the nodes.

## Rollback and downgrade

**Undoing a failed upgrade.** `helm rollback <release> -n <ns>` returns to the last deployed revision. Under the default `OrderedReady` pod management the StatefulSet keeps waiting for a pod that already started on the broken template, so `helm rollback --wait` times out; delete that pod and let the controller recreate it. The commands are in the Helm section of [Troubleshooting](/oss/en/ldapium/troubleshooting). This, back to the previous revision, is the rollback CI tests.

**Going back to an older release is a restore.** Downgrading the server image is not tested. A database written by a newer slapd is not guaranteed readable by an older one, and an older image does not ignore attributes a newer one wrote to `cn=config`. Restore the backup taken before the upgrade instead of pointing the tag backwards. Two known cases need a step on the **new** image first:

- **ppm and opt-in modules.** `ldap.modules.ppmEnabled` (default `true`, `LDAP_PPM_ENABLED`) writes module paths into `cn=config`, and an image without the module crash-loops with `lt_dlopen ... file not found`. Set `ppmEnabled` and every opt-in module (`LDAP_NESTGROUP_ENABLED` and the like) to `false`, restart once on the new image, then go back.
- **`ldap.limits.pagedTotal`** (`LDAP_PAGED_TOTAL_LIMIT`, added in 0.2.0) writes an `olcLimits` rule that an older image does not remove. Set it to `off` and restart once first.

The restore itself (offline `slapadd` into empty volumes; on a replicated install restore one node only) is in [Operations & Backup](/oss/en/ldapium/operations). With `replication.identity=dedicated`, reconcile the replication credential afterwards with `scripts/replication-identity.sh reconcile`.

## Per-release actions

Only changes that need an action or break something that worked before are listed. "None" means the CHANGELOG states that the upgrade is a version bump.

| Upgrade | Action | Notes |
|---|---|---|
| 0.1.0 → 0.1.1 | None | No behaviour or configuration changes |
| 0.1.x → 0.2.0 | **Yes** | The breaking release; see below |
| 0.2.0 → 0.2.1 | None | No behaviour or configuration changes |
| 0.2.1 → 0.3.0 | None | syncrepl `retry_diff` patch; opt-in `replication.check.divergence.enabled` |
| 0.3.0 → 0.3.1 | None | Opt-in `ui.basePath` |
| 0.3.1 → 0.3.2 | None | OpenLDAP 2.6.15 → 2.6.16 |
| 0.3.2 → 0.3.3 | None | Security and maintenance release; `appVersion` stays `2.6.16` |

### 0.1.x → 0.2.0

**Server and directory**

- **Accesslog operations.** With the accesslog overlay on, the image refuses to start when `LDAP_ACCESSLOG_OPS` contains `extended` or `all` (#398: slapd aborts on Password Modify). Change `audit.accessLog.ops` to `writes reads bind` before upgrading. There is no override.
- **The password-policy ACL (#399, #400) is bootstrap-only.** New installs stop users from writing their own `pwdPolicySubentry`, `pwdReset`, `pwdStartTime`, `pwdEndTime` and `pwdAccountLockedTime`. Existing volumes need the rule added by hand with one `ldapmodify` per node (Access control in image/README.md); afterwards, users who wrote these attributes on their own entry get Insufficient access (50).
- **A node with its config volume but no data volume** refuses to start in every mode (#387). Delete both its data and config PVCs; it refills from its peers.
- **New opt-in settings**: `ldap.limits.pagedTotal` and `replication.identity` (the default `admin` changes nothing).
- **New warning.** In admin replication mode the entrypoint logs a `WARNING:` when `LDAP_REPLICATION_PASSWORD` differs from the admin password. Peers reject that bind (rc 49) and replication stalls; unset the variable or point `LDAP_REPLICATION_BIND_DN` at a dedicated account.

**Web UI and HTTP API**

- **Origin gate.** A state-changing `/api` request (login and logout included) that carries an `Origin` header is refused with 403 `origin_mismatch` unless it is the server's own origin. Requests without `Origin` (curl, scripts) are unaffected, so clients whose library adds `Origin` must stop sending it. A reverse proxy must keep `Host` and forward `X-Forwarded-Proto`. There is no switch.
- **`UI_TRUSTED_PROXIES` with a CIDR list** now trusts only the listed ranges. The implicit trust of private networks and the like is gone, so list every proxy CIDR (`private` and `none` are unchanged).
- **Users and Groups lists** page with a cursor; search is server-side and matches only `uid`/`cn`/`mail`/`displayName` for users and `cn`/`description` for groups. The total count is no longer shown.
- **Backup API.** `states[kind].status` can be `cancelled`, the 409 `backup_busy` body gains `active_job_id` and `active_kind`, a failure to record a start or cancel is 503 `persistence_unavailable`, and the `backup_started` log line carries `actor_fp`. Update clients and log parsers.
- **`GET /metrics` on the public port is a 404.** Metrics come only from the opt-in `METRICS_ADDR` listener (chart `ui.metrics.enabled`). Enabling it adds a NetworkPolicy that makes the UI pods default-deny for ingress (the HTTP port stays open unless `ui.networkPolicy.httpFrom` narrows it), and `ui.metrics.networkPolicy.from` must not be empty.

**Machine bearer auth (only if you run it)**

- **Re-apply the `W_data` and `W_lock` ACL fragments on every node.** Remove the old fragments first as in section 7 of machine-write-account.md; the old `W_data` has 8 rules, so remove it with `K=8`. `scripts/check-machine-write-acl.sh` reports the old fragments as a mismatch.
- **With the v2c rules installed**, machine `deleteUser` and modrdn reach only entries created through `W_data`; anything else is 403 `forbidden`.
- **Machine `setPassword` (v2c) is opt-in** (`MACHINE_WRITE_CRED_ENABLED`) and requires `LDAP_PASSWORD_MIN_LENGTH>=12`. The overview is in [Machine Bearer Authentication](/oss/en/ldapium/machine-auth).

### 0.2.1 → 0.3.0 and later

- **0.3.0**: the server image carries a syncrepl `retry_diff` patch for a multi-provider data-loss race (#432, #434), so its binaries differ from upstream; `appVersion` stays `2.6.15`. `replication.check.divergence.enabled` works only with the check CronJob (`replication.check.enabled`, which needs `replication.identity=dedicated`).
- **0.3.1**: with `ui.basePath` (`UI_BASE_PATH`) on, the proxy must forward the prefix unchanged, the SSO redirect URIs must include it, and cookies are scoped to it.
- **0.3.2**: a patch move inside 2.6.x, the path CI tests on every run. The #398 accesslog abort is still present in 2.6.16, so `extended`/`all` stay refused.
- **0.3.3**: no configuration change; bump the image and chart version. The UI backend and exporter are built with Go `1.27.5` (`go 1.26.12` in `ui/backend`) and `golang.org/x/net` v0.64.0, fixing five standard-library advisories reachable from the UI backend. If you build the server image yourself, the new build argument `APPLY_RETRY_DIFF_PATCH` (default `true`) controls whether the 0.3.0 `retry_diff` patch is applied; leaving the default keeps the earlier behaviour.
