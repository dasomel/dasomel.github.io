---
title: OSS Release Readiness
description: File presence is not external readiness — resolving links, discoverability metadata, an exercised quickstart, contribution terms, an operable security channel, a real CoC contact, and publication clearance.
project: OpenForge
path: openforge/standards/oss-release-readiness
order: 1052
lastModified: 2026-12-28
---

# OSS Release Readiness

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

**File presence is not the same as external readiness.** A repository can pass every existing OpenForge metric (bilingual docs, green CI, LICENSE) and still fail a first-time visitor or contributor. This standard closes that gap. According to the source, `dasomel/nfs-quota-agent` (81.8% under the existing metrics) was reviewed independently by multiple models (Claude, Codex/GPT, Gemini/agy); all three converged on the same gaps, and each was confirmed against the live repository.

## Rules

- **Links must resolve, not just exist.** Checking that `README-ko.md` exists does not catch a `README.md` that links to `README_ko.md`. Validate internal Markdown links (and periodically external links) in CI.
- **Publish discoverability metadata.** A public repository needs GitHub `topics`, a `description`, and, recommended, a social preview image and homepage URL. None of this lives in the working tree, so file-presence audits cannot see it.
- **A quickstart must be exercised, not just written.** README Quick Start text is a claim, not evidence. Where practical, wire a clean-environment smoke test that follows the documented steps into CI.
- **Inbound contributions need explicit terms.** Require the Developer Certificate of Origin (`Signed-off-by`) on external PRs at minimum; a full CLA is a project-specific choice.
- **Security disclosure must be operable, not templated.** There must be a real private reporting channel (such as GitHub Private Vulnerability Reporting), a stated response-time expectation, and a supported-version policy.
- **Code of Conduct enforcement needs a real contact.** A CoC that sends reports to undefined "community leaders" with no name, address, or form is not enforceable; name a reachable path, even for single-maintainer projects.
- **Publication clearance is a judgment call.** Before making a repository public, briefly confirm there is no trademark, export-control, or third-party-privacy blocker. It is a lightweight self-attestation, not a mandatory file.

## Not Required Portfolio-Wide

`CITATION.cff` and `FUNDING.yml` suit research-adjacent or sponsorship-seeking projects but are project-specific choices; their absence is not a compliance gap.

## Relationship to the Automated Audit

`audit-portfolio.py` currently scores file presence and cannot evaluate these rules (a resolved link, a working GitHub API call, and an exercised quickstart are not filesystem facts). Treat this document as a manual/CI-supplementary checklist. Release integrity, maintainer governance, and baseline license compliance are covered by the [Release](/oss/en/openforge/standards/release), [Maintainer Governance](/oss/en/openforge/standards/maintainer-governance), and [OSS Compliance](/oss/en/openforge/standards/oss-compliance) standards.

## Canonical Source

- [OSS Release Readiness Standard](https://github.com/dasomel/openforge/blob/main/docs/oss-release-readiness.md)
- [Korean version](https://github.com/dasomel/openforge/blob/main/docs/oss-release-readiness-ko.md)
