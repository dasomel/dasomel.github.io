---
title: Air-Gap Deployment
description: The single-directory bundle built by offline-bundle.sh, verification and imagePullPolicy=Never install with offline-install.sh, and carrying vulnerability data.
project: ldapium
path: ldapium/air-gap
order: 1703
lastModified: 2026-12-28
---

# Air-Gap Deployment

> Based on ldapium v0.4.1 (released 2026-12-28, OpenLDAP 2.6.16) · checked 2026-12-28

Everything ldapium needs at runtime can travel as one directory. Build the bundle with `scripts/offline-bundle.sh` on a connected machine, then verify and install it with `scripts/offline-install.sh` inside the disconnected network. There is no script that pushes to an internal registry; the image archives are loaded onto the nodes directly.

## 1. Build the bundle (connected machine)

```bash
scripts/offline-bundle.sh 0.4.1 ./bundle
```

It requires `docker`, `docker buildx`, `helm`, `jq` and `sha256sum`. The result looks like this:

```text
bundle/
  chart/ldapium-<version>.tgz            packaged chart
  images/ldapium-{amd64,arm64}.tar.gz    server image, one archive per platform
  images/ldapium-ui-{amd64,arm64}.tar.gz management UI
  sbom/*.spdx.json                       SPDX SBOM per image
  metadata/*-manifest.json               the images' registry manifests
  metadata/bundle-manifest.json          release, digests, chart version, provenance
  SHA256SUMS                             every file above
```

The image archives keep their release names (`ghcr.io/<owner>/ldapium:<version>`), so the chart's default `image.repository` already matches.

`--from-local-images` builds the same layout from images in the local daemon and the chart in the working tree. It exists so CI can exercise this path on a pull request; such a bundle records `"source": "local-build"` and has no signed attestations, so do not promote it.

## 2. Verify before you trust it

```bash
scripts/offline-install.sh --bundle ./bundle --verify-only
```

It fails when:

- any file does not match `SHA256SUMS` or has gone missing. `SHA256SUMS` must account for every file in the bundle, so emptying the list or deleting one line does not get past it.
- the packaged chart, an image archive, or the SBOMs are missing (which checksums alone would not catch)
- `bundle-manifest.json` does not name the release, both images and the chart version

CI (`offline-bundle.yml`) proves these refusals on every pull request against a freshly built bundle, then installs it with no registry.

## 3. Install

```bash
(umask 077; openssl rand -base64 24 | tr -d '\n' > admin.pw)
kubectl create namespace directory
kubectl -n directory create secret generic ldapium-admin --from-file=admin-password=admin.pw
scripts/offline-install.sh \
  --bundle ./bundle \
  --release directory \
  --namespace directory \
  --set auth.existingSecret=ldapium-admin \
  --set replicaCount=3
```

The script verifies, `docker load`s each archive, and installs the chart with `imagePullPolicy=Never` for both images. If an archive failed to load, the pod fails to start instead of quietly pulling from an external registry. A password passed with `--set` would show in process listings, hence the Secret-from-file approach.

For nodes that do not share the local daemon, load the archives with `ctr -n k8s.io images import`, `crictl`, or a local registry seeded from the archives. kind is covered by `--kind-cluster NAME`.

## 4. Upgrade and rollback

```bash
scripts/offline-install.sh --bundle ./bundle-<newer> --release directory \
  --namespace directory --upgrade ...
helm rollback directory --namespace directory
```

Take a backup before upgrading. The images of the revision you roll back to are already on the node from the earlier bundle, so rollback needs no network either.

Going from 0.3.3 or older to 0.4.1 needs the [Upgrading](/oss/en/ldapium/upgrading) steps. On a multi-provider cluster, migrate the session log **before** the upgrade with `scripts/replication-sessionlog.sh` from a `v0.4.0` or `v0.4.1` checkout; the bundle layout has no `scripts/`, so carry the checkout in as well. Replace the ACL rule on every existing volume, standalone included, separately. On multi-provider, keep writes stopped for the whole rollout and compare the nodes before and after. A multi-provider cluster coming from 0.4.0 also keeps writes stopped until every node runs 0.4.1, and compares before and after.

## 5. Vulnerability data

The one thing a bundle cannot freeze is the vulnerability database. With Trivy, which the project's CI uses, download the DB on a connected machine, carry it over, and scan with `--skip-db-update`:

```bash
trivy image --download-db-only --cache-dir ./trivy-cache
tar czf trivy-cache.tar.gz trivy-cache
# inside the air gap
tar xzf trivy-cache.tar.gz
trivy image --cache-dir ./trivy-cache --skip-db-update --skip-java-db-update \
  --input ./bundle/images/ldapium-amd64.tar.gz
```

Record when the database was last refreshed as part of every scan result.

## 6. If machine bearer authentication is on

Turning on `MACHINE_AUTH_ENABLED` (off by default) still needs no internet access. The UI pods must reach the in-network OIDC issuer's (Keycloak's) discovery document and JWKS over https, and the issuer's certificate must chain to a CA already in the UI container's system trust store; this version has no setting for an extra CA bundle.
