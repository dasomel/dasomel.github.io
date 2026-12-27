---
title: ldapium Overview
description: A directory stack of an OpenLDAP 2.6.16 server built from upstream source, a management UI and a Helm chart, with no default credentials.
project: ldapium
path: ldapium/overview
order: 1700
lastModified: 2026-12-28
---

# ldapium Overview

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

**ldapium** is an OpenLDAP-based directory stack for Kubernetes. It ships a server image compiled from upstream OpenLDAP source, an optional management UI, and a Helm chart, from one repository under one version. It is not a new LDAP implementation: it is a packaging boundary for building, deploying and operating upstream OpenLDAP reproducibly.

## Current status

- The project README states the status as **prototype**. Everything in the README was checked against something running, but nobody other than the author has run it yet, so the expectation is that you verify an install yourself with `helm test`.
- GitHub Releases and GHCR packages (server and UI images, OCI chart) exist for `0.1.0`, `0.1.1`, `0.2.0`, `0.2.1`, `0.3.0`, `0.3.1`, `0.3.2`, `0.3.3`, `0.4.0` and `0.4.1`.
- One git tag `vX.Y.Z` publishes the chart and both images under the same version. The chart's `appVersion` is the OpenLDAP version inside the image (`2.6.16`).
- Multi-provider clusters have open data-consistency problems (#545, of which 0.4.1 fixes only one cause, #536, #541, #542, #546, #548, #557); read [Troubleshooting](/oss/en/ldapium/troubleshooting) before any restart. Upgrading from 0.3.3 or older needs the [seven upgrade steps](/oss/en/ldapium/upgrading), and a multi-provider cluster on 0.4.0 needs the [0.4.0 → 0.4.1 steps](/oss/en/ldapium/upgrading).

## The problem it addresses

Existing OpenLDAP containers and charts rarely combined a current OpenLDAP release, ARM64 support, ongoing maintenance, a management UI and a reproducible Helm deployment. ldapium addresses that with:

- upstream OpenLDAP 2.6.16 built from source (version and sha256 pinned) plus three carried patches (syncrepl fix #432, shutdown crash fix #539, replication catch-up fix #545)
- `linux/amd64` and `linux/arm64`, each built on a native runner (OpenLDAP's `configure` runtime probes are not reliable under emulation)
- no sample data and no default admin password
- a Helm chart for Kubernetes and a standalone Docker Compose path
- N-way multi-provider replication, backups, and `helm test` for install verification

## Security defaults

- **No default admin password**: none is embedded in the image or the chart. If none is given, a fresh standalone server generates a random one on first start, and the chart generates the admin Secret on a live `helm install`. Offline renders that cannot read the cluster (`helm template`, GitOps) fail closed unless an explicit password or `auth.existingSecret` is provided.
- **No sample data**: first start creates only the root entry, the admin entry and the password-policy entries (on by default).
- **The UI binds as the logged-in user**: directory ACLs decide what a session may do. Only the optional Keycloak SSO path uses a dedicated, role-gated LDAP service account.
- **Least privilege**: on Kubernetes the pods run non-root with all capabilities dropped and a read-only root filesystem.
- **Supply-chain evidence**: images carry build provenance attestations, and SPDX/CycloneDX SBOMs are attached to each GitHub Release.

## Feature areas

| Area | Contents |
|---|---|
| Replication / HA | N-way multi-provider, a patch for the same-entry write race, an opt-in cross-provider divergence detector |
| Security | `ppolicy`, default-deny ACLs, LDAPS/StartTLS (TLS 1.2 floor), opt-in `requireTls`/`disallowAnonBind`/`requireAuthc` |
| Backup / restore | Scheduled backup CronJob with an integrity manifest, `verify-backup.sh`, offline `restore.sh` |
| Observability | Prometheus exporter sidecar, ServiceMonitor, alert rules, Grafana dashboard |
| Management UI / API | DIT browser, user/group management, `/api/v1` with OpenAPI 3.1, opt-in Keycloak machine bearer |
| Delivery | Helm, Docker Compose, air-gap bundle |

## Images

- `ghcr.io/dasomel/ldapium:0.4.1` — OpenLDAP server
- `ghcr.io/dasomel/ldapium-ui:0.4.1` — management UI (Go backend + React frontend)
- `oci://ghcr.io/dasomel/charts/ldapium` `--version 0.4.1` — Helm chart

## Explicitly out of scope

The adoption guide states that ldapium does not claim OpenLDAP MDB transparent encryption at rest, FIPS validation, or a consensus layer beyond OpenLDAP replication semantics. Encryption at rest belongs to the platform boundary, such as the StorageClass.

## Read next

- [Directory Architecture](/oss/en/ldapium/architecture)
- [Installation Guide](/oss/en/ldapium/getting-started)
- [Air-Gap Deployment](/oss/en/ldapium/air-gap)
- [Operations & Backup](/oss/en/ldapium/operations)
- [ldapium Deployment Guide](/oss/en/ldapium/deployment)
- [Configuration Reference](/oss/en/ldapium/configuration)
- [Management UI and HTTP API](/oss/en/ldapium/management-ui)
- [Machine Bearer Authentication](/oss/en/ldapium/machine-auth)
- [Audit and Observability](/oss/en/ldapium/audit-observability)
- [Operator Scripts and Make Targets](/oss/en/ldapium/operator-scripts)
