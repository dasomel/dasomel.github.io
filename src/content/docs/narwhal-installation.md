---
title: 설치 & 구성
description: 로컬 Vagrant 설치 요구 사항, up.sh 동작, 환경 변수, Phase 1·2 프로비저닝 순서, 서비스 접속과 kubeconfig 설정.
project: Narwhal
path: narwhal/installation
order: 1109
lastModified: 2026-12-21
---

# 설치 & 구성

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

이 페이지는 로컬(Vagrant) 클러스터를 설치하고 접속하는 데 필요한 명령과 설정 키를 정리합니다. Kakao Cloud 설치는 [Kakao Cloud 배포](/oss/narwhal/kakao-cloud)를, 폐쇄망 번들은 [Day-2 운영 & 재해복구](/oss/narwhal/operations)를 참고하세요.

## 1. 요구 사항

| 항목 | 내용 |
|---|---|
| Vagrant | 2.4 이상 |
| 하이퍼바이저 | Apple Silicon(arm64)의 VMware Fusion + `vagrant-vmware-desktop` 플러그인 (검증된 유일한 로컬 경로) |
| 베이스 box | `dasomel/ubuntu-26.04-xfs` 0.3.1 |
| 호스트 RAM | HA 48GB 이상 (VM 합계 42GB, 18 vCPU), single 기본 24GB / 10 vCPU |
| 디스크 | VM당 30GB 이상 권장. master-1에는 NFS용 전용 디스크(sparse, 기본 200GB 상한)가 붙습니다 |
| 노드 OS | Ubuntu 24.04 또는 26.04만 지원. 다른 OS는 apt 기반 노드 스크립트가 노드를 바꾸기 전에 멈춥니다 |

Vagrantfile에는 VirtualBox 블록도 남아 있지만 저장소가 실행 검증한 경로는 아닙니다. VirtualBox에서 디스크를 키우려면 `vagrant-disksize` 플러그인이 필요합니다.

## 2. 빠른 시작

```bash
git clone https://github.com/dasomel/narwhal.git && cd narwhal

# 호스트 아키텍처용 바이너리·차트 번들을 한 번 만들어 둠 (Intel이면 amd64 / linux/amd64)
AIRGAP_ARCH=arm64 scripts/airgap/07-save-binaries.sh
AIRGAP_ARCH=linux/arm64 scripts/airgap/03-save-helm-charts.sh

./scripts/up.sh                                   # HA 3+3 (기본)
NARWHAL_TOPOLOGY=single ./scripts/up.sh           # single 1노드

vagrant ssh master-1 -c "kubectl get nodes"
vagrant destroy -f
```

### `scripts/up.sh`가 하는 일

`vagrant up`을 그대로 부르는 대신 VM 단위로 상태를 보고 재시도하는 래퍼입니다.

- 만들지 않았거나 Ready가 아닌 VM이 하나라도 있으면 먼저 `scripts/airgap/check-bundle.sh`로 호스트의 번들에 필요한 차트·매니페스트·바이너리가 있는지 확인합니다. 모든 노드가 Ready면 이 검사를 건너뜁니다.
- `not created` VM은 `vagrant up <vm>`, 실행 중이지만 Ready 노드가 아닌 VM은 `vagrant provision <vm>`, Ready 노드는 건너뜁니다. 프로비저닝 스크립트가 멱등이라 재실행으로 수렴합니다.
- VMware NAT DHCP가 두 VM에 같은 주소를 주면 `vagrant ssh`가 엉뚱한 VM에 붙으므로, 중복 NAT 주소를 감지해 한 VM을 `vagrant reload --no-provision`합니다. master-1 확인은 host-only 주소(`192.168.56.10`)로 합니다.
- 중단된 `dpkg`(`/var/lib/dpkg/updates`가 비어 있지 않음)를 발견하면 `dpkg --configure -a`를 먼저 실행합니다.
- Ready만으로는 Phase 1이 끝났다고 보지 않습니다(v1.6.0). 모든 노드에 Phase 1 완료 마커 `/var/lib/narwhal/phase1-complete`가 있어야 Phase 2로 넘어갑니다. SSH는 응답하는데 마커가 없는 Ready 노드는 같은 `MAX_ATTEMPTS` 루프 안에서 다시 프로비저닝하고, SSH가 닿지 않는 노드는 건드리지 않은 채 Phase 2만 막습니다. 끝까지 마커가 없으면 해당 노드와 마커 경로를 출력하고 종료 코드 1로 끝납니다. 이 변경 전에 만든 클러스터에는 마커가 없으므로 첫 `up.sh`가 모든 노드에서 Phase 1을 다시 실행합니다.
- 모든 노드가 Ready이고 Phase 1 마커가 있으면 Phase 2(`phase2-platform` 프로비저너)를 직접 실행합니다. Phase 2가 끝까지 통과해야 master-1에 `/var/lib/narwhal/phase2-complete` 마커가 생기고, 마커가 없으면 다시 시도합니다.
- macOS에서는 시작 전에 두 가지를 경고합니다. 호스트 잠자기가 켜져 있고 `caffeinate`가 없으면 메시 인증서 만료 위험을 알리고, 로컬 네트워크 개인정보 보호가 터미널 앱의 VM 접근을 막으면 설정 위치를 안내하고 종료(코드 2)합니다.
- `scripts/ops/check-vm-disk.sh`로 VM 디스크 증가와 호스트 여유 공간을 경고만 합니다.

