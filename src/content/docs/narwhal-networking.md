---
title: 네트워크 및 Ingress
description: Cilium kube-proxy 대체 CNI, MetalLB L2 로드밸런싱, APISIX API Gateway와 dnsmasq DNS.
project: Narwhal
path: narwhal/networking
order: 1103
lastModified: 2026-12-21
---

# 네트워크 및 Ingress

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal은 kube-proxy 없이 Cilium eBPF 데이터플레인으로 서비스 로드밸런싱을 처리하고, 외부 트래픽은 MetalLB와 APISIX API Gateway를 거쳐 들어옵니다. 아래 내용은 Vagrant 기준이며, Kakao Cloud에서 달라지는 점은 마지막 절에 정리했습니다.

## Cilium CNI (v1.20.5)

- **kube-proxy 대체**: `kubeadm init`이 `addon/kube-proxy` 단계를 건너뛰고, Cilium이 `kubeProxyReplacement=true`로 서비스 로드밸런싱을 맡습니다.
- **Hubble (v1.20.5)**: Relay와 UI를 함께 설치하며, UI는 `https://hubble.local.narwhal.internal`로 노출됩니다. Relay와 UI는 읽기 전용 루트 파일시스템으로 실행됩니다.
- **Istio ambient와 공존**: `cni.exclusive=false`, `socketLB.hostNamespaceOnly=true`로 istio-cni가 트래픽을 리다이렉트할 수 있게 둡니다. v1.6.0에서는 차트 기본값인 `routingMode=tunnel`, `tunnelProtocol=vxlan`도 설치 스크립트(`03-cni-install.sh`)에 명시했고, 회귀 검사 R452가 이 값들과 기존 클러스터용 오버레이가 같은지 확인합니다.
- **Gateway API 컨트롤러는 끔**: Cilium의 Gateway API 컨트롤러와 TLS Secret 동기화는 쓰지 않아 꺼져 있습니다(켜면 operator에 클러스터 전체 Secret 읽기 권한이 생김). Gateway API CRD(v1.6.3, standard 채널)는 설치되어 있고, 실제 게이트웨이 컨트롤러는 APISIX입니다.
- **Pod CIDR**: `10.244.0.0/16` (노드당 /24), Service CIDR `10.96.0.0/12`

기존 클러스터의 Cilium 설정은 `scripts/ops/reconcile-cilium-hardening.sh`로 설치 스크립트와 맞춥니다. 기본은 dry-run이고, 라이브 `cilium-config`의 `routing-mode`·`tunnel-protocol`·`kube-proxy-replacement`가 오버레이와 다르거나 읽을 수 없으면 `--allow-routing-change` 없이는 거부합니다. 이 값을 바꾸면 데이터플레인 전체가 바뀌기 때문입니다. `--apply`는 Cilium 마이너 업그레이드에 대해서는 operator의 preflight 확인과 `upgradeCompatibility` 없이는 실행되지 않습니다.

## NetworkPolicy

v1.6.0에서 네임스페이스 단위의 ingress 기본 거부가 크게 늘었습니다. GitOps 저장소(`gitops/resources`와 `narwhal-platform` 차트, 벤더링한 Dashboard 차트 제외)에 Kubernetes `NetworkPolicy` 43개, `CiliumNetworkPolicy` 4개, kubelet 프로브용 `CiliumClusterwideNetworkPolicy` 1개가 선언되어 있습니다.

- **ingress 기본 거부, egress는 열어 둠**: `istio-system`, `security-system`, `chaos-testing` 같은 플랫폼 네임스페이스와 개발용 `dev` 네임스페이스는 ingress를 기본 거부하고 측정한 호출자만 허용합니다. egress는 제한하지 않습니다. 예를 들어 `istio-system`의 istiod는 xDS/CA `15012`를 ztunnel과 waypoint 프록시에서만, `15014`는 Prometheus에서만 받습니다.
- **웹훅 포트**: kube-apiserver가 부르는 웹훅 포트(istiod `15017`, Chaos Mesh controller-manager `10250`)는 `kube-apiserver`·`host`·`remote-node` 엔티티를 허용하는 `CiliumNetworkPolicy`로 엽니다. 이 정책은 기본 거부를 켜지 않습니다(`enableDefaultDeny: false`).
- **파드가 없는 네임스페이스**: `kube-node-lease`, `kube-public`, `cilium-secrets`는 ingress·egress를 모두 막고, `default`는 `kubectl run` 진단용으로 CoreDNS로 가는 DNS egress만 남깁니다. 이 정책(`scripts/cluster/empty-namespace-netpol.yaml`)은 `14-gitops-bootstrap.sh`가 적용합니다.
- **HBONE 15008**: ingress 기본 거부가 있는 ambient 네임스페이스마다 ztunnel 터널 포트 `15008` 허용이 있어야 하며, R452가 이를 검사합니다. 근거와 등록 목록은 저장소의 `docs/common/ambient-cilium-baseline.md`에 있습니다.

