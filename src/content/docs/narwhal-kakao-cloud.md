---
title: Kakao Cloud 배포
description: OpenTofu로 만드는 Kakao Cloud 인프라, bastion 프록시·레지스트리, provision-kakao.sh 단계, 접속 스크립트와 전체 삭제 절차.
project: Narwhal
path: narwhal/kakao-cloud
order: 1110
lastModified: 2026-12-21
---

# Kakao Cloud 배포

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Kakao Cloud(AMD64) 배포는 Vagrant와 같은 플랫폼 스크립트를 쓰지만 노드, 로드밸런서, DNS, 이미지 전달 경로가 다릅니다. 인프라는 `csp/kakao-cloud/terraform/`의 OpenTofu 구성이 만들고, 클러스터는 `scripts/cloud/`의 스크립트가 bastion을 거쳐 설치합니다.

## 1. 만들어지는 인프라

| 리소스 | 수 | 내용 |
|---|---|---|
| VPC / Subnet | 1 / 1 | `172.16.0.0/16` / `172.16.0.0/24` |
| Security Group | 1 | K8s, Cilium, NFS, 프록시·레지스트리 포트 |
| Master VM | 3 | `t1i.large`(2 vCPU / 4GB), 사설 IP `.10`~`.12` |
| Worker VM | 3 | `t1i.xlarge`(4 vCPU / 8GB), 사설 IP `.21`~`.23` |
| Bastion VM | 1 | SSH 점프 호스트, squid 포워드 프록시(3128), airgap 레지스트리(5000) |
| Master LB | 1 | K8s API 6443, etcd 2379, Ingress 80/443 → NodePort 31080/31443 (기본 ingress) |
| Worker LB | 1 | Ingress 80/443 → NodePort 31080/31443 (`INGRESS_LB=worker`일 때) |
| Public IP | 3 | bastion과 LB 2개. **클러스터 노드에는 공인 IP가 없습니다** |

노드는 사설 주소만 가지며 외부 egress는 bastion의 squid를 거칩니다. Kakao Cloud 프로바이더(0.5.1)에 NAT 게이트웨이 리소스가 없기 때문입니다. 노드 이미지는 `Ubuntu 24.04`이고 노드 IP는 `cidrhost`로 연속 고정해 Vagrant와 같은 주소 계산이 통합니다.

<Mermaid chart={`flowchart TB
  OP["운영자 PC"] -->|"ssh ProxyJump"| BAS["Bastion\nsquid 3128 · registry 5000"]
  OP -->|"HTTPS (/etc/hosts)"| MLB["Master LB\n6443 · 80/443"]
  MLB -->|"NodePort 31080/31443"| NODES["master-1..3 · worker-1..3\n사설 IP만"]
  BAS -->|"프록시 · 미러 레지스트리"| NODES`} />

## 2. OpenTofu 변수

필요 조건은 OpenTofu 1.13.0 이상, Application Credential(ID + Secret), 그리고 인스턴스 7개 · 26 vCPU · RAM 52GB 이상 · 볼륨 1.2TB · 공인 IP 3개 · LB 2개의 쿼터입니다.

| 변수 | 기본값 | 제약 / 의미 |
|---|---|---|
| `application_credential_id`, `application_credential_secret` | 없음 | 필수 |
| `bastion_ssh_allowed_cidrs` | 없음 | 필수. 1개 이상이어야 하고 `0.0.0.0/0`은 거부 |
| `master_count`, `worker_count` | `3`, `3` | 노드 수 |
| `master_flavor`, `worker_flavor`, `bastion_flavor` | `t1i.large`, `t1i.xlarge`, `t1i.small` | 인스턴스 타입 |
| `volume_size` | `200` | 부트 볼륨(GB), 50~1000 |
| `bastion_volume_size` | `30` | 20~200 |
| `nfs_data_volume_size` | `0` | master-1 NFS 전용 볼륨(GB). 0이면 없음, 켜면 50~16384 |
| `availability_zone` | `kr-central-2-a` | AZ |
| `vpc_cidr`, `subnet_cidr` | `172.16.0.0/16`, `172.16.0.0/24` | 네트워크 |
| `assign_node_public_ips` | `false` | 노드마다 공인 IP로 직접 egress (공용 SG 규칙이 노드에 그대로 노출됨) |
| `bastion_private_ip` | `null` | bastion 교체 시 기존 주소 고정용 (노드가 DNS·프록시·미러로 사용) |
| `ssh_key_path` | `~/.ssh/id_rsa` | 키 파일 경로 |

