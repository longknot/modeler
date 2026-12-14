---
id: SPEC-0830
title: Gallery Test Isolation
status: Verified
owners: [core, webapp]
created: 2026-12-14
updated: 2026-12-14
---

# SPEC-0830 — Gallery Test Isolation

## Summary

Public gallery artwork may be added, changed or removed without changing engine or UI regression fixtures. This owner-approved policy replaces permanent per-model design and collection-size contracts; it preserves traceability and active behavior checks.

## Motivation

Tests currently freeze rule names, petal counts, category inventories and particular sample files. Ordinary content editing therefore breaks unrelated conformance checks.

## Goals and Non-goals

Keep engine regression coverage, wrapper behavior/native gates, and current gallery integrity. Retire artwork-specific acceptance obligations explicitly. No runtime engine/API changes, automatic baseline refresh, traceability bypass, skipped failing tests or publication.

## Terminology

Live gallery is src/sample-library.ts plus public/samples assets. A regression fixture is a versioned test-owned source/resource independent of that directory. A fixture browser build uses the production application code with only its catalog and sample assets substituted at build time; it is never deployed.

## Requirements

- **GOV-R010** (MUST) Engine regressions MUST use library-owned fixtures. Webapp feature tests that require named sample content MUST use versioned test-owned sources/resources and a fixture catalog, independent of public/samples and production catalog membership. Existing active behavioral assertions and optional native-browser environment gates MUST be preserved. Production builds and deployment checks MUST continue to use the live gallery, auditing all currently declared resource kinds without requiring historical kinds or named models to remain present. Fixture assets MUST NOT be copied automatically from live content during checks.
- **RND-R176** (MUST) CPU gallery acceptance MUST enumerate the current SAMPLES registry, load each corresponding manifest/source and its declared resources, decode font/mesh/HDR dependencies, and compile with a capable injected backend to finite nonempty geometry or primitives (finite positions/normals/colors/weights and primitive centers/radii; indexed counts are not prescribed). Failures MUST identify the sample and underlying diagnostic. No fixed names, category counts, rule structure or artistic output counts may constrain live gallery acceptance. RND-R139 source/dependency hashes, metadata and rendered PNG checks MUST remain enforced.

## Grammar and Interface

Keep npm run check and npm test. Add an explicit fixture browser build/runner command; browser conformance wrappers and npm test use it. Production npm run build, gallery generation and Pages checks continue to use dist and public. New requirement ownership is webapp; existing historical ownership/IDs remain recorded.

## Semantics

A registry removal requires removing its catalog/provenance entries; unused files need not be deleted and do not count as selectable content. A source/dependency edit requires regenerating gallery provenance/thumbnail. Empty registries are valid: gallery tests iterate the registry without imposing a minimum count. Fixture catalogs may be small and fixed; assertions about their contents test UI behavior, not shipped art.

CPU compilation uses all existing manifest fonts/meshes and advertises all material models, scalable bones and mixed part submission. Image resources are loaded as nonempty bytes; this detects missing/empty resources but deliberately does not claim image format/pixel decoding (that remains native texture coverage). Environments are decoded with loadSceneEnvironment. The smoke checks default source/time rather than imposing animation/art contracts. Unknown/invalid resources, stale catalog/provenance and compile diagnostics fail normally.

Historical sample-only specs are Superseded; IDs are never reused. Explicit fixture-witness amendments also cover ANIM-R031/ANIM-R040/ANIM-R041, RND-R070/RND-R073/RND-R085/RND-R086/RND-R087/RND-R092/RND-R102/RND-R138/RND-R164, and the active environment controls RND-R130/RND-R131.

