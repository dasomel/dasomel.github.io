---
title: Engineering Tooling Standard
description: Go formatting baseline, language toolchains, code graphs, AI-assisted development guidance, command surface, and tool selection principles.
project: OpenForge
path: openforge/standards/tooling
order: 1015
lastModified: 2026-12-11
---

# Engineering Tooling Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge defines preferred tools for repeatable code quality, codebase understanding, and engineering automation. Tooling is **language-aware**: apply the rules that match the project rather than forcing one stack onto every repository.

## Go

Use `gofumpt` as the default formatter instead of calling `gofmt` directly. `gofumpt` is a stricter formatter built on top of Go formatting conventions.

```bash
gofumpt -w .
```

For CI:

```bash
test -z "$(gofumpt -l .)"
```

Pin the formatter version or otherwise make the distribution reproducible. `dasomel-dev/gofumpt` is an available stricter fork; use it only when the project intentionally selects that distribution and records the reason.

```text
gofumpt
  ↓
go vet
  ↓
staticcheck (when adopted)
  ↓
go test ./...
```

## Language Toolchains

Use the [Engineering Tooling Matrix](/oss/en/openforge/standards/tooling-matrix) as the default baseline for Go, TypeScript/JavaScript, Python, Rust, Shell, Markdown, YAML, Dockerfile, container, Helm, Kubernetes, and Terraform projects. Project-specific alternatives are allowed when they provide a clear engineering benefit; record significant deviations as an ADR.

## Code Intelligence / Code Graph

For medium and large codebases, maintain machine-readable code structure where it materially improves review, architecture work, and AI-assisted development.

- symbol and dependency graph generation
- package/module relationship analysis
- call/reference navigation
- architectural dependency inspection
- change-impact analysis

Treat tools such as `codegraph` and `graphify` as engineering-analysis tooling, not runtime dependencies. Graph data should be reproducible from source and should not become the authoritative source of architecture. Prefer generating it on demand or in CI unless the repository has a clear reason to check it in.

## Repository Guidance for AI-Assisted Development

AI coding tools may use repository guidance such as `AGENTS.md`, `CLAUDE.md`, `.agent/AGENT.md`, or an equivalent instruction file. Keep it:

- versioned with the repository
- concise and actionable
- consistent with human documentation
- explicit about commands, architecture boundaries, and safety constraints
- free of secrets and credentials

AI-generated changes remain subject to the same tests, review, security, and license requirements as human-authored changes. Instruction layering and verification rules are covered in the [Agent Engineering standard](/oss/en/openforge/standards/agent-engineering).

## Command Surface

For projects with non-trivial build or deployment workflows, provide a discoverable command surface through a `Makefile` or an equivalent such as `just`, `task`, npm scripts, or project-native commands.

```text
setup / bootstrap
format
lint
test
build
check
release
clean
```

Avoid hiding required environment assumptions inside opaque scripts.

## Version and Compatibility Tooling

When the same component version appears in charts, images, manifests, package metadata, or release files, automate consistency checks. A checked-in `VERSIONS.md` or equivalent inventory is preferred for platform projects.

## Tool Selection Principles

- reproducible in CI
- available on Linux and macOS when practical
- scriptable
- open-source or clearly licensed
- pin-able by version
- usable without an interactive session

## Canonical Source

- [Engineering Tooling Standard](https://github.com/dasomel/openforge/blob/main/docs/tooling.md)
