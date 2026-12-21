---
title: "ldapium Deployment Guide"
description: "A checklist for deploying ldapium v0.3.3 with Kubernetes Helm or Docker Compose: TLS, SSO and backup settings, and install verification"
project: ldapium
path: ldapium/deployment
order: 1705
lastModified: 2026-12-21
---

> Based on ldapium v0.3.3 (released 2026-12-15, OpenLDAP 2.6.16) · checked 2026-12-21

This page gathers what to check before a deployment. For the full procedures see the [Installation Guide](/oss/en/ldapium/getting-started), [Operations & Backup](/oss/en/ldapium/operations) and [Air-Gap Deployment](/oss/en/ldapium/air-gap).

## Release status

- The project README still states the status as **prototype**: nobody other than the author has run it yet, so verify an install yourself with `helm test`.
- GitHub Releases and GHCR packages (server and UI images, OCI chart) exist for `0.1.0`, `0.1.1`, `0.2.0`, `0.2.1`, `0.3.0`, `0.3.1`, `0.3.2` and `0.3.3`. Verify the one you install, for example with `gh attestation verify oci://ghcr.io/dasomel/ldapium:0.3.3 --repo dasomel/ldapium`.
- `release.yml` refuses the tag unless the vulnerability scan, rolling upgrade/rollback, backup restore and 3-node restore, machine bearer authentication and writes, and the generated-credential and API error-code checks all pass on that commit.

## Kubernetes / Helm

```bash
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.3.3 \
  --namespace directory --create-namespace \
  --set auth.adminPassword="$(openssl rand -base64 24)" \
  --set ldap.rootDN='dc=example\,dc=org'
```

- There is no default admin password. In production, create the Secret yourself and reference it with `auth.existingSecret`, so the password stays out of shell history and `helm get values`.
- Offline renders such as `helm template`, `--dry-run=client` and GitOps fail unless credentials are explicit. This fail-closed behavior prevents a different password being minted on every render and locking the directory out.
- To check the chart from the repository directly, use `helm lint charts/ldapium` and a `helm template` with explicit credentials.

## HA / Replication

`replicaCount: 3` turns on N-way multi-provider replication automatically, with the peer list built from StatefulSet ordinals and the headless Service. Since v0.3.0 the image carries the fix for the same-entry write race (#432), and the opt-in `replication.check.divergence.enabled` adds a cross-provider divergence check CronJob (needs `replication.identity=dedicated`). Active-Standby and cross-site replication are not supported.

## TLS

As of v0.3.3, TLS is verified end to end in CI. The `tls` job in `e2e.yml` covers standalone and 3-node installs: strict certificate verification, replication converging over `ldaps://`, certificate rotation and two-step CA rotation (the "TLS unverified" limitation of the initial v0.1.0 no longer applies).

- `tls.enabled=true`, `tls.existingSecret` (keys `tls.crt`, `tls.key`, optional `ca.crt`)
- Renew a certificate by updating the Secret and doing a rolling restart; rotate a CA in two steps.
- Stricter policy is opt-in: `ldap.hardening.requireTls`, `disallowAnonBind`, `requireAuthc`, `networkPolicy.enabled`.

## Management UI and SSO

`ui.enabled=true` turns on the management UI Deployment; on a first install also set `ui.session.secret` (per the README). LDAP bind login is the default; enabling the optional Keycloak OIDC (authorization code + PKCE) SSO makes the UI SSO-only.

When SSO is on:

- `ui.sso.existingSecret` is required (it is a confidential client)
- a separate `ui.ldapServiceAccount.existingSecret` is required, distinct from the admin password (the chart does not create this account)
- `ui.ldap.userSearchBase` and `ui.ldap.userSearchFilter` are required (an SSO user's `preferred_username` is looked up as LDAP `uid`)
- `ui.sso.callbackOrigins` accepts exact origins only, no wildcards

## Docker Compose

```bash
make local-up
make local-credentials
```

`make local-up` runs `make local-init` first, which writes development credentials to `.env`. LDAP is exposed on `389` and the UI on `8080`; data persists in the `ldap-config`/`ldap-data` named volumes.

## Install verification

```bash
helm test directory --namespace directory --logs
```

It checks the root DSE, an admin bind, creating and deleting scratch entries, `memberOf` (memberof overlay), refusal of duplicate `uid`/`mail` (unique overlay), and propagation to every peer on replicated installs.

## Backup / Restore

- Kubernetes: `backup.enabled=true` adds an `ldapsearch`-based CronJob that backs up the data tree and `cn=config` to a separate PVC (daily by default, 7-day retention).
- Standalone: `./scripts/backup.sh -b dc=example,dc=org -o ./backups`, verify with `scripts/verify-backup.sh`, restore offline with `scripts/restore.sh`.
- For a replicated restore, restore into ordinal `-0` only, empty the other ordinals' PVCs, and let syncrepl refill them. Never load the same backup into every replica.
