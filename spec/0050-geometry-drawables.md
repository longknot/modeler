---
id: SPEC-0050
title: Geometry Drawables
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-05
---

# SPEC-0050 — Geometry Drawables

## Summary

SPEC-0430 extends this contract with optional BEVEL metadata and convex profile bevels. Zero-length beveled segments reject GEO-E005 rather than being skipped; SPEC-0440 adds topology-preserving compound bevel support.

Defines how the evaluator's resolved turtle commands become non-indexed typed
vertex buffers: frames, vertices, segments, isosurface instances, normals,
winding, blending, and bone indices.

## Motivation

Legacy drawables (`../modeler/src/Isosurfaces.pas`) mix turtle state and GL
buffers. We keep the drawable semantics but consume the evaluator's resolved
`CommandStream` and emit plain typed arrays.

## Goals and Non-goals

**Goals**

- Deterministic geometry for every resolved draw command.
- Plain vertex buffers consumed by any renderer backend.
- Documented quaternion convention, normals, and winding.

**Non-goals**

- Frame-stack execution (`PUSH`/`POP`/`RESET`/`FRAME`). The evaluator owns it
  (`spec/0040-evaluator.md`, `EVAL-R009`).
- Isosurface field evaluation, extraction, and marching-cubes tables (`ISO`);
  geometry only transforms and appends the resulting instances. GPU resource
  management belongs to `RND`.
- Indexed or instanced buffers (ADR-0006), and line-rule-based extrusion.

## Terminology

| Term | Meaning |
| --- | --- |
| Frame | `{position, quaternion, scale, color, weight, bone?}` turtle state. |
| Segment | A line between two resolved frames. |
| Buffer set | `positions`, `normals`, `colors`, `weights`, `bones`. |
| Vertex tuple | One non-indexed entry in every buffer: 4+3+4+4+1 values. |
| Ribbon | A segment expanded into a thin quad made of two triangles. |
| Isosurface instance | A mesh extracted by `ISO`, transformed by an `isosurface` command frame, and appended as non-indexed triangles. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **GEO-R001** (MUST) The builder MUST consume the evaluator's resolved
  `vertex`, `segment`, `ball`, and `isosurface` commands in stream order. Frame-stack
  commands (`PUSH`/`POP`/`RESET`/`FRAME`) are executed by `EVAL` (`EVAL-R009`)
  and MUST NOT be re-executed or re-interpreted by geometry.
