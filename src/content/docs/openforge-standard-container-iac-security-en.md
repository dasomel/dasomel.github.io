---
title: Container, Kubernetes & IaC Security
description: Pinning, verification, and privilege review for container images, Helm, Kubernetes, and IaC as supply-chain inputs.
project: OpenForge
path: openforge/standards/container-iac-security
order: 1029
lastModified: 2026-12-11
---

# Container, Kubernetes & IaC Security

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Cloud-native OSS treats container, Helm, Kubernetes, and IaC inputs as **part of the software supply chain**. Layered network, host, and workload security for the cluster runtime is defined separately in the [Kubernetes Zero Trust Security Baseline](/oss/en/openforge/standards/kubernetes-zero-trust).

## Containers / OCI

- Pin release-critical base images by digest, and verify checksums/signatures of downloaded tools and packages where supported.
- Prefer minimal images and non-root execution where compatible.
- Generate SBOM/provenance for release images and verify the image digest after build, mirror, and promotion.
- Never use mutable `latest` tags in release paths.
- After a compromised base image or package is identified, rebuild from a known-good input snapshot.

## Helm / Kubernetes

- Pin chart and dependency versions/digests, and treat Helm values, initContainers, hooks, and startup commands as executable configuration.
- Review privileged settings: hostPath, hostPID, hostNetwork, privileged, capabilities, and ServiceAccount permissions.
- Use immutable image digests for controlled deployments and define least-privilege RBAC without unnecessary cluster-wide permissions.
- Keep sensitive values out of charts and GitOps artifacts, and verify promoted image/chart identity at admission or deployment where practical.

## IaC

For Terraform/OpenTofu/Packer/Ansible and similar tools: commit provider/plugin lock and checksum data, pin module/provider/plugin versions, verify external downloads, prohibit unverified remote scripts by default, review plan output for security impact, protect state and credentials, and keep a last-known-good infrastructure configuration.

## No Unverified Remote Execution

Avoid patterns such as `curl <url> | sh` or `wget <url> | bash`. An exception requires immutable source identity, integrity verification, a reason, and review.

## Templates

`templates/container/Dockerfile` is a baseline that runs as a dedicated non-root user (UID `10001` by default) and tells adopters to pin the base image by digest before production use. `templates/kubernetes/base/` (Deployment, Service, Ingress, NetworkPolicy, PDB, Kustomize) and `templates/kubernetes/security/` provide the Kubernetes starting points.

## Canonical Source

- [Container, Kubernetes and IaC Security](https://github.com/dasomel/openforge/blob/main/docs/container-iac-security.md)
