---
id: SPEC-0060
title: WebGL2 Renderer
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-29
---

# SPEC-0060 — WebGL2 Renderer

## Summary

SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

SPEC-1080 — Allow an opt-in studio fragment hook with native texture and shadow bindings.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0980 amendment supersedes conflicting defaults below. Opt into untextured material approximation with materialPreview. Omission retains the original contract.

SPEC-0930 enables Phong base-color images through the built-in shaders.
The original WebGL2 contract applies when callers omit `images`.

Defines the WebGL2 rendering backend: context creation, programs, buffers, the
bone matrix stack, drawing, sizing, resource disposal, and context-loss handling.

[SPEC-0130](0130-rendering-backend-contract.md) defines the shared backend
contract; this spec defines its concrete WebGL2 raster profile. Existing
RND-R001–RND-R010 requirements and the GLSL ABI remain in force.

## Motivation

Legacy targets WebGL1 with raw GL calls and manual resource management. We target
WebGL2 behind a backend interface so a WebGPU backend can be added later.

## Goals and Non-goals

**Goals**

- Correct, leak-free WebGL2 rendering of `GeometryBuffers`.
- Clear shader/context errors and deterministic bone packing.
- A backend interface independent of the language and evaluator.

**Non-goals**

- WebGL1 fallback and WebGPU (future).
- Scene evaluation or geometry construction.

## Terminology

| Term | Meaning |
| --- | --- |
| Backend | Object implementing the render interface. |
| Program | Linked vertex+fragment shader pair. |
| Bone | A model-view matrix in a capped stack. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

- **RND-R001** (MUST) The backend MUST request a `webgl2` context and MUST report
  shader compile/link failures with the GL log and a coded error.
- **RND-R002** (MUST) Every GL resource MUST have a single owner and a
  `dispose()` path; destroying/recompiling MUST NOT leak buffers, programs, VAOs,
  or textures.
- **RND-R003** (MUST) Bone indices MUST be uploaded as integers (`uint16`) and
  the bone stack MUST be capped at the v1 limit of 32 bones, with overflow
  reported as `RND-E004` (ADR-0006).
- **RND-R004** (MUST) Context loss MUST be handled without throwing; resources
  MUST be recreated or the backend MUST report an unavailable state.
- **RND-R005** (MUST) Canvas sizing MUST account for `devicePixelRatio` and
  resize idempotently.
- **RND-R006** (SHOULD) The backend SHOULD be swappable behind an interface
  without changes to evaluator or geometry code.
- **RND-R007** (MUST) The backend MUST provide built-in default vertex and
  fragment shaders and MUST allow a host GLSL override via
  `WebGL2BackendOptions.shaders` (forwarded from `ModelerOptions.shaders` by the
  public API in `spec/0100`); DSL shader blocks are deferred with `PRE`
  (ADR-0006). The default fragment shader MUST keep legacy alpha behaviour by
  writing coverage alpha `1.0 + vColor.a` (fixed-point framebuffers clamp it to
  `[0, 1]`), so ordinary geometry with an unscaled root frame (`color.a = 0`)
  is opaque and visible rather than fully transparent.
- **RND-R008** (MUST) In v1, the backend MUST render non-indexed geometry
  buffers only; indexed and instanced rendering are deferred (ADR-0006).
- **RND-R009** (MUST) The backend MUST target WebGL2 only and MUST NOT fall back
  to WebGL1 (ADR-0006).
- **RND-R010** (MUST) The backend MUST expose `capturePixels(width, height)`:
  render the last frame into an offscreen framebuffer at the requested size, read
  RGBA pixels back, return them in top-down row order, and restore the previous
  framebuffer binding and viewport. Capture MUST be independent of the visible
  canvas size (ADR-0006, `spec/0090` `EXP-R006`).

## Grammar and Interface

Custom shaders may also consume optional uniform float uTime for playback seconds. See SPEC-0950.

