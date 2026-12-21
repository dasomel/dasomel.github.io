---
title: 클러스터 아키텍처
description: Narwhal HA(3M+3W)와 single 토폴로지, kube-vip·etcd 컨트롤 플레인, 전용 NFS 디스크 구조.
project: Narwhal
path: narwhal/architecture
order: 1101
lastModified: 2026-12-21
---

# 클러스터 아키텍처

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal의 로컬(Vagrant) 클러스터는 두 가지 토폴로지를 제공합니다. 기본값은 컨트롤 플레인 3대와 워커 3대의 **HA**이고, v1.5.0부터 HA를 보장하지 않는 개발용 **single** 프로파일이 있습니다. 토폴로지는 `NARWHAL_TOPOLOGY`(`ha` 또는 `single`)로 고르며, 생성된 클러스터의 토폴로지가 기록되므로 바꾸려면 기존 VM을 모두 파기해야 합니다.

## HA 노드 토폴로지 및 IP 할당표

| 노드 | 역할 | vCPU / RAM | IP 주소 |
|---|---|---|---|
| **narwhal-master-1** | Control Plane, NFS 서버, dnsmasq | 2 / 6 GB | `192.168.56.10` |
| **narwhal-master-2** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.11` |
| **narwhal-master-3** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.12` |
| **narwhal-worker-1~3** | Worker (플랫폼 앱) | 4 / 8 GB | `192.168.56.21~23` |

워커 vCPU는 `NARWHAL_WORKER_CPUS`(기본 4)로 바꿀 수 있습니다. 2 vCPU에서는 CPU requests가 97~99%까지 차서 Keycloak이 스케줄되지 않았기 때문에 기본값을 4로 올렸습니다. HA에서는 Phase 2가 master에 `control-plane:NoSchedule` taint를 적용하므로 플랫폼 워크로드는 워커에서 실행됩니다.

노드 OS는 Ubuntu 24.04와 26.04만 지원합니다. `scripts/common/lib.sh`의 `require_supported_os`가 apt를 쓰는 노드 스크립트 앞에서 OS를 확인하고, 다른 OS면 노드를 바꾸기 전에 멈춥니다. 다른 Ubuntu 릴리스를 일부러 시험하려면 운영자 호스트에서 `NARWHAL_ALLOW_UNSUPPORTED_OS=1`을 내보냅니다(경고를 출력하며 지원 대상은 아닙니다).

## single 토폴로지

`NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 `master-1` 한 대만 정의하며 기본 10 vCPU / 24 GB(`NARWHAL_SINGLE_CPUS`, `NARWHAL_SINGLE_MEMORY_MB`)를 사용합니다. IP, API VIP, MetalLB 대역, 도메인, NFS 디스크는 HA와 같으므로 두 클러스터를 동시에 띄우면 안 됩니다. kubelet은 파드 200개까지 허용하고, CNPG는 인스턴스 1개, cert-manager·Kyverno·istiod는 각 1 replica로 줄어듭니다. single로는 etcd quorum, kube-vip failover, 노드 join·drain 같은 HA 동작을 검증할 수 없습니다.

컨트롤 플레인이 한 대뿐이라 `kubeadm upgrade apply` 동안 API가 내려갑니다. 그래서 `scripts/ops/upgrade-k8s.sh`는 컨트롤 플레인이 1대인 클러스터에서 `--accept-downtime` 없이는 실행을 거부합니다. 2026-12-17의 두 단계 업그레이드에서 측정한 API 중단은 단계마다 약 8분이었습니다.

## HA Control Plane (kube-vip + etcd)

클라이언트는 개별 master IP가 아니라 `192.168.56.100`의 kube-vip(v1.3.2) Virtual IP를 Kubernetes API endpoint로 사용합니다. VIP는 ARP 리더 선출로 한 시점에 하나의 Control Plane 노드가 소유하며, 그 노드가 장애를 겪으면 다른 노드가 인계합니다. 세 master의 etcd는 3-member quorum(2/3)을 구성해 1대 장애를 허용합니다.

아래 그림은 **master-1이 VIP를 소유하고 있는 예시 상태**입니다.

<Mermaid chart={`flowchart TB
  CLIENT["kubectl · Argo CD · CI workflow"] --> VIP["Kubernetes API endpoint\n192.168.56.100 · kube-vip VIP"]
  VIP -->|"current VIP owner"| M1["master-1\nControl Plane\nkube-apiserver · etcd member 1"]
  VIP -.->|"failover candidate"| M2["master-2\nControl Plane\nkube-apiserver · etcd member 2"]
  VIP -.->|"failover candidate"| M3["master-3\nControl Plane\nkube-apiserver · etcd member 3"]
  M1 --- QUORUM["etcd quorum 2/3"]
  M2 --- QUORUM
  M3 --- QUORUM`} />

kube-vip은 **API endpoint의 연속성**을, 3-member etcd는 **상태 저장소의 quorum과 내결함성**을 담당합니다. single에서도 kube-vip은 그대로 동작하지만 failover 상대가 없습니다. kube-vip은 `svc_enable=false`로 컨트롤 플레인 VIP만 맡고, Service용 LoadBalancer는 MetalLB가 담당합니다.

## 컨트롤 플레인 이미지 (Kubernetes v1.38.0)

kubeadm이 기본 마이너에서 받는 이미지입니다. pause·etcd·CoreDNS 태그는 마이너별로 `scripts/airgap/lib/kubeadm-images.tsv`에 고정되어 있고, `kube-*` 네 이미지는 `K8S_PATCH_VERSION`을 따릅니다. 새 설치는 kubeadm `v1beta4` 설정을 씁니다(`v1beta3`는 Kubernetes 1.37에서 제거).

| 컴포넌트 | 버전 | 비고 |
|---|---|---|
| kube-apiserver, kube-controller-manager, kube-scheduler | v1.38.0 | `scripts/ops/lib/kubeadm-patches/`의 strategic patch로 정적 파드 securityContext와 읽기 전용 루트 파일시스템을 적용 |
| etcd | 3.7.3-0 | APISIX용 etcd(3.5.37)와는 별개. etcd 하드닝 패치는 opt-in(재시작하면 single-node API가 내려감) |
| CoreDNS | v1.15.0 | |
| pause | 3.10.2 | kubeadm `PauseVersion`이자 containerd 샌드박스 이미지(`02-containerd.sh`의 `PAUSE_IMAGE`). containerd 2.x의 `pinned_images.sandbox`와 1.x의 `sandbox_image` 모두 처리 |
| kube-proxy | v1.38.0 | 이미지 목록에는 있지만 실행하지 않음. `kubeadm init --skip-phases=addon/kube-proxy`, Cilium이 대체 |

컨테이너 런타임은 Ubuntu 저장소 기본 containerd 2.x이며 patch를 고정하지 않습니다(2026-12-14 기준 Ubuntu 26.04 저장소는 2.2.2). upstream은 1.36·1.37에 containerd 2.3·2.4 이상을 권장하지만, 저장소 문서는 이를 게이트가 아닌 권장 사항으로 기록합니다.

## 전용 NFS 디스크와 XFS Project Quota

모든 노드는 **Kube-Ready-Box (`dasomel/ubuntu-26.04-xfs` 0.3.1)** 에서 부팅합니다. v1.4.0부터 master-1의 NFS export(`/srv/nfs/k8s`)는 루트 디스크가 아닌 **전용 가상 디스크**(sparse, 기본 200GB, `NARWHAL_NFS_DISK_GB`)에 있으며 XFS `prjquota`로 포맷됩니다. 2026-11-08에 NFS 쓰기 폭주가 같은 디스크의 etcd WAL fsync를 8초 넘게 지연시켜 API 타임아웃과 CNPG failover가 난 뒤 분리했습니다. 두 디스크 파일이 같은 호스트 SSD에 있으므로 게스트 안의 결합을 줄일 뿐 호스트 I/O까지 격리하지는 않습니다. PV별 용량 제한은 `nfs-quota-agent`가 디렉터리마다 project quota를 설정해 적용합니다.

## v1.6.0의 알려진 한계

- **HA(3+3) 토폴로지는 이번 릴리스 주기에 실행하지 않았습니다.** 라이브 업그레이드(2026-12-17)와 새 설치 리허설(2026-12-21)은 모두 single-node였습니다.
- **kube-apiserver의 `NET_BIND_SERVICE` 유지 근거는 v1.38.0 이미지에서 다시 측정하지 않았습니다.** 1.35.7·1.36.8 바이너리에 파일 capability가 있었기 때문에 패치가 이 capability를 남겨 둡니다.
- 호스트 CPU 경합이 동시에 도는 작업에 따라 달라집니다(#660). 프로비저닝 중에는 무거운 호스트 작업을 함께 돌리지 않는 것이 좋습니다.
