---
id: SPEC-0470
title: Engine Edge-Collapse Bevel MVP
status: Verified
owners: [core]
created: 2026-12-03
updated: 2026-12-14
---

# SPEC-0470 — Engine Edge-Collapse Bevel MVP

## Summary

Promote reviewed local offset events into an opt-in, topology-aware bevel mesh.

## Motivation

Owner authorizes an engine MVP focused on bevels after the isolated 2D experiment.

## Goals and Non-goals

Local edge collapse, triangle/point front termination and compound cap rebuilding.
No split/merge construction, clipping combination, general varying sweeps or new
boundary-growth DSL. Existing modes remain unchanged when this option is absent.

## Terminology

Front: active supporting edges of one normalized contour at offset d.
Critical distance: offset at which adjacent vertices meet and an edge vanishes.

## Requirements

- **LANG-R031** (MUST) BEVEL MUST accept optional boolean `edgecollapse true/false`
  with existing boolean syntax/error/duplicate rules. Metadata MUST preserve the
  optional boolean through AST/IR/profile and validate invalid values. Omission
  and false MUST preserve existing behavior. True MUST reject permissive true or
  any miterlimit with GEO-E005; retain existing positive straight single-segment,
  constant-frame and thickness>2*depth admission.
- **GEO-R045** (MUST) True MUST classify original material boundaries and advance
  affine supporting lines n*x=c-d, processing chronological local edge collapse
  events by removing their edges and recomputing neighboring intersections.
  Preserve stable source-edge IDs. Simultaneous local collapse MAY be grouped
  within documented tolerance. Exhausted fronts whose critical vertices coincide
  at a point MUST stay empty afterward; other terminal degeneracies MUST reject.
  Stop nonlocal contacts/split/merge, including simultaneous and sub-EPS contacts,
  with GEO-E005. Reject inter-contour contact anywhere in[0,width].
- **GEO-R046** (MUST) Include all critical offsets plus ordinary bevel offsets.
  On each event-free interval, evaluate the same surviving support edges at both
  endpoints and stitch corresponding vertices; disappearing strips MUST close
  at their event vertex, without reversed edges, hole bridging or transported
  stale cap triangles. Map offset to rounded axial height using SPEC0430 inverse
  formulas; segments1 uses linear height. Generate bottom/top symmetry and a
  straight wall. Rebuild inset compound caps, omitting point-terminated fronts.
  Preserve winding/holes/islands, finite unit normals, constant contour color/
  weights and deterministic seek/recompile output. Original inputs remain intact.
The historical RND-R113 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

`BEVEL { width .02 depth .02 segments 4 edgecollapse true }`.

```ebnf
bevel = "BEVEL", "{", bevel-property, { bevel-property }, "}";
bevel-property = "width", number | "depth", number | "segments", integer
               | "permissive", boolean | "miterlimit", number
               | "edgecollapse", boolean;
boolean = "true" | "false";
```

Properties may occur in any order, width is required, duplicates reject. Existing
numeric defaults/ranges and exact user-rule precedence remain unchanged.
No public API methods or new error codes; additive optional metadata.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Local support-line solver is production TypeScript; no imports from spikes.
Point identity changes at events, but surviving edge patches meet at coincident
vertices. Contours require uniform point colors/weights for unambiguous MVP
attributes. Limit512 points per contour,2048 total; reject unsupported near-
parallel survivors, reversed source corners and numerically ambiguous topology.
Existing bare/compound source validation applies. No silent width clamp.

## Event Position Identity

Critical vertices in each connected local collapse cluster MUST share one
canonical position across both incident stages, keyed by stable support-edge
pairs. Mesh sealing witnesses compare exact emitted Float32 positions; approximate
welding is insufficient. Event triangles that collapse after Float32 conversion
MUST also be omitted.

## Numeric Tolerances

Local event distances group within1e-9; only a chain of adjacent vertices within
1e-12 establishes a permitted local contact. Point termination uses1e-8.
Parallel support determinant/slope thresholds are1e-12. Event-only triangles
whose cross-product magnitude is <=1e-12 times their largest squared edge length
are omitted as numerically degenerate. Source validation retains existing
compound-profile tolerances.