- **GEO-R002** (MUST) `VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `ALINETO`, and
  `AMOVETO` MUST emit the documented geometry into typed buffers: `VERTEX`
  emits one vertex; `LINETO`/`SLINETO`/`ALINETO`/`AMOVETO` emit one straight
  ribbon (six vertices) when no effective line profile exists; `BLENDTO` emits an
  eased ribbon (`BLEND_STEPS` quads). A profiled `LINETO`/`ALINETO` follows
  `GEO-R014`/`GEO-R022` instead. `MOVETO` is a pen move executed by `EVAL` and
  emits no geometry.
- **GEO-R003** (MUST) Normals and triangle/segment winding MUST be deterministic
  and follow the documented quaternion convention. Every non-zero-area triangle
  produced from `vertex`/`segment` commands MUST have a geometric normal
  (`cross(v1-v0, v2-v0)`) with a non-negative dot product with the sum of its
  stored vertex normals; a zero-area triangle is exempt. Isosurface triangles
  preserve the extraction's global orientation instead (`GEO-R009`,
  `spec/0080` `ISO-R006`) and are not reoriented per triangle.
- **GEO-R004** (MUST) Frame orientations MUST be treated as Hamilton
  quaternions `(x, y, z, w)`; side vectors and normals MUST be derived by
  quaternion rotation, with no Euler accumulation.
- **GEO-R005** (SHOULD) `BLENDTO` SHOULD use the pure, specified easing function
  `smoothstep(t) = t²(3 − 2t)` (clamped to `[0, 1]`) to interpolate position,
  colour, weight, and scale between its endpoints.
- **GEO-R006** (MUST) In v1, geometry buffers MUST be non-indexed (one vertex per
  emitted tuple); indexed buffers are deferred (ADR-0006).
- **GEO-R007** (MUST) Non-finite coordinates, normals, and frame scalars
  (`position`, `orientation`, `scale`, `color`, `weight`) MUST be rejected with
  `GEO-E003` at build time, as MUST any finite value that would
  become non-finite when stored in a `Float32Array`; implementations MUST NOT
  clamp or silently skip them. Raw `LineProfilePoint` fields are the exception:
  a non-finite profile position, normal, color, or weight is `GEO-E005`
  (`SPEC-0125`/`SPEC-0126`). Zero-length segments and zero-scale isosurface
  instances are the only geometry that is skipped, and that skip is
  deterministic and happens before fixed-ribbon or profiled emission.
- **GEO-R008** (MUST) Bone indices in `GeometryBuffers` MUST be `Uint16Array`
  values with `0 ≤ index < boneCap`, where the v1 cap is 32 (`spec/0060`);
  overflow or a non-integer bone index MUST raise `GEO-E004`. An omitted
  `Frame.bone` defaults to `0`.
- **GEO-R009** (MUST) Each `isosurface` command MUST resolve its definition
  from `GeometryOptions.isosurfaces` (exact name, last definition wins), extract
  with `isoValue = 0` (`spec/0080`), and append one non-indexed copy transformed
  by the command frame: with normalised quaternion `q` and `s = frame.scale`,
  `p = frame.position + rotate(q, localPosition · s)`, and
  `n = normalize(rotate(q, localNormal) / s)` when the local normal is
  non-zero, otherwise `n = (0, 0, 0)`. The extracted global orientation is
  preserved: positive `s` keeps the extraction triangle order, while negative
  `s` reverses every triangle (`p1`/`p2` and `n1`/`n2`) because the mirrored
  normal points opposite the transformed geometric normal. `s = 0` emits no
  vertices for that command, after the definition has been resolved and
  extracted so its diagnostics are not lost. Appended vertices carry the
  frame's colour, weight, and bone (omitted bone defaults to `0`). Absent
  options/isosurfaces are treated as an empty list; an unresolved name is
  `ISO-E005`. Definition/extraction failures preserve their `ISO-E00x` code and
  carry `commandIndex`; the first failure returns `ok: false` with
  `buffers: null`. `isosurface` commands MUST NOT be silently ignored.

## Grammar and Interface

```ts
import type { CommandStream, IsosurfaceDef, Vec3, Vec4 } from '../ir/index.js';

export const BONE_CAP = 32;
export const SEGMENT_WIDTH = 1;
export const BLEND_STEPS = 8;
export const ZERO_LENGTH_EPSILON = 1e-12;

export interface GeometryBuffers {
  /** 4 floats per vertex: x, y, z, 1. */
  positions: Float32Array;
  /** 3 floats per vertex: nx, ny, nz (unit length). */
  normals: Float32Array;
  /** 4 floats per vertex: r, g, b, a. */
  colors: Float32Array;
  /** 4 floats per vertex: u, v, H, L. */
  weights: Float32Array;
  /** 1 uint16 per vertex in [0, BONE_CAP). */
  bones: Uint16Array;
}

export interface GeometryDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly commandIndex?: number;
}

export type GeometryResult =
  | {
      readonly ok: true;
      readonly buffers: GeometryBuffers;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly buffers: null;
      readonly diagnostics: readonly GeometryDiagnostic[];
    };

export interface GeometryOptions {
  /** Definitions used to resolve `isosurface` commands; last name wins. */
  readonly isosurfaces?: readonly IsosurfaceDef[];
}

export function buildGeometry(stream: CommandStream, options?: GeometryOptions): GeometryResult;

