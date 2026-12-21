---
title: Directory Architecture
description: Runtime boundaries of the OpenLDAP 2.6.16 server image, management UI and Helm chart, and the N-way multi-provider HA layout.
project: ldapium
path: ldapium/architecture
order: 1701
lastModified: 2026-12-21
---

# Directory Architecture

> Based on ldapium v0.3.3 (released 2026-12-15, OpenLDAP 2.6.16) · checked 2026-12-21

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

- **OpenLDAP 2.6.16** is built from the upstream tarball (version and sha256 pinned), with the syncrepl `retry_diff` patch from `image/patches/` applied with `patch --fuzz=0`, so a version bump that no longer matches fails the build. Since v0.3.3 the build argument `APPLY_RETRY_DIFF_PATCH` (default `true`) controls whether it is applied; `false` is only for reviewed stock-release validation.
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
- So that nodes booting together do not each create their own base DIT, only server ID 1 (ordinal 0) creates it; the others are populated by syncrepl's initial refresh.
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
