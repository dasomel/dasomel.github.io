---
title: Installation & Configuration
description: Local Vagrant requirements, what up.sh does, environment variables, the Phase 1 and 2 provisioning order, service access, and kubeconfig setup.
project: Narwhal
path: narwhal/installation
order: 1109
lastModified: 2026-12-28
---

# Installation & Configuration

> Based on narwhal v1.6.0 (released 2026-12-21) · checked 2026-12-28

This page collects the commands and configuration keys needed to install and reach a local (Vagrant) cluster. For Kakao Cloud see [Kakao Cloud Deployment](/oss/en/narwhal/kakao-cloud), and for the air-gap bundle see [Day-2 Operations & DR](/oss/en/narwhal/operations).

## 1. Requirements

| Item | Details |
|---|---|
| Vagrant | 2.4 or later |
| Node OS | Ubuntu 24.04 or 26.04 only (the apt-based node scripts stop before changing anything on other OSes) |
| Hypervisor | VMware Fusion on Apple Silicon (arm64) with the `vagrant-vmware-desktop` plugin (the only validated local path) |
| Base box | `dasomel/ubuntu-26.04-xfs` 0.3.1 |
| Host RAM | 48GB+ for HA (VMs total 42GB, 18 vCPU); single defaults to 24GB / 10 vCPU |
| Disk | 30GB+ per VM recommended. master-1 also gets a dedicated NFS disk (sparse, 200GB ceiling by default) |

The Vagrantfile still has VirtualBox blocks, but that path has not been run by the repo. Growing the disk on VirtualBox needs the `vagrant-disksize` plugin.

## 2. Quick Start

```bash
git clone https://github.com/dasomel/narwhal.git && cd narwhal

# Build the host-architecture binary and chart bundle once (amd64 / linux/amd64 on Intel)
# Remove old chart .tgz files before rebuilding an existing bundle
AIRGAP_ARCH=arm64 scripts/airgap/07-save-binaries.sh
AIRGAP_ARCH=linux/arm64 scripts/airgap/03-save-helm-charts.sh

./scripts/up.sh                                   # HA 3+3 (default)
NARWHAL_TOPOLOGY=single ./scripts/up.sh           # single node

vagrant ssh master-1 -c "kubectl get nodes"
vagrant destroy -f
```

When a bundle is rebuilt in place, old chart `.tgz` files are not pruned and the install scripts take the first match in glob order, normally the oldest. On a new cluster `trivy-server` stays in CrashLoopBackOff until the Trivy DB has been copied into Harbor; the manual Job in [Day-2 Operations & DR](/oss/en/narwhal/operations) fills it at once.

### What `scripts/up.sh` Does

Rather than calling `vagrant up` as is, it is a wrapper that checks each VM and retries.

- A `not created` VM gets `vagrant up <vm>`, a running VM that is not yet a Ready node gets `vagrant provision <vm>`, and a Ready node is skipped. The provisioning scripts are idempotent, so re-running converges.
- When VMware NAT DHCP hands two VMs the same address, `vagrant ssh` reaches the wrong VM, so the script detects duplicate NAT addresses and runs `vagrant reload --no-provision` on one of them. It checks master-1 over the host-only address (`192.168.56.10`).
- If it finds an interrupted `dpkg` (a non-empty `/var/lib/dpkg/updates`), it runs `dpkg --configure -a` first.
- It checks the `/var/lib/narwhal/phase1-complete` marker on every node. A Ready node that answers SSH but lacks the marker is re-provisioned, and Phase 2 starts only when every node has it. Clusters built before v1.6.0 have no marker, so the first `up.sh` re-runs Phase 1.
- If master-1 is `not created` while the dedicated NFS disk file still holds data from a previous cluster, it stops before touching any VM.
- Once every node is Ready, it runs Phase 2 (the `phase2-platform` provisioner) itself. Only a Phase 2 that passes end to end writes the `/var/lib/narwhal/phase2-complete` marker on master-1; without the marker it tries again.
- On macOS it warns about two things before starting. If host sleep is on and `caffeinate` is not running, it warns about mesh certificate expiry; if Local Network Privacy blocks the terminal app from reaching the VMs, it names the setting and exits (code 2).
- `scripts/ops/check-vm-disk.sh` only warns about VM disk growth and free host space.