/** Pure easing function; input is clamped to [0, 1]. */
export function smoothstep(t: number): number;
```

## Semantics

### Command consumption

- Commands are consumed in `stream.commands` order. `vertex`, `segment`, `ball`, and
  `isosurface` commands produce vertices; `isosurface` geometry is defined by
  `GEO-R009` and `spec/0080`.
- Geometry never restores frames: the evaluator has already resolved
  `PUSH`/`POP`/`RESET`/`FRAME`/`MOVETO` effects into the frames carried by
  `vertex`/`segment`.
- A `segment.command` selects the trajectory: `LINETO`, `SLINETO`, `ALINETO`,
  and `AMOVETO` are straight; `BLENDTO` is eased. An omitted `command` is a
  straight segment. Command names are matched case-insensitively (the evaluator
  emits uppercase); any other present string value is `GEO-E002`, while a
  non-string value is structural `GEO-E001`.
- `irVersion` is not revalidated here; callers should use
  `validateCommandStream` (`spec/0030-ir.md`) when loading untrusted JSON.

### Vertex and segment geometry

- `VERTEX` emits one vertex at `frame.position`; its normal is
  `normalize(rotate(frame.orientation, [0, 0, 1]))`. It carries the frame's
  colour, weight, and bone.
- A straight segment from `A` to `B` emits one quad of six vertices (two
  triangles) with `SEGMENT_WIDTH` world units of width:
  - `d = normalize(B.position − A.position)`; a segment with
    `|B.position − A.position| ≤ ZERO_LENGTH_EPSILON` is skipped.
  - `up = rotate(A.orientation, [0, 0, 1])`; `side = normalize(cross(up, d))`.
    If `|cross(up, d)|` is below the epsilon, use
    `up = rotate(A.orientation, [1, 0, 0])` instead.
  - `normal = normalize(cross(d, side))`.
  - The ribbon is tapered by endpoint scale:
    `halfWidthA = 0.5 · SEGMENT_WIDTH · A.scale` and
    `halfWidthB = 0.5 · SEGMENT_WIDTH · B.scale`.
  - Corners are `A± = A.position ± side·halfWidthA` and
    `B± = B.position ± side·halfWidthB`.
  - Triangles are `[A−, B−, B+]` then `[A−, B+, A+]`, which makes
    `cross(v1−v0, v2−v0)` point along `normal`.
  - The `A` vertices carry `A`'s colour/weight and bone; the `B` vertices carry
    `B`'s colour/weight and bone.
- A `BLENDTO` segment is subdivided into `BLEND_STEPS` sub-quads. For step `i`,
  `t0 = i/BLEND_STEPS` and `t1 = (i+1)/BLEND_STEPS`; `e = smoothstep(t)`
  interpolates position, colour, weight, and scale from `A` to `B`. Each
  sub-quad uses the same `d`, `side`, and `normal` computed from the original
  endpoints, with its own interpolated scale and attributes. Bone indices are not
  interpolated: an interpolated frame uses `A.bone` when `e < 0.5` and `B.bone`
  otherwise (ties go to `B`).
- Positions are stored as `(x, y, z, 1)`. Colours and weights are stored in
  their four declared channels. All buffers have exactly one entry per emitted
  tuple.

### Isosurface geometry

- The `options.isosurfaces` definitions are indexed by exact name in declaration
  order; a later duplicate replaces an earlier one. Entries that are not
  objects with a string `name` are ignored while indexing. Only definitions
  referenced by an `isosurface` command are validated/extracted; unreferenced
  definitions are not validated. A deterministic per-call cache MAY be used,
  but it MUST NOT change output.
- Options are validated lazily on the first `isosurface` command: `options` must
  be absent or an object and, when present, `isosurfaces` must be absent or an
  array. A violation is `GEO-E001`. A stream with no `isosurface` commands
  never validates options.
- For each command the order is: validate/read the command frame
  (`GEO-E003` for non-finite or degenerate quaternion); resolve the exact name
  (`ISO-E005` if absent); build and extract the field (`ISO-E001`–`ISO-E004`);
  then, if `s = frame.scale` is zero, emit nothing; otherwise transform:
  - `p = frame.position + rotate(q, localPosition · s)`
  - `n = normalize(rotate(q, localNormal) / s)` when the local normal is
    non-zero; a local zero normal stays `(0, 0, 0)`.
- Isosurface triangle order and winding are preserved from extraction: no
  per-triangle normal-based flip is applied. When `s < 0`, each triangle's
  `p1`/`p2` and `n1`/`n2` are swapped before emission so the mirrored normals
  and the transformed geometric normal stay consistent; when `s > 0` the
  extraction order is emitted unchanged. A transformed normal that is
  non-finite, or that normalizes to zero from a non-zero local normal, is
  `GEO-E003`; a zero normal originating from a zero local normal is emitted as
  zero.
- Every emitted vertex carries the command frame's colour, weight, and bone;
  an omitted `Frame.bone` defaults to `0`.
- Commands with absent `options`, absent `options.isosurfaces`, or a name not
  present in `options.isosurfaces` are `ISO-E005`. Definition/extraction
  diagnostics are returned with their original `ISO-E00x` code and the command
  index. The first failure aborts the whole build (`ok: false`,
  `buffers: null`).

### Normals and winding

- The documented convention is Hamilton quaternions `(x, y, z, w)`. For a
  normalised `q`, `rotate(q, v) = v + 2w(q×v) + 2q×(q×v)`. Rotating
  `[0, 0, 1]` gives the vertex normal; segment side vectors come from rotating
  `[0, 0, 1]` (falling back to `[1, 0, 0]`) and projecting out the segment
  direction.
- Stored non-isosurface normals are unit length. Isosurface normals may be zero
  when the field gradient is exactly zero or a normalised value is zero, on any
  triangle. Every non-zero-area `vertex`/`segment`
  triangle's winding is chosen so its geometric normal has a non-negative dot
  product with the sum of its stored normals (`GEO-R003`). Isosurface triangles
  keep the extraction orientation and only reverse as a whole instance for a
  negative scale (`GEO-R009`) so watertightness (`spec/0080` `ISO-R006`) is not
  broken.

### Bones

- `Frame.bone` is optional and defaults to `0`. It MUST be a non-negative
  integer. Values `>= BONE_CAP` (32) are `GEO-E004`.
- `Uint16Array` storage is used even though the v1 cap is 32, matching the
  renderer contract (`spec/0060`).

## IR Mapping

Consumes `CommandStream` `vertex`/`segment`/`ball`/`isosurface` commands from
`spec/0030-ir.md` — including the optional `segment.command` and `Frame.bone`
additive fields — and produces `GeometryBuffers`. Frame-stack resolution belongs
to `spec/0040-evaluator.md`; isosurface extraction belongs to `spec/0080`.

## Errors and Edge Cases

- Structurally invalid stream (not an object, missing/non-array `commands`,
  unknown command `kind`, malformed frame/tuple, non-string `segment.command`,
  or non-number `Frame.bone`) → `GEO-E001`.
- Unknown `segment.command` → `GEO-E002`.
- Non-finite coordinate, normal, or frame scalar (including a degenerate
  quaternion/side basis, or a value that overflows float32) → `GEO-E003`
  (reject; no clamping/skipping).
- Bone index out of `[0, 32)` or non-integer → `GEO-E004`.
- Malformed line-profile metadata, an explicit `segment.profile` with no
  matching `lineProfiles` entry, a profile selector on a non-`LINETO`/`ALINETO`
  segment, or a non-finite raw profile point/normal → `GEO-E005`. A finite
  profile vertex that overflows float32 after transformation remains `GEO-E003`.
- Missing/unknown isosurface definition, including absent
  `options.isosurfaces` → `ISO-E005` with `commandIndex`. Invalid field,
  non-finite sample, or extraction failure → its `ISO-E001`–`ISO-E004` code,
  copied with `commandIndex`. Malformed `options` container or non-array
  `isosurfaces` → `GEO-E001`; malformed referenced definitions remain
  `ISO-E001`. The first such failure aborts the build.
- Zero-length segments and zero-scale isosurface instances are skipped
  deterministically, producing no vertices.
- An empty stream with any options yields empty buffers, never an error, because
  isosurface options are validated lazily.
- `buildGeometry` MUST NOT throw for user-supplied streams; it returns a
  `GeometryResult`.

## Acceptance Criteria

```gherkin
Given a stream produced by the evaluator with PUSH, a transform, POP, and VERTEX
When geometry is built
Then the vertex uses the restored frame and command order is preserved

