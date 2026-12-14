---
id: SPEC-0500
title: Sacred Geometry Scene Collection
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0500 — Sacred Geometry Scene Collection

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten original standalone scenes in webapp/public/samples/sacred-geometry.

## Motivation

Owner requests ten scenes related to sacred geometry following the genre galleries.

## Goals and Non-goals

Distinct geometric constructions, editable named rules, useful lit views and
webapp discovery. Existing native raster authoring only; no engine/API changes,
external assets, religious/scientific claims or manufacturing guarantees.

## Terminology

Circle diagrams use equal-radius center constructions. Metatron's Cube here is
the complete graph of13 specified centers. The yantra is an inspired nine-triangle
composition, without a claim of canonical proportions or43 exact subdivisions.

## Requirements

- **GEO-R051** (MUST) The directory MUST contain exactly the ten .mdg files below.
  Every default MUST compile through createModeler without external resources,
  emit nonempty finite positions/normals/colors/weights and fewer than150000
  triangles, and return no evaluation-limit diagnostics. Recompile and seek0
  after seek1 MUST reproduce initial positions exactly.
- **GEO-R052** (MUST) Each scene MUST implement its listed construction through
  named assembly/component rules, document subject/construction/finite bounds in
  source comments and produce a distinct full default position-buffer hash.
  All repeats MUST be finite; any recursion MUST shrink to a positive minsize.
  Doubling maxiter MUST preserve all five geometry attribute buffers. Explicit
  mathematical construction/count witnesses MUST cover the circle diagrams,
  complete graph, regular solids, spiral and interlocking-triangle relief.
- **RND-R116** (MUST) The selector and direct sample URLs MUST expose all ten
  files. Each MUST define camera, target and lights, with geometry bounds inside
  square and16:9 default camera frusta. Native R/G/B and LIGHT authoring MUST work
  on WebGL2 without MATERIAL. README MUST list files, constructions, editing and
  opening instructions, distinguishing inspired designs from exact constructions.
  Browser verification MUST load all ten by selector and direct URL on WebGL2,
  show visible models without page errors and capture all ten for inspection.

| File | Construction |
| --- | --- |
| 01-seed-of-life.mdg | Seven equal circles: one center and six centers one radius away |
| 02-flower-of-life.mdg | Nineteen equal circles on a radius-two hexagonal lattice |
| 03-vesica-piscis.mdg | Two equal circles one radius apart and their exact circular-arc lens |
| 04-metatrons-cube.mdg | Thirteen centers, thirteen node rings and all78 pairwise connectors |
| 05-merkaba-star-tetrahedron.mdg | Two opposite congruent regular tetrahedra with edge cages |
| 06-platonic-solids.mdg | Tetrahedron, cube, octahedron, dodecahedron and icosahedron study |
| 07-golden-spiral.mdg | Logarithmic spiral growing by phi each quarter turn and a phi-ratio frame |
| 08-toroidal-weave.mdg | Twenty-four rotated closed1:1 torus curves forming a woven field |
| 09-sierpinski-tetrahedron.mdg | Three finite four-way half-scale subdivision levels,64 solid tetrahedra |
| 10-yantra-inspired-relief.mdg | Four upward/five downward triangles, lotus rings and four-gated enclosure |

## Grammar and Interface

Existing .mdg syntax only; independent files without fonts, textures or imports.

## Semantics

Static geometric studies. Literal coordinates/relative turtle poses may describe
analytic curves or polyhedra where the DSL lacks procedural numeric expressions.
Document formulas/counts. Geometry may overlap intentionally. Count/ratio witnesses
refer to centerlines/design coordinates, apart from finite tube radii and rounding.

## IR Mapping

Existing scene/evaluator/geometry/camera/light representations unchanged.

## Errors and Edge Cases

Arbitrary edits retain existing engine diagnostics. No exact topology/export
watertightness claims. Native colors indicate visual grouping, not emission/bloom.

## Acceptance Criteria

Given each named file, compiling and seeking0,1,0 yields finite bounded geometry
and exact initial positions. Raising the guard does not change any buffer. Given
source/math witnesses, the specified constructions/counts exist and hashes differ.
Given selector/direct URLs, all ten open with visible usefully framed models.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R051 | ../webapp/test/conformance/geometry/sacred-geometry-scenes.test.ts — compile/finite/budget/repeatability |
| GEO-R052 | same file — constructions/counts/ratios/distinct hashes/guard independence; independent review |
| RND-R116 | same file — catalog/README/frusta; wrapper gallery browser test and all-ten preview inspection |

## Parity Notes

Original v2 models; no legacy migration or edits.

## Open Questions

None; this is a geometric art collection with explicit construction scope.

## Changelog

- 2026-12-04 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit ten-design catalog, mathematical/count witnesses, finite deterministic
  output and native-raster camera/browser checks. Independent review requested
  before samples; independent spec_review approved without blockers. No engine
  expansion authorized or necessary.

- 2026-12-04 — Implemented all ten scenes, selector entries, local guide and17
  tagged tests. First focused run passes all17, including emitted-coordinate
  mathematical/count witnesses, finite/bounded output, exact seek/recompile,
  distinct hashes, guard-doubling equality and both camera-frustum aspects.
  Browser previews and independent conformance review follow.

- 2026-12-04 — Verified after independent conformance review pass. Independent
  checks confirm exact opposite tetrahedra, supporting convex faces for all five
  regular solids and analytic spiral/24torus paths with residuals below1e-12.
  Full npm run check /tmp/sacred-full-check.log exits0:968 tests pass,19 existing
  optional skips,237 passing files; typecheck/lint/spec-lint/trace/build/ESM/UMD/
  declarations pass.57specs/419IDs/413covered; six prior Draft gaps unchanged,
  no orphans/new gaps. /tmp/sacred-browser.log passes1/0skips for all ten selector/
  direct loads explicitly on WebGL2; no page errors. Web build passes. Actual
  Chromium SwiftShader used; no native GPU claim. All ten captures and
  /tmp/sacred-geometry-contact.png visually inspected. All three requirements covered.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
