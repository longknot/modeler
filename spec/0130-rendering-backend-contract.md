---
id: SPEC-0130
title: Rendering Backend Contract
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-25
---

# SPEC-0130 — Rendering Backend Contract

## Summary

SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

SPEC-1080 — Extend raster options with surfaceShader while preserving raw overrides.

SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0980 amendment supersedes conflicting defaults below. Automatic selection belongs to the new async host factory and playground. Explicit factories never retry.

Under SPEC-0930 WebGL2 with `images` advertises `phong-basecolor` and
`supportedMaterialTextures`. Both raster image profiles accept textured
BALL triangles under SPEC-0940.

Defines the common boundary between model evaluation and rendering, independent
of graphics API and rendering technique. It preserves the existing six-method
`RenderBackend` interface and defines optional capability discovery for hosts,
plus a conformance contract for future described backends. The shipped WebGL2
implementation is adapted under `SPEC-0060`; WebGPU raster is defined by
`SPEC-0140`. Ray tracing and effects require their own approved specifications.

## Motivation

`SPEC-0060` anticipates a swappable backend, and `SPEC-0100` already supports
backend injection. However, shared semantics and WebGL2 details currently live
together: GLSL uniforms, GL context loss, and framebuffer readback are not a
portable interface for WebGPU or progressive rendering. A shared contract lets
implementations consume the same evaluated geometry and camera without moving
DSL evaluation, time, or STL export into graphics code.

## Goals and Non-goals

**Goals**

- Separate graphics technology from rendering mode and supported effects.
- Preserve existing injected backends and synchronous `createModeler`/`compile`.
- Specify data, submission, lifecycle, invalidation, and capture semantics.
- Define a shared, requirement-tagged conformance suite for future backends.

**Non-goals**

- Implementing or selecting WebGPU, hardware ray tracing, or a new shader ABI.
- Defining shadows, AO, materials, BVHs, or path-tracing algorithms.
- Adding `.mdg` directives, changing geometry generation, or changing STL bytes.
- Requiring all backends to support every rendering mode or effect.
- Automatic backend selection, fallback, or replacement after device loss.

## Terminology

| Term | Meaning |
| --- | --- |
| Technology | The graphics API: WebGL2, WebGPU, or a custom implementation. |
| Mode | The selected rendering technique, such as raster or path-traced rendering. |
| Feature | An optional effect or behavior supported within the selected mode. |
| Legacy backend | An injected backend exposing the existing six methods without capability metadata. |
| Described backend | A backend claiming this contract and exposing `getCapabilities()`. |
| Accepted state | The last successfully uploaded geometry and submitted frame/configuration. |
| Capture snapshot | The accepted state fixed at the start of a capture call. |
| Refinement | Improving an image at a fixed scene time, without advancing animation. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **RND-R011** (MUST) A backend MUST consume `GeometryBuffers` and
  `RenderFrame` through the interface below without parsing source, evaluating
  rules, changing scene time, or mutating caller-owned input arrays. Importing
  shared types MUST NOT acquire a graphics device or access DOM/graphics APIs.
- **RND-R012** (MUST) A described backend MUST return capability metadata
  describing its technology, selected mode, supported features in that mode,
  and enabled features. Enabled features MUST be a subset of supported features.
  Caller mutation of a returned descriptor MUST NOT change backend behavior.
  Capability discovery MUST NOT acquire devices or change accepted state.
- **RND-R013** (MUST) A conforming backend factory MUST honor an explicit
  supported mode/feature request or fail with `RND-E006`; it MUST NOT silently
  substitute a mode, drop a requested feature, or switch technology. Its own
  spec MUST define the default mode. Omitted `features` means no optional
  features enabled; feature requests are sets, so duplicates have no effect.
- **RND-R014** (MUST) A factory MUST return or resolve only after its backend
  can accept submissions. Asynchronous initialization MUST finish before the
  backend is injected into synchronous `createModeler`. Failed initialization
  MUST NOT return a partially initialized backend and MUST release partially
  acquired resources. Existing legacy injection
  and WebGL2 as the default without injection MUST remain supported.
