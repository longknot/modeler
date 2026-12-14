---
id: SPEC-0540
title: Creative Architecture Scenes
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0540 — Creative Architecture Scenes

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten original standalone architectural scenes in webapp/public/samples/architecture.

## Motivation

Owner requests ten creative architectural scenes. Recent model compaction work
motivates editable nested rules, repeated components and native transformations.

## Goals and Non-goals

Distinct architectural silhouettes with readable spatial/structural details,
useful views and compact reusable construction. Existing native raster DSL only;
no engine/API changes, external resources or engineering/physical simulation.

## Terminology

Components are scene-defined profile extrusions or raw triangle meshes. Colored
panels suggest glazing; native R/G/B and LIGHT provide all appearance. Units and
proportions are illustrative. Scene geometry is a finite decorative assembly.

## Requirements

- **GEO-R059** (MUST) Exactly the ten .mdg defaults below MUST exist in the new
  directory. Each MUST compile through createModeler with no limit diagnostics,
  emit finite nonempty geometry below150000triangles, reproduce initial positions
  exactly on recompile and seek0 after1, and have a distinct position hash.
- **GEO-R060** (MUST) Each scene MUST use named nested/repeated components and
  Construction/Bound comments. Emitted command witnesses MUST verify the table's
  defining component counts. Raising maxiter6000->12000 MUST preserve all5
  geometry attribute buffers, with a non-vacuous replacement. Geometry MUST be
  generated through native reusable rules, without imported meshes/assets.
- **RND-R120** (MUST) Selector and direct URLs MUST expose all ten. Each MUST
  define camera/target/lights, native R/G/B and LIGHT only, no MATERIAL, and
  have its full bounding box inside square and16:9 default camera frusta.
  README MUST list scenes, construction/edit/open instructions and conceptual
  scope. Actual WebGL2 browser checks MUST load/capture all ten by selector and
  direct URL, render visible geometry/export enabled without page errors; root
  and independent reviewer MUST inspect all ten previews.

| File | Construction/witness |
| --- | --- |
| 01-spiral-terrace-tower.mdg | Nine rotated floor slabs,72balustrade posts |
| 02-desert-courtyard-riad.mdg | Four arcades with16arch frames and one fountain bowl |
| 03-cliffside-dwellings.mdg | Six cantilever dwelling shells and six balconies on three cliff tiers |
| 04-lotus-pavilion.mdg | Eight four-triangle roof petals and eight columns |
| 05-suspension-footbridge.mdg | Two24segment main cables and18vertical hangers |
| 06-brutalist-library.mdg | Three cantilever book stacks,36sun fins and seven entrance steps |
| 07-bamboo-canopy-market.mdg | Twelve branching columns and twelve four-triangle canopies |
| 08-tidal-observatory.mdg | One dome BALL,24drum fins and twelve pier posts |
| 09-cascading-hanging-gardens.mdg | Five scaled garden tiers and sixty tree crowns |
| 10-hyperboloid-atrium.mdg | Forty-eight crossed straight generators,six floor rings and an oculus |

## Grammar and Interface

Existing .mdg syntax only; repeated components, transforms, profiles and optional
continuation. No changes to public library interfaces or editor behavior.

## Semantics

All scenes finite and static, with illustrative landscaping and opaque colored
glazing panels. Repetition describes architecture rather than copied vertex
lists; exceptions for unique roof facets, arch samples and hanger lengths are
allowed. No canonical real building, analysis or watertight union claim.

## IR Mapping

Existing profile/segment/vertex/BALL/camera/light streams and native geometry.

## Errors and Edge Cases

Arbitrary edits retain existing engine diagnostics. Intentional overlapping
architectural components are valid; every default stays inside existing guards.

## Acceptance Criteria

Given each scene, compiling and seeking0,1,0 yields finite deterministic unique
geometry and unchanged output under a doubled guard. Emitted components match
the table. Both camera aspect ratios frame the complete scene; all ten actual
browser previews display distinct architectural constructions without errors.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R059 | ../webapp/test/conformance/geometry/architecture-scenes.test.ts — compile/finite/budget/repeatability/distinctness |
| GEO-R060 | same file — emitted component counts, nested rules and all-five-buffer guard independence |
| RND-R120 | same file — catalog/README/frusta/native colors; wrapper all-ten WebGL2 gallery and independent preview review |

## Parity Notes

No legacy reads/edits or corpus migration. New authored scenes use the current
v2 DSL and existing wrapper catalog.

## Open Questions

None. Creative conceptual architecture with editable geometric assemblies.

## Changelog

- 2026-12-04 — Drafted ten-scene scope with named architectural witnesses,
  native-raster framing/determinism/browser checks and compact reusable rules.
  Independent review requested before implementation.

- 2026-12-04 — Approved under ADR-0009 after spec-authoring/conformance self-review:
  finite original catalog, emitted construction witnesses, guard/determinism/
  camera/browser evidence and explicit conceptual scope. Independent review
  requested; resolve any blockers before dependent implementation.

- 2026-12-04 — Independent spec_review approved without blockers. Tests verify
  two separate contiguous24segment bridge cable paths, vertical hangers and
  both24rod hyperboloid twist families at opposite110degrees, alongside the
  construction table and unique component placements.

- 2026-12-04 — Implemented: ten native architectural defaults, selector/README,
 21tagged tests. All21focused pass, including unique architectural components,
  cable continuity and opposite diagrid families. Initial all-ten browser pass;
  fixed arcade array cursor isolation so roofs/parapets stay over the columns.
  Final browser/build/full-check and independent conformance review underway.

- 2026-12-04 — Verified after independent conformance/math/visual approval. Final
  full check exits0:1018pass/19existing optional skips,241passing files/7skipped;
  typecheck/lint/spec-lint/trace/ESM/UMD/declarations pass.61specs/431IDs/425covered,
  six prior Draft gaps/no new gaps/orphans. Independent probes validate80roof
  triangle normals, cable/hanger contact, centered riad roofs, scaled tiers and
  open atrium contour winding/uncapped glazing. Final bridge beam position closes
  cable anchorage gap;21focused tests rerun/pass after that isolated placement
  polish. Final wrapper build and all-ten Chromium SwiftShader WebGL2 gallery
  pass, visible/export enabled/no page errors, selector/directURLs, all11source/
  dist files identical. Root/reviewer inspect all10final captures/contact sheet.
  Evidence /tmp/architecture-full-check.log, /tmp/architecture-focused-final.log,
  /tmp/architecture-web-build-final.log, /tmp/architecture-browser-final.log and
  /tmp/architecture-contact.png. No native GPU claim; no engine/API/legacy edits.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
