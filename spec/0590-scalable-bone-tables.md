---
id: SPEC-0590
title: Scalable Bone Tables
status: Verified
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0590 — Scalable Bone Tables

## Summary

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Replace fixed built-in 32-matrix uniforms with device-bounded bone tables,
retaining Uint16 indices and capacity-aware CPU fallback.

## Motivation

Owner approves scalable storage after rigid-group retention. The 32-slot limit
otherwise forces scenes with 32 moving bindings back to geometry evaluation.

## Goals and Non-goals

Support 256 independently moving assemblies on built-in backends, up to 65,536
entries when resource limits permit. Preserve snapshots, zero-slot semantics,
exports, recovery and custom backend fallback. No blended skinning, hybrid mesh
partitioning, GPU BVH refit or new animation grammar.

## Terminology

BONE_CAP: representation ceiling 65,536, valid indices 0..65,535.
maxBones: backend capacity INCLUDING identity zero. Omitted metadata defaults 32.
Logical count: supplied palette length; missing raster slots are zero matrices.
Tracer retains its existing default identity zero when no frame palette exists
or an empty palette is supplied; explicit zero matrices stay zero.

## Requirements

- **GEO-R062** (MUST) Geometry/primitive validation MUST accept integral bone
  indices 0..65,535 and reject numbers outside that range before Uint16 conversion
  with GEO-E004 for command frames; invalid primitive transport metadata retains
  RND-E008. BONE_CAP MUST expose 65,536 as the representation ceiling;
  backend-specific capacity remains distinct.
- **RND-R121** (MUST) Built-in capabilities MUST expose maxBones as an integer
  in 1..65,536 derived from actual context/device limits. Engine negotiation MUST
  default missing metadata to 32 and reject malformed metadata with typed errors.
  Geometry vertex/primitive indices and frame palette lengths exceeding backend
  capacity MUST
  reject with RND-E004 before replacing accepted data. Invalid matrix shapes,
  values, mutation isolation and existing resource/submission errors MUST retain
  their contracts. Missing slots MUST NOT expose stale values after shrink.
- **RND-R122** (MUST) WebGL2 built-in and override shaders MUST use the documented
  RGBA32F bone-texture ABI below. Matrices MUST be sampled with integer texelFetch
  and uploaded as pose data without rewriting geometry. Context restoration and
  capture MUST reproduce accepted palettes, including zero padding; allocation
  failure, disposal and recovery MUST correctly own/release texture resources.
- **RND-R123** (MUST) WebGPU raster MUST use a read-only matrix storage buffer;
  path tracing MUST use storage-backed matrices without exceeding its existing
  eight-storage-buffer binding budget. Both MUST honor device buffer limits,
  accepted snapshots, shorter palettes and capture isolation. Tracer captures
  MUST pack saved attributes and saved-frame matrices into private storage;
  later live submissions MUST NOT alter the capture. Existing CPU BVH refits,
  acceleration topology, caches and accumulation invalidation MUST remain.
- **ANIM-R041** (MUST) Retained compilation MUST allocate up to maxBones-1 moving
  bindings and choose whole-scene CPU fallback above that actual capacity,
  preserving every existing rigidity/numeric guard. An isolated 256-assembly regression demo
  MUST retain geometry on WebGL2/WebGPU raster with pose-only playback/seek,
  deterministic current-pose STL/PNG and correct reference positions/normals.
  Undescribed custom backends MUST preserve their 32-slot fallback behavior.

## Grammar and Interface

BackendCapabilities gains optional readonly maxBones?: number, contractVersion1
unchanged. No RenderFrame/GeometryBuffers layout or irVersion change; BONE_CAP
now means Uint16 representation ceiling rather than universal backend capacity.
Invalid capability metadata is RND-E008 at renderer helpers and API-E004 when
queried for compilation (thrown ModelerError for malformed host metadata, as
with other invalid host arguments); clear failed compile state under existing lifecycle.

