---
title: Portfolio Ontology
description: The OpenForge ontology that gives the portfolio registry shared meaning — concepts, controlled vocabularies, relation semantics, graph checks, impact queries, and the Rust engine.
project: OpenForge
path: openforge/ontology
order: 1042
lastModified: 2026-12-11
---

# Portfolio Ontology

> Based on OpenForge main 5bfb7e5 (2026-12-08) · checked 2026-12-11

The ontology gives the portfolio registry **shared meaning**: which concepts exist, which values each field may take and what they mean, and how registry fields map to concepts. The data lives in `ontology/`, the engine in the Rust crate `crates/openforge-ontology`, and CI validates it.

## Implementation Status

- **Implemented**: Phase 1 (vocabulary, schema validation, baseline), Phase 2 (relation semantics, graph check, impact query), and relation axioms, data-axiom rules, derived-edge provenance, remedy hints, and external alignment
- **Not implemented**: Phases 3–4 are a roadmap; for example, the bitemporal model and candidate-term flow are recorded as designs only.
- Rust is the only engine; the earlier Python scripts are retired.

## Boundary

- OpenForge is the source of truth for portfolio-level meaning. The ontology reads `portfolio/*.json` and never rewrites it.
- It manages meaning and links only; downstream repositories keep their own domain models.
- It is **JSON plus JSON Schema**, not RDF/OWL, JSON-LD, or a graph database.

## Files

| Path | Role |
|---|---|
| `ontology/concepts.json` | concepts with definitions, links, mappings, and certification |
| `ontology/vocabularies/*.json` | one controlled vocabulary per value set |
| `ontology/relations.json` | semantics of each relationship type (direction, inverse, impact) |
| `ontology/known-issues.json` | baseline of accepted current violations |
| `ontology/schemas/*.schema.json` | contracts for the four file kinds |

Concepts include Project, Capability, Role, Category, Relationship, Standard, Decision (ADR), SecuritySignal, LegacyEvidence, ExternalContribution, Milestone, ProjectStatus, Maintainer, and more.

## Relation Semantics

| Type | Meaning | Usage |
|---|---|---|
| `consumes` / `provides` | one relation seen from both ends; impact flows from provider to consumer | active |
| `standardizes` | source publishes a rule expected to influence the target | active |
| `reference-implementation` | source's experience feeds a reusable rule of the target standard | active |
| `shared-contract` | portable contract shared without a hard dependency (symmetric) | active |
| `depends-on`, `implements`, `security-impact`, `control-surface` | reserved, no edges today | reserved |

## Commands

```bash
openforge ontology validate --format json
openforge ontology graph
openforge ontology impact narwhal --min-impact medium
```

- `validate`: first checks the definitions for contradictions (`ontology-inconsistent` cannot be baselined), then fails with `unknown-term` when a registry value is not in its vocabulary.
- `graph`: builds the graph from `relationships.json` edges and `capability-ownership.json` ownership pairs, and checks undefined types, unknown endpoints, ownership-edge gaps, self-loops, asymmetry violations, and transitive cycles. Inverse edges are derived, not stored, and carry provenance (`via`, `premises`).
- `impact`: lists the projects a change can reach through impact-propagating edges, with the path; a path's strength is its weakest edge impact.
- Common flags: `--source-root`, `--today YYYY-MM-DD` (reproducible results), `--format text|json`, `--ontology-dir`. Exit codes: 0 pass/query answered, 1 violations, 2 usage error or unusable input.

## Certification and Baseline

- Every concept and term starts as `proposed`. Only a maintainer moves an entry to `certified`, in a reviewed PR; no AI lane certifies anything.
- Each `known-issues.json` entry has an owner, reason, and `review_by`. CI fails on a new violation, a stale entry, or an expired entry; entries within 14 days of `review_by` only warn.

## Canonical Source

- [Portfolio Ontology](https://github.com/dasomel/openforge/blob/main/docs/ontology.md)
- [`ontology/`](https://github.com/dasomel/openforge/tree/main/ontology)
