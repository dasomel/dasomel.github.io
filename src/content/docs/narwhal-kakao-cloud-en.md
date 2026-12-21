---
title: Kakao Cloud Deployment
description: Kakao Cloud infrastructure built with OpenTofu, the bastion proxy and registry, provision-kakao.sh stages, access scripts, and full teardown.
project: Narwhal
path: narwhal/kakao-cloud
order: 1110
lastModified: 2026-12-21
---

# Kakao Cloud Deployment

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-21

A Kakao Cloud (AMD64) deployment uses the same platform scripts as Vagrant, but nodes, load balancers, DNS, and image delivery differ. The OpenTofu configuration in `csp/kakao-cloud/terraform/` builds the infrastructure, and the scripts in `scripts/cloud/` install the cluster through the bastion.

## 1. Infrastructure Created

| Resource | Count | Details |
|---|---|---|
| VPC / Subnet | 1 / 1 | `172.16.0.0/16` / `172.16.0.0/24` |
| Security Group | 1 | K8s, Cilium, NFS, proxy and registry ports |
| Master VM | 3 | `t1i.large` (2 vCPU / 4GB), private IPs `.10` to `.12` |
| Worker VM | 3 | `t1i.xlarge` (4 vCPU / 8GB), private IPs `.21` to `.23` |
| Bastion VM | 1 | SSH jump host, squid forward proxy (3128), air-gap registry (5000) |
| Master LB | 1 | K8s API 6443, etcd 2379, Ingress 80/443 → NodePort 31080/31443 (default ingress) |
| Worker LB | 1 | Ingress 80/443 → NodePort 31080/31443 (with `INGRESS_LB=worker`) |
| Public IP | 3 | The bastion and the two LBs. **Cluster nodes have none** |

Nodes hold private addresses only, and their egress goes through squid on the bastion, because the Kakao Cloud provider (0.5.1) has no NAT gateway resource. The node image is `Ubuntu 24.04`, and node IPs are pinned contiguously with `cidrhost` so the same address arithmetic as Vagrant works.

<Mermaid chart={`flowchart TB
  OP["Operator host"] -->|"ssh ProxyJump"| BAS["Bastion\nsquid 3128 · registry 5000"]
  OP -->|"HTTPS (/etc/hosts)"| MLB["Master LB\n6443 · 80/443"]
  MLB -->|"NodePort 31080/31443"| NODES["master-1..3 · worker-1..3\nprivate IPs only"]
  BAS -->|"proxy · mirror registry"| NODES`} />

## 2. OpenTofu Variables

Prerequisites are OpenTofu 1.13.0 or later, an Application Credential (ID + Secret), and quota for 7 instances, 26 vCPU, 52GB+ RAM, 1.2TB of volumes, 3 public IPs, and 2 LBs.

| Variable | Default | Constraint / meaning |
|---|---|---|
| `application_credential_id`, `application_credential_secret` | none | Required |
| `bastion_ssh_allowed_cidrs` | none | Required. At least one entry, and `0.0.0.0/0` is rejected |
| `master_count`, `worker_count` | `3`, `3` | Node counts |
| `master_flavor`, `worker_flavor`, `bastion_flavor` | `t1i.large`, `t1i.xlarge`, `t1i.small` | Instance types |
| `volume_size` | `200` | Boot volume (GB), 50 to 1000 |
| `bastion_volume_size` | `30` | 20 to 200 |
| `nfs_data_volume_size` | `0` | Dedicated NFS volume on master-1 (GB). 0 means none; when on, 50 to 16384 |
| `availability_zone` | `kr-central-2-a` | AZ |
| `vpc_cidr`, `subnet_cidr` | `172.16.0.0/16`, `172.16.0.0/24` | Network |
| `assign_node_public_ips` | `false` | Direct egress through a public IP per node (exposes the shared SG rules on each node) |
| `bastion_private_ip` | `null` | Pins the current address when replacing the bastion (nodes use it for DNS, proxy, and mirror) |
| `ssh_key_path` | `~/.ssh/id_rsa` | Key file path |

```bash
cd csp/kakao-cloud/terraform
cp terraform.tfvars.example terraform.tfvars   # fill in credentials and bastion_ssh_allowed_cidrs
tofu init && tofu plan && tofu apply
tofu output -raw ssh_config >> ~/.ssh/config    # registers narwhal-bastion, narwhal-master-1, ...
```

Per the measurements recorded in the README (2026-07-26), `tofu apply` takes about 45 minutes (48 resources), and cluster provisioning about another hour.

## 3. Cluster Provisioning

```bash
./scripts/cloud/stage-kakao-nodes.sh       # copy the repo to the nodes in the /home/vagrant layout
./scripts/cloud/provision-kakao.sh all     # every stage
./scripts/cloud/provision-kakao.sh phase2  # one stage only
```