Given a straight segment from [0,0,0] to [2,0,0]
When geometry is built
Then it emits six vertices forming two triangles with normals [0,0,1]

Given a BLENDTO segment
When geometry is built
Then it emits BLEND_STEPS eased quads using smoothstep

Given a frame producing a NaN coordinate
When geometry is built
Then a GEO-E003 error is raised

Given a bone index of 32 with the v1 cap of 32
When geometry is built
Then a GEO-E004 error is raised

Given a segment with an unknown command name
When geometry is built
Then a GEO-E002 error is raised

Given an isosurface command with a supplied definition and a translated frame
When geometry is built
Then a transformed non-indexed copy is appended with the frame attributes

Given an isosurface command with no supplied definition
When geometry is built
Then an ISO-E005 diagnostic with the command index is returned

Given an isosurface instance with a negative frame scale
When geometry is built
Then its normals are mirrored and its winding is flipped

Given an isosurface command with no options argument
When geometry is built
Then an ISO-E005 diagnostic with the command index is returned
```

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R001 | `test/conformance/geometry/frame-stack.test.ts` — `[GEO-R001] ...` |
| GEO-R002 | `test/conformance/geometry/commands.test.ts` — `[GEO-R002] ...` |
| GEO-R003 | `test/conformance/geometry/normals.test.ts` — `[GEO-R003] ...` |
| GEO-R004 | `test/conformance/geometry/quaternions.test.ts` — `[GEO-R004] ...` |
| GEO-R005 | `test/conformance/geometry/blend.test.ts` — `[GEO-R005] ...` |
| GEO-R006 | `test/conformance/geometry/non-indexed.test.ts` — `[GEO-R006] ...` |
| GEO-R007 | `test/conformance/geometry/non-finite.test.ts` — `[GEO-R007] ...` |
| GEO-R008 | `test/conformance/geometry/bone-cap.test.ts` — `[GEO-R008] ...` |
| GEO-R009 | `test/conformance/isosurfaces/geometry.test.ts` — `[GEO-R009] transforms and appends isosurface instances`; `[GEO-R009] flips winding and normals for negative scale`; `[GEO-R009] preserves the extracted global orientation`; `[GEO-R009] reverses every triangle for a negative scale`; `[GEO-R009] reports missing isosurface definitions as ISO-E005`; `[GEO-R009] preserves extraction diagnostics with command indices`; `[GEO-R009] skips zero-scale instances after validation`; `[GEO-R009] uses the last duplicate definition`; `[GEO-R009] rejects malformed options as GEO-E001` |

## Parity Notes

Legacy emits GL buffers directly and expands `LINETO`/`SLINETO` through line
rules; v1 emits plain arrays and a tapered ribbon width. `BLENDTO` keeps the
legacy intent (eased interpolation) but uses the documented `smoothstep` rather
than a line-rule cross-section blend. These are intentional v1 simplifications;
segment ordering stays compatible for parity fixtures. The evaluator, not
geometry, owns frame-stack behavior, which matches the v2 layering rather than
legacy's context objects.

## Open Questions

- When to adopt indexed buffers once profiling justifies it (deferred by
  ADR-0006).

### Surface material authoring and transport

SPEC-0200 and ADR-0018 define optional shared materials/materialIds geometry
fields and matching BALL materialId metadata. Every triangle selects its first
logical vertex material before winding correction. Generated geometry sampling
and legacy sentinel rules are specified there; legacy attribute arrays stay intact.

## Changelog

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-17 — Verified after implementing the `SPEC-0126` multiple line-profile amendments.

- 2026-11-17 — Clarified the raw-profile `GEO-E005` versus transformed
  float32-overflow `GEO-E003` boundary, made `GEO-R002` conditional on no
  effective profile, and removed the stale linerule open question.

- 2026-11-16 — Documented `GEO-E005` for named line profiles (`SPEC-0126`);
  status moved to `In review` until implementation.

- 2026-11-15 — Linked the `linerule` open question to the draft
  `SPEC-0125` line-profile specification. No geometry behavior changed.

- 2026-11-15 — Corrected isosurface winding preservation. `GEO-R003`/`GEO-R009`
  previously reoriented each isosurface triangle to agree with the sum of its
  stored normals, which broke the global extraction orientation and
  watertightness (`spec/0080` `ISO-R006`) for oscillatory fields whose
  interpolated normals rotate sharply. Isosurface instances now keep extraction
  order and only reverse every triangle for a negative frame scale (the
  inverse-transpose mirrors the normals but not the geometric normal).
  Non-isosurface triangle winding still follows the stored-normal agreement.
- 2026-11-15 — Added `GEO-R009` and `GeometryOptions.isosurfaces`: isosurface
  commands now append frame-transformed instances (or `ISO-E005` when
  unresolved) instead of being ignored. Updated `GEO-R001` consumption and the
  interface.
- 2026-11-15 — Addressed spec review: normals use the inverse-transpose
  (`/ scale`) so negative scales mirror them and require a winding flip; a zero
  scale emits no vertices; absent options/isosurfaces mean an empty list;
  malformed options are `GEO-E001`; the first failure aborts the build; added
  `commandIndex` coverage and removed cache wording that was not observable.
- 2026-11-15 — Verified: independent conformance review passed after fixes;
  `npm run check` passes with 163 tests, GEO-R001–GEO-R008 are covered by tagged
  tests, and no high/medium findings remain.
- 2026-11-15 — Second review pass: added tagged tests for blended bone selection,
  geometry-side case-insensitive commands, and `GEO-E001` diagnostic boundaries;
  corrected the stale "uniform width" parity note and clarified GEO-R007 frame
  scalars.
- 2026-11-15 — Conformance-review fixes: documented tapered per-endpoint ribbon
  width (matching the implementation), broadened `GEO-E003` to non-finite frame
  scalars and float32 overflow, clarified case-insensitive command matching,
  blended bone selection, `irVersion` handling, and `GEO-E001`/`GEO-E004`
  diagnostic boundaries. Added tagged tests for zero-length skips, empty streams,
  side-axis fallback, unit normals, blend weight/scale, additive IR fields, and
  lowercase segment tagging.
- 2026-11-15 — Implemented: `src/geometry/` builds non-indexed `GeometryBuffers`
  from resolved `vertex`/`segment` commands, with straight ribbons, smoothstep
  `BLENDTO`, deterministic normals/winding, non-finite rejection, and bone-cap
  validation. 28 tagged tests across `test/conformance/geometry/`; `npm run
  check` passes.
- 2026-11-15 — Approved (ADR-0009 self-review): reconciled the evaluator/geometry
  boundary, fixed the bone range to `[0, boneCap)`, and specified exact v1
  ribbon geometry, smoothstep blending, buffer dimensions, normals, winding, and
  `GEO-E001`–`GEO-E004`.
- 2026-11-15 — Encoded ADR-0006: non-indexed buffers, non-finite rejection,
  uint16 bone indices with a 32-bone cap.
- 2026-11-15 — Created.

- 2026-12-02 — Approved SPEC-0430 extension under ADR-0009 after self-review, including the zero-length bevel exception and optional metadata.

- 2026-12-02 — SPEC0440 compound bevel extension approved under ADR-0009 after self-review and Verified after independent review, numeric/font/browser witnesses and full909-test pass. Existing syntax/metadata unchanged; compound rejection superseded for safe topology-preserving offsets.

SPEC0570 defines unit orientation and shortest-path SLERP with independent scale.
External finite nonunit frame tuples normalize on consumption without mutation;
IR validation/serialization remain structural. Invalid norm<=1e-12/nonfinite
orientation uses GEO-E003 in geometry, CAM-E002 at camera boundaries, ANIM-E004
inside frame/track evaluation. Geometry ingestion normalizes once; unchanged
Frame/CameraPose tuple layouts and irVersion.

- 2026-12-04 — SPEC0570 semantics specified before implementation; unit rotations,
  explicit scale, shortest-path sampling and consistent orientation diagnostics.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.


### OBJ/STL mesh assets — SPEC0760

SPEC0760 extends the approved contract with literal MESH("name") placements and
serializable mesh frame/reference commands, bounded copied MeshData resources via
ModelerOptions.meshes/GeometryOptions.meshes, and root mesh parser/snapshot/types.
Mesh scenes use reference evaluation rather than retained plans. Geometry inherits
existing transforms/bones/colors/materials and renderer capability rules. Scene
resources add kind mesh with explicit obj/stl format; loadScene optionally returns
meshes and eagerly validates declared meshes. Assets supports explicit mesh imports,
previews, usage/copied references and portable saves. Old unmeshed records/behavior
remain unchanged. See0760 for bounds, diagnostics and precise import semantics.

- 2026-12-05 — SPEC0760 companion amendment precedes mesh implementation; no legacy
  changes or unrelated library/renderer API expansion.
