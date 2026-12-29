---
id: SPEC-1120
title: Conservative raster frustum culling
status: Verified
owners: [core]
created: 2026-12-26
updated: 2026-12-29
---

# Conservative raster frustum culling

## Summary

Skip wholly offscreen triangle ranges before submitting built-in WebGL2 and WebGPU raster draws.

## Motivation

Walking inside a large model exposes a fraction of its geometry. A renderer can
reuse the locality of successive branches or rooms without needing the grammar.

## Goals and Non-goals

Preserve pixels, material order and retained playback. Exclude occlusion, LOD,
triangle reordering, new public controls, shadow optimization and ray tracing.

## Terminology

A run is an existing contiguous draw with one binding, including a single
untextured draw. A part is one uploaded geometry snapshot. A leaf is a block
of at most 256 successive triangles in a run.

## Requirements

- **RND-R219** (MUST) Built-in raster backends MUST retain a hierarchy of local bounds over eligible uploaded parts and reuse it across frames according to the lifecycle below.
- **RND-R220** (MUST) Each camera pass MUST conservatively reject wholly outside single-bone blocks using the current projection and pose with the fallback rules below.
- **RND-R221** (MUST) Both backends MUST submit surviving triangle ranges in original binding order with the coalescing and split limit below.
- **RND-R222** (MUST) Raster visibility MUST preserve independent capture, reflection, shadow and custom shader behavior as defined below.

## Grammar and Interface

Internal renderer optimization. No public API or option changes. Supersedes
the fixed draw count in SPEC-0060 only for eligible parts. Keep RND-R008
non-indexed drawing and existing material and texture admission limits.

## Semantics

SPEC-1310 supersedes SPEC-0060 scalar bone binding and one draw per run
and SPEC-1120 RND-R221 within-run-only coalescing solely for eligible
WebGL2 palette submission. Bind a two-component unsigned short attribute
with stride four and offset zero. Preserve the visibility hierarchy,
within-run coalescing and split budget before final adjacent range merging.

On accepted upload of a part of at least 256 complete triangles with no
trailing vertices, partition each run from its start in blocks of 256 triangles
plus a possible shorter tail. Build an ordered binary bounding volume hierarchy
over the blocks. A single block needs only its root. Bound XYZ in local
coordinates when all vertices share a bone. Mixed nodes descend until the selected
grouping level, where mixed groups stay visible. Smaller parts and incomplete
triangles use existing submission. Preserve the one-argument WebGPU draw
for a complete untextured buffer, including the small-part case.
Keep the plan with the accepted snapshot, including across caller mutation,
rejected upload and WebGL2 recovery. Release on replacement or disposal.
Never scan vertex buffers, rebuild geometry or reupload vertices for a camera move.

Use column-vector projection times current bone, with the effective projection
sent to that pass, including HDR normalization. Reject a bounded node only
when its box lies strictly outside a common homogeneous plane w ± x, w ± y,
or w ± z. WebGPU remaps Z after this canonical clip transform. Leave a
roundoff margin scaled to the absolute matrix products and box magnitudes.
Keep touching, straddling and numerically uncertain boxes. With identity
transforms retain a box at Z = -1.0000001 and reject clearly separated
boxes such as a unit cube centered at X = 4.

Merge adjacent survivors within a run. Keep original first vertex offsets,
triangle boundaries and binding identities. If the result would exceed the
original run count by more than 32 draws per part, retry at coarser hierarchy
levels. Start by treating pairs of leaves as one and double the group size
until within budget. Align the groups from the start of the leaf list,
leaving a possible shorter tail. Always descend across run boundaries.
A coarser group can include offscreen triangles. Preserve rejection of
wholly separated groups, including large contiguous offscreen subtrees.
Fall back to the original runs if grouping cannot satisfy the limit.
Keep clear, background and post passes even when all ranges are rejected.
Apply to preview and capture including independent reflected cameras.
Shadow maps keep the complete caster list. Raw WebGL2 and WebGPU shader overrides
including multipart overrides keep their full draws. Surface hooks use the
built-in vertex transform and remain eligible.

## IR Mapping

Use validated GeometryBuffers, existing draw runs and RenderFrame. Derive
bounds in the renderer so meshes, baked data and MDG share one path.

## Errors and Edge Cases

Preserve existing validation errors. Missing bone matrices retain their
existing GPU packing and bypass rejection. Fall back to submission on
possible float overflow or nonfinite intermediate bounds. Empty parts
retain existing behavior. No visibility state carries between passes.

