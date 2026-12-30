---
title: Development, Verification and Decisions
description: Toolchain, quality gate, test layout, supply-chain checks, ADR 0001 and 0002, and the roadmap.
project: oss-agent-toolkit
path: oss-agent-toolkit/development
order: 1906
lastModified: 2026-12-30
---

# Development, Verification and Decisions

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

## Toolchain and dependencies

- Rust 1.100 or later is required; with rustup, `rust-toolchain.toml` selects 1.100.1 (with clippy and rustfmt). A Cargo without the rustup proxy (for example Homebrew) ignores that file.
- The MCP runtime uses the official `rmcp` SDK (pinned at 3.17.0). Other main dependencies are `clap`, `tokio`, `serde`, `jiff`, `rustix`, `schemars` and `url`.
- The former Python implementation and packaging metadata were removed, so no Python interpreter is needed.
- There are three binaries: `oss-agent-toolkit-mcp` (MCP server), `oss-agent-eval` (evaluation) and `oss-workbench` (Workbench).

## Quality gate

The `Makefile` is the single definition of the gate, and CI only calls its targets.

```bash
make verify              # fmt check, clippy -D warnings, tests, release build (all --locked)
make supply-chain-check  # cargo-deny advisories and sources; needs cargo-deny and network
```

The `Rust MCP Validation` GitHub Actions workflow runs `make verify` on the pinned toolchain, and a separate job installs `cargo-deny` 0.20.2 and runs `make supply-chain-check`.

## Tests

Rust tests use synthetic fixtures and need no network, API key or real OpenForge checkout. `tests/` covers the source contract (`contract`), the exposure allowlist (`exposure`), provenance (`provenance`), queries (`queries`), the stdio transport (`stdio`), input validation (`validation`), asset validation (`assets`), the evaluation harness (`eval_*`) and the Workbench (`workbench*`). `mcp/tool-registry.json` holds the tool and resource list (contract version 0.3.0) and is checked against a schema.

## Decision records

| ADR | Decision |
|---|---|
| 0001 OpenForge owns canonical portfolio knowledge (Accepted, 2026-12-23) | OpenForge is the only source of registry, ontology, relationships, capabilities, milestones and governance data. The toolkit owns prompts, skills, the MCP server and query contracts, client examples and validation and evaluation of agent assets. AI-derived changes stay proposals until reviewed and merged in OpenForge |
| 0002 Local Workbench approval workflow (Accepted, 2026-12-23) | A single-maintainer local CLI: an append-only audit log as the only record, patch export by editing the source text, relationship addition and status change only, no direct writes to OpenForge ([Workbench](/oss/en/oss-agent-toolkit/workbench)) |

## Roadmap

| Stage | Status |
|---|---|
| M0 Foundations | Complete: repository structure, Apache-2.0, prompts, skill, schemas, CI validation, client guidance |
| M1 OpenForge contract discovery | Complete for MCP v1: source versions, fields and exposure boundaries documented; legacy evidence and raw agent audit excluded |
| M2 Read-only MCP | Implemented, validated in CI: fixed allowlist, path containment, size limits, provenance and freshness |
| M3 Evaluation and compatibility | In progress: live Claude Code validation and the evaluation harness are done; a Codex model run, the AGY interface check and the human-review rubric remain |
| M4 Maintainer Workbench | In progress: workflow definition and local CLI prototype done; validation in real use remains |

Non-goals for the initial releases are write-capable MCP tools, model-provider API integration in the server, replacing the OpenForge registry or public dashboards, and a generic issue or PR dashboard. Deployment is designed to grow from local prompts and skills → a local stdio MCP → an optional remote Streamable HTTP deployment with authentication and tenant isolation → Workbench integration; today it is at the local stdio stage.

## Canonical Source

- [Makefile](https://github.com/dasomel/oss-agent-toolkit/blob/main/Makefile)
- [docs/decisions](https://github.com/dasomel/oss-agent-toolkit/tree/main/docs/decisions)
- [Roadmap](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/roadmap.md)
