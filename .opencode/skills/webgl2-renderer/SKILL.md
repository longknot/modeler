---
name: webgl2-renderer
description: Work on the WebGL2 rendering backend. Use when implementing shaders, programs, buffers, VAOs, uniforms, bone matrices, lighting, camera, canvas sizing, resource disposal, or headless GL tests.
---

# WebGL2 renderer

Owns `src/render/`, `spec/0060-renderer-webgl2.md`, and the WebGL2 profile of
`spec/0130-rendering-backend-contract.md`.

The WebGL2 backend has built-in shaders and a host override. Preserve its
position, normal, weight, color and bone inputs, non-indexed geometry, finite
value validation and offscreen PNG capture. SPEC-0590 stores matrices in the
RGBA32F `uBoneTexture` table with Uint16 bone indices and device-bounded
`maxBones`, independent of vertex uniform-vector limits.

SPEC-0930 enables the built-in Phong base-color profile when `images` is
supplied. Preserve unit 0 for bones and share unit 1 image handles across
parts, captures and redraws. Custom shader overrides retain their original ABI.

SPEC-0980 and SPEC-0990 enable `materialPreview: true` with or without
named images. Preserve the synchronous default and the images-only Phong
profile. Custom GLSL excludes preview and images. Automatic raster views
and the playground use studio lighting for ordinary surfaces. Check both
raster paths with mixed materials and retain texture sampling on fallback.

SPEC-1050 adds optional contact and PCSS passes via `shadows` on built-in
raster profiles. Keep the generic `features` admission rules. Share shadow
maps across parts, preview and capture. Use unit 4 for contact, and units
4–7 for the PCSS cubes. Invalidate on geometry, pose, relevant light
changes or context loss. Run the native
shadow tests with `MODELER_WEBGPU_BROWSER=1` when changing the passes.

## Principles

- The renderer consumes `GeometryBuffers` and `RenderFrame`; it does not know
  the DSL or evaluate IR.
- Target **WebGL2** (`webgl2` context). No WebGL1 fallback in v1.
- Behaviour lives behind the shared backend interface; WebGPU raster is
  implemented separately under SPEC-0140. Retained animation belongs above
  both backends and uses their existing bone ABI (SPEC-0160).
- Shaders are plain host GLSL ES 3.00 strings with the fixed WebGL2 ABI. DSL
  shader blocks remain deferred; never reinterpret another backend's language.
- Expose described raster capabilities under SPEC-0130; unsupported explicit
  modes, features, and shader languages reject `RND-E006` before device creation.

## Resource lifecycle

- Every GL object (buffer, VAO, program, texture, framebuffer) has a single
  owner and an explicit `dispose()`. No leaks on recompile or `dispose()`.
- Release/forget invalidated handles during `webglcontextlost`; never delete
  old-generation handles against the restored context. Recreate resources from
  accepted geometry/frame/size snapshots on `webglcontextrestored`.
- Validate shader compilation/linking; throw typed errors including the GL log.

## Correctness

- Use `vertexAttribIPointer`/integer types where indices are integers (bone id).
- SPEC-0590 requires zeroes for omitted raster slots, including after palette
  shrink. Capture and recovery preserve snapshots.
- Apply DPR once; resize is idempotent and rejects unsupported targets atomically.
- Validate shared layouts/finite inputs before acceptance; preserve accepted
  values through caller mutation, rejection, capture, and context recovery.
- All GL calls are guarded when the context is lost.

## Tests

- Unit-test math/uniform packing without a GPU.
- Use the Playwright harness under SPEC-0270 for browser evidence. Report
  optional gates separately and preserve required adapter checks.
- Titles tagged `[RND-RNNN]`.

## Checklist

- [ ] Backend interface documented in spec.
- [ ] dispose() path tested (no leaked objects).
- [ ] Shader/context-loss error paths covered.

## HDR panoramas

SPEC-1000 uses environmentMap instead of studio lighting. Match SPEC-0650
mapped frame validation, lighting and capture. Units 2 and 3 hold the
panorama and stacked roughness levels. Share one lighting set across parts.
Check WebGL2 and WebGPU pixel output with and without images, empty sky,
context restoration, and playground automatic fallback.

SPEC-1080. The optional surfaceShader function runs on studio materials with
native textures, camera and shadow bindings. Keep the full raw shader
contract separate. Verify mixed legacy draws, context restore and capture.
Run scripts/surface-browser.mjs for WebGL2 and WebGPU pixel checks.

SPEC-1090. Native planarReflection, postShader and auxiliaryImages are opt-in
on both backends. Preserve top-left UV, reflected camera and winding, clipped
geometry, color mips, depth and time across multipart rendering and capture.
WebGL2 units 8, 9–12 and 13–14 serve the mirror, data maps and post inputs.
Run scripts/effects-browser.mjs for native reflection and post pixels.
