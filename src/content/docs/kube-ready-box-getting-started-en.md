---
title: Vagrantfile Guide
description: Catalog URLs, provider selection per host, and multi-node Vagrantfile configuration.
project: Kube-Ready-Box
path: kube-ready-box/getting-started
order: 1402
lastModified: 2026-12-21
---

# Vagrantfile Guide

> Based on Kube-Ready-Box v0.3.9 (released 2026-12-19) · checked 2026-12-21

How to load Kube-Ready-Box in a Vagrantfile for single-node and multi-node clusters.

## Box Names and Catalog URLs

Vagrant Cloud is gone, so the boxes are GitHub Release assets with a catalog on GitHub Pages. You **must set `config.vm.box_url`** together with `config.vm.box`. The catalog URL is `https://dasomel.github.io/kube-ready-box/boxes/` followed by the box name and `.json`.

| Box name | Latest version | Provider to use |
|---|---|---|
| `dasomel/ubuntu-24.04-ext4` / `-xfs` | 0.3.9 | Apple Silicon: `vmware_desktop`, Intel/AMD: `virtualbox` |
| `dasomel/ubuntu-26.04-ext4` | 0.3.9 | Apple Silicon: `vmware_desktop`, Intel/AMD: `virtualbox` |
| `dasomel/ubuntu-26.04-xfs` | 0.3.9 (`virtualbox`), 0.3.8 (`vmware_desktop`) | Apple Silicon: `vmware_desktop`, Intel/AMD: `virtualbox` |
| `dasomel/rocky-9-ext4` / `-xfs` | 0.1.7 | Apple Silicon: `vmware_desktop` |
| `dasomel/nixos-kube-ready` | 0.2.5 | macOS: `qemu` (vagrant-qemu), Linux: `libvirt` |

An Ubuntu catalog version holds the arm64 `vmware_desktop` and amd64 `virtualbox` boxes together, and Vagrant picks the one that matches the host. The exception is `ubuntu-26.04-xfs` 0.3.9, which has only the `virtualbox` amd64 box. On Apple Silicon (`vmware_desktop`) the latest version of that box is 0.3.8, so a `box_version` constraint of `>= 0.3.9` finds no matching box. `vagrant box outdated` and `vagrant box update` work through the catalog.

> If you ever pulled Ubuntu 1.1.0 from Vagrant Cloud, run `vagrant box remove dasomel/<box> --box-version 1.1.0` first. Vagrant ranks 1.1.0 above 0.3.x and keeps using it.

## Baseline Vagrantfile

```ruby
Vagrant.configure("2") do |config|
  config.vm.box = "dasomel/ubuntu-26.04-xfs"
  config.vm.box_url = "https://dasomel.github.io/kube-ready-box/boxes/ubuntu-26.04-xfs.json"
  config.vm.box_version = ">= 0.3.8"
  # vmware_desktop (arm64) on Apple Silicon, virtualbox (amd64) on Intel/AMD

  # VMware Desktop Provider
  config.vm.provider "vmware_desktop" do |v|
    v.vmx["memsize"] = "8192"
    v.vmx["numvcpus"] = "4"
    v.gui = false
  end

  # VirtualBox Provider (amd64 hosts)
  config.vm.provider "virtualbox" do |vb|
    vb.cpus = 4
    vb.memory = 8192
  end

  config.vm.hostname = "k8s-node"
  config.vm.network "private_network", ip: "192.168.56.10"
end
```

On Intel/AMD hosts run `vagrant up --provider virtualbox`. VMware amd64 and VirtualBox arm64 boxes are not published, so those combinations are not in the catalog.

## Multi-Node Vagrantfile

```ruby
Vagrant.configure("2") do |config|
  # Ubuntu: vmware_desktop (arm64) or virtualbox (amd64). Rocky/NixOS: arm64 only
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

## NixOS Box

```bash
vagrant box add https://dasomel.github.io/kube-ready-box/boxes/nixos-kube-ready.json
vagrant up --provider qemu       # macOS (Apple Silicon, vagrant-qemu plugin)
vagrant up --provider libvirt    # Linux
```

The box format is `libvirt`, and vagrant-qemu uses the same box. The repository still lists the Linux libvirt path as unverified.