```ts
import type { GeometryBuffers } from '../geometry/index.js';

export const BONE_CAP = 32;
export const MAX_LIGHTS = 4;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export interface RenderLight {
  /** World-space light position. */
  readonly position: readonly [number, number, number];
  /** Linear RGB light colour. */
  readonly color: readonly [number, number, number];
}

export interface RenderFrame {
  /** Column-major projection/view-projection matrix, exactly 16 floats. */
  readonly viewProjection: Float32Array;
  /** Bone matrices in skinning order; at most BONE_CAP column-major mat4s. */
  readonly bones?: readonly Float32Array[];
  /** Camera position in world space; defaults to `[0, 0, 0]`. */
  readonly cameraPosition?: readonly [number, number, number];
  /** Lights; at most MAX_LIGHTS. Omitted means no lights. */
  readonly lights?: readonly RenderLight[];
}

export interface WebGL2BackendOptions extends BackendOptions {
  readonly images?: TextureImages;
  readonly shaders?: ShaderSources;
  readonly shaderLanguage?: 'glsl-es-300';
}

export class RenderError extends Error {
  readonly code: string;
  readonly log: string | undefined;
}

export interface RenderBackend {
  getCapabilities?(): BackendCapabilities;
  resize(width: number, height: number, dpr: number): void;
  upload(buffers: GeometryBuffers): void;
  render(frame: RenderFrame): void;
  /** False after context loss or disposal, true while rendering is possible. */
  isAvailable(): boolean;
  /**
   * Render the last frame offscreen and return top-down RGBA bytes.
   * Structurally implements `PngCaptureSource` (`spec/0090`).
   */
  capturePixels(width: number, height: number): Promise<Uint8Array>;
  dispose(): void;
}

export const DEFAULT_SHADERS: ShaderSources;

export function createWebGL2Backend(
  canvas: HTMLCanvasElement,
  options?: WebGL2BackendOptions,
): DescribedRenderBackend;
```

Fixed shader contract:

- Attributes: `aPosition` (`vec4`), `aNormal` (`vec3`), `aWeight` (`vec4`),
  `aColor` (`vec4`), bone index `aBone` (integer `uint16`).
- Uniforms: `uPMatrix` (`mat4`), `uBoneMatrix[32]` (`mat4`), `uCameraPos`
  (`vec3`), `uLightPosition[4]` (`vec3`), `uLightColor[4]` (`vec3`), and
  `uLightCount` (`int`). Host overrides MUST declare and use the same
  attributes/uniforms.
- The default program implements Phong shading plus weight-driven hue rotation.
  Its fragment alpha is `1.0 + vColor.a`, so geometry is opaque unless the host
  deliberately subtracts alpha through the `A` transform. The RGB ambient term
  (`base * 0.15`) keeps unlit geometry visible when no lights are supplied.

## Semantics

SPEC-1310 supersedes SPEC-0060 scalar bone binding and one draw per run
and SPEC-1120 RND-R221 within-run-only coalescing solely for eligible
WebGL2 palette submission. Bind a two-component unsigned short attribute
with stride four and offset zero. Preserve the visibility hierarchy,
within-run coalescing and split budget before final adjacent range merging.

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

- Shared options/types are exported through `./render` as in `SPEC-0130`.
  Default and sole supported mode is `raster`; supported/enabled feature sets
  are empty. Explicit other modes/features/shader languages throw `RND-E006`
  before acquiring a context. Omitted features mean none; duplicate feature
  requests have set semantics. Shader language is `glsl-es-300`, retaining the
  fixed ABI above. Malformed options (non-object, non-string mode/language,
  non-array features, non-string feature entries, non-string shader sources)
  throw `RND-E008`. Capability queries are side-effect-free and return isolated
  metadata, including after loss/disposal. Shader sources are snapshotted at
  construction so recovery uses the same settings.
- Shared input validation precedes state replacement. Geometry uses exactly
  the finite typed attribute layouts in `SPEC-0130`; position W must be 1.
  Frame view-projection is a finite Float32Array mat4; optional camera and
  consumed light position/color tuples contain exactly three finite numbers.
  Only the first four lights are consumed, validated, and snapshotted. Bones
  retain `RND-E004` for index/count/mat4 shape; non-finite matrices are
  `RND-E008`. Accepted geometry and frames are value snapshots. Rejected
  submissions preserve them, including through context restoration.
