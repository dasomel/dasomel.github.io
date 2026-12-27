---
title: 네트워크 및 Ingress
description: Cilium kube-proxy 대체 CNI, MetalLB L2 로드밸런싱, APISIX API Gateway와 dnsmasq DNS.
project: Narwhal
path: narwhal/networking
order: 1103
lastModified: 2026-12-28
---

# 네트워크 및 Ingress

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

Narwhal은 kube-proxy 없이 Cilium eBPF 데이터플레인으로 서비스 로드밸런싱을 처리하고, 외부 트래픽은 MetalLB와 APISIX API Gateway를 거쳐 들어옵니다. 아래 내용은 Vagrant 기준이며, Kakao Cloud에서 달라지는 점은 마지막 절에 정리했습니다.

## Cilium CNI (v1.20.5)

- **kube-proxy 대체**: `kubeadm init`이 `addon/kube-proxy` 단계를 건너뛰고, Cilium이 `kubeProxyReplacement=true`로 서비스 로드밸런싱을 맡습니다.
- **Hubble**: Relay와 UI를 함께 설치하며, UI는 `https://hubble.local.narwhal.internal`로 노출됩니다.
- **Istio ambient와 공존**: `cni.exclusive=false`, `socketLB.hostNamespaceOnly=true`로 istio-cni가 트래픽을 리다이렉트할 수 있게 둡니다. 라우팅은 `routingMode=tunnel`, `tunnelProtocol=vxlan`으로 명시하며, Cilium Gateway API와 TLS Secret sync는 끕니다.
- **Pod CIDR**: `10.244.0.0/16` (노드당 /24), Service CIDR `10.96.0.0/12`
- **NetworkPolicy**: GitOps 저장소에 Kubernetes `NetworkPolicy` 52개, `CiliumNetworkPolicy` 4개, kubelet 프로브용 `CiliumClusterwideNetworkPolicy` 1개가 선언되어 있습니다.

## 트래픽 인그레스 (MetalLB + APISIX)

1. **MetalLB L2 (v0.16.2)**: IP 풀 `192.168.56.200-220`에서 APISIX gateway 서비스에 `192.168.56.200`을 고정 할당하고 L2로 광고합니다. single 토폴로지에서는 유일한 노드의 `exclude-from-external-load-balancers` 라벨을 제거해야 MetalLB가 이 IP를 광고합니다(v1.5.0부터 자동 처리).
2. **Apache APISIX (3.21.0, `platform-system`)**: `ApisixRoute`/`ApisixTls` CRD로 호스트별 라우팅과 TLS 종단을 처리하고, `openid-connect` 플러그인으로 Keycloak OIDC 인증을 게이트웨이에서 강제합니다. 인증서는 cert-manager의 자체 서명 CA로 발급됩니다. 설정 저장소 `apisix-etcd`(3.5.37)는 PVC에 저장되며 HTTPS + mTLS로만 접속합니다.
3. **dnsmasq 로컬 DNS**: 세 master 모두에서 dnsmasq가 `*.local.narwhal.internal`을 `192.168.56.200`으로 응답합니다. 호스트는 `192.168.56.10`을 DNS로 지정하고, 클러스터 안에서는 CoreDNS가 이 도메인을 master dnsmasq로 넘깁니다.

<Mermaid chart={`flowchart TB
  CLIENT["Client browser\nhttps://argocd.local.narwhal.internal"] -->|"dnsmasq 192.168.56.10 → 192.168.56.200"| LB["MetalLB L2\n192.168.56.200"]
  LB -->|"HTTPS :443"| APISIX["Apache APISIX Gateway\nTLS termination · ApisixRoute routing"]
  APISIX -->|"route · no auth plugin"| ARGO["argocd-server\n(devtools)"]
  ARGO -->|"native OIDC"| KEYCLOAK["Keycloak IdP\nrealm narwhal"]
  KEYCLOAK -.->|"identity result"| ARGO`} />

이 흐름에서 **MetalLB는 외부 진입점**, **APISIX는 TLS·라우팅 경계**, **Keycloak은 신원 검증**, **Argo CD는 업스트림 서비스** 역할을 맡습니다. Argo CD 라우트에는 `openid-connect` 플러그인이 없고 Argo CD가 자체 OIDC로 Keycloak 로그인을 처리합니다. 플러그인을 쓰는 라우트에서 플러그인은 신원만 증명하므로, 그룹 제한은 라우트에 별도로 더한 검사([보안 및 인증 체계](/oss/narwhal/security))나 각 애플리케이션과 Kubernetes RBAC이 적용합니다.

## Kakao Cloud에서 달라지는 점

Kakao Cloud에는 MetalLB가 없어 master LB(기본값, `INGRESS_LB=worker`면 워커 LB)가 APISIX NodePort 31080/31443으로 트래픽을 보내고, dnsmasq 대신 CoreDNS 와일드카드 hairpin zone이 클러스터 내부 이름 해석을 맡습니다. 서비스 도메인은 `*.kakao.narwhal.internal`입니다. 인프라와 프로비저닝은 [Kakao Cloud 배포](/oss/narwhal/kakao-cloud)에 정리했습니다.
