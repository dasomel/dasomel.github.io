---
title: "narwhal v1.6.0 and Portal 1.2.0: Kubernetes 1.38 by default and version manifests"
description: "What changed in narwhal v1.6.0, which makes Kubernetes 1.38.0 the default install and upgrades more than 30 OSS components, and in Portal 1.2.0, which adds Kyverno 1.20 CEL policies and an approval ledger, plus what is not verified yet"
pubDate: 2026-12-21
tags: ["Open Source", "Kubernetes", "Narwhal", "Platform Engineering", "Release"]
featured: false
draft: false
---

[narwhal v1.6.0](https://github.com/dasomel/narwhal/releases/tag/v1.6.0) was released on 2026-12-21, and [Narwhal Portal 1.2.0](https://github.com/dasomel/narwhal/releases/tag/portal%2Fv1.2.0) a day earlier, on 2026-12-20. v1.6.0 pins the Portal 1.2.0 image and ships it.

## narwhal v1.6.0

### Kubernetes 1.38.0 is the default install

The v1.5.0 default was Kubernetes v1.35.7. From v1.6.0 it is v1.38.0. On 2026-12-17 the local single-node cluster was upgraded live with `scripts/ops/upgrade-k8s.sh` in two hops, v1.36.8 → v1.37.4 → v1.38.0, with an etcd snapshot before each, and both hops passed. A fresh v1.38.0 install was rehearsed on 2026-12-21.

v1.38.0 went GA on 2026-12-16, so it does not clear the upgrade gate's 7-day waiting period. That one version passes through a logged owner exception; every other new version is still refused.

### More than 30 components upgraded

The main changes are below. Exact pins are in [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md).

- **Networking and mesh:** Cilium 1.20.5, Istio 1.32.1, Gateway API CRDs 1.6.3, kube-vip 1.3.2, APISIX 3.21.0
- **GitOps and identity:** Argo CD 3.6.7, Keycloak 26.8.3, cert-manager 1.21.3, OpenBao 2.7.3
- **Data and observability:** CloudNative-PG 1.31.0 (PostgreSQL 18.7), Velero 1.19.0, kube-prometheus-stack 96.4.0 (Grafana 13), Tempo 3.1.2, Alloy 1.23.0, Harbor 2.16.0

Kyverno moved to 1.20.0. Kyverno 1.20 no longer executes the legacy `kyverno.io` ClusterPolicy kinds and its chart refuses to install while any exist, so the 11 policies were first converted to the CEL types `ValidatingPolicy`, `MutatingPolicy` and `ImageValidatingPolicy`, and then Kyverno was upgraded.

### Versions kept in one place

Each component now has a `versions/*.yaml` manifest (64 of them) that records its version and every place in the repository that repeats it. `make versions` regenerates the `VERSIONS.md` tables and the Portal's OSS-versions data from them, and static checks (R488, R489, R497–R499) catch a pin changed in only one place or a floating Argo CD `targetRevision` such as `HEAD` or a range.

### Also in this release

- Secret values are off the `kubectl` command line (R477, R478): the Keycloak admin password and every former `--from-literal` Secret now go over stdin.
- Security wave 1 fixes the image findings that have an upstream fix; findings without one are recorded in a separate review document.
- The CNCF conformance inputs are pinned (Kubernetes v1.38.0, Sonobuoy v0.57.6, 467 tests), with a script that assembles a submission.

### Not verified yet

This release was verified on a single node only. The HA topology, air-gap, the Kakao Cloud path and kube-bench were not run this time. For CNCF conformance only the inputs are pinned; no run was executed and nothing was submitted.

#### Known issues

Three backup problems were found after the release. The fixes are on narwhal `main` and ship with the next release.

- **The `daily-databases` backup is empty:** it ends `Completed` but backs up 0 items, because it looks for the CNPG label in the `iam` and `devtools` namespaces while the database lives in `database`. PostgreSQL is protected separately by the CNPG barman backup.
- **`verify-backup.sh --restore` cannot create a restore:** the Restore request uses a wrong field (`namespaceMappings`) and is rejected, so its result is no evidence that restores work.
- **Gitea repository data is not backed up automatically:** the `data` volume that holds the Git repositories is excluded from the Velero file backup, and there is no other backup.

How to check and what to do instead are in the [operations doc](/oss/en/narwhal/operations).

## Narwhal Portal 1.2.0

- **Kyverno 1.20 policy views:** the policy page and evidence view read the `policies.kyverno.io` CEL policies and `PolicyException`, and still read the legacy `kyverno.io` kinds.
- **Approval ledger for node tuning:** each approval ID is recorded once in Valkey, so one approval cannot run twice. Tuning apply now needs Valkey and answers 503 without it.
- **PVC expansion preflight:** checks LimitRange minimum and maximum storage as well as the ResourceQuota.
- **Tenant input validation:** the team name on `POST /api/namespaces` is validated, so a bad value can't reach a Gitea path or the YAML.
- **Runtime:** Next.js 16.5.1 and a Node 22.24.0 base image.

When upgrading, the portal ClusterRole needs read access to `policies.kyverno.io`; the GitOps chart already includes it.

Two Portal patches followed. 1.2.1 (2026-12-21) only bumps dependencies, with no source change. 1.2.2 (2026-12-25) stops views from showing a failed read or built-in sample values as healthy, zero or empty, fixes the audit evidence API and catalog rollback, and moves Next.js to 16.5.2. narwhal `main` already pins the Portal 1.2.2 image, so it ships with the next narwhal release.

The docs were updated to these releases as well: see the [Narwhal docs](/oss/en/narwhal/overview) and the [Portal docs](/oss/en/narwhal-portal/features).