- Resize rounds each positive finite CSS dimension times DPR once. A target
  rounding to zero is ignored. Overflow, unsafe dimensions, device limits
  (`MAX_VIEWPORT_DIMS` and `MAX_RENDERBUFFER_SIZE`), or allocation/submission
  failure throw `RND-E008` without committing a new accepted size. Prior size
  and viewport are restored on failure; context loss still follows the shared
  unavailable/recovery rules. Before any resize the canvas backing size is
  authoritative. Recovery restores accepted size, geometry, and frame before
  reporting availability. No automatic visible draw is required on recovery.
- Raster capture uses a finite render/readback with no sampling history or
  refinement. Background is opaque black. It preserves Phong/hue shading and
  coverage alpha; no tone mapping is added. Normal transformation normalizes
  nonzero vectors and leaves zero vectors zero. Capture rejects dimensions
  above `0x7fffffff`, device limits, allocation/readback GL errors, or loss/
  disposal with `RND-E005`, releasing partial resources. Impossible dimensions
  are rejected before allocating GL objects. A capture snapshots the accepted
  frame/geometry/settings at invocation and never rolls back a newer resize.

- `createWebGL2Backend` requests exactly one context via
  `canvas.getContext('webgl2')`. A null context is `RND-E001`; there is no
  WebGL1/`experimental-webgl` fallback.
- Programs are linked at construction. Shader compile/link failure is
  `RND-E002` and carries the GL info log. Missing contract attributes or
  uniforms are `RND-E003`. Any resources created before a construction error are
  deleted before the error is thrown.
- `upload(buffers)` replaces the current drawable buffers and records the vertex
  count as `buffers.positions.length / 4`. Buffer contents are uploaded as
  `STATIC_DRAW`. Re-uploading replaces data without creating new GL objects.
  Every bone index in `buffers.bones` MUST be `< BONE_CAP`; otherwise
  `RND-E004` is thrown and the previously uploaded geometry is not replaced.
- `render(frame)` clears colour and depth, binds the program and VAO, uploads
  `frame.viewProjection`, a contiguous `mat4[32]` bone uniform (zero matrices for
  unused entries), `frame.cameraPosition` (default `[0, 0, 0]`), and the light
  set, then subject to SPEC-1120 frustum culling, in the default profile issues one non-indexed `drawArrays(TRIANGLES, 0, vertexCount)`. The same SPEC-1120 exception applies to the SPEC-0930 image profile, which otherwise issues one ordered drawArrays call per run.
  With no uploaded vertices it performs no GL work at all (no clear, bind,
  uniform, or draw call). Lights beyond `MAX_LIGHTS` are ignored.
- A frame with more than `BONE_CAP` bones, or a bone matrix that is not exactly
  16 floats, is `RND-E004`. Bone-frame validation happens even when no geometry
  has been uploaded. Unused bone slots are uploaded as zero matrices; callers
  supply real matrices for referenced indices.
- Bone indices are bound with `vertexAttribIPointer(location, 1, UNSIGNED_SHORT,
  0, 0)` (integer attribute), never converted to float.
- Drawing order follows the command stream and geometry buffers.
- The 32-bone cap is chosen for the WebGL2/ES 3.0 minimum of 256 vertex uniform
  vectors: 32 matrices use 128 vectors, leaving room for camera and lights
  (ADR-0006). Larger skeletons would require a uniform buffer or texture skinning.
- Geometry is non-indexed in v1; indexed and instanced draws are deferred. The
  backend creates no element array buffer and never calls `drawElements`.
- `resize(width, height, dpr)` treats `width`/`height` as CSS pixels and sets the
  canvas backing store to `round(width · dpr)` by `round(height · dpr)`, then
  sets the GL viewport to that backing size. Repeating an identical resize is a
  no-op (no cumulative scaling). Non-positive or non-finite inputs are ignored.
