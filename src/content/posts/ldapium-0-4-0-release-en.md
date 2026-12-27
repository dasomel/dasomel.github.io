---
title: "ldapium 0.4.0: A Security and Data-Safety Release"
description: "Upgrading from 0.3.3 requires action: the upgrade order, what changed, how to install it, and the problems that are still not fixed"
pubDate: 2026-12-28
tags: ["ldapium", "Release", "OpenLDAP", "LDAP", "Kubernetes", "Security", "Open Source"]
projects: ["ldapium"]
featured: false
draft: true
---

[ldapium 0.4.0](https://github.com/dasomel/ldapium/releases/tag/v0.4.0) is out. It is a security and data-safety release. The OpenLDAP version (`appVersion`) stays `2.6.16`.

ldapium is a project for deploying and operating OpenLDAP as a server image, an optional web UI, and a Helm chart.

> **Before you update:** upgrading from 0.3.3 **requires action**. Changing only the image leaves some problems in place. As the project is on 0.x, some behavior changes are also breaking.

## Upgrade order

**Do not change the order.** The session log has to be removed *before* any node restarts. This is a summary; follow the [upgrade documentation](/oss/en/ldapium/upgrading) for the full commands.

1. Take a backup and verify it.
2. Multi-provider: stop writes and compare every node's entries. Keep writes stopped until step 5 is done.
3. Multi-provider: migrate off the session log **before** the upgrade (#524).
4. If the replication identity is `prepare` or `dedicated`: do step 6 now, then remove unexpected `authzTo`/`authzFrom` values. Both must happen before the nodes restart.
5. Upgrade, then compare the nodes again.
6. Every existing volume, standalone included: replace the self-service ACL rule on every node and review stored values. Without this the old permissions stay.
7. Backup and evidence files are now owner-only. Check jobs that read them as another user.

## What changed

**Data safety**

- **Lost changes caused by the session log (#524)**: with the settings created up to 0.3.3, a provider that had been down could miss changes permanently, with equal `contextCSN` and no alert. **Existing multi-provider clusters have to be migrated by hand.** Upgrading does not change stored settings. Single-replica installs are not affected.
- **When a new directory is created (#528)**: serverID 1 creates one only when every peer is proven empty. A new cluster is usable only after the last node has started.
- **Losing the config volume no longer removes the database (#528).**
- **A node is closed during its first copy (#534)**: until the copy is proven complete, it accepts no client operations and replicates to nobody.

**Security**

- A user can no longer write its own `uidNumber`, `gidNumber`, `homeDirectory`, `loginShell`, shadow expiry attributes, or `authzTo`/`authzFrom`. Self-service `chsh` over LDAP stops working. On existing volumes this takes effect only after step 6 above.
- Several operator scripts no longer put LDAP passwords on a command line. Backup files are created owner-only.
- If the replication password contained a double quote or non-ASCII characters, part or all of it could remain in the output of `detect-config-drift.sh` and `export-incident-evidence.sh`. Take new baselines, and check evidence files from earlier versions before you share them.

**Other fixes**

- Fixed a possible slapd crash while stopping (#539).
- Added two alerts that watch replication peers, and a consumer now reconnects to a vanished provider after about 25 seconds instead of about two hours (a frozen provider is not detected).

## What stayed the same

`appVersion` is `2.6.16`. Single-node installs do not need the replication work (steps 2 to 4 and comparing nodes), but the backup, the upgrade itself, and steps 6 and 7 apply.

## Install

This is an example for a new installation. **For an existing one, follow the upgrade documentation, not this command.**

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.0 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

## Known limitations

**Some problems are still not fixed in 0.4.0.** All of them concern multi-provider clusters.

- Restarting one node while others are written to can silently lose acknowledged entries ([#545](https://github.com/dasomel/ldapium/issues/545)) or bring deleted ones back ([#536](https://github.com/dasomel/ldapium/issues/536)). `contextCSN` ends up equal and nothing alerts you. Stop writes before a restart ([troubleshooting](/oss/en/ldapium/troubleshooting)). #545 was tested on 0.3.3; that 0.3.3 also has #536 is inferred.
- A consumer that stops reading for longer than `LDAP_WRITE_TIMEOUT` can stop receiving changes until it or the provider restarts ([#546](https://github.com/dasomel/ldapium/issues/546)).
- Deleting an entry on one node while another node changes it can leave the nodes different for good ([#548](https://github.com/dasomel/ldapium/issues/548)).
- Found after the release: a new or rebuilt node can stay closed, without a log line, although its first copy is complete ([#552](https://github.com/dasomel/ldapium/issues/552)). It is rare and no data is lost. If `/var/lib/openldap/data/.first-sync` says `done` and the node is still closed a minute later, restart the container and keep its volumes. If it says `pending`, it is still copying, so do not restart it. It is fixed on main but not in 0.4.0.
- With replication identity `admin` (the default) or `prepare`, an admin or replication password containing `"` keeps a node from getting its copy or from starting. Use a password without `"`. This is also true of 0.3.3.

Please report problems on [GitHub Issues](https://github.com/dasomel/ldapium/issues). The full list of changes is in the [release notes](https://github.com/dasomel/ldapium/releases/tag/v0.4.0).
