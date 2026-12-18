---
id: SPEC-0190
title: WebGPU Progressive Path Tracer
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-19
---

# SPEC-0190 — WebGPU Progressive Path Tracer

## Production baseline decision (2026-11-28)

SPEC-0220 extends this baseline with ideal reflection and metallicity. The
diffuse-only statements below describe the initial delivery; SPEC-0220
supersedes them for explicit material reflection.

Owner authorized production migration. This section supersedes conflicting initial
Draft proposals below; experimental notes do not require migrating those modes.
Approved under ADR-0009 after self-review; independent review follows before
Verified status. Factory/options/progress interfaces below are retained.
Implementation lives in src/render/pathtracer/, exported from ./render.

SPEC-0620 extends this baseline's constant-only environment/non-goal with optional
HDR equirectangular maps. Map-enabled transport bypasses the normal-map indirect
cache shortcut to preserve directional environment illumination; omission retains
the existing profile. Its public option, filtering, resource lifecycle and tests
are normative in SPEC-0620.

Initial production profile is diffuse only: legacy RGB albedo (clamped, generic
weights retained but not interpreted), explicit surface-v1 baseColor and emission.
Per owner's explicit decision, all valid surface-v1 records are accepted, while
reflectivity/glossiness/metallicity/transmission/ior shading is postponed. They
remain preserved in snapshots but do not affect this documented diffuse preview.
The backend reports surface-v1 support for this owner-approved initial profile;
this is not a claim of complete physical shading.
Point lights only, nonnegative-clamped inverse-square intensity, environment constant, cosine-weighted
Lambertian bounces, linear emission, opaque alpha1 and exponential/sRGB display.
Emission is two-sided and visible at any hit, but is not next-event sampled. No reflection/refraction or
spike estimator migrates in this delivery.

BVH topology is built on upload, refitted on relevant bone changes using private
CPU bounds calculations, with immutable source attributes retained on the GPU.
CPU refit bounds include a conservative1e-5 padding times the maximum absolute
intermediate bone transform sum (not merely the final position), covering f32
cancellation error. CPU refit is an explicit initial alternative to the draft GPU-refit proposal;
no evaluator calls or regenerated/uploaded source geometry. GPU intersection
transforms triangle vertices/normals with their own bones. Zero-slot triangles
are omitted if any vertex collapses. Affine finite bone matrices only. Native
BALLs are static bone-zero primitives and require identity bone slot0; other BALL
metadata rejects RND-E006 (hosts may submit fallback-only triangle geometry).
View-projection must be invertible with finite near/far corner unprojections.

Sampler uses the spike uint32 hash: xor>>16, multiply0x7feb352d, xor>>15,
multiply0x846ca68b, xor>>16; random = hash(pixel xor hash(sample+0x9e3779b9)
xor hash(bounce+dimension*17) xor hash(seed))>>8 divided by16777216.
Golden hash(x)>>8 vectors for x=0,1,2,0xffffffff are0,6850960,13701921,6776962.
Dimensions0/1 primary jitter, 2/3 diffuse direction. No wall-clock/revision inputs.
Inverse projections are normalized by maximum absolute coefficient before f32
conversion; corner homogeneous w magnitude must be >=1e-12. Projection near and far corner w values must each be nonzero with one sign per
plane, and unprojected corners bounded. Source/posed coordinates, normal/color,
bone elements and light components are limited to absolute1e6 to bound WGSL
intermediate arithmetic; environment/exposure limited to1e3. Ray offset is fixed
1e-4 world units in this initial spike-derived kernel, superseding draft adaptive
bias. Missing bone slot0 means identity; other missing slots are all-zero.
Zero-slot omission means a referenced all-zero matrix, detected as transformed
homogeneous w0, not a point whose xyz happen to be zero. Native BALL slot0 must
be exactly identity, including explicit host matrices.

Each progressive callback traces one sample and schedules the next until budget;
identical value submissions retain samples, changed geometry/frame/size resets.
Capture snapshots state immediately, uses separate owned GPU buffers/offscreen
texture and fixed sample budget, never modifies preview; disposal/loss invalidates
pending captures. Bounds/memory limits and malformed inputs reject atomically.
Browser tests are required for actual WGSL compilation and image/capture evidence;
unavailable GPUs are explicit skips, not visual conformance.

### Baseline verification

Production files: src/render/pathtracer/{backend,types,scene,bvh,shaders}.ts.
CPU admission/refit/packing tests are test/conformance/pathtracer/baseline.test.ts;
real-GPU integration is test/conformance/pathtracer/browser.test.ts backed by
scripts/pathtracer-browser.mjs. RND-R034–051 all have tagged coverage. Optional
browser tests are skipped in the normal Node run; production GPU integration was
explicitly run on Chromium/SwiftShader, not inferred from mocks.

Evidence: seven CPU cases; actual WGSL hash golden vectors; triangle and analytic
BALL images; GPU bone motion/refit; one-vs-two interaction indirect illumination;
point-light shadow visibility; GPU-completed progress; identical-frame reuse;
stale callback suppression; pre-upload frame retention; ignored invalid resizes;
tiny nondegenerate triangle; capture replacement/history isolation; cancellation
at capture yield and disposed progress. No hardware performance claim.
Full npm run check passed772 tests, four optional browser tests skipped, with
ES/UMD/declaration builds. Independent spec/conformance review passed after fixes.

## Historical draft (superseded where baseline above differs)

## Summary

Proposes a separately constructed WebGPU compute backend for progressive
triangle path tracing. It implements SPEC-0130's existing RenderBackend boundary
and consumes the same evaluated geometry, bones, cameras and lights as the two
raster backends. Its identity is technology `webgpu`, mode `path-traced`.
SPEC-0140 remains the WebGPU raster implementation. This document is a design
draft, not authorization to implement; the compatibility decisions listed below
must be reviewed before approval.

[SPEC-0200](0200-surface-materials.md) separately drafts shared base color,
roughness, metallic and emission. This document's initial diffuse-only profile
has not yet been expanded to consume that model; reflective/emissive transport
requires an explicit integrator amendment and review.

## Motivation

Ray visibility can supply contact shadows and indirect illumination without
adding scene evaluation to the renderer. A separate implementation isolates
BVH traversal, sampling and convergence from raster pipelines while preserving
the shared API. It also makes quality and playback costs explicit: a stationary
image can refine, while an animated image receives a fresh bounded sample
budget. Retained geometry and bone transforms remain essential; the renderer
must not undo SPEC-0160's removal of per-frame geometry generation.

## Goals and Non-goals

**Goals**

- An explicit asynchronous factory and interchangeable described backend.
- Portable WGSL compute traversal over non-indexed triangles and a BVH.
- A small, specified diffuse transport model with optional direct-light shadows.
- Progressive preview and reproducible, independently budgeted PNG capture.
- Acceleration reuse during camera movement and GPU updates for bone animation.
- Shared validation, snapshots, lifecycle and capture utilities where semantics
  agree, without routing raster and tracing through one large implementation.

**Non-goals**

- Hardware ray-query extensions, automatic raster fallback or hybrid rendering.
- New DSL primitives, analytic sphere/SDF intersections or new GeometryBuffers.
- Glossy/specular materials, refraction, transmission, textures, emissive meshes,
  area lights, environment maps, denoising, motion blur or depth of field.
- A separate screen-space AO pass. Diffuse secondary-ray visibility already
  produces contact darkening; adding another AO multiplier would double count it.
- Guaranteed interactive frame rates or pixel identity with raster shading.
- Implementing the wrapper selector/settings UI as part of the library package.

## Terminology

| Term | Meaning |
| --- | --- |
| Path tracer | Samples primary rays and a bounded chain of diffuse surface bounces. |
| BVH | Bounding volume hierarchy used to skip triangles a ray cannot hit. |
| Topology build | Constructs the hierarchy and triangle permutation from uploaded geometry. |
| Refit | Updates triangle/ancestor bounds for new bone matrices without rebuilding topology. |
| Image revision | A monotonically increasing token for a change in accepted image inputs. |
| Sample | One jittered primary ray/path per target pixel. |
| Surface budget | Maximum number of surface interactions per path, including the primary hit. |
| Refinement scheduler | Injected preview callback source, independent of the modeler timeline. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

- **RND-R034** (MUST) The asynchronous `createWebGPUPathTracerBackend` factory
  MUST return a ready described backend with technology `webgpu` and mode
  `path-traced`, without changing either raster factory or the default modeler.
- **RND-R035** (MUST) Selection and option validation MUST follow the interface
  below before device acquisition, rejecting unsupported requests with RND-E006
  and malformed values with RND-E008 rather than silently substituting behavior.
- **RND-R036** (MUST) The tracer MUST preserve SPEC-0130 geometry order,
  attribute transport, accepted value snapshots and 32-bone semantics, including
  mixed-bone triangles and zero/omitted bone slots.
- **RND-R037** (MUST) Primary rays MUST reproduce canonical viewProjection
  orientation and near/far clipping for both perspective and orthographic views,
  using the current quaternion-rotated camera frame without a second camera model.
- **RND-R038** (MUST) Closest-hit traversal MUST select the nearest nondegenerate
  triangle on either side, interpolate its attributes barycentrically and obey
  the normal, tie and ray-offset rules below.
- **RND-R039** (MUST) Surface radiance MUST use the bounded diffuse integrator,
  attribute mapping, light convention and display transform below.
- **RND-R040** (MUST) Enabling `shadows` MUST test visibility to each directly
  sampled point light; disabling it MUST bypass only those direct-light tests.
- **RND-R041** (MUST) Equal geometry re-uploads and camera/light-only renders
  MUST reuse acceleration topology; camera/light-only changes MUST NOT refit
  triangle bounds or transfer unchanged geometry to the device.
- **RND-R042** (MUST) A change in relevant bone values MUST update triangle and
  BVH bounds before tracing that frame, without requesting scene evaluation,
  rebuilding CPU geometry or uploading the unchanged vertex arrays.
- **RND-R043** (MUST) Preview accumulation MUST reset on image-input value
  changes and preserve its samples on identical submissions, independently of
  object identity and evaluator time, as specified below.
- **RND-R044** (MUST) Progressive scheduling MUST use the injected scheduler
  and bounded work below, cancel obsolete callbacks and stop at the preview
  budget; it MUST NOT advance animation or keep refining after disposal/loss.
- **RND-R045** (MUST) Pixel/sample random sequences MUST be derived solely
  from the configured seed and explicit indices, independently of wall time,
  revision number, callback order or preceding preview/capture history.
- **RND-R046** (MUST) Capture MUST snapshot accepted state at invocation and
  render exactly its fixed sample budget into independent offscreen resources,
  preserving preview state and SPEC-0130's RGBA8/layout/isolation guarantees.
- **RND-R047** (MUST) Resize MUST implement SPEC-0130's atomic size/DPR rules,
  replace only size-dependent resources and invalidate accumulation only when
  effective backing dimensions change.
- **RND-R048** (MUST) Initialization, device failure and disposal MUST obey the
  resource ownership, cancellation and error rules below, without fallback or
  returning partial captures.
- **RND-R049** (MUST) `getProgress()` MUST return an independent snapshot of
  the current revision and completed preview sample count without submitting
  work, changing time or acquiring a device.
- **RND-R050** (MUST) Backend selection and refinement MUST leave command
  streams, CPU geometry, retained-animation decisions and STL output unchanged.
- **RND-R051** (MUST) Verification MUST include the shared backend conformance
  suite and real WebGPU image/animation/capture tests; unavailable devices MUST
  be reported as explicit skips and MUST NOT establish visual conformance.

## Grammar and Interface

No DSL change and no new package subpath. Proposed exports from `./render`:

```ts
export interface WebGPUPathTracerOptions extends BackendOptions {
  readonly previewSamples?: number;   // integer 1..4096; default 64
  readonly captureSamples?: number;   // integer 1..4096; default 64
  readonly maxSurfaceInteractions?: number; // integer 1..8; default 3
  readonly seed?: number;             // uint32; default 0
  readonly exposure?: number;         // finite >0; default 1
  readonly environment?: readonly [number, number, number]; // finite >=0; black
  readonly scheduler?: Scheduler;     // existing public timeline scheduler type
}

export interface PathTracerProgress {
  readonly revision: number;
  readonly samples: number;
  readonly targetSamples: number;
  readonly refining: boolean;
}

export interface WebGPUPathTracerBackend extends DescribedRenderBackend {
  getProgress(): PathTracerProgress;
}

export function createWebGPUPathTracerBackend(
  canvas: HTMLCanvasElement,
  options?: WebGPUPathTracerOptions,
): Promise<WebGPUPathTracerBackend>;
```

The common six submission/lifecycle methods do not change. `getProgress` is a
concrete-factory extension, not a new requirement on raster or legacy backends.
No custom shader ABI is offered initially. Explicit shader/shaders/shaderLanguage
options are unsupported (RND-E006), including the raster WGSL override. Other
unknown option keys are malformed (RND-E008); sparse/nonfinite tuples, fractional
budgets, invalid seed and null/array option objects are also RND-E008.

`mode` defaults to `path-traced`; any other explicit mode is RND-E006.
Supported features are exactly `shadows` and `progressive`. Enabled features
are the requested set, with duplicates removed; omitted features means none,
as required by SPEC-0130. `ambient-occlusion` and `reflections` requests are
RND-E006 in this first profile. Indirect diffuse visibility is intrinsic to the
integrator; no claim of glossy-reflection support is made.

All quality settings and enabled features are immutable per instance. The host
creates/replaces an instance to change them, as with SPEC-0130. The recommended
wrapper preset explicitly requests both supported features. With progressive
disabled, preview uses one sample per image revision regardless of previewSamples;
capture always uses captureSamples. Reuse the existing public Scheduler type;
its timestamps/now do not seed samples or advance scene time. A supplied
scheduler must have callable now/request/cancel members. If omitted, a browser requestAnimationFrame adapter is
created during factory initialization, never at import; inability to provide it
when progressive is enabled rejects RND-E007.

### Approval dependencies

Before implementation, amend SPEC-0100 to list the new exports and ready
injection example. Resolve and amend SPEC-0130 for these proposed mode-specific
input restrictions: an invertible, finite-unprojectable viewProjection and
affine bone matrices (bottom row [0,0,0,1]), plus an all-zero matrix for collapsed
unused slots. The mixed-bone case with some zero-slot vertices needs an explicit
policy: a transformed [0,0,0,0] is not an ordinary point at the world origin.
Other finite matrices currently pass shared validation; rejecting
them is a compatibility decision, not an already approved shared behavior.
SPEC-0140 and both existing raster implementations retain their current input
domain. The draft must not be used to silently narrow all backends' contracts.

## Semantics

### Architecture and platform