- Device-pixel ratio is applied once per resize; no cumulative scaling.
- Context loss sets the backend unavailable, prevents the default loss action,
  and makes `render`/`upload`/`resize` no-ops without throwing. Context restore
  makes it available again and recreates the program, VAO, and buffers (and
  re-uploads the last geometry). Handles invalidated by loss are released or
  forgotten during loss, never deleted against the restored context; WebGL
  rejects handles from the prior context generation.
- `dispose()` deletes every GL object owned by the backend, removes context
  listeners, and is idempotent. After disposal `isAvailable()` is false and the
  submission methods (`upload`, `render`, `resize`) are no-ops; capture rejects
  `RND-E005` and capability metadata remains readable.
- `render(frame)` stores a deep snapshot of the frame it drew (view-projection,
  bones, camera, lights), so later caller mutation cannot change a subsequent
  capture.
- `capturePixels(width, height)` requires positive integer dimensions; otherwise
  it rejects with `RND-E005`. It saves the current framebuffer binding and
  viewport, creates a colour/depth renderbuffer and framebuffer at exactly
  `width × height`, clears and re-renders the last `render(frame)` frame (if any)
  with the current uploaded geometry, reads RGBA/UNSIGNED_BYTE pixels, flips the
  rows into top-down order, and returns them. In a `finally` path it deletes the
  offscreen resources, rebinds the visible target, and restores the saved
  viewport unless a newer accepted resize requires its current viewport.
  Geometry and frame values come from the invocation-time accepted snapshot;
  completion must not roll back newer submissions. It rejects with `RND-E005` when the backend
  is unavailable, an offscreen resource cannot be created, or the framebuffer is
  incomplete. It never depends on the visible canvas dimensions.
- The backend targets WebGL2 only; there is no WebGL1 fallback.

## IR Mapping

Consumes `GeometryBuffers` and render uniforms; produces pixels. Emits no IR.

## Errors and Edge Cases

- Context creation failure → `RND-E001`.
- Shader compile/link failure → `RND-E002` with log.
- Missing contract attributes/uniforms, or failure to create a GL program/VAO/
  buffer, → `RND-E003`.
- Bone index out of range or more than 32 bone matrices → `RND-E004`.
- Invalid capture dimensions, unavailable backend during capture, offscreen
  resource-creation failure, or an incomplete framebuffer → `RND-E005`.
- A lost context never throws from `resize`, `upload`, `render`, or `dispose`.
- An empty geometry upload yields zero vertices and therefore no draw call.

## Acceptance Criteria

```gherkin
Given a backend with uploaded buffers
When dispose runs
Then no GL resources remain allocated

Given a scene exceeding the bone cap
When it is rendered
Then a deterministic RND-E004 is reported

Given a lost WebGL2 context
When render is called
Then it returns without throwing and the backend reports unavailable

Given a canvas with a device pixel ratio of 2
When resize(300, 150, 2) is called twice
Then the backing store stays 600 by 300 and scaling is not cumulative

Given a host shader override that declares the fixed contract
When the backend is created
Then the override sources are used verbatim instead of the defaults

Given the default fragment shader and geometry whose root frame has color.a 0
When it renders
Then covered pixels are opaque (alpha 1.0 + vColor.a clamped) and not
transparent

Given fully visible uploaded non-indexed geometry without the image profile
When render runs
Then exactly one drawArrays(TRIANGLES) call occurs and no drawElements call

Given a canvas that only exposes a webgl context
When createWebGL2Backend runs
Then it throws RND-E001 without attempting a WebGL1 fallback

Given a disposed backend
When render, upload, or resize is called
Then isAvailable is false and no GL work occurs

Given a backend sized to a visible canvas and uploaded geometry
When capturePixels(640, 480) runs
Then it renders and reads back at 640 by 480, returns top-down RGBA rows,
and restores the prior framebuffer binding and viewport
```

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R001 | `test/conformance/render/context.test.ts` — `[RND-R001] ...` |
| RND-R002 | `test/conformance/render/dispose.test.ts` — `[RND-R002] ...` |
| RND-R003 | `test/conformance/render/bones.test.ts` — `[RND-R003] ...` |
| RND-R004 | `test/conformance/render/context-loss.test.ts` — `[RND-R004] ...` |
| RND-R005 | `test/conformance/render/sizing.test.ts` — `[RND-R005] ...` |
| RND-R006 | `test/conformance/render/backend-interface.test.ts` — `[RND-R006] ...` |
| RND-R007 | `test/conformance/render/shaders.test.ts` — `[RND-R007] ...` |
| RND-R008 | `test/conformance/render/non-indexed.test.ts` — `[RND-R008] ...` |
| RND-R009 | `test/conformance/render/webgl2-only.test.ts` — `[RND-R009] ...` |
| RND-R010 | `test/conformance/render/capture.test.ts` — `[RND-R010] ...` |