## Acceptance Criteria

- Given two disjoint blocks, when the camera or a bone moves, then submitted
  offsets change without a new geometry upload.
- Given a touching triangle, mixed bones or missing slots, when rendering,
  then the fallback never loses a visible triangle.
- Given visible adjacent blocks and different material runs, when drawing,
  then neighbors coalesce only within the original run.
- Given an offscreen object visible to a second pass, when capturing or
  reflecting, then the second camera decides independently.

## Test Plan

Library-owned tagged cases in test/conformance/render/frustum.test.ts and
test/conformance/webgpu/backend.test.ts.

| Requirement | Case |
| --- | --- |
| RND-R219 | retained bounds, upload replacement, rejection and reuse |
| RND-R220 | six planes, pose, mixed and uncertain bounds |
| RND-R221 | WebGL2 and WebGPU ranges, bindings and split budget |
| RND-R222 | independent camera passes, override and shadow isolation |

Compare rendered pixels with unculled draws and measure submitted vertices
and draws on representative models when available. External samples remain
optional benchmark inputs.

### Integration evidence

Run `node scripts/frustum-browser.mjs ../modeler-playground/public/samples`.
The optional comparison uses native raster materials and the same camera and
textures for each pair of 480 × 270 captures. Alternating identical bone
matrices at successive vertices forces full draws for the reference image.
The counts below come from the visibility plan for each backend. They exclude
post-processing, shadows and reflection passes.

| View | Total triangles | WebGL2 submitted | WebGPU submitted | WebGL2 draws | WebGPU draws |
| --- | ---: | ---: | ---: | ---: | ---: |
| Halcyon Promenade | 15,894 | 8,782 | 10,462 | 1,397 → 760 | 710 → 413 |
| Halcyon Observatory | 15,894 | 1,366 | 2,362 | 1,397 → 111 | 710 → 61 |
| Halcyon Transit | 15,894 | 10,310 | 11,822 | 1,397 → 925 | 710 → 509 |
| Field Oak full | 408,870 | 408,870 | 408,870 | 1 → 1 | 1 → 1 |
| Field Oak inside | 408,870 | 239,616 | 239,616 | 1 → 29 | 1 → 29 |

Each culled capture matched its own backend's reference byte for byte.
The WebGPU material pipeline groups more triangles per draw because it
can read material colors per vertex. The Field Oak close-up illustrates
the tradeoff between submitting fewer vertices and issuing more draws.
These measurements alone cannot establish a frame-rate improvement.

The nested MDG fixture groups 256 leaves under each of two branch calls.
One visible branch yields 256 of 512 triangles. Interleaving sprigs of the
two branches spans the camera in each block and retains all 512 triangles.
The current command stream carries no invocation tree. Consecutive ranges
exploit depth-first order without changing that contract. A future compiler
could supply optional subtree boundaries where they survive geometry
expansion, provided the same fallback remains available for interleaved
commands, imported meshes and direct backend uploads.

## Parity Notes

New raster scheduling only. No legacy dependency.

## Open Questions

None.

## Changelog

- 2026-12-29 — Document the SPEC-1310 packed studio submission exception.

- 2026-12-26 — Proposed bounded, ordered subdivision to preserve existing buffers and materials.
- 2026-12-26 — Approved under ADR-0009 after independent and self-review. Conservative fallback, split limits and pass isolation preserve pixel semantics with independently testable draw counts.
- 2026-12-26 — Explicitly include raw WGSL overrides in RND-R222 after checking the WebGPU vertex ABI. Approved under ADR-0009 for the same arbitrary-position risk as raw GLSL.
- 2026-12-26 — Approved adaptive grouping under ADR-0009 after the Field Oak benchmark exposed complete fallback inside the canopy. Retain the same 32 extra draw limit and all prior tests. Add a fragmented foreground with a separated subtree.
- 2026-12-26 — Implemented on both raster backends. Native browser captures agree byte for byte with unculled references at five viewpoints per backend. Nested MDG fixture checks coherent and interleaved invocation ordering.
- 2026-12-26 — Clarified full-buffer WebGPU submission under RND-R222 after the native shadow harness distinguished plain draws from explicit caster ranges. Approved under ADR-0009 to preserve existing instrumentation.
- 2026-12-26 — Verified after independent conformance review, npm run check (1,257 passed, 21 skipped), ten capture comparisons and the native shadow, surface and effects checks.
