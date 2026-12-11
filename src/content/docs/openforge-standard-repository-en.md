---
title: Repository Standard
description: A predictable OSS repository layout, paired English/Korean root documents, a version authority, and maintainability rules.
project: OpenForge
path: openforge/standards/repository
order: 1011
lastModified: 2026-12-11
---

# Repository Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

An OpenForge-based project starts from a predictable, maintainable repository layout. New contributors should understand how to build, test, secure, and govern the project without reverse-engineering implicit conventions.

## Recommended Layout

```text
project/
├── README.md / README-ko.md
├── LICENSE
├── NOTICE / THIRD-PARTY-LICENSES.md   # when required
├── CONTRIBUTING.md / CONTRIBUTING-ko.md
├── SECURITY.md / SECURITY-ko.md
├── CODE_OF_CONDUCT.md / CODE_OF_CONDUCT-ko.md
├── CHANGELOG.md / CHANGELOG-ko.md
├── VERSIONS.md                        # when multiple versions/targets matter
├── .env.example                       # when environment configuration exists
├── .editorconfig, .gitignore
├── .github/
├── docs/
├── src/ or an application-specific source tree
├── tests/                             # when applicable
└── Makefile                           # when a common command surface is useful
```

## Rules

- Use lowercase kebab-case repository names where applicable.
- Keep generated artifacts out of source control unless they are deliberate release assets or required checked-in generated sources.
- Keep configuration examples safe and secret-free.
- Keep one authoritative source for versions and compatibility; use `VERSIONS.md` when drift across manifests, charts, images, or deployment targets matters.
- Version architecture and lifecycle documents with the project.
- Add a small Makefile or equivalent command runner when it materially improves discoverability and reproducibility.
- Add release, legal, and third-party artifacts when the distribution model requires them.
- Add repository-local AI guidance when AI-assisted development is part of the workflow.
- Infrastructure projects may split common docs from target-specific guides (`docs/common/`, `docs/vagrant/`, `docs/cloud/`, `docs/airgap/`), without duplicating common rules per target.

## Exceptions and Template Principle

Third-party, vendored, generated, or upstream-contract files may keep their original names. Reusable templates are **adaptable baselines**, not drop-in configuration ([ADR-0010](/oss/en/openforge/adr)), and repository configuration changes are treated as behavior changes that follow the impact analysis in the [Change Management standard](/oss/en/openforge/standards/change-management).

## Canonical Source

- [Repository Standard](https://github.com/dasomel/openforge/blob/main/docs/repository.md)
