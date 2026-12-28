---
title: "ldapium"
description: "An OpenLDAP Kubernetes packaging stack built from upstream source: server, management UI, Helm, and offline delivery"
github: "https://github.com/dasomel/ldapium"
tags: ["OpenLDAP", "LDAP", "Kubernetes", "Helm", "Go", "TypeScript", "TLS", "Air-Gap", "SBOM"]
order: 12
type: "own"
featured: true
problem: "OpenLDAP deployment options often combine stale images, inconsistent packaging, default-credential risks, and incomplete ARM64/offline support"
solution: "Build OpenLDAP 2.6.16 from the upstream tarball (plus three carried patches: a syncrepl fix, a shutdown crash fix and a replication catch-up fix) and package it with zero-default-passwords, multi-architecture images, a management UI, Helm, backup/restore, offline bundles, and release evidence"
---

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

## Project Overview

**ldapium** packages OpenLDAP for maintainable Kubernetes and standalone deployment.

The project is not a replacement LDAP implementation. It is a **supply-chain and operational packaging boundary around upstream OpenLDAP**: server image, optional web UI, Helm chart, Compose workflow, backups, replication, TLS, and air-gapped delivery. It currently ships an OpenLDAP 2.6.16-based server image (upstream source plus three carried patches).

The current project status is **prototype**, with installation behavior documented from actual runtime verification and `helm test` used as a post-install check. The latest release is **v0.4.1** (2026-12-28); per the project README, GitHub Releases and GHCR packages for both images and the OCI chart exist for ten versions, `0.1.0` through `0.4.1`.

## Why ldapium Exists

The primary problem is deployment sustainability rather than LDAP protocol functionality.

- long-lived images can carry obsolete OpenLDAP versions
- ecosystem packaging and chart availability can change underneath consumers
- ARM64 support is inconsistent across common images
- sample users can become real federated identities by accident
- default credentials are an avoidable security boundary

ldapium addresses this by owning the packaging process while keeping upstream OpenLDAP authoritative.

## Components

