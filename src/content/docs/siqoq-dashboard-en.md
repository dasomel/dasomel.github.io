---
title: Siqoq Local Web Dashboard
description: Screens, API, options, and security boundary of the read-only dashboard started by siqoq ui serve.
project: Siqoq
path: siqoq/dashboard
order: 1705
lastModified: 2026-12-11
---

# Siqoq Local Web Dashboard

> Based on Siqoq main ce73e0a (2026-12-07) · checked 2026-12-11

`siqoq ui serve` runs a read-only dashboard on the standard library's `http.server` `ThreadingHTTPServer`. It needs no extra dependency, so it works on a base install, and every value it shows is real data read from the same process's capability, fleet, scenario, and skill modules.

```bash
siqoq ui serve \
  --fleet-inventory examples/fleet/inventory.jsonl \
  --fleet-results-dir examples/fleet/results \
  --scenario-catalog examples/scenarios/catalog.json
# siqoq dashboard (read-only) at http://127.0.0.1:8000/
```

| Option | Default | Effect on the page |
|---|---|---|
| `--host` | `127.0.0.1` | Bind address |
| `--port` | `8000` | Bind port |
| `--fleet-inventory` | none | Fleet section and the "fleet nodes" figure |
| `--fleet-results-dir` | none | Observability section and the "events observed" and "non-noop actions" figures |
| `--scenario-catalog` | none | Scenario results section and the "scenarios passing" figure |

All three data options are optional. A source that is not given shows as not configured, and a path that does not exist shows as unavailable with the reason, without a server error. Fixture paths inside the catalog's scenario configs resolve against the current directory, so the example catalog only passes when the dashboard is started from the repository root.

## Routes

| Path | Response |
|---|---|
| `/` | Dashboard HTML |
| `/guide` | "How it works" HTML |
| `/api/snapshot` | Current state as JSON (`application/json`) |
| `/assets/app.css`, `/assets/app.js`, `/assets/i18n.js` | Static assets |
| anything else | 404 |

Only GET is handled and there are no write endpoints. A path must exactly match a fixed allowlist, so a request path such as `../` never turns into a package file lookup. Pages and assets are cached in the process; only `/api/snapshot` is computed on each request. HTTP access logging is suppressed.

## `/api/snapshot` structure

| Key | Content |
|---|---|
| `capabilities` | The dashboard process's `RuntimeCapabilities` |
| `skills` | Built-in skill catalog |
| `fleet_inventory` | `configured`, `available`, and `entries` or `reason` |
| `fleet_observability` | `configured`, `available`, and `summary` (same aggregate as `fleet observe`) or `reason` |
| `scenario_catalog` | `configured`, `available`, and `results` (`entry_id`, `passed`, `detail`) or `reason` |

The scenario catalog is run again in full on every snapshot request. Each config's `output_path` is ignored there, so a GET request never writes files on the host. A large catalog costs that much run time per request.

## Screens

| Section | Content |
|---|---|
| Summary | Four figures: fleet nodes, scenarios passing (passed/total), events observed, non-noop actions. Recomputed from the sections below on every refresh |
| Fleet | One card per inventory line, with capabilities and last report time. With two or more nodes, the one with the oldest `last_seen` is marked "stalest" |
| Scenario results | Pass/fail and detail message per catalog entry |
| Observability | Counts per event type and per action outcome across all result files. A static aggregate, not a live stream |
| This host | The dashboard process's own capabilities |
| Skill catalog | Mapping from event types to skill names |

The header shows host information, the last update time, a manual Refresh button, auto-refresh (15, 30, or 60 seconds, off by default), and a language switch (EN, Korean). Each section's info button expands an explanation of where its values come from. The auto-refresh setting and the language are stored in the browser's `localStorage`; the language is chosen from the `?lang=ko|en` query, then the stored value, then the browser language.

The `/guide` page uses diagrams to explain the core loop from sensor to action, the deployment modes, how the dashboard sections map onto that flow, and open items.

## Security boundary

- The default bind is localhost and there is no authentication. Exposing it, for example with `--host 0.0.0.0`, is the operator's choice, and the operator then has to put authentication in front of it.
- Nothing on the page can change device or fleet state.
- The snapshot carries the host's OS, architecture, and installed extras, and the inventory's node details as they are.