- **RND-R015** (MUST) Geometry MUST retain the tuple layout and order defined
  below, including non-indexed triangle order, per-vertex color/weight/bone
  attributes, and the 32-bone limit. A successful upload replaces the accepted
  geometry. An invalid upload MUST preserve the previous accepted geometry.
  For material-free geometry, backends MUST consume complete consecutive triples
  as triangles and ignore any final one or two vertices for rendering, without
  changing the input. Explicit material tables require complete triples under
  SPEC-0200.
  Under SPEC-0210 an analytic-aware backend MAY replace declared fallback
  intervals with their native primitive exactly once; it MUST NOT render both
  representations. Raster backends retain all fallback triangles.
- **RND-R016** (MUST) Every backend MUST interpret the canonical frame and
  coordinate conventions below consistently. `render` MUST take a value
  snapshot of the frame, including bone matrices and lights; later caller
  mutation MUST NOT change capture or recovery. Bone violations are `RND-E004`
  and MUST be validated even with no uploaded geometry when available.
- **RND-R017** (MUST) `resize` MUST use CSS dimensions and DPR exactly once,
  with backing size `round(width*dpr)` by `round(height*dpr)`. Identical resizes
  MUST be idempotent. Non-finite/non-positive arguments, or dimensions rounding
  to zero, MUST leave accepted size unchanged. For otherwise valid arguments,
  overflow, unsafe integer backing dimensions, unsupported device dimensions,
  or synchronously observable target allocation failure MUST throw `RND-E008` while preserving accepted
  size and resources. A backend with no prior resize uses its factory surface's
  initial backing size.
- **RND-R018** (MUST) `upload`, `render`, and `resize` MUST remain synchronous
  submission methods. Returning from `render` means submission was accepted,
  not that GPU work or progressive refinement has finished. With no geometry,
  `render` MUST still remember a valid frame; any background rendering follows
  the backend/mode's documented behavior.
  Backend failure MUST NOT advance or rewrite evaluator/timeline state.
- **RND-R019** (MUST) Derived resources MUST be invalidated by changes to
  their inputs by value, not merely object identity. Geometry/BVH resources
  depend on geometry and relevant bone transforms; lighting resources depend
  on their geometry/light inputs; camera-dependent resources depend on camera
  and target size. Re-uploading the same object with changed values MUST be
  detected. Re-submitting identical values MUST NOT reset progressive
  accumulation. Geometry changes MUST NOT be hidden by camera-only reuse.
- **RND-R020** (MUST) Device/context loss and disposal MUST make
  `isAvailable()` false; after disposal it MUST remain false.
  Unavailable or disposed backends MUST make submission methods no-ops, reject
  capture with `RND-E005`, and MUST NOT silently construct a replacement
  technology. Recovery MAY restore the same backend or leave it unavailable;
  restoration MUST recover accepted geometry/frame/size before availability.
  `dispose` MUST be idempotent and release owned resources without throwing.
- **RND-R021** (MUST) `capturePixels` MUST use a capture snapshot and render
  into an offscreen target at the requested size. It MUST resolve to exactly
  `width*height*4` unpremultiplied RGBA8 bytes in top-down row order, independent
  of visible backing size/DPR and native GPU channel or row layouts. Concurrent
  submissions MUST NOT change an in-flight capture's snapshot. Completion or
  failure MUST preserve the visible target/viewport and subsequent rendering,
  without rolling back a newer accepted resize or frame.
- **RND-R022** (MUST) A mode enabling `progressive` MUST reset accumulated
  samples when any image input changes: geometry, bones, camera, lights,
  rendering settings, or target size. It MUST keep refinement separate from
  DSL time. Its own approved spec MUST define scheduling/cancellation and a
  fixed capture sample budget and seed. Capture MUST use those settings, not
  wall-clock duration or the number of previous preview frames. Raster modes
  complete a capture with their normal finite render passes.
- **RND-R023** (MUST) Shared failures MUST use the `RenderError` codes below.
  Invalid capture size, allocation, readback, loss, or disposal during capture
  MUST reject with `RND-E005`, without partial pixel results. `SPEC-0090` and
  `SPEC-0100` MUST retain their existing export-error wrapping and precedence.