Use WGSL compute shaders for primary/secondary/visibility rays and a finite
presentation pass. The initial design does not depend on hardware ray tracing,
subgroups or optional f16/filtering features. The current standards define
[compute pipelines](https://www.w3.org/TR/webgpu/#compute-pipeline) and
[WGSL compute stages](https://www.w3.org/TR/WGSL/#compute-shader); this profile
uses those portable mechanisms rather than an experimental ray-query API.

Keep orchestration in `src/render/webgpu-pathtracer.ts`, tracing WGSL in a
separate module, and BVH/math helpers in private modules. Reuse existing host
validation and owned-device/readback/presentation utilities where their
semantics match. Factor common utilities before duplicating raster lifecycle
code; do not make the tracer inherit the raster pipeline. Each backend owns
its device in this revision; simultaneous device sharing is outside scope.

### Geometry and acceleration

Build topology from complete consecutive triples; ignore trailing vertices.
Equal uploads are detected by value. Position/bone-assignment changes require
new topology/bounds; attribute-only changes update shading data and accumulation
without rebuilding topology. CPU topology construction on changed geometry is
allowed in synchronous upload; no background geometry-readiness protocol is
introduced in this revision. Measure the cost before promising large-scene
compile latency.

At each relevant bone change, transform vertices on the GPU using the canonical
single bone per vertex and refit leaf/ancestor bounds in dependency order.
Mixed-bone triangles with ordinary affine matrices are valid; do not assume one
bone per triangle. Singular affine matrices can collapse triangles; collapsed
triangles do not intersect. All-zero-slot handling for mixed primitives is an
approval decision below, not permission to invent a world-origin vertex.
Never require inverse bone matrices for this path. A refit
may become less efficient after large deformations; correctness takes precedence
over speculative rebuilding. Camera/light changes reuse topology and bounds.

BVH traversal must not silently drop intersections on stack/depth overflow;
use a topology/traversal design with a proven bound or a correct fallback.
If finite inputs overflow the chosen GPU representation or device allocation
limits, reject a synchronously detectable update atomically with RND-E008;
deferred GPU failures make the backend unavailable. Triangle ordering in
caller buffers and STL is never changed by an internal BVH permutation.

### Rays, clipping and normals

Unproject pixel coordinates with inverse canonical viewProjection at NDC z=-1
and z=+1; divide by homogeneous w. Pixel Y increases downwards in the image.
The primary ray runs from the near point toward the far point and accepts
intersections only on that segment. This covers perspective and orthographic
matrices; do not infer field of view or rebuild a camera from cameraPosition.
Secondary rays are not clipped to the primary camera frustum. Singular matrices
or nonfinite/zero-w unprojections follow the proposed RND-E008 mode restriction.

Intersect both triangle sides. Equal-distance hits choose the lower original
triangle index. Ignore exact zero-area triangles. Transform vertex normals
using mat3(bone), then barycentrically interpolate and normalize as in the
shared baseline; use the oriented geometric normal if that result is zero.
Face-forward the result against the incoming ray and keep its hemisphere
consistent with the oriented geometric normal.

Offset secondary origins along the geometric normal toward the outgoing ray
by `epsilon = 1e-5 * max(1, max(abs(hitPosition)))` world units; shadow segments
end epsilon before the light. A light within epsilon contributes zero. This
explicit scale-dependent tradeoff can hide features smaller than epsilon;
tests include close surfaces, large coordinates and self-intersection checks.

### Diffuse transport and output

At a hit, interpolate color and generic weights without changing their inputs.
Compute the existing raster profile's hue multiplier from weight.x (saturation
0.65), then use `albedo = clamp(color.rgb * hue, 0, 1)`. Weight.yzw do not become
material properties. This profile intentionally omits raster Phong highlights;
future roughness/metalness/reflection controls require a material specification.

Use Lambertian BRDF albedo/pi. Sum direct contribution from the first four
world-space point lights: light RGB is clamped nonnegative and treated as
point intensity, with inverse-square falloff and the positive normal cosine.
The `shadows` feature controls direct-light segment visibility only. Secondary
diffuse paths always intersect geometry even with that feature disabled.
There are no hidden scene lights. Environment is an explicit constant linear
radiance, default black, used for primary and secondary misses.

At each surface before the surface budget is exhausted, sample one
cosine-weighted hemisphere direction and multiply path throughput by albedo.
At the final permitted surface, include direct lighting and stop; do not add
untraced environment. No Russian roulette, radiance clamp or unrequested AO
factor is applied. Initial material/lighting interpretation differs deliberately
from the raster profile's unattenuated Phong lighting and ambient constant.

Accumulate linear radiance in f32 without display encoding between samples.
After averaging, apply `mapped = 1-exp(-exposure*max(radiance,0))` per channel,
then the standard piecewise linear-to-sRGB transfer, then round(clamp(x,0,1)*255).
Average primary-hit `clamp(1+color.a,0,1)` for alpha; a primary miss has alpha1.
Alpha affects output coverage only: triangles remain opaque to every ray, as
they remain depth-writing surfaces in the raster profile. No alpha transmission
is implied. Capture is straight RGBA8; presentation premultiplies once for a
premultiplied canvas. Before any accepted frame, capture returns opaque black.

### Sampling, revisions and scheduling

Use a stateless integer sampler: combine seed, pixel x/y, sample index, surface
index and random-dimension index with explicitly specified uint32 hash/mixing
operations. The exact constants and dimension allocation must be fixed in this
document before approval, with CPU golden vectors. Use separate dimensions for
two pixel-jitter and two hemisphere coordinates per surface. Never consume the
evaluator RNG or Math.random. Revision is not part of the random seed, so returning
to the same scene/seed/budget reproduces sampling regardless of intervening views.
Floating-point GPU results are tolerance-based across devices, not byte promises.

One image revision comprises accepted geometry/attributes, all used bones,
viewProjection, first four lights, backing dimensions and immutable quality
settings. cameraPosition is also tracked for shared-contract consistency even
though this diffuse profile derives ray directions from the matrix. Equivalent
effective defaults compare equal (omitted and explicit zero unused bone slots,
omitted and empty lights). Identical submissions preserve samples. A revision
change clears preview radiance/sample count, invalidates scheduled stale work
and begins sample index0. Invalid/rejected submissions preserve the old revision.

With a valid frame and geometry, render submits sample0 for a new revision.
With progressive enabled, schedule at most one callback at a time, each
submitting one additional full-image sample, until previewSamples are complete.
Do not schedule for an empty scene, missing frame, loss or disposal; empty-scene
background is resolved in one finite pass. Bounds refit precedes sample0.
Callbacks capture the revision and check it again before submitting/presenting.
Previously queued GPU work cannot overwrite a newer revision's accumulation.
render of an identical frame only presents existing results, without creating
another scheduler chain. Animation may repeatedly replace revisions; there is
no temporal reprojection or promise of convergence while the image changes.

`getProgress` starts at revision0/samples0. Count only completed GPU sample
passes for the current revision, not queued work. targetSamples is previewSamples
when progressive is enabled, otherwise1; refining means current work is queued
or scheduled for an available nonempty scene below that target. Loss/disposal
set refining false and preserve the last completed count. Completion handlers
from old revisions cannot update the current count. The getter itself is pure.

### Capture, resources and errors

Capture fixes geometry, frame, settings and dimensions before its first await.
It uses sample indices0..captureSamples-1, independent of preview progress, and
accumulates in order. Process at most one full-image sample per compute dispatch;
yield between capture submissions so loss/disposal can cancel remaining work.
Concurrent captures have independent state/resources and may queue on the owned
device. Capture neither advances nor resets preview count/revision. Resource
reuse must keep immutable snapshots alive until all referencing work completes.
No CPU geometry/bone snapshot may be overwritten while a capture still uses it.

This preservation guarantee applies to capturePixels itself. The current
ModelerView.exportPNG first calls render with an export-aspect frame and later
restores the current preview frame. Those are real image-input changes and can
reset progressive preview. Preserving convergence across that entire operation
requires an explicit API/shared-contract design before implementation; the
backend cannot infer which render calls are temporary. No claim that the
existing exportPNG sequence already preserves preview samples is made here.

Validate predictable size/buffer/workgroup limits before mutation. Resize keeps
topology and bone bounds; an equal backing size keeps accumulation. Preview
uses backing dimensions after DPR exactly once. Capture uses requested integer
dimensions and no additional aspect policy; exportPNG already supplies its frame.

Factory failure releases partial resources and returns no backend (RND-E007;
built-in WGSL/pipeline diagnostics RND-E002). Loss or uncaptured device errors
make availability false and cancel scheduling, with no automatic replacement.
Submission is then a no-op before validation. Pending capture rejects RND-E005
on loss/disposal/readback/size/allocation failure. Dispose is idempotent, cancels
callbacks, frees owned acceleration/accumulation/readback resources and device,
and never disposes caller geometry/canvas. Capabilities remain readable.

## IR Mapping

No SceneDef, CommandStream, GeometryBuffers or RenderFrame changes. Factory
options and progress describe host rendering only. SPEC-0160 supplies retained
bone matrices and SPEC-0180 supplies effective camera matrices through the
existing frame. The tracer does not inspect source, rules, track definitions
or evaluator implementation details. RND-R034/R035/R049 map to factory/metadata/
progress; RND-R036–R048 map to accepted submissions and image output;
RND-R050/R051 map to cross-backend artifacts and conformance evidence.

## Errors and Edge Cases

Use existing RenderError codes: RND-E002 pipeline diagnostics, RND-E004 bone
layout/count/index, RND-E005 capture, RND-E006 unsupported selection or override,
RND-E007 initialization, RND-E008 malformed options/data/unsupported resources.
SPEC-0090/0100 PNG wrapping remains unchanged. No new error area is introduced.

Zero geometry, degenerate triangles, zero normals, omitted bones, mixed-bone
triangles, nonzero camera target, inverted camera poles, same-object mutation,
invalid re-upload, capture before render, odd readback widths, nonfinite input,
singular affine bones and interrupted readback need explicit tests. No accepted
finite input may silently produce NaN pixels or an incomplete traversal.

## Acceptance Criteria

```gherkin
Given the default modeler and the existing WebGPU raster factory
When a host explicitly awaits and injects the tracer factory
Then only that view reports webgpu/path-traced and the other defaults are unchanged

Given a canonical scene seen through perspective or orthographic projection
When the camera crosses a pole and a capture is requested
Then orientation and near/far visibility follow the supplied matrix

Given a lit receiver and an occluder between it and a point light
When shadows is enabled or disabled with all other inputs fixed
Then only direct-light visibility changes at the blocked receiver

Given retained geometry and independently animated bones
When bone matrices change without a geometry upload
Then current bounds produce the new intersections without CPU geometry generation

Given 20 completed preview samples and value-identical submissions
When render or upload is repeated using equal or reused objects
Then progress remains at 20 until new refinement completes
When an image input value changes
Then samples restart at zero for a new revision and old work cannot overwrite it

Given two captures of the same accepted scene and configured seed/budget
When preview history and scheduling differ or a newer view is submitted
Then both captures use their own identical sample sequence and starting snapshot
And the preview revision and timeline are not rolled back

Given pending refinement and capture
When the device is lost or the backend is disposed
Then refinement stops and capture rejects RND-E005 without partial pixels
```

## Test Plan

These are planned tests, not evidence of implementation. Every test title
includes its stable ID before this spec can become Implemented.

| Requirement | Planned file and tagged title |
| --- | --- |
| RND-R034 | `test/conformance/pathtracer/backend.test.ts` — `[RND-R034] initializes a separate ready path-traced backend` |
| RND-R035 | Same — `[RND-R035] rejects unsupported and malformed options before acquisition` |
| RND-R036 | `test/conformance/pathtracer/geometry.test.ts` — `[RND-R036] snapshots canonical attributes and mixed-bone triangles` |
| RND-R037 | `test/conformance/pathtracer/rays.test.ts` — `[RND-R037] unprojects perspective and orthographic clipped rays` |
| RND-R038 | `test/conformance/pathtracer/intersection.test.ts` — `[RND-R038] matches brute-force closest hits and two-sided normals` |
| RND-R039 | `test/conformance/pathtracer/integrator.test.ts` — `[RND-R039] follows diffuse bounce and display reference equations` |
| RND-R040 | `test/conformance/pathtracer/browser.test.ts` — `[RND-R040] toggles direct-light visibility with an occluder` |
| RND-R041 | `test/conformance/pathtracer/acceleration.test.ts` — `[RND-R041] reuses acceleration for equal uploads and camera or light changes` |
| RND-R042 | Same — `[RND-R042] refits changed bones without vertex transfers or topology builds` |
| RND-R043 | `test/conformance/pathtracer/progressive.test.ts` — `[RND-R043] invalidates by value and preserves identical revisions` |
| RND-R044 | Same — `[RND-R044] bounds scheduled work and cancels stale revisions` |
| RND-R045 | `test/conformance/pathtracer/sampling.test.ts` — `[RND-R045] matches golden vectors regardless of scheduling history` |
| RND-R046 | `test/conformance/pathtracer/capture.test.ts` — `[RND-R046] isolates fixed-budget captures from concurrent preview` |
| RND-R047 | `test/conformance/pathtracer/backend.test.ts` — `[RND-R047] resizes atomically without rebuilding acceleration` |
| RND-R048 | Same — `[RND-R048] cancels and releases resources on initialization failure loss and disposal` |
| RND-R049 | `test/conformance/pathtracer/progressive.test.ts` — `[RND-R049] snapshots completed current-revision progress without side effects` |
| RND-R050 | `test/conformance/pathtracer/api.test.ts` — `[RND-R050] preserves retained geometry timeline and STL artifacts` |
| RND-R051 | `test/conformance/pathtracer/browser.test.ts` — `[RND-R051] passes real-device shared contract and tracer landmarks` |

CPU references cover ray/triangle tests, BVH versus brute force, normal mapping,
sampler vectors, bounds and display encoding. Fake scheduler/device tests cover
work counts, mutation, rejection and lifecycle; private instrumentation checks
build/refit/upload counts without adding public debug methods. Device tests
cover actual compute traversal, bone motion, nonzero pivots, full camera turns,
shadow contact, diffuse color bleeding, top-down captures, alpha and odd widths.
Use exact bytes for flat background cases; for a same-device repeated fixed-seed
capture allow at most 1 byte/channel. Cross-device integrator reference scenes
use region means within 5% plus 2/255 absolute tolerance, with minimum lit/shadow
separation 0.05 in displayed luminance. Fix scene coordinates and analytical/CPU
reference values before approval rather than accepting implementation screenshots.

Implementation sequence after approval: (1) public/common contract amendments
and red factory tests; (2) CPU-reference BVH/ray/sampling tests and compute closest
hits; (3) diffuse lighting and shadows; (4) retained-bone refit and reuse counts;
(5) progressive scheduling/progress; (6) capture/lifecycle; (7) real-device shared
conformance and separate wrapper selection. Each step must satisfy its tagged
tests; do not mark an intermediate direct-only renderer Verified against the
whole transport contract. Run full npm run check, then independently review code.

Wrapper follow-up: explicit third choice “WebGPU path tracer”, preserved source/
time/camera where existing replacement permits, convergence display, still-frame
refinement and a clear playback sample policy. Test the primitive disc, tendrils
and solar fixtures without a hardware-FPS claim. Tendrils compile/traversal and
animated solar refit costs must be measured on physical GPUs separately from
software-adapter correctness tests.

### Isolated proof of concept

Runtime-lit normal material experiment (owner clarified initial intent and authorized
2026-11-26): add normalMapLighting material/baked, default material within opt-in
normal-maps, retaining baked comparison and all original path defaults. Material
preparation builds only area A and area-weighted linear material colour C per
normal bin from the same selected diffuse frontier, oriented geometric normals
and antipodal side policy. Compute each triangle colour as the mean of its four
fixed barycentric interpolated/clamped albedo samples (same sampling positions as
baked mode); use source geometry/material only, no light evaluation, source GPU
shading/reduction or GPU data readback. Material summaries contain only persistent
bounds/lookup/cells, no per-side bake records/ranges/samples. Reduce triangle IDs in
ascending order per selected cluster, conserve A, keep dark occupied bins and
reuse existing dense/float/rgb8 storage with area-preserving quantization. A mode
flag independent of storage travels in the config; storage packing preserves it.

At an eligible exact diffuse hit immediately following diffuse scatter, evaluate
lighting at that actual hit y (not a cluster center): sample the existing spherical
light once using the same pixel/image-sample/bounce/dimensions4/5 as directLighting.
For each bin let q=max(n_b dot v,0), c=max(n_b dot lightDirection,0), v points back
along the indirect ray. Return [sum(C_b*q*c)/sum(A_b*q)]*light.radianceOverPdf/PI,
using existing relative denominator/fallback rules. Multiply throughput once in
the shared terminal hook, no extra source albedo or receiver cosine. Validate the denominator before a valid-black numerator return; if the numerator
is black or emitter distance invalid return valid black; otherwise one full-BVH
shadow query at offsetOrigin(actualSurface,lightDirection) when shadows enabled.
Visibility at y is shared by the cluster summary; spatially varying light/visibility
inside the cluster is deliberately approximated and can bias/leak illumination.
No extra cosine from y's interpolated normal. One stochastic light sample per
accepted material lookup per image sample; existing diffuse samples1..1024 remain
fully functional and control image convergence/area-light shadows. normalMapSamples
only controls historical baked mode, disabled/labelled accordingly in material UI.
Do not cache radiance, per-hit secondary visibility or stochastic light directions
in material mode. Preserve nearest geometry, mirror/delta fallbacks, direct primary
lighting and camera-prefix/cached-primary shadow/denoising integrations.

Material cache keys exclude light/radius/shadows/query flags/seed/image samples/
camera/normalMapSamples/angle, including geometry/material revision, map grid,
cluster extent and material/baked mode. Storage-only changes reuse canonical data.
Changing source geometry/material or grid/extent/mode rebuilds; light/seed/shadow
edits change rendering immediately without rebuilding material summaries. Baked
key semantics remain unchanged. Config install remains transactional with limits,
cancellation/cleanup and complete-cache preservation. Source GPU dispatches and
bake dispatch counts are zero and cumulative data-readbacks do not increase for
material preparation (fresh material cache reports zero), with distinct CPU
construction/upload timings and current lighting-mode stats. Isolated lookup
profiling remains a summary-data diagnostic, not a timing of runtime lighting.

Tests before implementation cover CPU coloured/black/two-sided/area summaries, subdivision invariance for constant
or in-range affine colours (not clamp-crossing colour quadrature), persistent-only memory, flag preservation; actual WGSL analytic point
light, constant/weighted/directional albedo, point position, source-shadow visibility,
no double material/throughput, fallback/delta/nearest cases and sparse formats;
UI/default mode, image-sample progression, light/seed/shadow cache reuse, geometry/
mode/baked invalidation, no material source dispatch or data readback, cancelled/
failed upload preservation and prior baseline regressions. Native sequential
comparisons use matching one-bounce controls, material4/8 and baked8, varied render
sample budgets, preparation/transport/memory/raw indirect noise/brightness metrics.
No core/API/new IDs or production-status change; focused spike checks only.

Normal-map compact storage experiment (owner authorized 2026-11-26): add
normalMapStorage dense/float/rgb8 (initial default rgb8 within opt-in normal-maps;
retain dense and sparse-float comparisons). Reuse existing source lighting and
cluster/normal/PDF/terminal rules. Dense remains the previous RGBA sum/area layout.
For each cluster pack only bins with positive area, retaining dark occupied bins,
ascending original bin order and exact f32 area. Add a16B descriptor with absolute
entry word offset, occupied count, f32 total side area and f32 brightness scale.
Sparse float uses5u32 words/entry (RGB area-weighted sum, area, binID), packed with
no vec4 record padding. RGB8 uses2words/entry: RGB bytes+binID byte, and area bits.
It encodes per-bin mean radiance F/A with a shared cluster scale S equal to maximum
channel mean rounded to f32; reject nonfinite mean/scale or invalid negative data
without replacing the prior cache rather than silently clipping HDR. q=round(255*sqrt(clamp(mean/S,0,1))), decode
S*(q/255)^2. Black clusters use zero scale/zero colour bytes but retain area. IDs
fit0..127. Query reconstructs F=A*decodedMean and applies the existing directional
weighted mean/relative denominator guard. Shared bounds/primitive lookup/direction
table remain, no new storage binding. RGB8 per-channel error is bounded by S*(1/255+1/(4*255^2)) plus f32
tolerance. Float storage preserves input data/areas; different GPU loop forms need
not yield bit-identical arithmetic. Compression is lossy only for rgb8; measure
brightness/error against dense, no assertion of firefly benefit.

Perform source bake/reduction in f32. Read the completed dense prefix once to CPU
canonical storage (data readback, separate from optional timestamp reads), then
encode/upload only the selected GPU representation. Retain one committed GPU
representation plus CPU canonical dense snapshot; format-only changes repack it
without source rebake. Source-invalidating edits still rebake, while camera/query/
image-sample settings reuse the current representation. Validate storage settings
atomically. Publish only complete representations after completion; preserve prior
GPU+CPU complete cache on cancelled/failed conversion. Report representation reuse
separately from lighting reuse, occupancy, canonical CPU bytes, repack CPU/wall and
source/readback/representation memory costs. Device perbuffer and256MiB peak packed
limits include old committed, staging, canonical-readback and new representation
buffers as applicable; uniforms/profiling scratch reported separately. Release all
transients after every path. Data readback also occurs with profiling off; timing
readbacks remain disabled then. No per-sample DOM measurement updates.

Tests: pure packing/order/area/HDR/black/budget/byte-count and quantization error;
actual WGSL dense/sparse equivalence, packed decoding/weighted means/fallbacks,
source bake/delta/nearest/throughput regressions; real UI/cache reuse/invalidation,
format-only no-rebake, cancellation/allocation cleanup and unchanged defaults.
Benchmark native sequentially from identical canonical lighting,4/8 grids, dense/
float/rgb8, source-warm transport and isolated lookups with coherent/random cluster
access, varying query inputs and consuming output/checksums to prevent redundant
work elimination, GPU timings/bytes/occupancy plus raw RGB mean/error. Keep original default
path transport untouched, no source shader algorithm changes, no core/API/new IDs
or production-status changes; focused spike suite only per owner.

BVH normal-distribution diffuse experiment (owner approved direction and authorized
implementation 2026-11-26; design: ../spikes/webgpu-pathtracer/docs/bvh-normal-distribution-diffuse.md):
add opt-in indirectMode normal-maps, retaining all current defaults and shader
strings. Two opposite world-space pyramid normal hemispheres at4x4 or8x8(default8)
store integrated area plus RGB area-weighted direct radiance per bin, not angular
density. Select a deterministic non-overlapping frontier of diffuse-only BVH
subtrees with2..64triangles and AABB longest edge <=normalMapExtent(.2/.4/.8/1.6,
default.4). Ineligible leaves/primitives use exact one-bounce lighting; native BALL
mode rejects this initial experiment. Check each packed buffer against actual buffer/binding limits; cap peak packed
GPU data (new scratch-inclusive buffer + new compact buffer + old committed
compact buffer) at256MiB, reporting uniform/config allocations separately. Reject
over-budget configurations without partial cache commit.
Frontier traversal selects the highest eligible node top-down and never descends
a selected node. Use descendant primitive IDs, no overlap gathers. Deposit oriented geometric
normals and their antipodes once each, preserving two-sided area and seam symmetry.
Use the existing pyramid mapping with an antisymmetric equator tie-break, integrated
bin masses, no receiver-grid solid-angle or cosine weights. Deterministic hard bins
are the initial angular approximation. Map size changes geometry/cache; extent
changes the frontier. Four fixed source barycentric locations per triangle side use
existing source normals/albedo and directLighting, with normalMapSamples1/4/16
(default4) spherical-light samples each, fixed seed/primitive/position/side indexing
independent of image sample, camera, map size and node ordering. Clear image-sample
and camera/grid-index flags in the bake state, retaining BVH/shadow-query flags. Occlusion uses the
full scene BVH. Bake contributions in bounded64side-entry dispatches, reduce each
bin deterministically, no float atomics. Publish only complete caches, release
scratch on cancellation/disposal/allocation failure, and check revisions/yield
between serial GPU submissions. One chunk is in flight; profiling sums actual
source/reduce intervals with no reads when disabled.

At an exact hit reached directly after a diffuse scatter (not after a mirror),
eligible diffuse sources may return sum(F_b * max(n_b dot v,0)) divided by
sum(A_b * max(n_b dot v,0)). v points back along that sampled ray. Reject clusters
containing the receiver, extent diagonal/distance-to-center above normalMapAngle
(.2/.4/.8, default.8), or denominator <=1e-6 of total stored side area. Apply existing
throughput once, add no coverage/area/receiver-distance factor, terminate that
one-bounce continuation without duplicate direct or further transport. Exact misses,
primary/direct lighting and mirror chains keep existing one-bounce behavior.
This is biased spatial/angular averaging, not guiding, energy-clamping or an
unbiased replacement. It does not promise to eliminate specular-path fireflies.

Expose grid/extent/angle/source-light-samples controls only for this mode. Reject
planar/photon caustic estimator combinations and brute traversal (matching existing
experimental diffuse restrictions), rather than silently selecting another pipeline.
Support denoising and cached primary shadow modes through shared source hooks.
Keep map geometry across camera/light edits; light/material/occluder/seed/source
budget/shadows-enabled/shadow-query changes invalidate radiance, while camera/resolution/image-sample/angle
changes reuse complete lighting. Geometry upload rebuilds all maps. Report mapped
clusters/triangles, persistent/scratch bytes, CPU build, bake GPU/wall, reuse and
source/reduce dispatch counts separately from transport. Announce normal-map
preparation in the main status once per render; no per-sample measurement DOM updates.

Focused tests cover cardinal/seam/antipodal mapping, area conservation,
coplanar-subdivision and area scaling invariance for area/constant-light cases
(not arbitrary spatially sampled lighting), mixed material/degenerate/native
BALL handling, frontier ownership/budget; actual-WGSL constant/flat/opposed/color/
weighted mean/fallback/throughput/nearest visibility and both loop modes; native UI,
invalid-settings atomicity, unchanged baseline, source reuse/invalidation, shadows,
mirror fallback and cancellation/disposal. Sequential native comparisons include
4x4/8x8 and matching one-bounce references with linear mean/error/high-tail metrics,
preparation/memory/render costs and explicit residual bias/firefly limitations.
No core/API/new requirement IDs or production status changes; spike checks only,
not the full suite, per owner preference.

Hemisphere command batching experiment (owner authorized 2026-11-25): add
hemisphereBatching boolean(default true) and a hemisphere preparation checkbox.
Group source-lighting dispatches and map dispatches in serial bounded chunks;
retain the existing per-dispatch triangle/query budgets and shader strings. Each
source/map phase starts with one single-dispatch chunk, then adapts to observed duration toward20ms with
at most8dispatches. This is a responsiveness target, not a deadline/watchdog bound.
Use distinct device-aligned uniform slots/bind groups for every dispatch; upload
all chunk parameters before submission. Raster render+reduce pairs remain ordered
and reuse their atlas only after prior reduction. No multiple chunks in flight.
Resolve unique per-dispatch timestamp pairs once per chunk; await completion and
map/read timing once per chunk. Sum individual GPU intervals, not wall gaps. With
profiling off do no timestamp resolve/read. Source and map GPU timings remain
separate. Yield/check cancellation between enabled chunks (off retains its prior explicit
yield every16dispatches); never submit the next chunk
once the revision is stale. Release all transient parameters/textures on cancellation,
disposal or allocation failure, preserving committed caches. Start8slot allocation
only when batching enabled; off uses1slot and one dispatch per submission.
Expose logical dispatch counts separately from queue submissions/readbacks;
completedBatches keeps counting logical map dispatches. Exclude scheduling from
source/geometry keys, but include batching in view key deliberately so its explicit
benchmark checkbox causes a view rebuild; unchanged settings/samples/isolate reuse
view as before. Other rendering/shadow paths remain unaffected. Tests compare
batched/unbatched cold-source and warm-map pixel hashes at8/16 and partial chunks,
ray/raster+source/coarse settings, profiling on/off, cache reuse, control validation,
actual queue/readback counts, allocation failure and mid-chunk cancellation. Native
performance comparisons run sequentially without concurrent verification. Focused
spike checks only,no core/API/new requirement IDs or production status changes.

Startup diagnostics follow-up (owner reported 2026-11-25): the spike HTML must
catch module/dependency load failures as well as async GPU initialization failures,
reporting existing visible error/status fields rather than retaining Preparing
WebGPU indefinitely. Use an inline dynamic-import bootstrap that awaits exported
start(); remove main module self-start so initialization occurs exactly once.
Report adapter/device/shader/scene preparation stages while preserving renderer
settings,shaders and successful startup behavior. No automatic retry or arbitrary
GPU timeout. Focused browser tests abort entry/dependency requests and assert visible
errors with no unhandled rejection; native live-dev-server startup smoke test.
Spike-only,no production/API/IDs; module failure is a plausible session issue,
not a confirmed cause of the owner's report until their URL/error is known.

Ray-traced hemisphere visibility experiment (owner authorized 2026-11-25): add
hemisphereVisibility raster(default)/rays; initial rays mode requires pyramid8/16,
using identical CPU quadrature weights/directions,22.5degree basis,receiver origin,
selected geometry and source lighting. UI labels Pyramid visibility and enables
it for pyramid only; selecting other projections restores raster. Invalid API
combinations reject. Rays mode needs no clip-distances; on devices without it,
selecting hemisphere maps falls back to pyramid/rays and raster choices disable.
Raster defaults/modules remain unchanged and no graphics pipeline is created in
ray mode. Cache ray compute lazily per photonbool; visibility changes invalidate
view only, source/BVH retained. Samples/isolate changes reuse view. Reuse source
triangle capacity and metadata rules including BALL tessellation; this is not
analytic BALL visibility nor stochastic diffuse continuation.
Cast one nearest-hit BVH ray per pyramid cell with radial distance>EPSILON and
1e-6 barycentric edge allowance; no pyramid clipping/seam overlap. Misses use the
same environmentRGB as raster clear. Hits read the same cached side/material/bank
RGB. Factor shader helpers/finalization via checked source hooks so raster strings
remain unchanged. Optional planar-secondary light retains existing budget/tint/
emitter exclusion; reuse primary hit when secondary origin agrees, otherwise use
existing helper. No new mirror paths or double-counted receiver photons.
One64lane workgroup per receiver handles64/256directions, fixed shared-memory tree
reduction, no random directions or atomics. Barriers run unconditionally across
lanes; invalid receivers produce existing zero/depth markers. Preserve32B/pixel
combined/map-only cache,source masks,albedo and camera-prefix/four-camera sharing.
Reuse existing patch BVH; allocate4096B quadrature uniform scratch, no color/depth
atlas in ray mode and no full RGB maps. Bound primary queries/submit to16384 for <=20000patches,4096 for <=200000,
and512 above that; receiver batches remain <=64. The initial4096cap produced
fourfold submissions at16x16 and high measured readback/wait cost, motivating
the larger cap for smaller geometry sets. This is a responsiveness cap, not a BVH
worst-case/watchdog guarantee. Disposing/cancelling releases all scratch; clear ray
pipeline/layout caches on disposal. Profile source,compile,view GPU/wall separately.
Tests cover miss/constant/nearest-depth/side/mirror/budget/photon/map-only,8/16,
seams/near stress,invalid receiver,cancellation/capacity and native cache/UI/disposal.
Benchmark same geometry/light/grid against raster on Boxes and full tendrils;
check legacy raster shader/pixel identity and keep prior default unless evidence
warrants another owner decision. Focused spike checks only,no core/API/new IDs or
production status promotion. Float tolerances apply to parallel reduction, and
ray intersection robustness remains finite-precision rather than exact arithmetic.

Source hemisphere geometry experiment (owner authorized 2026-11-24): add source
geometry choice preserving each source triangle's vertices, winding, material and
averaged vertex color, with no clustering/subdivision. Cached per-triangle lighting
and optional original-normal samples remain approximations. Analytic BALL has no
source triangles: retain existing fixed8latitude/16longitude proxy tessellation,
without further subdivision, and disclose this UI limitation. Detail extent is
ignored in source mode and its control disabled; changing extent does not invalidate
source/view caches. Other modes/defaults/shaders unchanged. Source mode respects
actual device buffer capacity (240bytes/patch), rejects overflow without truncation;
existing200000proxy guard unchanged for other modes. Use a source-only receiver
batch cap targeting <=5million submitted vertices (minimum1receiver); this reduces
single-submit work for dense sources, not overall cost. No full dense-source GPU
benchmark required; opt-in source geometry can be much slower or exceed limits.
Tests prove exact source preservation, no clusters/subdivision, deterministic colors,
normals/BALL behavior, capacity/cancellation, unchanged old modes and native Boxes
cache/count/isolate/projection compatibility. Spike-only, no core/API/new IDs.

Pyramidal hemisphere experiment (owner authorized 2026-11-24): optional pyramid
projection, retaining straight fisheye8 defaults and all prior modes. Project onto
four upper-octahedron faces with hardware clipping and implicit reverse depth;
for receiver-local d and face signs sx/sy, w=sx*d.x+sy*d.y+d.z,
clip numerator=(d.x+d.y,d.x-d.y), and near=EPSILON. Clip against sx*x>=0,
sy*y>=0,z>=0,w>=near. Permit a 0.001*w homogeneous overlap on the
x/y sector planes only to avoid native shared-edge roundoff cracks; this is a
small angular approximation for float/raster subpixel seams, not curved-footprint
correction. Select the smallest native-tested guard up to this bound. z/near stay
strict. Do not promise arbitrary geometry-to-distance ratios: preserve extreme
1000extent/.001floor and100extent/1e-7near-plane cases as finite-output diagnostics
and document measured error. Ordinary clipping fixtures use well-conditioned near
geometry; old conservative-coverage tests are unchanged.
All four sectors share one full square tile, 3vertices per
proxy triangle and4instances per receiver. No enclosing quads, curved edges,
per-cell triangle intersection or per-cell scene traversal in projection.
Use a fixed22.5degree tangent-basis rotation to avoid common axis-aligned floor
boundaries coinciding with entire rows of quadrature directions. Reconstruct
u=(s+t)/2,v=(s-t)/2,z=1-abs(u)-abs(v) for square coordinates(s,t), textureY inverted.
CPU precomputes unit directions and nonnegative cosine-solid-angle weights
proportional to z/(u*u+v*v+z*z)^2 at all64/256cell centers; normalize weight sum toPI.
Constant radiance then integrates toPI*radiance; this is midpoint quadrature,
not equal-area sampling or an unbiased estimator. One4096byte uniform table per
bake is shared by receivers and released with scratch; no new per-pixel storage.
Reuse cached source RGB, mirror marker, secondary directions, photon/budget/isolate
finalization and four-camera sharing. A checked shader hook replaces only the
integration loop for pyramid, preserving shared finalization without changing
legacy module strings. Lazy pyramid graphics/reducer caches are independent of
old variants (reducer keyed by photon bool), cleared on disposal. Existing shader
modules are unchanged and never compile the new code unless pyramid is selected.
Projection changes view key only, source retained. Benchmark native boxes and
full tendrils+planar mirrors at fixed camera8/16 with warm-source wall/GPU map
cost, quality against a finite path reference, cache reuse and no concurrent
verification load. Include old-mode exact-pixel/performance comparison to frozen
pre-experiment modules, not only new-mode speed. Directed CPU mapping/weight tests
and actual GPU constant radiance, floor-half, seams, clipping, depth, budget and
mirror/secondary tests precede completion. Active disposal and limits cleanup too.
Spike-only, no core/API/new IDs/production status changes; focused checks only.

Hemisphere coverage performance isolation (owner follow-up 2026-11-24): existing
cube/straight fisheye pipelines must not compile or retain the experimental local
intersection path. Select conservative coverage at pipeline specialization time
for both graphics stages; compile/cache its graphics pipeline only when selected.
Original modes retain implicit fragment depth and their prior vertex path. Share
compute, source lighting and camera transport; cache the two graphics variants
independently of photon/isolate toggles and clear them on disposal. No lighting,
projection defaults, geometry, sample or cache-key changes. Directed fixtures must
explicitly exercise each specialization. Verify lazy pipeline creation/reuse,
identical legacy radiance versus a shader with coverage code removed, native warm
map timing A/B without concurrent test load, and active disposal. Record cold
compile separately from warm map/radiance cost. Spike-only, no new IDs/core/API.

Conservative fisheye coverage experiment (owner authorized 2026-11-24): add
fisheye-bounds projection option, retaining straight fisheye default and cube.
Render one conservative quad per proxy triangle per receiver, not curved edges
or subdivision. Bound the triangle by centroid/max-vertex-radius sphere; if the
receiver is inside/touches the sphere, use full disk. Otherwise bound x/y of the
sphere's direction cone; clamp to disk square and pad by one map cell for float
roundoff. Cull spheres wholly behind the hemisphere. For each covered disk cell,
reconstruct its normalized hemisphere direction and test only that proxy triangle;
Use a 1e-6 barycentric edge tolerance only in this local coverage test to avoid
shared-edge cracks from float roundoff; scene/BVH queries retain strict edges.
Discard misses/behind/near intersections and write actual radial near/distance
reverse depth plus existing cached outgoing RGB. Nearest triangle wins. Same52/
208active cells, albedo/budgets/photons/isolate semantics and cache layout. Projection
switch invalidates view only; source unchanged. Additional overdraw/local triangle
intersection cost is measured, not scene traversal or stochastic diffuse tracing.
Test near-floor half-disk coverage, crossing/behind/near/occlusion, conservative
bounds and native boxes/tendrils A/B with fixed camera, setup timing and cache reuse.
Spike only, no core/newIDs/fullsuite or production approval changes.


Hemisphere defaults update (owner authorized 2026-11-24): initial hemisphere
settings and matching HTML controls select fisheye projection and total8x8 map
resolution. Cube and16x16 remain selectable. This supersedes earlier cube/16
hemisphere defaults only; the initial indirect mode remains reference path tracing.
Self-reviewed as an unambiguous spike configuration change; no new IDs/core/API.


Hemisphere isolate view (owner authorized 2026-11-24): optional hemisphereIsolate
checkbox, default false, applicable to hemisphere-maps indirect mode. Show only
the integrated hemisphere-map contribution, including enabled planar secondary
light and photon illumination baked into source patches, excluding separately
added receiver photon irradiance, direct lighting and camera-visible environment/
emitter reflections. Retain actual camera prefix throughput, receiver albedo/PI,
center-map depth gate and four-camera AA. Invalid/missing map paths return black.
Preserve combined cached irradiance for full view and store map-only irradiance
in a second pixel bank:32B/pixel total, no new binding. Isolate switches render
pipeline only; reuse both source and view caches. Source/mode changes preserve
existing invalidation rules. UI disabled outside hemisphere mode; no new production
IDs/API or status. Focused GPU known-contribution/black/prefix fixtures, native
cache reuse/off pixel restoration and limits/lifecycle regression; fullsuite excluded.


Original-surface lighting experiment (owner authorized 2026-11-24): optional
hemisphereOriginalNormals toggle, default false. Hold proxy positions/topology,
map projection/resolution and visibility geometry fixed. Cache diffuse patch RGB
from four deterministic original-surface samples instead of one proxy centroid.
Collapsed diffuse BVH clusters use four equal-area-CDF strata of original triangle
centroids, with normalized averaged original vertex shading normals, aligned to
original geometric normals. Uncollapsed triangles use four interior barycentric
samples of each subdivided patch with original interpolated normals; analytic
BALL patches sample the corresponding analytic surface/radial normal. Use original
geometric normals for shadow offsets, retain existing16light strata/full shadows
and photon bank gathers at sample locations. Shade each sample before averaging,
never average normals before lighting. Patch albedo stays the existing averaged
color to isolate orientation/position effects. Two-sided cache aligns sample
orientation with proxy side using sign(dot(originalGeometric,proxySideNormal));
keep original geometric normal for offsets, fall back to it for degenerate shading
normals and align shading to its hemisphere. no directionally exact energy-preservation claim.
Sample data uses temporary source-lighting binding in place of receiver scratch;
no new bindings/persistent per-pixel maps. Toggle rebuilds source lighting+view,
not geometry shapes. Keep mirror cache/tint/path partition and all old defaults.
CPU unchanged geometry/sample provenance+normals/determinism tests, analytic GPU
flat-equivalence/tilted-normal light-response and native scene A/B required.
No full suite, core/API/new IDs; production Draft and throwaway spike only.


Planar secondary-light experiment (owner authorized 2026-11-24): optional
hemisphereMirrors checkbox, default false, requires mesh-photons (emitter class
stays excluded even for zero estimates), supported for planar-panel scenes
without reflective tendrils. Keep analytic camera/shadow/photon transport unchanged.
Mark planar mirror proxy patches using finite panel groups/tint; native BALL
mirrors stay black in these maps. In marked mirror cells, trace a deterministic
proxy-BVH direction to the first finite planar panel, reflect once, then fetch
cached outgoing diffuse patch radiance or environment on escape. A second mirror
returns zero. Suppress reflected emitter before any secondary diffuse/environment
hit because receiver photons already cover that class. Mirror tint applies once.
Require B>=receiverDepth+3; source photon banks limited to B-depth-4. Existing
receiver photons and ordinary map shading remain separate. Reuse same patch
lighting, build compact proxy BVH once per geometry cut; toggle invalidates only
view. Store BVH nodes/indices in one extra buffer, keep <=8 storage bindings.
Retain finite panel visibility, direction/depth approximation limits, camera
prefix depth gate, cancellation and device-limit cleanup. Source/reflection hit
geometry is simplified, so leaks/darkening and coarse directional quadrature remain.
Focused CPU metadata/BVH, actual GPU emitter suppression/tint/depth/escape/source
fixtures and native scene quality+toggle-cache checks; no full suite/newIDs/core.


Scene expansion (owner authorized 2026-11-24): enable hemisphere maps for every
existing scene, retaining full analytic BALL camera/shadow/photon intersections.
For indirect raster geometry only, approximate native balls with deterministic
8-latitude x16-longitude triangles (skip degenerate pole triangles); diffuse ball
patches use existing subdivision/lighting, mirror ball patches stay opaque black
with separate photon caustics. BALL-containing BVH nodes do not collapse.
Extend homogeneous triangle BVH cuts to diffuse clusters as well as mirrors;
internal diffuse clusters within selected extent use area-weighted average RGB,
coherent oriented rectangles or bounds fallback. Never merge diffuse and mirror
materials. This deliberately approximates diffuse visibility, normals and area,
can leak/darken/change energy; no physical equivalence claim. Preserve200k output
triangle/device limits and cancellation. Remove scene-specific20k/BALL guards,
keep shadow-rays/BVH/projection/caustic compatibility guards. Scene entry still
restores reference modes; selecting maps auto-selects mesh photons for any mirror
scene, including mirror BALL scenes. Focused CPU cluster/BALL and native all-scene
finite rendering/cache/control checks; no full suite or core changes/new IDs.


Pixel-map follow-up (owner authorized 2026-11-23): replace four subpixel receiver
maps with one center-camera receiver map per image pixel, for cube and fisheye.
Keep four actual camera rays for direct lighting/geometry/mirror antialiasing;
share only cached indirect irradiance, applying each ray's throughput/albedo.
Store RGB plus receiver depth+1 (zero means no receiver), 16 bytes/pixel;
48-byte receiver scratch/pixel, one capture layer. Consume cached light only at
matching first-diffuse depth and when remaining budget permits; otherwise zero
indirect, never stochastic fallback. Same-depth surface discontinuities may leak
or darken at edges; center misses omit indirect for other camera hits. This is
an accepted pixel-frequency approximation, no neighbor-pixel sharing. Preserve
source cache and view invalidation, cancellation, normalization and photon banks.
Verify pixel allocation/count, center ray and four-camera sharing source hooks,
GPU fixtures and native mode/cache/quality/timing. Spike only, no new IDs/core/API.


Direct fisheye follow-up (owner authorized 2026-11-23): add optional hemisphere
projection cube/fisheye; keep cube default/control. Fisheye renders one total
8x8/16x16 cosine-projected disk per receiver. Accept straight projected edges,
interpolated radial reverse depth and coverage error; no adaptive subdivision.
Clip each input triangle to local z>=0.0001 (existing EPSILON) before normalizing
vertices; emit up to two straight triangles. Clamp radial depth to near/max(distance,near).
Straight footprints can miss even the disk center for large enclosing triangles;
accept and measure this extra coverage/mean bias explicitly. Discard outside disk. Reduce directly
with PI*mean active disk cells. Reuse existing lighting, photon separation/budgets,
view cache/cancellation. Projection changes invalidate only view, not source.
Use a compact 8x8-tile scratch atlas for <=64 receivers, versus cube20x16tiles.
Expose projection selector and diagnostics. Focused actual-GPU clipping/radiometry,
mode/cache checks and native image/timing comparison; no full library suite.
Production remains Draft, no new requirements/API/core changes; throwaway spike.


Per-hit hemisphere raster experiment (owner authorized 2026-11-23): optional
`hemisphere-maps` indirect mode, spike only, production stays Draft; no new
production requirements, APIs or DSL changes. Keep reference transport available.
Focus on diffuse illumination approximations, not equal physical path coverage.

Generate a temporary 8x8 or 16x16 cosine-projected RGB hemisphere at every first
visible diffuse receiver, including camera-side mirror prefixes. Four fixed 2x2
camera positions match the existing mesh reference. Use five raster cube faces
per receiver in bounded batches, depth testing nearest simplified geometry;
require the optional WebGPU clip-distances feature for hardware tile-frustum
clipping, reject/disable this experiment when unavailable. Use reverse-Z depth
(near/z, clear0, greater) to preserve ordering for side-face triangles spanning
the eye plane; keep explicit near/far clip distances. This is a separate
hemisphere scratch atlas, not resumption of the prior shadow-atlas experiment;
reduce to irradiance and immediately reuse scratch. Retain only four RGB+valid
records per pixel (64 bytes/pixel), never persistent per-pixel directional maps.
No stochastic diffuse ray continuation or fallback in this mode. Direct lighting
and sharp camera-side mirror transport keep the original full geometry.

Compare two indirect-only geometry approximations: opaque bounds for mirror-only
BVH clusters, or oriented area patches for sufficiently coherent mirror clusters
with bounds fallback. Coherence is magnitude of summed area-weighted geometric
normals divided by total area, threshold >=0.9. Split mirror clusters by the
largest AABB edge using a selectable world-space extent
(coarse 0.4, medium 0.2 in normalized scene coordinates); never merge mixed
materials. Bounds deliberately over-occlude; patches may under-occlude. Keep
large studio diffuse surfaces and subdivide to bounded patches (max edge 1.5 times the selected extent, 0.6/0.3),
with deterministic centroid-cached outgoing lighting on both sides. Oriented
patches are two triangles forming the projection of the cluster AABB onto the
plane through its center with the averaged normal; no radiance/energy scaling
by geometric area. Reject more than 200,000 output triangles or device limits,
never truncate. Initial restriction (superseded by Scene expansion above): the first geometry cut supported reflective tendrils and triangle
scenes with <=20,000 source triangles; reject/disable larger non-reflective mesh
scenes before setup, rather than attempting an unbounded diffuse-patch expansion.
Report
original/proxy triangle counts and cache memory. Reject native BALL scenes in
this first experiment; existing modes keep their behavior.

Shade source diffuse patches with 16 fixed sphere-light strata and exact full-BVH
shadow visibility, plus optional existing mesh-photon irradiance in four depth
banks. Geometry/color/normal reduction is for diffuse transport only; all direct
camera/shadow/photon intersection still uses full geometry. Mirror proxy fragments
are opaque black in hemisphere maps: their concentrated emitter contribution is
supplied separately by photons at the receiver. Source diffuse patches may also
include photon lighting, thus integrating a second-diffuse receiver's caustics
without random discovery. Do not count reflected-emitter lighting twice. Mirror
reflection of diffuse objects/environment inside maps is omitted initially;
background uses existing environment. This is biased finite quadrature, not full
recursive transport or an unbiased estimator. Cell-center thin-feature aliasing,
patchy lighting, simplification leaks/darkening remain possible.

Respect the interaction budget per camera receiver: background/one additional
diffuse hit needs one remaining interaction; receiver photon banks need k+2
interactions including the receiver; source-patch photons need k+3. A budget-1
receiver has direct light only. Integrate cube samples using a cosine-projected
disk with normalized equal weights for active center-inside-disk cells: irradiance
is PI times mean radiance, outgoing diffuse is receiver albedo times that mean.
GPU batches contain at most 64 receivers (320 face instances); fence each batch.

Support shadow rays/BVH and caustic modes `paths` (direct-lit source geometry,
no reflected emitter estimate) or `mesh-photons`; disallow isolated/other caustic
modes and denoising atomically. UI explains restricted path coverage and supports
map size 8/16, bounds/patches and extent coarse/medium. On choosing hemisphere
maps with mirrors, UI selects mesh photons; API callers explicitly set the pair. Scene changes restore reference indirect
transport; disable unsupported caustic/shadow choices and gathering controls while
hemisphere maps are active.
Maps do not depend on diffuse sample count. Reuse source lighting across camera/
resolution/budget/map changes; key by geometry, light/color/radius, shadows/seed,
photon generation and simplification. Rebuild receiver view for camera, resolution,
budget, map size or source change. Changing samples only reuses both caches.

CPU construction yields and checks revision between chunks. GPU setup uses fenced
small batches with revision/disposal checks, never publishes partial source/view
caches and releases temporary buffers/textures on cancellation/failure/disposal.
Report source CPU/build/lighting and map setup wall/GPU, submissions, persistent/
peak scratch bytes and reuse after completion, not per-sample DOM updates.

Focused verification plan: CPU material separation/subdivision/proxy bounds and
coherence/determinism/invalid inputs/cancellation checks; actual GPU constant-color
hemisphere integration, depth occlusion, source direct/zero lighting and depth-bank
budget checks; browser modes/control guards, first-diffuse camera prefix, finite
output, sample-count/cache reuse, camera/budget/map invalidation, cancellation/
disposal and unchanged default fingerprints. Compare two-seed finite-reference
outliers, mean/RMSE, approximation differences and setup cost on reflective preview
and full native scene where practical. No full library suite; no speedup claim
without measurements. Independent spec review completed; factor-PI, coherence, extent, patch footprint
and batch/triangle bounds clarified before code.

Mesh/multi-reflection photons experiment (owner authorized2026-11-22): add opt-in
mesh photon/full-path and isolated views for reflective tendrils, keeping original
sphere-only and unified single-mirror256-target modes unchanged as controls.
Reuse current private perfect-mirror triangle/BALL transport and diffuse gather;
no core/DSL/public API changes or new IDs; production Draft, spike-only code.

Scalable sampling includes every nondegenerate reflective triangle and analytic
mirror BALL. Keep existing area/cone proposals, finite-emitter/point convention,
mirror tint, exact selected-first-hit visibility and all-launch normalization.
Build typed target tables with90% size/distance importance+10%uniform (uniform
fallback when weights sum zero). Compute cumulative probabilities in float64,
round CDF boundaries to float32 once, use differences of stored boundaries as
actual target probabilities; reject nonpositive/invalid probabilities. Select
with logarithmic upper-bound search on GPU, no per-photon linear target scan.
Explicit1,000,000 target guard plus device-buffer limits; no silent truncation.
Build CPU targets in bounded chunks with revision/cancellation checks/yields;
report target bytes/build time separately. Retain one complete typed target table
for unchanged geometry/light position/emitter radius; seed,photon budget,gather
radius and index-format edits reuse it. Clear it on geometry changes/disposal;
only complete current CPU builds publish this metadata. Report reuse explicitly. Existing256-target controls retain
old sampler/distribution/limits. Full reflective tendrils must consider all455,048
reflective faces, skipping only proven degenerates, not a proxy subset. Geometry remains full fidelity.

After sampling the first mirror, reflect through up to4 consecutive ideal mirror
surfaces, multiplying each tint once. Deposit only at the first diffuse receiver;
stop on escape/emitter before geometry or budget. Record reflection depth1..4.
Use bounded1024-launch GPU chunks/fences/revision checks for this mode, keeping
legacy4096 chunks. Camera paths still trace ideal prefixes/sharp emitter images.
Replace exactly first diffuse ->1..4supported consecutive mirrors ->emitter after
any camera ideal prefix, suppressing only that stochastic emitter contribution
including zero cache estimates. Later diffuse and>4mirror light chains stay traced.
Respect per-ray render surface budget: at first diffuse indexb and budgetB, allow
only photon depths<=min(4,B-b-2), with no contribution when fewer than1 remains.
Keep matching reference/isolated modes, fixed2x2 camera, one-bounce integrator and
denoise behavior; do not add the old single-mirror/virtual estimator on top.

Reuse existing hash-grid/index/kernel per depth, pack4 depth banks into one world
buffer with a private dispatch header. No extra shader storage binding and no
per-triangle lighting map. Photon records retain48B each after indexing; depth is
implicit in the bank. Retain flat/indexed controls and exact-cell filters. Gather
only eligible banks. Shared firstDiffuse helper exposes camera-prefix depth for
view capture. New mode view key includes surface budget (world photons independent
of it); samples/denoise/integrator reuse views, budget/camera/size/world changes
invalidate. Legacy budget reuse remains unchanged. Same64B/pixel final gathered
view (3MiB256x192),<=8 storage bindings including denoise, revision-safe complete
publication/cancel/dispose. Gather-only profiler remains a primary-surface
benchmark, applying the selected depth budget but excluding prefix traversal.

Expose new mesh family separately; enable it on planar/BALL/reflective-tendril
scenes. Existing256-target photon modes remain disabled on dense reflective meshes.
Path tracing remains default on scene entry. UI explains1..4lighting reflections,
remaining-budget filtering and approximation/finite-radius bias. Native quality
comparison reports emission/target/index/view/sampling costs and convergence
against independent high-sample fixed-camera reference; no unbiased/speed claim.

Focused acceptance: CPU>256 targets/typed probability sums/tiny and edge-on weights,
CDF boundaries/caps/overlap/cancel,4bank records/index/normalization; actual WGSL
binary selection and depth gathers,1/2/3/4reflection energy/tint and5th rejection,
finite emitter/blockers,per-ray depth budget and camera-prefix weights; exact
path-class decomposition and>4/later diffuse preservation. Browser cache vs per-hit,
budget invalidation with world reuse,samples/denoise reuse,scope switch,odd sizes,
cancellation/disposal. Preserve old photon/gather/planar fixtures where touched.
Use tiny/preview software scenes and native full reflective tendrils; no full
library suite per owner. Record observed bias and remaining fireflies honestly.

Reflective tendrils scene experiment (owner authorized2026-11-22): add full and
preview presets with silvery perfect-mirror tendrils and the existing reflective
floor/back panels; keep studio floor/wall outside those panels diffuse. Add two
diffuse side cards for reflection contrast after full-render inspection showed
mostly dark-environment reflections. Cards are ordinary lit geometry, not emitters;
old scene studio geometry remains unchanged by default. No sphere
in these presets. Use the existing triangle mirror material/geometric reflection
normals; preserve source geometry, winding, smooth normals, weights/alpha/bones,
normalization and camera target. Override only private packed tendril material
and RGB reflectance(0.95); studio surfaces keep their original colors/materials.
No new DSL/material/backend feature, no core/shader change, no new requirement
IDs. All code stays in the spike; production spec remains Draft.

Remember the original tendril triangle count before studio append to delimit
material assignment; panels appended last have their own count/range. Report
reflective model triangle count separately from the four planar panel triangles.
Existing presets remain unchanged. Restrict planar virtual grouping to the panel
suffix for these scenes, retaining absolute packed triangle indices; reflective
mesh triangles are still intersected/reflected normally and can occlude either
connection segment. Do not misclassify thousands of noncoplanar tendril faces as
supported planar virtual-light groups or silently discard them from geometry.

Scene entry resets to shadow rays,path tracing,8surface interactions,caustic
mode paths,default indexed photon-gather setting. Synchronize controls with that
accepted state. Allow paths/one-bounce and planar virtual-light/reference modes,
but reject unsupported map/proxy/probe combinations atomically and disable their
UI options, as for current analytic-ball restrictions. Legacy estimated photon
modes are unavailable: full and preview reflective meshes exceed256 targets.
Keep the256-target cap; never silently select only a subset of mirror triangles.
Unified fixed-camera path references/isolated stochastic views may remain usable
because they do not build photon targets. Reset incompatible settings when
entering these scenes and restore ordinary controls on leaving.

Focused acceptance: CPU packed-range checks prove only model triangles change,
neutral reflectance and unchanged attributes/input, four panel tags and diffuse
room/cards preserved; bounded planar grouping returns two panels with absolute indices
and default grouping behavior is unchanged. Browser both-loop reduced scene
renders finite nonzero radiance, correct mirror counts/default controls, budget
changes/mouse orbit, supported planar mode and atomic unsupported-mode rejection;
scene round-trip restores normal controls. Native full-detail render and snapshot
inspection confirm visible mirrored tendrils/panels, with no smooth-curvature or
firefly-removal claim. Focused checks only,no full library suite; preserve prior
spike/core/user changes and legacy/atlas files.

Unified mirror photons experiment (owner authorized2026-11-22): add opt-in
all-mirror photon/full-path and isolated contribution modes. Preserve existing
sphere-only photon modes and planar virtual-light modes as comparison controls;
paths remain default. Add full/preview tendrils presets containing both native
mirror BALL and existing finite planar panels, composing geometry additions
without losing material tags, primitive ranges or original tendril scale. Keep
all code under spikes/, production Draft, no new requirement IDs/core/public API.

Scope replaces exactly first diffuse -> one supported mirror (planar triangle
or analytic BALL) -> emitter after any ideal camera mirror prefix. Reuse shared
first-diffuse traversal, tint/budget rules, denoise ordering, world spatial index,
fenced64x8x4 gathered view, and existing one-path-per-sample fixed camera cycle.
Unified comparisons always use that fixed camera pattern. Suppress only the
matching single-mirror stochastic emitter term, even with zero estimate. Direct,
ordinary sharp reflections, later diffuse and longer light-side mirror chains
remain traced. In particular, enabling both target types does not claim to cache
planar+spherical two-reflection illumination. No simultaneous planar virtual
term is added in unified mode. Existing non-unified path classes remain unchanged.

One shared total launch budget selects among native mirror balls and nondegenerate
tag1 triangles, with deterministic90% size/distance importance+10% uniform mixture;
max256 total targets, normalized nonzero probabilities with float32CDF differences.
Use uniform probabilities when all importance weights are zero.
Sphere targeting retains its current cone sampler/weights. For a triangle, sample
uniform area using square-root barycentrics. Convert area PDF to solid angle:
reciprocal directional PDF=A*abs(dot(normal,-direction))/distanceSquared. Flux is
I*emitterFactor*reciprocalPdf/(targetProbability*totalLaunches), with emitterFactor
4*cosEmitter for a finite sphere emitter or1 at the point-light limit; apply mirror
tint once. Retain geometry visibility/selected-first-hit rejection, reflected
emitter stop, and deposit only at the immediate diffuse receiver. Do not renormalize
by accepted deposits. Reject emitter overlap with finite mirror targets; skip
zero-area mirror triangles. Coplanar edge-on proposals have zero contribution.
Triangle winding must not change energy for the existing two-sided mirrors.

Target table continues using existing index/probability/CDF ABI; no extra per-hit
buffers. Cache key includes target scope, so switching sphere-only/all-mirror
cannot reuse the wrong world cache. One combined gathered irradiance per camera
stratum retains64B/pixel and<=8 storage bindings with denoise. Keep world/view
invalidation, current-revision publication and disposal semantics. UI exposes
both old/new scopes only where scene mirror capabilities permit, supports planar-
only unified scenes, and resets incompatible settings on scene changes. Report
sphere/planar target counts and setup costs on completion only.

Focused acceptance: CPU target probabilities, caps/degenerate/edge-on/overlap
checks and composed geometry tags/ranges; actual WGSL planar photon energy against
analytic finite-panel point-light solid angle, area-emitter/two-sided/subdivided
panel consistency, both-segment blockers, immediate-mirror rejection; planar and
sphere single-mirror class substitution, zero cache/prefix tint/budget, preserved
longer chains. Browser planar-only and mixed presets, flat/indexed and fixed/cached
agreement, scope-switch invalidation/reuse, odd sizes, denoise, cancellation and
old sphere/probe/BALL regression as relevant. Use reduced-detail software scenes,
focused checks only (no full suite). Native full mixed tendrils compares low-sample
paths with unified photons, independent high-sample finite reference and both
seeds, plus planar virtual vs photons on planar-only scene. Inspect smoothing/
leakage and report bake/view/sampling costs separately; no speed/unbiased claim.

Tendrils spherical-mirror experiment (owner authorized2026-11-22): add full and
preview diffuse tendrils presets with one native analytic mirror BALL on the
existing diffuse studio floor, with a diffuse back wall and no planar mirror
panels. Append a BALL built through the shared geometry builder after studio
normalization, preserving existing tendril scale/camera target and metadata
fallback ranges. Static bone zero only; no core/DSL/public API changes.

Extend spherical photon substitution from primary diffuse to the first diffuse
receiver after any ideal camera-mirror prefix. Replace exactly first-diffuse ->
one analytic mirror BALL -> emitter, subject to bounce+2<surface budget. Apply
receiver albedo/pi and accumulated camera throughput once, suppress matching
stochastic light hits even for zero cache values, and preserve later diffuse or
longer light-side mirror paths. Keep existing point-light convention. Reuse the
shared firstDiffuse traversal for view capture; stop on emitter/miss and cap at8
surfaces. Cache receiver irradiance without camera-prefix attenuation. Denoise
instruments transport before helper sources are appended. Original reference
paths stay default and all cache modes remain opt-in.

Reuse the shared view cache with64x8 pixel tiles times4 camera strata for photon
capture too, bounding dense-tendril preparation with per-tile fences/revision
checks and complete-only publication. Same64 bytes/pixel budget and<=8 storage
bindings. Keep indexed/fixed per-hit controls for estimator comparison. Existing
world-cache independence, invalidation, budgets and direct-shadow semantics stay
unchanged. Do not change the gather estimator merely to hide sparse photons:
measure existing0.1/0.2 radii and65,536/262,144 launches, report smoothing bias and
possible light leakage on nearby branches. No claim that a finite radius can
resolve arbitrary thin/disconnected geometry.

Focused acceptance: scene has one tag3 native slot, diffuse tendrils/floor/wall,
no fallback double intersections; actual WGSL verifies prefix tint, eligibility,
zero estimate, emitter termination and first receiver after analytic mirror;
per-hit/cached first-diffuse images agree for sample prefixes and odd dimensions;
path-class decomposition preserves unrelated light. Old photon/gather/BALL and
planar checks remain valid. Native full-detail comparison uses independent
high-sample fixed-camera reference, low-sample seeds0/1, denoise off, reports
firefly/error metrics plus bake/view/sampling costs separately. Inspect images
for thin-branch blur. No full library suite; throwaway spike only, production
spec remains Draft and no new requirement IDs.

Planar reflected-light experiment (owner authorized2026-11-22): target tendrils
with existing floor/back planar mirrors, while keeping the cache independent of
mirror shape. Add opt-in virtual-light per-hit and cached modes, a same-fixed-
camera full path reference, and isolated virtual/cached/stochastic reflected-light
views. Preserve default paths and prior raster/probe fingerprints. Spherical
photon modes were subsequently extended by the spherical-tendrils experiment above.
Support shadow rays with paths/one-bounce; reject other map/proxy/probe combinations
explicitly. No production status/IDs/core/public API changes; focused spike checks.

Scope is first diffuse hit after zero or more ideal camera-side mirror bounces,
followed by exactly one supported planar mirror and the emitter. Add receiver
irradiance times albedo/pi times accumulated prefix throughput once, only when
bounce+2<surface budget. Suppress exactly the matching stochastic emitter path;
zero estimates do not fall back. Preserve direct, later diffuse, longer reflected-
lighting chains and ordinary sharp primary reflections. Budget1 remains the same
as its fixed camera reference. Camera prefix may already contain analytic BALL;
this creates a route for later curved-mirror light solvers without a new cache.

Reflect receiver origin through each finite mirror plane, sample the real sphere
light from the virtual receiver, reflect directions back, and validate mirror
footprint/first-hit identity plus both visibility segments in the full BVH.
Transport blockers remain enabled when direct-shadow checkbox is off, matching
path tracing. Apply mirror tint once; point/<=EPSILON emitter convention handled
explicitly (stochastic reference cannot discover a point emitter). Use4/16/64
strata (initial4 after native quality/cost comparison), deterministic per-pixel/camera/plane/seed Cranley rotation.
This reflected-light budget is independent of diffuse sample count. No photon
radius blur or simplified geometry. Preparation cost through dense tendrils must
be measured separately and amortized, not claimed free.

Group only contiguous equal-material triangles whose all three vertices lie on
the same plane within tolerance; shallow bends must remain separate. Factor
planar mirror grouping and virtual sample math out of existing probe
implementation, preserving its original64-stratum/grazing-cell/shadow conventions
and regression fixtures. Factor photon gather view storage/lifecycle into a generic
view-irradiance cache with injected transport source/constants/entry; keep photon
wrapper/API behavior. Reuse 2×2 fixed camera cycling, binding7 RGB vec4 storage,
<=8 storage buffers with denoise and device-limit guards. Trace camera prefix
through at most8 surfaces to the first diffuse receiver in the view capture;
cache unattenuated receiver irradiance and apply prefix throughput in transport.

Cache capture uses64×8 pixel tiles ×4 camera strata, at most one submission/tile
with completion fence and revision check, preventing one full-frame dense-BVH
visibility kernel from exhausting the device watchdog. Uniform snapshots/offsets
must not race subsequent submissions. Publish only after every tile completes;
free cancelled scratch and keep previous valid state unpublished to new views.
The per-hit virtual-light comparison is explicitly limited to128×96 and at most16
light strata (configure/resize guards and disabled incompatible choices), so it
cannot bypass tiling via an expensive full-frame kernel. Higher resolutions and
64 strata require cached mode. Scene changes reset active planar modes to paths;
resize rejection preserves accepted state. Expose builds, bytes,
submissions/GPU setup time and reuse on completion only.
Skip expensive cached preparation for surface budgets below3, where this path
class cannot contribute; existing cached values may remain retained for later.
Cache key includes geometry, view, size, light/radius/seed and reflected-light
sample budget; samples/bounces/denoise/paths-vs-one-bounce reuse it. First diffuse
prefix search is independent of render budget; render eligibility enforces budget.

Test grouping noncontiguous/material-separated mirrors, analytic point-light
energy, finite footprint, both-segment blockers, grazing and facing orientation,
first-diffuse prefix/mirror tint and no-double-count class substitution, zero
cache, budget1, same-camera per-hit/cached prefixes1/2/3/5/8, denoise/odd sizes,
reuse/invalidation and active-tile cancellation/disposal. Keep old probe/photon/
BALL/ray/circular fingerprints. Native full tendrils compares low-sample quality
against independent high-sample path reference, multiple seeds, denoise off;
report first bake and warm sampling separately. Add a reduced-detail tendrils
mirror preset for software checks. Leave spherical/curved lighting solver for
later, but share geometry traversal, prefix/cache infrastructure rather than
hard-coding planar assumptions into storage.

Photon gather optimization experiment (owner authorized2026-11-22): preserve
flat per-hit gathering as a reference. Exact-cell indexed gathering becomes the
per-hit default after paired warm measurements show benefit. Compare indexed gathering and
earlier squared-distance/normal rejection; keep improvements only with measured
benefit and estimator agreement. Add separate gather profiling (capture primary
hits once, time repeated gather-only passes), without mutating accumulation.
Measurements distinguish profiling/setup/trace; no per-sample DOM updates.

Optional cached gathering precomputes irradiance at a fixed2×2 subpixel pattern,
then cycles diffuse samples across those four camera hits, one path per pixel
per diffuse sample (not four). Uniformly average cached samples in the limit;
partial nonmultiples-of-four are prefix averages. Capture/gather once per view,
not per diffuse sample. Keep baseline stochastic-jitter mode selectable; fixed
camera sampling changes antialiasing and needs silhouette/primary-mirror tests.
No interpolation between surfaces. Both photon-full and photon-only views reuse
these values, surface budget1 remains unchanged relative to the same fixed
camera pattern. Cached mode only active for photon-based caustic modes.

Use the existing unused shadow-map storage binding7 in ray-only photon mode for
four RGB irradiance/valid vec4s per pixel (64 bytes/pixel,12 MiB at512×384), so
bindings stay <=8 including denoise. Photon world cache remains separate and
camera-independent. Rebuild gathered values for camera/size or photon cache
revision changes; reuse samples/bounces/denoise/paths-vs-one-bounce changes.
Revision-safe publication and cancellation/disposal. Check storage/texture/device
limits and never silently downgrade sampling. UI exposes reference/indexed/cached
options plus a per-hit fixed2×2 control for comparisons without changing camera
sampling. Fixed pattern applies to all primary rays, including reference/mirror/
background rays. Reports gathered cache bytes, builds, GPU setup time and reuse.

Index stores contiguous exact-cell groups per bucket with cell coordinates and
photon range; records keep assigned cell coordinates to avoid f32 reclassification.
Do not scan unrelated photons when a cell group fails. Radius/kernel/normal/plane
semantics and no-double-count path class remain unchanged. Preserve stable per-cell
order; floating summation reordering can differ by small rounding only. Validate
against flat reference with absolute+relative tolerance, including forced hash
collisions and positive/negative cell boundaries. Exclude via squared distance
and normal before sqrt; conservative cell culling only if it proves beneficial.

Focused checks cover flat/indexed equivalence, gathered values vs direct lookup
at the same four hit locations, one-path sample counts, cycle/nonmultiple budgets,
view/light/geometry/size invalidation and samples/bounces/denoise reuse,
cancellation/disposal, odd resolution and fixed-pattern edges/mirrors. Compare
native NVIDIA1/8/64 spheres with timing off/on and gather-only timing, caustic
quality against existing reference and equal-sample stochastic jitter. No full
library suite for spike work; no core/DSL/public API or atlas changes.

Photon-caustics experiment (owner authorized 2026-11-22): add optional separate
caustics selector (paths/reference default, photon cache, isolated path-caustics,
isolated photon-caustics). Remains throwaway code in spikes/, no production
requirements/status/public API change and no atlas revival. SPEC-0210's native
shape contracts remain unchanged. Use spec-authoring/conformance checklists and
independent design/code review; focused checks only per owner's spike workflow.

The original experiment scopes camera->primary diffuse->one analytic mirror
BALL->spherical emitter (and point-emitter limit); the spherical-tendrils follow-up
above extends its receiver scope through ideal camera mirror prefixes. Preserve direct lighting, other indirect
paths, primary mirror paths and longer mirror chains. Cache replaces this path
class, including a zero estimate where no photons land; never adds it to the
same stochastic emitter-hit contribution. Apply only with surface budget >=3.
Diagnostic modes show just this contribution and require denoise off. Normal
cache mode supports shared denoise instrumentation. Require shadow rays and
paths/one-bounce mode, at least one reflective BALL, at most256 targets and a
light not overlapping a target. Other experimental map/proxy/probe modes remain
separate. Transport intersections retain blockers even when the direct-shadow checkbox is
off, matching the reference path tracer (that checkbox controls direct shadows).

GPU bake uses fixed deterministic photon slots, bounded4096-launch chunks and
existing analytic/BVH transport. Emit uniformly over spherical light area,
choose a BALL with positive normalized approximate solid-angle importance
(90% importance plus10% uniform, using the actual Float32 CDF interval PDF), and
sample its cone uniformly in solid angle from that emitter point. Reject rays
whose first scene hit is not the selected BALL; this partitions overlapping
cones by first-hit target, rather than double-counting them. For N total launches,
store flux Le*cosEmitter/(pArea*pTarget*pCone*N), i.e.
4*I*cosEmitter*coneOmega/(pTarget*N); radius<=EPSILON uses the point-emitter convention
I*coneOmega/(pTarget*N), matching the reference emitter-hit threshold. Reflect exactly, deposit only at the first diffuse
receiver (not another mirror/emitter), with finite position, normal and flux.
Include mirror reflectance. Normalize by all launches, including rejected ones.
Both segments always use full scene visibility, including other balls and triangles.

One bounded GPU readback per chunk, measured separately, feeds deterministic CPU
spatial hashing/sorting and compact upload. Start with budgets16384/65536/262144
(default65536 total launches); programmatic integer budgets1..262144 permit
constant2048 launches/ball at1/8/64 targets. One shared world-space cache, no per-ball/per-pixel
hemisphere maps. 48-byte photon records plus bounded power-of-two hash buckets;
cell size equals gather radius. Store assigned cell coordinates in record padding
and a Float32 inverse-cell multiplier in the header, matching query arithmetic
without reclassifying deposits with GPU division. Test positive/negative cell
boundaries explicitly. Query27 neighboring cells, filter exact requested cell (hash collisions cannot
count twice), radius, normal alignment >=0.95 and tangent-plane distance
<=max(0.0004,0.1*distance). Normalized disk kernel
3/(pi*r^2)*(1-distance/r) inside radius; receiver albedo/pi applies once.
Radius choices0.1/0.2/0.4 (default0.2 world units). Radius biases/blurs caustics;
fixed budget is shared as sphere count grows. A zero cache does not trigger
stochastic fallback for the replaced class. Point light has no stochastic emitter
hit reference; cache still estimates its reflected transport.

Reuse on camera/resolution/samples/bounces/denoise changes; invalidate geometry,
world lighting/radius/seed/shadows and photon budget/gather radius changes.
Publish only complete current-revision builds, retain no cancelled partial cache,
free scratch/readback resources on cancellation/disposal. Queue work is bounded;
readback/sort and GPU bake costs reported separately, DOM updated on completion.
Cap all buffer allocations to device limits; no silent photon dropping/overflow.
Add1/8/64 mirror-ball presets, preserving existing BALL fixture. Test targeted
power normalization, first-hit blocking, radius kernel, plane/normal rejection,
cache reuse/invalidation/cancellation, denoise and unchanged default fingerprints.
Measure fixed-total and scaled-total budgets at1/8/64 spheres. Compare isolated
and full-image brightness/error/outliers to independent high-sample reference,
multiple seeds and denoise off; report smoothing bias and no universal speed claim.

Native BALL spike follow-up (owner authorized 2026-11-22, SPEC-0210): consume
optional analytic primitive metadata, suppress each fallback triangle interval,
and insert a single bounded native ball into mixed traversal order. Primary,
shadow and mirror rays share analytic sphere intersections and smooth normals.
Add mirror-ball reference scene using BALL, keeping private spike material tags.
Start with shadow rays/paths/one-bounce/denoise; reject cached-map/proxy/probe modes
for native balls explicitly, leaving planar-only approximations unchanged. Existing
triangle-only scene fingerprints remain the regression oracle. No production
path-tracer scope/status change.

Surface-probe irradiance experiment (owner authorized 2026-11-22): add optional
`surface-probes` indirect mode, default paths unchanged. This isolated spike has
an approximate one-bounce irradiance cache and an exact one-bounce fallback for
receivers without compatible probes. No production status/requirement changes,
ray guiding, photon mapping, temporal history, or revival of the atlas pipeline.

Use 64/256/1024 deterministic world-space surface probes (default64), selected
by triangle-area strata with low-discrepancy barycentric positions; exclude
mirrors/degenerates. Store position, normal, irradiance and metadata in four vec4s
(64 bytes/probe), with a bounded uniform-grid index in the same packed GPU buffer.
Use radius 2*sqrt(total diffuse area/probe count), grid cells at least that radius, enlarged to keep each dimension <=64 and
total grid cells <=262144 (4 MiB cell records). Empty eligible area produces an
empty cache and exact fallback. Header records cell size separately from radius.
At a primary diffuse receiver, blend probes within radius using (1-distance/r)^2
and normalDot^32, normalDot>=0.95 and tangent-plane offset <=max(0.0004,0.1*distance).
Apply interpolated irradiance times receiver albedo/pi. Missing probes fall back
to the existing exact one-bounce tracer. Primary mirror/background and budget1
retain existing behavior. Cache hits terminate indirect transport once, replacing
rather than adding the fallback contribution. Deeper primary-mirror paths keep
the exact one-bounce reference. Denoising remains
compatible through shared transport instrumentation, with no duplicate integrator.

Build temporary 16x16 cosine-projected RGB hemisphere maps serially per probe.
Hardware projection uses five temporary 16x16 cube faces (RGBA32F and depth32F),
then a compute reduction samples those faces into the 16x16 disk (cell centers
inside unit circle, equal normalized projected-area weights pi/activeCount).
RGBA32F avoids half-float overflow for bright emitters. Scratch textures plus
16-byte/cell disk buffer cost 29 KiB, reused for all probes; actual allocations,
CPU preparation, selected triangle totals, GPU bake time and wall time reported.
Face matrices/uniforms/index streams are bounded by a small serial batch; no
per-pixel or persistent directional maps. Disk sampling of diffuse geometry is
an explicitly biased low-resolution approximation, including cell-center aliasing.

Select a receiver-dependent, nonoverlapping BVH cut: retain exact near/large or
incoherent/mirror nodes, replace eligible coherent8–64-triangle clusters only
when boxDiagonal/distance <=0.05 and receiver outside box. Proxy vertices use
area-scaled representative triangles clamped inside node bounds; shading uses
original representative material/normals. Cull only bounds wholly behind receiver
hemisphere. Rasterized nearest geometry writes depth and directly-lit outgoing
RGB with four fixed-budget importance-sampled sphere-light shadow queries per
fragment against full original BVH. This costs more than unlit RGB but preserves
shading/occlusion. Background is the environment; mirror texels black here, with
only their directly reflected emitter contribution treated explicitly below.
Mirror-reflected environment/diffuse surfaces and multiple-mirror lighting are
outside this approximation; primary mirrors themselves remain exact reference.

For every contiguous, coplanar, equal-reflectance mirror triangle group, reflect
probe position across its plane. Groups MUST NOT span interleaved triangles from
another material/plane (prevents overlapping membership/double counting). Then
then use the existing spherical-light sampler there; reflect its sampled direction
back to obtain a direction toward the virtual emitter. Use 64 deterministic 8x8
light-cone strata, independent of image samples. Radius<=EPSILON disables virtual
emission, matching existing non-intersectable point-emitter reflection semantics. Accept only a positive mirror-plane crossing before the sampled emitter,
with a finite-triangle intersection in that mirror group. When shadows are
enabled also require closest full-BVH hit there and exact outgoing visibility
from the mirror to the real emitter. Apply mirror RGB reflectance and cosine,
using the sampler's radianceOverPdf normalization. Deposit weighted contribution
into the corresponding hemisphere cell as its cell-average radiance, preserving
the integrated energy even for sub-cell bright footprints. Ordinary map integration uses center-active disk cells; virtual deposits are
integrated over all256 square cells (including boundary cells with inactive
centers), preserving grazing sub-cell contributions. This is directed source
quadrature (with residual visibility aliasing), not random hemisphere discovery
or an exact analytic raster coverage claim. Respect Shadows toggle for segment
occluders while always enforcing finite mirror footprint and emitter ordering.
Do not count ordinary direct emitter light in these indirect maps.

Reuse baked cache across camera, resolution, diffuse sample/bounce and denoise
changes. Invalidate on geometry, light position/colour/radius, seed, shadow settings,
probe budget, simplification choice. Optional full-geometry reference cut versus
simplified cut; controls label approximation/one-bounce/fallback honestly. Compile
and allocate only when selected; revision guards prevent stale preparation or
cache publication, and GPU scratch is destroyed after completed/cancelled bake.
Keep <=8 storage buffers per stage, including denoise. No hot DOM profiling.

Plan/tests before implementation: CPU deterministic area probes/grid packing,
projection bases, cut coverage/nonoverlap/near-field and material preservation;
actual GPU constant-environment pi normalization, simple diffuse shading,
finite-mirror point/sphere energy and sub-cell deposit, occluded segments and
rejected mirror crossing, interpolation normal/plane/radius and missing fallback.
Add a small light/mirror/floor scene before full tendrils. Browser checks default
fingerprint, optional finite/repeatable/batch equality, exact primary mirrors and
budget1, cache invalidation/reuse across camera/resolution/samples, denoise and
circular-primary integration, atomic settings and cold cancellation/disposal.
Use owner-requested focused spike tsc/Biome/spec/source/browser checks, no full
suite. Independently review spec and conformance; measure native preparation plus
rendering and bright-outlier/error metrics against higher-sample one-bounce
reference before claiming firefly or performance improvement. Keep opt-in if no
net benefit; document unsupported transport/approximation and actual memory costs.


Diffuse denoising experiment (owner authorized 2026-11-21): optional spatial-only
`denoise: boolean` (default false), under the isolated spike. Spike API
`readRadiance(filtered = false)` preserves raw readback by default; true returns
filtered linear RGB means (alpha 1), rejecting when denoise is disabled.
`readDenoiseGuides()` optionally exposes auxiliary records after completion to
measure eligible-pixel coverage outside timed rendering. No production
requirements/status changes. Add a visible checkbox and a raw/filtered readback
choice. Keep ordinary raw transport, direct lighting, mirrors and the default
image unchanged; no temporal history, reprojection, atlas work or dependencies.

Instrument only optional tracing pipelines, retaining the shared transport loop.
For each camera sample whose first surface is diffuse, record the indirect
contribution (total transport minus first-surface direct light) with the same
sample/camera weight and reset rules as raw accumulation. Deferred primary maps
already exclude first-surface direct lighting, so their traced contribution is
entirely indirect; cached direct-light combine remains unchanged. Primary mirrors
and background are never filtered. This applies to paths and both optional
one-bounce modes. Preserve exact reflected transport, even within indirect paths;
spatial filtering is limited to pixels whose first surface is diffuse.

Use one lazy 64-byte/pixel auxiliary record: indirect RGB sums, eligibility,
first primary world position/triangle identity, normal and albedo. Retain the first
sample's guide. Conservatively reject a pixel for the entire accumulation if any
camera/path sample misses, starts on a mirror, changes primary triangle identity,
or changes albedo by more than 0.01/channel or normal dot below 0.95. This may leave
fine tessellation/silhouettes noisy; correctness at mixed surfaces takes priority.
Auxiliary RGB still records primary-diffuse contributions even if rejected, but
rejected pixels and neighbors are always passed through/excluded respectively.

At existing preview/completion cadence only, run one separate 5x5 compute filter
(radius 2, separable binomial weights [1,4,6,4,1], applied as 25 taps). Normalize
indirect sums by raw sample count; demodulate each RGB channel by its primary
albedo, using zero for albedo <= 0.0001; remodulate with the center albedo. Only
eligible neighbors with normal dot >= 0.9 and plane offset
abs(dot(neighborPosition-centerPosition, centerNormal)) <=
max(0.0001, 0.1 * world-distance) contribute; additionally weight by dot^32.
Clamp normal dot to [0,1] before the power. The center always contributes.
Recompose raw mean minus unfiltered indirect mean
plus filtered indirect mean; clamp the reconstructed linear RGB to nonnegative.
Background, primary mirrors, rejected pixels and interaction-budget-1 paths
pass through exactly. A stochastic zero indirect sample remains filterable using
valid neighbors. Never blur the full combined image. Output is a separate 16-byte/pixel
buffer of linear RGB means (alpha 1), suitable for unchanged display conversion.

Do not allocate auxiliary/output buffers or compile optional pipelines while
unused. Reuse buffers across settings; recreate on resolution change, reset guides
with first traced sample after any revision, and destroy on disposal. Use at most
eight storage buffers per tracing stage, including BVH proxies, by adding one
optional group-1 auxiliary binding to the existing base six plus proxy group-2
binding. Preserve baseline layouts and shaders when disabled. Reject non-boolean
settings atomically. Filter preparation/dispatch/GPU timing and memory are exposed
separately; no per-sample filter or measurement DOM updates. Revision guards must
prevent stale async pipeline/preparation/report publication after edits/disposal.

Tests before implementation: source-hook/validation checks; actual-GPU synthetic
flat noisy patch with reduced variance, unchanged constants/direct component,
normal/plane discontinuities, albedo demodulation, zero-albedo safety, mirror and
mixed-hit passthrough; enabled/disabled raw equality and existing ray fingerprint;
batched/repeated determinism; paths/one-bounce/proxy and cached circular primary
integration; atomic settings, resize/camera/scene invalidation, cold replacement/
disposal without timestamp support. Focused spike type/lint/spec/browser checks
only, per owner. Independently review plan and conformance; inspect low-sample
versus higher-sample reference images and measure end-to-end/filter overhead on
native GPU if available. No speed or noise-quality claim before evidence.


BVH diffuse proxy experiment (owner authorized 2026-11-21): add optional indirect
lighting modes `paths` (unchanged default), `one-bounce` (exact-ray reference),
and `bvh-proxies` (approximate one-bounce). Both new modes stop after shading
the second diffuse surface; intervening mirror events consume the existing
interaction budget but retain exact triangle traversal/reflection. Primary rays
and rays leaving mirrors never use proxies. No photon mapping or atlas work.

Build deterministic, area-weighted summaries alongside the existing BVH, lazily
on first proxy use. Retain packed geometry/BVH CPU inputs for this preparation;
report retained/summary bytes and preparation cost. Summaries contain actual
representative-triangle centroid/ID, total area, mean albedo, average geometric
normal/coherence, triangle count and two cached outgoing diffuse RGB values
(front/back). Only mirror-free clusters with 8–64 triangles, finite positive
area and normal coherence>=0.9 are eligible. Degenerate/mixed/mirror clusters
refine. Default tracing allocates no proxy GPU buffer or pipeline.

Proxy shading uses shared diffuse direct-light evaluation and existing exact
shadow queries at a representative surface. Average 1/4/16 light samples per
side (default4) once per lighting revision. This is representative direct light,
not a converged radiosity solution. Its cache key includes geometry, world light
position/color/radius, seed, shadows, shadow traversal and proxy-light budget;
camera/orbit, diffuse sample count, interaction budget and proxy angle do not
invalidate it. Geometry replacement/disposal destroys old resources. Avoid
per-frame DOM counters; report CPU build, cache preparation wall/GPU time and
reuse separately from transport. Pipeline compilation is cold setup, not GPU
transport timing. Cancellation must not publish stale caches/results.

At a diffuse continuation, traverse BVH bounds and refine unless an eligible
node's bounding diagonal/distance is below a selectable angle (0.05/0.1/0.2/0.4,
default0.2 radians). Never substitute a node containing the ray origin. Intersect
its representative tangent plane inside its padded box and use directional
coverage clamp(area*abs(dot(meanNormal,rayDirection))/projectedBoxArea,0,1).
Refine if coverage<0.05, parallel, nonfinite or intersection is outside the ray
range. Compare candidate proxy-plane depth with exact hits/other proxies and
keep only the nearest event; equal-depth exact geometry wins. Skip descendants
only after accepting a proxy candidate, so ancestors and descendants are not
counted together. A proxy terminates that continuation with
coverage*cachedOutgoingRGB+(1-coverage)*environment. Choosing front/back uses
the outgoing direction. The uncovered part intentionally uses environment,
not a reconstruction of farther surfaces. This can leak light/lose thin detail
and is explicitly an approximation, not conservative visibility or full GI.