## 트래픽 인그레스 (MetalLB + APISIX)

1. **MetalLB L2 (v0.16.2)**: IP 풀 `192.168.56.200-220`에서 APISIX gateway 서비스에 `192.168.56.200`을 고정 할당하고 L2로 광고합니다. L2 모드에서 쓰지 않는 frr-k8s DaemonSet은 꺼 두었고 그 이미지는 폐쇄망 목록에서 뺐습니다. single 토폴로지에서는 유일한 노드의 `exclude-from-external-load-balancers` 라벨을 제거해야 MetalLB가 이 IP를 광고합니다(Phase 2 시작 스크립트가 자동 처리).
2. **Apache APISIX (3.21.0, 차트 3.1.0, `platform-system`)**: `ApisixRoute`/`ApisixTls` CRD로 호스트별 라우팅과 TLS 종단을 처리하고, `openid-connect` 플러그인으로 Keycloak OIDC 인증을 게이트웨이에서 강제합니다. 인증서는 cert-manager의 자체 서명 CA로 발급됩니다. 3.16부터 `openid-connect`의 기본값인 `ssl_verify: true`를 그대로 쓰기 위해 Narwhal 루트 CA 인증서를 신뢰 저장소(`ssl_trusted_certificate`)로 마운트하고, v1.5.0까지 두었던 3.15 상한을 풀었습니다. Ingress Controller는 1.8.4이며 2.x는 구조가 크게 바뀌어 동결 상태입니다.
3. **APISIX 설정 저장소(`apisix-etcd` 3.5.37)**: HTTPS 전용 `:2379`에서 클라이언트 인증서(mTLS)를 요구하며, 서버·클라이언트 인증서는 cert-manager가 `narwhal-ca-issuer`로 발급합니다. 단일 레플리카이고 데이터는 1Gi `nfs-csi` PVC(`apisix-etcd-data`, `Recreate` 전략)에 있어 일반적인 파드 재시작에서는 라우팅 상태가 유지됩니다. 다만 저장소가 비면(첫 PVC 이전, PVC 유실) Ingress Controller의 재동기화가 믿을 만하지 않으므로 `scripts/cluster/lib/recover-apisix-resource-sync.sh platform-system --divergence`로 복구합니다.
4. **dnsmasq 로컬 DNS**: 세 master 모두에서 dnsmasq가 `*.local.narwhal.internal`을 `192.168.56.200`으로 응답합니다. 호스트는 `192.168.56.10`을 DNS로 지정하고, 클러스터 안에서는 CoreDNS가 이 도메인을 master dnsmasq로 넘깁니다.

<Mermaid chart={`flowchart TB
  CLIENT["Client browser\nhttps://argocd.local.narwhal.internal"] -->|"dnsmasq 192.168.56.10 → 192.168.56.200"| LB["MetalLB L2\n192.168.56.200"]
  LB -->|"HTTPS :443"| APISIX["Apache APISIX Gateway\nTLS termination · ApisixRoute routing"]
  APISIX -->|"openid-connect plugin"| KEYCLOAK["Keycloak IdP\nrealm narwhal"]
  APISIX -->|"authenticated upstream route"| ARGO["argocd-server\n(devtools)"]
  APISIX -.->|"HTTPS + mTLS :2379"| ETCD["apisix-etcd\n(route store)"]
  KEYCLOAK -.->|"identity result"| APISIX`} />

이 흐름에서 **MetalLB는 외부 진입점**, **APISIX는 TLS·인증·라우팅 경계**, **Keycloak은 신원 검증**, **Argo CD는 업스트림 서비스** 역할을 맡습니다. APISIX 플러그인은 신원만 증명하며 그룹 제한을 두지 않으므로, 실제 권한은 각 애플리케이션과 Kubernetes RBAC이 적용합니다.

## Kakao Cloud에서 달라지는 점

Kakao Cloud에는 MetalLB가 없어 master LB(기본값, `INGRESS_LB=worker`면 워커 LB)가 APISIX NodePort 31080/31443으로 트래픽을 보내고, dnsmasq 대신 CoreDNS 와일드카드 hairpin zone이 클러스터 내부 이름 해석을 맡습니다. 서비스 도메인은 `*.kakao.narwhal.internal`입니다. 인프라와 프로비저닝은 [Kakao Cloud 배포](/oss/narwhal/kakao-cloud)에 정리했습니다.