```bash
cd csp/kakao-cloud/terraform
cp terraform.tfvars.example terraform.tfvars   # 자격 증명과 bastion_ssh_allowed_cidrs 입력
tofu init && tofu plan && tofu apply
tofu output -raw ssh_config >> ~/.ssh/config    # narwhal-bastion, narwhal-master-1.. 등록
```

README에 기록된 측정값(2026-07-26)으로는 `tofu apply`에 약 45분(리소스 48개), 이후 클러스터 프로비저닝에 약 1시간이 걸립니다.

## 3. 클러스터 프로비저닝

```bash
./scripts/cloud/stage-kakao-nodes.sh       # 저장소를 노드의 /home/vagrant 레이아웃으로 복사
./scripts/cloud/provision-kakao.sh all     # 모든 단계
./scripts/cloud/provision-kakao.sh phase2  # 특정 단계만
```

`provision-kakao.sh`는 모든 주소를 OpenTofu state에서 읽고, 각 단계를 bastion 경유로 실행합니다. 단계마다 노드의 `/home/vagrant/.narwhal-stage/`에 완료 표식을 남겨 재실행 시 건너뛰며, `FORCE=1`이면 다시 실행합니다. `all`은 `proxy` → `registry` → `base` → `mirror` → `init` → `join` → `nfs` → `phase1` → `phase2` 순서로 돌고, `AIRGAP=1`이면 노드 egress를 되살리지 않도록 `proxy`를 건너뜁니다.