Compile the new modes lazily from the shared transport source with narrowly
checked hooks for secondary lookup/one-bounce stopping, plus a separate proxy
WGSL module. Preserve the original default pipeline and bind layouts; additional
proxy bindings belong only to the optional pipelines, including deferred-primary
tracing for existing angular/circular maps. Factor direct diffuse evaluation
without changing the existing arithmetic order. No duplicated transport loop.
Unknown modes/budgets/angles reject atomically; non-path indirect modes require
BVH traversal. Show the one-bounce/approximation scope in controls and reports.
Independent spec review approved the experiment before code. Freeze numerical
details: coherence=length(sum(area*unitGeometricNormal))/totalArea; normalize
that weighted normal for coverage. ProjectedBoxArea is
abs(dx)*ey*ez+abs(dy)*ex*ez+abs(dz)*ex*ey for padded extents e. Angular distance
uses box center and diagonal. Equal-depth proxy ties choose the lower node ID,
while exact triangle hits win proxy ties. Include angle-zero refinement and a
nearer exact mirror/triangle witness. Representative ID is the first nondegenerate
triangle in deterministic BVH order; cached position is its actual centroid.
Mean albedo averages each triangle's centroid RGB after clamping to [0,1],
matching existing surfaceAt semantics rather than raw authored HDR/negative RGB.
Any cluster containing a degenerate or nonfinite triangle is ineligible.

