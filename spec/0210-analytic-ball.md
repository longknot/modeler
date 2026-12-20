---
id: SPEC-0210
title: Native BALL Primitive
status: Verified
owners: [core]
created: 2026-11-22
updated: 2026-12-20
---

# SPEC-0210 — Native BALL Primitive

## Summary

SPEC-0940 replaces textured BALL rejection with generated local UVs in fallback weights.xy. Untextured BALL is unchanged.

Adds built-in BALL as a unit-radius sphere, retaining analytic identity alongside
its deterministic triangle fallback. Extends existing IR, geometry, backend and
public API contracts additively; existing scenes without BALL remain unchanged.

## Motivation

Isosurface sphere meshes discard sphere identity and give faceted geometric
reflection normals. Native spheres enable analytic intersection/normals while
raster backends and STL continue consuming the established mesh representation.

## Goals and Non-goals

**Goals**

- Native authoring, evaluated sphere records and portable fallback geometry.
- Exact shape identity, deterministic transforms/animation and mixed scene hits.
- A mirror-ball reference scene in the WebGPU spike.

**Non-goals**

- Ellipsoids/non-uniform scale, refraction or new material syntax.
- Curved-reflector irradiance sampling; the probe experiment remains planar.
- Replacing arbitrary isosurfaces or changing existing SPHERE-named definitions.

## Terminology

| Term | Meaning |
| --- | --- |
| Ball | Unit sphere transformed by the existing frame (radius abs(scale)). |
| Fallback range | Consecutive triangle interval representing one analytic ball. |
| Primitive record | Immutable-by-contract geometry metadata for native backends. |

## Requirements

- **LANG-R023** (MUST) BALL MUST be a case-insensitive built-in invocation with
  optional standard transform body. Rule declarations named BALL
  (case-insensitive) MUST fail LANG-E015. Explicit existing isosurface BALL
  declarations retain existing isosurface-before-builtin resolution. Existing
  SPHERE identifiers remain valid.
- **EVAL-R021** (MUST) Geometry evaluation MUST emit `{kind:'ball',frame}` with
  inherited/attached frame, without modifying caller frame or emitting in auxiliary
  light/camera/profile passes. Traversal, repeats, selectors and pruning retain
  existing deterministic behavior.
- **IR-R033** (MUST) v1 command streams MUST serialize/validate ball commands with
  the standard complete Frame. Malformed frames and BALL rule-name collisions
  MUST be IR-E002; documents/streams without BALL retain their prior encoding.
- **GEO-R024** (MUST) Geometry MUST emit an outward, closed, deterministic
  16-latitude/32-longitude sphere fallback (960 triangles, no unit-topology pole degenerates)
  plus a BallPrimitive in `GeometryBuffers.primitives`. Records carry center,
  positive radius, color, weight, bone and exact fallback triangle range.
- **GEO-R025** (MUST) BALL MUST preserve frame color/weight/bone and use normalized
  quaternion rotation for fallback vertices/normals. Negative uniform scale uses
  abs(scale), zero scale emits nothing. Non-finite/Float32-overflowing results,
  nonzero radius underflow or degenerate quaternion MUST report GEO-E003; invalid
  frames GEO-E001, bone violations GEO-E004. Nonzero BALL after incomplete vertex
  triples MUST report GEO-E001; it MUST NOT consume a pending polygon vertex.
- **RND-R052** (MUST) Geometry snapshots MUST validate and deep-copy optional
  primitive records, reject malformed/out-of-range/overlapping fallback ranges
  atomically (RND-E008), and include metadata in equal-upload detection. Legacy
  raster backends MUST draw only the existing fallback buffers, once.
- **ANIM-R028** (MUST) Eligible positive uniform-scale/rigid BALL animation MUST
  use the existing retained transform plan, with primitive and fallback sharing
  one bone binding. Ineligible animation retains reference CPU evaluation.
- **EXP-R008** (MUST) STL export MUST contain the ball fallback once, and animated
  export MUST bake the selected pose without exposing stale analytic metadata.
- **API-R023** (MUST) Model compilation MUST deliver native records plus fallback
  to injected backends, preserving deterministic seek, invalid-compile clearing,
  snapshot isolation and existing behavior for non-BALL inputs.