v1.6.0부터 `stage-kakao-nodes.sh`, `configure-node-proxy.sh`, `provision-kakao.sh`는 노드를 바꾸기 전에 모든 노드의 OS를 먼저 확인합니다(`preflight_supported_os`, #959). 지원 OS는 Ubuntu 24.04와 26.04이며, 하나라도 맞지 않으면 감지한 `ID`/`VERSION_ID`를 보여 주고 전체를 중단합니다. `NARWHAL_ALLOW_UNSUPPORTED_OS=1`이면 경고만 내고 계속하며, 이 값은 노드에도 전달됩니다.

| 단계 | 내용 |
|---|---|
| `proxy` | bastion squid와 노드의 apt·shell·containerd 프록시 설정 |
| `registry` | airgap 번들을 bastion의 `registry:2`에 적재 |
| `base` | `01-prerequisites`, `02-containerd`, `03-k8s-install`, `06-boot-heal-install` (전체 노드) |
| `runtime` | `02-containerd` + mirror만 다시 (base 재실행 없이 런타임 업그레이드) |
| `mirror` | `06-configure-mirrors --local-only` (전체 노드) |
| `init` | 모든 노드의 호스트 이름이 kubelet CSR 승인기가 허용하는 `host-<IP의 점을 대시로>`인지 확인한 뒤 `01-nfs-server`, `02-init-cluster`, `03-cni-install` (master-1) |
| `join` | join 아티팩트 배포 후 control plane을 순차로, 이어서 워커 |
| `nfs` | `01-nfs-server`만 다시 (kubeadm init 없이 재export) |
| `phase1` | `04-addons`, `05-nfs-quota-agent` (master-1) |
| `phase2` | `06-phase2-start` (master-1) + `apply-harbor-ca-kakao.sh` + `apply-apiserver-oidc-kakao.sh`. Phase 2가 남긴 degraded 항목이 있으면 경고로 출력 |
| `oidc` | master-1의 CA와 `--oidc-*` 플래그 7개를 나머지 master에 적용 |
| `harbor-ca` | master-1의 Harbor containerd CA 신뢰를 나머지 노드에 배포 (Kakao 노드 사이에는 SSH 신뢰가 없어 운영자 호스트에서 bastion 경유로 실행) |

| 환경 변수 | 기본값 |
|---|---|
| `DOMAIN` | `kakao.narwhal.internal` |
| `TF_DIR` | `csp/kakao-cloud/terraform` |
| `NODE_SSH_USER` | `ubuntu` |
| `STAGE_DIR` | `/home/vagrant` (절대 경로만 허용) |
| `AIRGAP`, `AIRGAP_BUNDLE_DIR`, `AIRGAP_REGISTRY` | `0`, `narwhal-airgap-bundle-<arch>`, `<bastion 사설 IP>:5000` |
| `FORCE` | `0` |

GitOps 차트에는 `provider: kakao`가 들어가서 MetalLB와 `trivy-db-refresh`가 렌더링되지 않고, APISIX는 NodePort 31080/31443으로 노출됩니다. `10-dnsmasq.sh`는 건너뜁니다. `provision-kakao.sh`는 OpenTofu state의 노드 이름과 사설 IP로 `KUBELET_CSR_NODES`를 만들어 넘기며, Kakao에서 `kubeletCsrNodes`가 비어 있으면 차트 렌더링이 실패합니다.

v1.6.0 릴리스 검증은 로컬 single 노드에서만 했으며, Kakao 경로는 이번 릴리스에서 실행하지 않았습니다.

## 4. 접속

```bash
scripts/cloud/setup-hosts-kakao.sh --apply   # *.kakao.narwhal.internal을 /etc/hosts에 등록
scripts/cloud/set-config-kakao.sh            # cert (기본) → 컨텍스트 narwhal-kakao
scripts/cloud/set-config-kakao.sh token      # narwhal-kakao-token
scripts/cloud/set-config-kakao.sh oidc       # narwhal-kakao-oidc (kubelogin, /etc/hosts 필요)
PROVIDER=kakao scripts/test/show-credentials.sh --context narwhal-kakao
```

- 웹 UI 이름에는 공개 DNS가 없어 `/etc/hosts`로 LB 공인 IP를 붙입니다. 기본은 master LB(`INGRESS_LB=master`)이고, `INGRESS_LB=worker`로 워커 LB를 쓸 수 있습니다.
- API 서버 인증서에는 LB 공인 IP가 없으므로 `set-config-kakao.sh`는 master-1로 SSH 터널(기본 로컬 6443, `PORT`로 변경)을 열고 `127.0.0.1`로 접속하는 컨텍스트를 만듭니다.
- 노드 안에서는 `sudo -E env KUBECONFIG=/home/vagrant/.kube/config-local kubectl get nodes`처럼 `KUBECONFIG`를 명시합니다.

## 5. 폐쇄망 검증과 삭제

- `scripts/test/airgap-isolate-kakao.sh`는 테스트용으로 Kakao 노드의 인터넷 경로를 iptables로 끊습니다. squid를 멈추는 것만으로는 VPC 자체 egress가 남기 때문입니다. 결과는 `scripts/test/verify-isolation.sh kakao`로 확인합니다.
- `csp/kakao-cloud/terraform/destroy-all.sh`는 state의 모든 리소스를 지웁니다. 공인 IP와 NFS 볼륨의 `prevent_destroy` 보호 6개를 풀었다가 종료 시 trap으로 복원합니다. VM 디스크, bastion 레지스트리, SeaweedFS에 있는 Velero·CNPG 백업, NFS PVC 데이터까지 모두 사라지므로 되돌릴 수 없습니다. 추가 인자(예: `-auto-approve`)는 `tofu destroy`에 전달됩니다.
