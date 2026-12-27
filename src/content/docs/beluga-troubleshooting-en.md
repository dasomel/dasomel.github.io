---
title: Troubleshooting Guide
description: Causes and responses for disk pressure from CDC replication-slot WAL, Flink HA crash loops after an unclean shutdown, hook-only changes, TLS and Colima issues.
project: Beluga
path: beluga/troubleshooting
order: 1504
lastModified: 2026-12-27
---

# Troubleshooting Guide

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

These are failures that actually happened and the procedures recorded for them in the repository. The originals are `docs/runbooks/cdc-slot-wal-retention.md`, `docs/colima-single-node.md`, `docs/mistakes-log.md` and `research/incidents/`. By the repository's rules, recovery steps that change the cluster need incident authorization first.

## 1. A CDC replication slot holds WAL until the disk fills

- **Symptom**: on 2026-11-12 the Debezium slot of a nearly idle `shop` DB retained 22.85GB of WAL, and disk pressure evicted pods in large numbers. A surge of Debezium Connect logs on the node filesystem was also found, but which filesystem crossed the eviction threshold first is not established.
- **Prevention in v0.2.0**: a 10 s Debezium heartbeat, CNPG `max_slot_wal_keep_size=1GB` (a lagging slot is then invalidated and needs a re-snapshot), Connect logging to console with bounded ephemeral storage, and CDC WAL alerts such as `ReplicationSlotRetainedWALHigh`.
- **Check (read-only)**: `bash tests/29-cdc-slot-wal-retention.sh` checks the heartbeat settings, slot state and retained WAL (below 1GiB), Connect log size, node DiskPressure and free space (at least 20%).
- **Recovery rules**: do not drop or advance the slot, do not reset Connect offsets, do not delete `pg_wal` files. Free unrelated space so Kafka and Connect come back, confirm that `confirmed_flush_lsn` advances and retained bytes drop, and only then have an authorized operator run `CHECKPOINT`. If `wal_status=lost`, stop automatic recovery and re-snapshot under a separately approved plan.

```sql
SELECT slot_name, active, wal_status, confirmed_flush_lsn,
       pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) AS retained_bytes
FROM pg_replication_slots WHERE slot_name = 'beluga_shop_slot';
```

## 2. Flink JobManager crash loop after an unclean shutdown

- **Symptom**: after a host power loss on 2026-11-13 the JobManager kept restarting on an unreadable HA checkpoint handle. SeaweedFS `fs.verify /buckets` found 4 damaged files out of 24,577, all Flink checkpoints.
- **Cause**: Flink Kubernetes HA in v0.2.0 keeps checkpoints on SeaweedFS and resumes from them on restart, but it cannot recover automatically when the handle itself is unreadable (#412). There is no Flink alert yet either.
- **Operator recovery**: back up the three `flink-cluster-<jobid>-config-map` ConfigMaps in the `streaming` namespace, remove only the `checkpointID-…` key that points to the unreadable object, then delete the JobManager pod. Jobs restart without checkpoint state from the Kafka group offsets, so this is a **state-discarding recovery**. Do not remove arbitrary checkpoint keys.

## 3. A commit that changes only hooks is not applied

- **Symptom**: the WAL fix changed only hooks, the Application stayed `Synced`, and the controller logged `Skipping auto-sync: application status is Synced` without re-running the hooks (#404).
- **Fix**: since v0.2.0 both charts render a `*-hook-revision` ConfigMap with a SHA-256 per hook, so a hook-only change leads to OutOfSync and a full automated sync. `scripts/ci/check-hook-revisions.py` checks this offline. After pushing a commit, use refresh only, and do not patch `operation` by hand while an automated sync may be running.

## 4. A resource you changed directly is reverted

Both Applications run with `selfHeal: true`. Commit and push the change you want. To tell "it renders" apart from "it works", the repository keeps separate `tests/` that query real cluster state.

## 5. HTTPS certificate errors

Every service certificate comes from the cluster's internal CA. Add the CA to your trust store or pass it with `curl --cacert`. macOS system curl consults the login keychain, so it may keep trusting the internal CA even when you try to isolate trust roots; that is why the negative TLS check in `tests/10` uses OpenSSL with a public-root bundle.

## 6. Issues specific to Colima single node

- **`tests/01` fails**: the expected node count defaults to 4, so pass `EXPECTED_NODES=1`. A Pending pod still fails regardless.
- **cilium-operator Pending**: the default two replicas compete for a hostPort on one node. In that lab it was reduced to one with `helm upgrade ... --reuse-values --set operator.replicas=1` (a lab-only change, not a GitOps chart change). Do not blindly rollout-restart the operator on a single node.
- **`tests/31` fails**: running it within about a minute of the monitoring pods starting fails before scrapes and Watchdog are ready. Wait for readiness first.
- **Gateway unreachable**: under vz there was no route from macOS to the MetalLB VIP, so the operator worked around it with socat relays inside the VM and loopback DNS. The repository does not manage this setup, and it has to be recreated after a VM restart.
