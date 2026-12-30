---
id: SPEC-1370
title: Host perspective projection
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1370 — Host perspective projection

## Summary

Set a vertical field of view and perspective clipping planes atomically
on either Modeler view factory.

## Motivation

Dustline's road and vehicle need a shorter depth range than the general
viewer defaults. A responsive lens should be adjustable independently.

## Goals and Non-goals

Reuse the existing perspective camera, redraw batching and render contract.
Exclude orthographic projection, new MDG syntax, custom projection matrices,
renderer changes and game migration.

## Terminology

A patch names only the lens properties being changed. Clipping distances
are positive distances along the camera's forward axis in world units.

## Requirements

- **CAM-R053** (MUST) setProjection MUST validate and apply partial perspective patches atomically under the rules below.
- **CAM-R054** (MUST) Projection overrides MUST obey the lens precedence and lifetime below and be reflected in getCamera.
- **CAM-R055** (MUST) All main view frames, projection queries and PNG captures MUST use the same effective lens, including during batches.
- **CAM-R056** (MUST) Projection edits MUST use ordinary redraw batching without changing time, pose or resident geometry.

## Grammar and Interface

Export ProjectionOptions at the package root. Extend ModelerView in SPEC-0100.

```ts
interface ProjectionOptions {
  readonly fov?: number;
  readonly near?: number;
  readonly far?: number;
}
setProjection(options: ProjectionOptions): void;
```

## Semantics

Accept a plain object (Object.prototype or null prototype) with only the
listed own properties. Omitted fields keep their overrides or continue
following the scene/default if unset. An empty patch does nothing. Validate
all provided fields as finite numbers, including explicitly provided
undefined as invalid. Snapshot once. FOV is vertical degrees in [1,179].
Merge near and far with current values before validating 0 < near < far.
Require positive finite distinct Float32 distances and a finite Float32
perspective depth mapping with matrix element 10 below -1 and element 14
below zero (zero-based SPEC-0110 OpenGL matrix). This rejects overflow
and rounding to an infinite far plane. Existing backend limits on the
composed view-projection still apply.

setFov(d) is equivalent to setProjection({ fov: d }). Keep SPEC-1070 lens
precedence. A host fov overrides live and authored fov, then default 40
degrees. Defaults for near and far are 0.01 and 20000. getCamera returns
the effective fov in radians and original distances. Projection overrides
may be set before compilation. A successful compile or resetCamera clears
all three overrides. Failed compilation, setCamera, clearCamera, interactions,
seeks and resize do not clear them. The programmatic pose retains SPEC-1360
lifetime independently of the lens.

Use the existing perspective matrix at the current aspect for host, authored
and programmatic poses. Apply SPEC-1300 depth and visibility rules. Screen rays
continue to originate at the eye. Plane intersection uses the forward ray,
independent of clip distances. PNG uses the requested aspect and restores
the preview. Each nonempty valid patch requests one ordinary redraw if compiled
and available. Within batches queries observe accepted edits immediately and
ordinary draws wait until the outermost endUpdate. No grammar evaluation,
progress, geometry rebuild, resident mesh upload or change to geometry exports.

## IR Mapping

Per-view host state only. Use existing CameraView and RenderFrame fields.

## Errors and Edge Cases

Throw ModelerError API-E001 after disposal. Invalid patches throw API-E004
before committing or drawing. A failing immediate redraw restores the entire
previous lens and propagates the error. Preserve existing deferred failure
semantics and the reset rollback of SPEC-1360.

## Acceptance Criteria

- Given an invalid merged range, when a patch also changes FOV, then no fields change.
- Given a live lens, when only clipping changes, then live FOV still drives the frame.
- Given an active camera, when the near or far plane crosses an object, then its
  projected visibility and raster capture change consistently.
- Given a batch of camera and projection changes, then only the final state draws.

## Test Plan

Implement input validation and public types, then view state and documentation.
Tag tests in test/conformance/camera/projection.test.ts.

| Requirement | Case |
| --- | --- |
| CAM-R053 | Partial updates, invalid values, precision, disposal and rollback |
| CAM-R054 | Live and host lens, independent pose, compile and reset |
| CAM-R055 | Visibility, rays, clipping, aspect and PNG, plus scripts/interactive-browser.mjs |
| CAM-R056 | Batch, redraw count, mesh reuse and timeline stability |

## Parity Notes

New host lens settings. Existing defaults and authored behavior are unchanged.

## Open Questions

None.

## Changelog

- 2026-12-30 — Verified after independent conformance review and npm run
  check. Native Chrome confirmed both planes in WebGL2 and WebGPU raster
  and path-traced PNGs. The UMD and TypeScript consumer checks passed.

- 2026-12-30 — Implemented CAM-R053 through CAM-R056. Added tagged tests
  and WebGL2 and WebGPU raster capture checks for both clipping planes.

- 2026-12-30 — Approved after independent and self-review under ADR-0009.
  One atomic patch keeps both planes consistent and preserves the existing
  lens lifecycle, live FOV precedence and render contract.

- 2026-12-30 — Proposed atomic perspective changes for interactive applications.
