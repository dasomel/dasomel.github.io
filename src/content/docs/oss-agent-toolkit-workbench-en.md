---
title: Maintainer Workbench (prototype)
description: Scope and limits of oss-workbench, a single-maintainer local CLI for evidence review and relationship proposal approval.
project: oss-agent-toolkit
path: oss-agent-toolkit/workbench
order: 1902
lastModified: 2026-12-30
---

# Maintainer Workbench (prototype)

> Based on oss-agent-toolkit main 1da7c25 (2026-12-23) · checked 2026-12-30

`oss-workbench` is a local CLI for the person maintaining the portfolio to review evidence and propose and approve OpenForge relationship changes. It has no server, UI, network or GitHub access, and never writes to the OpenForge checkout. An approved proposal is printed as a patch, and a person opens the OpenForge PR from it. The OpenForge review remains the canonical gate (ADR 0002, Accepted).

## How it differs from the public dashboard

| Workflow | Public portfolio dashboard | Workbench |
|---|---|---|
| Present approved state | Yes | No |
| Triage missing and unverified evidence | No | `review` |
| Propose, approve or reject a change | No | `propose`, `decide` |
| Produce a canonical change | No | `export` prints a patch for a human-opened PR |

## Usage

```bash
export OPENFORGE_REPO_PATH=../openforge
export OSS_WORKBENCH_STATE_DIR="$HOME/.local/state/oss-workbench"   # must be outside OpenForge
cargo run --bin oss-workbench -- review --project narwhal
cargo run --bin oss-workbench -- propose --file proposal.json
cargo run --bin oss-workbench -- list
cargo run --bin oss-workbench -- show p-1
cargo run --bin oss-workbench -- decide p-1 --approve --reviewer NAME --reason TEXT
cargo run --bin oss-workbench -- export p-1 > p-1.patch
git -C "$OPENFORGE_REPO_PATH" apply --check "$PWD/p-1.patch"
```

- `review` shows CI, tests, security, runtime, freshness and missing dimensions separately per project, with the source file and commit, and does not combine them into a score. `unknown` means no record, not failure.
- Proposals are limited to adding a relationship (`add`) and changing a relationship's status (`status`). Each needs a rationale and at least one evidence reference, and `implemented` and `tested` require an `https://github.com/` evidence URL. Self relationships, types or statuses outside the vocabulary, and duplicates are refused.
- State is derived by replaying an append-only `audit.jsonl`. Decisions are final, and if the base `relationships.json` differs by even one byte, approval and export are refused.

## Limits and remaining work

- Access control is filesystem permissions only, and the reviewer name is self-asserted. Multi-user use first needs authentication, roles and author/reviewer separation.
- Capability coverage, maintenance planning, ownership references in `review` and the link to the resulting OpenForge PR are not there yet.
- Storage, identity provider and deployment are not chosen until the workflow is validated in real maintainer use.

## Canonical Source

- [Workbench MVP Boundary](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/workbench-mvp.md)
- [ADR 0002](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/decisions/0002-workbench-approval-workflow.md)
