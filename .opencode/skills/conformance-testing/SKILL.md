---
name: conformance-testing
description: Write and maintain tests that prove specs are satisfied. Use when adding tests, tagging requirement IDs, creating fixtures/snapshots, running Vitest, or fixing traceability failures.
---

# Conformance testing

Tests are the evidence that requirements are met, and the input to
`scripts/traceability.ts`.

## Tagging

- Every test title must include `[AREA-RNNN]`, e.g.
  `it('[LANG-R001] classifies tokens and records line/column spans', ...)`.
- One test may reference multiple IDs if it genuinely covers several.
- Never tag a test with an ID that does not exist in a spec (orphan tag).

## Placement

| Area | Location |
| --- | --- |
| Library engine conformance | `test/conformance/**` |
| Wrapper, gallery, bundled-resource and actual sample acceptance | `../modeler-playground/test/conformance/**` |
| Language fixtures | `test/fixtures/language/**` |
| Model fixtures | `test/fixtures/models/**` |
| Legacy parity | `test/parity/**` |

## Practices

- Prefer deterministic assertions; inject RNG/clock/resolver.
- Snapshots are allowed for ASTs, IR, and vertex buffers — review them.
- Investigate failures. Never `.skip`/`.todo` a
  requirement test without a linked open question in the spec.
- Tests must run without a GPU unless explicitly marked as integration.

## Commands

- `npm test` runs the default library suite. Run optional browser gates separately.
- `npm run traceability` — regenerate coverage and fail on gaps.

## Checklist

- [ ] Each requirement has at least one tagged test before the spec reaches
      `Implemented`.
- [ ] No orphan tags.
- [ ] Deterministic (no wall-clock/random).
- [ ] Snapshot changes reviewed intentionally.

## Repository ownership (SPEC-0790)

Keep library checks independent of a sibling webapp checkout. Split mixed suites:
engine regressions use isolated library fixtures; wrapper/sample acceptance runs
in webapp. Preserve stable IDs, assertions and optional native-browser gates.
`spec/test-ownership.json` assigns webapp-owned IDs; all others belong
to the library. Each owner must supply its own tagged evidence. Supplemental tags
cannot replace designated-owner tests, and an external declaration is not coverage.

For cross-repository changes run `npm run check` in each repository.
Run `npm run traceability:workspace` at the library root
with both roots present to audit combined evidence. Local library auditing performs
no sibling I/O. Webapp writes test/TRACEABILITY.md; library writes spec/TRACEABILITY.md;
combined writes spec/TRACEABILITY-WORKSPACE.md. Never use literal real requirement
tags in synthetic governance fixtures, where they would create false coverage.

## Editable gallery content (SPEC-0830)

Public sample names, category counts and artistic designs are editorial content.
Audit the current registry for manifests, resources, compilation, thumbnails and
provenance. Do not bind engine/UI regressions to `../modeler-playground/public/samples`: use
library-owned engine fixtures and playground-owned feature fixtures. Native wrapper
gates run through `../modeler-playground/scripts/test-browser.mjs`, which builds the production
application with a frozen fixture catalog into a unique temporary directory.
Production builds and Pages checks continue to inspect the live gallery.

SPEC-0830/0840 explicitly retire historical sample-design obligations; their IDs
remain recorded as Superseded. Preserve active behavioral assertions and native
gates. Never refresh regression fixtures automatically to match gallery edits.
