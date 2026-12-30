---
id: SPEC-0920
title: Headless geometry and static GLB export
status: Verified
owners: [core]
created: 2026-12-19
updated: 2026-12-30
---

# Headless geometry and static GLB export

## Summary

SPEC-1430 extends both headless compilers with optional
`captureProjectionTargets` names and a success-only `projectionTargets`
map of isolated time-zero geometry. Ordinary visible calls stay independent.

Expose detached triangles and anchor poses from MDG or a live view. Serialize the geometry to a self-contained glTF 2.0 binary file.

## Motivation

Offline conversion and custom mesh processing should share the viewer's evaluator, retained animation and material semantics without requiring a canvas or a mock renderer.

## Goals and Non-goals

Support one pose with indexed triangles and basic PBR appearance. Exclude animation channels, skinning, hierarchy reconstruction, cameras, lighting, external resources, texture sampling, compression, file I/O and viewer UI changes.

## Terminology

A snapshot is a world-space non-indexed GeometryBuffers value. A record is one packed GLB vertex. Legacy means a triangle without an explicit surface material.

## Requirements

- **API-R038** (MUST) Root compileGeometry MUST return the same snapshot as a successful compile and seek on a capable view, accepting the same parameters, modules, meshes and fonts, without a DOM, backend or scheduled frames.
- **API-R039** (MUST) Headless compilation MUST return diagnostics and null geometry for invalid input and ordinary compile or sample failures.
- **API-R040** (MUST) ModelerView.getGeometry MUST return a fresh, detached snapshot of all current parts in submission order, preserving material assignments, with no seek, upload or rendering.
- **API-R041** (MUST) ModelerView.exportGLB MUST produce the same bytes as root exportGLB(view.getGeometry()). Both view methods MUST enforce the view lifecycle.
- **API-R076** (MUST) Successful compileGeometry and compileGeometryAsync results MUST include detached anchors equal to view.getAnchors() at the same sample as geometry, in SPEC-1320 order, without another compile or seek.
- **API-R077** (MUST) Every unsuccessful CompileGeometryResult MUST return null anchors together with null geometry and preserve the original diagnostics.
- **EXP-R014** (MUST) Root exportGLB MUST natively emit deterministic valid GLB 2.0 bytes with an embedded indexed triangle mesh and no runtime dependency.
- **EXP-R015** (MUST) GLB MUST preserve winding and positions, normalize normals, encode linear vertex colors and opacity, and deduplicate identical packed records while retaining attribute seams.
- **EXP-R016** (MUST) GLB MUST group triangles by material reference and encode the PBR approximation below.
- **EXP-R017** (MUST) GLB export MUST reject malformed, empty, unposed and oversized inputs as specified below.

## Grammar and Interface

ESM root exports and corresponding UMD functions extend SPEC-0100.

```ts
type CompileGeometryOptions = Pick<ModelerOptions, 'params' | 'resolver' | 'fonts' | 'meshes' | 'heightMaps' | 'solidKernel' | 'loadManifold'> & { readonly time?: number; readonly captureProjectionTargets?: readonly string[] };
type CompileGeometryResult =
  | { readonly ok: true; readonly geometry: GeometryBuffers; readonly anchors: readonly Anchor[]; readonly projectionTargets?: ReadonlyMap<string, GeometryBuffers>; readonly diagnostics: [] }
  | { readonly ok: false; readonly geometry: null; readonly anchors: null; readonly diagnostics: Diagnostic[] };
function compileGeometry(source: string, options?: CompileGeometryOptions): CompileGeometryResult;
function compileGeometryAsync(source: string, options?: CompileGeometryOptions): Promise<CompileGeometryResult>;
function exportGLB(geometry: GeometryBuffers): Uint8Array;
interface ModelerView {
  getGeometry(): GeometryBuffers;
  exportGLB(): Uint8Array;
}
```

## Semantics

Use seed zero and the normal compile path with multipart support and the full 65536 bone capacity including identity. Time defaults to zero. Explicit time uses seek in seconds, clamped below at zero and above at duration when a positive duration exists. Dispose internal state after sampling.

Both helpers capture geometry and anchors from that single pose before disposal. Return
an empty array for an unlabelled scene and all occurrences for an anchor-only scene
with empty geometry. Position, rotation and matrix remain independent across calls.
Anchors belong to the result alongside geometry. GeometryBuffers, GLB and the
live view compile result retain their existing formats.

Captured targets keep their original buildGeometry metadata under SPEC-1430.

For visible geometry, copy all five typed streams. Bake each nonzero bone's position using its current affine matrix and its normal using the normalized linear part (uniform scales), retaining zero for a zero direction. Reset bone indices to zero. Keep static normals unchanged. Omit analytic metadata and include each BALL fallback once. Concatenate detached material tables in part order and offset local triangle IDs, preserving 0xffffffff for legacy triangles including parts without tables. Omit both optional fields if no tables exist.

