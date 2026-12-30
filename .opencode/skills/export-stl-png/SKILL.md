---
name: export-stl-png
description: Work on exporting rendered scenes. Use when implementing static GLB, geometry snapshots, binary STL export, PNG capture, download helpers, or validating exported file structure.
---

# Export (GLB / STL / PNG)

Owns `src/export/`, `spec/0090-export.md` and `spec/0920-geometry-glb.md`.

**v1 contract (ADR-0006).** Reject non-finite vertices (`EXP-E001`); PNG capture
renders to an offscreen framebuffer, reads pixels back, encodes, and restores the
viewport so it is independent of the visible canvas.

## Static GLB and snapshots

- Share the current pose and multipart sample between headless compilation and live views. Detach all attributes and material tables. Bake bones and normals, keeping BALL fallback geometry once.
- Return ordered SPEC-1320 anchors alongside geometry in both headless helpers (API-R076 and API-R077). Sample them together before disposal. Return null for both on failure. Keep anchors out of GeometryBuffers and GLB.
- Use the native indexed GLB writer with normalized normals, linear RGBA8, and basic PBR materials. Keep renderer buffers non-indexed.
- Verify binary layout, seams, typed errors, [API-R038] through [API-R041] and [EXP-R014] through [EXP-R017]. Run Khronos validation in tests only. Check both package entry formats.

## STL

- Emit **binary STL**: 80-byte header, `uint32` triangle count, then per triangle
  `normal[3] float32`, `vertex[3][3] float32`, `uint16` attribute (0).
- Normals: right-hand rule from winding; normalize; deterministic.
- Endianness is little-endian. Validate counts before writing.
- Reject non-finite positions with `EXP-E001`. Use a zero normal for a degenerate facet.

## PNG

- `ModelerView.exportPNG(width, height)` returns `Promise<Blob>`. Capture
  the last frame through the backend at the requested dimensions, read top-down
  RGBA pixels and restore the framebuffer and viewport. Preserve the current
  pose in both STL and PNG exports (SPEC-0820).
- Rendering for export must be deterministic and independent of current viewport.

## Tests

- Parse the produced STL back: header, count, byte length, triangle normals.
- Triangle count matches geometry; empty scene yields zero triangles.
- PNG: assert signature/mime and dimensions (not pixel-exact unless spec says).
- Titles tagged `[EXP-RNNN]`.

## Checklist

- [ ] Binary layout in spec with byte offsets.
- [ ] Round-trip STL parser test added.
- [ ] Deterministic normals documented/tested.
