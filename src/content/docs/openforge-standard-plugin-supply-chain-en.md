---
title: Plugin Supply-Chain Intake Standard
description: Accepting external AI agent plugins, skills, and hooks through immutable identity, integrity, static inspection, and quarantine/revocation.
project: OpenForge
path: openforge/standards/plugin-supply-chain
order: 1026
lastModified: 2026-12-28
---

# Plugin Supply-Chain Intake Standard

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

Every externally sourced AI agent plugin, skill, hook, script, and repository is **untrusted input** until it passes an explicit intake policy ([ADR-0004](/oss/en/openforge/adr)). Repository ownership, organization name, star count, publisher identity, or popularity is never sufficient proof of trust.

## Four Properties of the Trust Model

| Property | Required evidence |
|---|---|
| Source identity | Repository URL + immutable commit/tag reference |
| Content integrity | Content digest/checksum or equivalent immutable artifact identity |
| Dependency integrity | Lockfile/manifest + checksums where supported |
| Executable behavior | Static inspection of hooks, scripts, and install/build commands |

A trusted source does not make untrusted executable content safe.

## Core Rules

- **Intake record**: each accepted plugin keeps a recoverable record of source revision, content digest, dependencies, installer version, assessment (static policy, network policy, approver/time), and a known-good revision for rollback.
- **Resolution order**: pre-approved offline trusted catalog → immutable commit/digest from an approved source → independently verified signed/tagged release → mutable branch/tag only through an auditable exception. Unpinned branch heads such as `main` or arbitrary version ranges are not accepted without an explicit exception.
- **Static inspection**: lifecycle scripts and install hooks, executable files, commands that fetch and run remote content, dynamic command construction, access to credentials/kubeconfig/cloud metadata, writes outside the install boundary, hard-coded external endpoints, persistence mechanisms, and obfuscated payloads.
- **Network boundary**: run with no credentials by default, a registry allowlist, and failure on unexpected outbound destinations.
- **Quarantine and revocation**: keep a denylist/quarantine keyed by immutable revision and content digest. Removing only the repository name is not enough.
- **Offline catalog**: fail closed when the requested plugin is absent from the catalog or the digest does not match (`templates/offline/trusted-plugin-catalog.yml`).
- **Change management**: plugin updates that alter dependencies, executable hooks, release behavior, or security boundaries are Class C/D and review previous/new identity, content and hook diffs, cooling status, and rollback identity.

## Relationship to Agent Skill Distribution

The install, update, rollback, verify, and offline-snapshot path for catalog-pinned agent skills is the Skill Distribution Phase 2 proof of concept described in the [Agent Skills standard](/oss/en/openforge/standards/agent-skills). General dependency governance, cooling, provenance, and rollback remain authoritative in the [Supply Chain Security standard](/oss/en/openforge/standards/supply-chain).

## Canonical Source

- [Plugin Supply-Chain Intake Standard](https://github.com/dasomel/openforge/blob/main/docs/plugin-supply-chain.md)