Focused tests first: CPU area/coherence/eligibility, deterministic summary
construction, mirror exclusion, representative validity and input preservation;
actual-WGSL coverage/nearest-event/refinement/front-back tests with approximation
witnesses and exact primary/mirror guards. Browser checks preserve old ray/map
fingerprints and mirror fixtures, validate controls, finite repeatable outputs,
sample/budget/camera cache behavior, scene replacement, cancellation/disposal and
timestamps-off. Compare native equal-budget one-bounce rays/proxies on tendrils
and tendrils-mirrors, report setup separately and inspect quality. No guaranteed
speedup or noise improvement. Run focused spike checks only, not the full suite.

Tendrils mirror scene (owner authorized 2026-11-21): add `tendrils-mirrors`,
labelled “Tendrils · full detail + mirrors”. Reuse the unmodified full tendrils
source and existing normalized studio, then append four mirror triangles using
the shared mirror adapter. Place the floor panel at y=-0.005 (above the studio
floor and below the model) and the rear panel 0.015 units in front of the computed
studio wall, facing the model. Preserve all existing scene layouts and triangle
tags. The new scene has 455,052 triangles, including four studio triangles and
four mirror triangles. No shader or transport changes are needed.

Use scene metadata for mirror placement and an initial camera orbit offset
(0.08,0.045 in the existing normalized orbit API: about 14.4 degrees sideways
and 8.1 degrees upward from the authored view). Keep this camera choice local
to the new preset, without changing the shared DSL sample or library camera.
Apply it once when selecting the scene and when Reset view/API reset is used;
resizing must preserve the current orbit without applying the offset twice.
Keep preset selection in the shared scene registry. Focused checks cover panel
placement/winding/tags and preserved boxes packing, new full scene selection,
finite rendering, reset reproducibility, resize/orbit geometry retention and
old scene restoration. Inspect the new composition in native Chrome. Use spike
tsc/Biome/spec lint and focused checks only; no full suite or atlas work.

Perfect-mirror milestone (owner authorized 2026-11-21): extend only the spike
with an explicit diffuse/mirror surface tag and a selectable `mirrors` scene.
The scene reuses the boxes grammar and appends finite floor/wall mirror panels
in the adapter, with linear RGB reflectance [0.95,0.95,0.95]. Original scenes
remain entirely diffuse. No new DSL syntax, public geometry/material ABI,
glossiness/specularity/metallicity, Fresnel, transmission or refraction is added.
SPEC-0200 stays Draft and its production material profile is not implemented.

