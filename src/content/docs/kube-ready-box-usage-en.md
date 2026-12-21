---
title: "Usage"
description: "Vagrantfile configuration, provider selection, and K8s post-installation guide for Kube-Ready-Box"
project: "Kube-Ready-Box"
order: 302
lastModified: 2026-12-21
---

# Usage

> Based on Kube-Ready-Box v0.3.9 (released 2026-12-19) · checked 2026-12-21

## Vagrantfile Configuration and Usage

Kube-Ready-Box is designed for both single-node and multi-node Kubernetes cluster environments. Every example needs `config.vm.box_url` (the GitHub Pages catalog). For a multi-node example see the [Vagrantfile Guide](/oss/en/kube-ready-box/getting-started).

### Single Node Example

Pick the provider that matches the host architecture. The published boxes are `vmware_desktop` for Apple Silicon (arm64) and `virtualbox` for Intel/AMD (amd64).

```ruby
Vagrant.configure("2") do |config|
  # Select OS and filesystem variant (e.g., 24.04 ext4)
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
      # Apply virtio for better network performance
      vb.customize ["modifyvm", :id, "--nictype1", "virtio"]
    end
  end

  config.vm.hostname = "k8s-node"
  config.vm.network "private_network", ip: "192.168.56.10"
end
```

### Basic Commands

- `vagrant up` (Intel/AMD: `vagrant up --provider virtualbox`): download the box and boot the VM
- `vagrant ssh`: connect to the VM
- `vagrant halt`: stop the VM
- `vagrant destroy -f`: force delete the VM
- `vagrant box outdated` / `vagrant box update`: check and update against the catalog

## Provider Specific Tips

### VirtualBox
The provider for Intel/AMD hosts; only the Ubuntu boxes ship for amd64. Switch the NIC type to `virtio` and enable nested virtualization if needed.
- `vb.customize ["modifyvm", :id, "--nictype1", "virtio"]`
- `vb.customize ["modifyvm", :id, "--nested-hw-virt", "on"]`

VirtualBox arm64 boxes are not published (VirtualBox SSH cannot be verified on the build host). Building an arm64 VirtualBox box from source requires VirtualBox 7.1 or later.

### VMware Fusion
The provider for Apple Silicon (arm64). The Ubuntu and Rocky arm64 boxes ship as `vmware_desktop`. Enable nested virtualization with `v.vmx["vhv.enable"] = "TRUE"`.

## K8s Post-Install

Kube-Ready-Box does not package Kubernetes or a container runtime, so install the versions you want. The version values below are examples.

### 1. Configure cgroup driver (Mandatory)
Ubuntu 26.04 removed cgroup v1 and is v2-only (systemd 259, containerd 2.2 / runc 1.4). Align the cgroup driver of containerd and kubelet on `systemd`.

```bash
# Install containerd and enable SystemdCgroup
sudo apt-get update && sudo apt-get install -y containerd
sudo mkdir -p /etc/containerd
containerd config default | sudo tee /etc/containerd/config.toml
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
sudo systemctl restart containerd && sudo systemctl enable containerd
```

After installing, `sudo containerd config dump | grep -i SystemdCgroup` shows the effective value, and the box's `k8s-node-preflight` checks it as `containerd_systemdcgroup`.

### 2. Install Kubelet and Control Plane

```bash
# Set your desired Kubernetes version
K8S_VERSION="v1.37"   # or another supported minor such as v1.36 or v1.35
curl -fsSL "https://pkgs.k8s.io/core:/stable:/${K8S_VERSION}/deb/Release.key" | \
  sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/${K8S_VERSION}/deb/ /" | \
  sudo tee /etc/apt/sources.list.d/kubernetes.list

sudo apt-get update && sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl

# Initialize cluster (Master Node)
sudo kubeadm init --apiserver-advertise-address=192.168.56.10 --pod-network-cidr=10.244.0.0/16
```

To initialize from a config file, use `kubeadm.k8s.io/v1beta4`; kubeadm v1.37 no longer ships `v1beta3`. The full example, including kubelet resource reservations, is in the repository's [K8s post-install guide](https://github.com/dasomel/kube-ready-box/blob/main/docs/k8s-post-install.md).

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

`crictl` (cri-tools) is not in the box either. Install the version that matches your Kubernetes minor (`v1.37.0` for v1.37).

```bash
VERSION="v1.37.0"
ARCH=$(dpkg --print-architecture)   # amd64 / arm64
curl -LO "https://github.com/kubernetes-sigs/cri-tools/releases/download/${VERSION}/crictl-${VERSION}-linux-${ARCH}.tar.gz"
sudo tar zxvf "crictl-${VERSION}-linux-${ARCH}.tar.gz" -C /usr/local/bin
```

### 3. Apply CNI
After initialization, install your preferred CNI plugin. (eBPF-based Cilium or the simpler Flannel both work; the box keeps `/sys/fs/bpf` mounted persistently.)

```bash
# Example applying Flannel
kubectl apply -f https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

### Ubuntu 26.04 AppArmor Note
Ubuntu 26.04's apparmor package turns on `kernel.apparmor_restrict_unprivileged_unconfined`, which makes runc container labels stack as `//&unconfined` and denies signals between processes in the same container (for example, PostgreSQL checkpoints fail). Since Ubuntu box 0.3.6 the box sets it to 0 in `/etc/sysctl.d/20-apparmor.conf` on kernels that have the knob, so nothing is needed. Nodes created from 0.3.5 or older boxes need the same file and a reboot.

## Troubleshooting Tips

- **Box download/cache issues**: run `vagrant box remove dasomel/ubuntu-24.04-ext4 --all`, delete `~/.vagrant.d/boxes/dasomel-VAGRANTSLASH-ubuntu-24.04-ext4`, and re-add with `vagrant box add <catalog URL>`.
- **New version not picked up**: a leftover Vagrant Cloud 1.1.0 ranks above 0.3.x. Run `vagrant box remove dasomel/<box> --box-version 1.1.0`.
- **Network connection fails**: inside the VM, check with `ip addr` that the `192.168.56.x` address is assigned. Box networking is DHCPv4 on `en*` interfaces. The earlier problem of the IP changing during the build and dropping SSH is handled by a build-only lease-bridge service, not by pinning netplan `dhcp-identifier: mac`, and that service does not remain in the shipped box.
