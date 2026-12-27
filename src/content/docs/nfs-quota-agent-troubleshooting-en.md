---
title: Troubleshooting
description: Causes, checks and fixes by PV status reason, symptom, alert and Event.
project: NFS Quota Agent
path: nfs-quota-agent/troubleshooting
order: 1310
lastModified: 2026-12-28
---

# Troubleshooting

> Based on nfs-quota-agent v0.7.1 (released 2026-12-27) · checked 2026-12-28

A summary that leads from a PV status reason or a symptom to its cause, a check and a fix. For every command and the background see the v0.7.1 original ([English](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting.md), [한국어](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting_ko.md)). Zero pods after install, per-filesystem checks and upgrade notes are in [Operations & Monitoring](/oss/en/nfs-quota-agent/operations). The check commands below only read; fixes may change the cluster or the host. The commands were not run to verify them for this site.

## Start here

Run the read-only `nfs-quota-agent doctor` first ([CLI Reference](/oss/en/nfs-quota-agent/cli-reference)), then read the status and reason of the PV. The names below are those of a release called `nfs-quota-agent`; with several NFS server nodes pick the pod on the node that holds the volume.

```bash
NS=nfs-quota-agent
POD=$(kubectl -n $NS get pod -l app.kubernetes.io/name=nfs-quota-agent -o jsonpath='{.items[0].metadata.name}')
PV=<pv-name>
kubectl get pv $PV -o jsonpath='{.metadata.annotations.nfs\.io/quota-status}{"\t"}{.metadata.annotations.nfs\.io/quota-status-reason}{"\t"}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}'
kubectl -n $NS logs $POD | grep -F "$PV"
```

```bash
# On the NFS server node
EXPORT=<export-directory-on-the-node>      # chart value nfsExport.hostPath, default /data
MNT=$(findmnt -no TARGET -T "$EXPORT")
DIR=$EXPORT/<directory-of-the-volume>
```

The reason is set only while the status is `failed`. Treat an unknown or missing reason like `EnforcementFailed`. A full sync every `config.syncInterval` (30s by default) looks at failed PVs again, and a successful apply removes the reason. The annotations stay while the agent is down or after it is uninstalled.

## Status reasons

These are all ten values of `nfs.io/quota-status-reason`. Whether a limit is in force for each is in the table of the [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide). The same value shows as `FAILED <reason>` in `status`, in the metric `nfs_quota_agent_pv_status{reason}`, in the `NFSQuotaPVFailed` alert and in the `failingClaims` of a `QuotaPolicy`.

### LimitsNotEnforced

**Cause**: The filesystem has no quota or does not enforce limits: XFS/ext4 mounted without `prjquota`, enforcement OFF, btrfs quotas not enabled, an old mount still held by the running pod, or missing `quota_tree`/`quota_v2` modules for ext4. The agent applies nothing and is not Ready while this holds.

**Check**

```bash
findmnt -T "$EXPORT" -o TARGET,FSTYPE,OPTIONS
sudo xfs_quota -x -f -c 'state -p' "$MNT"   # XFS / ext4: "Enforcement: ON"
sudo btrfs qgroup show "$MNT"               # btrfs
modinfo quota_tree && modinfo quota_v2      # ext4 only
```