| `up.sh` 환경 변수 | 기본값 | 의미 |
|---|---|---|
| `PROVIDER` | `vmware_desktop` | Vagrant 프로바이더 |
| `MAX_ATTEMPTS` | `6` | 노드 Ready까지의 전체 시도 횟수 |
| `SETTLE_DELAY` | `90` | 시도 사이 대기(초) |
| `EXPECTED_NODES` | HA 6 / single 1 | Ready로 기대하는 노드 수 |
| `PHASE2_MAX_ATTEMPTS` | `5` | Phase 2 프로비저닝 재시도 횟수 |
| `HOST_IF_IP`, `MASTER_IP_BASE`, `MASTER1_IP` | `192.168.56.1`, `192.168.56.1`, `192.168.56.10` | host-only 네트워크 주소 |

## 3. 구성 키

### 도메인 (`configs/cluster.env`)

`BASE_DOMAIN=local.narwhal.internal`이 기본 도메인의 단일 원천입니다. Vagrantfile이 이 파일을 읽어 모든 프로비저너에 `DOMAIN`으로 넘기고, GitOps 차트의 `baseDomain`도 같은 값을 씁니다. 바꿀 때는 `.internal`, `.test`, `.lan` 같은 비공개 TLD를 쓰라고 파일에 적혀 있습니다.

### Vagrantfile 환경 변수

| 변수 | 기본값 | 의미 |
|---|---|---|
| `NARWHAL_TOPOLOGY` | `ha` | `ha` 또는 `single`. 만든 토폴로지는 `.vagrant/narwhal-topology`에 기록되고, 다른 값을 요청하면 거부합니다 |
| `NARWHAL_WORKER_CPUS` | `4` | 워커 vCPU (양의 정수) |
| `NARWHAL_SINGLE_CPUS` | `10` | single VM vCPU |
| `NARWHAL_SINGLE_MEMORY_MB` | `24576` | single VM 메모리(MB) |
| `NARWHAL_NFS_DISK_GB` | `200` | master-1 NFS 전용 디스크 크기(GB, 생성 시에만 적용). `0`이면 만들지 않음 |
| `NARWHAL_NFS_DISK_ALLOW_DELETE` | 없음 | 이미 디스크가 있는 master-1에 `NARWHAL_NFS_DISK_GB=0`을 쓰려면 `yes-delete-the-nfs-disk`가 필요 |
| `NARWHAL_ALLOW_UNSUPPORTED_OS` | 없음 | `1`이면 Ubuntu 24.04·26.04가 아닌 노드 OS에서도 경고만 내고 진행(노드로 전달, 지원 대상 아님) |
| `AIRGAP` | `0` | `1`이면 번들에서 설치(APT `file://`, 차트 tarball, 미러 레지스트리) |
| `AIRGAP_ARCH_SUFFIX` | `arm64` | 마운트할 번들 아키텍처 |
| `AIRGAP_REGISTRY` | `192.168.56.1:5001` | 게스트가 닿는 미러 레지스트리. macOS AirPlay 수신기가 5000을 쓰기 때문에 5001입니다 |

고정값으로는 Kubernetes `1.38`(패치 `1.38.0`), Pod CIDR `10.244.0.0/16`, Service CIDR `10.96.0.0/12`, API VIP `192.168.56.100`(인터페이스 `eth1`), NFS export `/srv/nfs/k8s`, master 2 vCPU / 6GB, 워커 8GB가 있습니다.

## 4. 프로비저닝 순서

