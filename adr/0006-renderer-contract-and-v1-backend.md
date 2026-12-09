# 0006 — Renderer contract and v1 backend

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0050-geometry-drawables.md`,
  `spec/0060-renderer-webgl2.md`, `spec/0090-export.md`
- **Related ADRs:** `0004-parser-implementation-strategy.md`,
  `0005-ir-shape-versioning-and-v1-engine-scope.md`

## Context

We target WebGL2 only and need to fix the renderer contract before geometry and
rendering work begins. Three legacy facts shape the decision:

- Legacy ships **built-in default shaders** and also accepts host/DSL shader
  overrides.
- The effective legacy **bone cap is 32** (`MAX_BONES = 32`), even though the
  shader declares `uBoneMatrix[60]`; only 32 matrices are allocated/uploaded.
- Legacy PNG export already uses an **offscreen framebuffer + `readPixels`**,
  then a 2D canvas to encode.

WebGL2 is OpenGL ES 3.0. `MAX_VERTEX_UNIFORM_VECTORS` has a minimum of 256 `vec4`
units. A `mat4` costs 4 `vec4`, and the default vertex block also holds the
projection matrix, camera, and light uniforms. At 32 bones the budget is
comfortable (~128 of 256 vectors); at 60 bones (~240) plus other uniforms it
exceeds the guaranteed minimum and can fail to link on low-end hardware.

## Decision

1. **Shader sourcing.** Ship a built-in default vertex/fragment shader pair and
   allow a host GLSL override via `ModelerOptions.shaders`. DSL shader blocks
   (`@fragmentshader`/`@vertexshader`) remain deferred with `PRE` (ADR-0003).
2. **Shader contract.** Fixed attributes: position `vec4`, normal `vec3`,
   weight `vec4`, color `vec4`, bone index (integer `uint16`). Fixed uniforms:
   `uPMatrix`, `uBoneMatrix[32]`, `uCameraPos`, and the light set. The default
   program implements Phong shading plus weight-driven hue rotation.
3. **Bone cap = 32 in v1.** The shader array is `[32]`; bone indices are
   `Uint16Array`. Overflow is deterministic: geometry raises `GEO-E004` and the
   backend raises `RND-E004`. We design for the 256-vector minimum, not a
   device maximum.
4. **Non-indexed geometry in v1.** Geometry buffers are triangle/vertex soup (one
   vertex per emitted tuple). Indexed buffers and instancing are deferred until
   profiling justifies them.
5. **Non-finite geometry is rejected.** `GEO-E003` at build time; export rejects
   with `EXP-E001`. No clamping, no silent skipping.
6. **Context loss** reports the backend unavailable and recreates resources on
   restore (`RND-R004`); no throws from the render loop.
7. **PNG capture is offscreen.** Render into a framebuffer, `readPixels`, encode
   to PNG (`OffscreenCanvas.convertToBlob`, with a 2D-canvas `toBlob` fallback),
   and restore the previous viewport. Capture is independent of the visible
   viewport and returns a `Blob` asynchronously.
8. **WebGL2 only.** No WebGL1 fallback.

## Alternatives considered

- **60 bones** (the legacy shader array size): exceeds the guaranteed uniform
  budget once camera/lights are included. Rejected.
- **Indexed buffers in v1:** premature; soup is simpler and sufficient.
- **Clamp or skip non-finite geometry:** hides authoring errors and diverges
  between subsystems. Rejected.
- **Visible temporary canvas for PNG:** can flash and depends on viewport/size.
  Rejected.
- **Host-only shaders:** the library would not render out of the box. Rejected.
- **Instancing in v1:** no proven need; deferred.

## Consequences

**Positive**

- Renders on minimum-spec WebGL2 hardware with headroom.
- One documented shader contract for defaults and host overrides.
- Consistent non-finite policy across geometry, renderer, and export.
- Viewport-independent PNG export.

**Negative**

- 32 bones limits complex skeletons; scaling up requires UBO or texture skinning.
- No instancing/indexing in v1 may cost performance on repeated geometry.
- Host shader overrides must respect the documented contract.

## Follow-ups

- Document the quaternion convention in `spec/0050`.
- Add UBO or texture-skinning requirements only when a real model needs >32 bones.
- Add capture tests for the offscreen PNG path.

## 2026-12-04 amendment — scalable tables

SPEC0590 supersedes the fixed32-slot uniform ABI and limit. WebGL2 uses an
RGBA32F vertex texture, WebGPU raster uses matrix storage, and the tracer appends
matrices to its attribute storage binding to keep eight storage buffers.
`maxBones` advertises device capacity including identity0; absent custom metadata
defaults32. Uint16 geometry allows65,536 entries. Shader overrides adopt the new
ABI explicitly. See [ADR0019](0019-scalable-bone-tables.md) for the tradeoffs.