The renderer tests run against a deterministic fake `WebGL2RenderingContext`
that models the GL call contract (creation/deletion accounting, context-loss
events, uniform and draw calls). A separate real-WebGL2 browser runner exercises canonical
orientation, occlusion, color/alpha transport, capture isolation, and context
recovery. It reports an explicit skip if unavailable; a passing run is required
for the shared raster profile to be Verified (RND-R026).

## Parity Notes

Legacy declares `uBoneMatrix[60]` but only allocates/uploads 32 matrices
(`MAX_BONES = 32`); v1 fixes the cap at 32 for consistency and safe WebGL2
minimums. Legacy is WebGL1; v1 is WebGL2-only. Legacy shaders use
`aVertexPosition`/`aVertexNormal`/`aVertexWeight`/`aVertexQuat`/`aVertexBone`
with a floating bone attribute and a single fixed light; v1 intentionally uses
named `aPosition`/`aNormal`/`aWeight`/`aColor`/`aBone`, a `uint16` integer bone
attribute, and a four-light uniform set (ADR-0006). All are intentional. The
default fragment shader preserves legacy coverage alpha (`1.0 + color.a`) so an
unscaled root frame remains visible; this is intentional parity, not a
divergence.

## Open Questions

- When to adopt a uniform buffer or texture skinning for larger skeletons.
- Whether instancing is ever needed for repeated drawables.

## Changelog

- 2026-12-29 — Document the SPEC-1310 packed studio submission exception.

- 2026-12-26 — SPEC-1120 permits skipping offscreen ranges in built-in draws while preserving triangle and material order.

- 2026-12-25 — SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

- 2026-12-25 — SPEC-1080 — Allow an opt-in studio fragment hook with native texture and shadow bindings.

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — SPEC-0980. Opt into untextured material approximation with materialPreview. Omission retains the original contract.

- 2026-12-21 — Clarified the additive shader contract in SPEC-0950.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-11-18 — Implemented and Verified for the WebGL2 raster profile after
  independent conformance-reviewer PASS. Full `npm run check`: 649 CPU tests
  pass; the opt-in real-WebGL2 test passes separately (650 total), with 224
  requirements / 218 covered and six superseded. Real Chromium/ANGLE SwiftShader
  verifies orientation, depth, winding, normals, lights, nonzero weights,
  straight RGBA including fractional alpha, matrix conventions, isolated
  capture, empty geometry, and context loss/recovery. All nine webapp browser
  tests and existing canvas/PNG smoke scenarios pass. Effects, WebGPU, and
  progressive accumulation are not implemented by this raster profile.

- 2026-11-18 — Clarified RND-R002/RND-R004 recovery ownership after real-WebGL2
  evidence: stale handles must not be deleted against a restored context.
  Self-reviewed under ADR-0009; accepted geometry/frame/size remain retained.

- 2026-11-18 — Approved for WebGL2 adoption under ADR-0009 following independent
  spec-reviewer PASS and self-review of structure, stable IDs, interfaces,
  deterministic semantics, acceptance criteria, traceability, and parity.
  The owner requested adapting WebGL2; scope is the raster contract and its
  tagged suite, with effects and other technologies deferred.