**Phase 1**은 Vagrant 프로비저너로 실행됩니다.

- 모든 노드: `07-phase1-marker clear` → `01-prerequisites` → `02-containerd` → `03-k8s-install` → `06-boot-heal-install`(재부팅 자동 복구 유닛)
- master-1: `00-kube-vip` → `01-nfs-server` → `02-init-cluster` → `03-cni-install` → `04-addons` → `05-nfs-quota-agent` → `07-phase1-marker set`
- master-2·3: `00-kube-vip` → `02-join-control-plane` → `10-dnsmasq` → `07-phase1-marker set`
- 워커: `02-join-worker`(VIP로 join) → `10-worker-dns` → `07-phase1-marker set`

Vagrant는 처음 실패한 프로비저너에서 멈추므로 마커는 그 사이 단계가 모두 성공했을 때만 생깁니다. 이전에는 `03-cni-install`의 `cilium status --wait`가 콜드 이미지 pull로 시간 초과되면 `04-addons`가 건너뛰어진 채(`nfs-csi` StorageClass 없음) Phase 2가 시작될 수 있었습니다. 지금은 이 대기를 120초씩 최대 5번 재시도하고(약 11분), 그래도 안 되면 실패로 끝냅니다.

**Phase 2**는 `06-phase2-start.sh`가 Cilium 상태를 확인하고, HA에서는 master에 `control-plane:NoSchedule` taint를 다시 건 뒤(single은 taint를 지우고 LB 제외 라벨도 제거) 다음 순서로 실행합니다.

`07-cnpg` → `08-1-networking` → `08-2-monitoring` → `08-3-security` → `08-4-storage` → `08-5-registry` → `08-6-tls-routes` → `09-istio-ambient` → `10-dnsmasq` → `11-keycloak` → `11-1-keycloak-admin` → `11-2-keycloak-config` → `11-3-keycloak-clients` → `11-4-keycloak-apiserver` → `12-gitea` → `13-argocd` → `13-2-narwhal-portal-bindings` → `14-gitops-bootstrap` → `15-narwhal-portal`

이 중 `07-cnpg`, `08-1-networking`, `11-keycloak`, `11-1`~`11-4`, `12-gitea`, `13-2-narwhal-portal-bindings`, `14-gitops-bootstrap`은 **critical**이라 실패하면 Phase 2가 멈춥니다. 나머지는 경고만 남기고 계속합니다. `13-2`의 종료 코드 3(Secret은 적용됐고 `ARGOCD_TOKEN`만 없음)은 허용합니다. 고친 뒤에는 Phase 2만 다시 실행합니다.

```bash
vagrant provision master-1 --provision-with phase2-platform
```

### 새 설치 리허설 결과 (2026-12-21)

v1.6.0 릴리스 전에 일회용 single-node VM(`NARWHAL_TOPOLOGY=single`, NFS 데이터 디스크 60GB)에서 `scripts/up.sh`로 새로 설치했습니다. Phase 1은 13분, Phase 2는 첫 시도에 끝났고 전체가 한 시간 안에 끝났습니다. 결과는 노드 v1.38.0 Ready, Cilium v1.20.5, Argo CD 애플리케이션 62/62 Synced/Healthy, Portal 1.2.0 `/api/health/ready` 200, `verify-cluster.sh` 133 PASS / 0 FAIL / 3 WARN, `test-sso.sh` 144 PASS / 0 FAIL, `verify-backup.sh` 16 PASS / 1 FAIL / 4 WARN입니다. HA(3+3)와 폐쇄망 설치는 이번 릴리스에서 실행하지 않았습니다.

### 새 설치 뒤 운영자가 할 일

- **Trivy DB**: Harbor에 Trivy DB가 복사되기 전까지 `trivy-server`가 CrashLoopBackOff에 있고 `verify-cluster.sh`가 FAIL 2개를 보고합니다. `trivy-db-refresh` CronJob(`17 */6 * * *`)이 첫 실행에서 복사하지만 설치 뒤 최대 6시간이 걸릴 수 있으므로 바로 실행하려면 아래 명령을 쓰고, 끝나면 `trivy-server`를 재시작합니다.
- **OpenBao 스냅샷 수신자**: `verify-backup.sh`의 FAIL 1개는 클러스터마다 따로 활성화하는 OpenBao 스냅샷 수신자입니다. 절차는 저장소의 `docs/runbooks/openbao-snapshot-backup.md`에 있습니다.
- **번들을 그 자리에서 다시 만든 경우**: 오래된 차트 `.tgz`가 지워지지 않고 `scripts/common/lib-charts.sh`의 `chart()`가 glob 순서상 첫 파일(보통 가장 오래된 버전)을 고릅니다. 설치 전에 이전 버전 차트를 지웁니다. 재사용한 번들로 시작한 리허설이 이 때문에 Phase 1에서 실패한 적이 있습니다.