- **GEO-R026** (MUST) A shared CPU sphere-ray oracle MUST return the nearest valid
  analytic hit and smooth outward/face-forward normals for outside, inside,
  tangent and non-unit rays with ray parameter t strictly within (min,max); invalid/missing hits return null.
  Returned distance is that parameter t in O+tD (not Euclidean length for a
  non-unit direction). The oracle receives ray and primitive in the same
  pre-bone geometry space.
  Mixed triangle/sphere spike traversal MUST choose nearest hits and use the same
  deterministic primitive-order tie rule. Actual-GPU spike evidence supplements
  the CPU oracle tests without claiming a production path-tracer backend.

## Grammar and Interface

```ebnf
ball = ('BALL', case-insensitive), [ shape-transform-body ];
```

```ts
type Command = ExistingCommand | {readonly kind:'ball'; readonly frame:Frame};
interface BallPrimitive {
  readonly kind:'ball';
  readonly center: readonly [number,number,number];
  readonly radius:number;
  readonly color: readonly [number,number,number,number];
  readonly weight: readonly [number,number,number,number];
  readonly bone:number;
  readonly firstTriangle:number;
  readonly triangleCount:number;
}
// GeometryBuffers gains optional readonly primitives: readonly BallPrimitive[].
```

BallPrimitive, AnalyticPrimitive (initially BallPrimitive) and GeometryBuffers
are exported types from the package root and render entry.
No arrays/property are added when no balls are emitted. Metadata is authoritative
for a native consumer; fallback triangles are excluded by that consumer using the
range. Raster/export consumers may ignore metadata and render/export the fallback.
Externally supplied metadata can have any positive fallback triangle count, with
sorted disjoint in-bounds intervals; generated balls always use960. Metadata does
not imply exact equality of every fallback vertex to an analytic intersection.
Primitive tuples/radius are finite Float32-representable, radius positive, bone
integer0..65,535 (SPEC0590 representation ceiling); backend capacity is
validated separately and native tracer BALL identity-zero restrictions remain. Canonical metadata values retain JS frame precision until normal
GPU packing, as existing frames do. Arrays/ranges are copied on accepted upload.

## Semantics

Unit radius1 at local origin; current x/y/z/rotation/s transforms apply. The
analytic sphere ignores orientation (sphere invariant); fallback rotates the
fixed tessellation. abs(scale) gives the same solid for negative scale. No new
attributes, RNG calls, selector behavior or implicit time are introduced.
Unit-mesh pole positions are exact and seam points shared numerically; omit
degenerate cap triangles. Standard finite-precision limits apply after transforming
vertices: extreme center/radius ratios may collapse Float32 fallback coordinates.
This is not a promise of nondegeneracy for every representable transformed mesh. Mesh normals point outward. BALL does not advance segment/path state.
Validate frame numeric/Float32 values, bone and quaternion before zero-size
handling. A valid zero-size BALL has no effect even amid incomplete triangle
vertices; malformed zero-size commands retain their normal diagnostic. Endpoint
bounds/radius must remain finite after Float32 conversion. Native backends apply
record bone transforms consistently with fallback. Primitive center/radius are
in pre-bone geometry space; a native backend MUST either handle a full non-similarity
bone transform as transformed geometry, use mesh fallback, or reject its profile
explicitly (radius-only scaling is insufficient). The initial spike remains
static/bone-zero as before. Raster implementations need no
new upload method or shader ABI. Export-only pose baking returns tessellated mesh
without analytic records to avoid stale descriptions under arbitrary bone matrices.

Retained eligibility uses the existing isosurface-leaf proof with unit extent1,
positive scale and stable attributes; other cases use the existing oracle path.

## IR Mapping

Parsed command BALL lowers through existing CommandInvocation to evaluated ball.
Geometry retains the frame as primitive data and appends its mesh interval in
source order. This is an additive v1 variant; older IR readers reject unknown
kinds instead of silently converting them. RND/API contracts accept optional
metadata without requiring analytic capability from existing raster backends.

## Errors and Edge Cases

- Source rule-name collision: LANG-E015; direct IR rule collision/malformed stream: IR-E002.
- Geometry structure/alignment: GEO-E001; numeric/quaternion: GEO-E003; bone: GEO-E004.
- Invalid backend geometry/metadata: RND-E008, with previous accepted state retained.
- Empty primitive list is allowed externally; omitted on generated non-BALL geometry.
- Rotated tessellation remains inscribed; analytic bounds use center±radius.

## Acceptance Criteria