Store tag 0 (diffuse) or 1 (mirror) in the private packed vertex normal.w padding,
uniform across a triangle. Do not reinterpret source normals, RGBA/alpha or
generic weights. Preserve triangle IDs and the BVH layout. Capture the tag in
the private PrimaryHit.albedo.w padding for cached camera hits. Mirror scattering
uses normalized reflection about the triangle's geometric normal, reflectance
RGB as throughput weight, and a distinct delta-reflection event (selection
probability 1). Mirrors are opaque and two-sided, with flat facets. Skip the
Lambertian direct-light/shadow query at mirror hits. Share the path loop, offsets,
closest-hit traversal and accumulation with diffuse transport; sample one
continuation per interaction, with no ray tree or separate mirror integrator.

After a mirror event, intersect the existing spherical emitter analytically
before accepting a more distant geometry hit or environment escape. For radius
greater than zero, return the same sphere radiance I/(pi*r^2) used by light
sampling; geometry before the emitter occludes it. An outward emitter is dark
from inside, and point lights have no finite intersectable surface. Keep emitter
visibility limited to paths whose preceding event was mirror: primary/diffuse
paths retain their existing light-sampling behavior, avoiding double counting
and preserving old diffuse image fingerprints. Reflected environment uses the
existing constant environment. Shadow disabling bypasses visibility queries for
diffuse light samples; it does not make scene geometry transparent to reflection.

Cached primary hits preserve mirror identity. Angular/circular map preparation
skips mirror receivers with zero cached diffuse RGB while keeping valid primary
hits for reflected transport. Mirror triangles still occlude other receivers.
No atlas optimization/workflow is resumed; its shared frame guard inherits the
same receiver rule. Changing scene invalidates old resources/cache through the
existing lifecycle; orbit, sample/interactions changes retain geometry/BVH.
Offer interaction budgets 1/3/8 (existing 1/3 preserved). At one interaction a
mirror contributes black because no continuation is traced. Show this limit in
the UI and report mirror triangle count in scene info/stats.

Focused plan/tests: capture pre-change ray and circular hashes; CPU-test appended
panel geometry/tags/input preservation. Directed actual-WGSL tests compare mirror
direction/weight/event and reflected environment, diffuse target, emitter and
nearer blocker against analytic values; include front/back hits, finite outputs,
interaction cutoff, BVH/brute and original/bounded agreement. Test-only counters
witness no Lambertian light/shadow calls at mirrors. Browser tests cover demo
selection, deterministic repeat/batching, ray and cached angular/circular paths,
zero mirror direct maps, geometry retention, scene round trips and disposal.
Verify visually in Chromium. Run focused spike tsc/Biome/source/browser and spec
lint checks only, not the repository-wide suite. Record review/results below.
Independent spec review approved this spike scope before implementation. An
inside-emitter reflected ray must terminate at the emitter exit with zero
emission, rather than see through it; include a directed witness for this case.
Numerical follow-up, recorded before code: for reflected visibility, a sphere
radius at or below the existing EPSILON (0.0001 world units) uses the point-light
convention and has no intersectable emitter surface. Keep its stable direct-light
sampling unchanged. This avoids unrepresentable radiance and sub-resolution
sphere intersections for tiny valid API radii; add a 1e-20-radius regression.

The throwaway [diffuse tracing experiment](../spikes/webgpu-pathtracer/README.md)
uses existing DSL geometry and quaternion camera controls, with direct triangle
traversal, diffuse bounces, shadows and progressive sampling. On 2026-11-19 its
real Chromium/SwiftShader checks passed for fixed-seed repeatability, camera
reset, replacement revisions and one geometry upload during camera movement.
It now includes a CPU-built median-split BVH with stackless GPU traversal and
scene presets for boxes and tendrils in a studio. The full-detail preset reuses
the existing tendrils source and appends a floor/wall, totaling 455,048 triangles.
GPU comparisons against brute force pass for boxes and a coarser 18,388-triangle
preview. Geometry/BVH resources survive camera movement and are safely replaced
on scene changes. A resolution selector replaces size-dependent targets after
pending GPU work completes, preserving the mesh/BVH and camera; the experiment
defaults to 512x384 and offers targets through 1024x768. Bone refit, production
capture and new material DSL remain
absent. This is experimental feasibility evidence, not RND conformance, approval,
physical-GPU performance or completion of the draft's open decisions. No src/
module depends on the experiment. Scattering samples retain a direction,
contribution weight, PDF and event type; original geometric normal/front-facing
state is kept for potential reflection/refraction extensions. An additional
spike-only radius control samples a spherical emitter with fixed total power;
its real WebGPU checks verify a wider penumbra and the zero-radius point limit.
This does not amend the production draft's point-light-only profile or its
separately specified shared light interface.

The spike adds optional WebGPU `timestamp-query` timing around compute and
presentation. Trace statistics are per sample; presentation statistics are per
refresh; GPU spans and CPU encoding/submission/completion waits are per work
batch. Totals remain comparable, with explicit sample/batch/refresh counts.
GPU span is not end-to-end wall time, and queue wait overlaps GPU execution.
The trace kernel combines traversal, shading and accumulation; display encoding
moves to the presentation fragment shader. Traversal/shading costs cannot be
individually attributed by pass timestamps.

Request the feature only when supported, preserve rendering without it, and
offer a profiling toggle plus a feature-disabled browser test. Resolve/read back
up to 32 samples per batch (including the final partial batch), with bounded
reused resources. Reset statistics with image revisions and ignore obsolete
completion data. Timestamp precision may be reduced, so zero durations are
valid; reject nonmonotonic timestamp groups rather than displaying bad deltas.
Checks compare profiling-on/off radiance, partial/full batches, replacement
revisions, resize/scene reuse, and disposal. These are throwaway experiment
acceptance criteria, not new production requirements or approval of this Draft.

The next spike scheduling step submits 1..8 consecutive sample dispatches with
one queue-completion wait/yield per work batch, retaining at most one batch in
flight. The first sample is always submitted/presented alone; subsequent batch
sizes target approximately 50 ms of work using GPU timestamps when available
and submission-to-completion measurements otherwise. Grow by at most a factor
of two per batch, clamp to the remaining sample budget and the next 32-sample
timestamp boundary, and fall back to one sample when its cost is unknown/slow.
This is a responsiveness target, not a hard deadline for an uninterruptible GPU
dispatch. Reset adaptation and all counters on image revisions.

Present the first and final samples, and intermediate results approximately
every 50 ms, based on elapsed time and predicted batch cost. Update DOM progress
and timing summaries only when the current revision completes its exact sample
budget, after recording refinement elapsed time. On a new active render, show a
static rendering message and clear stale timing output once. No intermediate
preview or timestamp readback may format/write measurement text or calculate
sorted statistical summaries internally; compute the adaptation mean directly.
An explicitly requested stats snapshot may still summarize current observations.
Discarded/incomplete revisions must not publish a final report. A browser
MutationObserver test must observe no measurement text mutations between reset
and completion and exactly one final update per output. Present directly from linear
accumulation, applying the same exposure/sRGB mapping only on refresh; do not
write an intermediate display texture per traced sample. Reuse bindings and
aligned per-dispatch uniform slots so queued samples cannot read the last
sample's overwritten uniforms. Preserve sample order/seed mapping and final
radiance across batch sizes; reject obsolete completions, await work before
replacing targets/geometry, and always present the exact final sample count.

A spike-only batching toggle keeps a one-sample/one-refresh reference path.
CPU policy checks cover bounds, growth, first/final refresh and slow/unknown
estimates. GPU checks compare adaptive/reference radiance and displayed pixels,
exact final/partial budgets, reduced submission/refresh counts on a cheap scene,
profiled/unprofiled runs, and camera/scene/resize/disposal during active work.
Timestamp queries may be resolved for unused presentation slots, but statistics
must ignore them and distinguish samples from actual refreshes/work batches.

The next spike traversal baseline uses early-exit visibility for direct-light
shadow segments. A shared scene-intersection routine handles BVH and brute-force
traversal, with closest-hit mode for primary/diffuse rays and an any-hit mode
that returns immediately after the first accepted triangle in the shadow segment.
Reuse the existing triangle predicate, two-sided tests, ray-origin offset,
strict distance > EPSILON and distance < light-segment limit. Geometry at/beyond
the endpoint, behind the origin, self hits within EPSILON, and degenerate
triangles must not occlude. Disabled shadows do not invoke visibility traversal.
Sample sequences, surface shading, accumulation and presentation are unchanged.

Default the spike to any-hit shadows and retain an explicit closest-hit shadow
reference selector for image/timing comparisons. Toggling it resets accumulation
without rebuilding/uploading geometry. Primary/diffuse rays always select their
closest hit, preserving original triangle-ID tie handling. Add real GPU directed
segment tests in both BVH/brute-force modes and a test-only triangle-test counter
proving a layered-occluder ray returns before closest-hit traversal finishes.
Counters must not be compiled into the renderer shader. Compare seeded images
against closest-hit shadows for point/sphere lights and box/preview/full-tendrils
scenes, and verify settings validation preserves accepted state. Record native
GPU timings separately from software correctness results, without a promised
speedup. This remains a throwaway experiment, not production implementation.

The spike page places its existing controls in a left sidebar beside the scene
on desktop, with scene information and completion-only measurements alongside
the canvas in the scene column. Narrow viewports stack controls above the scene
without horizontal overflow. This is a layout-only change: preserve control IDs,
events, rendering dimensions, camera interaction and sampling behavior. Verify
desktop/mobile layout visually and exercise existing controls in a browser.

An optional spike `shadowMode: 'occlusion-map'` experiment supplements the default
`'rays'` mode without replacing either shadow traversal reference. It changes
only direct lighting at primary surface hits for the existing single spherical
light. Secondary bounces keep the existing ray queries. Disabled shadows and
radius zero use the unchanged ray pipeline; expose this effective-mode distinction.
The renderer's map mode requires BVH; reject incompatible API settings atomically
and switch the UI to BVH when selecting maps. No multiple-light/DSL change is
implied. Preserve scene/camera/geometry and reset accumulation on mode changes.

Expose an independent `cameraSamples` budget 1/4/9/16 (default 4 in map mode).
Each output pixel has a regular g-by-g grid, g=sqrt(cameraSamples), with offsets
((column+0.5)/g, (row+0.5)/g), row-major. Isolate the pattern in one shader helper
so later patterns need not change hit caches or integration. A 1x1 grid samples
the pixel center; this intentionally replaces the earlier seeded sample-zero
jitter in map mode. Ordinary ray mode retains its progressive camera jitter and
ignores this setting. Disable the map camera control in ray/fallback modes.

Capture position, shading/geometric normals, front-facing flag and albedo for
each camera sample. Every sample owns a separate hit/map cache, including when
neighboring samples land on different surfaces or miss geometry. Each receives
its own shadow-pass budget and diffuse paths. Equally average complete shaded
camera contributions in linear RGB before display conversion. Misses contribute
the existing environment. Accumulation alpha counts completed diffuse rounds,
not camera rays, and readback/preview normalization stays correct. Four camera
samples and one shadow pass build four maps per output pixel, regardless of
whether diffuse samples is 1 or 512. Changing camera count invalidates caches.
Use deterministic RNG streams distinguished by camera index; single-camera ray
sampling and fixed seeds must remain unchanged. Report camera/path counts and
scratch bytes explicitly. Store per-camera hits/maps in separate buffers so
individual storage bindings stay within device limits without requesting larger
GPU limits. Scratch cost is 96 bytes times pixels times camera samples.

Expose an independent `shadowSamples` integer budget 1..16 (UI: Shadow passes,
1/2/4/8/16, default 1). Each pass projects size² stratified light directions at the
fixed camera hits; cache the mean direct-light RGB and retain the last pass's
mask/candidate metadata for inspection. Diffuse `samples` remains 1..1024 and
controls secondary paths, never the number of map projections. Every diffuse
round combines each camera hit's cached direct RGB once with weight
1/cameraSamples, preserving accumulation counts.
Direct-only normalized radiance is independent of diffuse sample count within
floating-point accumulation tolerance.

Cache identity includes geometry generation, camera/light snapshot, dimensions,
seed, radius, camera count and shadow-pass budget. Reuse completed cache across
diffuse sample, bounce, profiling, batching and shadow-ray traversal changes and explicit restart.
Camera/light/geometry/size/seed/camera-budget/shadow-budget changes require
rebuilding before use. Completed caches may survive ray/fallback mode switches when identity still
matches. Interrupted preparation never publishes a complete cache. Statistics
expose cumulative builds/passes, completed passes, cache generation, reuse and
per-render actual projection count, separately from diffuse sample counts.

Expose spike `mapSize: 4 | 6 | 8`, default 8, through a Map resolution selector.
The selected edge length defines 16, 36 or 64 angular cells and actual workgroup
invocations. Specialize one shared projection shader for each size; keep the
existing geometry/epsilon/weighting logic and the 8x8 sample sequence unchanged.
Changing size invalidates maps without rebuilding geometry/BVH; diffuse, camera
and shadow-pass budgets keep their own meanings. Ray/fallback modes ignore size
and disable its control. Reject other sizes atomically. Include size/cell count
in stats, cache identity, completion report and inspector. The preview's backing
size and labels must match the selected map; readback returns exactly size² cells.
Clear unused mask bits (upper 48 bits for 4x4, upper 28 for 6x6), retaining the
existing fixed 32-byte per-hit result ABI, hence no per-hit scratch-memory reduction.

For projection, size² invocations cooperate on one primary-hit map. One lane
traverses BVH conservative cone/bounding-sphere bounds and broadcasts candidate
triangle projections. Each cell tests coverage and depth; a shared remaining-cell
count permits stopping at full occlusion. Do not trace independent scene/BVH
shadow rays per cell. Near-apex/edge numerical cases may use the existing per-triangle
predicate on already selected candidates. Keep each projection dispatch at most
1024 hit-point workgroups. Schedule consecutive dispatches in adaptive preparation
batches targeting 20 ms, capped at 16 chunks and at most twofold growth. Each
camera/shadow pass starts with one chunk; unknown/nonpositive/nonfinite or slow
cost estimates use one chunk. Clamp batches to the exact remaining chunks and
next 32-chunk timestamp window, even without GPU timing. Submit at most one batch
at a time, await its completion, and yield/check revision, suspension and disposal
before the next batch. GPU chunk intervals guide cost when available and valid;
otherwise use batch submit-to-completion wall time per chunk. Zero quantized GPU
intervals remain valid observations but do not supply a positive cost estimate.
Reset scheduling estimates per camera/shadow pass; never overwrite its uniforms
until all batches finish. Unused timestamp slots are ignored. This is a work
budget target, not a time guarantee for one pathological dispatch/workgroup.

Expose spike `mapBatching: boolean` (default true), UI Batch shadow preparation,
independent of diffuse Batch samples. False keeps the one-chunk/one-wait/one-yield
reference. Changing this toggle deliberately invalidates maps for a fresh timing
comparison; seed/camera/light/cell order and final RGB/masks must remain identical.
Report current preparation chunks, projection batches, first/max batch chunks,
submissions (capture plus projection batches), timings and reuse on completion
only. Reused maps report zero new work. Test policy bounds/query boundaries with
CPU fixtures, actual multi-chunk/fewer-submission work on a cheap real GPU fixture,
exact radiance/mask equivalence on lit geometry, profiling/no-feature paths,
validation atomicity, cache reuse and cancellation/disposal between batches.
A software adapter whose minimum dispatch consumes over half the 20 ms budget
may legitimately retain one chunk: report that measured fallback explicitly.
Require the multi-chunk/fewer-submission witness in native hardware verification;
do not increase the renderer budget merely to force batching in a slow adapter.

Experimental triangle batching (separate from submission batching): expose
`mapTriangleBatch: 1 | 4 | 8` in the spike API and a Projection batch selector.
Size 1 retains the one-candidate loop as the reference; keep it as the initial
default until native comparisons justify changing it. Native Windows NVIDIA
comparisons now support selecting 8 triangles as the application default;
retain 1/4 as selectable references. Keep map resolution 8x8 by default regardless.
All variants use the same cone traversal, triangle projection, numerical fallbacks,
cell directions and lighting reduction.
For batches 4/8, one lane gathers consecutive candidates, several lanes prepare
their projections, then each cell tests the batch before the next synchronization
round. Stop testing a cell once blocked; stop gathering when the previous batch
has blocked every cell. At most batchSize-1 additional candidates may be prepared
relative to the reference's full-map early exit. Candidate metadata counts
prepared candidates, so may differ even when masks/RGB match. Bound temporary
workgroup storage by the selected batch; retain the persistent result/hit ABI.

Changing triangle batch deliberately rebuilds maps for comparison, retaining
geometry/BVH. Include the selection in cache identity and completion statistics;
ignore it in ray/fallback modes and disable its control. Validate atomically and
share specialized pipelines across camera layers. Camera/shadow/diffuse budgets,
cache reuse on diffuse changes, bounded preparation scheduling, cancellation
and completion-only measurement updates retain their meanings.

Verify independent ray references and scalar/batched mask/RGB equivalence for
all three grid sizes, including partial final batches, full-map early exit,
overlap, near-apex/edge fallback and missed primary hits. Compare complete lit
images/masks with multiple camera samples/shadow passes, seeds and profiling
modes; test validation, invalidation/reuse, fallback, resize/scene transitions,
interruption and disposal. Record native GPU projection time and setup wall time
for boxes/preview/full tendrils with identical settings and warm alternating
runs. Retain a reference and select a faster default only if measurements
support it; regressions or no gain are valid experimental outcomes. No quality
reduction, normal-guided refinement or production promotion is authorized.

Owner-authorized circular raster experiment: add optional `shadowMode:
'raster-map'` (UI Circular raster maps · approximate), retaining Shadow rays as
the overall default and the existing angular Occlusion maps mode unchanged.
Map resolution remains 4|6|8/default 8. Use a Cartesian perspective grid centered
on the light axis. Cell centers are ((2*x+1)/edge-1,(2*y+1)/edge-1); only centers
inside the unit circle are active (12/32/52 cells for 4/6/8). Excluded cells stay
clear and are excluded from the denominator, inspector and full-occlusion test.

Rasterize geometry into two u32 coverage words using clipped convex polygons
and per-row spans. Clip triangles in light-view 3D against z>=EPSILON and
z<=distance-radius before perspective division by z*tan(coneHalfAngle). The far
plane approximates the sphere's nearest face: this deliberately can miss blockers
between that plane and the curved visible emitter. Clip near-apex crossings;
reject empty/degenerate/outside projections. Include cell centers on polygon
edges with a small documented raster-coordinate tolerance. No per-cell scene,
ray-triangle or ray-plane intersection or numerical ray fallback is permitted
in raster construction. Raster row-edge intersections are 2D span construction.
Clip each triangle once, fill row masks, AND the circular footprint and OR into
the hit's visibility mask. Stop when every active cell is blocked. Fully blocked
maps remain valid black maps; misses clear validity and RGB. Opaque blockers are
a union independent of order. No fractional coverage or blocker-normal heuristic.

Rotate the raster basis per hit/camera/seed/shadow pass using the deterministic
sampler dimension 8, keeping the disk mask fixed. Each pass estimates visible
fraction as clearActive/activeCount. Approximate unoccluded direct lighting by
albedo/pi times lightColor/distanceSquared times max(dot(normal,axis),0), evaluated
once per map, then multiply by visible fraction. This intentionally approximates
solid-angle and surface-cosine variation across the projected disk and can lose
near-horizon light. Keep shadow-pass RGB averaging, last-pass inspection and
independent camera/shadow/diffuse budgets/caching. Secondary bounces remain rays.

Expose `rasterBatch: 'hits' | 'triangles'`: independent hits use 64 invocations
per workgroup, each thread traversing/projecting/rasterizing its own map into
private bitmasks; triangle teams use 8 threads per map, sharing traversal and
OR-reducing up to 8 triangle masks per batch. Teams may prepare up to 7 extra
candidates at full-map early exit. Disable the angular Projection batch selector
in raster mode; expose raster scheduling only for active raster maps. Retain
bounded preparation submissions/query windows and cancellation. Start with
independent hits as the initial experimental default. Native mesh measurements
support switching the final experimental default to triangle teams; retain both
strategies, since independent hits can be faster on boxes. Changes to mode/strategy
rebuild caches and retain geometry/BVH.
Validate unsupported strategies atomically, including in fallback modes.

Inspector/stats identify projection and active/excluded cell counts, show
excluded cells distinctly, and report visibility using the active denominator.
Keep fixed 96-byte hit/result scratch per pixel/camera; no new GPU features.
Share capture, cone traversal/bounds, storage, preparation scheduler, caching,
diffuse transport and lifecycle infrastructure with angular maps. Create raster
pipelines lazily for the selected grid/schedule, once per device
and shared across camera layers. Raw-ray/angular startup must not compile raster
pipelines. Await readiness before dispatch and handle cancellation/disposal during
first-use compilation. Keep raster kernel, pipeline cache and grid helpers in
separate files; production specs stay Draft.

Verify disk counts/mask packing at all sizes, raster coverage against independent
test-only finite rays to the specified flat cutoff, union/order invariance,
clipping/degeneracy/near-apex/self/behind-light/misses, clear/full/partial lighting,
pass averaging and actual teams/hits dispatch witnesses. Demonstrate the intended
curved-emitter depth approximation and no-intersection kernel source. Verify
strategy/mode round trips, controls, cache invalidation/reuse, fixed geometry,
camera/shadow/diffuse budgets, profiling/fallback/no-timestamp paths, deterministic
resize/seed/scene changes, cancellation and disposal. Native diagnostics compare
both raster schedules with angular maps and rays using explicit sample/camera
counts, recording GPU/wall cost and image differences without an equal-quality
or general speedup claim. Existing angular GPU references must continue passing.

Owner-authorized hardware atlas experiment: add optional `shadowMode:
'atlas-map'` (UI Hardware raster atlas · approximate), retaining every existing
mode and Shadow rays default. Reuse circular raster geometry/lighting semantics,
4|6|8/default 8 grid, 52 active cells at 8, seeded raster rotation, hit capture,
cached diffuse reuse and inspector. Add `atlasCandidates: 16 | 64` (initial default 64)
for streamed candidate windows; disable compute-only projection/raster strategy
controls in this mode. Shadow-preparation batching also applies to atlas windows. Validate unsupported windows atomically and include quota/mode in cache keys.

Use one reusable atlas for at most 4096 hit tiles per chunk after the initial
1024-tile diagnostic exposed status-readback overhead. Tiles have one guard
texel on each side, a shared atlas-wide viewport and shader-controlled placement.
Compute gathers bounded candidate lists from resumable per-hit BVH cursors, clips
triangles to the existing near/front-light slab and four tile-frustum side planes,
and compacts a triangle fan into a bounded GPU vertex buffer. The vertex shader
performs perspective projection and tile placement; the fragment shader guards
tile boundaries/circular footprint and writes constant opaque coverage. Use the
hardware triangle rasterizer with one indirect draw/window, no per-cell geometry
or ray tests. No CPU candidate lists/draw counts or render pass per hit. Target
RGBA8Unorm, no depth buffer/blending/MSAA needed for opaque union. Conventional
hardware edge ownership may differ from inclusive compute-center ties; document
edge/precision differences without weakening the existing compute/ray references.

Candidate windows 16/64 cap per-hit emission; vertex capacity is sized for
4096*64*7 fan triangles*3 vertices*16 bytes (84 MiB), plus bounded cursor/pair state
and a maximum 640x640 RGBA8 atlas. Guard actual emission capacity and fail clearly
on an invariant violation instead of dropping geometry. Snapshot a small GPU status
record per window and read the snapshots back once per submission batch; stream more windows for unfinished hits, stopping full masks or
exhausted cursors. Reduce atlas cells into the existing 32-byte map ABI and apply
shadow-pass averaging once per completed hit, not once per window. Clear atlas
and cursors per chunk/pass, retain coverage between windows, reset indirect args
per window; masks from previous chunks/passes must not leak. Dispose all scratch.

Keep one bounded submission in flight, yield/check cancellation/disposal between
batches/chunks. With shadow-preparation batching disabled, retain one window per
submission/readback as a reference. When enabled (default), use the shared 20 ms
map budget, adaptation reset per logical chunk, first batch one window, at most
twofold growth and at most 16 windows
per submission. Reuse existing mapBatchSize scheduling. GPU completion predicates
must make extra encoded windows harmless: finished hits emit no geometry and
never repeat map averaging. Keep coverage/cursors between windows; reset only
per-window counters/indirect arguments, and record every header before resetting.
Read back once per batch; detect overflow/stalls in any constituent window, even
if later headers are clear. Preserve per-window stage timings in disjoint query
slots and distinguish encoded windows, submission/readback batches and maximum
batch windows. Report maximum batch status wait (including GPU/driver latency)
to assess responsiveness; the 20 ms target is not a hard execution deadline.
Profiling-off/no-timestamp uses batch completion wall time for cost estimation.
Windows count all encoded windows, including harmless completion-tail windows;
candidate/fan counts represent actual emitted work. Scheduling changes must
preserve masks, candidate totals and radiance exactly. Existing primary capture/layers/cache lifecycle remain shared;
atlas scheduling uses one logical chunk at a time, independently of compute
submission batching. Create atlas shaders/pipelines/resources lazily and share
workspace across sequential camera layers. Use only core default GPU limits,
nonzero firstInstance is forbidden, optional timestamp-query only when already
enabled. Never require raster resources for other modes.

Report candidate-generation/clipping, hardware raster and reduction GPU totals,
window/readback/submit counts, candidate/fan counts, scratch bytes and setup wall
time on completion only. Existing projection GPU total sums those three stages;
primary capture stays separate. Reused caches report zero new atlas work. Clarify
hardware window counts versus existing logical chunk/projection counters.

Verify independent flat-cutoff references across all sizes/quotas and traversals,
streaming tails beyond 64 candidates without truncation, large clipped fan emission,
adjacent-tile isolation, circle/unused bits, union/order, empty/inside-light hits,
pass averaging, camera layers, quota/mode round trips, deterministic rebuilds,
geometry/BVH retention, cache reuse/invalidation, partial final chunks, resize/
scene changes, profiling/no-timestamp, invalid settings/fallback, cancellation
and disposal including first-use compilation. Preserve existing raster/angular
coverage checks. Native diagnostics compare hardware atlas with software raster,
angular maps and rays on boxes/preview/full tendrils, recording exact workloads,
quality differences and all stage costs without a general/equal-quality speed claim.
The next isolated GPU experiment adds `atlasCompaction: boolean` with a spike
checkbox, retaining static slot dispatches as a reference. Use GPU-produced
ping-pong lists of unfinished tile IDs and indirect dispatch arguments for
candidate gathering, fan emission and reduction. Preserve tile identity and each
hit's traversal order; list order may vary without changing opaque coverage.
Initialize from the full chunk, append each still-unfinished hit once, swap lists
between windows, and issue zero-group hit dispatches after completion. Keep the existing
8-storage-binding limit by placing lists/arguments inside atlas scratch; add only
bounded list/argument storage, retain vertex capacity and explicit error handling.
Include setup/argument passes in generation/reduction timings, expose scheduled
hit slots to witness reduced work, and ensure the static and compact paths share
all geometry/lighting code. Compaction is part of map identity but never rebuilds
geometry/BVH. Validate the boolean atomically and disable its control in fallback
modes. Compare static/compact masks, radiance and candidate/fan totals; test both
quotas, all grids, adjacent tiles, multi-window tails, completion padding, camera
layers, pass averaging, zero indirect dispatch, profiling and disposal. Native
full-detail diagnostics compare both scheduling and compaction independently;
choose the atlas compaction default from recorded results. Native full-tendrils
measurements select false: compact dispatch removes idle slots but increases setup
wall time without reducing measured GPU stage totals; batching remains enabled.

