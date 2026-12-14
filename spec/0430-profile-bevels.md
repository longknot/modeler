---
id: SPEC-0430
title: Convex Profile Bevels
status: Verified
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0430 — Convex Profile Bevels

## Summary

SPEC0470 adds optional edgecollapse true for local-event bevel meshes. Omission retains this contract; the plaque now demonstrates the event-aware mode.

SPEC-0450 adds explicit `permissive true` for intentionally invalid derived bevels; omitted/false preserve this strict contract. The earlier permissive .02 and strict .001/.02 plaque witnesses remain separately tested.

SPEC-0440 extends BEVEL support to capped compound contours, including concave glyph boundaries, holes and islands; the other straight-sweep restrictions remain.

Implement BEVEL blocks on capped convex profiles for single straight extrusions.

## Motivation

Owner requested trying the proposed DSL for chamfered and rounded cap boundaries.

## Goals and Non-goals

True constant-distance polygon offsets, independent width/depth and rounded
bands. Initial support: single simple strictly convex XY contour with local Z=0 at every point, single LINETO
or ALINETO segment per path (independent paths may reuse the profile) along local positive Z, identical positive endpoint scale,
orientation, bone, material, color and weight. No concave/compound profiles,
multiple-segment paths, changing frames, negative scale, holes or arbitrary mesh bevels.

## Terminology

Width: inward offset in profile units. Depth: axial bevel depth in the same units.

## Requirements

- **LANG-R028** (MUST) Built-in BEVEL MUST parse `BEVEL { width number
  [depth number] [segments number] }`, properties in any order, with width
  required, depth defaulting to width and segments defaulting to1. Positive finite
  width/depth and integer segments1..32 MUST be required; unknown/duplicate keys,
  missing width/body, params and malformed values MUST return LANG-E009 or
  existing lexical/numeric LANG errors. Exact user rule BEVEL MUST retain ordinary
  rule precedence. Command metadata MUST lower/serialize as optional bevel:
  {width,depth,segments}; validation MUST reject malformed metadata with IR-E002
  (nonfinite IR-E003), or placement on other built-ins. LineProfile MUST carry
  the same optional metadata through stream serialization.
- **GEO-R036** (MUST) BEVEL in profile evaluation MUST decorate the entire profile,
  require CLOSE/CAP, and reject duplicate BEVEL or BEVEL inside CONTOUR/RAILWARP (ordinary helper calls allowed) with
  GEO-E005. Outside profile evaluation it MUST be inert. Geometry MUST enforce
  the support scope above and GEO-E005 for unsupported paths/profiles, collapsed
  insets or extrusion length <=2*depth*scale. Each polygon edge MUST move inward
  by width; intersection of neighboring offset lines defines the inset vertex.
  Insets MUST remain strictly convex with every edge positive length and every
  inset point inside all original offset halfplanes. CW and CCW MUST work.
- **GEO-R037** (MUST) Segments1 MUST produce a straight chamfer. For N>1 bands
  sample k=0..N, theta=k*pi/(2*N), offset=width*(1-sin(theta)), bottomZ=depth*(1-cos(theta)),
  topZ=L-depth*(1-cos(theta)), where L is extrusion length in profile units.
  Connect corresponding ring points, preserve outer XY and axial bounds, cap
  only inset end rings and generate finite unit normals blending outward vertex
  edge-bisectors with cap normals (sin(theta),cos(theta)); chamfer faces use
  normalize(depth*radial +/- width*[0,0,1]), minus at bottom and plus at top. Radial is the normalized sum of adjacent outward edge unit normals. A straight wall joins the two full-outline rings. Original point color/weight attributes MUST survive.
  Output MUST be deterministic; omitted BEVEL MUST preserve existing behavior.
The historical RND-R109 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

No public methods. BEVEL is a case-insensitive built-in profile marker whose
property names are lowercase; literal numbers only. Metadata is additive/optional.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Profile-local width/depth scales with the whole extrusion. Material/vertex color
and weights inherit as existing profiles. Fail rather than clamp unsupported cases.
No BEVEL means identical legacy profile surface/cap generation.

## IR Mapping

Optional bevel metadata on AST Command, IR CommandInvocation and LineProfile.
No IR version bump because omitted metadata preserves existing documents.

## Errors and Edge Cases

LANG-E009 syntax/domains; IR-E002/E003 malformed metadata; GEO-E005 for invalid
profile geometry or unsupported sweep. Capped XY convex polygons only, at least3
unique points. Reject collinear corners and self-intersections. Segment zero length
with bevel MUST reject instead of silently omitting geometry.

## Acceptance Criteria

Given a square or polygonal circle, when bevelled, then inset edge distances,
cap areas, axial bounds, normals and deterministic output match the formulas.
Given unsupported contour/path/size, when compiled, then GEO-E005 is returned.
Given the example URL, when rendered, then all three disc treatments are visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R028 | test/conformance/geometry/bevel.test.ts and ../modeler-playground/test/conformance/geometry/bevel.test.ts — syntax, lowering, IR serialization/validation |
| GEO-R036 | same file — profile context, insets, invalid geometry and paths |
| GEO-R037 | same file — bands/caps/normals/bounds, determinism and omitted equivalence |
| RND-R109 | same file — sample/selector/docs; browser screenshot witness |

## Parity Notes

New v2 feature; legacy unchanged.

## Open Questions

Concave profiles, glyph holes and multisegment paths are future extensions.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review;
  bounded first implementation with explicit support restrictions and diagnostics.
  Independent review requested before implementation.

- 2026-12-02 — Resolved independent review with explicit normals/signs, per-path admission, planar/helper scope and companion cross-references; approval retained after self-review.

- 2026-12-02 — Implemented and Verified after independent spec_review approval
  and conformance_review pass. Review caught raw nonunit-quaternion sweep admission;
  normalize both endpoint orientations before comparison/axis tests, with regression.
  Seven focused tests cover syntax/IR, convex/CW/rotated offsets, cap area, numeric
  intermediate rounded rings/normals, color/weight preservation, independent paths,
  scope/size rejection and deterministic output. Earlier check attempts exposed
  formatting/missing test import errors, corrected without weakening assertions.
  Final npm run check /tmp/bevel-verified-check.log exits0:904pass/19existing
  optional skips,230passing files, typecheck/lint/spec/trace and builds/declarations.
  Webapp build /tmp/bevel-web-build.log passes. Actual Chromium/SwiftShader direct
  URL /tmp/bevel-preview-final.log passes without page errors; wider-framed
  /tmp/beveled-disc.mdg.png visually confirms all three treatments. No shaders,
  legacy or public methods changed. Concave/compound/multisegment bevels deferred.

- 2026-12-02 — Approved SPEC0440 extension under ADR-0009 after self-review; compound bevel rejection superseded by topology-preserving offset support.

- 2026-12-02 — SPEC0440 compound bevel extension approved under ADR-0009 after self-review and Verified after independent review, numeric/font/browser witnesses and full909-test pass. Existing syntax/metadata unchanged; compound rejection superseded for safe topology-preserving offsets.

- 2026-12-03 — Approved SPEC0450 optional permissive extension under ADR-0009 after self-review, following explicit owner request; strict requirements remain for omitted/false.

- 2026-12-03 — SPEC0450 optional permissive extension Implemented and Verified after independent reviews, strict regressions, full913-test pass and actual .02 plaque/browser artifacts witness.

- 2026-12-03 — Approved SPEC0470 edge-collapse MVP under ADR-0009 after self-review; previous mode fixtures remain separately tested.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
