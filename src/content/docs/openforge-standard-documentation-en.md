---
title: Documentation Standard
description: English-canonical and Korean first-class file rules, the new-user adoption path, freshness, and adoption evidence.
project: OpenForge
path: openforge/standards/documentation
order: 1012
lastModified: 2026-12-11
---

# Documentation Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

OpenForge standardizes **project-owned, user-facing documentation** as separate English and Korean files. Documentation is not complete merely because files exist; it must help a new user move through the adoption path:

```text
Discover -> Understand -> Install -> Verify -> Operate -> Troubleshoot -> Contribute
```

The primary question is: **can someone who is not the maintainer reach a verified first success without private context?**

## File Rules

- English is the canonical filename and Korean uses the `-ko.md` suffix (`README.md` / `README-ko.md`, `docs/architecture.md` / `docs/architecture-ko.md`). The decision is recorded as [ADR-0002](/oss/en/openforge/adr).
- Keep both languages semantically synchronized and use relative links between language versions.
- Third-party, vendored, generated, or upstream-contract filenames may keep their names. Legacy forms such as `README_ko.md` are migrated during a normal documentation change, with links updated; no high-risk mass rename only to improve a score.

## Content Rules

- README focuses on purpose, scope, current status, prerequisites, quick start, first-success verification, architecture, documentation navigation, support/contribution, and license; detailed operations go under `docs/`.
- Separate **verified behavior** from plans, targets, and unverified claims.
- Make the shortest supported installation path obvious and give an explicit verification step after installation. A successful render, build, or pod start is not automatically a successful product outcome.
- Put known limitations and supported environments close to the quick start, and provide troubleshooting for the failures a new adopter is most likely to hit.
- Prefer evidence links (tests, release artifacts, compatibility matrices, measured baselines, reproducible examples) to marketing claims.
- Never put secrets, private endpoints, or credentials in documentation.

## Documentation Freshness

When behavior changes, re-check the docs tied to install/deploy flow, runtime/component versions, CLI/API/config contracts, security/identity behavior, release artifacts, architecture boundaries, and UI workflows. Avoid hard-coding the same counts or version claims in several documents; link one authoritative source instead. The per-PR contract and audit rule live in the [Documentation Freshness standard](/oss/en/openforge/standards/documentation-freshness).

## Adoption Evidence

External usage is tracked as `Candidate` (discovered, not reviewed), `Reported` (an external user explicitly reports use), `Verified` (source and relationship reviewed), or `Rejected` (reviewed and not valid). Candidates are never presented as adopters, and stars, forks, downloads, and contributor counts are discovery signals, not deployment or adoption evidence.

## Portfolio Documentation Review

A multi-project portfolio reviews **repository completeness** (README, architecture, contribution, security, release/change docs, localization) separately from **adoption usability** (identify the supported path, install, verify first success, understand limitations, troubleshoot, give feedback). A repository can score well on file presence and still be hard to adopt, so audits report missing evidence and concrete next actions instead of one synthetic score.

## Canonical Source

- [Documentation Standard](https://github.com/dasomel/openforge/blob/main/docs/documentation.md)
