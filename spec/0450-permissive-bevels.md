---
id: SPEC-0450
title: Permissive Experimental Bevels
status: Verified
owners: [core]
created: 2026-12-03
updated: 2026-12-14
---

# SPEC-0450 — Permissive Experimental Bevels

## Summary

SPEC0470 adds optional edgecollapse true for local-event bevel meshes. Omission retains this contract; the plaque now demonstrates the event-aware mode.

SPEC0460 adds optional experimental miterlimit in permissive mode; omission preserves this contract. The earlier limit1.1 plaque variant remains separately tested.

An explicit BEVEL permissive flag generates experimental self-intersecting bevels.

## Motivation

Owner explicitly requests seeing results despite faulty cavity/offset geometry.

## Goals and Non-goals

Opt-in generation of folded/colliding/overlapping bevel surfaces, preserving
strict defaults. No repair, manifold/printability guarantees or arbitrary sweeps.

## Terminology

Permissive: skip derived-offset topology admission, retaining finite geometry
and valid original contour requirements. Transported cap: original cap triangle
connectivity applied to corresponding offset vertices.

## Requirements

- **LANG-R029** (MUST) BEVEL MUST accept optional lowercase `permissive true`
  or `permissive false` in any property order, once. Other values/duplicates MUST
  return LANG-E009 or existing syntax diagnostics. AST/IR/LineProfile metadata
  MUST preserve an optional boolean permissive field; malformed present values
  MUST reject IR-E002 (geometry direct input GEO-E005). Omitted MUST retain the
  previous exact metadata shape and strict behavior; explicit false MUST retain
  strict geometry behavior.
- **GEO-R041** (MUST) True MUST bypass derived edge-collapse/reversal,
  inter/self-contour contact, nesting/topology and inset convexity restrictions,
  and permit overlapping end bevels when length<=2*depth*scale. Bare closed
  profiles MAY be concave in this mode. Keep width/depth finite positive,
  segments1..32, original valid closed planar simple contours, nonzero straight
  positive-local-Z sweep and constant positive scale/frame/attributes.
  Undefined offset intersections (reversing corners), malformed source contours
  and nonfinite/overflowing geometry MUST still return coded diagnostics.
  Never clamp widths or repair the output. Strict mode MUST retain all guards.
- **GEO-R042** (MUST) Permissive geometry MUST stitch existing corresponding
  offset rings using the existing formulas/normals, and emit end caps by
  transporting the valid original triangulation to the offset vertices without
  revalidating/retriangulating the inset. Input contours/attributes MUST remain
  unchanged. Finite output MUST repeat exactly on recompile and seek0 after seek1;
  triangles may overlap, invert, or incorrectly cover openings, as explicitly
  accepted by the owner. Omitted/false and existing strict witnesses MUST pass.
The historical RND-R111 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

No public methods or new error codes. BEVEL gains one literal boolean property.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Classify/triangulate the original valid contours using nonzero fill; derive the
same offsets but skip continuous topology validation in permissive mode. Every
original cap vertex maps to its corresponding inset vertex. Bare profiles use
this same contour path when permissive. Omitted/false run existing strict paths.

## IR Mapping

Optional boolean bevel.permissive, additive metadata, no IR version change.

## Errors and Edge Cases

This intentionally renders invalid derived surfaces. Original invalid contours,
unsupported sweeps and nonfinite arithmetic remain errors because they do not
provide usable finite ring correspondence. Width is never silently reduced.

## Acceptance Criteria

Given a profile rejected for excessive width, when permissive true is set, then
finite experimental bands/caps render. Given omission/false, then the same width
still rejects. Given invalid metadata/sweep/source, then typed diagnostics remain.
Given the text sample, when opened, then the .02 bevel and its defects are visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R029 | test/conformance/geometry/permissive-bevel.test.ts and test/conformance/geometry/font-permissive-bevel-regression.test.ts — parser/IR/geometry validation and omitted shape |
| GEO-R041 | same file — collapsed/colliding/concave/deep bevels accepted only when true, retained guards |
| GEO-R042 | same file — transported caps, attributes/immutability/determinism and strict regressions |
| RND-R111 | same file — actual-font source/compile/seek; browser repeated PNG/screenshot |

## Parity Notes

New explicit artistic/diagnostic option; legacy unchanged.

## Open Questions

Automatic remeshing/repair remains future work; user explicitly accepts defects.

## Changelog

- 2026-12-03 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit owner authorization for faulty derived geometry, opt-in mode, preserved
  strict tests/guards and defined cap fallback. Independent review requested.

- 2026-12-03 — Implemented and Verified after independent spec_review approval
  and conformance_review pass. Existing cap winding correction remains allowed
  after transporting original triangle connectivity. Four new tests plus thirteen
  prior strict/font/convex tests pass17focused. Old strict font fixture explicitly
  derives .001/permissive false from the unchanged sample outline, retaining .02
  rejection and all hole/island/area assertions. Actual permissive source has its
  own compile/seek/recompile and strict-switch rejection witness.
  Full npm run check /tmp/permissive-bevel-check.log exits0:913pass/19existing
  optional skips,232passing files, typecheck/lint/spec/trace and builds/declarations.
  Webapp build /tmp/permissive-bevel-web-build.log passes. Actual Chromium/
  SwiftShader /tmp/permissive-bevel-browser.log1pass0skips verifies sample/font/
  direct URL and exact repeated PNG; overview /tmp/permissive-bevel-web.png and
  magnified M cavity /tmp/permissive-bevel-cavity.png visually inspected, showing
  wider rims and the intended folded cavity artifact. No original font changes,
  shader changes, geometry repair, strict guard removal or silent width clamping.

- 2026-12-03 — Approved SPEC0460 clipped-join extension under ADR-0009 after self-review.

- 2026-12-03 — SPEC0460 optional miterlimit extension Implemented and Verified after independent reviews, full check917pass plus final hole regression/typecheck/lint and browser comparison.

- 2026-12-03 — Approved SPEC0470 edge-collapse MVP under ADR-0009 after self-review; previous mode fixtures remain separately tested.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
