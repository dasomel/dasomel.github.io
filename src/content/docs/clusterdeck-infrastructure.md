---
title: ClusterDeck 인프라와 로컬 VM
description: Colima·VirtualBox·VMware Fusion·Vagrant VM 인벤토리 관찰, Set up cluster, Colima/Lima 수명주기, Vagrant VM 시작과 삭제.
project: ClusterDeck
path: clusterdeck/infrastructure
order: 1453
lastModified: 2026-12-27
---

# ClusterDeck 인프라와 로컬 VM

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

v0.5.0에서 별도 저장소였던 InfraDeck이 ClusterDeck에 흡수되었습니다(ADR-0008). Infrastructure 화면(`⌘2`)은 Mac 위의 로컬 VM을 provider별로 관찰하고, 관찰한 환경에서 바로 Profile을 만들 수 있게 합니다. 독립 `infradeck` CLI는 공개 Rust 라이브러리 API를 넓히지 않으려고 만들지 않았습니다.

## Provider별 관찰 범위

탐색 명령은 읽기 전용이며 `run_bounded`(10초 timeout, 스트림별 2 MiB, shell 미사용)로 실행됩니다. 설치된 provider만 사용하면 됩니다.

| Provider | 탐색 소스 | 수집 정보 | 제약 |
|---|---|---|---|
| Colima | `colima list --json` | profile, 상태, CPU·RAM·디스크 용량, 데이터 디스크 사용량, 생성 시각, 주소 | Kubernetes 상태는 아래 공통 감지 사용 |
| VirtualBox | `VBoxManage list vms`, `showvminfo`, `showmediuminfo`, `guestproperty` | 등록 VM, UUID, 상태, CPU·RAM, 디스크 용량·사용량, 생성 시각, 실행 중 guest IP | guest가 IP를 보고할 때만 IP 표시 |
| VMware Fusion | 번들 `vmrun -T fusion list`, VMX 파일 | 실행 중 VM, CPU·RAM, VMDK 용량·사용량, 생성 시각, `getGuestIPAddress` | 정지된 standalone VM은 목록에 없음, IP는 VMware Tools 필요 |
| Vagrant | `vagrant global-status`, `.vagrant/.../id`, `vagrant ssh-config` | 프로젝트, 상태, orchestrator/runtime 관계, VMware면 VMX·디스크 정보 | 프로젝트나 `.vagrant`가 사라진 항목은 `stale` |

화면 상단에는 provider 상태(available / not-installed / error)와 실행 중 VM이 할당받은 CPU·메모리·디스크를 호스트 용량과 비교한 합계가 표시됩니다. 이름·환경·IP로 필터할 수 있습니다.

## 식별과 주소 규칙

- **정확한 id로만 병합**: runtime(VirtualBox·VMware)과 orchestrator(Vagrant) 관찰은 `runtime:runtime_id`가 정확히 같을 때만 합칩니다. 이름이 같다는 이유로 합치지 않습니다.
- **Vagrant 상태 보정**: `global-status` 캐시를 실제 provider 상태와 대조해, 실제로 멈춘 항목은 `stopped`, `.vagrant` 메타데이터가 사라진 항목은 `stale`로 표시합니다.
- **VMware Vagrant 주소**: 고정 IP → SSH로 조회한 private IP → ssh-config 주소 순으로 고릅니다. `deprecated`·`/32` 주소 같은 floating VIP(kube-vip, keepalived)는 무시합니다(v0.8.1). 다른 provider는 기존 순서를 유지합니다.
- **Colima 안의 k3s**: Colima 자체 Kubernetes를 끈 guest에 k3s를 설치한 경우에도 guest의 `/etc/rancher/k3s/k3s.yaml`을 찾아 kubeconfig 소스로 잡습니다(v0.8.1).

## Kubernetes 감지

인벤토리의 감지는 credential을 읽지 않고 증거만으로 판단합니다. 로컬 kubeconfig의 server 호스트와 비교하고, kubeconfig와 일치하지 않는 실행 중 VM에 IP가 있으면 6443 포트로 500 ms TCP probe를 보냅니다. 결과는 `kubeconfig server`, `API server reachable (6443)`, `not detected`이며, IP가 없거나 실행 중이 아니어서 probe하지 않은 VM은 `unknown`입니다.

별도로 Profile을 위한 감지(편집기의 **Detect local VM**, Set up cluster)는 v1.0.1부터 key 인증 SSH로 실행 중 guest에 kubeconfig 파일이 있는지만 확인합니다. Lima·Vagrant는 k3s·RKE2·kubeadm·k0s를, Colima는 k3s를 봅니다(Set up cluster의 Colima는 k3s 경로를 그대로 씀). 감지 명령에는 시간 제한이 있습니다.

## Set up cluster

Vagrant·Colima 환경 그룹에는 **Set up cluster** 버튼이 붙습니다. 누르면 Profile을 즉시 저장하고 선택합니다(편집기 prefill만 하던 ADR-0005 D1을 이 흐름에 한해 대체).

