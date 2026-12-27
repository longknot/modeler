---
id: SPEC-1230
title: Compound cap boundary preservation
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1230 — Compound cap boundary preservation

## Summary

Keep cap triangulation conforming to the side walls of compound profiles.

## Motivation

Two aligned rectangular windows can give a cap with the correct area but
an edge spanning several wall segments. Such a sweep has open mesh edges
even before any solid intersection.

## Goals and Non-goals

Protect grouped cap preparation under SPEC-0300, SPEC-1190 and SPEC-1200.
Preserve existing classification, limits, caching and valid triangle order.
Exclude single-loop sweep code, mesh repair after emission, general solid
operations, new dependencies and changes to the public API.

## Terminology

A group consists of one exterior and its holes. Boundary edges join
consecutive local vertex indices on each ring, including the closing edge.
A candidate is a flat list of local triangle indices returned by Earcut
or by the subdivision below.

## Requirements

- **GEO-R091** (MUST) Each prepared group of authored compound contours
  or generated polygons MUST pass the original-coordinate cap checks below.
- **GEO-R092** (MUST) Preparation MUST retain the first valid candidate,
  trying original XY first and one deterministic shear only on failure,
  preserving input points and attributes.
- **GEO-R093** (MUST) When neither candidate passes, preparation MUST try
  restoring omitted collinear boundary subdivisions as specified below.
- **GEO-R094** (MUST) If no candidate passes, geometry building MUST
  reject the profile with GEO-E005 without emitting a partial mesh.

## Grammar and Interface

No grammar or signature changes. The existing internal `compoundProfile`
and `polygonCaps` return points and index triples or throw on invalid
geometry. Geometry building translates this failure to a diagnostic.

## Semantics

Validate independently per group. For n vertices and h holes require
n + 2h - 2 triangles with integer indices in [0,n). Require each boundary
edge once in either direction and each remaining undirected edge twice
in opposite directions. Each triangle must have finite positive signed
double area in original XY. Determine orientation exactly on the supplied
binary64 coordinates when floating-point cancellation makes the sign
uncertain. Sum absolute floating-point triangle areas and retain the existing
absolute error tolerance max(1e-9, expected * 1e-5) against finite exterior
area minus absolute hole areas, using absolute ring areas.

Use the original index order unchanged on success. On failure retry with
(x, y + x) for triangulator input only, skipping the retry on nonfinite
sums. Recheck on original XY. Keep all point identities, ring order,
attributes and group offsets unchanged. No random perturbations.

For each failed candidate in original then retry order with a positive
triangle count below the target and in-range integer triples, split edges
at endpoints of missing boundary edges strictly inside the segment.
Determine these endpoints once per candidate before subdivision.
Use exact collinearity of the supplied binary64 positions. Process triangles
in input order, edges cyclically from the first vertex, breaking ties by
lowest local point index. For edge a to b with opposite c and split p,
visit (a,p,c) then (p,b,c) depth first. Stop splitting at the target
count. Reapply all checks before acceptance. Use linear auxiliary storage.
Keep SPEC-1200 preparation reuse across eligible repeated spans.

## IR Mapping

LineProfile contours and polygonStarts are unchanged. Only cap indices
in private prepared data may change. Both cap placements use the same
local triangulation with existing winding and placement transforms.

## Errors and Edge Cases

Keep existing invalid input diagnostics and empty region behavior.
Never join separate groups even at coincident coordinates. Nonfinite
area, malformed triples, missing edges, duplicate edges and exhausted
repair attempts cannot produce an accepted invalid cap. No snapping of
near-collinear points or coordinate changes to force a fit. Coincident
vertices on different rings of the same group (such as two holes touching
at one corner) may prevent a conforming triangulation and cause GEO-E005.

## Acceptance Criteria

```gherkin
Given a 9 by 2 section with two aligned unit square holes
When swept with two caps
Then each cap covers 16 square units with 14 triangles
And all 78 mesh edges are paired

Given a valid direct result or an aligned case corrected by shear
When preparing the cap
Then the direct result takes one attempt and the aligned case takes two
And the original points are unchanged

Given both candidates skipped two vertices on a straight boundary
When preparing the cap
Then subdivision restores both vertices and every boundary segment

Given candidates with correct total area but irreparable edge incidence
When building geometry
Then the build fails with GEO-E005
```

## Test Plan

Library-owned `test/conformance/geometry/compound-cap-boundaries.test.ts`
exercises real sweeps and controlled triangulator outputs.

| Requirement | Test title |
| --- | --- |
| GEO-R091 | [GEO-R091] closes aligned windows in compound and Boolean sweeps |
| GEO-R092 | [GEO-R092] keeps valid indices and retries only failed groups in shear space |
| GEO-R093 | [GEO-R093] restores collinear wall segments with original vertices |
| GEO-R094 | [GEO-R094] rejects irreparable caps even with matching area |

## Parity Notes

The reference is the existing TypeScript cap and wall correspondence.
Rejecting defective triangulations protects the closed sweep contract.
No legacy grammar or runtime behavior is imported.

## Open Questions

None for grouped caps. General solid intersection remains separate.

## Changelog

- 2026-12-27 — Drafted from the aligned two-window cutter regression.
- 2026-12-27 — Approved under ADR-0009 after independent cap_spec review
  and self-review. Checking incidence closes the area-only gap and a
  bounded retry preserves the ordinary path and original coordinates.
- 2026-12-27 — Implemented grouped validation, shear and exact subdivision.
  Five focused tests pass including the four-hole case where both scan
  directions skip different wall edges.
- 2026-12-27 — Clarified GEO-R091 under ADR-0009 after two-rail tests
  exposed cancellation. A positive exact turn must survive a rounded zero
  determinant. Keep the existing area tolerance and reject true degeneracy.
- 2026-12-27 — Verified GEO-R091 through GEO-R094 after independent
  conformance review and the full library check (1,354 passed, 21 skipped).
  All 500 deterministic grid cases passed including 81 subdivisions.