Owner-authorized hardware-clipping atlas experiment: add `atlasClipping:
'compute' | 'hardware'` (default compute initially) as an atlas-only strategy.
Keep existing circular raster, fan atlas, compaction and batching references.
Request optional clip-distances only when advertised by the adapter; a `clip=off`
spike query omits it to verify unsupported-device behavior. Disable the hardware
choice when unavailable, reject explicit unsupported/unknown settings atomically,
and keep all other modes functional without the feature. Include clipping in
map identity while retaining geometry/BVH; compile/allocate each strategy lazily.

Hardware mode shares the traversal algorithm, order and cursor representation, packs bounded 8-byte
(triangle ID, tile ID) records and emits one input triangle per record. The
vertex shader fetches original geometry and shared RasterFrame data, projects
homogeneously (w=light-space z, without premature division), and supplies six clip
distances for near/front-light and tile side planes. For scaled light coordinates (x,y,z), the six distances are z-EPSILON,
frame.far-z, x+z, z-x, y+z and z-y; preserve homogeneous w=z and a depth z-EPSILON so canonical depth clipping also excludes the apex. Fixed-function clipping
replaces compute polygon clipping/fan expansion entirely. Reuse the fragment
circle/tile guard, mask reduction, lighting, caches, scheduling, timestamps,
overflow/cancellation and disposal code. No per-cell intersections or software
clipping fallback in the new path. Keep firstInstance zero/default device limits.
Reuse existing shader ABI declarations rather than duplicate layouts; expose
frame storage as an aligned read-only slice in the render pipeline, without
vertex-writable storage. Keep pair output separate from scratch/indirect args.
A fresh hardware-only run must not allocate the 84 MiB fan buffer: pair capacity
is 4096*64*8=2 MiB, plus existing bounded scratch/texture/timing resources. Retained
resident workspace after strategy switches must be reported separately from
active strategy bytes/output bytes. Destroy every retained strategy on disposal.

Metrics label compute output as emitted fan triangles and hardware output as
input triangles before clipping (pair count equals input count, not fan count);
cross-strategy fan-count equality is not required. Candidate counts retain their
original meaning.
Compare coverage and cached RGB with independent flat-cutoff ray references,
existing fan raster and compute raster at all sizes/quotas, reversed geometry,
near-apex/near/far/tile-plane crossings, overlap, degeneracy, thin blockers and
adjacent tiles. Hardware edge ownership/rounding may differ from inclusive
compute ties; do not weaken existing references or silently accept mismatches.
Record any differences explicitly. Exercise both schedules/compaction, exact
hardware rebuild equality, layer/pass averaging, multi-window tails, zero-group
padding, cache/geometry retention, validation/fallback, no-feature/no-timestamp,
resize/scene changes, cancellation and first-use disposal. Verify fresh output
memory and injected early-window errors with later header resets.

Warm and alternate fan/hardware at 512x384, full tendrils, four cameras, one shadow
pass, 8x8, quota64, static dispatch and batching on, with no concurrent test jobs.
Record setup/GPU generation/raster/reduction/memory and image RMSE/max differences,
input/candidate counts (record cross-strategy early-exit differences from edge
rounding), software raster comparator and diffuse-cache reuse. Use
measurements to choose defaults and decide whether to park the atlas experiment;
no performance win is assumed and production specifications remain Draft.

For the owner-authorized tendrils-full performance iteration, test batched and
single-window scheduling against the same independent references, including
completion mid-batch, multi-window streaming and errors in an early batch window.
Compare complete images/per-camera masks and candidate/fan counts across schedules,
validate fewer readbacks and real multi-window submissions on a streaming fixture,
and preserve cancellation, first-use disposal, pass averaging and cache reuse.
Benchmark full tendrils at 512x384/four camera samples/one shadow pass/8x8/quota64
on native Chrome, with warmed single-window and batched runs, identical output
and no concurrent GPU/CPU verification workload. Separate setup wall/GPU stage
costs, window/batch counts and callback waits; keep the compute-raster comparison.
This remains isolated throwaway code; production specs stay Draft.

Circular shared-frontier experiment (owner authorized 2026-11-21): add an
optional `rasterBatch: packets` / “2×2 shared BVH frontier” schedule beside the
unchanged independent-hit and eight-triangle-team schedules. Keep triangles as
the initial default. A 32-thread workgroup handles one actual 2×2 image block,
eight lanes per hit, including odd image edges. Primary-hit cache retains the
original triangle index as an integer in previously unused metadata, preserving
64-byte stride and front-facing data. Receiver identity is a coherence hint,
never a license to omit another receiver's cone or nearby occluders.

Build a depth-bounded (eight levels), capacity-64 frontier in workgroup memory.
Visit the union of all valid member cones with the existing conservative BVH
predicate; store disjoint subtree roots and per-hit membership bits (not excluded by the conservative cone
predicate) in preorder. Coherence gating uses actual epsilon-offset origins and
is only a performance heuristic; it never truncates coverage. Every participating cone must remain covered. Each hit traverses only
its member subtrees, stopping at each root's escape link, and independently
clips/projects/unions triangles, exits on full coverage, and shades its own map.
Reuse common rasterization and team-loop code. The frontier is temporary per
block/pass; persistent map caching still separates diffuse samples from shadows.
Do not copy a neighbor's coverage, radiance, or early-exited triangle list.

Use independent traversal if fewer than two valid hits, the receiver spread is
large (maximum distance from the block mean exceeds light radius for a single
receiver triangle, or half the radius across distinct triangles), brute-force
fixture traversal is selected, or the bounded frontier overflows. All fallbacks
preserve every receiver. No extra persistent map allocations or production API
changes. Existing angular, circular-reference and atlas modes remain available.

Verification plan: first add failing GPU/browser assertions for the new option;
compare all 4/6/8 masks and RGB against independent flat-cutoff rays and existing
schedules, including BVH/brute force. Add directed 2×2/odd-edge, mixed-miss,
large same-triangle floor, nearby distinct-triangle, depth-discontinuity and
forced-frontier-overflow cases. Test-only instrumentation must witness shared
frontiers and fallbacks, without normal-render per-triangle atomics. Check
per-camera/pass independence, deterministic seeds, cache reuse, retained geometry,
controls/atomic validation, cancellation, resize, scene changes, feature-off and
disposal. Run the full repository check and independent conformance review.
Benchmark warmed alternating schedules on native Chrome/NVIDIA, full tendrils,
512×384/four camera samples/one shadow pass/8×8, with no concurrent verification
work. Report complete map setup wall/GPU timings and exact output comparison;
retain the experiment as optional unless repeated measurements justify a default
change. Production path tracing and materials specifications remain Draft.

Shared-frontier outcome (2026-11-21): strict 84 independent-ray comparisons
and 42 directed cases pass on SwiftShader and native Chrome 157/NVIDIA Pascal,
plus controls/cache/lifecycle/no-timestamp checks and actual 65×49 host scheduling.
The deep fixture witnesses seven non-leaf roots, six with partial membership, at
each grid size; integer threshold cases distinguish adjacent IDs above 2^24.
Independent spec/conformance review has no remaining blockers. Existing 168
circular and 192 fan-atlas cases and full repository checks/builds pass.

Warmed native full-tendrils alternating runs at the settings above: independent
teams 5.61/6.27 seconds setup wall and 4.65/5.35 seconds projection GPU; shared
frontier 7.99/8.77 wall and 6.95/7.81 GPU. Complete images are bit-identical, four
camera masks match, caches remain 72 MiB and diffuse refinement reuses maps.
This prototype is roughly 40% slower in setup wall time, not an optimization win.
Keep it optional and retain independent eight-triangle teams as default. It
shares node loading/tree control but still tests each member cone, pays an eager
upper-tree walk and couples hit completion through packet barriers; timings do
not isolate the individual costs. Any redesign should measure those costs first.
Production status remains Draft; the separate hardware-clip portability finding
below remains open and was not weakened or claimed fixed by this experiment.

Compiler-friendly traversal-loop experiment (owner authorized 2026-11-21):
compare the existing shader source with a constant-bounded variant, isolated
under spikes/webgpu-pathtracer. Select at page startup with `?loops=original`
(initial default) or `?loops=bounded`; reject unknown values before requesting
the device, and expose the effective loop mode in spike stats. No public library
API, material, sampler, BVH, shadow estimator or scheduling change is included.

Use one small source transform for trace, angular and circular/atlas shader
assembly. In bounded mode replace the monotonic BVH-node `while` with a literal
u32-bound `for`, retaining its original condition as the first body guard; rewrite
the eight bare traversal/projection `loop` statements as literal-bound `for`
loops with fresh local counters. Preserve every existing break, return, continue,
barrier and arithmetic operation. The literal bound is 0xffffffff iterations,
well above every valid admitted tree/candidate/frontier visit count: buildBvh
admits fewer than 0x20000000 triangles (fewer than 2^30 binary nodes), device
allocation limits tighten that bound, tree escape links advance, and
per-hit coverage/candidate loops consume a finite triangle stream. This bound
must never truncate valid work; retain existing post-loop returns. Do not change
browser robustness flags. Assert source shapes/counts in test-only checks, so
shader changes cannot silently turn the experiment into a different comparison.

Verification plan: write failing source/URL/browser checks before implementation.
Assert original source byte identity, bounded literal counters, retained while
guard, unique names, idempotence and no bare target loops. Compile both variants;
compare seeded whole images, hit behavior, masks and last-pass/mean lighting
against existing independent oracles across all map grids and BVH/reversed brute
force, including packet coherence/escape/overflow witnesses. Exercise ray
any-hit/closest-hit, cache reuse, camera/pass budgets, geometry retention, odd
sizes, cancellation/disposal and optional timestamp absence. Keep existing
hardware-clip portability failure visible; compute/fan atlas is the regression
reference. Run focused spike checks and independent spec/conformance review.
The owner subsequently authorized focused spike-only iteration instead of an
automatic full repository suite; broader checks apply to production/shared code
or promotion. Keep the exhaustive spike matrix available as a separate check.

Benchmark native Windows Chrome/NVIDIA with timestamp queries, warmed pipelines,
the identical full-detail tendrils scene at 512×384 and matching seeds/budgets.
Alternate original and bounded variants in both orders with no concurrent CPU/
GPU verification workload. Report circular independent-team map setup wall and
projection GPU (four camera samples, one shadow pass, 8×8), cached-map diffuse
refinement and ray-only transport separately; exclude compilation, scene build,
image readback and correctness comparisons from timed phases. Compare images and
camera masks strictly and preserve bounded submissions/cancellation. Keep the
reference selectable and record measurements before any default decision. This
is a compiler-shape performance experiment, not evidence that the browser uses
our expected generated machine code. Production specifications remain Draft.

Loop-experiment outcome (2026-11-21): source-shape checks pass; native NVIDIA
and SwiftShader produce identical hashes for ten seeded image variants and
matching camera masks. All 528 bounded map-oracle cases, 42 packet subtree cases,
directed ray visibility and lifecycle/odd-size/no-timestamp checks pass. Full
repository check initially passed 733 tests/189 files plus builds before the owner
requested faster iteration. Independent reviews have no blockers. A separate
`loop-check.mjs --quick` now checks two representative original/bounded images
(BVH rays and circular teams) and query validation; exhaustive tests remain
unchanged and selectable without this flag.

Native Chrome 157/NVIDIA Pascal full tendrils at 512×384, three paired seeds,
reversed middle order, matching foreground viewports and excluded full-resolution
conditioning: median setup wall 7.199→6.995s, projection GPU 6.175→6.089s, cached
eight-sample diffuse GPU 1.050→1.148s, ray-only eight-sample GPU 0.353→0.318s
(original→bounded). Images/masks match; diffuse reuses the 72 MiB map cache and
geometry/BVH stay uploaded. Per-pair projection changes are−18.5%,+1.9%,+1.1%;
diffuse+8.0%,+2.9%,+14.8%; ray−9.9%,+4.5%,−8.0%. An earlier128×96-only-warm
session was also mixed, with a bounded seed 1 outlier at8.568s projection,
2.366s diffuse and 1.117s ray GPU; retain that evidence rather than hiding it.
The repeat adds full-resolution conditioning and identical UI viewports while
keeping512×384 image dimensions in both sessions. This is not a repeatable broad
speedup. Keep original as default and bounded opt-in; no sampler/material/BVH
change or production promotion. Timings do not establish generated-code causes.

Circular candidate-pruning run (owner authorized 2026-11-21): keep atlas parked.
Within the spike, test conservative early rejection before circular triangle
batches. Preserve the current cone predicate as a selectable reference. Compare
AABB axial support against the circular near/far planes, a six-plane AABB frustum
predicate, and their combination with the existing cone predicate. Precompute
per-hit constants where useful, retaining numerical/coverage slack. Near and far
are the actual compute-raster slab (EPSILON and distance minus light radius),
not the angular sphere endpoint. Do not tighten shared angular/atlas predicates.

A node may be rejected only when its entire padded box is outside the query.
Touching/crossing bounds and ambiguous numeric cases stay candidates. Side-plane
slack must include the scan converter's raster-coordinate coverage tolerance.
Surviving triangles retain the exact existing clip/projection/union/shading code,
opaque two-sided semantics, seeded grid, and per-hit early exit. Implement a
circular-only culling setting with reference retained, participation in map cache
identity, validation and lazy pipeline specialization. Switching culling must
retain uploaded geometry/BVH and have no effect on angular or atlas maps.

If warranted after the first measurements, test a conservative projected-node
footprint against uncovered disk cells, falling back on near-plane crossings or
ambiguous projection, and/or a deterministic binned-SAH builder beside the median
reference. No mesh simplification or triangle removal is authorized by these
exact-coverage experiments. SAH changes grouping/order only, preserves original
triangle IDs and bounds, and uses bounded-depth median fallback for degenerate or
pathological splits. Record each follow-up decision before its code.

Use focused spike type/lint/source checks, directed GPU fixtures and small image
comparisons, not the full repository suite. Establish missing-feature tests
first. Compare masks/RGB against independent flat-slab rays at4/6/8 and BVH/brute
traversal, including near/far/side crossings, thin/degenerate/self blockers,
coherence/frontier overflow, cache/geometry retention, odd sizes, interruption
and feature-off operation. Pruning/candidate counters are test-only or read back
once at completion, never per-frame DOM profiling. Native Windows Chrome/NVIDIA
measurements use full tendrils512×384/four camera samples/one pass/8×8 with warmed
pipelines and reversed paired order, no concurrent verification. Report wall and
GPU projection time, candidate work and exact output comparisons. Recheck boxes
and preview for material regressions. Discard variants that do not improve net
performance, retain a reference for review, and record evidence before selecting
an improved default. Do not resurrect atlas, alter production code/spec status,
weaken oracles or change approximation semantics.

Candidate-pruning decision before follow-up code (2026-11-21): the initial
AABB rejection variants pass84 focused independent-ray cases and exact image/
mask/cache checks on software/native NVIDIA, but lose on full tendrils. At seed0,
reference projection5.841s/346594331 candidates, depth6.509s/346546018,
frustum9.833s/433591042, hybrid9.104s/343079949. Reversed-order seed1 confirms
no win. Remove those runtime variants and controls rather than add their cost.
Retain the completed-render candidate-count readback diagnostic (no hot atomics).

Next test a16-bin surface-area-heuristic split strategy in the existing builder,
using the same padded f32 bounds, <=4-triangle leaves, preorder escape serialization
and original triangle IDs. Choose the minimum finite area-weighted bin split;
stably partition IDs and use deterministic median fallback for degenerate/empty
splits or after depth32. Keep median selectable with a page-startup `bvh` query,
initially default median, expose strategy in stats/scene info. This changes tree
partitioning only. Validate node/leaf containment, monotonic subtree escapes,
complete unique triangle coverage and deterministic output with CPU ray oracles,
then compare whole circular-map images and candidate counts in matched native
runs. Require exact primary map masks and report secondary rounding differences
without relaxing existing ray/lighting oracles. All atlas code stays parked.

SAH screening and team-size follow-up decision (before code,2026-11-21):
native paired seeds0/1/2 preserve exact primary images/masks. Median candidates
346.43–346.59M versus SAH334.23–334.27M (~3.6% less), projectionGPU median5.792s
versus5.612s (~3.1% less), with individual GPU gains2.4–4.9%. Wall changes are
smaller/mixed, and SAH uses288983nodes versus262143. Keep the median reference
and defer a default choice until one complementary scheduling experiment.

Test8/16/32/64 triangles per cooperative hit team, keeping the exact per-triangle
raster math. Specialize workgroup size, candidate/mask arrays and gather length
consistently. The four-hit packet variant remains bounded at256 threads for64
lanes/hit. Independent-hit scheduling ignores the team setting. Add an explicit
spike team-size setting/control with atomic validation and map-cache identity;
retain uploaded geometry/BVH and existing camera/shadow/diffuse separation.
Early full-mask exit may prepare up to teamSize minus1 extra candidates; coverage
and radiance must be unchanged. Default8 initially. The hypothesis is lower
barrier frequency and better lane utilization, not guaranteed subgroup width.
Compare matched native runs across team widths, then compare median/SAH at the
winning width. Discard regressions, preserve a reference, record final default
choice before changing it. Focused ray/mask fixtures and packet depth/overflow
checks cover retained widths, with no atlas work or full repository suite.

Team-width screening result and final comparison plan (2026-11-21): on median
full-tendrils trees, seed0/1 projectionGPU8 lanes5.950/5.996s,16 lanes5.203/5.404s,
32 lanes4.277/4.704s,64 lanes5.167/5.288s. Whole images and four camera masks are
exact. Candidate work increases by~0.1% at32 due to larger early-exit tails, while
projection time falls22–28%. Retain the generic width setting and compare median8,
median32 and SAH32 in reversed matched final runs before selecting defaults.
Also screen boxes/preview and run focused retained-width4×4/6×6, cancellation,
no-timestamp/cold-dispose checks. Atlas remains parked.

Final default decision, recorded before changing defaults (2026-11-21): choose
SAH at page startup and32-triangle cooperative teams for the spike. Median remains
selectable with `?bvh=median` and8/16/32/64 widths remain selectable. The low-level
builder/fixture default stays median for a stable reference. Overall shadow mode
stays rays, map resolution8×8, loop mode original, packet mode optional and atlas
parked. No production promotion.

Final native Chrome157/NVIDIA Pascal matched three-seed runs at512×384/four camera
samples/one shadow pass/8×8: median-tree8-team reference median setup8.158s /
projection6.784s /cached eight-sample three-interaction diffuse GPU1.182s. Median32:
6.086/5.006/1.181s. SAH32:5.616/4.614/0.596s. Compared with reference, SAH32 lowers
setup wall29–37% and projection GPU30–39% per seed, with diffuse42–56% faster.
Primary and diffuse whole-image hashes and four camera masks match exactly in
all pairs. Processed candidates average346.52M→334.53M (~3.46% less), persistent
hit/map cache stays72MiB.32-team small-scene screens on median trees improve
boxes and preview kernel times too, with exact images. SAH uses288983 nodes versus
262143 (+0.82MiB GPU node storage). Its cold full-tree build measured7.49s versus
1.80s for median in this run, while earlier warmed builds were~1.76s for both.
Report that one-time latency variation as an actual tradeoff, not hidden timing.

Focused CPU structure/ray tests, fixed median fingerprint, direct depth32 fallback,
84 team ray-reference cases,42 maximum-team packet cases,112 retained-width4/6
cases across both builders, exact seeded images, cache/validation/odd-size and
interruption/no-timestamp/cold-disposal checks pass on software/native NVIDIA.
Do not run the full repository suite for the final default-only changes. Update
current docs and confirm default UI/pipeline behavior with a focused smoke check.

For angular Occlusion maps, the logical size-by-size mask partitions uniform
solid-angle cone coordinates (radial
cosine and azimuth), not uniformly spaced perspective pixels. Seeded stratified
offsets in dimensions 6/7 use the shadow-pass index independently of diffuse
samples. Use a shared epsilon-offset origin toward the light center and existing
sphere sampler/Le-over-PDF weighting. Apply per-cell cosine and albedo/pi, averaging
size² contributions per pass, then averaging passes. Project front-of-apex triangles
with planar edge tests and exact ray-plane depth; retain near-plane/edge fallback.
Clip strictly before the sphere's near surface with existing epsilon rules;
overlapping geometry is a union of blocked cells. The finite estimate is not
proof of continuous light visibility.

Allocate scratch lazily with device-limit validation; retain across mode/camera
changes, rebuild size/geometry bindings safely, and dispose explicitly. Inspector
API/button/Shift-click labels pixel, selected camera sample/subpixel offset,
last shadow pass, angular bins, image revision and cache generation; add a camera-sample inspector selector. The API optional
third coordinate is the zero-based camera index, default 0; reject invalid indices.
Do not mislabel a diffuse sample as a shadow pass.
Reject stale/inactive/invalid inspection. Keep measurement DOM writes completion-
only. Report preparation capture/projection GPU timings separately from diffuse
trace/combine timings and adaptation. Cache reuse reports zero new projection
work rather than attributing historical preparation to the current render.

Verification: compare masks/contributions to size² independent any-hit queries in
clear/full/partial/overlapping/behind-light/degenerate/near-plane cases with BVH
and brute-force fixture traversal at all three sizes. For 6x6 verify full-mask
packing as low word 0xffffffff, high word 0x0000000f; preserve all 36 cells and
1/36 lighting normalization. Include a fixed thin blocker
hit by the 8x8 sample set and missed by 4x4 to demonstrate the finite-sampling
tradeoff rather than promising cross-size image equivalence. Verify clear-light
energy, full occlusion, exact per-size reference masks/RGB, shadow-pass averaging,
size round trips, cache reuse/invalidation, camera inspection, fallback, batch
reference equivalence, resize/scene replacement and interrupted/disposed size
changes. Test-only ray/triangle counters establish
sharing; per-map candidate count may be inspector metadata. Check independent
camera/shadow/diffuse budgets, actual dispatch witnesses, mean direct-light integration,
analytical subpixel coverage, distinct surface ownership and environment misses,
stable direct-only output, evolving diffuse paths, reuse and each invalidation,
deterministic rebuild, finite images, exact ray fallback, validation atomicity,
no geometry/BVH rebuild on settings/camera changes, and revision/resize/scene/
disposal during preparation. Record GPU cost without promising speedup or hang
elimination. This is throwaway spike work; production specs remain Draft.

## Parity Notes

The original renderer is a camera/scene reference, not a path-tracing reference.
Both existing raster renderers and their images stay governed by SPEC-0060/0140.
Tracing deliberately changes ambient/specular response, point-light attenuation,
display encoding and contact lighting. The all-zero-slot/mixed-primitive policy
also needs explicit compatibility review before it can diverge from homogeneous
raster behavior. Silvery geometry does not become a metal
merely because its vertex RGB is grey; material semantics need a later spec.
Seeded evaluation, shapes, bone poses, target-based quaternion camera motion and
STL are shared. No legacy files are edited or migrated.

## Open Questions

Approval blockers to resolve with the owner/review before implementation:

1. Confirm this diffuse-only first profile versus adopting the related
   SPEC-0200 material model for reflective surfaces and emission. Its data
   contract does not itself define a microfacet integrator or approve changing
   this profile; review that implementation scope separately.
2. Accept inverse-square point lights and the proposed display transform, or
   select a compatibility lighting profile. Do not silently reinterpret raster
   shaders or add studio lights. Existing wrapper shader overrides do not apply.
3. Approve the explicit projection/affine-bone restrictions via SPEC-0130, or
   specify support for its full currently accepted finite-matrix domain. Decide
   whether mixed primitives with zero-slot vertices are inert or rejected,
   and amend the common contract/tests accordingly; they must not turn into
   triangles with fabricated world-origin vertices.
4. Freeze the integer sampler hash/dimension allocation and reference scene
   coordinates/golden region values. Current tolerance rules alone are not an
   executable image oracle.
5. Decide whether top-level exportPNG may reset progressive preview when its
   preparatory/restoration render changes aspect, or amend the API/shared
   capture contract to supply an isolated capture frame. Concurrent new view
   submissions must remain authoritative in either design.
6. Freeze conservative f32 numeric admission bounds for positions/transformed
   bounds, inverse projection, lights/environment, distances and accumulated
   radiance, including intermediate overflow. Finite JS inputs alone do not
   ensure finite GPU arithmetic. Specify synchronous RND-E008 rejection where
   predictable and deferred failure handling otherwise; no silent radiance
   clamp, NaN pixels or incorrect BVH bounds may substitute for that policy.

Separate open spike finding: hardware clip planes miss one near-apex boundary
cell in the strict SwiftShader oracle (actual 28528,0 / expected 28656,0), while
native NVIDIA passes all 192 cases. Root cause remains unresolved. Keep the
experiment optional/default-off and preserve the failing oracle; any future
promotion of this atlas technique needs an explicit cross-device precision and
coverage policy. It is parked for current 8x8 performance work.

Quality defaults and CPU initial BVH-build latency are proposed starting points;
record changes here before approval, using measurements from throwaway spikes
only under spikes/ if investigation is needed. No runtime changes are authorized
by this Draft.

## Changelog

- 2026-12-19 — Implemented and verified RND-R088 in playground 1328e4a.
  Independent conformance review, both project checks and workspace traceability
  passed. Chromium with SwiftShader verified raster projection, rectangular
  tracing and export, fixed sizes, rejected resizes and DPR changes. Software
  tracing at full size needed extended waits for capture and 128-sample startup.

- 2026-12-19 — Approved the RND-R088 amendment under ADR-0009 after independent
  review and self-review. The requested full-container playground viewer needs
  independent axis sizing and CAM-R007 projection on the initial frame and
  after resize. This supersedes the inset square in automatic modes while
  preserving explicit square tracing presets, raster PNG size and gallery art.

