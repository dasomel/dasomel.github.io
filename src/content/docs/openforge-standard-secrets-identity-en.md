---
title: Secrets & Machine Identity
description: Short-lived credentials and OIDC, narrowly scoped credentials, and separated developer, CI, release, and production identities.
project: OpenForge
path: openforge/standards/secrets-identity
order: 1030
lastModified: 2026-12-11
---

# Secrets & Machine Identity

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Credentials used by development, CI, release, and deployment are **supply-chain assets**.

## Requirements

- Prefer short-lived credentials and OIDC over long-lived tokens.
- Scope credentials to repository, environment, job, and action as narrowly as practical.
- Separate developer, CI, release, and production identities.
- Grant publish permissions only to the release jobs that need them.
- Never store secrets in source, generated artifacts, cache, or logs.
- Apply secret scanning to source and generated release material where practical.
- Rotate or revoke credentials immediately after suspected exposure.
- Document emergency credential recovery and replacement.

## Identity Separation

```text
developer
  ≠ CI build
  ≠ release
  ≠ package publish
  ≠ production deployment
```

Identity changes, OIDC trust changes, and publishing configuration changes are security-sensitive. Identity separation on agent execution paths (human, agent, and workload identity, policy decision, capability grant) is covered in the [Agent Execution Security Contract](/oss/en/openforge/standards/agent-execution-security).

## Canonical Source

- [Secrets and Machine Identity](https://github.com/dasomel/openforge/blob/main/docs/secrets-identity.md)
