---
id: SPEC-0140
title: WebGPU Raster Renderer
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-26
---

# SPEC-0140 — WebGPU Raster Renderer

## Summary

SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

SPEC-1080 — Allow an opt-in studio WGSL fragment hook.

SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0980 amendment supersedes conflicting defaults below. The built-in no-map pipeline accepts untextured surface-v1 materials. Custom WGSL and unassigned Phong output are unchanged.

SPEC-0650 adds an explicit environmentMap option selecting a separate built-in
material/IBL profile. The no-map profile and custom WGSL ABI below are unchanged.

An explicit asynchronous WebGPU raster factory implementing SPEC-0130 through
`./render`, retaining the default WebGL2 API and CPU scene pipeline.

## Motivation

Provide a second backend and the foundation for later GPU effects.

## Goals and Non-goals

Goals: ready asynchronous initialization, built-in WGSL raster shading, capture,
shared data validation and lifecycle. Non-goals: automatic selection, ray tracing,
shadows, AO, progressive refinement, device recovery and webapp backend UI.

## Terminology

Device: exclusively owned GPUDevice. Target: single-sample color output,
depth texture and, at four samples, a multisampled color attachment.

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

- **RND-R027** (MUST) `createWebGPUBackend` MUST asynchronously prepare a described
  raster backend or reject RND-E007, releasing partial owned resources. Imports
  MUST NOT acquire a device. Unsupported mode/feature/language is RND-E006 before
  acquisition; malformed options are RND-E008. No fallback is allowed.
- **RND-R028** (MUST) WebGPU MUST consume canonical geometry and frames under
  RND-R011–RND-R019, validating and snapshotting accepted values, converting clip
  depth from [-w,w] to [0,w] internally, retaining winding, integer bones,
  zero unused matrices, and first-four-light semantics.
- **RND-R029** (MUST) The built-in WGSL pipeline MUST provide the WebGL2 profile's
  Phong/hue shading, two-sided normals and clamp(1+color.a) alpha, with opaque
  black background, no additional display transform and non-indexed triangles.
  Custom WGSL MUST use the fixed binding and vertex ABI below; compilation or
  pipeline validation rejects RND-E002 with diagnostics.
- **RND-R030** (MUST) Resize MUST implement RND-R017 atomically with owned target
  textures, checking device limits before mutation. Identical targets reuse
  resources; initial target size is the canvas backing size (zero uses a 1-pixel
  internal allocation without changing the canvas).
- **RND-R031** (MUST) Capture MUST implement RND-R021/RND-R023, snapshotting and
  submitting before its first await; removing 256-byte row padding from mapped
  RGBA8 readback. Concurrent upload/render/resize MUST NOT change its result or
  visible target. Loss/disposal during mapping rejects RND-E005 and cleans up.
- **RND-R032** (MUST) Loss or uncaptured device error MUST make the backend
  unavailable, without automatic replacement. Dispose MUST release buffers,
  textures, canvas configuration and the owned device idempotently; unavailable
  submissions are no-ops before validation. Capability queries remain readable.
- **RND-R033** (MUST) The backend MUST pass tagged shared behavior tests and
  real WebGPU pixel tests for orientation, depth, normals, weights, alpha,
  capture isolation and ready injection. Browser absence is an explicit skip,
  and MUST NOT establish Verified visual conformance.
- **RND-R189** (MUST) WebGPU raster preview and capture MUST use four-sample
  multisample antialiasing (MSAA) by default and honor an explicit sampleCount
  of 1 or 4 for all raster profiles.

## Grammar and Interface

The final count vec4 may equivalently be declared as count: vec3<f32> followed by time: f32 for playback seconds. See SPEC-0950.

```ts
interface WebGPUBackendOptions extends BackendOptions {
  readonly sampleCount?: 1 | 4;
  readonly shaderLanguage?: 'wgsl';
  readonly shader?: string;
}
function createWebGPUBackend(canvas: HTMLCanvasElement,
  options?: WebGPUBackendOptions): Promise<DescribedRenderBackend>;
const DEFAULT_WEBGPU_SHADER: string;
```

Exports live in `./render`; no new package path or root ModelerOptions fields.
Capabilities: version 1, technology webgpu, mode raster, empty supported/enabled
feature sets. WGSL module entry points `vs` and `fs`. Vertex slots 0–4:
float32x4 positions, float32x3 normals, float32x4 colors, float32x4 weights,
uint32 bone (internally widened from shared uint16). Group 0 binding 0 uniform:
mat4 projection, array<mat4,32> bones, vec4 camera, array<vec4,4> light positions,
array<vec4,4> light colors, vec4 light count (x). Total 2272 bytes. Uniform projection remains canonical; vertex entry point
(including a custom `vs`) converts `clip.z = (clip.z + clip.w) * 0.5`.

