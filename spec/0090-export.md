---
id: SPEC-0090
title: Export (STL and PNG)
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-19
---

# SPEC-0090 — Export (STL and PNG)

## Summary

Defines binary STL and PNG export: byte layout, normals, determinism, and size
handling.

The capture-source interface already separates PNG encoding from the graphics
implementation. [SPEC-0130](0130-rendering-backend-contract.md) defines portable
capture snapshots, adopted by WebGL2, and conditional progressive-quality rules
for future backends.
The framebuffer/readback requirements here continue to describe the existing
WebGL2 implementation; no export behavior or byte format changes in this update.

## Motivation

Legacy exports STL and PNG from the renderer. We specify the formats explicitly
so they can be validated byte-for-byte.

## Goals and Non-goals

**Goals**

- Standards-compliant little-endian binary STL.
- Deterministic, correct normals.
- PNG export independent of current viewport.

**Non-goals**

- ASCII STL and OBJ. Static GLB is specified separately in SPEC-0920.
- Pixel-perfect PNG comparison except where specified.

## Terminology

| Term | Meaning |
| --- | --- |
| STL | Binary stereolithography triangle mesh. |
| Facet | 50-byte record: normal + 3 vertices + attribute. |

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **EXP-R001** (MUST) STL export MUST produce the binary layout: a fixed 80-byte
  ASCII header padded with zero bytes, a little-endian `uint32` triangle count,
  then per-facet 50 bytes (normal, three vertices, little-endian `uint16`
  attribute count). Triangle count is `positions.length / 12` for the vec4
  positions in `GeometryBuffers`.
- **EXP-R002** (MUST) Facet normals MUST be computed from vertex winding, be
  normalized, and be deterministic; a degenerate (zero-area) triangle MUST emit
  the zero normal.
- **EXP-R003** (MUST) PNG export MUST produce a valid PNG of exactly the
  requested width/height, independent of the current viewport.
- **EXP-R004** (MUST) Export MUST reject non-finite position components with
  `EXP-E001`; clamping and silent triangle skipping are not permitted (ADR-0006).
- **EXP-R005** (SHOULD) An empty scene SHOULD produce a valid STL with zero
  triangles.
- **EXP-R006** (MUST) PNG capture MUST render the last frame into an offscreen
  framebuffer at the requested size, read the RGBA pixels back, return them in
  top-down row order, and restore the previous framebuffer binding and viewport;
  capture MUST be independent of the visible viewport (ADR-0006).
- **EXP-R007** (MUST) Export failures MUST be reported as `ExportError` values
  carrying coded diagnostics: malformed or non-finite geometry is `EXP-E001`,
  invalid dimensions are `EXP-E002`, triangle-count overflow is `EXP-E003`, and
  capture or encoding failure is `EXP-E004`.

## Grammar and Interface

```ts
import type { GeometryBuffers } from '../geometry/index.js';

export interface PngCaptureSource {
  /** RGBA bytes, top-down rows, exactly width * height * 4 bytes. */
  capturePixels(width: number, height: number): Promise<Uint8Array>;
}

export class ExportError extends Error {
  readonly code: string;
}

export function exportSTL(buffers: GeometryBuffers): Uint8Array;

export function exportPNG(
  source: PngCaptureSource,
  width: number,
  height: number,
): Promise<Blob>;
```

Encoding uses `OffscreenCanvas.convertToBlob()` when `OffscreenCanvas` and
`ImageData` are available, then a DOM 2D-canvas `toBlob()` fallback, then a
built-in dependency-free PNG encoder (stored-deflate) for workers and Node. The
capture source owns the offscreen framebuffer and `readPixels`; `exportPNG` only
validates and encodes. The WebGL2 backend implements `PngCaptureSource`
(`spec/0060`, `RND-R010`).

## Semantics

- `GeometryBuffers.positions` stores four floats per vertex (`x, y, z, 1`), so a
  triangle is 12 floats: `N = positions.length / 12`. A length that is not a
  multiple of 12 is malformed (`EXP-E001`).
- The 80-byte header is the ASCII text
  `Exported from modeler.js [https://www.github.com/meanderix/modeler]` followed
  by zero bytes. This matches the legacy header for parity.
- Attribute byte count is `0`.
- Endianness is little-endian for the count, floats, and the attribute count.
- A facet normal is `normalize(cross(v1 − v0, v2 − v0))`. If the cross product is
  zero (degenerate triangle), the facet normal is `[0, 0, 0]`; the triangle is
  still emitted.
- Non-finite position components (including the stored `w`) are rejected
  (`EXP-E001`); there is no clamping or skipping.
- PNG capture renders offscreen, reads pixels back, returns top-down rows, and
  restores the previous framebuffer binding and viewport; results do not depend
  on the visible canvas size. `exportPNG` encodes the rows as given (no flip).
- `exportPNG` requires positive integer dimensions in `[1, 0x7FFFFFFF]` (PNG
  four-byte unsigned IHDR fields capped at `2^31 − 1`) and exactly
  `width * height * 4` pixel bytes.

## IR Mapping

Consumes `GeometryBuffers`; produces files/blobs. Emits no IR.

## Errors and Edge Cases

