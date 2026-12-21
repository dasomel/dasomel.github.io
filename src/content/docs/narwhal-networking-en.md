---
title: Networking & Ingress
description: Cilium CNI with kube-proxy replacement, MetalLB L2 load balancing, APISIX API Gateway, and dnsmasq DNS.
project: Narwhal
path: narwhal/networking
order: 1103
lastModified: 2026-12-21
---

# Networking & Ingress

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

Narwhal handles service load balancing in the Cilium eBPF dataplane without kube-proxy, and external traffic enters through MetalLB and the APISIX API Gateway. This page describes Vagrant; the last section lists what changes on Kakao Cloud.

## Cilium CNI (v1.20.5)

- **kube-proxy replacement**: `kubeadm init` skips the `addon/kube-proxy` phase and Cilium handles service load balancing with `kubeProxyReplacement=true`.
- **Hubble (v1.20.5)**: Relay and UI are installed together; the UI is exposed at `https://hubble.local.narwhal.internal`. Relay and UI run with a read-only root filesystem.
- **Coexistence with Istio ambient**: `cni.exclusive=false` and `socketLB.hostNamespaceOnly=true` leave room for istio-cni to redirect traffic. In v1.6.0 the chart defaults `routingMode=tunnel` and `tunnelProtocol=vxlan` are also set explicitly in the installer (`03-cni-install.sh`), and regression check R452 confirms these values match the overlay used for existing clusters.
- **Gateway API controller off**: Cilium's Gateway API controller and TLS Secret sync are unused and switched off (turning them on gives the operator cluster-wide Secret read access). The Gateway API CRDs (v1.6.3, standard channel) stay installed; the gateway controller actually in use is APISIX.
- **Pod CIDR**: `10.244.0.0/16` (/24 per node), Service CIDR `10.96.0.0/12`

On existing clusters, `scripts/ops/reconcile-cilium-hardening.sh` brings the Cilium settings in line with the installer. It defaults to a dry run, and it refuses without `--allow-routing-change` when the live `cilium-config` `routing-mode`, `tunnel-protocol`, or `kube-proxy-replacement` differs from the overlay or cannot be read, because changing them changes the whole datapath. For a Cilium minor upgrade, `--apply` also refuses to run without the operator's preflight attestation and `upgradeCompatibility`.

## NetworkPolicy

v1.6.0 adds per-namespace ingress default-deny widely. The GitOps repository (`gitops/resources` and the `narwhal-platform` chart, excluding the vendored Dashboard chart) declares 43 Kubernetes `NetworkPolicy` objects, 4 `CiliumNetworkPolicy` objects, and one `CiliumClusterwideNetworkPolicy` for kubelet probes.

- **Ingress denied by default, egress open**: platform namespaces such as `istio-system`, `security-system`, and `chaos-testing`, and the developer `dev` namespace, deny ingress by default and allow only the measured callers. Egress is not restricted. For example, istiod in `istio-system` accepts xDS/CA `15012` only from ztunnel and waypoint proxies, and `15014` only from Prometheus.
- **Webhook ports**: webhook ports called by the kube-apiserver (istiod `15017`, the Chaos Mesh controller-manager `10250`) are opened with a `CiliumNetworkPolicy` that allows the `kube-apiserver`, `host`, and `remote-node` entities. These policies do not enable default deny (`enableDefaultDeny: false`).
- **Namespaces without pods**: `kube-node-lease`, `kube-public`, and `cilium-secrets` deny both ingress and egress, and `default` keeps only DNS egress to CoreDNS for `kubectl run` diagnostics. `14-gitops-bootstrap.sh` applies this policy (`scripts/cluster/empty-namespace-netpol.yaml`).
- **HBONE 15008**: every ambient namespace with an ingress default-deny must allow the ztunnel tunnel port `15008`, and R452 checks this. The rationale and the enrollment inventory are in the repository's `docs/common/ambient-cilium-baseline.md`.

## Traffic Ingress (MetalLB + APISIX)

1. **MetalLB L2 (v0.16.2)**: from the pool `192.168.56.200-220`, the APISIX gateway service is pinned to `192.168.56.200` and announced over L2. The frr-k8s DaemonSet, unused in L2 mode, is disabled and its images were dropped from the air-gap list. In the single topology, the only node's `exclude-from-external-load-balancers` label must be removed for MetalLB to announce this IP (the Phase 2 start script handles this).
2. **Apache APISIX (3.21.0, chart 3.1.0, `platform-system`)**: per-host routing and TLS termination through the `ApisixRoute`/`ApisixTls` CRDs, with Keycloak OIDC enforced at the gateway by the `openid-connect` plugin. Certificates are issued from a cert-manager self-signed CA. To keep the `openid-connect` default `ssl_verify: true` introduced in 3.16, the Narwhal root CA certificate is mounted as the trust store (`ssl_trusted_certificate`), which lifted the 3.15 cap held through v1.5.0. The Ingress Controller is 1.8.4; 2.x is frozen because its architecture changes substantially.
3. **APISIX configuration store (`apisix-etcd` 3.5.37)**: it serves HTTPS only on `:2379` and requires client certificates (mTLS); cert-manager issues the server and client certificates from `narwhal-ca-issuer`. It runs a single replica with its data on a 1Gi `nfs-csi` PVC (`apisix-etcd-data`, `Recreate` strategy), so ordinary pod restarts keep the routing state. When the store is empty (first PVC migration, lost PVC), the Ingress Controller resync is not reliable; recover with `scripts/cluster/lib/recover-apisix-resource-sync.sh platform-system --divergence`.
4. **dnsmasq local DNS**: dnsmasq on all three masters answers `*.local.narwhal.internal` with `192.168.56.200`. The host uses `192.168.56.10` as its DNS server, and inside the cluster CoreDNS forwards this domain to master dnsmasq.

<Mermaid chart={`flowchart TB
  CLIENT["Client browser\nhttps://argocd.local.narwhal.internal"] -->|"dnsmasq 192.168.56.10 → 192.168.56.200"| LB["MetalLB L2\n192.168.56.200"]
  LB -->|"HTTPS :443"| APISIX["Apache APISIX Gateway\nTLS termination · ApisixRoute routing"]
  APISIX -->|"openid-connect plugin"| KEYCLOAK["Keycloak IdP\nrealm narwhal"]
  APISIX -->|"authenticated upstream route"| ARGO["argocd-server\n(devtools)"]
  APISIX -.->|"HTTPS + mTLS :2379"| ETCD["apisix-etcd\n(route store)"]
  KEYCLOAK -.->|"identity result"| APISIX`} />

In this flow **MetalLB is the external entry point**, **APISIX is the TLS, authentication, and routing boundary**, **Keycloak verifies identity**, and **Argo CD is the upstream service**. The APISIX plugin proves identity only and does not restrict by group, so actual permissions are enforced by each application and by Kubernetes RBAC.

## What Changes on Kakao Cloud

Kakao Cloud has no MetalLB: the master load balancer (the default; the worker LB with `INGRESS_LB=worker`) sends traffic to the APISIX NodePorts 31080/31443, and a CoreDNS wildcard hairpin zone replaces dnsmasq for in-cluster name resolution. Service domains are `*.kakao.narwhal.internal`. Infrastructure and provisioning are covered in [Kakao Cloud Deployment](/oss/narwhal/kakao-cloud).
