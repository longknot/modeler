---
name: export-stl-png
description: Work on exporting rendered scenes. Use when implementing binary STL export, PNG capture, download helpers, or validating exported file structure.
---

# Export (STL / PNG)

Owns `src/export/`, `spec/0090-export.md`.

**v1 contract (ADR-0006).** Reject non-finite vertices (`EXP-E001`); PNG capture
renders to an offscreen framebuffer, reads pixels back, encodes, and restores the
viewport so it is independent of the visible canvas.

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
