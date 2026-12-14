---
id: SPEC-0440
title: Compound Profile Bevels
status: Verified
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0440 — Compound Profile Bevels

## Summary

SPEC0470 adds optional edgecollapse true for local-event bevel meshes. Omission retains this contract; the plaque now demonstrates the event-aware mode.

SPEC-0450 adds explicit `permissive true` for intentionally invalid derived bevels; omitted/false preserve this strict contract. The earlier permissive .02 and strict .001/.02 plaque witnesses remain separately tested.

Extend BEVEL to capped compound profiles including concave glyph boundaries,
holes and disconnected material islands. Enable text-cutout-circle.mdg.

## Motivation

Owner requests rounded bevels around both plaque perimeter and text cutouts.

## Goals and Non-goals

Preserve existing syntax, straight single-segment sweep restrictions and convex
bare-profile behavior. Support closed compound XY contours, including concave
ones, without topology changes. No contour remeshing, automatic width clamping,
multisegment sweeps, changing frames or new public API.

## Terminology

Active boundary: contour separating filled and empty space under nonzero fill.
Outward normal: right side of the normalized boundary (outer CCW, hole CW).
Offset distance d: distance into material, from0 through authored bevel width.

## Requirements

- **GEO-R038** (MUST) Profile-level BEVEL MUST accept closed capped compound
  contours and GLYPHS, remain forbidden inside CONTOUR/RAILWARP, and retain
  SPEC0430 parsing/defaults/metadata and sweep admission. Classify active
  boundaries by existing nonzero-fill semantics before offsetting; discard
  redundant internal boundaries as for existing compound geometry. For each
  active boundary, offset its lines toward material by d with outward right-side normal nOut,
  using dot(nOut,x)=dot(nOut,originalPoint)-d, then intersect adjacent lines. Outer contours and material islands
  MUST shrink; holes MUST expand. Straight collinear continuation MAY retain
  its vertex; reversals/degenerate corners MUST reject GEO-E005. Keep vertex
  correspondence, color and weight. Bare noncompound profiles retain SPEC0430.
- **GEO-R039** (MUST) Validate topology throughout d in[0,width], not just at
  rendered rings. Reject GEO-E005 if an edge collapses/reverses, any nonadjacent
  edges touch/cross, contours touch/cross, or contour nesting/material roles
  change. This includes transient collisions between valid endpoints. Validation
  MUST be deterministic, preserve input contours, and reject rather than repair
  or clamp widths. A continuous vertex-edge incidence check on linearly moving
  vertices is an acceptable witness; adjacent collinear continuations are allowed.
- **GEO-R040** (MUST) Generate bottom/top rings using SPEC0430 band formulas and
  normals with outward directions computed from active material boundaries.
  Stitch only corresponding points within each contour. Cap inset end rings
  using compound triangulation with all holes and islands intact. Finite unit
  normals MUST face into cutout holes and outward on material exteriors; cap
  normals MUST be opposite at the two ends. Preserve axial bounds, straight wall
  outline, attributes and deterministic compile/seek output. Omitted BEVEL and
  existing convex-bevel outputs MUST retain their existing behavior.
The historical RND-R110 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

No syntax, API, IR fields or metadata changes. BEVEL remains outside CONTOUR.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Each offset vertex is affine in d. For general contour edges, vertex-edge
orientation is quadratic in d; candidate roots plus edge collapse checks can
prove separation for the entire interval. Existing compound classification
and triangulation validate original and inset caps, preserving holes/islands.
Circle is authored CW in the sample; nonzero classification normalizes active
boundaries before deriving normals. Do not rely on authored glyph normal hacks.

## IR Mapping

Existing LineProfile.contours and bevel metadata; no IR version change.

## Errors and Edge Cases

GEO-E005 for malformed/collapsed/colliding/unsupported geometry. Existing numeric
input and buffer errors remain. Tolerances MUST be documented in implementation;
near-tangent ambiguity MAY reject conservatively. Zero-width is still invalid.

## Acceptance Criteria

Given a compound square with a square opening and interior island, when bevelled,
then exterior/island caps shrink and the opening expands, with correct areas and
normals. Given a concave contour, when offset safely, then it generates valid
bands; given collapsing or colliding contours, including a transient collision,
then GEO-E005 is returned. Given the existing text sample, when opened in browser,
then beveled MODEL cutouts and O/D islands remain visible and repeat exactly.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R038 | test/conformance/geometry/compound-bevel.test.ts and test/conformance/geometry/font-compound-bevel-regression.test.ts — nonzero classification, hole/island directions, concave/collinear support, scopes |
| GEO-R039 | same file — collapse, inter/self-contour and transient collisions, unchanged inputs |
| GEO-R040 | same file — rings, cap area, normals, attributes, deterministic output; existing convex tests |
| RND-R110 | same file — actual bundled-font sample compilation/seek; browser screenshot and repeat witness |

## Parity Notes

New v2 feature; legacy remains untouched.

## Open Questions

Automatic topology repair, remeshing and varying sweeps remain future work.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit fill/offset/topology semantics and mapped numeric/browser witnesses.
  Independent review requested before implementation.

- 2026-12-02 — Resolved independent review with explicit offset-line equation/sign and collinear continuous-incidence coverage; approval retained after self-review.

- 2026-12-02 — Geometry evidence decision before sample update: unchanged bundled
  Open Sans Bold MODEL has a .003515625-unit flat ledge whose parallel offset
  collapses at width about.00196. Width.002/.01/.02 correctly reject; .001 passes.
  Set authored sample width.001/depth.02, retaining exact glyph outlines, size,
  topology and strict rejection. Add regression requiring .02 to reject. This
  revises the assumed demonstration width because the reference geometry makes
  .02 impossible without the explicitly deferred remeshing, not to bypass errors.

- 2026-12-02 — Implemented and Verified after independent spec_review approval
  (including the measured sample-width correction) and conformance_review pass.
  Continuous quadratic vertex-edge roots, collinear overlap candidates and edge
  reversal checks validate the entire offset interval. Five new tagged tests plus
  seven convex and one exact sharp-font regression pass13focused. Actual glyph
  tests verify O/D counter centroids remain capped, stroke interiors stay open,
  .02 rejects, cap area shrinks and compile/seek positions repeat byte-for-byte.
  Final npm run check /tmp/compound-bevel-complete-check.log exits0:
  909pass/19existingoptional skips,231passing files, typecheck/lint/spec/trace and
  all builds/declarations. Earlier run passed tests but ended143 before building;
  the complete rerun passed without relaxing checks. Webapp build passes
  /tmp/compound-bevel-web-build.log. Actual Chromium/SwiftShader browser test
  /tmp/compound-bevel-browser-closeup.log1pass0skips covers selector/direct URL,
  bundled font and exact repeated PNG. Overview /tmp/compound-bevel-web.png and
  magnified /tmp/compound-bevel-closeup.png visually inspected: subtle bevel rims,
  open strokes and retained O/D islands. No font outline or renderer changes.

- 2026-12-03 — Approved SPEC0450 optional permissive extension under ADR-0009 after self-review, following explicit owner request; strict requirements remain for omitted/false.

- 2026-12-03 — SPEC0450 optional permissive extension Implemented and Verified after independent reviews, strict regressions, full913-test pass and actual .02 plaque/browser artifacts witness.

- 2026-12-03 — Approved SPEC0470 edge-collapse MVP under ADR-0009 after self-review; previous mode fixtures remain separately tested.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
