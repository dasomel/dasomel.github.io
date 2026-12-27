---
title: "ldapium 0.4.1: The 0.4.0 Security and Data-Safety Changes, Plus Follow-up Fixes"
description: "Upgrading from 0.3.3 or older requires action: what 0.4.1 fixes, the big changes of 0.4.0, the upgrade order, how to install it, and the problems that are still not fixed"
pubDate: 2026-12-28
tags: ["ldapium", "Release", "OpenLDAP", "LDAP", "Kubernetes", "Security", "Open Source"]
projects: ["ldapium"]
featured: false
draft: true
---

[ldapium 0.4.1](https://github.com/dasomel/ldapium/releases/tag/v0.4.1) is out. It adds a data-safety and security patch on top of the security and data-safety changes of [0.4.0](https://github.com/dasomel/ldapium/releases/tag/v0.4.0). There are no new settings, and the OpenLDAP version (`appVersion`) stays `2.6.16`.

ldapium is a project for deploying and operating OpenLDAP as a server image, an optional web UI, and a Helm chart.

> **Before you update:** upgrading from 0.3.3 or older **requires action**. Changing only the image leaves some problems in place. A multi-provider cluster on 0.4.0 must keep writes stopped for the whole rollout. A standalone install on 0.4.0 has nothing extra to do.

## What 0.4.1 fixes

- **A catching-up node could make a peer believe it had received entries that were never sent.** This was one cause of acknowledged entries disappearing silently ([#545](https://github.com/dasomel/ldapium/issues/545), still open). The image carries a third OpenLDAP patch, which has to be on every node. It does not repair entries already lost; its limits are in the [change record](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits).
- **A new or rebuilt node could stay closed although its first copy was complete** ([#552](https://github.com/dasomel/ldapium/issues/552), affects 0.4.0).
- **Security**: the Debian `trixie-slim` base of both images is re-pinned, bringing the fixes for glibc (CVE-2026-136270), zstd (CVE-2026-124851) and shadow (CVE-2026-150246). None is known to be reachable from ldapium. Security updates of dependencies and base images no longer wait seven days.

## The big changes in 0.4.0

**Data safety**

- **Lost changes caused by the session log (#524)**: with the settings created up to 0.3.3, a provider that had been down could miss changes permanently, with equal `contextCSN` and no alert. **Existing multi-provider clusters have to be migrated by hand.** Upgrading does not change stored settings. Single-replica installs are not affected.
- **When a new directory is created (#528)**: serverID 1 creates one only when every peer is proven empty. A new cluster is usable only after the last node has started.
- **Losing the config volume no longer removes the database (#528).**
- **A node is closed during its first copy (#534)**: until the copy is proven complete, it accepts no client operations and replicates to nobody.

**Security**

- A user can no longer write its own `uidNumber`, `gidNumber`, `homeDirectory`, `loginShell`, shadow expiry attributes, or `authzTo`/`authzFrom`. Self-service `chsh` over LDAP stops working. On existing volumes this takes effect only after step 6 below.
- Several operator scripts no longer put LDAP passwords on a command line. Backup files are created owner-only.
- If the replication password contained a double quote or non-ASCII characters, part or all of it could remain in the output of `detect-config-drift.sh` and `export-incident-evidence.sh`. Take new baselines, and check evidence files from earlier versions before you share them.

**Other fixes**

- Fixed a possible slapd crash while stopping (#539).
- Added two alerts that watch replication peers, and a consumer now reconnects to a vanished provider after about 25 seconds instead of about two hours (a frozen provider is not detected).

## Upgrade order

This is a summary; follow the [upgrade documentation](/oss/en/ldapium/upgrading) for the full commands.

### From 0.3.3 or older

Use 0.4.1 as the target version and do all seven steps. **Do not change the order.** The session log has to be removed *before* any node restarts.

1. Take a backup and verify it.
2. Multi-provider: stop writes and compare every node's entries. Keep writes stopped until step 5 is done.
3. Multi-provider: migrate off the session log **before** the upgrade, with the script from a `v0.4.0` or `v0.4.1` checkout (#524).
4. If the replication identity is `prepare` or `dedicated`: do step 6 now, then remove unexpected `authzTo`/`authzFrom` values. Both must happen before the nodes restart.
5. Upgrade, then compare the nodes again.
6. Every existing volume, standalone included: replace the self-service ACL rule on every node and review stored values. Without this the old permissions stay.
7. Backup and evidence files are now owner-only. Check jobs that read them as another user.

### From 0.4.0

A single-node install needs nothing beyond the usual pre-upgrade checks. A multi-provider cluster still runs unpatched nodes during the upgrade, so follow this order.

1. Take a backup and keep it where the retention policy cannot delete it.
2. Stop writes, including logins that write password-policy state.
3. Check that the network between the nodes is healthy.
4. Compare the nodes and repair any difference first.
5. Upgrade, and keep writes stopped until every node runs 0.4.1.
6. Compare the nodes again, then allow writes.

## Install

This is an example for a new installation. **For an existing one, follow the upgrade documentation, not this command.**

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

## Known limitations

**Some problems are still not fixed in 0.4.1.**

- In a multi-provider cluster, restarting one node while others are written to can silently lose acknowledged entries ([#545](https://github.com/dasomel/ldapium/issues/545), only one cause fixed) or bring deleted ones back ([#536](https://github.com/dasomel/ldapium/issues/536)). `contextCSN` ends up equal and nothing alerts you. Stop writes before a restart ([troubleshooting](/oss/en/ldapium/troubleshooting)).
- With a session log, deletes from a node that is catching up may not reach a peer ([#557](https://github.com/dasomel/ldapium/issues/557)). Remove the session log.
- After the clock of the node with the lowest serverID is set back, its new writes may not reach the peers ([#541](https://github.com/dasomel/ldapium/issues/541)). Never step clocks back.
- Renaming a parent entry with many children while a node restarts can leave children missing ([#542](https://github.com/dasomel/ldapium/issues/542)).
- slapd can crash when it is stopped while still starting ([#554](https://github.com/dasomel/ldapium/issues/554)). No data loss is known.
- A consumer that stops reading for longer than `LDAP_WRITE_TIMEOUT` can stop receiving changes until it or the provider restarts ([#546](https://github.com/dasomel/ldapium/issues/546)).
- Deleting an entry on one node while another node changes it can leave the nodes different for good ([#548](https://github.com/dasomel/ldapium/issues/548)).
- With replication identity `admin` (the default) or `prepare`, an admin or replication password containing `"` keeps a node from getting its copy or from starting. Use a password without `"`.

Please report problems on [GitHub Issues](https://github.com/dasomel/ldapium/issues). The full list of changes is in the [CHANGELOG](https://github.com/dasomel/ldapium/blob/v0.4.1/CHANGELOG.md).