- 2026-11-18 — WebGL2 adoption of SPEC-0130: described raster capabilities,
  explicit mode/feature/GLSL language options, atomic validation and sizing,
  accepted-value recovery/capture snapshots, and real-WebGL2 conformance plan.
  Capture size bounds now reject impossible allocations before creating GL
  objects; allocation-failure cleanup remains independently tested.

- 2026-11-18 — Linked the Draft shared backend contract (`SPEC-0130`) and
  clarified this spec's continuing WebGL2 implementation scope. No requirement,
  GLSL ABI, test obligation, or runtime behavior was changed.

- 2026-11-15 — Fixed blank real-WebGL2 output: `RND-R007` now requires the
  default fragment shader to write legacy coverage alpha `1.0 + vColor.a`
  (clamped), so an unscaled root frame (`color.a = 0`) renders opaque instead of
  fully transparent. Added a matching shader-source test and acceptance
  criterion; verified in headless Chromium/SwiftShader via `exportPNG`.
- 2026-11-15 — Clarified `RND-R010`: `render(frame)` stores a deep snapshot
  (view-projection, bones, camera, lights) so later caller mutation cannot
  change a capture; added matching deep-snapshot test assertions.
- 2026-11-15 — Added `RND-R010` / `capturePixels` for `EXP-R006`: the backend
  owns the offscreen framebuffer, readPixels, row flip, and state restore; added
  `RND-E005`. This makes `spec/0090` PNG capture fully testable without a browser
  (UNIT fake GL) while keeping the visible viewport untouched.
- 2026-11-15 — Verified: independent conformance review returned PASS after the
  hardening fixes. `npm run check` passes with 204 tests / 61 files; RND-R001–
  RND-R009 are covered by 41 tagged render tests with no orphan tags, and the
  remaining findings are non-blocking fake-context test-strength notes.
- 2026-11-15 — Conformance hardening: clarified the host override type
  (`WebGL2BackendOptions.shaders`, forwarded by the API), assigned `RND-E003`
  to GL resource-creation failures, documented light truncation and bone
  validation ordering, expanded acceptance criteria for RND-R007/R008/R009 and
  disposal, and recorded the intentional legacy shader-contract divergences.
- 2026-11-15 — Implemented: `src/render/` provides the WebGL2 backend with
  default/override shaders, contract location validation, non-indexed VAO draws,
  contiguous `mat4[32]` bone uniforms, uint16 integer bone attributes, idempotent
  device-pixel-ratio sizing, context-loss/restore handling, and idempotent
  disposal. 31 tagged tests across `test/conformance/render/` cover
  RND-R001–RND-R009; `npm run check` passes. Tests were later strengthened to 41
tagged cases covering partial-construction cleanup, context-restore state and
re-upload, inert lost-context calls, contract cleanup, uniform values, and bone
validation without geometry.
- 2026-11-15 — Approved (ADR-0009 self-review): resolved the interface gaps that
  blocked testability. Defined `RenderFrame` (`viewProjection`, optional bones,
  camera position, up to four lights), exported `DEFAULT_SHADERS`, added
  `RenderError` with codes and optional GL log, and added `isAvailable()` for
  context-loss observability. Fixed shader attribute/uniform names and the
  light-uniform layout (`uLightPosition[4]`, `uLightColor[4]`, `uLightCount`),
  specified upload/dispose/resize/context-loss semantics, and added acceptance
  criteria for context loss, disposal, bone overflow, and idempotent sizing.
- 2026-11-15 — Encoded ADR-0006: built-in shaders with host override, 32-bone cap
  with WebGL2 rationale, non-indexed draws, WebGL2-only.
- 2026-11-15 — Created.


### Native color tint amendment (2026-11-29)

Approved SPEC0320 supersedes built-in u-driven hue and wrapper H lighting-switch
interpretation. H/L use native hue turns/signed HSL lightness after attribute
interpolation; zero is identity, u/v do not tint, and explicit material baseColor/
emission remain unchanged. This intentionally changes native legacy appearance;
no public API/geometry/IR or custom shader ABI change. Lighting contracts remain
separate. Changelog:2026-11-29 — Added owner-authorized SPEC0320 cross-reference.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.
