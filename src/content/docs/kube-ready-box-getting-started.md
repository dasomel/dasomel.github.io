---
title: Vagrantfile 가이드
description: 카탈로그 URL 지정, 호스트별 provider 선택, 멀티 노드 Vagrantfile 구성 가이드.
project: Kube-Ready-Box
path: kube-ready-box/getting-started
order: 1402
lastModified: 2026-12-28
---

# Vagrantfile 가이드

> 기준 버전: Kube-Ready-Box v0.3.10 (2026-12-27 릴리스) · 2026-12-28 확인

Vagrantfile에서 Kube-Ready-Box를 불러와 단일 노드와 다중 노드 클러스터를 정의하는 방법입니다.

## 박스 이름과 카탈로그 URL

Vagrant Cloud가 종료되어 박스는 GitHub Release 자산과 GitHub Pages 카탈로그로 제공됩니다. 그래서 `config.vm.box`와 함께 **`config.vm.box_url`을 반드시 지정**해야 합니다. 카탈로그 URL 형식은 `https://dasomel.github.io/kube-ready-box/boxes/` 뒤에 박스 이름과 `.json`을 붙인 것입니다.

| 박스 이름 | 최신 버전 | 사용할 provider |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4` / `-xfs` | 0.3.10 | Apple Silicon: `vmware_desktop`, Intel/AMD: `virtualbox` |
| `dasomel/ubuntu-26.04-ext4` / `-xfs` | 0.3.10 | Apple Silicon: `vmware_desktop`, Intel/AMD: `virtualbox` |
| `dasomel/rocky-9-ext4` / `-xfs` | 0.1.8 | Apple Silicon: `vmware_desktop` |
| `dasomel/nixos-kube-ready` | 0.2.5 | macOS: `qemu`(vagrant-qemu), Linux: `libvirt` |

Ubuntu 0.3.10과 Rocky 0.1.8의 arm64(`vmware_desktop`) 박스는 부팅 검사를 실행하지 않고 게시됐습니다(evidence `boot.status` = `UNKNOWN`, [릴리스 & 배포](/oss/kube-ready-box/release)).

같은 카탈로그 버전에 arm64 `vmware_desktop`과 amd64 `virtualbox` 박스가 함께 들어 있어 Vagrant가 호스트에 맞는 것을 고릅니다. `vagrant box outdated`와 `vagrant box update`도 카탈로그를 통해 동작합니다.

> 과거 Vagrant Cloud에서 Ubuntu 1.1.0을 받은 적이 있다면 먼저 `vagrant box remove dasomel/<box> --box-version 1.1.0`을 실행하세요. Vagrant는 1.1.0을 0.3.x보다 높은 버전으로 취급해 계속 1.1.0을 씁니다.

## 기본 Vagrantfile 예시

```ruby
Vagrant.configure("2") do |config|
  config.vm.box = "dasomel/ubuntu-26.04-xfs"
  config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-26.04-xfs.json"
  config.vm.box_version = ">= 0.3.10"
  # Apple Silicon은 vmware_desktop(arm64), Intel/AMD는 virtualbox(amd64)

  # VMware Desktop 프로바이더 설정
  config.vm.provider "vmware_desktop" do |v|
    v.vmx["memsize"] = "8192"
    v.vmx["numvcpus"] = "4"
    v.gui = false
  end

  # VirtualBox 프로바이더 설정 (amd64 호스트)
  config.vm.provider "virtualbox" do |vb|
    vb.cpus = 4
    vb.memory = 8192
  end

  config.vm.hostname = "k8s-node"
  config.vm.network "private_network", ip: "192.168.56.10"
end
```

Intel/AMD 호스트에서는 `vagrant up --provider virtualbox`로 실행합니다. VMware amd64와 VirtualBox arm64 박스는 배포되지 않으므로 그 조합은 카탈로그에서 찾을 수 없습니다.

## 멀티 노드 Vagrantfile

```ruby
Vagrant.configure("2") do |config|
  # Ubuntu: vmware_desktop(arm64) 또는 virtualbox(amd64). Rocky/NixOS는 arm64만
  PROVIDER = ENV['VAGRANT_PROVIDER'] || "vmware_desktop"
  NODE_COUNT = 3
  NETWORK_PREFIX = "192.168.56"

  BOX_NAME = "dasomel/ubuntu-24.04-ext4"
  BOX_URL  = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-24.04-ext4.json"

  (1..NODE_COUNT).each do |i|
    config.vm.define "node-#{i}" do |node|
      node.vm.box = BOX_NAME
      node.vm.box_url = BOX_URL
      node.vm.hostname = "k8s-node-#{i}"
      node.vm.network "private_network", ip: "#{NETWORK_PREFIX}.#{10 + i}"

      node.vm.provider PROVIDER do |v|
        if PROVIDER == "vmware_desktop"
          v.vmx["memsize"] = i == 1 ? "4096" : "2048"
          v.vmx["numvcpus"] = "2"
        else
          v.memory = i == 1 ? 4096 : 2048
          v.cpus = 2
        end
      end
    end
  end
end
```

## NixOS 박스

```bash
vagrant box add https://dasomel.github.io/kube-ready-box/boxes/nixos-kube-ready.json
vagrant init dasomel/nixos-kube-ready   # Vagrantfile 생성
vagrant up --provider qemu       # macOS (Apple Silicon, vagrant-qemu 플러그인)
vagrant up --provider libvirt    # Linux
```

박스 형식은 `libvirt`이며 vagrant-qemu가 같은 박스를 그대로 씁니다. Linux libvirt 경로는 저장소 문서상 아직 미검증입니다.
