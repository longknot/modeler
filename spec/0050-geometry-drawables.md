---
id: SPEC-0050
title: Geometry Drawables
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0050 — Geometry Drawables

## Summary

Defines the turtle-style geometry commands and how they produce vertex buffers:
frames, movement, lines, vertices, and stack operations.

## Motivation

Legacy drawables (`../modeler/src/Isosurfaces.pas`) mix turtle state and GL
buffers. We keep the command semantics but emit plain typed arrays.

## Goals and Non-goals

**Goals**

- Deterministic frame-stack semantics for all draw commands.
- Plain vertex buffers consumed by any renderer backend.
- Documented quaternion convention, normals, and winding.

**Non-goals**

- Isosurface generation (`ISO`) and GPU resource management (`RND`).

## Terminology

| Term | Meaning |
| --- | --- |
| Frame | `{position, quaternion, scale, color, weight}` turtle state. |
| Segment | A line between two frames. |
| Buffer set | `positions`, `normals`, `colors`, `weights`, `bones`. |

## Requirements

- **GEO-R001** (MUST) `PUSH`/`POP`/`RESET`/`FRAME` MUST follow documented
  stack semantics, with `POP` on an empty stack raising a typed error.
- **GEO-R002** (MUST) `VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `MOVETO`,
  `ALINETO`, and `AMOVETO` MUST emit the documented geometry into typed buffers.
- **GEO-R003** (MUST) Normals and triangle/segment winding MUST be deterministic
  and follow the documented quaternion convention.
- **GEO-R004** (MUST) Transforms MUST use quaternions (no Euler accumulation).
- **GEO-R005** (SHOULD) `BLENDTO` SHOULD use a pure, specified easing function.
- **GEO-R006** (MUST) In v1, geometry buffers MUST be non-indexed (one vertex per
  emitted position/normal/colour/weight/bone tuple); indexed buffers are
  deferred (ADR-0006).
- **GEO-R007** (MUST) Non-finite coordinates or normals MUST be rejected with
  `GEO-E003` at build time; implementations MUST NOT clamp or silently skip them.
- **GEO-R008** (MUST) Bone indices in `GeometryBuffers` MUST be `Uint16Array`
  values within `[0, boneCap]`, where the v1 cap is 32 (`spec/0060`); overflow
  MUST raise `GEO-E004`.

## Grammar and Interface

```ts
export interface Frame {
  position: Vec3;
  quaternion: Quat;
  scale: number;
  color: Vec3;
  weight: Vec4;
}
export interface GeometryBuffers {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  weights: Float32Array;
  bones: Uint16Array;
}
```

## Semantics

- `MOVETO` changes position without drawing; `LINETO` draws a segment from the
  previous position; `FRAME` applies a transform to the current frame.
- `POP` restores the most recent `PUSH`; `RESET` restores the root frame.
- Quaternion multiplication order and handedness are fixed and documented.
- Buffers are non-indexed in v1; each emitted vertex carries its own tuple.
- Non-finite geometry is rejected (`GEO-E003`), not clamped or skipped.
- Bone indices are `uint16` and validated against the 32-bone cap (`GEO-E004`).

## IR Mapping

Consumes `segment`/`vertex`/`frame` commands from `spec/0030-ir.md` and produces
`GeometryBuffers`.

## Errors and Edge Cases

- `POP` on empty stack → `GEO-E001`.
- Unknown draw command → `GEO-E002`.
- Non-finite coordinates or normals → `GEO-E003` (reject).
- Bone index exceeds the v1 cap of 32 → `GEO-E004`.
- Zero-length segments are skipped deterministically.

## Acceptance Criteria

```gherkin
Given PUSH, a transform, then POP
When geometry is built
Then the frame is restored exactly

Given a rule emitting N LINETO commands
When geometry is built
Then the buffer contains the documented vertices in order

Given a frame producing a NaN coordinate
When geometry is built
Then a GEO-E003 error is raised

Given a bone index of 32 with a cap of 32
When geometry is built
Then a GEO-E004 error is raised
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

## Parity Notes

Legacy emits GL buffers directly; new code emits plain arrays. Segment ordering
must be verified against fixtures during parity work.

## Open Questions

- Whether to introduce indexed buffers once profiling justifies it.
- How normals should be generated for blended/extruded lines versus triangles.
- Final quaternion handedness/order to be fixed during implementation.

## Changelog

- 2026-11-15 — Encoded ADR-0006: non-indexed buffers, non-finite rejection,
  uint16 bone indices with a 32-bone cap.
- 2026-11-15 — Created.