This explicitly revises the WIP built-in/override shader ABI: GLSL shaders use
uBoneTexture (sampler2D, texture unit0 reserved); WGSL raster uses group0 binding1
read-only storage array<mat4x4<f32>>. Override authors follow the new table ABI;
old uniform-array overrides are not silently reinterpreted or shimmed. GLSL
projection/camera/light/vertex attribute names remain unchanged. WGSL uniform
State removes the bones member and packs projection/camera/lights/count into
224bytes, with binding0 still the uniform State.

WGSL raster State offsets (bytes; all vectors are vec4<f32>):

| Field | Offset | Size |
| --- | --- | --- |
| projection mat4x4<f32> | 0 | 64 |
| camera | 64 | 16 |
| lightPositions[4] | 80 | 64 |
| lightColors[4] | 144 | 64 |
| count (light count in x) | 208 | 16 |

## Semantics

SPEC-0830 amends ANIM-R041's public-demo clause to an isolated feature witness:
the 256-assembly scene and native reference/no-upload/export behavior remain
required in test fixtures, without permanent shipped gallery membership.

WebGL2 chooses a texture width divisible by4, <=min(1024,MAX_TEXTURE_SIZE), and
maxBones=min(65,536,width/4*MAX_TEXTURE_SIZE). Height is ceil(maxBones/(width/4)).
Each bone occupies four consecutive RGBA32F texels (column-major mat4); rows
never split a matrix. Set nearest filtering and clamp wrapping; no extensions
or float render targets are needed. Fixed allocation at capacity is sufficient;
only active/previous high-water rows need pose updates. Missing rows/slots must
read zero, including high indices following a shorter submitted palette.

WebGPU raster capacity=min(65,536,floor(min(maxBufferSize,
maxStorageBufferBindingSize)/64)). Allocate capacity*64 bytes and update supplied/
required/high-water matrices, zeroing missing slots. Use DEVICE limits, not
unrequested adapter limits. Device loss/disposal follows existing contracts.

Tracer reuses binding6 attributes: unchanged per-triangle vec4<u32> prefix,
16-byte-aligned matrix tail, each matrix four bitcast vec4<f32> columns. State
boneInfo holds tail base(vec4 units) and logical count, replacing uniform bones;
its uniform size becomes288bytes (72floats). Tracer capacity is min(65,536,
floor(min(maxBufferSize,maxStorageBufferBindingSize)/128)), reserving at most
half the binding for the advertised palette; attributes use the remainder and
combined allocation must satisfy both limits. This reservation is independent
of the current scene and supports stable capability negotiation. CPU scene
attributes remain immutable/unextended; build the GPU transport payload in one
shared helper for upload and capture. Pose updates write only the tail, leaving
attribute prefix intact. Capture owns a private payload from its saved scene and
frame even after asynchronous photon work. Shader lookups beyond logical count
return zero; no ninth storage binding or larger uniform array.

Raster omitted slots are zero as before. Tracer bones(frame) may return a dynamic
logical palette with its established default identity0; all CPU refit/material/
reflection/emission helpers must interpret missing nonzero indices as zero,
matching shader lookup. Native analytic BALL restrictions are unchanged.

Capacity fallback is resource eligibility, not a DSL error. CPU exports bake
current submitted matrices regardless of table storage. Unknown custom capacity
remains32; custom backends can advertise a larger validated capacity explicitly.

## IR Mapping

Frame.bone remains a numeric Uint16-range value; GeometryBuffers.bones stays
Uint16Array. Bone matrices and backend tables remain view/backend-owned state.

## Errors and Edge Cases

Reject maxBones null/noninteger/nonfinite/out-of-range metadata. Reject excessive
indices/palettes atomically, including when geometry is empty. Failed resource
allocation preserves prior accepted state or marks a lost backend unavailable
under existing recovery rules. Validate explicit upload values before identity
reuse; rejected uploads must not contaminate cached accepted data. Zero matrices
remain legal. Recompile/dispose/capture must not leak palette resources.

## Acceptance Criteria

