---
title: OSS Compliance Standard
description: Choosing a project license, tracking third-party licenses, preserving notices, and SPDX identifiers.
project: OpenForge
path: openforge/standards/oss-compliance
order: 1038
lastModified: 2026-12-11
---

# OSS Compliance Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Licensing, attribution, and third-party components are part of engineering work. The standard does not mandate a particular license (the OpenForge repository itself uses the Apache License 2.0).

## Rules

- Choose and publish a project license before the first public release.
- Track third-party dependencies and their licenses.
- Preserve required copyright and attribution notices.
- Do not assume permissive licensing from source availability.
- Review source-available and copyleft licenses separately.
- Maintain NOTICE or third-party attribution files when required.
- Document important license exceptions or distribution constraints.

## Recommended Artifacts

```text
LICENSE
NOTICE
THIRD-PARTY-LICENSES.md
```

Use SPDX identifiers where practical. Inbound contribution terms (such as DCO) are covered in the [OSS Release Readiness standard](/oss/en/openforge/standards/oss-release-readiness).

## Canonical Source

- [OSS Compliance Standard](https://github.com/dasomel/openforge/blob/main/docs/oss-compliance.md)
