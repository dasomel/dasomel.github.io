---
title: Installation Guide
description: make-based Docker Compose local run, installing the OCI Helm chart 0.4.1, and verifying with helm test.
project: ldapium
path: ldapium/getting-started
order: 1702
lastModified: 2026-12-28
---

# Installation Guide

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

You can evaluate ldapium locally with Docker Compose, or install it on Kubernetes from the OCI Helm chart published to GHCR. Both images and the chart are built from the same git tag, so `0.4.1` means the same thing everywhere. If you are upgrading from 0.3.3 or older, read the required steps in [Upgrading](/oss/en/ldapium/upgrading) first; upgrading alone does not change the ACL of existing volumes.

## Docker Compose (local)

```bash
git clone https://github.com/dasomel/ldapium.git
cd ldapium
make local-up
make local-credentials
```

- `make local-up` runs `make local-init` first. If `.env` does not exist, it generates an admin password and a session secret with `openssl` and writes them to `.env` (umask 077); an existing `.env` is left unchanged. It then runs `docker compose up --build -d`.
- `make local-credentials` prints the admin bind DN and password through `./scripts/get-credentials.sh --local`.
- The UI is at `http://localhost:8080` (`UI_PORT`) and LDAP at `ldap://localhost:389` (`LDAP_PORT`).
- Data lives in the named `ldap-config`/`ldap-data` volumes and survives `make local-down` (`docker compose down`, without `-v`).
- If you write `.env` yourself and leave `LDAP_ADMIN_PASSWORD` and `SESSION_SECRET` empty, the server generates a random admin password into the `ldap-data` volume and the UI generates and keeps its own session secret.

## Kubernetes (Helm)

```bash
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set auth.adminPassword="$(openssl rand -base64 24)" \
  --set ldap.rootDN='dc=example\,dc=org'
```

- The admin password comes from `auth.adminPassword` or `auth.existingSecret`. With both empty, a live `helm install` generates a 64-character password once into the `<release>-ldapium-admin` Secret and reuses it on upgrade via `lookup`.
- A namespace that `--create-namespace` is only about to create is not visible to `lookup` at render time, so generation fails there. Pass the password explicitly, as above, or create the namespace first. `helm template`, `--dry-run=client` and GitOps renders also need explicit credentials.
- `--set` treats a comma as a value separator, so escape the comma in a DN as `\,` or put it in a values file (the chart README's helm footguns).

To keep the password out of shell history and `helm get values`, create the Secret yourself and reference it:

```bash
(umask 077; openssl rand -base64 24 | tr -d '\n' > admin.pw)
kubectl create namespace directory
kubectl -n directory create secret generic ldapium-admin --from-file=admin-password=admin.pw
helm install directory oci://ghcr.io/dasomel/charts/ldapium --version 0.4.1 \
  --namespace directory --set auth.existingSecret=ldapium-admin
```

Common options:

```bash
--set replicaCount=3      # N-way multi-provider replication, peers wired automatically
--set ui.enabled=true     # management UI; on a first install also set ui.session.secret (per the README)
--set backup.enabled=true # scheduled dumps of the data tree and cn=config
```

In a new cluster with `replicaCount=3` the directory is created only once every pod is up. Until then pod 0 is Ready but rejects binds and logs `WAITING`, and a successful `helm install --wait` does not prove that every pod has the data. Scripts should wait for a successful base DN search, not for Ready. Never confirm a cluster as new by hand while any node may still hold data. With replication, keep double quotes (`"`) out of the admin and replication passwords.

## Verifying the install: helm test

```bash
helm test directory --namespace directory --logs
```

The test pod uses the server image only as an LDAP client and checks:

- waiting until the Service and every replica answer an admin-bound base DN search, and that the root DN exists
- creating and deleting an OU, user and group under `ou=helm-test`
- that `memberOf` appears on the test user (the `memberof` overlay is really loaded)
- that a duplicate `uid` and a duplicate `mail` are refused (the `unique` overlay)
- on replicated installs, that the entry reaches every peer

slapd starts fine without those overlays, so pod readiness alone would not reveal it. Against a directory you would rather not write to, `--set tests.write=false` keeps only the read checks. A failed test pod is deliberately kept, because its log is the report.

## Helm footguns to remember

- `helm upgrade --reuse-values` does not pick up new chart defaults. Pass your full values file with `-f` when upgrading.
- With `backup.enabled`, `helm install --wait` can hang on a healthy release (the backup PVC stays `Pending` until the first run). Use `kubectl -n <ns> rollout status statefulset/<fullname>` instead.
- Retrieve admin credentials with `make k8s-credentials` or `./scripts/get-credentials.sh -n <namespace>`.