| `up.sh` variable | Default | Meaning |
|---|---|---|
| `PROVIDER` | `vmware_desktop` | Vagrant provider |
| `MAX_ATTEMPTS` | `6` | Total attempts until nodes are Ready |
| `SETTLE_DELAY` | `90` | Wait between attempts (seconds) |
| `EXPECTED_NODES` | HA 6 / single 1 | Number of Ready nodes expected |
| `PHASE2_MAX_ATTEMPTS` | `5` | Phase 2 provisioning retries |
| `HOST_IF_IP`, `MASTER_IP_BASE`, `MASTER1_IP` | `192.168.56.1`, `192.168.56.1`, `192.168.56.10` | Host-only network addresses |

## 3. Configuration Keys

### Domain (`configs/cluster.env`)

`BASE_DOMAIN=local.narwhal.internal` is the single source of the base domain. The Vagrantfile reads this file and passes it to every provisioner as `DOMAIN`, and the GitOps charts' `baseDomain` uses the same value. The file says to use a non-public TLD such as `.internal`, `.test`, or `.lan` when changing it.

### Vagrantfile Environment Variables

| Variable | Default | Meaning |
|---|---|---|
| `NARWHAL_TOPOLOGY` | `ha` | `ha` or `single`. The created topology is recorded in `.vagrant/narwhal-topology`, and a different value is refused |
| `NARWHAL_WORKER_CPUS` | `4` | Worker vCPU (positive integer) |
| `NARWHAL_SINGLE_CPUS` | `10` | Single VM vCPU |
| `NARWHAL_SINGLE_MEMORY_MB` | `24576` | Single VM memory (MB) |
| `NARWHAL_NFS_DISK_GB` | `200` | Size of master-1's dedicated NFS disk (GB, applied only at creation). `0` creates none |
| `NARWHAL_NFS_DISK_ALLOW_DELETE` | unset | `yes-delete-the-nfs-disk` is required to use `NARWHAL_NFS_DISK_GB=0` on a master-1 that already has the disk |
| `NARWHAL_NFS_REUSE_DISK` | unset | `yes-reuse-previous-cluster-data` deliberately reuses data left on the NFS disk |
| `NARWHAL_ALLOW_UNSUPPORTED_OS` | unset | `1` warns and continues on an unsupported OS |
| `AIRGAP` | `0` | `1` installs from the bundle (APT `file://`, chart tarballs, mirror registry) |
| `AIRGAP_ARCH_SUFFIX` | `arm64` | Bundle architecture to mount |
| `AIRGAP_REGISTRY` | `192.168.56.1:5001` | Mirror registry the guests reach. It is 5001 because the macOS AirPlay Receiver holds 5000 |

Fixed values include Kubernetes `1.38` (patch `1.38.0`), Pod CIDR `10.244.0.0/16`, Service CIDR `10.96.0.0/12`, API VIP `192.168.56.100` (interface `eth1`), NFS export `/srv/nfs/k8s`, masters at 2 vCPU / 6GB, and workers at 8GB.

## 4. Provisioning Order

**Phase 1** runs as Vagrant provisioners.

- Every node: `07-phase1-marker clear` → `01-prerequisites` → `02-containerd` → `03-k8s-install` → `06-boot-heal-install` (reboot self-healing units). Each role ends with `07-phase1-marker set`
- master-1: `00-kube-vip` → `01-nfs-server` → `02-init-cluster` → `03-cni-install` → `04-addons` → `05-nfs-quota-agent`
- master-2 and 3: `00-kube-vip` → `02-join-control-plane` → `10-dnsmasq`
- Workers: `02-join-worker` (joins through the VIP) → `10-worker-dns`

In **Phase 2**, `06-phase2-start.sh` checks Cilium health, re-applies the `control-plane:NoSchedule` taint to masters on HA (single removes the taint and the LB-exclusion label), then runs in this order:

`07-cnpg` → `08-1-networking` → `08-2-monitoring` → `08-3-security` → `08-4-storage` → `08-5-registry` → `08-6-tls-routes` → `09-istio-ambient` → `10-dnsmasq` → `11-keycloak` → `11-1-keycloak-admin` → `11-2-keycloak-config` → `11-3-keycloak-clients` → `11-4-keycloak-apiserver` → `12-gitea` → `13-argocd` → `13-2-narwhal-portal-bindings` → `14-gitops-bootstrap` → `15-narwhal-portal`

Of these, `07-cnpg`, `08-1-networking`, `11-keycloak`, `11-1` to `11-4`, `12-gitea`, `13-2-narwhal-portal-bindings`, and `14-gitops-bootstrap` are **critical**: a failure stops Phase 2. The rest log a warning and continue. Exit code 3 from `13-2` (Secrets applied, only `ARGOCD_TOKEN` missing) is tolerated. After a fix, re-run Phase 2 alone.

```bash
vagrant provision master-1 --provision-with phase2-platform
```

## 5. Vagrant Commands

```bash
vagrant up master-1            # start one node
vagrant ssh master-1           # SSH in
vagrant provision master-1     # re-provision
vagrant halt                   # stop
vagrant destroy -f             # destroy
```

## 6. Service Access

Point the client DNS at `192.168.56.10` (master dnsmasq), or add `192.168.56.200` to `/etc/hosts`, to reach the addresses below. Certificates come from the cert-manager self-signed CA, so the browser shows a warning.

| Host (`*.local.narwhal.internal`) | Service | Authentication |
|---|---|---|
| `portal` | Narwhal Portal | Keycloak SSO |
| `argocd` | Argo CD | Keycloak SSO or `admin` |
| `grafana` | Grafana | Keycloak SSO or the generated local admin |
| `gitea` | Gitea | Keycloak SSO or `gitea-admin` |
| `harbor` | Harbor | Keycloak SSO or `admin` |
| `keycloak` | Keycloak | `platform-admin` (`iam/keycloak-admin`) |
| `headlamp` | Headlamp | Keycloak SSO |
| `dashboard` | Kubernetes Dashboard | Token exchanged from a Keycloak PKCE login |
| `openbao` | OpenBao | Keycloak OIDC or the root token |
| `velero-ui` | Velero UI | Keycloak SSO, `cluster-admin` group |
| `hubble`, `prometheus`, `alertmanager`, `nfs-quota` | Hubble UI, Prometheus, Alertmanager, nfs-quota-agent UI | Gateway OIDC plus a `cluster-admin` group check (others get 403) |

Passwords are generated by the cluster, so they are not written down. To see them in one place, use `show-credentials.sh`.

```bash
vagrant ssh master-1 -c "bash /home/vagrant/scripts/test/show-credentials.sh"
```

It prints sections for Keycloak, Argo CD, Gitea, Harbor, Grafana, OpenBao, the APISIX Admin API, CNPG, the OIDC client Secrets, and node SSH. Since v1.5.0 it checks for the ClusterIssuer `narwhal-ca-issuer` before reading any Secret and refuses a context that is not a Narwhal cluster. It takes `--context` (or `--context=`) and `--provider` (`vagrant`/`kakao`).

The default Keycloak users are `admin` (cluster-admin), `dev` (developer), `view` (viewer), and `guest` (guest); their passwords are in the same-named keys of the `iam/keycloak-user-passwords` Secret.

## 7. kubeconfig Setup (`scripts/common/set-config.sh`)

Run on the host, it reads master-1's admin kubeconfig and writes a context that points at the API VIP (`https://192.168.56.100:6443`).

| Argument | Context | Authentication |
|---|---|---|
| `cert` (default) | `narwhal` | kubeadm admin certificate |
| `oidc` | `narwhal-oidc` | `kubectl oidc-login` (kubelogin) exec plugin, issuer `https://keycloak.<domain>/realms/narwhal`, client `kubernetes` |
| `token` | `narwhal-token` | Token of the `kube-system/admin-user` ServiceAccount (bound to cluster-admin), valid 8760 hours |

`CLUSTER_NAME`, `MASTER_IP`, `VIP_ADDRESS`, `DOMAIN`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `SA_NAME`, and `SA_NAMESPACE` override the values. If it cannot reach the master, it fails without writing a context.

```bash
./scripts/common/set-config.sh oidc
kubectl config use-context narwhal-oidc
```
