---
id: SPEC-0090
title: Export (STL and PNG)
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0090 — Export (STL and PNG)

## Summary

Defines binary STL and PNG export: byte layout, normals, determinism, and size
handling.

## Motivation

Legacy exports STL and PNG from the renderer. We specify the formats explicitly
so they can be validated byte-for-byte.

## Goals and Non-goals

**Goals**

- Standards-compliant little-endian binary STL.
- Deterministic, correct normals.
- PNG export independent of current viewport.

**Non-goals**

- ASCII STL, OBJ, glTF, or other formats (future).
- Pixel-perfect PNG comparison except where specified.

## Terminology

| Term | Meaning |
| --- | --- |
| STL | Binary stereolithography triangle mesh. |
| Facet | 50-byte record: normal + 3 vertices + attribute. |

## Requirements

- **EXP-R001** (MUST) STL export MUST produce the binary layout: 80-byte header,
  little-endian `uint32` triangle count, then per-facet 50 bytes.
- **EXP-R002** (MUST) Facet normals MUST be computed from vertex winding, be
  normalized, and be deterministic.
- **EXP-R003** (MUST) PNG export MUST produce a valid PNG of the requested
  width/height independent of the current viewport.
- **EXP-R004** (MUST) Export MUST reject non-finite vertices with `EXP-E001`;
  clamping and silent triangle skipping are not permitted (ADR-0006).
- **EXP-R005** (SHOULD) An empty scene SHOULD produce a valid STL with zero
  triangles.
- **EXP-R006** (MUST) PNG capture MUST render into an offscreen framebuffer, read
  the pixels back, encode a PNG, and restore the backend state; capture MUST be
  independent of the visible viewport (ADR-0006).

## Grammar and Interface

```ts
export interface PngCaptureSource {
  capturePixels(width: number, height: number): Promise<Uint8Array>;
}

export function exportSTL(buffers: GeometryBuffers): Uint8Array;

export function exportPNG(
  source: PngCaptureSource,
  width: number,
  height: number,
): Promise<Blob>;
```

Encoding uses `OffscreenCanvas.convertToBlob()` when available, with a 2D-canvas
`toBlob()` fallback. The capture source owns the offscreen framebuffer and
`readPixels`; `exportPNG` only encodes.

## Semantics

- Triangle count equals `positions.length / 9` for triangle soup.
- Attribute byte count is `0`.
- Endianness is little-endian.
- Non-finite vertices are rejected (`EXP-E001`); no clamping or skipping.
- PNG capture renders offscreen, reads pixels back, and restores the previous
  viewport/state; results do not depend on the visible canvas size.

## IR Mapping

Consumes `GeometryBuffers`; produces files/blobs. Emits no IR.

## Errors and Edge Cases

- Non-finite vertex → `EXP-E001` (reject).
- Invalid dimensions → `EXP-E002`.
- Triangle count overflow → `EXP-E003`.
- Offscreen capture/encoding failure → `EXP-E004`.

## Acceptance Criteria

```gherkin
Given a mesh of N triangles
When exportSTL runs
Then the output length is 84 + 50*N and the count field equals N

Given a request for a 640x480 PNG
When exportPNG runs
Then the PNG header reports 640x480

Given a visible canvas of a different size
When exportPNG runs at 640x480
Then the capture is independent of the visible viewport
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

## Parity Notes

Legacy STL output is the reference for byte layout; any difference must be
documented after parity analysis.

## Open Questions

- PNG encoding fallback availability across browsers/workers.
- Colour-space and premultiplied-alpha handling for PNG output.
- Whether to expose configurable capture formats (e.g. WebP) later.

## Changelog

- 2026-11-15 — Encoded ADR-0006: reject non-finite vertices; offscreen
  framebuffer + `readPixels` PNG capture.
- 2026-11-15 — Created.
