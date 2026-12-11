---
title: Kubernetes Zero Trust Security Baseline
description: A layered Kubernetes security baseline and profiles covering exposure separation, host and node firewalls, workload segmentation, runtime least privilege and LSM, service identity, and controlled egress.
project: OpenForge
path: openforge/standards/kubernetes-zero-trust
order: 1048
lastModified: 2026-12-11
---

# Kubernetes Zero Trust Security Baseline

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

This is the cross-project security baseline for OSS that builds, operates, or deploys to Kubernetes clusters. **Zero Trust is a layered security outcome, not a single product** ([ADR-0014](https://github.com/dasomel/openforge/blob/main/docs/adr/0014-standardize-kubernetes-zero-trust-security-baseline.md)). Projects apply the controls that match their ownership boundary and deployment model: a cluster installer covers everything from host to egress, while an application-only project may apply only the workload controls.

## Principles

- separate public/external and private/internal exposure
- deny by default and explicitly allow required communication
- do not trust network location alone; prefer authenticated workload identity
- protect the Linux host separately from Kubernetes workload networking
- enforce runtime least privilege with seccomp and a supported LSM
- stage disruptive network controls through audit/preflight and keep a rollback path
- document and time-bound intentional exceptions under the [Security Exceptions standard](/oss/en/openforge/standards/security-exceptions)

## Security Profiles

| Control | development | standard | production | zero-trust |
|---|---|---|---|---|
| Internal/external exposure separation | optional | recommended | required when both exist | required when both exist |
| Pod Security / least privilege | baseline | restricted target | restricted | restricted |
| seccomp `RuntimeDefault` | recommended | required | required | required |
| AppArmor or SELinux | detect | enabled where supported | enforcing where supported | enforcing; no unconfined workload without exception |
| Default-deny ingress | optional | workload dependent | required | required |
| Default-deny egress | optional | workload dependent | required | required |
| Host OS firewall | optional | baseline | required where host is managed | required where host is managed |
| Kubernetes-aware host firewall | optional | audit when supported | audit then enforce | audit then enforce |
| Workload mTLS | optional | recommended | required when mesh is adopted | required |
| Identity authorization | optional | recommended | required for sensitive paths | required |
| Controlled egress | optional | recommended | required | required |

## Eight Control Layers

1. **Exposure**: external and internal services use distinct Gateways (or LB entry points) and separate VIPs/IP pools. An IP pool named `internal` is not a security boundary by itself. GitOps, registry, observability, secrets, and admin surfaces are private by default. Gateway API is the preferred portable contract.
2. **Host OS firewall**: use the OS-native firewall (`nftables`, `firewalld`, `ufw`, or equivalent) to allow only required traffic, preserve CNI/runtime rules, and generate policy from the actual topology and CNI mode. Never blindly enable or flush rules on an active cluster.
3. **Kubernetes-aware node firewall**: with Cilium as CNI, start Cilium Host Firewall in audit mode, validate required traffic, then enforce, keeping an emergency access path.
4. **Workload segmentation**: namespace/workload default-deny ingress and egress with explicit allow rules. Avoid broad selectors such as an unrestricted `namespaceSelector` in production, and regression-test allow/deny paths.
5. **Workload runtime security**: target Pod Security `restricted`, `runAsNonRoot`, `allowPrivilegeEscalation: false`, seccomp `RuntimeDefault`, drop all capabilities and add back only reviewed ones, and avoid privileged containers, host namespaces, and hostPath.
6. **LSM**: AppArmor on Ubuntu/Debian families, SELinux `Enforcing` on RHEL/Rocky/Alma/Fedora families. Do not disable an LSM to make a deployment pass; `Unconfined`, `Permissive`, and `Disabled` are production exceptions. LSM and seccomp do not replace each other.
7. **Service identity and east-west**: a mesh is an implementation option. With Istio Ambient, use workload identity and mTLS, `PeerAuthentication STRICT` to reject plaintext, and identity-based `AuthorizationPolicy`.
8. **Controlled egress**: default-deny, then allow DNS and required destinations; use FQDN-aware policy for external APIs with changing addresses and an egress gateway when a stable source IP is needed.

## Rollout Order

1. Inventory exposure, host firewall/LSM state, CNI, mesh, workloads, and required flows
2. Enable workload least privilege, seccomp, and the OS-native LSM baseline
3. Separate external and internal entry points
4. Introduce default-deny network policy with explicit dependency rules
5. Put the node host firewall into audit, validate, then enforce
6. Enable mTLS and identity authorization where supported; reject plaintext where the profile requires it
7. Restrict egress and add deliberate FQDN/fixed-source exceptions
8. Add deterministic regression checks and publish adoption evidence

## Required Evidence and Templates

A production adoption records the selected profile, public/private Gateway inventory, host firewall state and rollback procedure, host-firewall audit/enforce state, default-deny coverage and exceptions, seccomp and Pod Security posture, LSM state by node family, mTLS and authorization evidence, the egress allow-list, allow/deny regression results, and exceptions with owner and expiry. Reusable starting points are in `templates/kubernetes/security/` (profile example, Pod Security and default-deny baseline, optional Istio Ambient STRICT, read-only host check script); the rollout flow is summarized in [Architecture Blueprints](/oss/en/openforge/blueprints).

## Canonical Source

- [Kubernetes Zero Trust Security Baseline](https://github.com/dasomel/openforge/blob/main/docs/kubernetes-zero-trust-security-baseline.md)
- [Kubernetes security templates](https://github.com/dasomel/openforge/tree/main/templates/kubernetes/security)
