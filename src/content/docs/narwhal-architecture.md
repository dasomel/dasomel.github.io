---
title: 클러스터 아키텍처
description: Narwhal HA(3M+3W)와 single 토폴로지, kube-vip·etcd 컨트롤 플레인, 전용 NFS 디스크 구조.
project: Narwhal
path: narwhal/architecture
order: 1101
lastModified: 2026-12-28
---

# 클러스터 아키텍처

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

Narwhal의 로컬(Vagrant) 클러스터는 두 가지 토폴로지를 제공합니다. 기본값은 컨트롤 플레인 3대와 워커 3대의 **HA**이고, v1.5.0부터 HA를 보장하지 않는 개발용 **single** 프로파일이 추가되었습니다. 토폴로지는 `NARWHAL_TOPOLOGY`(`ha` 또는 `single`)로 고르며, 생성된 클러스터의 토폴로지가 기록되므로 바꾸려면 기존 VM을 모두 파기해야 합니다.

## HA 노드 토폴로지 및 IP 할당표

| 노드 | 역할 | vCPU / RAM | IP 주소 |
|---|---|---|---|
| **narwhal-master-1** | Control Plane, NFS 서버, dnsmasq | 2 / 6 GB | `192.168.56.10` |
| **narwhal-master-2** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.11` |
| **narwhal-master-3** | Control Plane, dnsmasq | 2 / 6 GB | `192.168.56.12` |
| **narwhal-worker-1~3** | Worker (플랫폼 앱) | 4 / 8 GB | `192.168.56.21~23` |

워커 vCPU는 `NARWHAL_WORKER_CPUS`(기본 4)로 바꿀 수 있습니다. 2 vCPU에서는 CPU requests가 97~99%까지 차서 Keycloak이 스케줄되지 않았기 때문에 기본값을 4로 올렸습니다. HA에서는 Phase 2가 master에 `control-plane:NoSchedule` taint를 적용하므로 플랫폼 워크로드는 워커에서 실행됩니다.

## single 토폴로지

`NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 `master-1` 한 대만 정의하며 기본 10 vCPU / 24 GB(`NARWHAL_SINGLE_CPUS`, `NARWHAL_SINGLE_MEMORY_MB`)를 사용합니다. IP, API VIP, MetalLB 대역, 도메인, NFS 디스크는 HA와 같으므로 두 클러스터를 동시에 띄우면 안 됩니다. kubelet은 파드 200개까지 허용하고, CNPG는 인스턴스 1개, cert-manager·Kyverno·istiod는 각 1 replica로 줄어듭니다. single로는 etcd quorum, kube-vip failover, 노드 join·drain 같은 HA 동작을 검증할 수 없습니다.

## HA Control Plane (kube-vip + etcd)

클라이언트는 개별 master IP가 아니라 `192.168.56.100`의 kube-vip Virtual IP를 Kubernetes API endpoint로 사용합니다. VIP는 ARP 리더 선출로 한 시점에 하나의 Control Plane 노드가 소유하며, 그 노드가 장애를 겪으면 다른 노드가 인계합니다. 세 master의 etcd는 3-member quorum(2/3)을 구성해 1대 장애를 허용합니다.

아래 그림은 **master-1이 VIP를 소유하고 있는 예시 상태**입니다.

<Mermaid chart={`flowchart TB
  CLIENT["kubectl · Argo CD · CI workflow"] --> VIP["Kubernetes API endpoint\n192.168.56.100 · kube-vip VIP"]
  VIP -->|"current VIP owner"| M1["master-1\nControl Plane\nkube-apiserver · etcd member 1"]
  VIP -.->|"failover candidate"| M2["master-2\nControl Plane\nkube-apiserver · etcd member 2"]
  VIP -.->|"failover candidate"| M3["master-3\nControl Plane\nkube-apiserver · etcd member 3"]
  M1 --- QUORUM["etcd quorum 2/3"]
  M2 --- QUORUM
  M3 --- QUORUM`} />

kube-vip은 **API endpoint의 연속성**을, 3-member etcd는 **상태 저장소의 quorum과 내결함성**을 담당합니다. single에서도 kube-vip은 그대로 동작하지만 failover 상대가 없습니다.

## 전용 NFS 디스크와 XFS Project Quota

모든 노드는 **Kube-Ready-Box (`dasomel/ubuntu-26.04-xfs` 0.3.1)** 에서 부팅합니다. v1.4.0부터 master-1의 NFS export(`/srv/nfs/k8s`)는 루트 디스크가 아닌 **전용 가상 디스크**(sparse, 기본 200GB, `NARWHAL_NFS_DISK_GB`)에 있으며 XFS `prjquota`로 포맷됩니다. 2026-11-08에 NFS 쓰기 폭주가 같은 디스크의 etcd WAL fsync를 8초 넘게 지연시켜 API 타임아웃과 CNPG failover가 난 뒤 분리했습니다. 두 디스크 파일이 같은 호스트 SSD에 있으므로 게스트 안의 결합을 줄일 뿐 호스트 I/O까지 격리하지는 않습니다. PV별 용량 제한은 `nfs-quota-agent`가 디렉터리마다 project quota를 설정해 적용합니다.

## v1.6.0의 알려진 한계

- v1.6.0 릴리스 주기에서는 HA(3+3) 토폴로지를 실행 검증하지 않았습니다. 라이브 업그레이드 클러스터와 신규 설치 리허설 모두 single이었습니다.
- 로컬 etcd 리더 변경(#660)은 호스트 스토리지 지연이 etcd commit을 멈춘 것이 원인으로 분석돼 닫혔습니다. 로컬 클러스터가 떠 있는 동안에는 호스트의 무거운 작업을 제한하는 것이 좋습니다.