```gherkin
Given BALL { x 2 y 1 s 0.5 R 0.8 }
When parsed, evaluated and built
Then one radius0.5 analytic ball and its960-triangle fallback are delivered
And an analytic renderer does not intersect the fallback a second time
```

```gherkin
Given a retained animated BALL
When seeking and exporting at the same time twice
Then pose and STL bytes repeat without rebuilding eligible geometry
```

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R023 | `test/conformance/balls/native-ball.test.ts` — language names/collisions |
| EVAL-R021 | same file — traversal/frame/auxiliary evaluation |
| IR-R033 | same file — stream round-trip and malformed inputs |
| GEO-R024 | same file — sphere fallback topology/metadata/mixed ordering |
| GEO-R025 | same file — transforms/attributes/degenerate values/alignment |
| RND-R052 | same file — snapshot copies/equality/atomic rejection |
| ANIM-R028 | `test/conformance/balls/animation.test.ts` — retained pose and oracle parity |
| EXP-R008 | same file — static/animated STL and pose-bake metadata |
| API-R023 | same file — backend delivery/seek/invalidation |
| GEO-R026 | `test/conformance/balls/intersection.test.ts` — numeric hit oracle |

Spike tests cover mixed nearest hits, smooth mirror normals, shadow occlusion,
inside/tangent/far/surface cases, stable default render fingerprint and real
browser mirror-ball reference. Triangle-only spike modes stay byte-compatible.
BALL initially supports shadow rays, paths/one-bounce and denoise in the spike;
probe/BVH-proxy/circular/angular/atlas map modes are explicitly rejected for native
BALL scenes pending analytic visibility/raster support. Scene selection declares
and shows rays/paths defaults and disables unsupported options; same-scene resize
preserves supported user settings. No silent dropped curved-mirror lighting.
Core check suite is required (this changes library behavior); only focused spike
checks for GPU integration, per owner's earlier spike workflow.

## Parity Notes

BALL is a new built-in; SPHERE remains user-definable. An explicit isosurface
BALL (used by an existing API fixture) continues to shadow the built-in under
the existing namespace resolution; no isosurface fixtures are renamed/weakened. Legacy remains read-only.
New shape identity is backend-independent; analytic surfaces intentionally differ
from inscribed fallback mesh at silhouettes. Material syntax remains SPEC-0200.
SPEC-0190's production analytic-primitive exclusion remains; only its spike is
extended by separate experimental notes.

## Open Questions

None blocking. Ellipsoids, configurable fallback detail and curved-reflector probe
sampling remain future specifications.

## Changelog

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-12-04 — Approved amendment under ADR0009 to align BALL metadata with
  SPEC0590's full Uint16 representation ceiling and separate backend capacity.
  Existing BALL generation, native restrictions and error codes are unchanged.

- 2026-11-22 — Verified after independent conformance review: all ten new
  requirements covered by eleven tagged tests; npm run check passes (744 tests,
  three pre-existing opt-in browser guards skipped), including build/traceability.
  Focused actual-WGSL checks pass fifteen directed cases in BVH/brute traversal
  with original/bounded loops on SwiftShader and native Chrome157/NVIDIA Pascal.
  Mirror/diffuse scenes, denoise, supported resize, rejected modes and unchanged
  legacy triangle-only fingerprints pass. Inspected 256×192 mirror-ball render.

- 2026-11-22 — Implemented. Core parsing/IR/evaluation, fallback plus native
  metadata, retained animation/export and spike analytic intersections/reference
  scenes added. Independent conformance review found no remaining blockers after
  sparse-list/tuple validation regressions and shared-error compatibility fixes.

- 2026-11-22 — Approved clarification after cross-checking SPEC-0130's error
  registry: malformed primitive metadata uses shared-input RND-E008. RND-E001
  remains reserved for missing WebGL context; no renderer error is repurposed.

- 2026-11-22 — Approved under ADR-0009 after independent spec review and
  self-review of grammar, errors, test mapping, determinism, backend fallback and
  lifecycle. Clarified strict non-unit ray t bounds, pre-bone space/static spike,
  zero-scale validation order and finite-precision topology limits. Preserve
  explicit isosurface BALL shadowing for existing API fixtures.

- 2026-11-22 — Draft after owner selected BALL and authorized implementation.
  Initial design preserves optional analytic records alongside portable fallback,
  retains existing animation/backend contracts, and scopes spike support explicitly.
