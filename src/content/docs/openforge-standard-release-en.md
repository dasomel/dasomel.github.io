---
title: Release Standard
description: Semantic Versioning, a version compatibility inventory, paired English/Korean changelogs, a release guide, and a checklist.
project: OpenForge
path: openforge/standards/release
order: 1033
lastModified: 2026-12-11
---

# Release Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Use a predictable release lifecycle and keep release artifacts traceable.

## Core Rules

- **Versioning**: use Semantic Versioning (`MAJOR.MINOR.PATCH`) where it fits and document breaking changes clearly. When several artifacts carry versions (application, image, Helm chart, CLI, base image, deployment bundle), keep one authoritative compatibility inventory such as `VERSIONS.md` and validate drift automatically where practical.
- **Changelog**: keep `CHANGELOG.md` and `CHANGELOG-ko.md` as a semantically synchronized pair.
- **Release guide**: projects with non-trivial packaging document version bumping, artifact build, signing/provenance, registry publication, verification, and rollback/recovery in `RELEASING.md` / `RELEASING-ko.md`.

## Release Checklist

- CI passes on the release commit
- Security/dependency checks reviewed
- Version updated consistently, and the compatibility inventory when applicable
- Changelog and English/Korean release notes prepared
- Artifacts published from a known commit
- Image/package provenance and SBOM produced when applicable; artifact digests recorded when practical
- Rollback/recovery notes documented when applicable

## Status in OpenForge Itself

The OpenForge repository has a `release-rust.yml` workflow that, on a `v*` tag push, publishes the `openforge` binary for Linux/macOS (amd64 and arm64) with SHA-256 files as a GitHub Release. As of this check no release tag exists yet, so the CLI is built from source (see the [Maturity Assessment CLI](/oss/en/openforge/assessment)). Security requirements at the release boundary follow the [Release Security standard](/oss/en/openforge/standards/release-security).

## Canonical Source

- [Release Standard](https://github.com/dasomel/openforge/blob/main/docs/release.md)