**Fix**: Turn `prjquota` on. If an unmount is needed, take the agent pod off the node first (a `remount` does not turn it on; [procedure](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/README.md#enabling-project-quota)). For ext4 use `sudo modprobe -a quota_tree quota_v2`, or `sudo quotaon -P "$MNT"` when the feature is already there; for btrfs `sudo btrfs quota enable "$MNT"`. The next full sync applies the limits.

### UnsafeShrinkRejected

**Cause**: The new limit is below usage, or usage could not be read: PV capacity or `maxQuota` was lowered, a smaller PVC was recreated over retained data, the report failed, or the directory could not be measured. `not measured yet` in the log means it is waiting to be measured, not that it is too large.

**Check**

```bash
kubectl -n $NS logs $POD | grep -E "current usage is unsafe or unknown|not measured yet|already holds .* requested for PV"
kubectl get pv $PV -o jsonpath='{.spec.capacity.storage}{"\n"}'
sudo du -sh "$DIR"
```

**Fix**: If it says `not measured yet`, wait. Otherwise free space or raise the PV capacity or the `QuotaPolicy` bound. Deleting files to free space cannot be undone: confirm with the volume owner and keep a backup first. If the report fails, fix that error first. A refused directory is measured again 30 seconds to 5 minutes later.

### EnforcementFailed

**Cause**: Setting or reading back the limit failed, or an error no other reason covers. The log tells which: `project identity conflict`, `failed to add project`, `failed to set quota limit`/`failed to initialize project`, btrfs `is not a btrfs subvolume`, `invalid path`/`invalid projectName`, `read-back verification failed`, `check path`.

**Check**

```bash
ls -ld "$DIR"
sudo cat /etc/projects /etc/projid
sudo xfs_quota -x -c 'report -p -h' "$MNT"   # XFS
sudo repquota -P -s "$MNT"                   # ext4
sudo btrfs subvolume show "$DIR"             # btrfs
```

**Fix**: Fix what the log names; for btrfs, create the volume as a subvolume. For a `project identity conflict`, follow the text after `(not taking over:`. **Do not remove mapping lines before you know whose they are**: they may belong to a live volume or an administrator's project. For `still uses the mapping`, leave the files alone and recreate one of the two PVs with another path or project name. Deleting a PV/PVC can delete data depending on the reclaimPolicy, so check first. For `was not derived by this agent` and lines in another form, ask their owner. If you must edit, do it while nothing is being provisioned, back the files up and edit in place (no `sed -i` or `mv`; [original](https://github.com/dasomel/nfs-quota-agent/blob/v0.7.1/docs/troubleshooting.md#enforcementfailed)).

### FilesystemUnavailable

**Cause**: The directory of a limited volume was deleted, renamed or moved on the NFS server. Seen only in a `QuotaPolicy` status, the directory is not on this node.

**Check**

```bash
kubectl -n $NS logs $POD | grep -F "Directory does not exist"
ls -ld "$DIR"; findmnt -T "$EXPORT"
```

**Fix**: Restore the directory (on btrfs as a subvolume). If the volume is no longer wanted you can delete the PV and PVC, but **deletion cannot be undone and may remove remaining data depending on the reclaimPolicy**, so check first.

### UnsafePath

**Cause**: The PV path contains `..` or a symbolic link below the export, is the export itself or outside it, or is not a directory.

**Check**

```bash
kubectl -n $NS logs $POD | grep -F "PV path refused"
namei -l "$DIR"
```

**Fix**: Point the PV at a real directory inside the export: replace the link with a real directory or create a PV with the right path. A limit set earlier stays.

### PathOverlap

**Cause**: The directory contains another Bound PV's (including one being deleted, and `hostPath`/`local` PVs on this node), or a path outside `config.nfsServerPath` lands on another PV's directory through the last-element mapping.

**Check**

```bash
kubectl -n $NS logs $POD | grep -E "PV path refused|does not match server path prefix"
```

**Fix**: Give the volumes directories that do not overlap, or correct `config.nfsServerPath`. On XFS/ext4 a PV naming a directory already applied to a basename-mapped PV stays `EnforcementFailed` until that PV is deleted or re-pointed (check the reclaimPolicy before deleting).

### PolicyUnavailable

**Cause**: The agent could not read the `QuotaPolicy` objects or PVC labels, and what it would apply without them differs from the limit in force, so it left it. Causes are a temporary API error or missing RBAC; a missing CRD alone does not cause it.

**Check**

```bash
kubectl -n $NS logs $POD | grep -E "Cannot read QuotaPolicy|Failed to list PersistentVolumeClaims|governing policy is unknown"
kubectl auth can-i list quotapolicies.quota.nfs.io --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl auth can-i list persistentvolumeclaims --all-namespaces --as=system:serviceaccount:$NS:nfs-quota-agent
```

**Fix**: Restore API access, or upgrade the release with `quotaPolicy.enabled=true` to get the RBAC back. With the feature off, `no` from `can-i` is expected.

### ProjectIDExhausted

**Cause**: No free project ID was found (XFS/ext4, 4096 probes after a collision). It points at damaged mapping files rather than a full ID space. No Event is emitted.

**Check**

```bash
kubectl -n $NS logs $POD | grep -E "Project ID collision|no available project ID"
sudo wc -l /etc/projects /etc/projid
```

**Fix**: Repair the mapping files. **Removing the wrong line breaks another volume's limit mapping**: back up both files first and do not change lines you have not identified.

### StorageClassBindingPathFallbackRejected

**Cause**: A `QuotaPolicy` restricted by `storageClassNames` governs the volume, but the PV path is not under `config.nfsServerPath`.

**Check**

```bash
kubectl -n $NS logs $POD | grep -F "path mapping used basename fallback"
kubectl get pv $PV -o jsonpath='{.spec.storageClassName}{"\t"}{.spec.nfs.path}{.spec.csi.volumeAttributes}{"\n"}'
kubectl -n $NS get daemonset nfs-quota-agent -o jsonpath='{.spec.template.spec.containers[0].args}{"\n"}'
```

**Fix**: Set `config.nfsServerPath` to the server path of the export and upgrade the release; also check whether the PV points outside it.

### HAStandby

**Cause**: This instance is on HA standby and changed nothing; usually seen only in `QuotaPolicy` status. The marker file is absent, or `ha.activeFile` is a host path that does not exist in the container.

**Check**

```bash
kubectl -n $NS logs $POD | grep -E "HA standby|HA active marker"
kubectl -n $NS get daemonset nfs-quota-agent -o jsonpath='{.spec.template.spec.containers[0].args}{"\n"}'
```

**Fix**: Check the active instance. Create or remove the marker only through the HA tool and keep its path under `state.path` (HA section of [Operations & Monitoring](/oss/en/nfs-quota-agent/operations)).

## QuotaPolicy condition reasons

Apart from PV reasons, `status.conditions[].reason` of a `QuotaPolicy` takes the values below. The reasons in `failingClaims` are the status reasons above.

| Condition | Reasons | What to look at |
|---|---|---|
| `Ready` | `SelectorValid`, `SelectorInvalid` | For `SelectorInvalid`, fix the selector |
| `Applied`, `Degraded` | `AllClaimsApplied`, `PartiallyApplied`, `NoMatchingClaims` (`NotYetReconciled` is defined but v0.7.1 code never sets it) | `failingClaims` for `PartiallyApplied`, the selector for `NoMatchingClaims` |
| `Drifted` | `QuotaDriftDetected`, `NoDrift`, `DriftCheckUnavailable` | `DriftCheckUnavailable` means the report was unreadable, not healthy |
| `LimitRangeConflict` | `ExceedsLimitRangeMax`, `BelowLimitRangeMin`, `MinQuotaBelowLimitRangeMin`, `WithinLimitRange`, `NoLimitRange` | Align the policy with the namespace LimitRange |
| `StorageClassBinding` | `StorageClassBindingBound`, `StorageClassBindingNoMatchingPV`, `StorageClassBindingPathFallbackRejected` | The PV `storageClassName` and path |

## Symptoms without a status reason

### Limits show as `unknown`

A dashboard **Limit unknown**, `unknown` in the CLI or `nfs_quota_report_available 0` means the limits could not be read, not that there are none. Meanwhile usage alerts cannot fire for those volumes and firing ones resolve. Causes: the report command failed, no privilege (`report_denied`; run as root on the host), enforcement off (`not_enforced`), limits recorded under another path (`path_mismatch`; run inside the pod), unreadable `/etc/projects` or `/etc/projid`, or an undetected filesystem. It clears at the next refresh once fixed.

```bash
kubectl exec -n $NS $POD -- /nfs-quota-agent status --path=/export --all
kubectl logs -n $NS $POD | grep 'Quota limits'
ls -l /etc/projects /etc/projid
```

### PV information or policies cannot be read

`PV unknown`, `cannot list PersistentVolumes` or a `500` from `/api/policies` and `/api/violations` is a failed read, not an empty result. Check RBAC, API server access and timeouts (5 seconds for the PV list). A deletion refused with `scan_failed` removed nothing.

```bash
kubectl auth can-i list persistentvolumes --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl auth can-i list limitranges --all-namespaces --as=system:serviceaccount:$NS:nfs-quota-agent
kubectl get --raw=/readyz
```

### Other symptoms

| Symptom | Cause and check | Fix |
|---|---|---|
| PV has no status | No agent on the node, PV not `Bound` or other provisioner, directory not on this node, standby, waiting to be measured, or no path or capacity. `kubectl get pv $PV -o yaml` and the log | Fix placement or configuration; no status never means enforced |
| A write goes past the limit | ext4 does not enforce hard limits for root (`CAP_SYS_RESOURCE`). `sudo exportfs -v` | Keep `root_squash` and run non-root; otherwise check `LimitsNotEnforced` |
| The chart refuses values | Value validation; the key named in the error | Unquoted `false`, absolute host paths, durations like `30s` |

## Alerts

Conditions and severities are in [Operations & Monitoring](/oss/en/nfs-quota-agent/operations); this lists only where to look when one fires.

| Alert | Where to look |
|---|---|
| `NFSQuotaUsageHigh`, `NFSQuotaUsageExceeded` | Free space or raise capacity. Deleting files cannot be undone: confirm with the owner and back up first |
| `NFSQuotaAgentDown` | Pod state and the `/ready` body |
| `NFSQuotaPVFailed` | The status reason section named by the `reason` label |
| `NFSQuotaLimitsNotEnforced` | `LimitsNotEnforced` |
| `NFSQuotaEnforcementUnknown` | Log `Could not determine whether quota limits are enforced`, `state -p` |
| `NFSQuotaSyncStale` | Log `quota sync failed`, `/ready` |
| `NFSQuotaUsageSampleStale` | A hung or slow report or directory walk; a hung command stops sampling until restart |
| `NFSQuotaVerificationFailing` | Log `read-back verification failed`, `EnforcementFailed` |
| `NFSQuotaLimitsUnknown` | The `unknown` symptom above |

## Events

With `events.enabled`, created in namespace `default`; they expire. When each is emitted is in the [Features & CRD Guide](/oss/en/nfs-quota-agent/feature-guide).

| Event | What to do |
|---|---|
| `QuotaApplied` | Nothing |
| `QuotaApplyFailed` | Read the PV status reason |
| `QuotaVerificationFailed` | `EnforcementFailed` |
| `QuotaShrinkRejected` | `UnsafeShrinkRejected` |
| `PolicyClamped` | `maxQuota` lowered the limit; change the policy if unwanted |
| `PolicyRejected` | `StorageClassBindingPathFallbackRejected` |
| `QuotaDrifted` | Compare with the quota report and find who changed it; restart the agent to apply again |
| `UsageAboveLimit` | Already over when applied; raise capacity, or clean up after the owner confirms |
| `QuotaNearLimit`, `QuotaExceeded` | As for the usage alerts |

## Known issues in v0.7.1

### Mapping files revert to a backup ([#359](https://github.com/dasomel/nfs-quota-agent/issues/359))

Start-up recovery restores `/etc/projects` or `/etc/projid` from the `.bak` in the state directory when the file is empty or malformed. So when a removal (such as `cleanup`) empties a file, the next restart brings the removed lines back; and a line malformed much later can replace the whole file with an old backup, dropping lines added since. The log says `Detected truncated/corrupt project file, restoring from backup`. The fix ([PR #360](https://github.com/dasomel/nfs-quota-agent/pull/360)) is on main only and not released.

**Keep your own copy of both files before changing them**, and check their content again after a restart that follows a cleanup.

```bash
kubectl -n $NS logs $POD | grep -F "restoring from backup"
sudo cat /etc/projects /etc/projid
```

### Open issues

- [#340](https://github.com/dasomel/nfs-quota-agent/issues/340): in some cases (a report cut mid-way, translated `repquota` output, the host CLI without `prjquota`, among others) unreadable limits can read as “no quota”. This is reporting only; what the agent enforces does not change.
- [#316](https://github.com/dasomel/nfs-quota-agent/issues/316): `cleanup` follow-ups, including ext4 read-back gaps, a wrong `--path` not being caught without an applied PV, and no lock against a running agent. **`cleanup --dry-run=false` removes limits and mapping lines**, so read the dry run and check `--path` first ([Optional Features Guide](/oss/en/nfs-quota-agent/features)).
