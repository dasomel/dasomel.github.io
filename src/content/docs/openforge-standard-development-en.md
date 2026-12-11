---
title: Development Standard
description: Architecture boundaries, per-language formatting and static analysis, test levels, configuration, and dependencies.
project: OpenForge
path: openforge/standards/development
order: 1014
lastModified: 2026-12-11
---

# Development Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Implementation changes stay small, testable, and reviewable.

## Core Rules

- **Architecture**: define boundaries before implementation and record important decisions as ADRs. Prefer stable domain models over UI-specific APIs, and keep architecture information reproducible from source and configuration.
- **Code quality**: apply language formatters consistently in local development and CI. For Go, `gofumpt` is the baseline rather than direct `gofmt`. Treat generated code and generated analysis artifacts as derived outputs, and add a deterministic command entry point such as a Makefile when the project benefits from one.
- **Code intelligence**: medium and large repositories may use tools such as `codegraph` or `graphify` for architecture understanding and change-impact analysis, but a generated graph never replaces source code or ADRs as the authoritative record.
- **AI-assisted development**: version concise repository guidance such as `AGENTS.md`. AI-generated changes follow the same test, review, security, and license requirements as human changes. The instruction structure is defined in the [Agent Engineering Standard](/oss/en/openforge/standards/agent-engineering).
- **Testing**: use the lowest appropriate level of `Unit → Component → Integration → E2E`, and add E2E tests for critical user journeys. Infrastructure projects keep reproducible regression checks for known integration failures.
- **Operational knowledge**: capture reusable lessons as `Incident → Discriminator → Fix → Regression test → Documentation`.
- **Configuration**: keep environment-specific configuration explicit, commit only safe examples such as `.env.example`, and fail clearly when required configuration is missing.
- **Dependencies**: pin or constrain critical dependencies, review updates, and remove unused ones.
- **Localization**: multilingual applications use translation keys for user-facing strings, and APIs and domain objects stay locale-neutral.

## Canonical Source

- [Development Standard](https://github.com/dasomel/openforge/blob/main/docs/development.md)