- 2026-12-05 — SPEC-0620 adds optional HDR environment maps and specifies the
  normal-map-cache bypass before implementation; constant-only baseline remains
  the behavior when environmentMap is omitted.

- 2026-11-29 — Approved SPEC0260 photonMapping API/cross-reference after independent review; alternative to targeted reflection replacement, compatible with diffuse maps.

- 2026-11-29 — SPEC-0250 specifies optional reflection targets/replacement and
  biased suppression; keeps existing defaults and adds focused verification.

- 2026-11-28 — Specify optional SPEC-0240 normal-map lighting options/stats;
  preserve default transport and factory signature compatibility.

- 2026-11-28 — SPEC-0230 extends light records/evaluation/transport with scale-based
  radius; previous point-only assumptions are superseded for the path tracer.

- 2026-11-28 — SPEC-0220 supersedes initial reflection/metallicity postponement;
  remaining production-baseline guarantees stay intact.

- 2026-11-28 — Implemented then Verified for the authoritative diffuse baseline.
  Independent review resolved sampler/BVH bit coupling, numerical bounds,
  progress generations, capture ownership/cancellation and shared resize/frame
  behavior. Seven CPU cases and real WGSL integration pass; full check passes
  772 tests/four optional skips and builds. Postponed material shading and
  experimental estimators are not claimed as implemented production behavior.

- 2026-11-28 — Owner authorized production baseline; Approved under ADR-0009
  after self-review of authoring checklist. Added authoritative initial-profile
  amendment, explicit CPU-refit/native-BALL limits and material subset admission.

- 2026-11-26 — Implement reviewed material-only normal summaries with runtime stochastic light/visibility, independent render sample budget and geometry-only reuse. Native preparation falls to~0.34–0.76s CPU/upload versus~30s radiance bake; repeated transport is slower and remains biased. Sample-budget convergence and exact mirror fallbacks verified; record noisy-reference limits and no separate mirror-firefly claim. Retain baked comparison and focused checks only, no production/core/API/status change.

- 2026-11-26 — Specify owner-corrected material-only normal summaries with runtime stochastic lighting at exact hits, default material mode, independent render sample budget, source-free preparation and explicit approximation/reuse rules before implementation.

- 2026-11-26 — Implement reviewed dense/sparse-float/packed-RGB8 normal caches with one canonical lighting readback and format-only reuse, transactional conversions and isolated lookup profiling. Native same-lighting six-round comparisons show8x8 cache22.70→3.32MiB, scattered lookup59.34→3.77ms, whole transport~1.4% improvement, raw indirect compression error~0.001%. Retain rgb8 default inside the opt-in mode; default path transport unchanged. Record CPU snapshot/repacking cost and unchanged~30s source bake; no firefly/general-bandwidth claim. Focused checks only, production Draft status unchanged.

- 2026-11-26 — Specify owner-authorized occupied normal-bin storage, sparse float control and eight-byte HDR-scaled RGB8 records, canonical-lighting reuse and isolated/native performance and quality validation before implementation.

- 2026-11-26 — Implement reviewed optional normal-maps spike with exact-hit one-bounce RGB/area cache, bounded bake, UI/cache/memory controls and transactional cleanup. CPU/radiometry/lifecycle/default-fingerprint checks pass. Native exploratory evaluation finds about2% lower non-mirror indirect error, no meaningful planar-mirror firefly reduction, zero cache use for reflective tendrils at default extent, and roughly30s dense bake cost. Keep experiment opt-in; record biased/noisy-reference limitations and unchanged production status. Full suite intentionally omitted per owner.

- 2026-11-26 — Add explicit1.6 normal-cluster extent before enabling it: native Boxes smoke correctly maps zero clusters at0.8 because its unsplit source faces span0.9–1.4units. Keep0.4default and exact fallback; larger extent is an explicit quality tradeoff for sparse geometry.

- 2026-11-26 — Specify owner-authorized normal-distribution diffuse cache experiment after confirmation of opposite-hemisphere semantics; record bounded RGB/area bake, exact-hit terminal estimator, fallbacks, UI/cache/resource rules and focused validation before implementation.

- 2026-11-25 — Implement reviewed hemisphere chunks in the isolated spike: aligned per-dispatch slots, bounded serial scheduling, summed/deferred timestamp reads and separate counters. Native frozen/current seven cold-source hashes and fourteen paired projection/profile cases match exactly; both-loop fixtures cover allocation failure, with source-profile-on counters independently checked. Sequential native dense ray8 view wall3.125→.691s and16wall3.788→1.127s with profiling enabled; matching hashes, GPU work nearly unchanged. Focused checks pass; production status remains Draft and full suite omitted per owner.

- 2026-11-25 — Specify owner-approved bounded hemisphere command chunks, aligned per-dispatch parameters, deferred timing readback and pixel/performance validation before implementation.

- 2026-11-25 — Implement reviewed startup diagnostics. Entry/dependency failure tests pass and fresh live-server native rendering completes. Original user-session stall remains unconfirmed; no renderer behavior or defaults changed.

- 2026-11-25 — Specify startup module-error handling and initialization stages after owner reports a Preparing WebGPU stall; fresh live-server native startup succeeds.

- 2026-11-25 — Implement optional fixed-grid BVH-ray pyramid visibility after independent review. Both-loop64ray cases and existing raster fixtures pass, including shared-edge and over-dispatch checks; native caches/UI/noClip/disposal pass. Same-geometry GPU map-bake measurements improve on the tested scenes; revise small-geometry query batching after measuring16x16 wait overhead. Legacy shader/pixel hashes match; default/production status unchanged, timing variance and residual approximations documented.

- 2026-11-25 — Specify owner-requested optional BVH-ray pyramid visibility, fixed quadrature/shared cached lighting, isolated lazy kernel, bounded submissions and native correctness/performance comparison.

- 2026-11-24 — Implement source-triangle geometry after review. CPU preservation/capacity/BALL checks and native Boxes28source versus6784Medium count/cache/UI/projection checks pass; source lighting remains per triangle and dense-source GPU costs are not claimed.

- 2026-11-24 — Specify owner-requested source-triangle hemisphere geometry, with explicit BALL fallback, device capacity and bounded source-only submissions.

- 2026-11-24 — Implement optional pyramidal raster maps after independent review. Native both-loop radiometry/floor/seam/depth tests, secondary and lifecycle checks pass; frozen legacy shader/pixel hashes match. Native dense pyramid8 GPU bake2.42s versus straight1.87s/conservative3.17s; retain default and document limited timing evidence, seam allowance and extreme-scale clipping diagnostics. Production remains Draft.

- 2026-11-24 — Specify owner-authorized pyramidal hemisphere raster experiment before implementation: four clipped faces, shared square, weighted integration and independent lazy pipelines; native quality, performance and old-mode regression evidence required.

- 2026-11-24 — Isolate conservative coverage with two-stage specialization and lazy graphics caching. Native frozen/stripped/fixed legacy radiance hashes match; pipeline-count/reuse and both-loop coverage/lifecycle fixtures pass. Limited native GPU map-bake timings improve, with host/driver variance documented; no production approval or default change.

- 2026-11-24 — Specify specialization and lazy compilation to isolate conservative coverage from existing hemisphere modes after owner reports a speed regression; controlled native A/B and exact radiance checks required.

- 2026-11-24 — Implement optional conservative-quad fisheye projection after independent review. GPU floor half-disk/bounds/depth cases and fixed-camera native boxes comparison pass; improved projection coverage retains existing coarse-lighting bias. Native shared-edge roundoff guarded only for local coverage tests; strict BVH queries unchanged. Dense tendrils cache/disposal passes, with higher coverage setup cost recorded.

- 2026-11-24 — Specify owner-authorized conservative-quad fisheye coverage experiment before code; exact local triangle/depth tests avoid straight-footprint loss.

- 2026-11-24 — Set hemisphere defaults to fisheye and8x8 per owner request; preserve reference path-tracing startup and optional cube/16 choices.

- 2026-11-24 — Implement map-only isolate view after independent review; separate receiver photon term, cache-only display switching and GPU/native known-contribution/prefix/cache checks. Full lighting remains unchanged.

- 2026-11-24 — Specify map-only isolate view before code, with separate cached map bank and exact exclusion of receiver caustics/direct light.

- 2026-11-24 — Implement original-surface sample lighting after independent review; CPU provenance and GPU flat/tilted/mixed-normal tests pass. Native A/B did not recover brightness and slightly worsened error, so default remains off.

- 2026-11-24 — Specify owner-authorized original-normal/source-position patch lighting experiment before code.

- 2026-11-24 — Implement optional planar secondary cached light after independent review. Analytic48-case GPU and native quality/cache checks validate path partition; small mean-energy recovery with substantial setup cost keeps default off.

- 2026-11-24 — Specify optional deterministic planar-mirror secondary diffuse/environment gathering before implementation.

- 2026-11-24 — Implement scene expansion after independent review: diffuse material-homogeneous cuts and outward BALL proxy meshes; CPU geometry checks and native finite rendering/automatic controls across all17 scenes pass. Exact analytic primary/shadow/photon geometry unchanged.

- 2026-11-24 — Specify owner-authorized hemisphere scene expansion before code: diffuse cluster proxies and indirect-only BALL tessellation; preserve exact primary transport.

- 2026-11-23 — Implement one center-receiver map per image pixel; retain four camera rays and gate shared light by receiver depth. Independent review and focused CPU/GPU/native cache/cancellation checks pass; storage16B/pixel and one-quarter map batches.

- 2026-11-23 — Specify owner-authorized pixel-frequency hemisphere maps before code; retain camera antialiasing and enforce shared receiver depth compatibility.

- 2026-11-23 — Implement direct fisheye projection after independent review. GPU clipping/reduction and native full-scene cache/quality/timing comparisons pass; straight-edge approximation adds about1% mean darkening relative to cube. Timing gains vary by map size; no consistent speed claim.

- 2026-11-23 — Specify owner-authorized direct straight-triangle fisheye projection experiment before code, including hemisphere clipping and one total low-resolution disk.

- 2026-11-23 — Implemented per-hit hemisphere maps with independent spec/conformance review, material-isolated mirror-cluster proxies, cached centroid lighting, photon-bank budget filtering and bounded raster scratch. Focused native/software analytic and cache/lifecycle checks; full-scene comparison strongly reduces bright outliers but retains about6% mean darkening and significant setup cost. Production status/requirements unchanged.

- 2026-11-23 — Specify owner-authorized per-hit hemisphere raster/quadrature experiment before code, with mirror-cluster bounds/patch simplification, cached diffuse-patch lighting plus optional photons, bounded scratch and explicit omitted paths/bias.

- 2026-11-23 — Implemented the isolated mesh photon experiment: complete typed target distribution with retention, up to four mirror reflections, depth-banked world gathering, and exact first-diffuse path substitution. Focused CPU, both-loop GPU/browser, and native NVIDIA fixture/lifecycle/regression checks passed; full-scene measurements reduce outliers but retain spatial bias and uncached-path noise. No production status or requirement changes.

- 2026-11-22 — Mesh profiling follow-up specified before code: retain the complete target distribution across seed/budget/gather-radius edits. Native target setup dominated at about1.8s; geometry/light changes still invalidate metadata.

- 2026-11-22 — Record owner-authorized scalable mesh sampling and up-to-four mirror photon experiment before implementation; depth-banked gather preserves per-ray budget while sharing existing world/view caches.

- 2026-11-22 — Reflective tendrils scene spike implemented and independently
  reviewed: full/preview silvery triangle-mirror presets with planar panels and
  diffuse side cards; model/panel material ranges and bounded panel grouping;
  default8surface path tracing and atomic capability/256-target guards. CPU range/
  default grouping tests and original/bounded preview GPU checks pass, including
  actual primary mirror guides, no diffuse denoising on mirrors, per-hit/cached
  panel equality, orbit, state reset and studio preservation. Native full455,044
  model mirror+4panel mirror+8diffuse studio triangles inspected at256x192/64spp;
  faceting and fireflies remain intentional limitations. Tsc/lint/spec checks pass;
  no full library suite, shader/core/DSL changes or production status change.

- 2026-11-22 — Reflective-scene presentation follow-up: first native image reflected mostly dark environment; specify two ordinary diffuse studio side cards for contrast, scoped to the new scenes, before adding their geometry.

- 2026-11-22 — Record owner-requested reflective tendrils with planar mirrors scene before implementation. Reuse perfect-mirror mesh transport, distinguish model/panel ranges, bound planar grouping, and explicitly retain photon target limits.

- 2026-11-22 — Unified mirror photon spike implemented and independently reviewed:
  finite-triangle area proposals with PDF-correct flux, shared spherical/planar
  targets/index/view cache, mixed tendrils presets and exact single-mirror class
  substitution. CPU target/geometry checks and actual original/bounded WGSL/
  browser checks pass, including energy, prefix/tint/zero/budget, scope invalidation,
  decomposition, denoise, odd sizes and cancellation. Native full mixed scene
  outliers199/189->87/82 at16samples; fullrelativeRGB RMSE3.85/3.71%->2.08/2.01%.
  Critical qualification: planar photon reflected mean is33-35% below64-stratum
  virtual reference at radius0.1, persisting with262k launches. Filtering bias is
  a hypothesis, not proven; fewer outliers do not establish equal physical accuracy.
  Existing virtual/sphere-only controls retained. README records costs and artifacts;
  Existing sphere gather regression passes both software loops; existing planar
  fixtures pass both native loops plus browser/lifecycle regression. Redundant
  slow software planar run ended without a result; native equivalent passed. Production
  remains Draft with no new requirement IDs/core changes or full suite.

- 2026-11-22 — Record owner-authorized unified planar/spherical photon experiment before code: shared target selection/cache, area-to-solid-angle weights for planar triangles, exact single-mirror substitution and mixed tendrils presets. Existing estimator controls retained.

- 2026-11-22 — Spherical tendrils spike implemented and independently reviewed:
  shared-builder BALL presets, first-diffuse spherical photons through ideal
  camera prefixes, tiled view gather and denoise ordering. Focused original/
  bounded WGSL/browser checks and existing photon/gather/BALL regressions pass;
  no full library suite. Native final256x192/16samples/8surfaces,65kphotons/radius0.1
  vsindependent1024sample reference: outliers19/14->3/2,full relativeRGB RMSE
  21.84/18.81%->6.10/5.15%. Isolated finite-reference spatial error remains high;
  no unbiased/local-accuracy or speed claim. Larger photon budget/radius marginal
  in this comparison. README/handover record costs, artifacts and thin-surface
  smoothing/leakage limits. Production stays Draft; no new requirements.

- 2026-11-22 — Record owner-authorized tendrils with a spherical mirror and first-diffuse spherical photon cache experiment before implementation. Reuse shared traversal/view storage; preserve reference transport and measure thin-branch bias.

- 2026-11-22 — Planar first-diffuse reflected-light spike implemented and
  independently reviewed. Shared virtual-sample/grouping helpers preserve old
  probe fingerprint; grouping now rejects shallow bends. Photon view cache
  factored into generic injected-transport/tiled cache. Denoise instrumentation
  runs before helper WGSL append. Twelve directed GPU cases plus browser tests
  pass point energy, footprint/blockers/grazing, prefix tint/emitter stop/BALL,
  scope/budgets, cached/per-hit prefix agreement, denoise, odd tile counts,
  atomic limits, invalidation and active-tile cancellation/disposal in original/
  bounded software and native NVIDIA runs. Existing photon gather/BALL/ray/
  circular and probe regressions pass. Four light strata chosen after4/16/64
  native full-tendrils comparison: outliers193→71 and189→69, relative RGB error
  about3.84→1.79% and3.78→1.80%, near-identical across strata budgets. Warm
  256×192 preparation wall about0.60/1.05/3.20s respectively; cold compilation
  and remaining transport costs documented. Per-hit/cached full-tendrils output
  matched exactly at128×96/4strata. No universal speed claim, no core/API changes,
  no full library suite per owner's spike workflow; production spec stays Draft.

- 2026-11-22 — Independent design review clarified watchdog protection:
  restrict direct per-hit virtual controls to128×96/<=16 strata, guard resize
  before mutation and guide UI choices; tiled cache is the full-resolution mode.

- 2026-11-22 — Record owner-authorized planar reflected-light/first-diffuse
  tendrils experiment before code, with shared virtual sampler, generic view
  cache, bounded tiles, exact path class and future curved-solver boundary.

- 2026-11-22 — Indexed/cached photon gathering implemented and independently
  reviewed. Fixed per-hit camera control added for comparisons; indexed per-hit
  is default after warm paired benefit, cached remains opt-in. Gather-only
  timestamp endpoint fixed and tested; inactive view readback rejected. CPU,
  original/bounded SwiftShader and native NVIDIA tests pass same-pattern
  prefixes1/2/3/5/8, budget1, path counts, denoise, odd dimensions, reuse and
  invalidation, cancellation/disposal during active capture, plus prior photon
  and BALL/fingerprint regressions. Native cached/fixed pixels identical across
  1/8/64 scenes, flat/indexed maximum difference1.2e-7. Cached sampling about2–3×
  faster than same-camera direct control in warm measurements, with extra
  camera-dependent storage/setup and fixed-pattern aliasing limits documented.
  Full library suite omitted per owner's spike workflow; no core/public API edits.

- 2026-11-22 — Record owner-authorized indexed/cached photon-gather experiment,
  separate profiling, bounded binding7 storage, fixed2×2 camera sample cycling,
  explicit quality/lifecycle tests and preserved flat stochastic reference.

- 2026-11-22 — Photon-caustics spike implemented and independently reviewed.
  Focused CPU/actual-WGSL tests pass original/bounded loops on SwiftShader and
  native Chrome157/NVIDIA Pascal: weighted point/finite/tiny-emitter energy,
  blockers/overlapping cones, gather/kernel/plane/normal/collision/Float32-boundary
  cases, exact path-class substitution, deterministic rebuilds, reuse,
  invalidation and partial-bake cancellation/disposal. Default BALL and original
  triangle-only fingerprints remain unchanged. Native256×192/16-sample two-seed
  comparison against1024-sample reference reduces diagnostic outliers142→2 and
  132→0, relative RGB RMSE15.78→8.66% and15.05→8.88%. Transport GPU cost about5×;
  cache/smoothing bias and finite-reference limits documented in spike README.
  Shared fixed-total and2048-launches/ball1/8/64 cases measured. Production
  specification remains Draft; no new requirements or core implementation.

- 2026-11-22 — Independent photon design review approved after clarifying
  EPSILON point-emitter convention, radius-sized grid cells and programmatic
  budgets for constant-photons-per-ball scaling. No production spec approval.

- 2026-11-22 — Record owner-authorized shared photon-caustics spike design,
  exact replaced path class, weighted emission, bounded deterministic cache,
  lifecycle and1/8/64-ball quality/scaling checks before implementation.

- 2026-11-22 — Plan native BALL spike intersection/reference scene integration
  alongside SPEC-0210; preserve explicit unsupported-mode errors for curved shapes.

- 2026-11-22 — Surface-probe experiment complete with independent conformance
  approval. Focused CPU checks, 17 SwiftShader GPU projection/energy/lookup cases,
  browser transport/cache/lifecycle and original/bounded identity pass. Fifteen
  energy/lookup cases and scene measurements pass on native NVIDIA Pascal.
  Cached mode reduces same-sample mirror-scene outliers, with approximate image
  bias and unchanged maximum positive error. 64-probe full tendrils cache is
  7.2 KiB, peak GPU scratch 4.27 MiB, bake 0.91–1.39 s wall. No equal-time/net-speed
  win established; exact primary mirrors/fallback retain documented noise.
  Existing one-bounce/proxy generated WGSL is byte-identical after factoring;
  default paths and legacy/production/atlas code remain unchanged. Owner's
  focused-spike workflow retained; full repository suite not run. README records
  definitions, measurements, limitations and temporary evidence paths.

- 2026-11-22 — Native prototype evidence selects 64 as initial probe budget:
  256 probes did not improve this tendrils case (6.29% versus 6.27% whole-image
  RMSE) but cost 3.65 s versus 0.91–1.39 s bake. Keep 256/1024 selectable. Simplified
  cut preserves measured quality while selecting 5.5M versus 27.0M triangles
  across 64 probes; full-cut reference remains available. Independent review's
  interleaved mirror membership regression fixed before final verification.

- 2026-11-22 — Plan owner-authorized surface-probe irradiance experiment before
  code: bounded temporary hemisphere projections, receiver-dependent BVH cuts,
  explicit finite-mirror source quadrature and world-space irradiance reuse.
  Independent spec review approved after clarifying shadow-toggle visibility,
  bounded/empty probe grids, point-emitter parity and grazing-cell energy.

- 2026-11-21 — Diffuse denoising experiment implemented with independent plan and
  conformance review, default disabled. Shared transport instrumentation splits
  indirect light, preserves direct lighting/exact primary mirrors and feeds an
  optional geometry-guided demodulated 5x5 filter at preview cadence. Native GPU
  fixtures and scene comparisons pass; 384x288/16-sample full tendrils relative
  whole-image RMSE falls from 5.6% to 3.5% against a finite 256-sample reference.
  Fine/mixed geometry and primary reflections stay noisy; fireflies broaden into
  patches. Warm full-scene filter cost about 2 ms/preview; buffers 80 bytes/pixel.
  Focused checks and final lifecycle evidence recorded in spike README/handover;
  no production status, dependencies, atlas behavior or full-suite expansion.

- 2026-11-21 — Plan owner-authorized optional diffuse spatial denoising experiment
  before code: separate indirect transport, conservative primary surface guides,
  geometry-guided demodulated 5x5 filter, raw comparison and focused evidence.
  Independent spec review approves after clarifying direct-only bypass, plane
  weight, readback defaults/disabled rejection and eligible-coverage evidence.

- 2026-11-21 — BVH diffuse proxy experiment complete with independent spec and
  conformance approval. Default paths, base binding layouts and atlas unchanged;
  direct-light evaluation shared with optional one-bounce/proxy pipelines.
  CPU summaries/validation, spike type/lint/source/spec checks, SwiftShader
  cache/control/cold lifecycle and original/bounded GPU probes pass. Probes
  witness partial coverage with zero triangle tests, exact refinement/ties/mirror
  guards and analytic prepared front/back RGB. Existing mirror/ray/circular
  fingerprints and mirror fixtures remain unchanged. Review's raw-albedo issue
  was reproduced before clamping centroid RGB; degenerate clusters also refine.
  Native Chrome 157/NVIDIA Pascal paired 384×288/64-sample runs and visual
  comparisons complete: no consistent speed/grain improvement established;
  whole-image relative RGB RMSE about 0.2–0.8% against finite-sample one-bounce
  references. About 22.05 MiB GPU summaries/73.05 MiB retained CPU source, 0.59–0.66 s
  CPU build and 30–40 ms GPU lighting refresh. Keep experimental opt-in and paths
  default. Full repository suite/atlas regression not run; evidence in README.

- 2026-11-21 — Plan owner-authorized BVH diffuse experiment before code: lazy
  coherent-cluster proxies with directional partial coverage/cached direct RGB,
  explicit one-bounce ray reference, exact primary/mirror traversal and separate
  cache/performance/error evidence. Default paths and atlas remain unchanged.

- 2026-11-21 — Tendrils mirror preset complete, with independent spec and
  conformance approval. Focused CPU placement, spike tsc/Biome, spec lint and
  Chromium preset checks pass: full 455,052 triangles, source identity, finite
  output, reset/resize reproducibility, resource retention and unchanged original
  mirror image. Native Chrome 157/NVIDIA Pascal 384×288/128-sample composition
  visually inspected. No shader changes, full suite or atlas work.

- 2026-11-21 — Plan a full-detail tendrils mirror preset before code, reusing
  existing geometry/mirror transport with studio-aware panels and a small preset
  camera offset that survives reset without accumulating on resize.

- 2026-11-21 — Perfect-mirror milestone completed and independently reviewed:
  shared delta transport, private tags, four mirror triangles in the demo, emitter
  visibility and cached receiver guards. CPU geometry/source, spike tsc/Biome
  and spec lint pass. SwiftShader/native NVIDIA each pass 20 directed cases in
  both loop modes; native output agrees exactly. SwiftShader scene/cache and
  replacement/disposal checks pass, with pre-change diffuse hashes unchanged.
  Native replacement/disposal and visual 256-sample demo pass. Review's tiny
  emitter issue was reproduced before adding the documented EPSILON point-light
  policy and regression. Evidence in spike README; production status stays
  Draft, atlas remains parked, full repository suite intentionally not run.

- 2026-11-21 — Plan owner-authorized perfect-mirror spike before code: private
  surface tags, shared delta scattering, reflected emitter/environment, cache
  receiver guards, boxes/mirror-panel scene and focused analytic/image checks.
  Glossiness/specularity/metallicity and refraction remain deferred.

- 2026-11-21 — Independent spec and final conformance reviews approve the
  retained spike experiments. Focused CPU/GPU, source-loop, type/lint and spec
  checks pass. Post-default UI smoke and bounded-loop quick comparison pass.
  Atlas remains parked; production status remains Draft; no full suite run.

- 2026-11-21 — Final native comparison selects SAH+32-team defaults before code:
  setup median8.16→5.62s, projection6.78→4.61s, cached diffuse1.18→0.60s,
  exact images/masks and~3.46% fewer processed candidates. Retain references,
  document cold SAH build latency/node-memory cost and discarded culling losses.

- 2026-11-21 — SAH screening yields~3.6% fewer candidates and2–5% GPU gain.
  Before code, plan8/16/32/64 cooperative triangle teams to amortize barriers,
  preserve exact coverage, and compare the best width across both tree builders.

- 2026-11-21 — Discard early AABB culling prototypes after focused correctness
  passes but native full-tendrils losses. Before follow-up code, choose16-bin SAH
  with stable partitions, shared bounds/serialization and depth32 median fallback.

- 2026-11-21 — Plan owner-directed circular candidate-pruning experiments before
  code: exact AABB slab/frustum tests with conservative coverage slack, optional
  measured footprint/SAH follow-ups, focused checks only, retain reference and
  park atlas. Discard net regressions and record any default decision.

- 2026-11-21 — Loop experiment verified on software/native NVIDIA with strict
  image/mask/reference checks. Paired timings remain mixed after full-resolution
  conditioning; keep original default, bounded opt-in. Record both timing sessions.
  Owner directs focused checks for future spike-only iteration; add explicit
  quick smoke mode while retaining exhaustive oracles and production checks.

