---
title: CLI Reference
description: Commands, flags, exit codes, input file formats (rules, policy, calibration, post-restore verification) and environment variables of the openforge, openforge-cli and openforge-baseline binaries.
project: OpenForge
path: openforge/reference/cli
order: 1056
lastModified: 2026-12-28
---

# CLI Reference

> Based on OpenForge main 43620b3 (2026-12-27) · checked 2026-12-28

This page collects the commands and flags implemented in `src/main.rs`, `src/bin/` and `src/lib.rs` in one reference. For assessment layers and score interpretation see [Maturity Assessment CLI](/oss/en/openforge/assessment); for individual rules see the [Assessment Rule Catalog](/oss/en/openforge/reference/assessment-rules).

## Binaries

| Binary | Role |
|---|---|
| `openforge` | Unified CLI with the `assess`, `compare`, `calibrate`, `baseline` and `ontology` subcommands |
| `openforge-cli` | Front end. `assess` passes its arguments unchanged to the `openforge` binary in the same directory (or `openforge` on PATH if it is not there); `compare` and `baseline` run directly. It has no `calibrate` or `ontology`. |
| `openforge-baseline` | Stand-alone baseline tool with only `create` and `check`, using positional arguments. |

If the first argument is not one of `assess`, `compare`, `calibrate`, `baseline` or `ontology`, `openforge` parses all arguments as `assess` flags (`openforge . --format json`). Errors are printed to stderr as `openforge: <message>` with exit code 1.

CI (`rust.yml`) and the release workflow (`release-rust.yml`) build four targets: `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`, `x86_64-apple-darwin` and `aarch64-apple-darwin`.

## `openforge assess [PATH]`

| Flag | Default | Description |
|---|---|---|
| `PATH` | `.` | Repository root to assess |
| `--format text\|json` | `text` | Standard output format |
| `--output FILE` | — | Writes the JSON report to a file regardless of `--format` |
| `--rules FILE` | built-in `rules/maturity-v0.1.json` | Replaces the L1 ruleset with another JSON file |
| `--profile NAME` | — | Built-in applicability profile: `production`, `kubernetes-platform`, `oss-library`, `repository` |
| `--policy FILE` | — | JSON with applicability and time-bounded waivers. With `--profile`, fields set explicitly in the policy file override the preset and waivers are added. |
| `--fail-under N` | — | Exit code 2 when the overall score is below N |
| `--run-execution` | off | Runs the built-in L2 build/test/lint probes. Target repository code may execute. |
| `--runtime` | off | Collects read-only L3 evidence from the selected kube context |
| `--kube-context CTX` | current context | Passed as `kubectl --context` |
| `--namespace NS` | all | Limits namespaced runtime checks to one namespace |
| `--post-restore-spec FILE` | — | `RT-021` post-restore functional probe spec |
| `--web-cache-url URL` | — | `WEB-008`: one HEAD request to the given image URL |
| `--web-cache-effectiveness-url URL` | — | `WEB-009`: two HEAD requests to the given image URL |

- Exit codes: 0 success, 2 below `--fail-under`, 1 input or execution error. Argument parsing errors such as an unknown flag or an invalid value exit with 2 from the argument parser (clap).
- File collection skips the `.git`, `target`, `node_modules` and `vendor` directories.
- Text output shows the overall score, grade and level, whether execution and runtime evidence were enabled, the policy summary (`not-applicable`, `waived`, `expired`, `invalid` counts) and category scores, and lists only `FAIL`, `SKIP`, `WAIVED` and `NOT_APPLICABLE` findings. `FAIL` findings include their remediation text.

### JSON report

The schema string is `openforge-assessment/v0.20`. Top-level fields are `schema`, `ruleset`, `root`, `execution_enabled`, `runtime_enabled`, `runtime_context`, `runtime_namespace`, `post_restore_spec`, `policy`, `overall`, `grade`, `level`, `categories` and `findings`. Each finding has `rule_id`, `category`, `title`, `status`, `score`, `weight`, `evidence` and `remediation`. Category and overall scores are computed from `PASS`/`FAIL` findings only and rounded to one decimal place.

## Input file formats

### Custom ruleset (`--rules`)

```json
{
  "version": "my-rules-v1",
  "rules": [
    {"id": "DOC-001", "category": "Documentation", "title": "README is present", "weight": 8,
     "check": {"type": "any_file", "patterns": ["README.md", "README-*.md"]},
     "remediation": "Add a clear README."},
    {"id": "SEC-003", "category": "Security", "title": "Security scanning exists in CI", "weight": 7,
     "check": {"type": "contains", "patterns": [".github/workflows/*.yml"], "needles": ["codeql", "trivy"]}}
  ]
}
```

- `any_file`: `PASS` when at least one file matches a glob; the matching paths become evidence.
- `contains`: `PASS` when a file matching a glob contains a needle string, compared case-insensitively.
- A ruleset cannot define commands. L2 execution probes are only the built-in list compiled into the binary, and web asset and runtime rules are always added independently of the ruleset.

### Policy file (`--policy`)

```json
{
  "profile": {"name": "kubernetes-platform", "include_rules": ["*"], "exclude_rules": ["RT-021"]},
  "waivers": [
    {"rule_id": "RT-005", "reason": "Legacy singleton workload until HA migration.", "expires": "2026-12-31"}
  ]
}
```

| Condition | Result |
|---|---|
| Rule ID not in `include_rules`, or matched by `exclude_rules` | `NOT_APPLICABLE` (an empty `include_rules` includes everything) |
| Waived rule is `FAIL`, has a reason, and expires today or later | `WAIVED` |
| Empty reason, or `expires` not in `YYYY-MM-DD` form | Waiver ignored, `invalid_waivers` incremented |
| Expiry date has passed | Stays `FAIL`, `expired_waivers` incremented |