Mixed specs retain active engine requirements and move sample-only declarations unchanged to Superseded SPEC-0840. Where a mixed engine requirement previously required a public demo, the witness is explicitly changed to an isolated fixture, preserving the behavioral contract. Existing already-isolated library tests remain unchanged. Unique font bevel/cutout, material/refraction, dynamic and nested rigid motion assertions move to library fixtures. Pure artistic geometry/count/readme checks and collection-opening loops are retired. Native feature witnesses (fonts, parameters, selector/URL, cameras, environment, animation, textures, meshes, editor/export and failure recovery) remain enabled under their existing gates using fixtures.

Retirement map:

| Original specification | Stable IDs | Disposition |
| --- | --- | --- |
| 0360-modular-rollercoaster.md | RND-R096, RND-R097, RND-R098 | Superseded; artwork is editable gallery content. |
| 0380-recursive-experiments.md | GEO-R031, GEO-R032, RND-R105 | Superseded; artwork is editable gallery content. |
| 0390-lathe-vase.md | GEO-R033, RND-R106 | Superseded; artwork is editable gallery content. |
| 0400-maple-leaf.md | GEO-R034, RND-R107 | Superseded; artwork is editable gallery content. |
| 0410-flower-scene.md | GEO-R035, RND-R108 | Superseded; artwork is editable gallery content. |
| 0480-biology-scenes.md | GEO-R047, GEO-R048, RND-R114 | Superseded; artwork is editable gallery content. |
| 0490-sci-fi-scenes.md | GEO-R049, GEO-R050, RND-R115 | Superseded; artwork is editable gallery content. |
| 0500-sacred-geometry-scenes.md | GEO-R051, GEO-R052, RND-R116 | Superseded; artwork is editable gallery content. |
| 0510-chemistry-models.md | GEO-R053, GEO-R054, RND-R117 | Superseded; artwork is editable gallery content. |
| 0520-compact-sample-models.md | GEO-R055, GEO-R056, RND-R118 | Superseded; artwork is editable gallery content. |
| 0530-compact-sample-models-second.md | GEO-R057, GEO-R058, RND-R119 | Superseded; artwork is editable gallery content. |
| 0540-architecture-scenes.md | GEO-R059, GEO-R060, RND-R120 | Superseded; artwork is editable gallery content. |
| 0600-nested-bone-scenes.md | ANIM-R042, ANIM-R043, RND-R124 | Superseded; artwork is editable gallery content. |
| 0630-environment-demo-scenes.md | RND-R129 | Retired in SPEC-0840; RND-R130/RND-R131 stay active with fixture-based witnesses. |
| 0670-christmas-tree-scene.md | GEO-R063, GEO-R064, RND-R144 | Superseded; artwork is editable gallery content. |
| 0690-skirt-dancer.md | GEO-R067, GEO-R068, GEO-R069, RND-R146 | Superseded; artwork is editable gallery content. |
| 0770-fantasy-scenes.md | GEO-R070, GEO-R071, RND-R172 | Superseded; artwork is editable gallery content. |
| 0780-bone-explorations.md | ANIM-R044, ANIM-R045, RND-R173 | Superseded; artwork is editable gallery content. |
| Mixed engine/sample specifications | RND-R093, RND-R094, RND-R095, RND-R109, RND-R110, RND-R111, RND-R112, RND-R113 | Original declarations preserved in SPEC-0840. |

## IR Mapping

No runtime/IR changes. Artifacts are test fixtures, fixture build output, conformance results and traceability matrices.

## Errors and Edge Cases

Missing fixture files fail tests, with no live-gallery fallback. Missing live registered sources/manifests/resources, invalid manifests, compile errors and nonfinite/empty output fail with sample context. Changes to live files cannot refresh or overwrite regression fixtures. Build output for browser fixtures is separate from dist so deployment cannot accidentally use it. Concurrent gated native invocations MUST use unique temporary fixture build directories and clean them up after child completion; no invocation may clear another invocation’s served assets.

## Acceptance Criteria

Given a removed or redesigned gallery entry and coherently regenerated catalog/provenance, when checks run, then no historical name/count/rule assertion fails; engine/UI fixtures remain byte-identical.

