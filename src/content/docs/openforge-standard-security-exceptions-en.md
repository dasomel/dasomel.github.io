---
title: Security Exception & Waiver Standard
description: Required fields for security and supply-chain exceptions, expiry and re-approval rules, and emergency exceptions in single-maintainer projects.
project: OpenForge
path: openforge/standards/security-exceptions
order: 1035
lastModified: 2026-12-28
---

# Security Exception & Waiver Standard

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

Exceptions are **controlled risk decisions**, not permanent bypasses.

## Required Fields

Every security/supply-chain exception SHOULD record:

- scope
- affected repository/component
- reason
- risk assessment
- compensating controls
- owner
- reviewer/approver where available
- creation date
- expiration/review date
- rollback or remediation plan

## Rules

- No indefinite exception without explicit periodic re-approval.
- Emergency exceptions may bypass routine cooling or review only for a defined scope and duration.
- Compensating controls MUST be stronger where normal controls cannot be applied.
- Expired exceptions fail closed where practical.
- Exceptions must not silently become project defaults.

## Single-Maintainer Projects

A single maintainer may approve an emergency exception when no independent reviewer is available. Automated checks, explicit evidence, and a time-bounded retrospective review should compensate for the missing second person.

## OpenForge's Own Example

The OpenForge repository records a `pin-project-lite 0.2.19` exception to its Rust dependency cooling check (`scripts/check-cargo-cooling.py`) in its supply-chain document. The record lists the reason (every release from 0.2.7 to 0.2.18 is yanked, so 0.2.19 is the only resolvable version), the affected scope, the approver, the rollback target, and a review/expiry date of 2026-12-16; the CI `--allow` argument carries the same expiry date. Version 0.2.19 reaches the 14-day minimum on that date, so afterwards the check does not fail and only warns to remove the allowance from `ci.yml`. Documented, time-bound exceptions are the decision of [ADR-0012](https://github.com/dasomel/openforge/blob/main/docs/adr/0012-document-and-time-bound-intentional-exceptions.md).

## Canonical Source

- [Security Exception and Waiver Standard](https://github.com/dasomel/openforge/blob/main/docs/security-exceptions.md)