- **RND-R024** (MUST) Shader source languages and binding ABIs MUST be defined
  by backend/mode specifications, not inferred from a shared string type.
  An explicitly requested unsupported shader language MUST fail with
  `RND-E006`; text invalid in the selected supported language is a compilation
  failure and MUST be coded with diagnostic details. The
  existing GLSL overrides and fixed contract MUST remain valid for WebGL2.
- **RND-R025** (MUST) Backend choice MUST NOT change evaluated command streams,
  geometry buffers, parameter binding, seeded evaluation, or STL output for a
  fixed source/params/seed/time. Pixel-identical images across technologies or
  modes are not required. Each backend/mode spec MUST define its shading,
  display transform, capture defaults, and image-test tolerances; it MUST NOT
  redefine the shared geometry/camera conventions to obtain passing images.
- **RND-R026** (MUST) A backend claiming this contract MUST pass the shared
  conformance cases mapped below, plus its backend-specific tests. Real-device
  rendering tests MUST report an explicit skip if unavailable; mocks alone
  MUST NOT establish visual conformance or change a backend's status to Verified.

## Grammar and Interface

No language or IR grammar changes. The shared TypeScript surface is:

```ts
export type RenderTechnology = 'webgl2' | 'webgpu' | 'custom';
export type RenderMode = 'raster' | 'hybrid' | 'path-traced' | 'custom';
export type RenderFeature =
  | 'shadows'
  | 'ambient-occlusion'
  | 'reflections'
  | 'progressive';

export interface BackendCapabilities {
  readonly contractVersion: 1;
  readonly technology: RenderTechnology;
  readonly mode: RenderMode;
  readonly supportedFeatures: readonly RenderFeature[];
  readonly enabledFeatures: readonly RenderFeature[];
}

export interface BackendOptions {
  readonly mode?: RenderMode;
  readonly features?: readonly RenderFeature[];
}

export interface RenderBackend {
  // Optional for compatibility with existing injected backends.
  getCapabilities?(): BackendCapabilities;
  resize(width: number, height: number, dpr: number): void;
  upload(buffers: GeometryBuffers): void;
  render(frame: RenderFrame): void;
  isAvailable(): boolean;
  capturePixels(width: number, height: number): Promise<Uint8Array>;
  dispose(): void;
}

export interface DescribedRenderBackend extends RenderBackend {
  getCapabilities(): BackendCapabilities;
}
```

Concrete factory options extend `BackendOptions` with typed, backend-specific
shader and quality settings. A WebGPU raster backend need not support tracing;
a backend's feature lists describe only its selected mode. Lists are unique
sets; their order has no meaning. Metadata is fixed for an instance in this
revision. Changing mode/enabled features requires a new instance; hot switching
would need a separate approved API.

`getCapabilities()` remains callable after loss/disposal: it describes the
instance, while `isAvailable()` describes its current readiness.

`GeometryBuffers`, `RenderFrame`, and `RenderError` retain their existing names.
Shared exports remain available through `./render`; this specification adds no
package subpath. `ModelerOptions.shaders` remains the WebGL2 GLSL convenience
option when no backend is injected. Other shader languages belong to their
explicit backend factory; injecting a backend does not reinterpret this field.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

### Adoption and compatibility

`SPEC-0060` defines the concrete WebGL2 raster implementation of this contract.
Its adoption adds described capabilities, explicit options, validation, and
value snapshots while preserving its established GLSL ABI and default image. Existing RND IDs are
not renumbered or removed. Its WebGL2-only requirement scopes that factory; it
does not require a future explicit WebGPU factory to emulate WebGL2.

The six existing methods remain the minimum accepted by `API-R012`. An absent
`getCapabilities` means capability metadata is unknown, not that features or a
particular technology are supported. Legacy injected backends remain usable
for their existing operations but cannot claim `SPEC-0130` conformance without
the described interface. The modeler uses the supplied instance and never
auto-selects or falls back to a different one. Import safety and synchronous
`createModeler`/`compile` remain unchanged.

