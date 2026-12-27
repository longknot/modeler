---
id: SPEC-1220
title: Exact supporting planes for convex profile meshes
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1220 — Exact supporting planes for convex profile meshes

## Summary

Prepare a bounded, static SPEC-1210 profile mesh for half-space queries.
Recover positions from the actual local point and placement of each corner.

## Motivation

Even before Float32 conversion, rounding the transformed corners separately
puts vertices on opposite sides of four triangle planes of the tilted block.
A common affine map preserves planar relationships exactly.

## Goals and Non-goals

Supply exact positions, outward triangles and planes to internal consumers.
Keep all source face IDs for attribute lookup. No production clipping,
parser, package export, renderer, animation, mesh repair, BALL support or
conversion of arbitrary triangle soups. The existing spike tests clipping.

## Terminology

A reduced homogeneous point `[x,y,z,w]` has integer components, positive w
and no common factor above one. A primitive outward plane `[a,b,c,h]` has
relatively prime integer coefficients and contains the solid on the side
`a*x + b*y + c*z <= h*w`.

## Requirements

- **GEO-R088** (MUST) For each input position ID, preparation MUST recover one reduced homogeneous point from its profile placements using the exact transform below, retaining position order and checking every use for agreement.
- **GEO-R089** (MUST) Preparation MUST produce each distinct primitive supporting plane once in first triangle order and return outward triangles in input face order, swapping the last two corners only when required.
- **GEO-R090** (MUST) Preparation MUST accept only a single closed convex triangular shell satisfying the incidence, dimension and budget checks below. Failures MUST return GEO-E008 without a partial result.

## Grammar and Interface

Internal TypeScript module `src/geometry/convex.ts` only.

```ts
type Tuple = readonly [bigint, bigint, bigint, bigint]
type Triangle = readonly [number, number, number]
type ConvexResult =
  | { ok: true, vertices: readonly Tuple[], faces: readonly Triangle[],
      planes: readonly Tuple[], diagnostics: readonly [] }
  | { ok: false, diagnostics: readonly GeometryDiagnostic[] }
prepareConvexProfile(mesh: IntermediateGeometry): ConvexResult
```

## Semantics

Consume an unmodified successful SPEC-1210 mesh in bone slot zero. Treat
each finite binary64 local point, translation, scale and orientation
component as its exact rational value. For the SPEC-0570 Hamilton quaternion
`(u,s)` with vector part u and real part s, let `v = scale * local`. Compute

```text
translation + v + 2 * u × (s * v + u × v) / (u · u + s²)
```

This represents unit rotation even if the stored norm is slightly off one.
Translations are the stored anchors. No idealization of the sweep length,
welding tolerance or recomputation from the world-space triangles. Equal
points must correspond to equal input IDs and vice versa.

Form a plane from each triangle by the right-handed cross product of its
two edges. Require at least one vertex strictly off the plane and all such
vertices on one side. If the solid is on the positive side, negate all
four plane coefficients and reverse the triangle as specified. Test the
entire vertex set with integer signs, without an epsilon. Results must be
deterministic and leave the input unchanged.

## IR Mapping

The indexed corners and profile placements of SPEC-1210 supply GEO-R088.
GEO-R089 yields matching vertex IDs and source triangle numbers. GEO-R090
uses mesh edge incidences and exact positions. No serialized IR changes.

## Errors and Edge Cases

GEO-E008 is a whole-mesh diagnostic with an explanatory message and no
command index. Reject missing profile data, nonzero bones, inconsistent
or duplicate reconstructed positions, degenerate triangles, flat and
nonconvex shells. Require at least four positions and four triangles.
Every edge must have exactly two opposite uses after orientation. Require
connected faces through shared edges and V − E + F = 2. Reject a product
of vertex count and triangle count above 4,000,000 before exact evaluation
to bound the exhaustive support test. Unsupported inputs are never repaired.
If several conditions fail, a single applicable diagnostic suffices.

## Acceptance Criteria

- Given a capped 6 × 6 × 4 prism with `rx 27 ry 31`, when prepared, then
  all 36 corners agree on eight positions and six planes. Each plane
  contains exactly four points and all remaining points are strictly inside.
- Given opposite quaternion signs and a scaled profile, when prepared,
  then the point coordinates agree exactly for both signs and match the
  known coordinates for a quarter turn.
- Given missing faces or a hollow, unplaced, oversized or nonconvex mesh,
  when prepared, then return an error without changing the source.

## Test Plan

Library-owned `test/conformance/geometry/convex.test.ts`.

| Requirement | Tagged test |
| --- | --- |
| GEO-R088 | `[GEO-R088] preserves scaled profile points under quaternion sign changes` |
| GEO-R089 | `[GEO-R089] recovers six outward planes on the tilted block` |
| GEO-R090 | `[GEO-R090] rejects unsupported meshes without returning partial planes` |

## Parity Notes

New internal preparation only. Legacy geometry and ordinary buffers are unchanged.

## Open Questions

General nonconvex membership and native solid Boolean operations remain separate.

## Changelog

- 2026-12-27 — Drafted exact convex profile preparation for the intersection experiment.
- 2026-12-27 — Approved under ADR-0009 after independent spec review and
  checklist self-review. Exact rational placement addresses the measured
  rounding error while limiting the operation to small static profile shells.
- 2026-12-27 — Implemented the internal plane preparation. Independent
  conformance review passed all three requirements. Added direct outward
  winding assertions for the tilted fixture.
- 2026-12-27 — Verified via npm run check and the original tilted-block
  experiment. All six planes agree with strict shell checks. Clipping and
  Float32 output remain separate experiments.
