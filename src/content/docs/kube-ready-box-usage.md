---
title: "사용법"
description: "Kube-Ready-Box를 활용한 Vagrantfile 작성, Provider 설정 및 K8s 설치 가이드"
project: "Kube-Ready-Box"
order: 302
lastModified: 2026-12-21
---

# 사용법

> 기준 버전: Kube-Ready-Box v0.3.9 (2026-12-19 릴리스) · 2026-12-21 확인

## Vagrantfile 설정 및 활용

Kube-Ready-Box는 단일 노드는 물론, 멀티 노드 Kubernetes 클러스터 구성에 적합하도록 설계되었습니다. 모든 예제에는 `config.vm.box_url`(GitHub Pages 카탈로그)이 필요합니다. 멀티 노드 예시는 [Vagrantfile 가이드](/oss/kube-ready-box/getting-started)를 참고하세요.

### 단일 노드 구성 예시

호스트 아키텍처에 맞는 provider를 골라야 합니다. 배포 박스는 Apple Silicon(arm64)용 `vmware_desktop`과 Intel/AMD(amd64)용 `virtualbox`입니다.

```ruby
Vagrant.configure("2") do |config|
  # 사용할 OS 및 파일시스템 변형 선택 (예: 24.04 ext4)
  config.vm.box = "dasomel/ubuntu-24.04-ext4"
  config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"

  host_arch = `uname -m`.strip

  if host_arch == "arm64" || host_arch == "aarch64"
    config.vm.provider "vmware_desktop" do |v|
      v.vmx["memsize"] = "4096"
      v.vmx["numvcpus"] = "2"
    end
  else
    config.vm.provider "virtualbox" do |vb|
      vb.memory = 4096
      vb.cpus = 2
      # 네트워크 성능 향상을 위한 virtio 설정
      vb.customize ["modifyvm", :id, "--nictype1", "virtio"]
    end
  end

  config.vm.hostname = "k8s-node"
  config.vm.network "private_network", ip: "192.168.56.10"
end
```

### 기본 명령어

- `vagrant up` (Intel/AMD: `vagrant up --provider virtualbox`): Box 다운로드 및 VM 구동
- `vagrant ssh`: 가상 머신 접속
- `vagrant halt`: VM 중지
- `vagrant destroy -f`: VM 강제 삭제
- `vagrant box outdated` / `vagrant box update`: 카탈로그 기준 새 버전 확인 및 갱신

## Provider별 설정 팁

### VirtualBox
Intel/AMD 호스트에서 쓰는 provider이며 Ubuntu 박스만 amd64로 배포됩니다. 네트워크 인터페이스 타입을 `virtio`로 바꾸고, 필요하면 nested virtualization을 켭니다.
- `vb.customize ["modifyvm", :id, "--nictype1", "virtio"]`
- `vb.customize ["modifyvm", :id, "--nested-hw-virt", "on"]`

VirtualBox arm64 박스는 배포하지 않습니다(빌드 호스트에서 VirtualBox SSH를 검증할 수 없음). 소스에서 직접 arm64 VirtualBox 박스를 빌드할 때는 VirtualBox 7.1 이상이 필요합니다.

### VMware Fusion
Apple Silicon(arm64)에서 쓰는 provider입니다. Ubuntu와 Rocky arm64 박스가 `vmware_desktop`으로 배포됩니다. nested virtualization은 `v.vmx["vhv.enable"] = "TRUE"`로 켭니다.

## K8s 설치 (Post-Install)

Kube-Ready-Box는 Kubernetes 패키지와 container runtime을 포함하지 않으므로 원하는 버전을 직접 설치합니다. 아래 버전 값은 예시입니다.

### 1. cgroup 드라이버 설정 (필수)
Ubuntu 26.04는 cgroup v1이 제거된 v2 전용 환경입니다(systemd 259, containerd 2.2 / runc 1.4). containerd와 kubelet의 cgroup 드라이버를 `systemd`로 맞춰야 합니다.

```bash
# containerd 설치 및 SystemdCgroup 활성화
sudo apt-get update && sudo apt-get install -y containerd
sudo mkdir -p /etc/containerd
containerd config default | sudo tee /etc/containerd/config.toml
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
sudo systemctl restart containerd && sudo systemctl enable containerd
```

