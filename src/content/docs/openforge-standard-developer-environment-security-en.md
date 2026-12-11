---
title: Developer Environment Security
description: Workstations, IDE extensions, devcontainers, Git hooks, and repository-local configuration as part of the supply chain.
project: OpenForge
path: openforge/standards/developer-environment-security
order: 1027
lastModified: 2026-12-11
---

# Developer Environment Security

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Developer workstations, IDEs and extensions, Git hooks, and repository-local configuration are **part of the OSS supply chain**. The scope covers VS Code-compatible editors, extension marketplaces, devcontainers and local images, Git hooks and repository config, task runners and local scripts, `.vscode`/`.devcontainer`/agent configuration and instruction files, and local credentials and cloud contexts.

## Rules

- Verify extension publisher/namespace and pin versions where practical for reproducible environments. Do not install an extension only because a repository recommends a name.
- Treat new extensions, tools, and plugins as third-party dependencies.
- Pin devcontainer base images by immutable digest where practical.
- Review `Dockerfile`, `devcontainer.json`, editor tasks, and workspace commands before execution; repository configuration that can trigger commands, downloads, or hooks is executable input.
- Review Git hooks and custom `core.hooksPath` settings before enabling them.
- Never persist production credentials in developer workspaces; separate local, dev, test, and production credentials and contexts; never copy CI/release credentials into local agent environments.

## Security-Sensitive Files

Changes to `.devcontainer/**`, `.vscode/**`, `.git/hooks/**`, `Makefile`, `Taskfile*`, `*.sh`, `package.json`, `AGENTS.md`, `CLAUDE.md`, and other agent configuration should be treated as security-sensitive.

## Verification and Incident Response

For new third-party developer tooling, record publisher/source, version, license, integrity information where available, required network access, and whether it can execute arbitrary commands. When a malicious extension or tool is suspected:

```text
stop use → isolate credentials → revoke exposed sessions/tokens
→ identify affected repositories/workspaces → remove/quarantine tool
→ inspect persistence/configuration → rotate credentials
→ document and add regression control
```

## Canonical Source

- [Developer Environment Security](https://github.com/dasomel/openforge/blob/main/docs/developer-environment-security.md)
