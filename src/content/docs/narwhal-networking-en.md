---
title: Networking & Ingress
description: Cilium CNI with kube-proxy replacement, MetalLB L2 load balancing, APISIX API Gateway, and dnsmasq DNS.
project: Narwhal
path: narwhal/networking
order: 1103
lastModified: 2026-12-28
---

# Networking & Ingress

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

Narwhal handles service load balancing in the Cilium eBPF dataplane without kube-proxy, and external traffic enters through MetalLB and the APISIX API Gateway. This page describes Vagrant; the last section lists what changes on Kakao Cloud.

## Cilium CNI (v1.20.5)

- **kube-proxy replacement**: `kubeadm init` skips the `addon/kube-proxy` phase and Cilium handles service load balancing with `kubeProxyReplacement=true`.
- **Hubble**: Relay and UI are installed together; the UI is exposed at `https://hubble.local.narwhal.internal`.
- **Coexistence with Istio ambient**: `cni.exclusive=false` and `socketLB.hostNamespaceOnly=true` leave room for istio-cni to redirect traffic. Routing is pinned to `routingMode=tunnel` and `tunnelProtocol=vxlan`, and Cilium Gateway API and TLS Secret sync are disabled.
- **Pod CIDR**: `10.244.0.0/16` (/24 per node), Service CIDR `10.96.0.0/12`
- **NetworkPolicy**: the GitOps repository declares 52 Kubernetes `NetworkPolicy` objects, 4 `CiliumNetworkPolicy` objects, and one `CiliumClusterwideNetworkPolicy` for kubelet probes.

## Traffic Ingress (MetalLB + APISIX)

1. **MetalLB L2 (v0.16.2)**: from the pool `192.168.56.200-220`, the APISIX gateway service is pinned to `192.168.56.200` and announced over L2. In the single topology, the only node's `exclude-from-external-load-balancers` label must be removed for MetalLB to announce this IP (handled automatically since v1.5.0).
2. **Apache APISIX (3.21.0, `platform-system`)**: per-host routing and TLS termination through the `ApisixRoute`/`ApisixTls` CRDs, with Keycloak OIDC enforced at the gateway by the `openid-connect` plugin. Certificates are issued from a cert-manager self-signed CA. Its configuration store, `apisix-etcd` (3.5.37), persists on a PVC and accepts only HTTPS with mTLS.
3. **dnsmasq local DNS**: dnsmasq on all three masters answers `*.local.narwhal.internal` with `192.168.56.200`. The host uses `192.168.56.10` as its DNS server, and inside the cluster CoreDNS forwards this domain to master dnsmasq.

<Mermaid chart={`flowchart TB
  CLIENT["Client browser\nhttps://argocd.local.narwhal.internal"] -->|"dnsmasq 192.168.56.10 → 192.168.56.200"| LB["MetalLB L2\n192.168.56.200"]
  LB -->|"HTTPS :443"| APISIX["Apache APISIX Gateway\nTLS termination · ApisixRoute routing"]
  APISIX -->|"route · no auth plugin"| ARGO["argocd-server\n(devtools)"]
  ARGO -->|"native OIDC"| KEYCLOAK["Keycloak IdP\nrealm narwhal"]
  KEYCLOAK -.->|"identity result"| ARGO`} />

In this flow **MetalLB is the external entry point**, **APISIX is the TLS and routing boundary**, **Keycloak verifies identity**, and **Argo CD is the upstream service**. The Argo CD route has no `openid-connect` plugin; Argo CD handles the Keycloak login with its own OIDC. On routes that do use the plugin it proves identity only, so group restrictions come from an extra check added to the route ([Security & SSO](/oss/en/narwhal/security)) or from each application and Kubernetes RBAC.

## What Changes on Kakao Cloud

Kakao Cloud has no MetalLB: the master load balancer (the default; the worker LB with `INGRESS_LB=worker`) sends traffic to the APISIX NodePorts 31080/31443, and a CoreDNS wildcard hairpin zone replaces dnsmasq for in-cluster name resolution. Service domains are `*.kakao.narwhal.internal`. Infrastructure and provisioning are covered in [Kakao Cloud Deployment](/oss/en/narwhal/kakao-cloud).