- Profile id는 결정적입니다. Vagrant는 `vagrant-<basename slug>-<프로젝트 경로 sha256 6자리>`, Colima는 `colima-<name slug>`. 이름은 `<name> (<Provider>)` 형식입니다(v0.8.0).
- Vagrant의 control plane은 kubeconfig 파일이 발견된 머신을 고르고(여럿이면 `master`·`control`·`cp` 같은 이름 우선), 발견되지 않으면 이름 규칙, 그다음 첫 host입니다.
- Vagrant Profile에는 프로젝트 디렉터리가 `local_runtime`으로 기록되어 Connect 때 SSH endpoint를 다시 확인합니다. 같은 환경에 이미 바인딩된 Profile이 하나 있으면(다른 id여도) 설정을 유지하며 갱신합니다.
- 같은 id의 Profile이 있으면 `hosts[].address`와 `port`만 갱신하고 빠진 host를 추가합니다. 사용자 설정, 신뢰 CA, kubeconfig 정의는 그대로 둡니다.
- 다른 id의 Profile이 같은 IP·포트를 이미 쓰고 있으면 덮어쓰지 않고 오류를 냅니다.
- 예전 감지 흐름으로 만든 `vagrant-<project>` Profile은 host 이름이 정확히 같고 모든 host 키가 그 프로젝트의 `.vagrant/machines/` 안에 있을 때만 제자리에서 갱신합니다.

## Local Runtime 패널

Infrastructure 화면의 Local Runtime 패널은 Colima·Lima·Vagrant 인스턴스를 보여주고, Colima/Lima에만 다음 동작을 제공합니다(ADR-0007).

- Start / Stop / Restart (인스턴스별 잠금으로 동시 실행 거부, Stop·Restart는 확인 모달)
- VM shell 열기
- 인스턴스의 Docker/kube context로 범위를 좁힌 host shell 열기 — 전역 `docker context use`나 `kubectl config use-context`를 실행하지 않음
- 런타임 정보를 텍스트로 복사(이 동작은 Vagrant 인스턴스에도 있음)

모든 동작 전에 인스턴스 이름을 새 탐색 결과와 다시 대조하므로, UI에서 온 임의의 이름이 CLI argv에 닿지 않습니다. Colima/Lima VM이 재시작으로 SSH 포트가 바뀌면 저장된 host와 `~/.clusterdeck/ssh/<id>.conf`를 함께 갱신하고, VM이 꺼져 있으면 Connect·Test·SSH 세션이 바로 "start it first" 오류로 끝납니다(v0.8.3).

## 중지된 Vagrant VM 시작 (v1.0.1)

Vagrant 프로젝트에 바인딩된 Profile은 Connection Doctor의 **Start VM**으로 확인 후 `vagrant up`(머신 이름 없이, `VAGRANT_CWD=<프로젝트 디렉터리>`)을 실행할 수 있습니다. 프로젝트의 autostart 머신을 모두 시작하고 `Vagrantfile`(provisioner 포함)을 평가하며 몇 분 걸릴 수 있습니다(상한 10분, 초과하면 프로세스를 종료해 일부만 프로비저닝될 수 있음). Local Runtime 패널에는 Vagrant의 Start/Stop/Restart·shell이 없습니다([ADR-0012](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/adr/0012-local-runtime-delete.md)).

## 삭제 (v0.9.0)

삭제는 되돌릴 수 없으므로 ADR-0012가 대상 식별과 확인 절차를 엄격하게 정합니다.

| 위치 | 대상 | 실행 |
|---|---|---|
| Local Runtime 패널 | Colima / Lima 인스턴스 | `colima delete --force --profile <name>` (`--data` 생략으로 데이터 디스크 보존), `limactl delete --force <name>` |
| 인벤토리 행 | Colima profile, Vagrant machine (실행·정지 무관) | Vagrant는 `VAGRANT_CWD=<프로젝트 디렉터리>`로 `vagrant destroy -f <machine name>` |
| 환경 그룹 | 한 environment 그룹의 모든 머신 | 각 머신을 파괴 직전에 다시 확인하고, 첫 불일치에서 중단 |

- 두 단계 확인: 결과를 설명한 뒤, 정확한 이름을 입력해야 삭제합니다. 대화상자는 실제 대상 목록을 보여주고, 확인 전 상태가 바뀌면 아무것도 지우지 않습니다.
- Vagrant는 id 접두사 매칭으로 엉뚱한 VM을 지우는 문제를 피하려고 id가 아닌 (프로젝트 디렉터리, 머신 이름)으로 식별합니다. 로컬 `.vagrant` identity가 확인한 계획과 일치하고, 이름이 다른 Vagrant id의 접두사가 아닐 때만 실행하며, Vagrant 환경 변수를 고정한 채 실행합니다.
- 오래된 Vagrant 항목 제거는 `vagrant global-status --prune`을 쓰는데 이는 모든 stale 캐시 항목을 지우므로, 대화상자가 지워질 항목을 전부 보여줍니다.
- 삭제와 Start/Stop/Restart는 같은 잠금을 공유해 서로 배제됩니다.

## Demo 모드

호스트 CLI를 전혀 실행하지 않는 합성 인벤토리(Vagrant/VMware 3노드 클러스터)로 앱을 살펴볼 수 있습니다. Demo 데이터에서는 Set up cluster가 비활성("nothing to connect")이며 로컬 상태를 바꾸지 않습니다.

## 아직 없는 것

`docs/ROADMAP-infrastructure.md` 기준으로 정지된 standalone VMware Fusion VM 관찰, 필드별 출처·신선도 기록, 버전 관리되는 credential 없는 manifest import는 구현되지 않았습니다. VirtualBox·VMware Fusion VM은 관찰만 하고 수명주기 조작은 하지 않습니다.
