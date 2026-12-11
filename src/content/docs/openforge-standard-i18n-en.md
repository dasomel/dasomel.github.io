---
title: Internationalization Standard
description: en-US/ko-KR initial locales, translation keys, locale detection and persistence, and resource layout.
project: OpenForge
path: openforge/standards/i18n
order: 1037
lastModified: 2026-12-11
---

# Internationalization Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

Applications with a user interface design for internationalization from the beginning.

## Initial Locales

`en-US` (English) and `ko-KR` (Korean) are the baseline locales.

## Rules

- Detect the browser locale on first visit, allow manual selection, and persist the chosen locale.
- Never hard-code user-facing strings; use translation keys.
- Localize dates, times, and numbers.
- Keep backend APIs and domain models locale-neutral.
- Do not translate real resource names such as topics, tables, jobs, or namespaces.
- Add English and Korean translations for every new user-facing key, and detect missing keys in CI when practical.

## Resource Layout

```text
locales/
├── en-US/
└── ko-KR/
```

The documentation language policy (English canonical, Korean first-class) follows the [Documentation Standard](/oss/en/openforge/standards/documentation) and [ADR-0002](/oss/en/openforge/adr).

## Canonical Source

- [Internationalization Standard](https://github.com/dasomel/openforge/blob/main/docs/i18n.md)
