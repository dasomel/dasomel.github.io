---
title: Directory Architecture
description: Runtime boundaries of the OpenLDAP 2.6.16 server image, management UI and Helm chart, and the N-way multi-provider HA layout.
project: ldapium
path: ldapium/architecture
order: 1701
lastModified: 2026-12-28
---

# Directory Architecture

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

In ldapium the LDAP directory is always the system of record. The management UI and the backup and test jobs use normal LDAP interfaces rather than maintaining a second identity database.

## System context

<Mermaid chart={`flowchart LR
  C["LDAP clients · IdP · PAM/SSSD"] --> L["OpenLDAP StatefulSet"]
  A["Directory administrator"] --> U["Management UI"]
  U --> L
  J["Backup · restore · helm test"] --> L
  L --> V["Persistent config and data"]
  K["Helm / Kubernetes"] -.->|"manages"| L
  K -.->|"manages"| U
  K -.->|"schedules"| J`} />

| Component | Source | Responsibility |
|---|---|---|
| Server image | `image/` | OpenLDAP built from upstream source, overlays, TLS, startup validation |
| UI backend | `ui/backend/` | LDAP-bind authentication, directory operations, optional OIDC, opt-in machine bearer |
| UI frontend | `ui/frontend/` | DIT browsing, user/group administration |
| Helm chart | `charts/ldapium/` | StatefulSet, Services, Secrets, storage, replication, UI, backup jobs |
| Operations | `scripts/` | Backup, restore, air-gap packaging, verification, compatibility tests |

## Server image

- **OpenLDAP 2.6.16** is built from the upstream tarball (version and sha256 pinned), with the syncrepl `retry_diff` patch from `image/patches/` applied with `patch --fuzz=0`, so a version bump that no longer matches fails the build. Since v0.3.3 the build argument `APPLY_RETRY_DIFF_PATCH` (default `true`) controls whether it is applied; `false` is only for reviewed stock-release validation. v0.4.0 adds a second patch, `openldap-2.6.16-its-pool-join.patch` (#539), for a slapd crash (exit 139) while stopping. v0.4.1 adds a third patch, `openldap-2.6.16-catch-up-claim.patch`. It stops a provider that is still catching up from making a peer believe it has entries that were never sent (one cause of #545; only `syncprov.c` changes) and is controlled by the build argument `APPLY_CATCH_UP_CLAIM_PATCH` (default `true`). It has to be on every node and changes nothing on disk or on the wire. v0.4.1 also re-pins the Debian `trixie-slim` base of both images to `faa19aa`, which brings the fixes for glibc (CVE-2026-136270), zstd (CVE-2026-124851) and shadow (CVE-2026-150246), none known to be reachable from ldapium (#515).
- The backend is `back-mdb`; configuration lives entirely in `cn=config`.
- Overlays enabled by default: `memberof`, `refint`, `ppolicy`, `unique` (default `uid,mail`), `deref`, `constraint`. `syncprov` is configured when replication is on.
- `accesslog`/`auditlog` are switched on through the chart's `audit.*` values; `dynlist`, `sssvlv`, `nestgroup` and `otp` ship as modules but are opt-in.
- The default password hash is `{ARGON2}`.
- Schemas: `core`, `cosine`, `inetorgperson` and `nis` (RFC 2307) are loaded by default; `dyngroup` is added when `dynlist` is enabled.
- Ports: LDAP 389 (including StartTLS), and LDAPS 636 when `tls.enabled=true`. With TLS on, a TLS 1.2 floor is always set through `olcTLSProtocolMin`.

## HA layout

<Mermaid chart={`flowchart TB
  S["LDAP Service"] --> P1["slapd-0"]
  S --> P2["slapd-1"]
  S --> P3["slapd-2"]
  P1 <--> P2
  P2 <--> P3
  P3 <--> P1
  P1 --> D1["PVC"]
  P2 --> D2["PVC"]
  P3 --> D3["PVC"]`} />

- `replicaCount: 1` is standalone with replication off. With `replicaCount > 1`, N-way multi-provider replication turns on automatically, and the peer list is generated from `replicaCount` and the headless Service and passed into the image. The image reconciles the replication part of `cn=config` to that list on every start.
- Every node accepts writes, and same-entry conflicts resolve by CSN last-writer-wins. There is no quorum and no strong consistency.
- Only server ID 1 (ordinal 0) creates the base DIT. Since v0.4.0 it does so only when every peer is proven empty, joins a peer that has data, and otherwise waits, so a new cluster has a directory only after the last node has started (#528).
- A node that does not create the directory (new or rebuilt) stays closed until it holds a complete copy: it accepts no client and replicates to nobody (#534).
- A database on the data volume is not removed when the config volume is lost; standalone and server ID 1 refuse such a start (#528).
- New clusters keep no syncprov session log, so a returning provider does a full refresh. Clusters created by 0.3.3 or earlier need a [migration](/oss/en/ldapium/upgrading) (#524). `olcSyncrepl` carries `keepalive=10:3:5`.
- Not fixed: entry loss or resurrection when restarting under writes (#545, of which 0.4.1 fixes only one cause, and #536) and others are listed in [Troubleshooting](/oss/en/ldapium/troubleshooting).
- The PodDisruptionBudget and topologySpreadConstraints are rendered only when `replicaCount > 1`.
- Unsupported topologies (HA profile decisions D11, D13): Active-Standby, Mirror mode, provider/consumer single-writer, and cross-site (WAN) replication. Cross-site DR is backup shipping followed by an offline restore.

### Write-race fix and divergence detector

Because of a syncrepl `retry_diff` defect in OpenLDAP 2.6.15, two providers writing the same entry within milliseconds could leave the earlier-CSN node with a deleted attribute or a missing `entryCSN`/`modifyTimestamp` that never healed (#432). Since v0.3.0 the image carries a patch; the CHANGELOG's measurements are 46/3000 diverged Password Modify races before the patch and 0/3000 after, and 9/8400 plain replaces before and 0/12600 after. `syncrepl.c` did not change in 2.6.16, so the patch is still applied; it is reported upstream as ITS#10664.

As a safety net there is an opt-in divergence detector (`replication.check.divergence.enabled`, default `false`). The replication check CronJob compares recently modified entries across providers; a real divergence fails the job and fires `LDAPiumReplicationCheckFailed`. This CronJob renders only with `replication.identity=dedicated`; the transition procedure is in [Operations & Backup](/oss/en/ldapium/operations).

## Identity and trust boundaries

- No default directory password or UI session secret is embedded.
- LDAP bind is the default administrator authentication path. Optional Keycloak login is role-gated and uses a dedicated LDAP service account.
- Replication binds as the administrator DN by default; the opt-in `dedicated` mode uses a read-only `cn=replicator` identity over verified LDAPS.
- TLS material is supplied by Secret and needs a rolling restart after renewal.
- Encryption at rest belongs to the storage/platform boundary.

## Helm versus Compose

Both run the same server and UI images. Kubernetes adds StatefulSet identity, persistent volumes, health probes (`ldapwhoami` over the ldapi socket), automatic replication wiring and CronJob backups. Compose is a single-node development or standalone profile and does not emulate Kubernetes HA or scheduling.
