---
title: Portfolio Ontology
description: The OpenForge ontology that gives the portfolio registry shared meaning — concepts, controlled vocabularies, relation semantics, graph checks, impact queries, and the Rust engine.
project: OpenForge
path: openforge/ontology
order: 1042
lastModified: 2026-12-30
---

# Portfolio Ontology

> Based on OpenForge main d275f05 (2026-12-28) · checked 2026-12-30

The ontology gives the portfolio registry **shared meaning**: which concepts exist, which values each field may take and what they mean, and how registry fields map to concepts. The data lives in `ontology/`, the engine in the Rust crate `crates/openforge-ontology`, and CI validates it.

## Implementation Status

- **Implemented**: Phase 1 (vocabulary, schema validation, baseline), Phase 2 (relation semantics, graph check, impact query), and relation axioms, data-axiom rules, derived-edge provenance, remedy hints, external alignment, and the portfolio wiki export (`wiki/`) with its freshness check
- **Not implemented**: Phases 3–4 are a roadmap; for example, the bitemporal model and candidate-term flow are recorded as designs only. The first consumer of Phase 4 (AI/MCP semantic query) is the wiki; querying beyond that has not started.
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

Concepts include Project, Capability, Role, Category, Relationship, Standard, Decision (ADR), SecuritySignal, LegacyEvidence, ExternalContribution, Milestone, ProjectStatus, Maintainer, and more. `Domain` is a topic tag from the controlled `domain` vocabulary, and a value outside it fails as `unknown-term`. `SecuritySignal` is aligned to EARL `TestResult` as `close`.

## Relation Semantics

| Type | Meaning | Usage |
|---|---|---|
| `consumes` / `provides` | one relation seen from both ends; impact flows from provider to consumer | active |
| `standardizes` | source publishes a rule expected to influence the target | active |
| `reference-implementation` | source's experience feeds a reusable rule of the target standard | active |
| `shared-contract` | portable contract shared without a hard dependency (symmetric) | active |
| `depends-on`, `implements`, `security-impact`, `control-surface` | reserved, no edges today | reserved |

Among the reserved types, `implements` means the source conforms to a specification, interface or capability contract that the target publishes and builds its own implementation instead of calling it; `control-surface` means a UI, CLI or operator console through which people inspect or change the target. In `relations.json`, `transitive` means an impact path may continue past the edge; it is not an OWL transitive-property claim.

## Commands

```bash
openforge ontology validate --format json
openforge ontology graph
openforge ontology impact narwhal --min-impact medium
openforge ontology export --check
```

- `validate`: first checks the definitions for contradictions (`ontology-inconsistent` cannot be baselined), then fails with `unknown-term` when a registry value is not in its vocabulary.
- `graph`: builds the graph from `relationships.json` edges and `capability-ownership.json` ownership pairs, and checks undefined types, unknown endpoints, ownership-edge gaps, self-loops, asymmetry violations, and transitive cycles. Inverse edges are derived, not stored, and carry provenance (`via`, `premises`).
- `impact`: lists the projects a change can reach through impact-propagating edges, with the path; a path's strength is its weakest edge impact.
- `export [--out <dir>] [--check]`: generates the portfolio wiki (next section).
- Common flags: `--source-root`, `--today YYYY-MM-DD` (reproducible results), `--format text|json`, `--ontology-dir`. Exit codes: 0 pass/query answered, 1 violations, 2 usage error or unusable input.

## Wiki Export

`openforge ontology export` writes a Markdown wiki that agents and people read instead of the JSON files, into `wiki/` (default `--out` is `<source-root>/wiki`). There is one page per project, capability, relation type and concept plus `index.md`; 54 pages are committed, not counting the READMEs.

- Each page has a **facts block** (generated from the registry, `graph` and `impact`; never edited by hand) and a **narrative block** (prose from people and LLM drafts that export preserves). Facts carry no dates, commit hashes or volatile registry fields (`status`, `adoption_percent`).
- `--check` writes nothing and exits 1 if a page would change. A stale page with no matching entry is reported and never deleted. Exit codes: 0 up to date, 1 drift or a stale page, 2 unusable input.
- CI (`rust-quality`) runs `export --check`, so a change to `portfolio/` or `ontology/` must regenerate `wiki/` in the same change.
- The [ontology research workflow](/oss/en/openforge/reference/workflows) can propose project narratives as drafts opening with a `> **Draft (proposed):**` line; a reviewer checks the evidence and deletes that line. Reviewed text is never overwritten.
- Current narrative status: 50 of the 53 pages other than `index.md` carry a reviewed narrative, and no page still has a draft line. The project, capability, relation-type and concept pages were filled in batches of about five, alternating a draft PR with a PR that marks the batch reviewed (#244–#265). The recently registered `kairos`, `cka-lab` and `oss-agent-toolkit` project pages have no narrative yet.
- `scripts/ontology/check_wiki_freshness.py` warns when a draft has waited more than 14 days, when facts changed after a reviewed narrative, or when it has been unchanged for more than 180 days (based on git history; warn-only in CI).

## External Standard Alignment

Concepts link to widely used outside vocabularies through `alignments[]`. `match` is one of `exact|close|broader|narrower|related`, read from the concept's side (`broader` means the outside term is wider). Only the IRI is recorded; no outside term data is downloaded or imported, and the schema checks the shape. A December 2026 review compared the term definitions and mappings against these standards and tightened them (#266, #268–#271).

| Concept | Outside term | match |
|---|---|---|
| Project | `http://usefulinc.com/ns/doap#Project` | close |
| Project | `https://schema.org/SoftwareSourceCode` | related |
| Maintainer | `http://xmlns.com/foaf/0.1/Agent`, `http://www.w3.org/ns/prov#Agent` | broader |
| Decision, LegacyEvidence, SecurityFinding | `http://www.w3.org/ns/prov#Entity` | broader |
| Standard | `http://purl.org/dc/terms/Standard` | close |
| SecuritySignal | `http://www.w3.org/ns/earl#TestResult` | close |

## Certification and Baseline

- Every concept and term starts as `proposed`. Only a maintainer moves an entry to `certified`, in a reviewed PR; no AI lane certifies anything. `scripts/ontology/certify_terms.py` fills the certification fields in bulk for a maintainer who has reviewed them; it never commits or opens a PR. Commit `69c4f59` (2026-12-27) moved the 147 reviewed entries to `certified` (certification date 2026-12-22); the four reserved relationship types remain `proposed` in `relations.json` and the `relationship-type` vocabulary.
- Each `known-issues.json` entry has an owner, reason, and `review_by`. CI fails on a new violation, a stale entry, or an expired entry; entries within 14 days of `review_by` only warn.

## Canonical Source

- [Portfolio Ontology](https://github.com/dasomel/openforge/blob/main/docs/ontology.md)
- [`ontology/`](https://github.com/dasomel/openforge/tree/main/ontology)