- Non-finite position component or malformed position length → `EXP-E001`.
- Invalid dimensions (not a positive integer in `[1, 0x7FFFFFFF]`, or an
  unrepresentable pixel count) → `EXP-E002`.
- Triangle count above `0xFFFFFFFF`, or an output buffer that cannot be
  allocated → `EXP-E003`.
- Capture rejection, pixel-length mismatch, or encoding failure → `EXP-E004`.
- Errors are thrown as `ExportError`; they are never returned as partial files.

## Acceptance Criteria

```gherkin
Given a mesh of N triangles
When exportSTL runs
Then the output length is 84 + 50*N and the count field equals N

Given a triangle wound counter-clockwise about +Z
When exportSTL runs
Then the facet normal is [0, 0, 1]

Given a mesh containing a non-finite vertex
When exportSTL runs
Then it throws EXP-E001 and writes nothing

Given an empty position buffer
When exportSTL runs
Then the output is 84 bytes with a zero triangle count

Given a request for a 640x480 PNG
When exportPNG runs
Then the PNG header reports 640x480

Given a visible canvas of a different size
When the backend captures at 640x480
Then the capture is independent of the visible viewport and the prior
framebuffer binding and viewport are restored
```

## Test Plan

| Requirement | Test |
| --- | --- |
| EXP-R001 | `test/conformance/export/stl-layout.test.ts` — `[EXP-R001] ...` |
| EXP-R002 | `test/conformance/export/stl-normals.test.ts` — `[EXP-R002] ...` |
| EXP-R003 | `test/conformance/export/png.test.ts` — `[EXP-R003] ...` |
| EXP-R004 | `test/conformance/export/non-finite.test.ts` — `[EXP-R004] ...` |
| EXP-R005 | `test/conformance/export/empty.test.ts` — `[EXP-R005] ...` |
| EXP-R006 | `test/conformance/export/png-offscreen.test.ts` — `[EXP-R006] ...` |
| EXP-R007 | `test/conformance/export/errors.test.ts` — `[EXP-R007] ...` |

## Parity Notes

Legacy STL output is the reference for the 80-byte header, little-endian count,
and 50-byte facet layout. Intentional divergences:

- Legacy writes the negated stored per-vertex normal; v2 computes the normal
  from triangle winding and normalizes it (`EXP-R002`).
- Legacy PNG capture uses an `RGBA4` renderbuffer, leaves the depth renderbuffer
  allocated, does not restore the prior framebuffer binding, and returns a data
  URL; v2 uses `RGBA8`, deletes both offscreen resources, restores the prior
  framebuffer/viewport, and returns a `Blob` (`EXP-R006`, ADR-0006).
- Legacy flips `readPixels` rows before encoding; v2 flips in the capture source
  and `exportPNG` encodes rows as given, keeping encoding pure.

## Open Questions

- Colour-space and premultiplied-alpha handling for PNG output.
- Whether to expose configurable capture formats (e.g. WebP) later.

## Changelog

- 2026-12-19 — Linked static GLB export to SPEC-0920.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-18 — Adopted SPEC-0130 for the default WebGL2 backend. Legacy
  six-method injection, synchronous modeler creation, GLSL overrides, PNG
  wrapping, and CPU geometry/STL behavior are preserved; capability discovery
  is optional for existing injected backends.

- 2026-11-18 — Linked the proposed common capture/refinement contract in Draft
  `SPEC-0130`. Existing WebGL2 readback and EXP requirements remain unchanged.

- 2026-11-15 — Verified: independent `conformance-reviewer` returned PASS after
  two fix rounds. Round 1 added CRC/IHDR validation, forced encoding failure,
  offscreen size/attachment/binding assertions, frame snapshotting, safe
  dimension/allocation handling, missing edge tests, and parity divergences.
  Round 2 corrected the snapshot test to inspect the projection and deep-copied
  bones/camera/lights, restored the PNG 31-bit dimension cap, and strengthened
  attachment/draw-binding assertions. `npm run check` passes (243 tests / 69
  files); EXP-R001–EXP-R007 and RND-R010 have no orphan tags.
- 2026-11-15 — Implemented: `src/export/` provides binary STL export (fixed
  header, triangle count, winding normals, zero normal for degenerate facets,
  non-finite rejection), a dependency-free PNG encoder with OffscreenCanvas and
  2D-canvas preference, and `exportPNG`. `src/render/` adds `capturePixels` for
  offscreen RGBA capture with row flip and state restore. 28 tagged tests across
  `test/conformance/export/` plus 11 `RND-R010` capture tests; `npm run check`
  passes (243 tests / 69 files).
- 2026-11-15 — Approved (ADR-0009 self-review): resolved the blocking ambiguities.
  Positions are vec4 (three vertices = 12 floats, not 9); the 80-byte header
  content is fixed for parity; degenerate triangles emit a zero normal; all
  failures are coded `ExportError`s; capture returns top-down RGBA and restores
  the framebuffer binding/viewport; the encoder has a built-in Node/worker
  fallback so `EXP-R003` is testable without a browser.
- 2026-11-15 — Encoded ADR-0006: reject non-finite vertices; offscreen
  framebuffer + `readPixels` PNG capture.
- 2026-11-15 — Created.