| Path | Role |
|---|---|
| `image/` | OpenLDAP 2.6.16 server built from upstream source plus three patches (#432, #539, #545) |
| `ui/` | DIT browser, user/group CRUD, password operations |
| `charts/ldapium/` | Kubernetes deployment, TLS, storage, replication, backup |
| `scripts/` | Credentials, backups, offline bundles, operational tooling |

The server uses the MDB backend with `memberof`, `refint`, `ppolicy`, `unique`, `deref` and `constraint` enabled by default, and `syncprov` configured when replication is on, plus TLS (OpenSSL) and Cyrus SASL. `accesslog`/`auditlog` are switched on through the chart's `audit.*` values, `dynlist`, `sssvlv`, `nestgroup` and `otp` ship as opt-in modules, and `{ARGON2}` is the default password hash. TLS hardening enforces a TLS 1.2 floor via `olcTLSProtocolMin` and an explicit `olcTLSCipherSuite` baseline, with optional mTLS-based SASL EXTERNAL mapping and `LDAP_ANONYMOUS_READ_BASE` to narrow anonymous read to a subtree.

### Images and registries

As of v0.4.1 (the README asks you to verify the version you install, for example with the attestation command):

- `ghcr.io/dasomel/ldapium:0.4.1` — the OpenLDAP 2.6.16 server (the C/OpenLDAP daemon, not a Go binary)
- `ghcr.io/dasomel/ldapium-ui:0.4.1` — Go backend + React frontend, one distroless static image running as uid 65532
- `oci://ghcr.io/dasomel/charts/ldapium` `--version 0.4.1` — the Helm chart

Both images are built for `linux/amd64` and `linux/arm64`, each on a **native runner**, because OpenLDAP's `configure` uses runtime probes that are not reliable under emulation.

### Management UI features

DIT browser, user and group CRUD, group membership by search-and-select, password set and self-service change, account unlock, admin-initiated account lock (disable), `memberOf` display, paged listings, a password-policy view, a `cn=Monitor` health view, organizational metadata on users, operator action history and a monitor log view, and an unauthenticated LDAP provider health endpoint. Every request binds as the logged-in user, so session privileges are decided by the directory's own ACLs, and the UI itself holds no service account (the Keycloak SSO path and the opt-in machine bearer API each use a dedicated LDAP identity). Hardening includes per-client-IP throttling of failed logins, redaction of internal error detail from HTTP responses, and redaction of `userPassword` in the DIT entry browser. Optional Keycloak SSO (OIDC with PKCE) is gated on a realm role and binds login state to the browser that began it, preventing CSRF-style login hijacking. The UI supports Korean and English throughout.

## Security Defaults

### Zero default passwords

No admin password is embedded anywhere. If none is given, a fresh standalone server generates a random one into its volume on first start, and the chart generates the admin Secret on a live `helm install` and reuses it on upgrade. Offline renders that cannot read the cluster (`helm template`, GitOps) fail without credentials. Kubernetes deployments should use `auth.existingSecret` rather than shell arguments or committed values.

### No sample directory data

The base image does not silently create demo users or groups. Directory content is an explicit input, which is important when the directory is federated with an identity provider.

### Strict TLS

With TLS on, an LDAPS listener opens on 636 and replication moves to `ldaps://`; CA and certificate names are verified strictly rather than silently accepting unknown endpoints. Certificate renewal is a Secret replacement followed by a rolling restart, and CA replacement takes two steps. The `tls` job in `e2e.yml` verifies this on standalone and 3-node installs.

## Kubernetes Architecture

<Mermaid chart={`flowchart TB
  CLIENTS["Keycloak · Applications · LDAP Clients"] -->|"LDAP / LDAPS · 389 / 636"| SERVER["ldapium Server\nOpenLDAP 2.6.16\nMDB · TLS · overlays"]
  UI["Optional Management UI"] -.->|"LDAP service"| SERVER
  SERVER -->|"persistent storage"| DATA["LDAP data · cn=config"]`} />

The optional UI accesses the directory through the LDAP service and can use Keycloak SSO with a dedicated role-limited service account.

## Replication and Operations

Setting `replicaCount` above 1 automatically turns on N-way multi-provider replication and wires up the peer list (or `replication.enabled` can force it on or off explicitly). Standalone mode disables replication and is useful for local development. Production-like deployments should treat replication topology, TLS, backup, and restore as one operational contract. So that several nodes booting at once do not each create their own base DIT, only server ID 1 (ordinal 0) creates it and the rest are filled by syncrepl. Since v0.4.0 server ID 1 creates it only when every peer is proven empty, so a new cluster is usable only after the last node has started, and a new or rebuilt node stays closed until its first copy is complete. Since v0.3.0 the image carries a syncrepl `retry_diff` patch fixing the same-entry write race (#432), and an opt-in divergence detector (`replication.check.divergence.enabled`, default `false`) is available. Active-Standby, Mirror mode and cross-site replication are not supported (`docs/ha-profile.md` D11, D13).

The Helm chart is StatefulSet-based, with a per-replica PVC, headless Service, PodDisruptionBudget, and topology spread. Replication parameters (`retry`, `interval`, bind DN, a separate replication Secret) are adjustable chart values.

Install the chart with an explicit version and credential:

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

The chart test exercises an admin bind and scratch-entry create/delete, checks that `memberOf` is populated (memberof overlay) and that duplicate `uid`/`mail` are refused (unique overlay), and on replicated installs waits for propagation to every peer. `--set` treats a comma as a separator, so escape DN commas as `\,` or use a values file (chart README).

### Key Helm values

- `auth.adminPassword` / `auth.existingSecret` — neither has a default. With both empty, a live `helm install` generates a 64-character password into the `<release>-ldapium-admin` Secret and reuses it; offline renders such as `helm template` fail closed.
- `tls.enabled` (default `false`) — mounts a Secret's `tls.crt`/`tls.key`/optional `ca.crt` to enable LDAPS and TLS-based replication. As of v0.4.1 the `tls` job in `e2e.yml` verifies certificate checking, `ldaps://` replication, certificate rotation and two-step CA rotation on standalone and 3-node installs.
- `replication.*` — `retry`, `interval`, the replication bind DN, and a separate replication Secret.
- `seed.enabled` (default `false`) — mounts LDIF as a ConfigMap, applied on first boot only. Off by default on principle.
- `backup.enabled` — turns on a CronJob that dumps the data tree and `cn=config`, prunes by retention, and records each run into `ou=operations`.
- `ldap.maxOpenFiles` (default `4096`) — slapd's file-descriptor cap. Per the `values.yaml` comment, slapd reserves about 680 bytes per fd, so the runtime default (1048576) costs about 680 MiB of resident memory.
- `ldap.dbMaxSize` — left empty, it's derived from `persistence.data.size`. The mdb map size itself barely affects RSS (measured: under 1MiB of RSS change from 10GiB to 2GiB).
- `ldap.uniqueAttributes` (default `uid,mail`) — attributes the `unique` overlay enforces.
- `ldap.passwordPolicyEnabled` (default `true`), `ldap.passwordHash` (default `{ARGON2}`).

## Backup and Restore

The project provides scheduled Kubernetes backups and a standalone `scripts/backup.sh` path covering the directory data tree and `cn=config`. Both paths dump with `ldapsearch` including operational attributes, prune old backups by retention, and record each run's status into the directory itself (`ou=operations`). `scripts/verify-backup.sh` checks a backup against its SHA-256 manifest, and `scripts/restore.sh` restores offline only into an empty target with slapd stopped.

On a replicated install, restore into ordinal `-0` only, empty the other ordinals' PVCs, and let syncrepl refill them. RPO is the backup interval (up to 24 hours at the default schedule). For RTO, `charts/ldapium/README.md` gives 46 seconds on a kind cluster with a handful of entries as a floor only; in practice `slapadd` time dominates, so measure against your own data.

## Air-Gapped Delivery

`scripts/offline-bundle.sh` combines images, the Helm chart, SBOMs, and checksums into one offline bundle. `scripts/offline-install.sh` verifies the contents and uses `imagePullPolicy=Never`, so missing artifacts fail the install outright rather than silently pulling from an external registry.

<Mermaid chart={`flowchart TB
  TAG["release tag"] --> ART["images + Helm chart"]
  ART --> EVIDENCE["SBOM + checksums + provenance"]
  EVIDENCE --> BUNDLE["offline bundle"]
  BUNDLE --> VERIFY["verify"]
  VERIFY --> INSTALL["install without live registry access"]`} />

## Supply Chain and Compliance

The project uses checksum verification for Go modules (`go.sum`-based `-mod=readonly`, including a tamper-detection test), SHA-pinned Actions, pinned tools (of those that used to float on `latest`, `syft` is pinned by digest and `govulncheck` by version), pinned base-image digests, Trivy, CodeQL, license allow-list checks (`scripts/licenses.sh --check`), SPDX/CycloneDX SBOMs, and provenance attestations around release artifacts.

Per the README, SPDX/CycloneDX SBOMs are attached to each GitHub Release, and `supply-chain.yml` uploads `manifest.json` and `SHA256SUMS` to the release. Image build provenance attestations can be verified with `gh attestation verify oci://ghcr.io/dasomel/ldapium:0.4.1 --repo dasomel/ldapium`.

License handling separates the project's Apache-2.0 work from OpenLDAP's own licensing and inventories third-party components in generated notices.

## Known Limitations

The limitations stated in the first release's (v0.1.0) CHANGELOG, and where they stand at v0.4.1:

- **TLS unverified end to end (v0.1.0)** → resolved. Per the v0.4.1 README, `e2e.yml` verifies TLS and certificate rotation.
- **No upgrade path (v0.1.0)** → resolved. `upgrade-e2e.yml` verifies rolling upgrade and rollback (standalone and replicated), and 0.3.1 → 0.3.2 and 0.3.2 → 0.3.3 need no configuration change, only the image/chart version bump. 0.3.3 → 0.4.0 has [required actions](/oss/en/ldapium/upgrading), and 0.4.0 → 0.4.1 needs stopped writes and node comparison on multi-provider clusters only. 2.5.x → 2.6.x and image downgrades are not tested; treat them as a backup restore.
- **The e2e workflow had never run in CI (v0.1.0)** → resolved. Per the README, the e2e workflows run on pull requests and `main` pushes against real kind clusters.
- **The UI settings page lists modules and overlays kept in sync with `image/Dockerfile` by hand, not read from the running server (v0.1.0).** In v0.4.1 the chart still passes hand-kept values, and `scripts/check-modules.sh` checks that the module list agrees.
- The project README still labels the status **prototype** and says nobody other than the author has run it yet.

## Current Status

The latest release is **v0.4.1** (2026-12-28). Per the CHANGELOG, the release history is v0.1.0 (2026-08-18), v0.1.1 (09-24), v0.2.0 (10-14), v0.2.1 (10-16), v0.3.0 (10-18), v0.3.1 (11-09), v0.3.2 (11-13), v0.3.3 (12-15), v0.4.0 (12-27) and v0.4.1 (12-28).

- **v0.4.1**: a data-safety and security patch for 0.4.0 with no new settings; `appVersion` stays `2.6.16`. It fixes a catching-up node making a peer believe it had received entries that were never sent (one cause of #545, a third OpenLDAP patch) and a node staying closed after its first copy (#552). The Debian `trixie-slim` base is re-pinned to `faa19aa`, bringing the fixes for glibc (CVE-2026-136270), zstd (CVE-2026-124851) and shadow (CVE-2026-150246), none known to be reachable from ldapium, and security updates of dependencies and base images no longer wait seven days.
- **v0.4.0**: a security and data-safety release; upgrading from 0.3.3 [needs action](/oss/en/ldapium/upgrading). It fixes lost changes in multi-provider replication (#524; existing clusters must migrate with `scripts/replication-sessionlog.sh` before upgrading), an empty serverID 1 creating a new directory and database removal when the config volume is lost (#528), entries deleted because of a node still copying (#534) and a slapd crash on stop (#539). Users can no longer change their own POSIX identity or `authzTo`/`authzFrom` (existing volumes need the ACL replaced), backup files are owner-only, and it adds syncrepl keepalive, missing and unreachable peer alerts and `openldap_exporter` v2.9.32. `appVersion` stays `2.6.16`.
- **v0.3.3**: a security and maintenance release. The Go toolchain (`golang:1.27.5`, `go 1.26.12`) and `golang.org/x/net` v0.64.0 fix five standard-library advisories reachable from the UI backend, and troubleshooting and upgrading guides were added. No configuration change; `appVersion` stays `2.6.16`.
- **v0.3.2**: OpenLDAP 2.6.16 (was 2.6.15). `syncrepl.c` did not change in 2.6.16, so the `retry_diff` patch is still carried; it is reported upstream as ITS#10664. Go toolchain security fix (`golang:1.27.4`), Debian `trixie-slim` base re-pinned, no configuration change.
- **v0.3.1**: opt-in UI context path (`ui.basePath`), Go toolchain and Echo security fixes.
- **v0.3.0**: fixes the data-loss race where two providers writing the same entry within milliseconds could leave an attribute deleted or `entryCSN` missing, never healing (#432). CHANGELOG measurements: Password Modify races 46/3000 diverged before the patch and 0/3000 after; plain replaces 9/8400 before and 0/12600 after. From here the server binaries are a patched build. Adds the opt-in divergence detector.
- **v0.2.0**: a minor release (0.x) that added machine `setPassword` and cursor pagination for Users/Groups and included compatibility-affecting changes.

**Open problems in v0.4.1**

- Restarting a node in a multi-provider cluster while others are written to can silently lose acknowledged entries ([#545](https://github.com/dasomel/ldapium/issues/545)) or bring deleted ones back ([#536](https://github.com/dasomel/ldapium/issues/536)). 0.4.1 fixes only one cause of #545 and the issue is still open ([limits](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits)). Read the [troubleshooting note](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#before-you-restart-a-replicated-node) before restarting.
- With a session log, deletes from a node that is catching up may not reach a peer ([#557](https://github.com/dasomel/ldapium/issues/557)).
- Setting back the clock of the node with the lowest serverID can lose its writes ([#541](https://github.com/dasomel/ldapium/issues/541)), renaming a parent entry while a node restarts can leave children missing ([#542](https://github.com/dasomel/ldapium/issues/542)), and stopping slapd while it is still starting can crash it ([#554](https://github.com/dasomel/ldapium/issues/554)).
- Found in stress tests: a consumer stalled longer than `LDAP_WRITE_TIMEOUT` can stop receiving changes ([#546](https://github.com/dasomel/ldapium/issues/546)), and a delete racing a change can leave the nodes different for good ([#548](https://github.com/dasomel/ldapium/issues/548)).
- With replication identity `admin` or `prepare`, an admin or replication password containing a double quote (`"`) is written wrongly into the replication settings.
- A failed LDAP transaction (RFC 5805) can damage data on other nodes or group references ([#560](https://github.com/dasomel/ldapium/issues/560), standalone installs included). Do not use them on 0.4.1 or older, and if they may have been used, [check](/oss/en/ldapium/troubleshooting) before upgrading. main now refuses transactions (not released).

Since v0.4.1, main has an unreleased `LDAPiumReplicationEntryCountDivergence` alert for nodes whose entry counts differ (#561).

## Documentation Index

| Topic | Document | Purpose |
|---|---|---|
| Overview | [ldapium Overview](/oss/en/ldapium/overview) | Packaging strategy and scope |
| Architecture | [Directory Architecture](/oss/en/ldapium/architecture) | Server, UI, and chart boundaries |
| Getting Started | [Installation Guide](/oss/en/ldapium/getting-started) | Compose and Helm |
| Air-Gap | [Air-Gap Deployment](/oss/en/ldapium/air-gap) | Offline bundle and verification |
| Operations | [Operations & Backup](/oss/en/ldapium/operations) | TLS, replication, backup/restore |
| Deployment | [Deployment Guide](/oss/en/ldapium/deployment) | Pre-deployment checklist |
| Upgrading | [Upgrading](/oss/en/ldapium/upgrading) | Procedure, preflight, rollback, per-release actions |
| Troubleshooting | [Troubleshooting](/oss/en/ldapium/troubleshooting) | Cause, check and fix by symptom |

## Project Relationship

<Mermaid chart={`flowchart TB
  UP["OpenLDAP upstream"] --> LDAP["ldapium"]
  LDAP --> IMG["server image"]
  LDAP --> UI["management UI"]
  LDAP --> HELM["Helm chart"]
  LDAP --> OFFLINE["offline bundle"]
  IMG --> IDP["Kubernetes IDP / Narwhal"]
  UI --> IDP
  HELM --> IDP
  OFFLINE --> IDP
  IDP --> SSO["Keycloak / SSO / Apps"]`} />
