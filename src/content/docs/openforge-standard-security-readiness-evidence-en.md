---
title: Security Readiness Evidence
description: A contract that normalizes a repository's security and supply-chain signals into one tool-neutral record — six signals, validation rules, re-scans, the Scorecard adapter, and the portfolio view.
project: OpenForge
path: openforge/standards/security-readiness-evidence
order: 1053
lastModified: 2026-12-28
---

# Security Readiness Evidence

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

OpenForge defines one tool-neutral record for a repository's security and supply-chain signals. It **normalizes what upstream tools report and does not re-implement them** (OpenSSF Scorecard, SBOM generators, Sigstore, SLSA builders, and so on).

## Pipeline

```text
upstream check -> normalized evidence -> gap/remediation or exception -> re-scan -> portfolio status
```

1. An upstream tool or a direct observation produces a result.
2. The result is written as a signal in `portfolio/security-readiness/<repo>.json`, with the exact command or URL in `source.ref`.
3. A gap becomes a finding plus a remediation state, or an owned exception.
4. A re-scan adds a `rescan` block that points to the previous observation and states `improved`, `unchanged`, or `regressed`.
5. `generate-portfolio.py` exposes the result per repository in `portfolio/dashboard.json` and the dashboard page.

## Files

| Path | Role |
|------|------|
| `schemas/security-readiness-evidence-v1.schema.json` | Versioned contract (`openforge-security-readiness-evidence/v1`) |
| `portfolio/security-readiness/<repo>.json` | Observed evidence per repository, kept centrally in OpenForge |
| `portfolio/security-readiness/scorecard/<repo>.json` | Raw, unedited `scorecard --format=json` output |
| `templates/scripts/validate-security-readiness.py` | Schema plus semantic validation, run in CI |
| `templates/scripts/import-scorecard.py` | Scorecard v5 adapter |
| `tests/fixtures/security-readiness/` | Synthetic fixtures only, never copied into `portfolio/` |

## Signals

| Signal id | Maps to (Scorecard / OSPS Baseline) | Typical source |
|-----------|--------------------------------------|----------------|
| `scorecard` | OpenSSF Scorecard overall result | Scorecard API or action |
| `security-policy` | Scorecard `Security-Policy` | `SECURITY.md` presence |
| `actions-pinning` | Scorecard `Pinned-Dependencies` (workflow actions) | `uses:` pinned to a full commit SHA |
| `sbom` | OSPS release SBOM expectations | SBOM generation step or release asset |
| `provenance` | SLSA build provenance | `attest-build-provenance`, `slsa-github-generator` |
| `release-signing` | Scorecard `Signed-Releases`, Sigstore | `cosign` / signature assets |

"Maps to" is orientation, not a conformance statement. Status is `pass`, `fail`, `partial`, `not-run`, or `not-applicable`; a signal that was not measured stays `not-run`.

## Validation Rules

- `revision` is the full git SHA actually observed, and all timestamps are UTC. `observed_at` may not be in the future.
- `fail` needs a finding, an exception, or a remediation; `partial` needs a finding; `pass` and `not-run` carry no findings or exceptions.
- `finding_ids` in exceptions and re-scans must point to **current** findings in the same record. Resolved findings go in `rescan.resolved_findings[]` as `{id, summary, resolved_by}`.
- `summary` counts are derived from `signals` and checked.
- Exceptions require `owner`, `rationale`, and `expires`. **An expired exception is a validation error in CI, not a warning** (fail-closed).
- Strings are scanned for secret patterns; evidence holds references, never credentials.

## Scorecard Adapter

`import-scorecard.py` applies raw Scorecard v5 output to an existing record in update mode. The `scorecard` signal is `pass` only at 10/10 with no check below 10, `fail` at 0, and `partial` otherwise; each conclusive (not `-1`) check below 10 becomes one finding. The `Security-Policy`, `Pinned-Dependencies`, `Signed-Releases`, and `SBOM` checks fill their signal only if that signal is absent or `not-run`. A score of `-1` (inconclusive) is `not-run`, never `pass`. `provenance` has no Scorecard equivalent and is never fed. On invalid input (not Scorecard JSON, a major version other than 5, out-of-range scores, and so on) it exits non-zero and writes nothing.

```bash
python3 templates/scripts/validate-security-readiness.py
python3 templates/scripts/generate-portfolio.py
```

## Current Scope

The first slice defined the schema, validator, tests, and three observed samples (`narwhal`, `kubemetal`, `clusterdeck`); the re-scan slice re-observed `narwhal` and `kubemetal` after their `actions-pinning` remediation. The Scorecard slice added the adapter, replaced the three samples' Scorecard signal with real Scorecard v5.6.0 output (run 2026-10-15), and added an additive `security_readiness` summary to `dashboard.json`. Adapters for SBOM, Sigstore, and SLSA are not yet in scope.

## Canonical Source

- [Security Readiness Evidence Contract](https://github.com/dasomel/openforge/blob/main/docs/security-readiness-evidence.md)
- [Korean version](https://github.com/dasomel/openforge/blob/main/docs/security-readiness-evidence-ko.md)