Given 256 assemblies, both raster backends upload geometry once and update poses,
with reference geometry/exports and no per-frame mesh work. Given a constrained
backend, capacity-1 moving groups retain and capacity groups fall back. Given
bone65535, geometry preserves the index;65536 is rejected before wrapping.
Given a high-slot palette then a shorter one, omitted slots become zero.
Given capture and concurrent live poses, capture retains its saved palette.
Given GL context restoration or GPU loss, table lifecycle follows prior accepted
snapshot behavior. Actual tracer WGSL compiles with optional caches and uses the
existing binding budget, including high-index posed triangle/BVH correctness.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R062 | test/conformance/animation/bone-tables.test.ts and geometry bone tests — Uint16 boundaries |
| RND-R121 | same file; renderer/webgpu tests — capacities, validation and accepted snapshots |
| RND-R122 | render/bones.test.ts and context/capture tests — texture layout, shrink, resources, recovery; browser |
| RND-R123 | webgpu/backend.test.ts, pathtracer tests — storage offsets/limits/capture; actual browser tracing |
| ANIM-R041 | bone-tables.test.ts and wrapper browser —256 scene, negotiation/fallback, reference/exports/no geometry work |

## Parity Notes

No legacy edits. Intentionally revises WIP shader ABI; custom backend protocol
remains additive. Matrices, animation sampling and geometry semantics unchanged.

## Open Questions

None blocking. Dirty-range pose updates and GPU BVH refit remain later work.

## Changelog

- 2026-12-04 — Drafted before code; initial independent design review identified
  capture isolation, shader ABI, palette shrink and tracer binding-budget needs.
  Chosen explicit table shader ABI and shared tracer attribute transport.

- 2026-12-04 — Approved under ADR-0009 after self-review of authoring/renderer/
  conformance checklists and independent specification approval. Explicit WIP
  shader ABI replacement is documented; capture/binding-budget/shrink boundaries
  and tracer empty-palette identity behavior are resolved before implementation.

- 2026-12-04 — Conformance review clarified shared capacity validation includes
  otherwise valid analytic primitive metadata (RND-E004), while malformed
  Uint16 representation metadata retains RND-E008. Clarified thrown API-E004
  for malformed host capacity and documented compact raster State offsets.

- 2026-12-04 — Direct GPU oracle fixtures adopt compact State, shared attribute
  tail and packed shading transport. Existing SPEC0370 glass/photon rejection
  supersedes the historical public glass fallback probe; keep it as an explicit
  RND-E006 rejection, preserving covered/later-diffuse/mirror-prefix oracles.

- 2026-12-04 — Implemented GEO-R062/RND-R121/R122/R123/ANIM-R041. Full check
  /tmp/tables-final-check.log passes1,098 tests/20 optional skips (248 files,
  seven skipped), typecheck/lint/spec/trace and ESM/UMD/declarations. Both raster
  browsers pass translation/rigid/256-group playback, pose-only uploads and
  deterministic STL/PNG. Actual high-index tracing and2048-deposit triangle
  caustic saved captures pass. Independent conformance review approves; all
  new requirements covered. Final direct-oracle regression evidence pending.

- 2026-12-04 — Verified after independent specification/conformance approval,
  complete core check (1,098 pass,20 optional skips), wrapper build and actual
  Chromium SwiftShader checks with required WebGPU. Evidence:
  /tmp/tables-final-check.log, /tmp/tables-settled-webapp-build.log,
  /tmp/tables-webapp-browser.log (three cases, both raster backends),
  /tmp/tables-tracer-browser3.log (high-slot tracing and async caustic capture),
  /tmp/tables-photon-regression2.log (all energy/lifecycle/chain/transport/index
  oracles), /tmp/tables-tints-regression.log and /tmp/tables-direct-oracles.log
  (reflection/glass paths). Settled lint passes. All five new requirements are
  covered;66 specs/451 IDs/445 covered, six pre-existing Draft gaps unchanged.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment: ANIM-R041 retains its 256-assembly/native behavioral coverage with isolated test inputs, independent of gallery membership.