```bash
kubectl create job --from=cronjob/trivy-db-refresh <name> -n security-system
```

## 5. Vagrant 명령

```bash
vagrant up master-1            # 특정 노드만 시작
vagrant ssh master-1           # SSH 접속
vagrant provision master-1     # 재프로비저닝
vagrant halt                   # 중지
vagrant destroy -f             # 삭제
```

## 6. 서비스 접속

클라이언트 DNS를 `192.168.56.10`(master dnsmasq)으로 지정하거나 `/etc/hosts`에 `192.168.56.200`을 넣으면 아래 주소로 접속합니다. 인증서는 cert-manager 자체 서명 CA라 브라우저 경고가 뜹니다.

| 호스트 (`*.local.narwhal.internal`) | 서비스 | 인증 |
|---|---|---|
| `portal` | Narwhal Portal | Keycloak SSO |
| `argocd` | Argo CD | Keycloak SSO 또는 `admin` |
| `grafana` | Grafana | Keycloak SSO 또는 생성된 로컬 관리자 |
| `gitea` | Gitea | Keycloak SSO 또는 `gitea-admin` |
| `harbor` | Harbor | Keycloak SSO 또는 `admin` |
| `keycloak` | Keycloak | `platform-admin` (`iam/keycloak-admin`) |
| `headlamp` | Headlamp | Keycloak SSO |
| `dashboard` | Kubernetes Dashboard | Keycloak PKCE로 받은 토큰 교환 |
| `openbao` | OpenBao | Keycloak OIDC 또는 root 토큰 |
| `velero-ui` | Velero UI | Keycloak SSO, `cluster-admin` 그룹 |
| `hubble`, `prometheus`, `alertmanager`, `nfs-quota` | Hubble UI, Prometheus, Alertmanager, nfs-quota-agent UI | 게이트웨이 OIDC + `cluster-admin` 그룹 검사(그 외 403) |

비밀번호는 클러스터가 생성하므로 문서에 적지 않습니다. 한곳에서 확인하려면 `show-credentials.sh`를 씁니다.

```bash
vagrant ssh master-1 -c "bash /home/vagrant/scripts/test/show-credentials.sh"
```

Keycloak, Argo CD, Gitea, Harbor, Grafana, OpenBao, APISIX Admin API, CNPG, OIDC 클라이언트 Secret, 노드 SSH 정보를 섹션별로 출력합니다. v1.5.0부터는 Secret을 읽기 전에 ClusterIssuer `narwhal-ca-issuer`로 Narwhal 클러스터인지 확인하고 아니면 거부합니다. `--context`(또는 `--context=`)와 `--provider`(`vagrant`/`kakao`)를 받습니다.

기본 Keycloak 사용자는 `admin`(cluster-admin), `dev`(developer), `view`(viewer), `guest`(guest)이며 비밀번호는 `iam/keycloak-user-passwords` Secret의 같은 이름 키에 있습니다.

## 7. kubeconfig 설정 (`scripts/common/set-config.sh`)

호스트에서 실행하면 master-1의 admin kubeconfig를 읽어 API VIP(`https://192.168.56.100:6443`)를 가리키는 컨텍스트를 만듭니다.

| 인자 | 컨텍스트 | 인증 |
|---|---|---|
| `cert` (기본) | `narwhal` | kubeadm admin 인증서 |
| `oidc` | `narwhal-oidc` | `kubectl oidc-login`(kubelogin) exec 플러그인, issuer `https://keycloak.<도메인>/realms/narwhal`, client `kubernetes` |
| `token` | `narwhal-token` | `kube-system/admin-user` ServiceAccount(cluster-admin 바인딩) 토큰, 유효 8760시간 |

`CLUSTER_NAME`, `MASTER_IP`, `VIP_ADDRESS`, `DOMAIN`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `SA_NAME`, `SA_NAMESPACE`로 값을 바꿀 수 있습니다. 마스터에 닿지 못하면 컨텍스트를 쓰지 않고 실패합니다.

```bash
./scripts/common/set-config.sh oidc
kubectl config use-context narwhal-oidc
```