This contract does not authorize a WebGPU implementation on its own: that
implementation needs its own approved backend spec. Effect and progressive
mode algorithms likewise require their own approved specifications.

### Geometry and frame conventions

- Positions are four floats per vertex (`x, y, z, 1`); normals have three,
  color and weight four each, and bone indices one `uint16`. All attribute
  arrays describe the same vertex count. Empty arrays are valid.
- Numeric inputs are finite. Array layout violations/non-finite data are
  `RND-E008`; bone index/count/mat4-size violations remain `RND-E004`.
  Validation occurs before replacing accepted state. `GEO` remains responsible
  for validating and constructing geometry from user source.
- Callers may reuse a geometry object, changing its arrays immediately before
  a later upload, but must otherwise leave them unchanged between uploads.
  Accepted state consists of values at the last successful upload, not the
  object's current contents. Rejection of a same-object re-upload, recovery,
  and in-flight captures must preserve their previously accepted/snapshotted
  values even if the reused arrays have changed. Backends may retain references
  for optimization, but must retain the value snapshots needed for these rules.
- World axes are right-handed. Triangle front winding follows the geometric
  normal `cross(p1-p0, p2-p0)`; degenerate triangles follow `SPEC-0050`.
- Matrices are column-major. `viewProjection` maps bone-transformed world
  positions to canonical clip coordinates with `-w <= x,y,z <= w` and NDC
  `[-1,1]`; positive NDC Y is up. A backend with different native depth or
  texture conventions converts internally, including inverse projection for
  ray generation. No backend-specific conversion enters the evaluator.
- `cameraPosition` is world-space, defaulting to `[0,0,0]`. Lights have world
  positions and RGB values. Only the first four lights are used; omitted lights
  mean none, without adding hidden lights in a backend.
- At most 32 column-major mat4 bone matrices apply to vertex positions. As in
  `SPEC-0060`, omitted matrices and unused slots are zero, not implicit identity;
  the modeler supplies an identity matrix for bone zero. Baseline normal
  transformation is the normalized nonzero `mat3(bone) * normal`; a zero
  result stays zero. Backend/mode shading consumes color and generic weights
  without changing the transported values or assigning new DSL semantics.

### Submission, invalidation, and recovery

Device APIs may report validation/OOM after synchronous submission returns.
These deferred failures mark the backend unavailable under RND-R020; affected
captures reject RND-E005. Known host/limit errors and synchronous allocation
failures still reject atomically. No asynchronous failure advances scene time.

The caller controls scene time and supplies frame snapshots. Neither device
availability nor refinement advances that time. A backend may enqueue GPU
work; synchronous return is not a GPU fence. Synchronous validation or submission
failure throws a coded `RenderError` rather than returning partial state.

Unchanged object identity is insufficient as a revision token: the API can
re-upload the same buffers during camera-only playback, and other callers can
change values before a new upload. Implementations may cache fingerprints,
copies, or explicit internally trusted revisions, provided value changes and
capture snapshots obey this contract. Camera-only changes allow reuse of
camera-independent resources; their allocation/build strategies remain
backend-specific. Shared fixtures cover both repeated and changed uploads.

A backend may remain unavailable after loss; host replacement is explicit.
Disposal during a pending capture rejects that capture. It must not return
pixels belonging to a later frame or another backend. Disposal never disposes
the caller's canvas or CPU geometry arrays.

### Capture and image comparison

