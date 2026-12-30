---
id: SPEC-1400
title: Scene height maps
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1400 — Scene height maps

## Summary

Extend SPEC-0610 and SPEC-1390 with named heightmap assets in version 1
scenes. Provide the SPEC-0730 playground workflow for displacement.

## Motivation

Terrain and planet models need reproducible elevations across local files,
bundled galleries, portable saves and headless compilation.

## Goals and Non-goals

Decode 8-bit grayscale PNG data in the scene entry point without canvas or
color conversion. Keep the main browser script independent of scene decoding.
Defer 16-bit, palette and interlaced PNG, JPEG, procedural map generators
in MDG, new drawables and collision queries.

## Terminology

A map is a named scalar raster. A sample is one byte from the source image,
before SPEC-1390 normalizes it at geometry compilation.

## Requirements

- **API-R069** (MUST) Version 1 MUST accept heightmap resources under the limits below and load all maps eagerly and atomically into LoadedScene.heightMaps.
- **API-R070** (MUST) The scene decoder MUST preserve exact top-first grayscale samples and reject unsupported or malformed inputs under the specified PNG contract.
- **RND-R254** (MUST) The playground MUST bind accepted maps across scene loads, recompiles, backend changes, live gallery compilation and portable save/reopen without leaking between documents.
- **RND-R255** (MUST) Assets MUST support staged add, replace, preview, reference copy and removal for height maps, with usage protection and atomic validation.

## Grammar and Interface

Extend SceneResource.kind with 'heightmap' and LoadedScene on ./scene with
`readonly heightMaps?: HeightMaps` using the existing root type.

```json
{"version":1,"source":"island.mdg","resources":{"Land":{"kind":"heightmap","uri":"land.png"}}}
```

## Semantics

Use existing URI and loader rules, including data URIs and the 16 MiB
per-resource bound. Keep loadSceneResource byte-oriented. Accept up to 16
heightmap names, each 1–256 UTF-16 code units, case sensitive. Disallow
format and params. A heightmap cannot serve as a thumbnail or color image.
After the source, prepare maps including unused entries in normal resource
order. Omit heightMaps if none. Return fresh scalar Uint8Array data in an
own-key dictionary, including prototype-like names. Preserve ordinary
image laziness. Pass maps to a view or headless compilation explicitly.

Accept PNG signature, first 13-byte IHDR, consecutive IDAT chunks, final
empty IEND, valid chunk boundaries, types and CRCs. Support compression
and filter methods 0, noninterlaced bit depth 8, color types 0, 2, 4 and 6.
Require R=G=B and alpha 255 where present. Reject palette, tRNS, animation
control and unknown critical chunks. Ignore ancillary metadata including
gamma and profiles. Require width and height at least two, at most
16,777,216 pixels across maps, and exact decompressed scanline lengths.
Use a bounded zlib stream and reverse PNG row filters 0–4 with the correct
bytes per pixel. Reject invalid filters, corrupt streams and trailing file
bytes. Use the platform DecompressionStream. No DOM or network dependency
in decoding. No general PNG conformance check for ignored metadata.

Playground compilation supplies the accepted map dictionary or an empty
one, including when opening plain MDG. This makes missing active references
visible through SPEC-1390. Replace bindings only on accepted loads, clear
on document replacement, and retain original PNG bytes for portable scenes
under the existing save rules. In Assets provide a PNG picker, map name,
staged actions, grayscale preview with dimensions and copyable
`MATERIAL { displacement "Land" }`. Scan displacement properties including
named declarations and reachable modules like texture references. Block
removal while referenced. Preserve accepted resources on failed replacement.

## IR Mapping

No MDG or IR changes. Resource keys bind to resolved displacement.image.

## Errors and Edge Cases

Use API-E006 for schema violations, API-E007 with resource identity for
load or decode failure including missing platform support. No partial
scene on error. Keep existing stale-result suppression in the editor.

## Acceptance Criteria

- Given a valid external or embedded grayscale map, when loaded, then
  VERTEX and BALL compilation can use its samples directly.
- Given a malformed map or excessive dimensions, when loading, then
  a diagnostic replaces the entire scene before installation.
- Given a portable saved scene, when reopened offline, then the original
  displacement and named asset usage survive.

## Test Plan

Library test/conformance/scene/height-maps.test.ts covers API-R069 named
loads, bounds and isolation and API-R070 filters, exact bytes and failures.
Playground test/conformance/scene/height-maps.test.ts covers RND-R254
portable compilation and missing resources and RND-R255 usage and references.
Exercise the staged UI and real previews in Chromium. Regenerate selected
thumbnails and run live gallery checks under SPEC-0830.

## Parity Notes

Additive TypeScript resource kind. Ordinary image and legacy grammar
semantics are unchanged.

## Open Questions

None for the 8-bit subset.

## Changelog

- 2026-12-30 — Proposed named scalar PNG assets for displaced geometry.
- 2026-12-30 — Approved after independent and self-review under ADR-0009.
  Explicit heightmap typing and bounded decoding make the numerical
  contract testable independently of browser color management.
- 2026-12-30 — Implemented the loader, scalar PNG decoder, playground
  asset controls and gallery binding. Independent conformance review
  passed all four requirements. Chromium verified replacement failure
  recovery, preview, removal, backend switching and portable reopen.
- 2026-12-30 — Verified with npm run check in both projects. Library
  tests passed (1,526 passed, 21 skipped). The single-worker playground
  run passed (280 passed, 17 skipped, three adapter checks), including
  all 168 gallery entries. Native Chrome rendered both new previews.
  Offline maps reproduced external positions and normals in both scenes.
