---
id: SPEC-1390
title: CPU surface displacement
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1390 — CPU surface displacement

## Summary

Extend SPEC-1350 with opt-in CPU geometry for VERTEX triangles and BALL.
Use the same compiled triangles for display, inspection and export.

## Motivation

Terrain and planetary relief should use existing material composition
and explicit or spherical UVs without a new drawable.

## Goals and Non-goals

Support contiguous smooth triangle patches and spheres. Defer LINETO,
imported meshes, solid operands, crease stitching, foldover repair,
collision queries, file decoding, scene manifests and GPU displacement.

## Terminology

A patch is a contiguous run of complete VERTEX triples in a geometry build
with equal resolved displacement settings on their first corners, or one BALL.
A site is a shared point within a patch. An image row runs left to right.

## Requirements

- **API-R068** (MUST) Expose optional named height maps through the public options below and snapshot validated samples at compilation for subsequent evaluations.
- **GEO-R139** (MUST) Activate displacement only on eligible surfaces with supplied heightMaps and a resolved descriptor, preserving SPEC-1350 otherwise.
- **GEO-R140** (MUST) Sample top-first scalar images using the specified linear and spline algorithms independently of color textures.
- **GEO-R141** (MUST) Refine VERTEX triples with continuous shared edges and displace along the geometric normals as specified.
- **GEO-R142** (MUST) Refine BALL radially, sharing displaced positions and normals at seams and poles, and omit its analytic primitive.
- **GEO-R143** (MUST) Bound refinement and emit ordinary non-indexed triangles preserving material, bone, placement, retained sampling, snapshot and export semantics.

## Grammar and Interface

Keep the existing material syntax, inheritance, parameters and overrides.

```ts
interface HeightMap {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array | Uint8Array | Uint8ClampedArray;
}
type HeightMaps = Readonly<Record<string, HeightMap>>;
```

Export both types at package root. ModelerOptions, AsyncModelerOptions,
CompileGeometryOptions and GeometryOptions accept optional heightMaps.
Use the named resource matching the resolved displacement image, case
sensitive. Color images remain independent. Hosts provide decoded data.

## Semantics

Validate and copy the heightMaps record at compile. Accept up to 16 own
enumerable names of length 1–256, integer dimensions at least 2, at most
16,777,216 total samples. Read one finite Float32 per sample (including
signed values), or one grayscale byte or four opaque equal-RGB RGBA bytes
per sample. Normalize bytes to Float32 by division by 255 without a color
transfer. Reject mismatched lengths and invalid images including unused ones.

Omission of heightMaps retains metadata-only behavior everywhere. A
supplied record (even empty) enables lookup for active VERTEX and nonzero
BALL. Other drawables and solid source builds retain metadata only.

For VERTEX use weight.xy directly, clamped to [0,1] for sampling. Column
is u × (width−1), row is (1−v) × (height−1). For BALL use the SPEC-0940
local spherical chart without frame offsets for sampling, periodic U
(column u × width, no repeated endpoint), same row mapping and mean of
the corresponding end row at each pole. Linear means bilinear. Spline
means separable uniform Catmull–Rom along columns then rows using half
the neighbor difference as tangent. Linearly extrapolate one ghost point
at bounded edges, wrap periodic columns, preserve overshoot and sample knots.
Texture transforms and filtering never modify the height sample.

Use the first corner's resolved material for every child of a triangle.
Recursively join edge midpoints into four winding-preserving children per
level, in first, second, third corner then center order. At level n each
base triangle yields 4^n faces. Preserve command and base face order.

For VERTEX share base sites by exact XYZ, UV, absolute frame scale and bone
within one patch. Use normalized sums of incident base face cross products
as displacement directions (authored rotations do not override winding).
Linearly interpolate positions, scale, color, weights and base directions
along edges, normalizing directions at sampling. Preserve per-corner color
and weight discontinuities. Use a single geometric midpoint per shared edge.
Displace each site by its absolute scale × amplitude × (sample − midpoint)
along the direction. Each triangle requires a single bone. UVs default to
ordinary frame weights. Separate charts and unlike detail levels may split.

For BALL start with the ordinary 960 triangles. Normalize each local
midpoint onto the unit sphere before further refinement. Use the resulting
direction as both the base point and the displacement direction in unit
space. Recompute spherical UVs from direction, unwrapping within each
wedge and using the adjacent U midpoint at a pole. Keep ordinary visual
weight offsets for textured spheres and unchanged weights for untextured
spheres. Apply absolute radius, orientation and translation as usual.
Zero radius retains the ordinary empty BALL behavior.

Compute final smooth normals from sums of incident displaced face cross
products at shared sites, using Float32 positions (local for BALL). Fall
back to the displacement direction for zero sums. Preserve the resolved
descriptor. Emit no analytic substitute for displaced triangles.

## IR Mapping

SceneDef and CommandStream remain unchanged. Consume existing frame
material patches during ordinary geometry building. Keep resource samples
out of IR, shader fields and detached geometry snapshots.

## Errors and Edge Cases

Report GEO-E012 for invalid height resources, missing active maps,
incomplete or misaligned displaced triples, mixed bones, undefined base
directions and excessive tessellation. Enforce at most 200,000 displaced
triangles cumulatively per buildGeometry call, checking before refining
each patch. Reject nonfinite Float32 geometry with GEO-E003. No automatic
clamping of relief or fold detection. Failures return diagnostics.

## Acceptance Criteria

- Given two unit UV triangles at subdivision 7, when compiled with samples,
  then 32,768 faces cover the patch and shared edge positions coincide.
- Given a BALL at subdivision 2 with constant relief, when compiled, then
  all 15,360 triangles lie on the requested sphere at their vertices.
- Given missing heightMaps, when compiling, then ordinary analytic BALL
  survives. An explicit empty record with a requested map fails.

## Test Plan

Library-owned test/conformance/geometry/displacement.test.ts covers
API-R068 resource formats and snapshots, GEO-R139 opt-in and scope,
GEO-R140 numerical sampling, GEO-R141 triangle attributes and shared
edges, GEO-R142 sphere seams and poles, GEO-R143 budgets, view parity
and exports. Check preview and both package entry formats separately.

## Parity Notes

New opt-in TypeScript behavior. No changes to legacy MDG or syntax.

## Open Questions

None for this scope. Arbitrary charts need a future boundary policy.

## Changelog

- 2026-12-30 — Replaced the unapproved grid proposal with opt-in
  displacement of existing geometry following owner feedback.
- 2026-12-30 — Approved after independent and self-review under ADR-0009.
  Opt-in height data preserves existing consumers. Shared edge and pole
  rules and the bounded output are testable without renderer changes.
- 2026-12-30 — Implemented the shared scalar sampler and displacement
  pass. Independent conformance review passed all six requirements after
  regression checks for first-corner selection, invalid dimensions and
  sphere radius underflow.
- 2026-12-30 — Verified with npm run check (1,523 passed, 21 skipped).
  The browser check matched headless geometry and detected visible relief
  for both surfaces on WebGL2 and WebGPU with NVIDIA and SwiftShader.
  ESM and UMD produced identical geometry and GLB for both README examples.