Capture dimensions must be positive safe integers no larger than `0x7FFFFFFF`
per axis, with safely representable byte length and supported allocations;
otherwise capture rejects `RND-E005`. Capture without any accepted frame returns
opaque black. With a valid frame but empty geometry it returns the mode's
documented background, without retaining geometry from an earlier upload
(WebGL2's default background is opaque black). A capture
never changes visible dimensions or adds its own camera-aspect policy: the
caller supplies the frame, and `ModelerView.exportPNG` supplies the requested
aspect under `API-R015`.

RGBA8 describes the transport bytes, not a universal shading or tone-mapping
algorithm. Each backend/mode defines its display transform and default alpha
behavior. The WebGL2 default remains `clamp(1 + color.a, 0, 1)` (`RND-R007`).
Backend-specific image tests declare tolerances; shared tests check orientation,
occlusion, attribute transport, capture layout, and state isolation. Same-mode
parity fixtures may compare images; raster and path-traced modes need not match.
Progressive capture uses a fixed sample budget and deterministic pixel/sample
seeds defined by its future mode spec, independent of prior preview history.

## IR Mapping

No IR version or `.mdg` changes. `EVAL` continues producing `CommandStream`;
`GEO` continues producing CPU `GeometryBuffers`; `API` continues producing
`RenderFrame`. Capability metadata and factory options are host-side renderer
configuration and do not become scene parameters or affect STL generation.

## Errors and Edge Cases

| Code | Meaning in the shared contract |
| --- | --- |
| `RND-E002` | Shader compilation/validation failure, retaining diagnostic details. |
| `RND-E004` | Bone index/count/mat4-size violations, as in `SPEC-0060`. |
| `RND-E005` | Invalid or failed capture, including loss/disposal while pending. |
| `RND-E006` | Unsupported requested mode, feature, or shader language. |
| `RND-E007` | Backend initialization failure; no ready instance is returned. |
| `RND-E008` | Malformed shared input/options, or unrepresentable/unsupported/failed resize target allocation. |

`RND-E006` and `RND-E008` are adopted by the WebGL2 implementation.
`RND-E007` remains reserved for future backend initialization.
Existing WebGL2 `RND-E001` (missing context) and `RND-E003` (program/resource
contract failure) remain unchanged. A future factory spec must state which
initialization diagnostics refine `RND-E007`; existing WebGL2 factories keep
their established codes. Wrong mode/feature requests fail before acquiring
resources when knowable beforehand. Capture failures reject promises;
synchronous methods throw typed errors. Unavailable/disposed submission methods
are no-ops before input validation; capture always rejects with `RND-E005`.

## Acceptance Criteria

```gherkin
Given a legacy injected backend with only the six existing methods
When createModeler compiles and renders with it
Then it remains accepted and no other backend is created

Given a described raster backend supporting no optional features
When its factory is asked for path-traced mode or ambient-occlusion
Then it fails with RND-E006 rather than silently rendering a substitute

Given canonical geometry, matrices, and a camera looking at an asymmetric scene
When each conforming raster backend renders the fixture
Then orientation, front winding, occlusion, and attribute transport agree
within the declared backend-specific image tolerances

Given uploaded geometry and a submitted frame
When the caller mutates frame arrays after render and starts a capture
Then capture uses the submitted value snapshot at the requested dimensions

Given a capture in flight
When another frame is submitted or geometry is uploaded
Then the capture still represents its own starting snapshot

Given repeated uploads with identical values and progressive rendering enabled
When more refinement requests are submitted
Then accumulation is retained without advancing scene time

Given the same geometry object with changed vertex values before a new upload
When it is uploaded and rendered
Then geometry-dependent resources and progressive accumulation are invalidated

Given a valid backing size and finite positive resize arguments whose product overflows
When resize(1e308, 1, 2) is requested
Then RND-E008 is thrown and the previous size and resources remain usable

Given a disposed backend
When isAvailable is queried and submissions are attempted
Then availability remains false and submissions are no-ops

Given a fixed progressive capture budget and seed
When prior preview frame counts and wall-clock delays differ
Then capture uses the same declared sampling sequence and output criteria

Given device loss or disposal during capture
When the readback would complete
Then capture rejects RND-E005 and returns no partial bytes
```

## Test Plan

The following suite exercises the WebGL2 raster profile; future backends must
run equivalent shared fixtures through their own factory adapters. Legacy
injection cases use the public API. Real-device suites explicitly report
unavailable adapters. The browser case is opt-in with
`MODELER_RENDER_BROWSER=1`; a standalone run is available through
`npm run test:render-contract` after building.
Default CPU test runs explicitly skip that integration, not its verification
obligation.

| Requirement | Test file and tagged case |
| --- | --- |
| RND-R011 | `test/conformance/render-contract/boundary.test.ts` — `[RND-R011] consumes shared inputs without evaluation or import side effects` |
| RND-R012 | `test/conformance/render-contract/capabilities.test.ts` — `[RND-R012] reports isolated mode-specific capabilities` |
| RND-R013 | `test/conformance/render-contract/selection.test.ts` — `[RND-R013] rejects unsupported requests without substitution` |
| RND-R014 | `test/conformance/render-contract/initialization.test.ts` — `[RND-R014] injects ready async backends and cleans up failed initialization` |
| RND-R015 | `test/conformance/render-contract/geometry.test.ts` — `[RND-R015] preserves attribute tuples and rejected-upload state`, including mutated same-object rejection and recovery |
| RND-R016 | `test/conformance/render-contract/frames.test.ts` — `[RND-R016] preserves canonical matrices, bones, lights, and frame snapshots` |
| RND-R017 | `test/conformance/render-contract/sizing.test.ts` — `[RND-R017] applies DPR once, ignores invalid arguments, and rejects overflow/device/allocation limits atomically` |
| RND-R018 | `test/conformance/render-contract/submission.test.ts` — `[RND-R018] separates submission from completion and scene time` |
| RND-R019 | `test/conformance/render-contract/invalidation.test.ts` — `[RND-R019] detects changed values in reused objects` |
| RND-R020 | `test/conformance/render-contract/lifecycle.test.ts` — `[RND-R020] handles loss, recovery, and permanent disposal unavailability without fallback` |
| RND-R021 | `test/conformance/render-contract/capture.test.ts` — `[RND-R021] returns isolated offscreen top-down RGBA snapshots` |
| RND-R022 | `test/conformance/render-contract/progressive.test.ts` — `[RND-R022] rejects progressive requests for the finite raster profile`; a progressive backend additionally tests refinement resets and fixed capture sampling |
| RND-R023 | `test/conformance/render-contract/errors.test.ts` — `[RND-R023] preserves typed failures and export wrapping` |
| RND-R024 | `test/conformance/render-contract/shaders.test.ts` — `[RND-R024] keeps shader languages and bindings backend-specific` |
| RND-R025 | `test/conformance/render-contract/parity.test.ts` — `[RND-R025] preserves CPU geometry and STL across backend choices` |
| RND-R026 | `test/conformance/render-contract/conformance.test.ts` — `[RND-R026] requires shared and real-device evidence` |

Implementation order: shared types/fixtures and failing tagged tests; WebGL2
adapter conformance without altering its legacy path; lifecycle/capture tests;
public API forwarding/documentation; then a separately specified WebGPU backend.
WebGL2 adoption implements the finite raster profile only. Unsupported feature
requests are tested as rejections; progressive accumulation checks are not
applicable until an approved mode enables that feature. Real WebGL2 API
conformance is exercised in Chromium (software GPU implementations such as
SwiftShader qualify for correctness, not hardware performance). The browser
runner records its renderer and reports an explicit skip when unavailable;
visual conformance cannot be marked Verified on a skipped run.

## Parity Notes

Legacy `modeler/` has a WebGL-specific view. The current v2 WebGL2 shader ABI,
32-bone/non-indexed limits, byte layout, and injected-backend compatibility are
preserved. Different rendering modes may intentionally produce different images;
those differences require backend/mode specs and never change CPU STL output.
No capability metadata is inferred for old hosts or silently added to the DSL.

## Open Questions

- A separate WebGPU spec must choose shader bindings, initialization options,
  and device-loss recovery policy before that backend is implemented.
- A separate progressive/ray-tracing spec must choose materials, sampling,
  capture defaults, scheduling/cancellation, and image-error tolerances.
- Runtime backend/mode switching and automatic fallback remain future API work.

### Surface material authoring and transport

The RND-R015 partial-tail allowance remains legacy/material-free only; explicit
material tables require complete triangle triples under SPEC-0200.
SPEC-0200 defines optional supportedMaterialModels capability metadata, default
empty for legacy backends, and material table validation/snapshots. Valid explicit
surfaces require a declared supported model before upload; otherwise RND-E006.
Malformed direct-upload material data uses RND-E008. Current built-ins declare
no material model and must not silently drop material attributes.

### Production diffuse path-tracer admission

SPEC-0190's owner-approved initial diffuse profile accepts valid surface-v1
records and evaluates baseColor/emission. Other property shading is explicitly
postponed, not rejected, per the owner's 2026-11-28 decision. This documented
approximation is limited to that tracer. The new ./render factory exports
WebGPUPathTracerOptions, PathTracerProgress and WebGPUPathTracerBackend. Its
projection/bone/native-BALL restrictions do not narrow either raster backend.

## Changelog

- 2026-12-25 — SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

- 2026-12-25 — SPEC-1080 — Extend raster options with surfaceShader while preserving raw overrides.

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — SPEC-0980. Automatic selection belongs to the new async host factory and playground. Explicit factories never retry.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-11-28 — SPEC-0230 extends light records/evaluation/transport with scale-based
  radius; previous point-only assumptions are superseded for the path tracer.

- 2026-11-28 — Integrated SPEC-0190 production diffuse tracer factory/profile,
  accepting material data while postponing non-diffuse property shading per owner.

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-18 — Clarified deferred WebGPU device validation/OOM versus synchronous
  atomic failures under RND-R017/RND-R018; asynchronous errors use unavailable
  lifecycle and reject affected captures, preserving host validation obligations.

- 2026-11-18 — Implemented and Verified for the WebGL2 raster profile after
  independent conformance-reviewer PASS. Full `npm run check`: 649 CPU tests
  pass; the opt-in real-WebGL2 test passes separately (650 total), with 224
  requirements / 218 covered and six superseded. Real Chromium/ANGLE SwiftShader
  verifies orientation, depth, winding, normals, lights, nonzero weights,
  straight RGBA including fractional alpha, matrix conventions, isolated
  capture, empty geometry, and context loss/recovery. All nine webapp browser
  tests and existing canvas/PNG smoke scenarios pass. Effects, WebGPU, and
  progressive accumulation are not implemented by this raster profile.

- 2026-11-18 — Implemented the WebGL2 raster profile and all sixteen mapped
  requirement tests; progressive accumulation remains conditional and is not
  claimed. Documented the real-browser opt-in separately from CPU checks.

- 2026-11-18 — Approved for WebGL2 adoption under ADR-0009 following independent
  spec-reviewer PASS and self-review of structure, stable IDs, interfaces,
  deterministic semantics, acceptance criteria, traceability, and parity.
  The owner requested adapting WebGL2; scope is the raster contract and its
  tagged suite, with effects and other technologies deferred.

- 2026-11-18 — WebGL2 adoption review: retain all existing IDs and the six-method
  injection interface; implement described raster capabilities and shared input,
  sizing, capture, and lifecycle rules. Progressive requirements apply only to
  modes enabling that feature. Added real WebGL2 browser correctness evidence
  alongside deterministic fake-context tests.

- 2026-11-18 — Independent spec review passed after resolving lifecycle,
  sizing, ownership, and initialization findings. Retained Draft status and
  ADR-0014's Proposed status: this change delivers the design and test plan,
  not capability discovery, a new backend, or implementation conformance.

- 2026-11-18 — Independent review revision: defined atomic resize failures for
  overflow/device/allocation limits, permanent unavailability after disposal,
  cleanup after failed initialization, and value preservation for rejected
  uploads with reused/mutated arrays. Extended acceptance cases and test mapping.

- 2026-11-18 — Created as Draft with RND-R011–RND-R026 and a requirement-to-test
  plan. Separates graphics technology from rendering mode, preserves legacy
  injection and default WebGL2 behavior, and defines capture/refinement
  boundaries before introducing WebGPU or ray tracing. See proposed ADR-0014.

### Scale-based spherical light extension (2026-11-28)

SPEC-0230 supersedes earlier point-only/finite-light deferrals: IR Light and
RenderLight add optional readonly radius:number (missing means0); DSL LIGHT
resolves abs(accumulated scale). Retained playback preserves radius. Raster
backends accept radius and retain point-light shading; the production tracer
samples spherical lights and shows them on primary/delta paths. Existing rule
pruning and bundled scene sources are unchanged.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.
- 2026-12-25 — SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.
