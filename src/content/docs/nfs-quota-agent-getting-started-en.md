---
title: Installation & Setup
description: NFS server node preparation, filesystem quota prerequisites, Helm deployment, air-gapped install, and first-enforcement verification.
project: NFS Quota Agent
path: nfs-quota-agent/getting-started
order: 1303
lastModified: 2026-12-28
---

# Installation & Setup

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

How to deploy NFS Quota Agent to an NFS server node and confirm that quotas are actually enforced.

## 1. Prerequisites

- The agent must run on the **actual NFS server node**, not on an NFS client.
- The export must live on XFS, ext4 or Btrfs with quota support.
- Kubernetes v1.29+: the validation rules of the `QuotaPolicy` CRD, which the chart always installs, use CEL `quantity()`. The repository's compatibility record lists kind 1.32, kind 1.37 (XFS only) and k3s 1.34–1.36 as verified.
- Architectures: linux/amd64 and linux/arm64 are recorded as verified.

### Filesystem Preparation

```bash
# Check the filesystem and mount options
findmnt -T /data -o TARGET,FSTYPE,OPTIONS
```

**XFS** — mount with `prjquota`. XFS reads quota options only on a fresh mount, so `mount -o remount,prjquota` reports success and changes nothing.

```bash
umount /data
mount -o prjquota /dev/sdb1 /data
# /etc/fstab
/dev/sdb1  /data  xfs  defaults,prjquota  0 0
```

**ext4** — enable the project feature and mount with `prjquota` (kernel 4.5+, e2fsprogs 1.43+).

```bash
umount /data
tune2fs -O project,quota /dev/sdb1
mount -o prjquota /dev/sdb1 /data
```

Do not use `remount,prjquota` on ext4 either (the option shows up in the mount table but nothing is enforced). If the filesystem already has the project feature and is mounted without the option, `quotaon -P /data` turns enforcement on until the next mount.

The agent pod keeps its own mount of the export, so unmounting and remounting on the host while it runs looks successful but does not turn enforcement on. Before unmounting, uninstall the release or take the node out of its `nodeSelector`, then install it again afterwards. Ask the kernel rather than reading mount options.

```bash
xfs_quota -x -f -c 'state -p' /data   # XFS and ext4: expect "Enforcement: ON"
```

On minimal kernels the `quota_tree` and `quota_v2` modules may live in a separate package (for example `linux-modules-extra`). If an ext4 mount fails, check `dmesg` and the kernel modules before assuming filesystem corruption. ext4 hard limits are also not enforced for a root writer (`CAP_SYS_RESOURCE`), so keep `root_squash` (the default) on the export and run workloads as non-root.

**Btrfs** — enable qgroups and make each PV directory a subvolume. The agent returns an error if the target is not a subvolume.

```bash
btrfs quota enable /data
btrfs subvolume show /data/<pv-directory>
```

## 2. Helm Deployment

```bash
kubectl label node <nfs-server-node> nfs-server=true

# dedicated namespace that admits privileged pods
kubectl create namespace nfs-quota-agent
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged

helm install nfs-quota-agent ./charts/nfs-quota-agent \
  --namespace nfs-quota-agent \
  --set config.nfsBasePath=/export \
  --set config.nfsServerPath=/data \
  --set nfsExport.hostPath=/data \
  --set config.provisionerName=nfs.csi.k8s.io
```

- Without the `pod-security.kubernetes.io/enforce=privileged` label on the namespace, the install succeeds but no pods are created. For the privilege requirements and Kyverno/Gatekeeper exemptions, see [Security & Release Verification](/oss/en/nfs-quota-agent/security).
- The image is `ghcr.io/dasomel/nfs-quota-agent`; the tag defaults to the chart's `appVersion` (0.7.1).
- Since v0.7.1 the chart checks value types and formats with `values.schema.json` (install, upgrade, lint, template). Unknown (misspelled) keys are not rejected. The published chart is at `oci://ghcr.io/dasomel/charts/nfs-quota-agent`.
- `nodeSelector` (default `nfs-server: "true"`) cannot be empty; rendering fails if it is.
- The container runs `privileged: true` to execute quota commands and mounts the export, `/dev`, `/etc/projects`, `/etc/projid` and the state directory (`/var/lib/nfs-quota-agent`) via hostPath.
- When upgrading from an older Deployment-based release, `helm upgrade` deletes the Deployment and creates the DaemonSet.

### Key Values