## IR Mapping

Optional boolean bevel.edgecollapse; no version bump.

## Errors and Edge Cases

GEO-E005 for incompatible modes, nonlocal events, nonpoint termination, resource
limits, varying contour attributes or unsupported geometry; existing numeric/
Float32 diagnostics remain. Degenerate triangles at event vertices MUST be omitted.

## Acceptance Criteria

Given a shrinking triangle, when width exceeds its inradius, then the closed
bevel terminates at the correct point and no inset cap resurrects. Given a notch
or the actual M, when local edges vanish, then surfaces close through critical
rings and final caps preserve openings/islands. Given neck pinch or contour
collision, then reject rather than emit incorrect geometry.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R031 | test/conformance/geometry/edge-collapse-bevel.test.ts and test/conformance/geometry/font-edge-collapse-regression.test.ts — parsing/metadata/mode combinations |
| GEO-R045 | same file — analytic collapse, notch/M events, simultaneous/thin/nonlocal/inter-contour rejection |
| GEO-R046 | same file — cap areas, welded edge incidence/closedness, normals, attributes, determinism and prior regressions |
| RND-R113 | same file — bundled-font actual scene; browser comparison/repeat capture |

## Parity Notes

New v2 engine feature; legacy unchanged. Spike remains an isolated historical experiment.

## Open Questions

Clipped joins, nonpoint terminal events, varying attributes, and general split/
merge topology remain future extensions, diagnosed rather than approximated.

## Changelog

- 2026-12-03 — Approved under ADR-0009 after spec-authoring checklist self-review:
  bounded MVP, explicit unsupported topology, event-aware mesh/cap witnesses and
  retained old modes. Independent spec-reviewer approved with no blocking findings before implementation.
  Local collapse contacts are exempt only through a chain of zero-length edges;
  unrelated simultaneous contacts remain errors.

- 2026-12-03 — Conformance review strengthened exact Float32 seam/degeneracy
  witnesses; canonical local-cluster positions clarify existing sealing contract.
- 2026-12-03 — Clarified cap numeric handling before implementation: retain all
  boundary vertices and replace a quantized collinear triangle plus its neighbor
  across the long diagonal with two nondegenerate triangles. Reject unsalvageable
  ambiguity; dropping cap triangles alone must not introduce boundary T-junctions.
- 2026-12-03 — Near-critical conformance probes found Float32 strips/cap edges
  can quantize inconsistently. Require an exact final shell check (two opposite
  directed incidences per nonzero edge, no zero-area faces) for this MVP mode;
  reject remaining numeric ambiguity with GEO-E005. Neighborhood regression must
  either close exactly or return that diagnostic; nominal fixtures still succeed.
- 2026-12-03 — Point termination additionally requires every remaining edge's
  collapse time in the same documented1e-9 group; proximity alone cannot snap a
  short nonpoint terminal segment into a point. Near-square rectangle regression
  distinguishes this from exact square/triangle termination.

- 2026-12-03 — Implemented:11 requirement-tagged conformance tests pass,
  including exact Float32 directed shell incidence on actual MODEL,7 M events,
  nested cap areas, point termination and numerical-neighborhood rejection.
  Previous strict/permissive/miter witnesses retained. Full checks and final
  independent conformance review underway.

- 2026-12-03 — Verified after independent conformance review pass. Full required
  check /tmp/edge-collapse-verified-check.log exits0:929 tests pass,19 existing
  optional skips,234 passing files; typecheck/lint/specs/traceability/build and
  declarations pass. Coverage410 IDs/404 covered; six prior Draft gaps unchanged,
  no orphan tags or new gaps. Final actual Chromium SwiftShader browser run
  /tmp/edge-collapse-verified-browser.log passes1/0skips: exact repeated PNG,
  selector/direct font load and event-aware/raw/clipped M comparisons. Final
  web build passes; no native GPU claim. All four requirements are witnessed.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