- 2026-11-21 — Independent loop-experiment spec review approved; clarified the
  explicit builder triangle/node admission bounds before implementation.

- 2026-11-21 — Plan owner-authorized compiler-friendly loop experiment before
  code: optional source variant with retained traversal guards/termination,
  strict source and GPU reference checks, isolated native paired measurements
  for circular preparation, cached diffuse and ray-only transport.

- 2026-11-21 — Complete optional circular shared-frontier experiment after
  independent conformance review: strict reference/deep-membership/ID/overflow/
  odd-edge/lifecycle checks pass on software and native NVIDIA; full checks and
  regressions pass. Native paired setup is slower (7.99-8.77 s versus5.61-6.27 s)
  with exact images and unchanged72MiB cache; retain independent-team default.

- 2026-11-21 — Independent spec review found no blockers; clarified conservative
  membership semantics and offset-origin coherence gating before implementation.
- 2026-11-21 — Plan owner-authorized circular 2×2 shared BVH frontier experiment
  before code: bounded complete cutsets, per-hit membership and projection,
  integer receiver IDs, conservative independent fallbacks, strict comparison
  fixtures and native full-tendrils measurements; initial defaults unchanged.

- 2026-11-21 — Hardware clip-plane spike complete on native NVIDIA: 192 unchanged
  directed cases and shared client lifecycle/capability/memory checks pass,
  including nonidentity compacted pair emission on quota16 tendrils preview.
  Full tendrils hardware 20.54-21.86 s wall / 10.29-10.39 GPU seconds, active atlas
  workspace ~5.03 MiB versus fan ~87.03 MiB. Fan observations 48.06/25.67 s show
  an unexplained first-run outlier; circular compute remains 5.55 s. Hardware/fan
  RMSE ~0.00000211, max ~0.000745, exact within-strategy rebuilds. Keep compute
  clipping default and park further small-map atlas tuning: target not met.
  Preserve strict SwiftShader FAIL at near-apex 4x4/hit 1/cell 7 (28528 vs28656);
  no oracle/expectation weakened or software fallback added. This unresolved
  portability finding prevents general verification/production promotion.
  Full check 733 tests/189 files/builds, spike tsc/Biome, fan 192/angular 84 pass;
  production specifications remain Draft. Native/portable evidence in spike README.

- 2026-11-21 — Directed near-apex verification motivates placing the existing
  near plane in canonical depth clipping too (zClip=z-EPSILON, w=z), avoiding
  intermediate canonical clipping at w=0 before user planes. Retain the exact
  coverage oracle and six explicit near/far/tile planes.

- 2026-11-21 — Plan owner-authorized hardware clip-distances atlas experiment
  before code: bounded 8-byte ID pairs, shared original geometry/frame ABI,
  homogeneous vertex projection and six hardware clip planes, shared fragment/
  reduction/scheduling/lifecycle, optional-feature rejection and feature-off
  tests, active/resident memory accounting, independent coverage and warmed
  full-tendrils comparison against fan atlas and circular compute raster.
  Preserve production Draft status and isolate all runtime changes in spikes/.

- 2026-11-21 — Native scheduling-only full-tendrils repeat confirms 97.53-98.67 s
  single-window versus 24.39-26.86 s batched, exact images/work, readbacks reduced
  from 21,718 to 2,423-2,473. Keep shared batching enabled. Initial paired GPU
  compaction observation is slower (~34.4 versus 24.6 s), despite fewer scheduled
  slots and exact output; select atlasCompaction false as default and retain the
  optional reference experiment. Final paired compaction repeat: 33.24-34.41 s
  versus static 24.63-25.92 s; scheduled hits fall from 92,332,032 to 6,060,293,
  but actual 347,279,672 candidates/335,333,146 fan triangles and images agree
  exactly. Compute raster reference is 5.07 s. Keep batching on/compaction off;
  native diffuse refinement reuses maps and stays finite. Independent 576-case
  static/batched/compact coverage, injected early-window errors, deterministic
  zero-work tail and 84 angular regressions pass, plus full 733-test check/builds,
  spike tsc/Biome and independent conformance review. Details in spike README.

- 2026-11-21 — Plan active-hit compaction before GPU code changes. Existing full
  data has 347 million candidates but 5.69 billion fixed candidate slots (~6.1%
  filled). Preserve the static path and add optional GPU ping-pong active lists
  with indirect dispatch, stable tile IDs, shared shaders, bounded scratch and
  exact-output/work checks. Benchmark separately from submission batching.

- 2026-11-21 — Plan owner-authorized full-tendrils atlas performance experiment
  before code. First isolate synchronization: shared adaptive scheduling of up to
  16 windows per submission/readback, completion predicates, per-window snapshots
  and timestamps, one-window reference via existing batching control, exact
  output/work parity and directed streaming/lifecycle/error checks. Then use
  native full-detail measurements to decide whether GPU work needs compaction.
  Keep production Draft status and spike-only scope.

- 2026-11-21 — Native hardware-atlas diagnostic passes 192 independent cases and
  all three scenes at 512x384/four camera hits/one shadow pass. Hardware coverage
  agrees closely with software raster (RMSE ~0.00001-0.00002; quotas exact), but
  setup is slower: full detail 91.92-149.30 s wall versus software 5.05 s; hardware
  draw uses only 0.64-0.76 GPU seconds. Candidate generation and 21,718 status
  windows dominate. Retain optional mode/default 64; prioritize pruning, active
  compaction and fewer readbacks in future experiments. Document observational
  timing conditions, approximation and extra ~87 MiB workspace in spike README.
  Full check passes 733 tests/189 files plus builds; independent conformance review
  found no blockers and requested explicit clipped-fan/snapshot witnesses, added.
  Reviewed atlas suite passes 192 cases/six groups; existing compute raster
  168/six and angular resolution 84/nine regressions pass with unchanged timeouts.
  Spike strict tsc/Biome/spec lint pass. Production specifications remain Draft;
  no new production requirements.

- 2026-11-21 — First native diagnostic exposes status-readback overhead and
  excessive small-window costs. Increase only atlas chunk capacity from 1024 to
  4096 tiles, the next square batch whose 84 MiB vertex buffer fits core 128 MiB
  storage-binding limits. Preserve old compute chunk sizes. Restore the existing
  software raster kernel's in-place polygon setup after a slower diagnostic with
  a shared array-return helper; atlas keeps in-place setup with shared clipping,
  frame and lighting helpers and parity fixtures. Full-scene diagnostics omit the
  already demonstrably slow 16-candidate setting; retain it for user comparison.

- 2026-11-21 — Plan owner-authorized hardware-raster atlas spike before code:
  bounded padded atlas, resumable 16/64-candidate windows, GPU-compacted clipped
  fans and indirect draw, hardware coverage/circle guard, cached reductions,
  separate stage timings and strict overflow/lifecycle/reference verification.
  Preserve other modes/defaults and production Draft status.

- 2026-11-21 — Final circular-raster verification complete: full check 733 tests/
  189 files plus spike strict tsc/Biome/spec lint pass. Raster 168 directed cases,
  independent analytical lighting and six lifecycle groups pass with lazy pipeline
  creation/disposal; earlier angular 252/seven groups and final size 84/nine groups
  pass, retaining
  existing startup timeouts. Native 56 default-grid cases and three-scene/full 512
  smoke confirm lazy first use and cache reuse. Earlier native 168 cases and warmed
  timing/quality comparison remain valid for the unchanged raster kernel. Logs,
  reproducible helper and approximation limits are in the spike README. This
  verifies the throwaway experiment only; production status remains Draft.

- 2026-11-21 — Before implementation of startup fix: eager raster-pipeline
  compilation caused an existing portable-browser startup check to time out.
  Require lazy shared per-grid/schedule compilation, keeping existing timeout
  checks unchanged; verify dispatch readiness and disposal during first use.
  This reduces work in modes that do not select the new raster experiment.

- 2026-11-21 — Circular raster native verification: all 168 independent flat-
  cutoff visibility cases pass on NVIDIA Pascal, including reversed order,
  near-apex clipping, inside/on-light hits and the intentional curved-depth
  approximation. Both strategies produce identical complete images/rebuilds.
  With clip fast path, full-detail teams 5.55–5.73s versus angular 6.77–7.83s;
  independent hits 22.84–24.73s. Keep teams default and both schedules optional;
  the separate 256-ray-sample run is faster and has different camera sampling.
  No general/equal-quality speed claim. Image differences and benchmarks are
  recorded in the spike README. Portable 168 cases/lifecycle checks also pass;
  final-default/full-regression verification follows. Production remains Draft.

- 2026-11-21 — Record raster scheduling decision before default change: choose
  triangle teams for this optional mode based on the full-detail baseline
  (6.39–6.52 s versus independent hits 26.81–28.94 s) and post-fast-path preview
  (teams 0.60 s versus hits 2.13 s). Independent hits remain selectable and can win
  on boxes. Shadow rays and default 8x8 resolution remain unchanged. Record final
  fast-path full-scene results after completion; do not claim a ray-mode speed win.

- 2026-11-21 — First native circular-raster comparison: masks/reference checks
  pass, but dense-scene independent-hit scheduling is substantially slower than
  angular maps; teams are comparable. Before finalizing, test a clip fast path
  that accepts already-contained triangles and rejects wholly out-of-slab ones
  before polygon clipping. This preserves the defined clipping/coverage behavior.

- 2026-11-21 — Plan owner-requested circular Cartesian raster experiment before
  implementation: row-span bitmasks,52active cells at8x8, no per-cell intersection,
  near/front-plane clipping and count-based center-light approximation, independent
  hit versus8-triangle-team batching, separate optional mode and inspector,
  independent reference/lifecycle checks and native quality/performance comparison.
  Existing modes/defaults retained; normal refinement postponed; spike-only scope.

- 2026-11-21 — Verified chosen batch8 default: full npm run check passes
  (733 tests/189 files, three explicit browser-suite skips, all builds); dedicated
  strict spike tsc/Biome/spec lint pass. New browser suite passes 252 directed
  references/seven lifecycle groups; existing size suite passes 84 references/
  nine groups; existing map suite passes 28 references/16 groups. Independent
  reference predicates and production requirements/tests remain unchanged.
  Logs /tmp/pathtracer-triangle-{check,browser-final,size,maps}.log. Native timing
  evidence and reproducible helper are recorded in the spike README. Keep this
  production spec Draft; no implementation outside the throwaway spike.

- 2026-11-21 — Native experiment decision before default change: 8-triangle
  batches reduce projection GPU time on boxes, preview and full tendrils with
  bit-exact complete radiance and sampled camera masks. Full-detail 512x384
  four-camera/one-shadow-pass projection: scalar 12.42–15.39 s; batch4
  8.19–9.23 s; batch8 8.03–8.32 s. Adopt batch8 as the spike application
  default, retain 1/4 for comparison and keep default map resolution 8x8.
  Two alternating runs/variant after small-image warmup are diagnostic only.
  All 252 native/SwiftShader directed ray-reference cases pass. Production Draft
  status and postponed normal-guided refinement remain unchanged.

- 2026-11-21 — Plan owner-authorized triangle-projection batching experiment:
  scalar reference plus batches 4/8, shared traversal/projection math, bounded
  workgroup scratch and candidate-count semantics, correctness/lifecycle checks
  and native timing comparisons before choosing a default. Keep default 8x8 and
  postpone normal-guided refinement. This remains isolated throwaway spike work.

- 2026-11-21 — Completed 6x6 spike extension. All three sizes pass 72
  independent BVH/brute-force GPU reference cases in Chromium/SwiftShader and
  native Windows Chrome 157/NVIDIA Pascal. Selector/inspector, mask packing,
  cache reuse/invalidation, camera/shadow budgets, batching/profiling, fallback,
  resize/scene changes, interruption/disposal and no-timestamp checks pass.
  Native 6x6 boxes/preview/full scenes and 512x384 full-detail tendrils with four
  camera samples, one shadow pass and eight diffuse samples render finite output;
  diffuse-budget changes reuse maps. Full npm run check and spike tsc/Biome pass.
  Logs /tmp/pathtracer-map-six-{browser,check,native}.log; screenshot
  /tmp/modeler-six-native.png inspected. Draft status and production scope retained.

- 2026-11-21 — Planned owner-requested 6x6 intermediate map resolution with
  36 actual invocations/directions, unchanged independent budgets/default 8x8,
  two-word mask validation and per-size GPU reference/lifecycle checks. Normal-
  guided coverage/refinement remains postponed; no production spec promotion.

- 2026-11-21 — Planned owner-requested 4x4/8x8 map-resolution experiment:
  shared shader specializations with 16/64 actual invocations, equal-angle
  normalization, sized inspector/cache identity, unused-mask-bit clearing and
  per-size GPU references including a thin-blocker quality witness. Keep 8x8
  default and fixed per-hit result storage; no production spec promotion.
  Verified: 48 directed GPU references and nine new browser groups pass, plus
  existing map/camera suites and full repository checks. Native NVIDIA passes
  both sizes/all scenes; repeated-size images match exactly. Full-detail map GPU
  time is 8.18–8.41 s at 4x4 versus 12.90–17.17 s at 8x8 in headless diagnostics.
  The thin-blocker witness explicitly records lost detail at 4x4.


- 2026-11-21 — Verified adaptive preparation: CPU policy checks, six new browser
  groups, existing map/camera suites and full repository checks pass. Native
  NVIDIA observes multi-chunk batches with/without timestamps and bit-exact
  images on all scenes. Boxes submissions fall 772 -> 92 and setup ~2.6 s ->
  0.40–0.46 s; variable full-detail GPU times do not establish its speedup.
  README records diagnostic methodology and limits; production remains Draft.


- 2026-11-20 — Planned owner-requested adaptive shadow-preparation submissions:
  20 ms target, <=16 existing chunks per batch, twofold growth, bounded query
  windows, one in flight, independent reference toggle and actual-work counters.
  Preserve seeded samples and exact images; keep cancellation between batches.
  Software evidence: even a missed-surface 1024-group dispatch takes ~45 ms,
  correctly preventing growth. Keep the native performance witness separate.
  Only the isolated spike changes; production tracer/material specs stay Draft.


- 2026-11-20 — Planned owner-requested per-camera-hit cached shadows and diffuse
  refinement, independently controlled regular subpixel grids, linear resolve,
  per-camera storage/inspection, invalidation and analytical coverage tests.
  This replaces the map-mode primary-antialiasing limitation of the prior spike;
  production tracer/material specifications remain Draft. Eight analytical GPU
  coverage/resolve cases and nine camera-browser groups pass; native NVIDIA
  verifies per-hit cache reuse and full-detail tendrils at 512x384/four cameras.
  All 22 map fixtures, 16 map-browser groups, 30 ray-browser regressions and full
  repository checks pass; this verifies the isolated experiment only.


- 2026-11-20 — Planned owner-requested independent shadow-map refinement/cache:
  shadowSamples budget, stable primary hits, cached direct RGB, separate timings
  and inspection, safe invalidation and chunk completion/cancellation. Record
  the explicit map-mode antialiasing limitation; ray mode remains unchanged.
  Verified 22 directed GPU cases including averaged shadow refinement and 16
  focused browser groups, all 30 existing regression groups and full repository
  checks. Native NVIDIA confirms cache reuse on all scenes and
  completes full-detail tendrils at 512x384/32 path samples using bounded chunks;
  this single diagnostic does not guarantee avoidance of GPU timeouts.


- 2026-11-20 — Planned the owner-requested optional primary-hit occlusion-map
  experiment: cooperative cone/BVH projection, 64 angular cells, ray references,
  inspector, bounded dispatches and separate GPU timings with directed reference
  tests. Verified: 22 directed GPU cases, 12 focused browser groups and all 30
  existing regression groups pass, along with full repository checks. Native
  NVIDIA fixtures/all three scenes pass; full-detail projection is currently
  more expensive than the ray baseline. README records costs/quality limits.
  No production backend/material/DSL authorization or promotion.

- 2026-11-20 — Planned the owner-requested spike controls sidebar with responsive
  stacking and browser visual/interaction verification. No renderer/API changes.
  Verified desktop/tablet/mobile placement, no overflow, controls/orbit and
  retained render dimensions in Chromium; full repository check passes.

- 2026-11-20 — Planned the owner-requested early-exit shadow baseline in the
  spike, sharing traversal/intersection logic with closest-hit rays and retaining
  a reference switch. Added directed GPU visibility, early-return witness and
  image-equivalence acceptance checks; production scope remains unchanged.
  Verification: 30 WebGPU browser groups and full repository checks pass;
  native NVIDIA directed tests and all three seeded scene comparisons pass.
  Layered visibility uses two triangle tests versus four BVH/33 brute-force
  closest-hit tests. Variable native timings do not establish a general speedup.

- 2026-11-20 — At the owner's request, defer spike DOM measurement reporting and
  statistical formatting until render completion. Keep progressive canvas updates
  and timestamp collection; remove sorting from the adaptive timing mean and add
  browser mutation checks for completion-only reporting. Production scope unchanged.

- 2026-11-20 — Planned adaptive bounded sample batches, throttled first/final-safe
  preview refreshes and display conversion in presentation only. Added explicit
  revised timing units and equivalence/replacement checks for the throwaway spike.
  The production one-callback/one-sample draft is unchanged pending review.
  Experiment verification: 26 real WebGPU browser groups and full library checks
  pass. Native NVIDIA reference/adaptive radiance matches exactly across boxes
  and both tendrils presets; adaptive boxes use 22 submissions/seven previews for
  128 samples. Variable GPU costs preclude a general performance-speedup claim.

- 2026-11-20 — Planned optional, batched GPU pass timestamps and separate CPU/
  wall measurements in the isolated spike, with profiling-off equivalence and
  unavailable-feature checks. Production backend/API scope remains unchanged.

- 2026-11-19 — Recorded selectable experiment resolution with a higher default,
  safe target replacement and geometry/BVH reuse. This remains spike evidence;
  production lifecycle/capture conformance is not implied.

- 2026-11-19 — Extended the isolated experiment with BVH/brute-force selection
  and box/preview/full-tendrils studio presets. CPU reference checks and real
  WebGPU image, reuse and scene-replacement checks pass. No production backend
  or material specification is promoted by this evidence.

- 2026-11-19 — Recorded the owner-requested spherical soft-shadow experiment:
  visible-solid-angle sampling, a radius slider and fixed-total-power weighting
  live only in spikes/. Production area-light semantics remain deferred.

- 2026-11-19 — Recorded an isolated diffuse proof of concept under spikes/ at
  the owner's suggestion. It renders existing DSL triangles on WebGPU with
  bounded progressive sampling and shadows; browser evidence is experimental,
  not implementation approval or production backend/material conformance.

- 2026-11-19 — Linked the owner's separately requested SPEC-0200 material
  draft. Base color, roughness, metallic and emission are now specified as a
  related proposal; the existing diffuse-only integrator scope is unchanged
  pending an explicit renderer-profile decision.

- 2026-11-18 — Drafted at the owner's request. Recommends a separate WebGPU
  compute implementation behind RenderBackend, with shared utilities rather than
  a new scene pipeline. Captures scope, retained animation, progressive budgets,
  deterministic capture and explicit compatibility decisions for review.

- 2026-11-18 — Independent draft review identified mixed zero-slot homogeneous
  vertices, the API's export-aspect render/reset boundary and f32 admission
  bounds as additional approval decisions. Made those explicit and reused the
  public Scheduler type. The document remains Draft; no runtime changes.

### Material reflection milestone (2026-11-28)

SPEC-0220 extends the authoritative production baseline with ideal reflection,
Fresnel and metallicity. Its requirements supersede the earlier postponement of
reflectivity/metallicity shading only. Legacy geometry remains diffuse;
glossiness and transmission shading remain postponed. The optional reflections
feature request remains unsupported; explicit surface-v1 reflection is intrinsic.

### Scale-based spherical light extension (2026-11-28)

SPEC-0230 supersedes earlier point-only/finite-light deferrals: IR Light and
RenderLight add optional readonly radius:number (missing means0); DSL LIGHT
resolves abs(accumulated scale). Retained playback preserves radius. Raster
backends accept radius and retain point-light shading; the production tracer
samples spherical lights and shows them on primary/delta paths. Existing rule
pruning and bundled scene sources are unchanged.

### Optional BVH normal-map indirect lighting (2026-11-28)

SPEC-0240 adds immutable indirectLighting options, exported
PathTracerIndirectLightingOptions/PathTracerIndirectLightingStats types and
getIndirectLightingStats() on the production tracer. Its opt-in terminal
cluster approximation supersedes exact secondary shading only for eligible
diffuse hits; default stochastic transport is unchanged.

### Optional targeted reflection replacement (2026-11-29)

SPEC-0250 adds reflectionSampling options and PathTracerReflectionSamplingOptions
through ./render, independently of diffuse indirectLighting. It adds registry
counts/bytes/preparation/builds to getIndirectLightingStats(). A separately
estimated reflected-LIGHT connection term precedes an eligible normal-map
terminal estimate; ordinary is still default. Optional broad post-diffuse
suppression deliberately removes unhandled/chained energy.

### Optional photon mapping (2026-11-29)

SPEC-0260 adds optional photonMapping, exported PathTracerPhotonMappingOptions/Stats
and getPhotonMappingStats() to ./render. It is independent of diffuse maps and
mutually exclusive with targeted reflection replacement. Existing modes/defaults
remain unchanged; SPEC-0260 defines caustic replacement and cache lifecycle.

### Canvas-sized wrapper preview (2026-12-19)

- **RND-R088** (MUST) The wrapper resolution selector MUST retain its fixed sizes
  including 384, offer Canvas 1x and Canvas native, and default to Canvas 1x.
  WebGL2 and WebGPU raster and both canvas-sized tracing modes MUST fill the
  playground's #view rectangle without an inset. Each backing axis independently
  uses max(1, round(cssExtent * factor)), with factor 1 for Canvas 1x and
  devicePixelRatio for native and raster. Numeric tracing presets MUST retain
  their selected square backing and fit a centered square to the shorter
  container side. On initial display and each accepted backing change the
  playground MUST use the accepted width/height for camera projection (CAM-R007)
  without recompiling the scene or resetting camera or playback. The accepted
  backing dimensions MUST be displayed and ray-traced PNG exports MUST use those
  accepted dimensions, including after a rejected resize. Fixed exports remain
  at their accepted selected dimensions. Automatic viewport/DPR resize MUST be
  debounced at the trailing edge by 200ms for path-traced backing resize; CSS
  sizing may remain immediate and raster retains RAF sizing. Viewport dimensions
  mean viewportEl.getBoundingClientRect(), not window size. Explicit choices cancel
  pending automatic work. Unchanged rounded dimensions MUST NOT reset accumulation.
  DPR-only changes MUST be observed without relying on a window resize event.
  Explicit selector changes MUST apply immediately. Failed resize MUST report an
  error and preserve the last accepted backing dimensions, aspect and image.
  Timers, animation frames and DPR listeners MUST be removed on teardown. Raster
  PNG exports remain 1024 × 1024. Gallery generation MUST continue to capture
  square compositions for 192 × 192 previews without stretching the image.
  Backend APIs and the library camera model remain unchanged.
Webapp startup resolution/sample defaults are Canvas1×/128 under SPEC0640; the
library backend's own omitted-option defaults are unchanged.

Given a 760 × 420 container at DPR 2, when a raster or native preview opens,
then its backing is 1520 × 840. Canvas 1x uses 760 × 420 and fixed 384 uses
384 × 384. Given a change to 420 × 760, when resizing settles, then both
automatic axes follow the new rectangle and a sphere still projects as a circle.

Test: ../modeler-playground/test/conformance/pathtracer/canvas-resolution.test.ts — [RND-R088] wrapper
resolution arithmetic and optional native browser witness. The playground's
test/browser.test.mjs checks full-container sizing, circular projection,
fixed/1x/native backing sizes at DPR1/2, resize debounce, failed resize,
PNG dimensions and backend switches. Verify a square render during gallery generation.

Changelog: 2026-11-29 — Draft owner-requested wrapper amendment; independent review
pending before implementation. No backend API/DSL changes.

Changelog: 2026-11-29 — Canvas-sizing amendment Approved under ADR0009 after
independent docs_spec_review and self-review. Clarified preview-container sizes,
trailing-edge debounce, raster RAF preservation and cancellation on explicit choice.

Changelog: 2026-11-29 — Native Chrome158 exposed DPR changes with matching media
queries but no effective change callback. Supplement query observation with a
250ms DPR-value poll; detected changes use the same trailing200ms path. Poll is
cleared with other resize resources. Required behavior and API remain unchanged.

Changelog: 2026-11-29 — RND088 Implemented and Verified. Fixed384 default, Canvas1x
and Canvasnative, accepted dimension label/export,200ms trailing automatic resize,
DPR media-query plus250ms fallback and teardown implemented in wrapper only.
Independent docs_spec_review source/fallback conformance approved. Tagged CPU
arithmetic passes; actual Chrome158 NVIDIA/Pascal native test passes DPR2/1,
PNG dimensions, real container debounce, unchanged accumulation revision, rejected
size/export recovery and raster/tracer switching. Core check830pass/14optional skips.
Evidence /tmp/canvas-resolution-core.log, /tmp/canvas-resolution-build-final.log,
/tmp/canvas-resolution-native-complete.log. Screenshot inspected. No backend API,
DSL, geometry or legacy change; no push/publication.


### Native color tint amendment (2026-11-29)

Approved SPEC0320 supersedes built-in u-driven hue and wrapper H lighting-switch
interpretation. H/L use native hue turns/signed HSL lightness after attribute
interpolation; zero is identity, u/v do not tint, and explicit material baseColor/
emission remain unchanged. This intentionally changes native legacy appearance;
no public API/geometry/IR or custom shader ABI change. Lighting contracts remain
separate. Changelog:2026-11-29 — Added owner-authorized SPEC0320 cross-reference.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.

Changelog: 2026-12-05 — SPEC0640 owner-requested webapp defaults select Canvas1×
and128samples; RND-R088 fixed/native resolution choices and export semantics remain.

Changelog: 2026-12-05 — RND-R088 webapp default amendment Approved with SPEC0640
under ADR0009 after independent review; Implemented then Verified with native5/5
and full core1145pass/27optional skips plus all builds. Fixed384 and native-DPR
choices/resize/export assertions retained; library factories unchanged.

### Shared webapp preview rig (2026-12-05)

SPEC0720 supplies wrapper-only RenderFrame preview lights on every backend when
source lighting and environment are absent. Engine model-light semantics remain
unchanged. Explicit empty lightrule/environment suppress fallback. The ray adapter
retains authored-light compatibility conversion separately; Scene intensities does
not disable a generated preview rig for an otherwise unlit scene.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.
