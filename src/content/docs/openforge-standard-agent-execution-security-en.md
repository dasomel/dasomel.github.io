---
title: Agent Execution Security Contract
description: Canonical resolution, capability attenuation, approval binding, sandbox enforcement, post-state verification, and recomputable evidence for agents and automation that read or mutate external systems.
project: OpenForge
path: openforge/standards/agent-execution-security
order: 1044
lastModified: 2026-12-28
---

# Agent Execution Security Contract

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

This is a reusable security contract for AI/LLM agents, MCP tools, automation workers, and other software actors that can read or mutate external systems. Without prescribing an agent framework, policy engine, sandbox, or attestation product, it standardizes **authorization, capability attenuation, approval binding, sandbox enforcement, verification, and recomputable evidence**. The core decision is [ADR-0013](https://github.com/dasomel/openforge/blob/main/docs/adr/0013-bind-agent-authority-to-canonical-resolved-invocations.md).

## Core Lifecycle

```text
request
  -> context
  -> tool selection
  -> parameter resolution
  -> canonical resolution artifact
  -> validation
  -> authorization
  -> session authority ceiling
  -> invocation/phase grant
  -> approval when required
  -> runtime decision assertion / revalidation
  -> sandboxed execution
  -> post-state verification
  -> recomputable evidence
  -> expiry / revocation
```

The default rule is **resolve once, then bind every later decision to the same resolved invocation**.

## Trust Boundaries

Keep human identity, agent identity, workload/service identity, policy decision, capability grant, human approval, executor, sandbox/runtime enforcement, and evidence recorder/verifier separate. An agent MUST NOT inherit unrestricted human administrator credentials merely because a human initiated the session. Model output, retrieved documents, RAG context, tool output, and external content are data inputs, not authorization policy.

## Key Elements

- **Canonical resolution artifact**: a canonical representation of the exact operation that could reach the executor.
- **Session grant and invocation/phase grant**: per-invocation, scoped, expiring authority issued under a session authority ceiling.
- **Human approval**: a first-class authorization object, not an `approved=true` flag. High-risk approval SHOULD bind to the exact invocation through a digest covering agent identity, session, policy version, tool and contract version, resolved target, and normalized arguments, and the digest and expiry/revocation state SHOULD be revalidated right before the side effect.
- **Grant vs evidence boundary**: anything the executor must enforce at execution time belongs in the grant or its bound resolution artifact; anything needed only to explain, verify, correlate, or audit belongs in evidence. Evidence does not substitute for enforcement.

## Minimum Risk Classes

Read-only/observational, diagnostic with bounded side effects, mutating, destructive/irreversible, privileged/host-level, exfiltrating/external egress. Higher classes require progressively stronger scope, credentials, approval, sandboxing, and verification.

## Required Security Properties

- no agent path inherits unrestricted human admin authority by default
- every executable tool has explicit scope and risk classification
- authorization evaluates the fully resolved invocation, not only declared intent
- high-risk calls use bounded, expiring authority
- approvals bind to exact invocation identity when required
- untrusted model/RAG/tool content cannot override authorization policy
- request-side deny occurs before sandbox/executor handoff
- sandbox enforcement is verified separately with negative probes
- retries do not silently duplicate unsafe side effects
- success requires the expected actual state, not an exit code alone
- evidence is recomputable and linked to the authorization chain
- unsupported capabilities fail closed or are reported explicitly

## Verification Profile

Ten representative tests: cross-tenant/cluster/forbidden-target rejection, arguments changed after approval, read intent resolving to mutation, expired/revoked child grant at the next side-effect boundary, request-side deny before sandbox handoff, a separate sandbox negative probe, mismatched resolution artifacts between authorization and the sandbox renderer, duplicate retry of a non-idempotent operation, command success with post-state mismatch, and offline replay with pinned policy/tool/canonicalization versions.

## Adoption Profiles

| Profile | Examples | Scope |
|---|---|---|
| Control plane / portal | Narwhal, Narwhal Portal | full lifecycle for platform mutations and privileged operations |
| Local AI / agent runtime | KubeMetal | ChatOps, remediation, local agent tools, host/Kubernetes operations |
| Data / operations agent | Beluga | data-platform operations, governed outbound actions, data egress |
| Sandbox / node foundation | kube-ready-box | not a policy source of truth; provides sandbox capability and enforcement evidence for higher-level authorization |
| Service-specific mutation | nfs-quota-agent, ldapium, ClusterDeck | reduced profile around service-specific high-risk mutations |

## Non-Goals

Implementing an LLM/agent framework, requiring a specific policy engine, sandbox (gVisor/Kata/Vetto, etc.), or attestation product, approving arbitrary natural-language commands, and enabling unsupervised destructive autonomy are non-goals. Narwhal's agent execution design is a reference input only; OpenForge owns the portable contract, and each repository owns its concrete implementation and runtime evidence.

## Canonical Source

- [Agent Execution Security Contract](https://github.com/dasomel/openforge/blob/main/docs/agent-execution-security.md)
