---
title: "oss-agent-toolkit"
description: "A read-only MCP server, prompts, and skills that let AI agents query OpenForge portfolio data"
github: "https://github.com/dasomel/oss-agent-toolkit"
tags: ["AI Agent", "MCP", "Rust", "Agent Skills", "Developer Tools"]
order: 14
type: "own"
problem: "When relationships, ownership, and evidence across OSS repositories are explained separately to each agent client, instructions drift and agents easily guess what was never recorded"
solution: "Keeps shared prompts and skills in one repository and provides a read-only MCP server that exposes only allowlisted fields from an OpenForge checkout"
---

> Based on main 1da7c25 (2026-12-23) · checked 2026-12-30

## Overview

**oss-agent-toolkit** lets AI agents query the portfolio ontology in [OpenForge](https://github.com/dasomel/openforge). It consists of prompts, a skill, and a read-only Model Context Protocol (MCP) server, and uses no model-provider API or API key.

There is no GitHub release yet. The version in `Cargo.toml` is `0.3.0`, and you build it from source.

## Layers

| Layer | Role |
|---|---|
| OpenForge | Source of truth for the project registry, relationships, capabilities, milestones, and maintenance |
| Prompts | Task objective, inputs, constraints, and output format |
| Skills | Analysis procedure and quality criteria (`oss-portfolio-analysis`) |
| MCP server | 7 tools and 6 resources that read a local OpenForge checkout |
| Maintainer Workbench (prototype) | Local `oss-workbench` CLI for evidence review and ontology proposal approval |

## Read-only MCP Server

| Tool | Returns |
|---|---|
| `get_portfolio_overview` | Summary, source versions, counts, freshness |
| `list_projects` | Filters by status, category, role |
| `get_project` | One project record |
| `get_project_relationships` | Project relationships |
| `get_capability_ownership` | Capability owners, consumers, policy |
| `get_project_evidence` | Recorded CI, security, and runtime evidence |
| `find_capability_gaps` | Unresolved owner and consumer references |

- Only the stdio transport is implemented, and no tool writes to OpenForge.
- Only allowlisted fields from five portfolio JSON files are exposed. Agent audit and legacy evidence data are not served.
- Responses carry the commit, branch, and working-tree state of the checkout that was read.
- `ci=pass` only means a CI pass was recorded; it is not treated as runtime verification. A missing record is unknown, not failed.

## Getting Started

Rust 1.100 or later is required (`rust-toolchain.toml` selects 1.100.1).

```bash
git clone https://github.com/dasomel/oss-agent-toolkit.git
git clone https://github.com/dasomel/openforge.git
cd oss-agent-toolkit
cargo build --release
export OPENFORGE_REPO_PATH="/absolute/path/to/openforge"
./target/release/oss-agent-toolkit-mcp
```

## Client Verification Status

These are the results the repository recorded on 2026-12-23 on macOS arm64. They were not re-run while writing this page.

| Client | Discovery | Model run |
|---|---|---|
| Claude Code 2.1.355 | Tools confirmed | Confirmed (claude-sonnet-5-6) |
| Codex CLI 0.179.0 | Confirmed (`codex app-server`) | Not run (usage limit) |
| AGY 1.6.2 | Not tested (only the MCP registration format was checked) | Not run (quota exhausted) |
| ChatGPT Projects | No MCP connection guide | Prompt usage guide only |

## Prototype and Remaining Work

- `oss-workbench` is a local prototype for a single maintainer. It never writes to OpenForge; it prints a patch for a human to open as a pull request. Access control is filesystem permissions only, and the reviewer name is self-asserted.
- The roadmap still lists a Codex model run, AGY verification, Codex and AGY evaluation runs, and validating the Workbench in real use.
- The `oss-agent-eval` harness scores tool calls and fixed fields only. Free-text claims need human review, and CI runs it only against fake clients.

## Technical Docs

| Purpose | Doc |
|---|---|
| Purpose, design principles, current status | [Overview](/oss/en/oss-agent-toolkit/overview/) |
| System boundaries, MCP tools and resources, OpenForge source contract | [Architecture and MCP contract](/oss/en/oss-agent-toolkit/architecture/) |
| Evidence review and proposal approval CLI | [Maintainer Workbench](/oss/en/oss-agent-toolkit/workbench/) |
| Shared prompts, skill, asset authoring rules | [Prompts and Skill](/oss/en/oss-agent-toolkit/prompts-skills/) |
| Claude Code, Codex, AGY and ChatGPT setup and verification status | [Client integration](/oss/en/oss-agent-toolkit/integrations/) |
| Evaluation cases, verdicts, isolation | [Agent output evaluation](/oss/en/oss-agent-toolkit/evaluation/) |
| Toolchain, quality gate, ADRs, roadmap | [Development, verification and decisions](/oss/en/oss-agent-toolkit/development/) |

## Links

- **GitHub**: [dasomel/oss-agent-toolkit](https://github.com/dasomel/oss-agent-toolkit)
- **OpenForge**: [dasomel/openforge](https://github.com/dasomel/openforge)
