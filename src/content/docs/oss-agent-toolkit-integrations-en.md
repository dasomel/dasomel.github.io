---
title: Client Integration
description: How to connect the prompts, skill and MCP server in Claude Code, Codex, AGY and ChatGPT Projects, and the verification status per client.
project: oss-agent-toolkit
path: oss-agent-toolkit/integrations
order: 1904
lastModified: 2026-12-30
---

# Client Integration

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

## Common steps

1. Clone the toolkit repository to a stable local path.
2. Open the target OSS project in the chosen agent client.
3. Apply the client's entry prompt as a thin entry point, and make the shared engineering prompt and project instructions available.
4. Install or link the skill directory the way the client expects.
5. Build the MCP server with `cargo build --release` and configure its binary path and `OPENFORGE_REPO_PATH`.
6. Confirm capabilities and MCP discovery in the actual client before claiming integration support.

Committed files carry no credentials or machine-specific absolute paths. Replace every path in the examples below with your own absolute path. The local server needs no model-provider API key.

## Claude Code

Put the skill in `.claude/skills/` or `~/.claude/skills/`, and register the MCP server in the project's `.mcp.json` (or the user-level settings).

```bash
# Claude Code: link the user-level skill
mkdir -p ~/.claude/skills
ln -s /absolute/path/to/oss-agent-toolkit/skills/oss-portfolio-analysis ~/.claude/skills/oss-portfolio-analysis
```

```json
{
  "mcpServers": {
    "openforge-portfolio": {
      "command": "/absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp",
      "args": [],
      "env": { "OPENFORGE_REPO_PATH": "/absolute/path/to/openforge" }
    }
  }
}
```

After a reload, confirm that the `openforge-portfolio` server shows the seven tools and six resources. Use `prompts/portfolio/analyze-portfolio.md` as the task contract and load the `oss-portfolio-analysis` skill.

## Codex

Put the skill in `.agents/skills/` or `~/.agents/skills/`, and the MCP server in `~/.codex/config.toml` (or the project `.codex/config.toml` if your version supports it).

```bash
mkdir -p ~/.agents/skills
ln -s /absolute/path/to/oss-agent-toolkit/skills/oss-portfolio-analysis ~/.agents/skills/oss-portfolio-analysis
```

```toml
# ~/.codex/config.toml
[mcp_servers.openforge-portfolio]
command = "/absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp"
args = []
env = { OPENFORGE_REPO_PATH = "/absolute/path/to/openforge" }
```

## AGY

AGY-specific project instructions, filesystem, shell and MCP behavior are unverified, so the AGY prompt is written neutrally. AGY 1.6.2 registers a stdio server in the user-level `~/.gemini/config/mcp_config.json`.

```bash
agy mcp add --env OPENFORGE_REPO_PATH=/absolute/path/to/openforge \
  openforge-portfolio /absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp
```

Only the written configuration and `agy mcp list` were checked, under a temporary home directory. Whether AGY starts the server, calls its tools or loads the skill is unverified.

## ChatGPT Projects

1. Create a Project for the target repository or portfolio and put the contents of `gpt-project.md` in the Project instructions.
2. Add `oss-project-engineering.md` and the target repository's guidance as Project files when useful.
3. Connect GitHub or other tools only when needed, and confirm they actually work.

Do not assume ChatGPT has local filesystem, shell, GitHub write or OpenForge MCP access unless it is connected and confirmed. A generated patch or command is not evidence that it was applied or run. The repository has no MCP connection guide for ChatGPT.

## Verification status per client

Recorded on 2026-12-23, macOS arm64. "Discovery" means the client listed the seven tools and six resources; a "model run" means the agent called tools and answered from their results. These were not re-run for this page.

| Client | Version | Discovery | Model run |
|---|---|---|---|
| Claude Code | 2.1.355 | Tools confirmed | Confirmed (claude-sonnet-5-6) |
| Codex | codex-cli 0.179.0 | Confirmed through `codex app-server` | Not run: account usage limit |
| AGY | 1.6.2 | Not tested | Not run: quota exhausted |

Repeat the check with the [evaluation harness](/oss/en/oss-agent-toolkit/evaluation) when a client or the tool contract changes.

## Canonical Source

- [integrations/](https://github.com/dasomel/oss-agent-toolkit/tree/main/integrations)