```wgsl
struct State {
  projection: mat4x4<f32>, bones: array<mat4x4<f32>,32>, camera: vec4<f32>,
  lightPositions: array<vec4<f32>,4>, lightColors: array<vec4<f32>,4>,
  count: vec4<f32>,
}
@group(0) @binding(0) var<uniform> state: State;
// @location(0) position: vec4<f32>, (1) normal: vec3<f32>,
// (2) color: vec4<f32>, (3) weight: vec4<f32>, (4) bone: u32.
// fs returns @location(0) vec4<f32> (straight RGBA).
```

## Semantics

Snapshot sampleCount before adapter acquisition. Omission or undefined selects
4. Reject any other value besides numeric 1 and 4 with RND-E008 before acquisition.
Keep the canvas size and capture dimensions unchanged. The scene pipeline,
custom WGSL, texture and environment profiles (including the background pass)
use the selected sample count for both color and depth. All geometry parts
share color and depth, with a single initial clear. At 4×, resolve the complete
scene once to a single-sample rgba8unorm texture. At 1×, draw directly to that
texture without allocating multisample attachments. Use that single-sample
result for both the existing premultiplied presentation pass and straight
RGBA capture. Apply RND-R030–032 allocation, rollback and disposal rules to
all attachments. No change to WebGL2, path tracing, shader interfaces or
capability flags.

