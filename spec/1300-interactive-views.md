---
id: SPEC-1300
title: Interactive view projection and host shader inputs
status: Verified
owners: [core]
created: 2026-12-28
updated: 2026-12-28
---

# Interactive view projection and host shader inputs

## Summary

Expose the actual raster camera for overlay placement and pointer rays.
Pass named host values to trusted raster shader functions on the same frame as live poses.

## Motivation

Three games duplicate projection. Lilytide encodes game state in lights.

## Goals and Non-goals

Support host game loops, picking on planes and shader updates. Exclude mesh picking,
collision simulation, raw shader injection, new MDG syntax and scene serialization.

## Terminology

A viewport is the local canvas client box in CSS pixels, falling back as a pair
to the canvas backing dimensions when client dimensions are absent or nonpositive.
Injected backends use the latest accepted resize width and height before DPR,
initially 1 by 1. Its origin is the top left. The projection aspect is always
the one used by the view renderer, even for a stretched canvas.

## Requirements

- **CAM-R045** (MUST) project MUST use the current main view-projection and viewport conventions below.
- **CAM-R046** (MUST) screenRay MUST return a normalized main camera ray through the requested pixel.
- **CAM-R047** (MUST) unprojectToPlane MUST intersect that forward ray with a world plane as defined below.
- **API-R064** (MUST) A view MUST validate and snapshot its uniform schema and initial values before backend acquisition.
- **API-R065** (MUST) setUniforms MUST apply typed patches atomically and share the view's redraw batching.
- **RND-R235** (MUST) Built-in raster surface and post hooks MUST receive the same packed values on WebGL2 and WebGPU as defined below.
- **RND-R236** (MUST) Frame snapshots MUST validate and copy application uniform data for reuse and capture.

## Grammar and Interface

Extend ModelerView and both creation options under SPEC-0100. Export the following
types from the package root.

```ts
type ShaderUniforms = Readonly<Record<string, number | boolean | readonly number[]>>;
interface ScreenPoint { readonly x:number; readonly y:number; readonly depth:number; readonly visible:boolean }
interface ScreenRay { readonly origin:Vec3; readonly direction:Vec3 }
interface WorldPlane { readonly normal:Vec3; readonly offset:number }
// options
readonly uniforms?: ShaderUniforms;
// view
project(point:Vec3):ScreenPoint|null;
screenRay(x:number,y:number):ScreenRay;
unprojectToPlane(x:number,y:number,plane:WorldPlane):Vec3|null;
setUniforms(patch:ShaderUniforms):void;
// RenderFrame
readonly shaderInputs?: Float32Array;
```

## Semantics

Resolve pending poses like getGeometry without causing a draw. Queries require a
compiled scene, work without a device and return detached values. Use the same
canonical OpenGL matrix as normal submission, including live camera, lens, host
adjustments and current aspect. For positive clip w divide by w to NDC. Map
x from [-1,1] to [0,width], y to [height,0], z to depth [0,1] without clamping.
Visible means all three NDC coordinates are inside the closed cube, ignoring
occlusion. Return null for w <= 0. Rays allow offscreen pixels, use the rendered
camera position as origin and travel towards the corresponding unprojected near
point. Intersect dot(normal,point) + offset = 0. Normalize plane coefficients
together. Return null for absolute normalized direction dot <= 1e-8 or negative
distance, accept zero distance and allow hits beyond the far plane.

Accept plain own enumerable string-keyed records (including null prototype).
At most 16 names matching [A-Za-z][A-Za-z0-9_]{0,31} without consecutive
underscores. Values are finite float32-representable numbers, booleans or dense
ordinary arrays of 2 to 4 such numbers. Snapshot and round numbers to float32,
booleans to 1 or 0, right-pad each slot with zeros. Sort names lexicographically
by ASCII. A nonempty schema requires a surface or post hook on built-in views.
An injected backend may consume the packed frame directly. No schema means
no extra frame field. An empty schema is equivalent to omission. The schema survives compile and reset. Patches retain
omitted values and require known names and identical value kinds and lengths.
An empty patch is inert. A successful nonempty patch before compilation stages
values. After compilation it schedules one ordinary redraw with no geometry
invalidation, time step or progress event, coalescing under SPEC-0100.
If rendering throws, propagate the error and retain the accepted values,
including when rendering immediately. A zero-sized canvas with no positive
viewport rejects camera queries with API-E004.

In GLSL and WGSL generate app_NAME() for each declared NAME, returning float,
bool or vecN of float (f32 and vecN<f32> on WGSL). Reserve these functions and
the modelerInputs shader identifier for this option. Use 16 consecutive vec4
slots, including zero unused slots. A supplied RenderFrame.shaderInputs must be
a finite 64-element Float32Array. Keep a detached copy under the ordinary frame
snapshot lifecycle. Include the same values in surface passes including reflection,
post processing, multipart, context restoration and PNG capture. Keep native time
and lights independent. Leave existing hooks without a schema usable unchanged.

## IR Mapping

View state and optional RenderFrame data only. No SceneDef or geometry change.

## Errors and Edge Cases

Use ModelerError API-E001 after disposal, API-E004 for missing compiled cameras,
nonfinite arguments, malformed vectors or plane, zero normals, unusable projections,
nonfinite results and invalid schemas or patches. Reject invalid patches before any
mutation or redraw. Report invalid low-level frame payloads as RND-E008.
Shader compilation failures follow existing renderer errors.

## Acceptance Criteria

- Given a live camera and resized viewport, when projecting a forward point and casting back onto its plane, then the original point is recovered within 1e-4 world units on the unit-scale test fixture.
- Given a plane behind or parallel to the ray, when intersecting, then the result is null.
- Given an application schema, when updating with live values in a batch, then one frame contains both edits and no extra upload.
- Given invalid inputs, when applying them, then the documented error occurs without altering accepted uniform data.
- Given both hooks, when capturing after an update, then both raster technologies show the new values.

## Test Plan

Under test/conformance/api/interactive.test.ts unless stated otherwise.

| Requirement | Test |
| --- | --- |
| CAM-R045 | projects the resolved camera |
| CAM-R046 | casts normalized viewport rays |
| CAM-R047 | intersects forward planes |
| API-R064 | snapshots uniform declarations |
| API-R065 | batches typed patches |
| RND-R235 | emits typed accessors and scripts/interactive-browser.mjs verifies both backends |
| RND-R236 | validates detached frame values |

## Parity Notes

New host functionality independent of Pascal behavior.

## Open Questions

None.

## Changelog

- 2026-12-28 — Drafted after reviewing the Foundry, Bellwick and Lilytide hosts.
- 2026-12-28 — Approved under ADR-0009 after independent review and self-review. Resolved batch sampling and error semantics. Shared camera math and typed frame data cover all three hosts without changing MDG.
- 2026-12-28 — Implemented projection from the actual raster matrix and typed shader inputs. Preserved schema-free post bindings and rejected collapsed projections after review.
- 2026-12-28 — Verified by independent conformance review, nine tagged tests, npm run check (1,461 passed, 21 skipped) and scripts/interactive-browser.mjs on Chromium SwiftShader and native NVIDIA WebGL2 and WebGPU. All 726 sampled game projections matched host formulas within 0.00007 CSS pixels.
