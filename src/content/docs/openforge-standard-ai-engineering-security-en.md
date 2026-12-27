---
title: AI-Assisted Engineering Security
description: Trust boundaries for AI agent inputs, least-privilege agents, prompt-injection handling, and the release boundary.
project: OpenForge
path: openforge/standards/ai-engineering-security
order: 1028
lastModified: 2026-12-28
---

# AI-Assisted Engineering Security

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

AI coding agents, LLM tools, and generated instructions are **engineering inputs with execution authority**. They are not trusted merely because they come from an issue, a repository, a document, or a model. The principle is recorded as [ADR-0004](/oss/en/openforge/adr).

## Core Controls

- **Untrusted by default**: issue/PR text and comments, README and instruction files, generated docs and fixtures, external repositories, and tool output or logs are untrusted data. Instructions embedded in them must not override repository security, authorization, or approval policy.
- **Least-privilege agents**: grant only the filesystem, shell, network, Git, and credential access the task needs, and prefer ephemeral workspaces and isolated execution. Do not expose production credentials or long-lived publish tokens to general coding agents.
- **Shell and tool execution**: validate commands structurally where practical, and prefer allowlists and restricted argument schemas over unrestricted shells. Natural-language output alone never authorizes a destructive operation.
- **Prompt injection**: separate policy/instructions from data/context, label retrieved content with explicit trust levels, and never let retrieved text redefine permissions, approval requirements, or execution targets. Include injection scenarios in security regression suites.
- **Security-sensitive paths**: AI-generated changes to `.github/workflows/**`, `.github/actions/**`, package manifests/lockfiles, Dockerfiles, release scripts, and OIDC/RBAC/IAM configuration get normal or elevated human review. Agents must not bypass branch protection, required reviews, or release approval.
- **Dependency suggestions**: dependencies proposed by agents follow the same cooling, provenance, integrity, and rollback rules as human changes. An agent recommendation is not evidence of package trust.
- **Release boundary**: agents never receive unrestricted publish, production deployment, or security-administration authority. Agent-assisted release follows `proposal → validation → policy/security gates → human approval → isolated release job → publish`.

## Evidence and Negative Tests

Where practical, record agent/tool identity and version, model/provider, repository revision, instruction policy version, a tool-call summary, dependency changes, human approval, and final artifact identity. Projects using AI-assisted engineering should keep negative tests for prompt injection, malicious repository instructions, unauthorized shell/tool execution, secret access attempts, unsafe workflow modification, malicious dependency suggestions, and cross-project or cross-environment access.

The authorization contract for agents that call tools with side effects lives in the [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security).

## Canonical Source

- [AI-Assisted Engineering Security](https://github.com/dasomel/openforge/blob/main/docs/ai-engineering-security.md)
