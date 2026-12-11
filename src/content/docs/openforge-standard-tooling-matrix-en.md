---
title: Engineering Tooling Matrix
description: OpenForge default tools and minimum CI checks per language and area, plus tool selection rules.
project: OpenForge
path: openforge/standards/tooling-matrix
order: 1016
lastModified: 2026-12-11
---

# Engineering Tooling Matrix

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

This matrix defines OpenForge **defaults**. A project may choose an alternative when justified by its language, framework, or operational constraints; record significant deviations as an ADR.

| Area | Preferred baseline | Minimum CI check |
|---|---|---|
| Go | `gofumpt`, `go vet`, `go test`; `staticcheck` when adopted | formatting + vet + test |
| TypeScript / JavaScript | project-approved formatter/linter (for example Biome or ESLint + Prettier) | format + lint + typecheck + test |
| Python | Ruff + pytest; mypy/pyright when typing requires it | lint + typecheck when used + test |
| Rust | `rustfmt`, `clippy`, `cargo test` | fmt + clippy + test |
| Shell | `shfmt`, ShellCheck | format + static analysis |
| Markdown | markdownlint or equivalent | naming/pair checks + lint when enabled |
| YAML | yamllint or equivalent | syntax + lint |
| Dockerfile | hadolint or equivalent | lint + image build |
| Containers | Trivy or equivalent | vulnerability scan |
| Helm | `helm lint`, schema/render validation | lint + render validation |
| Kubernetes manifests | kubeconform/kubeval or equivalent | schema validation |
| Terraform | `terraform fmt`, `terraform validate`, optional TFLint | fmt + validate |

## Selection Rules

1. Prefer deterministic CLI tools that run without an IDE.
2. Pin versions for tools used by CI.
3. Run the same essential checks locally and in CI.
4. Fail CI on formatting drift rather than silently rewriting files.
5. Keep tool configuration in the repository.
6. Avoid adding a tool merely because it is popular; explain its engineering value.
7. Generated artifacts must be reproducible from source.

## Go Example

For Go repositories, `gofumpt` is the formatting baseline rather than direct `gofmt` invocation. The approved distribution may be selected per project, including the `dasomel-dev/gofumpt` fork where explicitly required.

## Code Graph Example

For repositories where architecture or AI-assisted change-impact analysis benefits from graph data, add a reproducible graph-generation step using an appropriate `codegraph`, `graphify`, or equivalent tool. The graph is derived data and never the authoritative architecture record.

## Canonical Source

- [Engineering Tooling Matrix](https://github.com/dasomel/openforge/blob/main/docs/tooling-matrix.md)