설치 후 `sudo containerd config dump | grep -i SystemdCgroup`로 실제 값을 확인할 수 있고, 박스의 `k8s-node-preflight`도 `containerd_systemdcgroup` 항목으로 이를 점검합니다.

### 2. Kubelet 및 컨트롤 플레인 설치

```bash
# 원하는 Kubernetes 버전 설정
K8S_VERSION="v1.37"   # 또는 v1.36, v1.35 등 지원 중인 마이너
curl -fsSL "https://pkgs.k8s.io/core:/stable:/${K8S_VERSION}/deb/Release.key" | \
  sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/${K8S_VERSION}/deb/ /" | \
  sudo tee /etc/apt/sources.list.d/kubernetes.list

sudo apt-get update && sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl

# 클러스터 초기화 (Master Node)
sudo kubeadm init --apiserver-advertise-address=192.168.56.10 --pod-network-cidr=10.244.0.0/16
```

설정 파일로 초기화할 때는 `kubeadm.k8s.io/v1beta4`를 씁니다. kubeadm v1.37에는 `v1beta3`이 없습니다. kubelet 리소스 예약까지 넣은 전체 예시는 저장소의 [K8s 설치 후 권장 설정](https://github.com/dasomel/kube-ready-box/blob/main/docs/k8s-post-install.md)에 있습니다.

```bash
cat <<EOF > kubeadm-config.yaml
apiVersion: kubeadm.k8s.io/v1beta4
kind: ClusterConfiguration
kubernetesVersion: "v1.37.4"
networking:
  podSubnet: "10.244.0.0/16"
EOF
sudo kubeadm init --config kubeadm-config.yaml
```

`crictl`(cri-tools)도 박스에 없습니다. Kubernetes 마이너 버전과 맞는 버전을 직접 설치합니다(v1.37이면 `v1.37.0`).

```bash
VERSION="v1.37.0"
ARCH=$(dpkg --print-architecture)   # amd64 / arm64
curl -LO "https://github.com/kubernetes-sigs/cri-tools/releases/download/${VERSION}/crictl-${VERSION}-linux-${ARCH}.tar.gz"
sudo tar zxvf "crictl-${VERSION}-linux-${ARCH}.tar.gz" -C /usr/local/bin
```

### 3. CNI 적용
초기화 완료 후 사용할 CNI 플러그인을 설치합니다. (eBPF 기반의 Cilium이나 간단한 설정의 Flannel 등을 활용할 수 있습니다. 박스는 `/sys/fs/bpf`를 영구 마운트해 둡니다.)

```bash
# Flannel 적용 예시
kubectl apply -f https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

### Ubuntu 26.04 AppArmor 주의
Ubuntu 26.04의 apparmor 패키지는 `kernel.apparmor_restrict_unprivileged_unconfined`를 켜는데, 이 상태에서는 runc 컨테이너 라벨이 `//&unconfined`로 쌓여 같은 컨테이너 안 프로세스 간 signal이 거부됩니다(예: PostgreSQL checkpoint 실패). Ubuntu 박스 0.3.6부터는 커널에 이 설정이 있으면 `/etc/sysctl.d/20-apparmor.conf`로 0을 지정해 두므로 따로 할 일이 없습니다. 0.3.5 이하 박스로 만든 노드는 같은 파일을 넣고 재부팅해야 합니다.

## 문제 해결 팁

- **Box 다운로드/캐시 문제**: `vagrant box remove dasomel/ubuntu-24.04-ext4 --all` 후 `~/.vagrant.d/boxes/dasomel-VAGRANTSLASH-ubuntu-24.04-ext4`를 지우고 `vagrant box add <카탈로그 URL>`로 다시 받습니다.
- **새 버전이 안 잡힘**: Vagrant Cloud 시절 1.1.0이 남아 있으면 0.3.x보다 높게 취급됩니다. `vagrant box remove dasomel/<box> --box-version 1.1.0`을 실행하세요.
- **네트워크 연결 안됨**: VM 내부에서 `ip addr`로 `192.168.56.x` 대역이 할당됐는지 확인합니다. 박스 네트워크는 `en*` 인터페이스의 DHCPv4입니다. 과거 빌드 중 IP가 바뀌어 SSH가 끊기던 문제는 netplan `dhcp-identifier: mac` 고정이 아니라 빌드 전용 lease-bridge 서비스로 처리하며, 이 서비스는 배포 박스에 남지 않습니다.
