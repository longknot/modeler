---
id: SPEC-0000
title: Conventions and Governance
status: Approved
owners: [core]
created: 2026-11-15
updated: 2026-12-06
---

# SPEC-0000 — Conventions and Governance

## Summary

Defines how specifications, requirements, tests, and decisions are structured in
`modeler-v2`, and how the process is enforced by tooling and CI.

## Motivation

A rewrite of a 3.3k-line language plus renderer will sprawl unless every
behavior is anchored to an approved, testable requirement. These conventions make
that anchor mechanical rather than aspirational.

## Goals and Non-goals

**Goals**

- One stable identifier per behavior, traceable from spec to test.
- A lifecycle that prevents code-before-spec.
- Tooling (`spec-lint`, `traceability`) and CI that fail on process violations.

**Non-goals**

- Prescribing implementation details; those belong to the area specs.
- Reproducing legacy behavior as truth; parity is evidence only.

## Terminology

| Term | Meaning |
| --- | --- |
| Spec | A file in `spec/` with frontmatter and a stable `SPEC-NNNN` id. |
| Requirement | A single observable behavior with an `AREA-RNNN` id. |
| Area | A short code grouping requirements (table below). |
| Traceability | The mapping requirement → tests, generated into `TRACEABILITY.md`. |
| ADR | Architecture Decision Record in `adr/`. |
| Parity | Behavioral comparison against `../modeler/`. |

### Areas

| Code | Ownership |
| --- | --- |
| `LANG` | Tokenizer, parser, AST |
| `EXPR` | Expression language and evaluation |
| `PRE` | Legacy preprocessor (superseded, ADR-0008) |
| `PARAM` | Parameters and presets |
| `MOD` | Module resolution and imports |
| `IR` | Intermediate representation |
| `EVAL` | Rule expansion, selection, recursion |
| `GEO` | Geometry drawables and buffers |
| `MSH` | Imported mesh resources, OBJ/STL decoding and placement |
| `MAT` | Surface material authoring, properties and transport |
| `RND` | Rendering backend contracts and implementations |
| `CAM` | View camera and orbit/zoom interaction |
| `LIGHT` | Rule-defined light sources |
| `ANIM` | Timeline, playback, seeking |
| `ISO` | Isosurfaces, expressions, marching cubes |
| `EXP` | STL/PNG export |
| `API` | Public library API and host integration |
| `GOV` | Process/governance (this spec) |

## Requirements

This spec is normative prose. Its rules are enforced by
`scripts/spec-lint.ts`, `scripts/traceability.ts`, and CI; feature requirements
belong in area specs.

Normative rules:

1. Requirement ids are `AREA-RNNN` and are never renumbered after approval.
2. Requirement bullets use the form
   `- **AREA-RNNN** (MUST|SHOULD|MAY) <observable behavior>`.
3. Tests reference requirement ids in their titles as `[AREA-RNNN]`.
4. Status is one of `Draft`, `In review`, `Approved`, `Implemented`, `Verified`,
   `Superseded`, `Deferred`.
5. Only `Approved` or later specs may be implemented. Approval is by a human or,
   under the autonomy policy (ADR-0009), by the agent after self-review, with a
   recorded `Changelog` rationale.
6. A `Deferred` or `Superseded` spec is parked. Its requirements are excluded
   from traceability gating and must not be implemented. `Superseded` specs
   name their replacement in the Summary/Changelog.
7. `modeler/` is read-only.
8. SPEC-0790 assigns wrapper/sample acceptance requirements explicitly through
   `spec/test-ownership.json`. All other requirements belong to the library.
   Each owner gates its own tagged evidence; an external declaration is not
   test coverage. Combined traceability requires both owners and both roots.

## Grammar and Interface

Spec frontmatter keys: `id`, `title`, `status`, `owners`, `created`, `updated`.

Required level-2 headings (enforced by `spec-lint`):

`Summary`, `Motivation`, `Goals and Non-goals`, `Terminology`, `Requirements`,
`Grammar and Interface`, `Semantics`, `IR Mapping`, `Errors and Edge Cases`,
`Acceptance Criteria`, `Test Plan`, `Parity Notes`, `Open Questions`,
`Changelog`.

Spec numbering: `0000` is conventions; topic specs increment by 5 (`0010`,
`0015`, `0020`, …). Error codes use `<AREA>-E<NNN>`, with each area owning a
documented numeric range (e.g. `LANG-E001`–`LANG-E099`,
`EXPR-E001`–`EXPR-E099`).

## Semantics

- `npm run lint:specs` fails on missing headings/metadata, invalid status, or
  duplicate requirement ids.
- `npm run traceability` fails when a requirement in `Implemented` or `Verified`
  has no tagged test under its designated owner, or when a test tag references an unknown requirement. Local library auditing labels external ownership without sibling I/O; webapp and combined auditing enforce webapp evidence (SPEC-0790).
- `Approved` requirements without tests emit warnings, not failures: approval
  precedes implementation, so tests are required when a spec moves to
  `Implemented`, not when it is approved.
- `Deferred` and `Superseded` requirements are listed in the matrix but do not
  require tests and do not emit warnings.
- Parsers return diagnostics as values; they do not throw for malformed user
  source.
- Both run in CI; neither may be weakened to pass.

## IR Mapping

Not applicable: this spec governs process, not runtime behavior.

## Errors and Edge Cases

Tooling exits non-zero on violations and prints file/line/requirement context.
Snapshots in `spec/TRACEABILITY.md` are generated, never hand-edited.

## Acceptance Criteria

```gherkin
Given a spec missing a required heading
When npm run lint:specs runs
Then it exits non-zero and names the file and heading

Given an Implemented requirement with no designated-owner test tag
When npm run traceability runs
Then it exits non-zero and lists the requirement
```

## Test Plan

The commands run in CI. SPEC-0790 adds tagged governance tests for ownership,
missing evidence, orphan tags, unavailable roots and deterministic matrices.

## Parity Notes

None.

## Open Questions

None.

## Changelog

- 2026-11-19 — Registered MAT for the separate Draft surface-material model
  in SPEC-0200. Registration does not approve its proposed language/API changes.

- 2026-11-18 — Broadened the RND area description to cover the shared
  rendering contract and future backends; existing RND IDs retain their owners.

- 2026-11-15 — Added the `LIGHT` area for rule-defined light sources.

- 2026-11-15 — Added the `CAM` area for the view camera and orbit/zoom
  interaction (`spec/0110`).
- 2026-11-15 — Added autonomous approval authority (ADR-0009): the agent may
  self-review and approve specs, recording the rationale.
- 2026-11-15 — Added `PARAM`/`MOD` areas and exempted `Superseded` requirements
  from traceability gating (ADR-0008).
- 2026-11-15 — Moved the traceability test gate from `Approved` to `Implemented`
  so approval is not blocked by not-yet-written tests; approved-but-untested
  requirements now warn instead of failing.
- 2026-11-15 — Added the `EXPR` area, 5-step spec numbering, and the
  `<AREA>-E<NNN>` error-code / diagnostics-as-values conventions.
- 2026-11-15 — Added the `Deferred` status and excluded deferred requirements
  from traceability gating (ADR-0003).
- 2026-11-15 — Created and approved as the process baseline.

- 2026-12-05 — SPEC0760 introduces MSH requirement/error area for imported mesh assets.

- 2026-12-06 — Approved SPEC-0790 ownership amendment under ADR-0009 after independent review: separate strict owner gates, combined evidence validation, stable IDs and no sibling dependency in library checks. Corrected the acceptance example to the existing Implemented/Verified gate (Approved remains warn-only).
