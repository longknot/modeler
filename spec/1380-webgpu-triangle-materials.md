---
id: SPEC-1380
title: WebGPU studio per-triangle material lookup
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1380 — WebGPU studio per-triangle material lookup

## Summary

Fetch the CPU triangle material ID and its surface in the WebGPU studio
vertex shader. Preserve the existing interpolated inputs to lighting.

## Motivation

The expanded stream repeats 48 bytes at every vertex. The WebGPU material
experiment saved about 42% of total geometry storage on two workloads and
matched each sampled pixel with a Uint32 triangle table.

## Goals and Non-goals

Reduce upload size and CPU packing for built-in studio parts, including
textures, shadows, reflections and post-processing. Keep SPEC-0650 HDR,
image-only mapped lighting, raw shaders, user surface hooks, WebGL2 and
path tracing unchanged. No public option, IR or shading changes.

## Terminology

A part is a single upload or one distinct retained multipart source.
V, T and M denote vertex count, triangle count and full material table
length including unreferenced materials. A row is three Float32 vec4s.

## Requirements

- **RND-R250** (MUST) WebGPU MUST choose triangle lookup per eligible studio part and preserve the existing paths for other parts as defined below.
- **RND-R251** (MUST) A lookup upload MUST keep the five base vertex streams and supply the two read-only storage buffers defined below in place of the expanded material stream.
- **RND-R252** (MUST) Lookup draws MUST reproduce the original per-vertex shading inputs and ordered draw ranges for preview and capture, including mixed, textured and multipart scenes.
- **RND-R253** (MUST) Lookup resources MUST follow the existing retained upload lifecycle with atomic replacement, rollback and release.

## Grammar and Interface

Unchanged RenderBackend and WebGPUBackendOptions. The additional private
vertex-stage group follows the existing frame, optional texture and
optional scene-effect groups. Bind the row table at 0 and triangle IDs at 1.

## Semantics

After normal validation and texture-run admission, require the built-in
SPEC-0980/0990 studio profile without a user surface hook and at least one
explicit triangle. Require a usable lookup pipeline, at least three storage
buffers per shader stage and in the vertex stage if that separate limit
exists, room for the additional bind group and five vertex buffers within
device limits. Require each storage size to fit both maxBufferSize and
maxStorageBufferBindingSize. Select lookup only if 4*T + 48*(M+1) < 48*V.
Use the expanded stream on ties or ineligible explicit studio parts.
Unassigned studio parts retain the five-buffer path without a material table.

SPEC-0990 per-vertex shading can source the values by triangle lookup.
Use the absolute vertex index divided by three, including nonzero draw
starts. Keep SPEC-1120 culling, texture runs, bone indexing, interpolants,
alpha, shadow casting, multisampling and reflection order unchanged.

## IR Mapping

Upload the original Uint32 materialIds in triangle order. Prefix the
original material table with legacy row (0,0,0,0), (0,0,0,0), (1,0,1.5,0).
Add 1 modulo 2^32 to each ID in WGSL so 0xffffffff selects row zero.
Explicit rows store base RGB and reflectivity, emission RGB and metallicity,
then glossiness, transmission, IOR and 1. Exclude CPU displacement metadata.

## Errors and Edge Cases

If the optional pipeline cannot initialize, retain the original renderer.
Mandatory validation and pipeline errors remain unchanged. A synchronous resource creation
or write failure after upload validation uses RND-E008 and releases new resources while preserving
previous geometry and bindings. Reuse equal snapshots and retained parts.
Release lookup buffers on replacement, part retirement, loss or disposal
exactly once. Empty geometry never allocates zero-sized lookup buffers.

## Acceptance Criteria

- Given mixed triangles and sparse IDs, when an eligible part is uploaded,
  then its table and IDs reproduce all fields of the expanded stream.
- Given a low device limit, an oversized table or an unavailable optional
  pipeline, when uploading an explicit part, then the original stream draws.
- Given a rejected replacement, when capturing the previous frame, then
  its original material bindings remain usable.

## Test Plan

Library-owned test/conformance/webgpu/backend.test.ts covers RND-R250
selection and fallback, RND-R251 exact rows, RND-R252 multipart draws
and capture, and RND-R253 retention and failures. Run
scripts/triangle-materials-browser.mjs for resolved pixel comparisons
with forced expanded equivalents on native NVIDIA and SwiftShader.

## Parity Notes

Private WebGPU optimization. No legacy Pascal counterpart.

## Open Questions

None for studio. Evaluate mapped HDR separately.

## Changelog

- 2026-12-30 — Verified after independent conformance review and npm run
  check. Twelve captures per device matched expanded rendering on NVIDIA
  and SwiftShader. Confirmed production buffer sizes on all nine Foundry
  and Dustline grid poses. Native shadow, effect, hook and HDR checks passed.

- 2026-12-30 — Implemented the optional studio pipeline, shared Float32 row
  packing, per-part storage bindings and fallback. Added tagged upload,
  draw and lifecycle tests and a two-device pixel comparison.

- 2026-12-30 — Approved under ADR-0009 after independent and self-review.
  Preserve existing validation codes. Require a strict size saving to
  protect small parts with large tables and keep expanded draws available.

- 2026-12-30 — Proposed per-triangle lookup after the four-layout benchmark.