| Key | Default | Description |
|---|---|---|
| `config.nfsBasePath` | `/export` | Export mount path inside the container |
| `config.nfsServerPath` | `/data` | NFS server's export path |
| `nfsExport.hostPath` | `/data` | Actual export directory on the host |
| `config.provisionerName` | `nfs.csi.k8s.io` | Provisioner to process (the binary flag defaults to `cluster.local/nfs-subdir-external-provisioner`) |
| `config.processAllNFS` | `false` | Process every NFS PV regardless of provisioner (for static PVs) |
| `config.syncInterval` | `30s` | Periodic full-sync interval |
| `config.metricsAddr` | `:9090` | Metrics and health address. Empty turns off the endpoint, probes, usage sampling and usage Events (v0.7.1) |
| `kubeAPI.qps` / `kubeAPI.burst` | unset | When unset, the binary defaults of 50/100 apply |
| `image.digest` | `""` | Pin the image by digest (`tag` ignored when set) |
| `webUI.enabled` / `webUI.addr` | `false` / `:8080` | Web UI |
| `webUI.auth.existingSecret` | `""` | Existing Secret holding the Web UI API Bearer token; empty means no authentication |
| `audit.enabled` | `false` | Audit log (`/var/log/nfs-quota-agent/audit.log`) |
| `cleanup.enabled` / `cleanup.dryRun` | `false` / `true` | Automatic orphan cleanup, dry-run by default |
| `history.enabled` | `false` | Usage history (5m interval, 720h retention, older samples thinned) |
| `policy.enabled` | `false` | Advisory namespace policy view in the Web UI |
| `quotaPolicy.enabled` / `quotaPolicy.singleWriter` | `false` / `false` | QuotaPolicy enforcement / status write-back owner |
| `events.enabled` | `false` | Kubernetes Events plus an RBAC widening |
| `ha.activeFile` | `""` | HA active marker path (container-side, under `state.path`) |
| `metrics.serviceMonitor.enabled` / `metrics.prometheusRule.enabled` | `false` | Prometheus Operator integration |
| `dashboard.enabled` | `false` | Grafana dashboard ConfigMap |
| `networkPolicy.enabled` | `false` | NetworkPolicy template |
| `hostPID` | `false` | Share the host PID namespace (off by default) |

The full list, with the arguments and resources each value produces, is in the [Helm Values Reference](/oss/en/nfs-quota-agent/helm-values).

### Using csi-driver-nfs

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: nfs-csi
provisioner: nfs.csi.k8s.io
parameters:
  server: nfs-server.example.com
  share: /data
  subDir: ${pvc.metadata.namespace}/${pvc.metadata.name}
reclaimPolicy: Delete
mountOptions:
  - nfsvers=4.1
  - hard
```

Here `/data/default/my-pvc` is translated to `/export/default/my-pvc` inside the container, and the quota is applied there.

## 3. Air-gapped Installation

Every tagged release also ships `nfs-quota-agent-<tag>-offline.tar.gz` (for v0.7.1, `nfs-quota-agent-v0.7.1-offline.tar.gz`) for clusters without outbound network access. It contains the multi-arch image as an OCI archive, the packaged Helm chart, `hack/verify-release.py` and `hack/compatibility-matrix.json`; the release manifest and the bundle are cosign-signed.

```bash
# Use a separately obtained, trusted checkout — not the verifier inside the bundle
git clone --depth 1 --branch v0.7.1 https://github.com/dasomel/nfs-quota-agent.git /tmp/nqa-verify

python3 /tmp/nqa-verify/hack/verify-release.py \
  --bundle nfs-quota-agent-v0.7.1-offline.tar.gz \
  --manifest release-manifest.json \
  --trusted-root /tmp/nqa-verify/hack/sigstore-trusted-root.json \
  --require-signatures
```

After verification, copy the image into your private registry (`skopeo copy`) and pin the chart with `image.digest`. The bundle's `BUNDLE-README.md` has the full walkthrough. For the verifier's options and the list of release artifacts, see [Security & Release Verification](/oss/en/nfs-quota-agent/security).

## 4. Verify First Enforcement

A Running DaemonSet is not success. The repository's Adoption Guide defines first success as **the filesystem actually rejecting an over-limit write**.

```bash
# 1) Placement — pods only on NFS server nodes
kubectl -n nfs-quota-agent get daemonset,pods -o wide

# 2) After creating a test PVC, check the PV annotations
kubectl get pv <pv-name> -o jsonpath='{.metadata.annotations.nfs\.io/quota-status}{" "}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}'

# 3) Server-side quota report
xfs_quota -x -c 'report -p -h' /data     # XFS
repquota -P -s /data                     # ext4
btrfs qgroup show -re /data              # Btrfs

# 4) Write past the limit (10Gi PVC example)
kubectl exec -it <pod> -- dd if=/dev/zero of=/data/test bs=1M count=15000
```

If limits are not enforced, since v0.7.0 the agent pod does not become Ready and PVs are `failed` (`LimitsNotEnforced`).

You need an `applied` status, a positive `nfs.io/enforced-limit-bytes`, a matching server-side report, and a write that fails near the limit.

When something does not match, check the host and configuration with the read-only `nfs-quota-agent doctor` command (v0.7.1); pass `--nfs-base-path`, `--nfs-server-path`, `--provisioner-name` and `--kubeconfig` as the agent gets them.

## 5. NFS Server Outside the Cluster

If the NFS server is not a Kubernetes node, you can run the binary directly on the server (for example under systemd), run it as a `--privileged` container, or join the server as a worker node and target it with `nodeSelector`. When running it directly, provide kubeconfig, quota commands, access to `/etc/projects` / `/etc/projid`, and a `--state-dir` path at the same level as the DaemonSet.

Download the `nfs-quota-agent-linux-amd64`, `-arm64` or `-armv7` binary from the GitHub Release, or build from source. On the host the agent sees the export path as is, so `--nfs-base-path` and `--nfs-server-path` are usually the same value.

```bash
make build
sudo ./bin/nfs-quota-agent run \
  --kubeconfig=/etc/kubernetes/admin.conf \
  --nfs-base-path=/data --nfs-server-path=/data \
  --provisioner-name=nfs.csi.k8s.io
```
