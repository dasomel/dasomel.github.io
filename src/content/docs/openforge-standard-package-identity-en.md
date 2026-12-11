---
title: Package & Artifact Identity
description: Verifying package source, publisher, and namespace against typosquatting, dependency confusion, and namespace takeover.
project: OpenForge
path: openforge/standards/package-identity
order: 1025
lastModified: 2026-12-11
---

# Package & Artifact Identity

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Package names, namespaces, and publisher identities are **part of the supply-chain trust model**.

## Threats to Consider

Typosquatting, dependency confusion, namespace squatting, evil-twin packages/extensions, ownership transfer, unexpected publisher changes, and suspicious low-age or low-download dependencies.

## Requirements

- Verify package source and publisher/namespace identity for new dependencies.
- Never resolve an internal/private dependency from a public registry merely because the public name matches.
- Review ownership, namespace, and publisher changes for security impact.
- Apply cooling/review to newly published packages where practical.
- Record immutable package identity and integrity metadata.
- Prefer approved registries/mirrors for release builds.
- Quarantine known-malicious or withdrawn packages.

## Developer Tooling

The same rules apply to IDE extensions, agent plugins, CLI tools, and registry artifacts. Integrity controls such as checksum/digest pinning and signing are covered by the [Supply Chain Security standard](/oss/en/openforge/standards/supply-chain) and the [Release Security standard](/oss/en/openforge/standards/release-security).

## Canonical Source

- [Package and Artifact Identity](https://github.com/dasomel/openforge/blob/main/docs/package-identity.md)
