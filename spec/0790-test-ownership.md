---
id: SPEC-0790
title: Test Ownership and Repository Independence
status: Verified
owners: [core, webapp]
created: 2026-12-06
updated: 2026-12-14
---

# SPEC-0790 — Test Ownership and Repository Independence

## Summary

Library checks are self-contained. Wrapper, gallery, bundled-resource and actual
sample acceptance tests run in webapp, with explicit requirement ownership and
strict per-owner and combined traceability gates.

## Motivation

Library conformance currently imports uncommitted sibling wrapper code/assets.
A library checkout cannot reproduce the tested state. Moving those tests must
preserve assertions, stable requirement IDs and enforcement.

## Goals and Non-goals

Separate test ownership without changing engine or wrapper runtime behavior.
Keep engine regressions and isolated fixtures in the library. Preserve existing
optional native-browser gates. No requirement renumbering, assertion deletion,
new renderer semantics, publication or repository restructuring.

## Terminology

Owner is modeler-v2 or webapp. The webapp owner uses the sibling checkout
modeler-playground. Evidence paths start with the actual checkout name.
The CLI retains --project webapp and requires modeler-playground/test for
playground and combined audits, even if a stale webapp folder exists. Registry is modeler-v2/spec. External ownership is
a declaration of responsibility, not proof that a test exists or has passed.

## Requirements

- **GOV-R001** (MUST) Library typecheck, lint, spec lint, traceability, tests and build MUST succeed without accessing a sibling webapp checkout after installing its own dependencies. Wrapper tests and actual public sample acceptance MUST run under webapp. Mixed suites MUST retain engine assertions locally and move wrapper/sample assertions with their dependencies; no active behavioral assertions or native gates may be removed. SPEC-0830
  explicitly retires historical gallery design contracts and replaces public
  sample dependencies with isolated fixtures; those retirements are exempt.
- **GOV-R002** (MUST) A versioned spec/test-ownership.json registry MUST explicitly list webapp-owned requirement IDs; all other IDs belong to modeler-v2. Unknown IDs, duplicate assignments, invalid owner/schema and malformed manifests MUST fail traceability. Existing IDs and requirement meaning MUST be preserved. Multiple owners may supply supplemental tests, but each Implemented/Verified requirement MUST have a tagged test under its designated owner.
- **GOV-R003** (MUST) Each owner's traceability command MUST scan its own .test.ts and .test.mjs files, fail for orphan tags and missing Implemented/Verified owned requirements, and retain Approved warnings and Deferred/Superseded exemptions. Library-only auditing MUST perform no sibling I/O, and mark external ownership explicitly rather than counting it as tested. Webapp auditing MUST fail if its test root or the library registry is absent. Combined auditing MUST require both roots and enforce both owners, without substituting supplemental tests for missing owner evidence.
- **GOV-R004** (MUST) Repository scripts and documentation MUST expose library-only and webapp-only checks plus combined traceability checks, generate deterministic owner-labeled matrices with actual evidence paths, and identify optional native-browser skips separately from executed coverage. Cross-repository test paths in affected specifications MUST identify the modeler-playground checkout explicitly. Governance regression tests MUST demonstrate missing owner evidence, orphan tags, malformed ownership and unavailable roots fail rather than silently bypassing checks.

## Grammar and Interface

Ownership JSON is exactly {"version":1,"webapp":["AREA-RNNN", ...]}, with unique
known IDs; the array is sorted for review. Specs remain in modeler-v2/spec.
Commands from modeler-v2: npm run traceability (local) and npm run
traceability:workspace (both). From modeler-playground: npm run traceability and npm run
check (build, local traceability and CPU conformance). Existing npm test retains
native browser integration and also runs CPU conformance/traceability. Native
launch options and environment gates remain unchanged.

## Semantics

SPEC-0830 supersedes public gallery membership/design obligations: named
demos are isolated regression fixtures and need not remain shipped samples.
Active engine semantics and native behavioral gates remain unchanged.