`provision-kakao.sh` reads every address from OpenTofu state and runs each stage through the bastion. Each stage leaves a marker under `/home/vagrant/.narwhal-stage/` on the node and is skipped on re-run; `FORCE=1` runs it again. `all` runs `proxy` → `registry` → `base` → `mirror` → `init` → `join` → `nfs` → `phase1` → `phase2`, and with `AIRGAP=1` it skips `proxy` so node egress is not restored.

Since v1.6.0, `stage-kakao-nodes.sh`, `configure-node-proxy.sh`, and `provision-kakao.sh` check the OS of every node before changing any of them (`preflight_supported_os`, #959). The supported OS is Ubuntu 24.04 or 26.04; if any node differs, they print the detected `ID`/`VERSION_ID` and abort for all nodes. `NARWHAL_ALLOW_UNSUPPORTED_OS=1` continues with a warning and is forwarded to the nodes.

| Stage | What it does |
|---|---|
| `proxy` | squid on the bastion plus apt, shell, and containerd proxy settings on the nodes |
| `registry` | Loads the air-gap bundle into `registry:2` on the bastion |
| `base` | `01-prerequisites`, `02-containerd`, `03-k8s-install`, `06-boot-heal-install` (all nodes) |
| `runtime` | Re-runs only `02-containerd` + mirror (runtime upgrade without redoing base) |
| `mirror` | `06-configure-mirrors --local-only` (all nodes) |
| `init` | Checks that every node's hostname is the `host-<IP with dots as dashes>` form the kubelet CSR approver allows, then `01-nfs-server`, `02-init-cluster`, `03-cni-install` (master-1) |
| `join` | Distributes join artifacts, then control planes one at a time, then workers |
| `nfs` | Re-runs `01-nfs-server` only (re-export without kubeadm init) |
| `phase1` | `04-addons`, `05-nfs-quota-agent` (master-1) |
| `phase2` | `06-phase2-start` (master-1) + `apply-harbor-ca-kakao.sh` + `apply-apiserver-oidc-kakao.sh`; prints a warning if Phase 2 left degraded items |
| `oidc` | Applies master-1's CA and the seven `--oidc-*` flags to the other masters |
| `harbor-ca` | Distributes master-1's Harbor containerd CA trust to the other nodes (run from the operator host through the bastion, because Kakao nodes have no node-to-node SSH trust) |

| Variable | Default |
|---|---|
| `DOMAIN` | `kakao.narwhal.internal` |
| `TF_DIR` | `csp/kakao-cloud/terraform` |
| `NODE_SSH_USER` | `ubuntu` |
| `STAGE_DIR` | `/home/vagrant` (absolute paths only) |
| `AIRGAP`, `AIRGAP_BUNDLE_DIR`, `AIRGAP_REGISTRY` | `0`, `narwhal-airgap-bundle-<arch>`, `<bastion private IP>:5000` |
| `FORCE` | `0` |

The GitOps chart gets `provider: kakao`, so MetalLB and `trivy-db-refresh` are not rendered and APISIX is exposed on NodePorts 31080/31443. `10-dnsmasq.sh` is skipped. `provision-kakao.sh` builds `KUBELET_CSR_NODES` from the node names and private IPs in the OpenTofu state, and on Kakao the chart fails to render when `kubeletCsrNodes` is empty.

The v1.6.0 release was verified on local single-node clusters only; the Kakao path was not exercised in this release.

## 4. Access

```bash
scripts/cloud/setup-hosts-kakao.sh --apply   # add *.kakao.narwhal.internal to /etc/hosts
scripts/cloud/set-config-kakao.sh            # cert (default) → context narwhal-kakao
scripts/cloud/set-config-kakao.sh token      # narwhal-kakao-token
scripts/cloud/set-config-kakao.sh oidc       # narwhal-kakao-oidc (kubelogin, needs /etc/hosts)
PROVIDER=kakao scripts/test/show-credentials.sh --context narwhal-kakao
```

- The web UI names have no public DNS, so `/etc/hosts` maps them to an LB public IP. The default is the master LB (`INGRESS_LB=master`); `INGRESS_LB=worker` uses the worker LB.
- The API server certificate does not carry the LB public IP, so `set-config-kakao.sh` opens an SSH tunnel to master-1 (local port 6443 by default, changed with `PORT`) and writes a context that connects to `127.0.0.1`.
- On a node, pass `KUBECONFIG` explicitly, as in `sudo -E env KUBECONFIG=/home/vagrant/.kube/config-local kubectl get nodes`.

## 5. Air-Gap Verification and Teardown

- `scripts/test/airgap-isolate-kakao.sh` cuts the Kakao nodes' internet path with iptables, for testing. Stopping squid alone is not enough because the VPC has its own egress. Check the result with `scripts/test/verify-isolation.sh kakao`.
- `csp/kakao-cloud/terraform/destroy-all.sh` deletes every resource in the state. It releases the six `prevent_destroy` guards on the public IPs and the NFS volume and restores them from a trap on exit. VM disks, the bastion registry, the Velero and CNPG backups in SeaweedFS, and NFS PVC data all go with it, so it cannot be undone. Extra arguments (such as `-auto-approve`) are passed to `tofu destroy`.
