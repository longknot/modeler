---
id: SPEC-0460
title: Experimental Clipped Miter Bevels
status: Verified
owners: [core]
created: 2026-12-03
updated: 2026-12-14
---

# SPEC-0460 — Experimental Clipped Miter Bevels

## Summary

SPEC0470 adds optional edgecollapse true for local-event bevel meshes. Omission retains this contract; the plaque now demonstrates the event-aware mode.

Optional miterlimit clips sharp bevel joins in permissive mode.

## Motivation

Owner requests the proposed miter-limit/clipped-join experiment on the M plaque.

## Goals and Non-goals

True clipped joins with two offset vertices at limited corners. No disappearing
edge cleanup, remeshing, rounded joins or extension of strict topology validation.

## Terminology

Miter ratio: length of unit-distance offset intersection from original vertex.

## Requirements

- **LANG-R030** (MUST) BEVEL MUST accept optional finite numeric miterlimit>=1,
  once, in any property order; malformed values/duplicates MUST reject existing
  LANG diagnostics. Optional metadata MUST survive AST/IR/profile serialization;
  invalid present values MUST reject IR-E002/E003 or direct-geometry GEO-E005.
  Omitted metadata shape and geometry MUST remain unchanged.
- **GEO-R043** (MUST) miterlimit MUST require permissive true (otherwise GEO-E005).
  On normalized active boundaries, let adjacent outward normals be a (incoming), b (outgoing) and
  u=normalize(a+b). If the ordinary unit offset miter length exceeds limit L,
  replace that corner by two corresponding vertices. Their displacement vectors
  w satisfy dot(u,w)=L and respectively dot(a,w)=1 and dot(b,w)=1. Positions at
  inset d are p-d*w. This clips the join with a straight segment perpendicular
  to u, rather than merely shortening a single displacement. Unaffected corners
  MUST retain their original vertices/offsets. Original contour data/attributes
  MUST remain unchanged. Reject undefined/nonfinite arithmetic with coded errors.
- **GEO-R044** (MUST) Stitch expanded corresponding rings using existing bevel
  formulas, assigning normals along their displacement directions. In permissive
  caps, original triangles MUST map original corner indices to incoming clipped
  vertices, adding one triangle (incoming,outgoing,next incoming) for each split
  corner to follow the clipped cap boundary. Existing winding correction remains.
  Output MUST be finite/deterministic; omitted limit MUST preserve SPEC0450 output.
  This does not repair collapsing edges or guarantee valid cap topology.
The historical RND-R112 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

`BEVEL { width .02 segments 4 permissive true miterlimit 1.1 }`.
No public methods, new errors or IR version changes.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Limit measures bisector projection divided by inset distance. At d0 a split pair
coincides with its original corner; this is intentional, including degenerate
bands on the outer straight wall. Caps use transported triangles plus clip wedges.
Strict mode remains unchanged and rejects explicit miterlimit.

## IR Mapping

Optional numeric bevel.miterlimit on existing AST/IR/profile objects.

## Errors and Edge Cases

Limits below1, nonfinite values, invalid source contours and unsupported sweeps
remain errors. No automatic width reduction or removal of the M's tiny ledge.

## Acceptance Criteria

Given an acute corner, when limited, then two offset points satisfy the clip and
edge equations, while the unbounded corner stays beyond the clip line. Given the
M scene, when toggling the limit, then the rendered geometry changes reproducibly.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R030 | test/conformance/geometry/miter-limit.test.ts and ../modeler-playground/test/conformance/geometry/miter-limit.test.ts — parsing/metadata/invalid values |
| GEO-R043 | same file — independent acute-corner equations, unchanged inputs, strict rejection |
| GEO-R044 | same file — expanded rings/caps, finite/determinism; prior bevel regressions |
| RND-R112 | same file — actual source; browser limited/unlimited screenshots and repeat PNG |

## Parity Notes

New v2 experiment; legacy unchanged.

## Open Questions

Disappearing-edge cleanup and strict clipped-join validation remain future work.

## Changelog

- 2026-12-03 — Approved under ADR-0009 after spec-authoring checklist self-review;
  explicit clipping equations, cap treatment, bounds and tests. Independent review requested.

- 2026-12-03 — Implemented and Verified after independent spec_review approval
  and conformance_review pass. Independent exterior/hole probe satisfies clip
  equations within1.33e-15 and confirms cap wedge counts/order. Full npm run check
  /tmp/miter-check.log exits0:917pass/19existingoptional skips,233passing files,
  builds/declarations. Subsequent additional clockwise-hole regression passes in
  /tmp/miter-focused-final.log5miter tests; final typecheck/lint also pass.
  Initial20focused bevel regressions pass. Webapp final build passes
  /tmp/miter-web-build-final.log. Actual Chromium/SwiftShader comparison
  /tmp/miter-browser.log1pass0skips verifies repeated PNG and different limited/
  unlimited cavity captures. /tmp/miter-limited-M.png and
  /tmp/miter-unlimited-M.png visually inspected: clipped joins visible, inner
  disappearing-edge fold remains as expected. Source/README strict restoration
  explicitly removes miterlimit as well as permissive. No remeshing or font edits.

- 2026-12-03 — Approved SPEC0470 edge-collapse MVP under ADR-0009 after self-review; previous mode fixtures remain separately tested.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