Local library matrix includes all requirements with explicit owner and local
or externally-owned designation; external declarations do not add to local
covered counts. Webapp matrix includes owned requirements plus supplemental
locally tagged requirements. Combined report contains both evidence sets and
requires designated-owner coverage. Outputs sort requirements and test paths. Library output is spec/TRACEABILITY.md; webapp output is test/TRACEABILITY.md; combined output is spec/TRACEABILITY-WORKSPACE.md and MUST NOT overwrite either local report.
Missing required input directories and malformed files fail nonzero.
The scanner continues static tag discovery; a tag proves a test reference,
not execution. Test command results establish execution, and browser gates
continue reporting skips. Wrapper CPU conformance does not launch a browser
unless an existing explicit integration environment variable is enabled.
Library browser tooling declares its own Playwright dependency rather than
importing it from sibling node_modules. Library browser fixture inputs are local.

## IR Mapping

No runtime/IR changes. Observable artifacts are CLI exit status, diagnostics,
owner-labeled traceability matrices, test locations and standalone check output.

## Errors and Edge Cases

Missing registry/test roots, malformed JSON/schema, duplicate/unknown ownership,
unknown test tags and missing owned evidence fail with useful file/ID context.
A supplemental library tag in webapp cannot satisfy a missing library test.
Superseded requirements remain visible and exempt. Library-only auditing must
not claim that external tests were inspected. No empty placeholder tests.

## Acceptance Criteria

Given a checkout containing only modeler-v2 and installed dependencies, when
npm run check runs, then it succeeds without webapp files or dependencies.

Given migrated wrapper/sample tests, when webapp npm run check runs, then it
executes their CPU assertions and validates owned requirement tags.

Given missing webapp owner evidence or an unknown tag, when local webapp or
combined traceability runs, then it fails. Given an absent webapp checkout,
library traceability succeeds with external ownership labels and combined fails.

## Test Plan

GOV-R001: test/conformance/governance/test-ownership.test.ts independence guard
and full library check in a temporary standalone tree; migrated CPU suite and
preserved native gates. GOV-R002/003/004: same tagged governance suite builds
small temporary spec/test roots and verifies positive/negative audit outcomes,
owner counts, deterministic matrices and missing-root behavior. Existing migrated
requirements retain their original tagged assertions under modeler-playground/test/conformance.

## Parity Notes

No legacy edits or engine behavior changes. Separate wrapper ownership follows
ADR-0006/0007. Existing tag coverage remains enforced by each owning project.

## Open Questions

None.

## Changelog

- 2026-12-06 — Drafted owner-requested migration with explicit per-requirement ownership, self-contained library checks, owner-specific evidence and combined enforcement; no test/requirement weakening.

- 2026-12-06 — Approved under ADR-0009 after independent spec-reviewer approval and authoring self-review. Ownership declarations are not evidence; negative audit tests and a standalone checkout check preserve enforcement. Clarified combined audit scope and distinct matrix destinations.

- 2026-12-06 — Implemented migration across 51 test files, splitting 17 mixed suites and moving sample baselines/generation into webapp. Explicit ownership assigns 104 wrapper/sample IDs; 432 IDs remain library-owned (426 active, six superseded). Library browser tooling declares its own Playwright. No runtime engine/wrapper behavior changed.
- 2026-12-06 — Verified after independent conformance PASS and AST preservation audit of all original test titles, assertions and native gates. Ten governance regressions pass, including strict CLI exit codes, synthetic-tag isolation and generated-report lint exclusions. Full library check passes (1029 pass, 17 optional skips), as does a standalone library copy with no sibling webapp using its own installed dependency tree. Wrapper build/test-typecheck/traceability/CPU conformance passes (183 pass, 17 gated skips, plus four existing tracer-adapter tests passing); five selected native entry-point cases and one CPU sizing case pass without skips (editor/canvas plus both environment checks, including three shipped demo fixtures). Combined traceability covers all 530 active requirements; six superseded remain exempt. Default skipped native tests are not claimed as executed.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: decouple regression witnesses from public gallery membership; preserve dynamic ownership, retained geometry, deterministic seek/export and native integration assertions on stable fixtures.

- 2026-12-14 — Proposed checkout rename to match longknot/modeler-playground. Preserve ownership identifiers, required checks and both deployment mounts.
- 2026-12-14 — Approved under ADR-0009 after independent review and self-review. The repository name defines the checkout path. GOV-R001–004 cover independent checks, stale checkout rejection and evidence paths. GOV-R005–009 cover workflow paths, setup and artifact verification.
- 2026-12-14 — Checkout rename implemented and verified after independent conformance review. Both Node 24 checks and combined traceability passed with unchanged evidence. Software Chromium verified 129 manifests and 271 URLs at each mount, including standalone UMD rendering.