GPU bindings, error scopes and readback follow the
[WebGPU standard](https://www.w3.org/TR/webgpu/).

Request navigator.gpu adapter/device; own the device exclusively. Configure canvas
rgba8unorm with premultiplied presentation, while capture returns straight RGBA.
Render straight RGBA offscreen, then present using a texture-load fullscreen
pass that multiplies RGB by alpha for the premultiplied canvas. Custom shaders
also return straight RGBA. Use rgba8unorm offscreen and depth24plus depth targets, depth compare less-equal,
CCW front faces, no face culling or blending. SPEC-1120 permits conservative frustum rejection before drawing. Preview and capture use the same geometry pipeline; presentation adds the premultiplying pass.
Asynchronous GPU validation cannot be synchronously thrown from submissions:
validate host inputs/limits synchronously, and treat uncaptured GPU validation or
OOM as device unavailability; initialization and capture additionally await error
scopes. Keep accepted CPU state when device becomes unavailable. Recovery requires
an explicitly created replacement backend on a compatible canvas. No scene time
advance. Raster captures use one finite pass, not progressive samples.

## IR Mapping

No IR changes. Shared GeometryBuffers/RenderFrame in, pixels out; CPU STL unchanged.

## Errors and Edge Cases

RND-E004 bones, RND-E005 capture, RND-E006 unsupported selection/language,
RND-E007 initialization, RND-E008 malformed data/resize, RND-E002 WGSL/pipeline
validation. Validation errors during async device operations follow Semantics.

## Acceptance Criteria

```gherkin
Given supported WebGPU and a valid canvas
When the factory resolves
Then the backend is ready for synchronous modeler injection

Given canonical overlapping green and red triangles
When a top-down capture is read
Then the near green triangle occludes red with the canonical orientation

Given an outstanding capture
When geometry, frame and size are replaced or the backend is disposed
Then the capture retains its starting pixels or rejects RND-E005 on disposal

Given a solid triangle with a diagonal edge against black
When captured at the same size with the default and with sampleCount 1
Then the default shows partial edge coverage and 1 shows binary coverage
And fully covered interior pixels agree
```

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R027 | `test/conformance/webgpu/backend.test.ts` — initialization/options failures |
| RND-R028 | `test/conformance/webgpu/backend.test.ts` — snapshots/validation/bones |
| RND-R029 | `test/conformance/webgpu/browser.test.ts` — actual raster pixels/WGSL |
| RND-R030 | `test/conformance/webgpu/backend.test.ts` — atomic sizing/limits |
| RND-R031 | `test/conformance/webgpu/backend.test.ts` — padded asynchronous capture |
| RND-R032 | `test/conformance/webgpu/backend.test.ts` — loss/disposal/error lifecycle |
| RND-R033 | `test/conformance/webgpu/browser.test.ts` — real API conformance |
| RND-R189 | `test/conformance/webgpu/backend.test.ts` — default and explicit counts, validation, final resolve, environment, parts and cleanup. `test/conformance/webgpu/browser.test.ts` — real edge coverage at 4× and 1× |

Implement tagged failing tests, shared host validators, WGSL/pipeline, lifecycle,
capture, then browser verification. Browser integration opt-in MODELER_WEBGPU_BROWSER=1.

Additional host integration evidence lives in the separate wrapper's
`../modeler-playground/test/browser.test.mjs`: `REQUIRE_WEBGPU=1 npm test` from webapp
requires actual WebGPU and checks sphere/ring/primitives preview/capture,
playback/seek, backend-independent STL, explicit selection/failure, and async
startup/source/parameter preservation. This wrapper UI remains outside the
library package and does not add library requirements.

## Parity Notes

WebGL2 remains the default. WebGPU is explicitly injected after awaiting creation.
Minor raster arithmetic differences allow 2 byte channel tolerance; no HDR/tone
mapping is added. Physical GPU performance is not implied by software GPU tests.

## Open Questions

Effects and progressive modes require separate specifications. No blocking questions.

## Changelog

- 2026-12-26 — Clarify that SPEC-1120 preserves double-sided rasterization.

- 2026-12-25 — SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

- 2026-12-25 — SPEC-1080 — Allow an opt-in studio WGSL fragment hook.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — SPEC-0980. The built-in no-map pipeline accepts untextured surface-v1 materials. Custom WGSL and unassigned Phong output are unchanged.

- 2026-12-21 — Verified RND-R189 after conformance review and the full library check. Native Chrome on NVIDIA measured 25 partially covered green edge pixels at 4× and zero at 1×. Single and multipart captures matched byte for byte.

- 2026-12-21 — Implemented RND-R189 with shared multisample attachments, single-sample opt-out and pixel tests. Aligned the browser fixture with the existing ambient floor and SPEC-0320 lightness channel.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. Resolve after all parts to keep depth and edge coverage consistent across profiles and captures.

- 2026-12-21 — Proposed 4× MSAA after the Cathedral preview showed four coverage samples on WebGL2 and one on WebGPU at the same resolution. Keep a single-sample setting for memory-sensitive hosts.

- 2026-12-21 — Clarified the additive shader contract in SPEC-0950.

- 2026-12-05 — SPEC0650 adds opt-in mapped material/background shading before
  implementation; RND-R029 legacy Phong/black output remains the no-map profile.

- 2026-11-18 — Added separate webapp integration evidence: 11 browser cases
  pass with WebGPU required; all 668 library tests still pass. Wrapper lifecycle
  and WGSL studio-lighting review PASS. No library semantics/API changes.

- 2026-11-18 — Implemented and Verified after independent conformance-reviewer
  PASS. Full check with both browser integrations: 668 tests / 186 files pass;
  231 requirements / 225 covered (six superseded); builds and all nine webapp
  browser tests pass. Real Chromium WebGPU on google/swiftshader verifies
  orientation, occlusion, lights/normals/winding/weights, canonical matrices,
  straight RGBA capture, premultiplied presentation, concurrent replacements,
  empty geometry, and invalid WGSL diagnostics. Physical GPU performance remains
  unmeasured. Backends separated into webgl2.ts/webgpu.ts per owner request.

- 2026-11-18 — Approved under ADR-0009 after independent spec-reviewer approval
  and self-review of interfaces, determinism, errors, acceptance and test mapping.
  Concrete backends live in webgl2.ts/webgpu.ts; index.ts is the export facade,
  per owner request.

- 2026-11-18 — Created for owner-requested WebGPU raster implementation.


### Native color tint amendment (2026-11-29)

Approved SPEC0320 supersedes built-in u-driven hue and wrapper H lighting-switch
interpretation. H/L use native hue turns/signed HSL lightness after attribute
interpolation; zero is identity, u/v do not tint, and explicit material baseColor/
emission remain unchanged. This intentionally changes native legacy appearance;
no public API/geometry/IR or custom shader ABI change. Lighting contracts remain
separate. Changelog:2026-11-29 — Added owner-authorized SPEC0320 cross-reference.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.

### Material base-color textures — 2026-12-05

SPEC0740 adds optional material texture/UV/sampler fields, WebGPU options.images
with copied RGBA8 TextureImage records, render snapshot/mip helpers and optional
BackendCapabilities.supportedMaterialTextures boolean. The opt-in images profile
uses mapped surface shading even without an environment, with the same limits.
Other backends reject textures. Assets supports PNG/JPEG and portable dependencies.
Existing non-opt-in behavior and material records remain unchanged. MATERIAL gains
texture STRING, uvscale numeric numeric, uvoffset numeric numeric, wrap STRING and
filter STRING. Empty texture clears inherited mapping. See0740 for exact semantics.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
- 2026-12-25 — SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.