An omitted `profile.name` is `default`. The policy produces an `fnv1a64:` fingerprint from the sorted include/exclude lists and waivers, recorded as `policy.fingerprint` in the report; list order does not change it.

Built-in profile scopes:

| Profile | Included rule prefixes |
|---|---|
| `production` | all |
| `kubernetes-platform` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `PLT`, `EXE`, `RT` (no `WEB`) |
| `repository` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `PLT`, `WEB`, `EXE` (no `RT`) |
| `oss-library` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `WEB`, `EXE` (no `PLT`, `RT`) |

### Post-restore verification spec (`--post-restore-spec`)

```json
{
  "probes": [
    {"name": "api-health", "namespace": "production", "service": "api", "port": 8080,
     "path": "/healthz", "expect_contains": "ok"}
  ]
}
```

Each probe performs only a GET via `kubectl get --raw /api/v1/namespaces/<namespace>/services/http:<service>:<port>/proxy<path>`. `expect_contains` is optional; when set, the response body must contain the string. The rule is `PASS` only when every probe succeeds, the score is proportional to the success ratio (weight 10), and a request error or missing expected string counts as a failure of that probe. Without `--runtime`, or with a spec that is missing, empty, unreadable or invalid JSON, `RT-021` is `SKIP`. An example is in `examples/post-restore-verification.json`.

## `openforge compare BEFORE AFTER`

| Flag | Default | Description |
|---|---|---|
| `--format text\|json` | `text` | Any other value is an error |
| `--output FILE` | — | Writes the comparison JSON (`openforge-comparison/v0.2`) |
| `--fail-on-regression` | off | Exit code 2 when any rule regressed |

Rules are classified as `ADDED`, `REMOVED`, `UNCHANGED`, `IMPROVED` (score up or `FAIL`→`PASS`), `REGRESSED` (score down or `PASS`→`FAIL`), and `CHANGED` for any other status change. A different assessment schema, ruleset version, policy profile or fingerprint adds a warning and sets `compatible` to `false`.

## `openforge calibrate ASSESSMENT EXPECTATIONS`

```json
{
  "project": "dasomel/narwhal",
  "commit": "<40-character SHA>",
  "profile": "kubernetes-platform",
  "expectations": {
    "GOV-001": {"classification": "true_finding", "rationale": "No Code of Conduct is present."}
  }
}
```

`classification` is one of `true_finding`, `false_positive`, `not_applicable` or `accepted`. The output schema is `openforge-calibration/v0.2`; its summary contains the counts of assessed, classified, unclassified, inactive and failed rules, per-classification counts, `failure_precision_percent` and `classification_coverage_percent`. Flags are `--format text|json`, `--output FILE` and `--require-complete` (exit code 2 while unclassified rules remain). Reference calibration files are in `examples/calibration/`.

## `openforge baseline`

```bash
openforge baseline create ASSESSMENT [OUTPUT]          # OUTPUT defaults to .openforge/baseline.json
openforge baseline check BASELINE CURRENT [--fail-on-regression] [--require-compatible] [--json]
```

`create` copies the assessment JSON, adds `_baseline` metadata (`openforge-baseline/v0.1`, source assessment schema, ruleset, overall score, policy profile and fingerprint) and creates the parent directory. `check` prints the same comparison as `compare` and evaluates incompatibility (exit code 3) before regression (exit code 2). `openforge-baseline create|check` and `openforge-cli baseline` take the same arguments.

## `openforge ontology`

| Subcommand | Description |
|---|---|
| `validate` | Validates the ontology files and the registry values they map |
| `graph` | Checks the typed relationship graph |
| `impact PROJECT [--min-impact low\|medium\|high]` | Lists projects affected by a change in PROJECT (default `low`) |
| `export [--out DIR] [--check]` | Generates the portfolio wiki (default `<source-root>/wiki`); `--check` writes nothing and exits 1 on drift or a stale page |

Common flags are `--source-root` (default `.`), `--ontology-dir` (default `<source-root>/ontology`), `--today YYYY-MM-DD` and `--format text|json`. Semantics and exit codes are on [Portfolio Ontology](/oss/en/openforge/ontology).

## Runtime environment

- Runtime rules call `kubectl` from PATH (`get`, `get --raw`). Without `kubectl`, or without the API or permissions, the rule is `SKIP`.
- `RT-026` and `RT-027` read the `metrics.k8s.io` API; `RT-017` reads the Prometheus Pod through a port-9090 proxy (`/api/v1/targets`).
- The `OPENFORGE_NOW` environment variable (an RFC 3339 timestamp) sets the reference time for the certificate (`RT-012`), backup (`RT-013`) and restore (`RT-016`) freshness calculations. Without it the current UTC time is used.
- The repository's calibration workflows put a recorded `kubectl` replacement script from `examples/runtime-fixtures/<fixture>/` first on PATH and run the same binary, reproducing healthy/degraded runtime verdicts without a real cluster.

## Canonical Source

- [`src/main.rs`](https://github.com/dasomel/openforge/blob/main/src/main.rs) · [`src/bin/`](https://github.com/dasomel/openforge/tree/main/src/bin)
- [Assessment Policy](https://github.com/dasomel/openforge/blob/main/docs/assessment-policy.md) · [Baseline](https://github.com/dasomel/openforge/blob/main/docs/assessment-baseline.md) · [Calibration](https://github.com/dasomel/openforge/blob/main/docs/assessment-calibration.md)
- [Post-Restore Verification](https://github.com/dasomel/openforge/blob/main/docs/runtime-post-restore-verification.md) · [Execution Evidence](https://github.com/dasomel/openforge/blob/main/docs/execution-evidence.md)
