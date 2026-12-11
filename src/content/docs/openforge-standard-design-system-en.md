---
title: OSS Design System Standard
description: The OpenForge design system standardizes semantics, not product identity — semantic tokens, shared components and patterns, project archetypes, and accessibility release gates.
project: OpenForge
path: openforge/standards/design-system
order: 1047
lastModified: 2026-12-11
---

# OSS Design System Standard

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

The OpenForge design system is a shared UI/UX contract for projects that need a consistent engineering quality bar without forcing every product to look identical. Per [ADR-0007](https://github.com/dasomel/openforge/blob/main/docs/adr/0007-design-system-standardizes-semantics-not-identity.md), it **standardizes semantics, not product identity**. The source is the [Figma file](https://www.figma.com/design/Y1JpRSOwctAKSwPjDNbe1g), and each project's contract lives in `DESIGN.md` (`templates/DESIGN.md`).

## Core Principles

1. **Clarity before decoration** — state, consequence, and next action come first
2. **Task-first density** — density follows the operating context, not a single global preference
3. **Semantic consistency** — success, warning, serious, danger, info, focus, selected, and disabled keep the same meaning
4. **Accessible by default** — keyboard, focus, contrast, non-color status cues, and usable targets are release criteria
5. **Progressive disclosure** — advanced YAML, logs, raw identifiers, and destructive options appear when needed
6. **OSS-native handoff** — tokens map to code, and deviations are documented rather than silently forked

## Foundation Tokens

- **Semantic colors**: `color/bg/*`, `color/text/*`, `color/border/default`, `color/action/*`, `color/focus/ring`, `color/status/success|warning|serious|danger|info`. Light/Dark modes are supported; on the web they map to `--of-*` CSS custom properties.
- **Spacing**: 4, 8, 12, 16, 24, 32, 48, 64px (8px rhythm for layout)
- **Radius**: 6, 10, 14, 20px plus full/pill
- **Typography**: Display 40/48 Bold, H1 28/36, H2 22/30, Body 14/21, Small 12/18, Label 12/16; identifiers, paths, YAML, commands, and DNs use monospace
- **Data visualization**: categorical Blue → Green → Pink → Amber (normally four or fewer), sequential blue ramp; status colors are never reused as chart-series colors

## Shared Components and Patterns

- Components: Button (Primary/Secondary/Danger), Status Badge (always text/icon plus color), Stat Tile (value + label + limit/remaining), Data Row (identifier → state → quantitative context → recency/actions)
- Patterns: Resource Explorer, Topology & Dependency, Operator Dashboard, Guided Workflow, Desktop Control Surface

## Project Archetypes

| Project | Archetype | Traits |
|---|---|---|
| Narwhal | Platform Portal | comfortable density, global cluster context, topology and health |
| Beluga Manager | Data Control Plane | relationship-first UI; inferred correlations are labeled |
| ClusterDeck | Desktop Operator | compact desktop density, keyboard-first, split views |
| KubeMetal | Desktop ML Infrastructure | guided lifecycle, hardware/runtime visibility, long-running progress |
| ldapium | Admin Console | form/table conventions, monospace DNs, explicit destructive confirmation |
| NFS Quota Agent | Operations Dashboard | metrics-first, capacity shown with remaining values |
| eGovFrame Launcher | Developer Tool | wizard/checklist, transparent commands/logs, copyable remediation |

## Accessibility Release Gates

- Normal text contrast ≥ 4.5:1; large text ≥ 3:1
- Full keyboard operation with logical focus order and a visible focus indicator
- Status never uses color alone
- Forms use persistent labels and actionable errors
- Destructive actions identify the affected resource and consequence
- Respect reduced-motion preferences
- Dense tables preserve header association, sort state, row focus, truncation recovery, and copy access for technical identifiers

## Adoption Workflow

1. Map project tokens to OpenForge semantic roles.
2. Declare a project archetype in the project's `DESIGN.md`.
3. Adopt shared state/interaction semantics.
4. Apply project-specific accent, density, navigation, and data-viz rules.
5. Document intentional deviations with rationale and accessibility impact.
6. During review, validate light/dark, keyboard/focus, status cues, loading/error/empty states, and target density.

## Canonical Source

- [OpenForge OSS Design System](https://github.com/dasomel/openforge/blob/main/docs/design-system.md)
- [OpenForge OSS Design System — Figma](https://www.figma.com/design/Y1JpRSOwctAKSwPjDNbe1g)