Use the [Khronos GLB layout](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#glb-file-format-specification). Write little-endian uint32 magic 0x46546c67, version 2 and total length at offsets 0, 4 and 8. At 12 write the JSON chunk, followed by BIN. Each has uint32 padded byte length, uint32 type (0x4e4f534a or 0x004e4942), then UTF-8 JSON with space padding or binary with zero padding to four bytes. Use one default scene, one identity mesh node, one buffer and shared attributes.

Pack stride 28 with float32 POSITION at 0 (xyz with accessor bounds), unit float32 NORMAL at 12 (+Z for zero), normalized unsigned byte COLOR_0 at 24. Clamp linear RGBA to [0,1] and round to nearest byte. Legacy RGB uses the native H/L tint from weights.zw on colors.xyz. Explicit materials use white vertex RGB and their resolved base color as factor. Alpha is 1 + colors.w for both. Reuse identical records globally in first encounter order. Emit uint32 indices in source order within each primitive.

One double-sided primitive per referenced material ID including legacy, ordered by first use. Use BLEND when any packed alpha in that primitive is below 255, otherwise OPAQUE. Legacy uses white factor, metallic 0, roughness 1 and no emission. Explicit materials use metallicity, 1 minus glossiness and emission clamped per component to [0,1]. Ignore transmission, IOR, reflectivity, textures and UVs.

## IR Mapping

API-R076 and API-R077 reuse the named frames of SPEC-1320 and the shared headless sampler, including SPEC-1270 async compilation.

API-R038 and API-R039 reuse the compile and timeline pipeline. API-R040 reads GeometryBuffers and the current pose matrices from the active sample. API-R041 connects snapshots to EXP-R014 through EXP-R017. No language, IR or retained upload changes.

## Errors and Edge Cases

Invalid options, compilation errors and failed seeks expose no partial anchors, including when a previous time-zero pose succeeded.

Use the original diagnostic codes for compilation and sampling. Invalid options, source type or nonfinite time use API-E004, subject to existing parameter and resolver validation codes. View access before successful compilation or after a failure clearing state (excluding API-E008 and API-E009) throws ModelerError API-E004, after disposal API-E001. An unavailable rendering backend does not prevent snapshots or GLB export. An empty compile can succeed. Reject empty or incomplete triangles, invalid SPEC-0130 geometry (including nonfinite attributes or invalid material references) and nonzero bone indices with ExportError EXP-E001. Reject a binary layout exceeding uint32 lengths with EXP-E003. Preserve degenerate triangles.

## Acceptance Criteria

```gherkin
Given an animated scene with rigid and dynamic parts
When the view seeks and headless compilation samples the same time
Then the snapshots agree and changing one cannot change the other or the next export

Given a named moving invocation and a standalone anchor
When either helper samples a time
Then the poses and indices match the ordered anchors of a view at that time

Given a successful time-zero pose with anchors
When seeking to the requested time fails
Then both geometry and anchors are null and the seek diagnostic survives

Given two triangles with shared vertices and a color seam
When the snapshot is serialized twice
Then identical records share indices, the seam survives and both files are identical and validate
```

## Test Plan

Library-owned tests in test/conformance/export/geometry-glb.test.ts. Test overflow directly on the layout calculation to avoid multi-gigabyte allocations.

| Requirement | Test |
| --- | --- |
| API-R038 | [API-R038] samples headless scenes like a view |
| API-R039 | [API-R039] [API-R077] returns no partial anchors on headless failures |
| API-R040 | [API-R040] detaches mixed posed parts and material tables |
| API-R041 | [API-R041] exports current geometry and enforces lifecycle |
| API-R076 | [API-R076] samples detached anchors alongside geometry, including anchor-only scenes |
| API-R077 | [API-R077] returns no partial anchors on headless failures |
| EXP-R014 | [EXP-R014] writes deterministic Khronos-valid GLB |
| EXP-R015 | [EXP-R015] indexes packed records with seams |
| EXP-R016 | [EXP-R016] converts material groups to PBR |
| EXP-R017 | [EXP-R017] rejects invalid geometry and oversized layouts |

## Parity Notes

These additive APIs have no Pascal counterpart. STL and PNG retain SPEC-0090 behavior.

## Open Questions

None for static export.

## Changelog

- 2026-12-30 — Specify opt-in reuse of reached projection geometry under SPEC-1430.

- 2026-12-30 — Verified headless anchors with npm run check and npm run test:package, including installed ESM, strict TypeScript and both browser scripts.

- 2026-12-30 — Implemented API-R076 and API-R077 in the shared sampler and public result type. Independent conformance review and targeted tests passed.

- 2026-12-30 — Approved after independent and self-review under ADR-0009. Return detached anchor snapshots from the shared sample. Use null on failure so callers can distinguish unavailable data from an empty list.

- 2026-12-30 — Proposed API-R076–077 to expose headless anchors for gameplay and offline tools without a renderer. Document existing async and resource options.

- 2026-12-28 — Retain snapshots across SPEC-1270 load failures and stale work.

- 2026-12-19 — Drafted the shared snapshot and native GLB contract.
- 2026-12-19 — Approved under ADR-0009 after independent and self-review. Sharing the current sample avoids a separate evaluator and keeps native export independent of rendering.
- 2026-12-19 — Implemented the APIs and binary writer. All eight IDs have passing conformance tests. Independent conformance review passed. Additional tests exercise mesh, module and font inputs and disjoint material groups.
- 2026-12-19 — Verified with npm run check (1,141 passed, 18 skipped), npm run test:package (installed Node ESM, strict declarations and Chromium UMD), and Khronos validation of Field Oak and two robotic arm poses. All 1,226,610 decoded Field Oak positions matched the independent capture.
