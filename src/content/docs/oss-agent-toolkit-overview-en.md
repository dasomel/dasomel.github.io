---
title: oss-agent-toolkit Overview
description: Purpose and current scope of the prompts, skill and MCP server that let AI agents read OpenForge portfolio data read-only.
project: oss-agent-toolkit
path: oss-agent-toolkit/overview
order: 1900
lastModified: 2026-12-30
---

# oss-agent-toolkit Overview

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

**oss-agent-toolkit** is an integration toolkit that lets different agent clients (Claude Code, Codex, ChatGPT Projects, AGY and others) read the portfolio registry in [OpenForge](/oss/en/openforge/overview) the same way. It consists of reusable prompts, a skill and a read-only Model Context Protocol (MCP) server, and the server uses no model-provider API or API key.

## Why a separate repository

- OpenForge is the only source of portfolio facts (projects, relationships, capabilities, milestones, maintenance). The toolkit only reads them and never silently writes back.
- Writing instructions separately per client makes them drift, so the shared prompts and skill live in one place and per-client entry prompts stay thin.
- The public site (cne.io.kr) shows approved state, the toolkit is the agent query path, and the Maintainer Workbench handles private review and approval.

## Design principles

1. Local-first: no implicit network fetches at runtime.
2. Provider-neutral: no Anthropic, OpenAI or Gemini API calls or API keys.
3. Evidence before inference: a CI pass is not read as runtime verification.
4. Provenance and freshness metadata are explicit in responses.
5. Allowlist-based exposure: legacy evidence and raw agent audit data are excluded from MCP v1 pending privacy review.
6. Every canonical change is approved by a person.

## Components

| Component | Contents |
|---|---|
| [Prompts](/oss/en/oss-agent-toolkit/prompts-skills) | Shared OSS project engineering prompt, portfolio analysis prompt, Claude Code, AGY and ChatGPT entry prompts |
| Skill | `oss-portfolio-analysis`: analysis procedure and quality criteria |
| MCP server | `oss-agent-toolkit-mcp`: stdio, 7 tools and 6 resources ([Architecture](/oss/en/oss-agent-toolkit/architecture)) |
| [`oss-agent-eval`](/oss/en/oss-agent-toolkit/evaluation) | Runs evaluation cases through an installed agent client and scores tool calls and fixed fields |
| `oss-workbench` | Local CLI prototype for evidence review and relationship proposal approval ([Workbench](/oss/en/oss-agent-toolkit/workbench)) |

## Current status

- There is no GitHub release. `Cargo.toml` says `0.3.0`, and you build from source (Rust 1.100, `rmcp` SDK).
- Roadmap M0–M2 (structure, OpenForge contract discovery, read-only MCP) are complete.
- M3: a live Claude Code 2.1.355 client and the evaluation harness are done; Codex is confirmed up to tool and resource discovery with a model run still pending; for AGY only the MCP registration format is confirmed.
- M4: the Workbench workflow definition (ADR 0002) and the local CLI prototype are done; validation in real maintainer use remains.
- The project is registered in the OpenForge portfolio, but its page in the OpenForge wiki has no narrative yet.

## Getting started

```bash
git clone https://github.com/dasomel/oss-agent-toolkit.git
git clone https://github.com/dasomel/openforge.git
cd oss-agent-toolkit
cargo build --release
export OPENFORGE_REPO_PATH="/absolute/path/to/openforge"
./target/release/oss-agent-toolkit-mcp
```

If `OPENFORGE_REPO_PATH` is missing, inaccessible or does not meet the source contract, startup writes a diagnostic to stderr and exits with code 2. stdout is reserved for MCP messages.

## Canonical Source

- [README](https://github.com/dasomel/oss-agent-toolkit/blob/main/README.md)
- [Roadmap](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/roadmap.md)