Given a current registered sample with an invalid source or missing dependency, when live acceptance runs, then it fails with that sample identity. Given a stale source hash or thumbnail, RND-R139 still fails.

Given an empty/minimal synthetic live gallery and a fixture browser build, when feature checks run, then their catalog and assets still come exclusively from test fixtures. Given a production build, its registry/assets match the live gallery.

Given migrated regression fixtures, when the library check runs without a sibling webapp checkout, then all migrated engine assertions still pass.

## Test Plan

GOV-R010: modeler-playground/test/conformance/governance/sample-isolation.test.ts checks fixture catalog/build boundaries and no live sample reads in feature suites; actual fixture browser build plus selected native feature checks; modeler-v2/test/conformance/governance/test-ownership.test.ts continues library independence enforcement. Migration map and verification evidence are in plans/0830-gallery-test-isolation.md. Library regressions retain active engine requirement tags.

RND-R176: modeler-playground/test/conformance/scene/sample-compilation.test.ts enumerates the real registry; helper tests inject tiny valid, invalid and missing-resource scenes. Existing scene/gallery.test.ts retains RND-R139 provenance/PNG assertions and live catalog equality. Run full checks in both repositories and combined traceability.

## Parity Notes

No legacy edits. Gallery artwork is editorial content; legacy parity does not require preserving a particular gallery inventory.

## Open Questions

None. The owner explicitly approved the proposed retirement and isolation changes on 2026-12-14.

## Changelog

- 2026-12-14 — Drafted owner-requested removal of artwork/inventory contracts with stable engine/browser fixtures and current-registry gallery acceptance. Authoring self-review: deterministic fixtures, strict live failure reporting, explicit retirement map, retained active behavior/traceability, separate production build and tagged tests.

- 2026-12-14 — Approved under ADR-0009 after authoring self-review and independent spec-reviewer approval. Owner explicitly authorized these retirements; review preserved active environment race/control requirements and clarified mixed fixture witnesses. ANIM-R031 ownership moves to the library with its regression test.

- 2026-12-14 — Approved review clarification before runner concurrency changes: each gated invocation uses its own temporary fixture build and cleans up after completion, preserving independently enabled native gates.

- 2026-12-14 — Implemented: retire historical art/inventory suites and their unused baselines; preserve font bevel/cutout/two-rail, dynamic, nested/articulated, glass and tendrils regressions in library fixtures. Frozen webapp feature catalog/resources, unique temporary browser builds with TAP output, current-registry compile/resource checks and exact provenance membership are implemented. The gallery generator prunes retired provenance entries. No engine/API runtime code changed.
- 2026-12-14 — Live acceptance exposed city/train-on-track.mdg ANIM-E005. Explicit SCENE dynamic ownership makes the existing scene valid in the current wrapper; source design remains, thumbnail/provenance regenerated and visually inspected. Removed stale unregistered animation.mdg/glyph-profile.mdg provenance. File-upload-only animation fixture also explicitly owns dynamic evaluation.
- 2026-12-14 — Verification evidence: full Node24 library check1070pass17existing optional skips, builds/declarations; full webapp check178pass17existing optional skips plus3adapter cases. Native Chromium159 NVIDIA/Pascal fallback=false:6editor/environment/gallery feature cases pass0skip; actual MODELER_EDITOR_BROWSER gated wrappers pass2/2 with TAP. Same production artifact passes software Chromium148 Pages smoke at / and /modeler-playground/, each129manifests271URLs, including UMD compile/render/font/icon/link checks. Final migrated strict metallic witness passes. Traceability tooling and active behavioral thresholds are unchanged.

- 2026-12-14 — Verified after independent conformance-reviewer PASS: both full gates, migrated assertions, actual native wrappers and two-mount production evidence are green. All487active requirements retain designated-owner evidence;67Superseded IDs remain historical. Spec authoring and conformance checklists satisfied.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
