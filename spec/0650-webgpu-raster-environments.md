---
id: SPEC-0650
title: WebGPU Raster Environment Lighting
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-25
---

# SPEC-0650 — WebGPU Raster Environment Lighting

## Summary

SPEC-1050 adds optional raster shadow attenuation. PCSS uses the emitter radius to filter visibility while retaining point-light shading. Missing or zero radius keeps a point emitter. The playground explains the optional effect alongside mapped lighting.

SPEC-0980 amendment supersedes conflicting defaults below. A plain playground URL prefers WebGPU. Preserve its selection for environment demos. No-map explicit surfaces use studio preview lighting.

An opt-in WebGPU raster environment profile reuses EnvironmentMap for directional
backgrounds, diffuse irradiance, rough reflections and approximate glass. Existing
WebGPU Phong/custom-shader behavior and WebGL2 remain unchanged without this option.

## Motivation

The environment demos should also run interactively with WebGPU rasterization,
with explicit approximations and coherent material handling.

## Goals and Non-goals

Goals: immutable map preparation, bounded deterministic convolution, surface-v1
and legacy colour shading, capture/resource lifecycle parity, selectable webapp demos.
Non-goals: WebGL2 IBL, shadows/AO, screen-space or object reflections, full path
tracing, physically thick glass/absorption/caustics, custom environment shaders,
full split-sum BRDF/LUT fidelity or changing the no-map raster ABI/profile.

## Terminology

Mapped profile is createWebGPUBackend with environmentMap. Legacy profile omits
it. SH is the nine real spherical harmonics through band2. Prefilter is a bounded
deterministic GGX environment convolution with N=V=reflection direction.

## Requirements

- **RND-R134** (MUST) WebGPUBackendOptions MUST accept an optional snapshotted EnvironmentMap with SPEC-0620 validation before platform acquisition, reject map+custom shader as RND-E006, and use the SPEC-0980 built-in preview or the original custom profile when omitted.
- **RND-R135** (MUST) Mapped-profile preparation MUST deterministically derive normalized SH diffuse coefficients and bounded GGX roughness levels from the accepted map, preserving constant radiance and directional variation without random/global state.
- **RND-R136** (MUST) The mapped profile MUST render the defined directional background and material lighting for legacy and surface-v1 geometry, honoring intensity/rotation, depth, bones and capture output as specified below.
- **RND-R137** (MUST) Mapped rendering MUST retain existing atomic snapshot/capture/resize semantics and release all owned environment resources on initialization failure, device loss/error and idempotent disposal.
- **RND-R138** (MUST) The webapp MUST render existing environment demos in selected WebGPU raster mode, preserve environment controls across tracer/raster switches, and expose its approximation limits without injecting preview lights.

## Grammar and Interface

```ts
interface WebGPUBackendOptions extends BackendOptions {
  readonly shaderLanguage?: 'wgsl';
  readonly shader?: string;
  readonly environmentMap?: EnvironmentMap; // type already exported by ./render
}
```

No root/subpath additions. Mapped capabilities add supportedMaterialModels:
['surface-v1']; mode remains raster and supported/enabled RenderFeature sets
remain empty (no new generic effects flags). Omitted-map capabilities and custom
WGSL ABI remain SPEC-0140/0590. Map profile uses only built-in shaders.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

SPEC-0830 explicitly amends RND-R138 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

Validation/copying uses SPEC-0620 bounds, intensity and rotation normalization.
Map+shader is unsupported even for an empty shader string; invalid map data is
RND-E008 before device acquisition. Device texture dimensions are checked before
allocation. No network/GPU activity on imports. Existing projection inversion
logic is extracted into a renderer-shared helper without changing its path-tracer
export or behavior. Mapped render frames require its finite invertible, non-infinity-
crossing projection (RND-E008 before submission); no-map frame acceptance is unchanged.
Mapped geometry position/normal/colour/weight components and frame bone/camera/
light-position/light-RGB components have absolute bound1e6 (including finite
doubles that would overflow Float32). Material IOR is limited to[1,4]. Bound
violations are RND-E008 before GPU mutation. Normalize the GPU projection matrix
by its positive maximum absolute component to avoid overflow from homogeneous
scale; invert/validate the original accepted matrix with the shared helper.
These bounds do not narrow either no-map raster or path-tracer profiles.

Background and raw reflections/refraction use SPEC-0620 longitude/pole/seam
conventions and bilinear filtering. Original linear RGB is uploaded as rgba32uint
float bits with manual filtering; no optional float-filtering capability is needed.
Diffuse uses SH9 projection at source texel centres with sin(theta) solid-angle
weights normalized to sum4*pi. Compute the weighted RGB mean first, represent
it analytically in L00 as mean/Y00, and project pixel-minus-mean for bands1/2.
Thus constant maps of every supported size (including1x1) are exactly isotropic
to Float32 tolerance instead of aliasing the mean into higher bands.
Basis order is [1,y,z,x,xy,yz,3z*z-1,xz,x*x-y*y]
with usual normalized real SH factors [0.282095,0.488603,0.488603,0.488603,
1.092548,1.092548,0.315392,1.092548,0.546274] (full-precision normalized constants
are used). Store convolution for E/pi with
band factors [1,2/3,1/4], then clamp evaluated RGB to >=0. Rotate directions into
map coordinates before SH evaluation. Constant maps reproduce their radiance to
floating-point/quadrature tolerance; high-frequency detail is intentionally smoothed.

Specular prefilter consists of six 64x32 equirectangular layers at perceptual
roughness1/6..1, each using64 fixed Hammersley GGX half-vector samples, alpha=
max(0.001,roughness^2), N=V=output direction. Reflect -V around H, discard NdotL<=0,
normalize accumulated RGB by sum NdotL. For sample i=0..63, u=i/64 and
v=radicalInverseBase2(i), phi=2*pi*u,
cosTheta=sqrt((1-v)/(1+(alpha*alpha-1)*v)), sinTheta=sqrt(1-cosTheta^2).
Helper is +Y unless abs(N.y)>0.9, then +X; tangent=normalize(cross(helper,N)),
bitangent=cross(N,tangent), H=normalize(tangent*cos(phi)*sinTheta+
bitangent*sin(phi)*sinTheta+N*cosTheta), L=normalize(2*dot(N,H)*H-N).
No RNG. At runtime interpolate between raw sharp radiance at0
and these six levels, wrapping/clamping each layer as above. Texture memory and
prefilter work are bounded independent of input map dimensions; no cross-backend
cache/global mutable state. This is a finite-sample prefiltered approximation.

Surface shading uses existing tessellated BALL fallbacks and triangle material
IDs. For explicit materials read baseColor, emission, reflectivity, metallicity,
glossiness, transmission and IOR; legacy vertices use nativeTint colour as diffuse
albedo, reflectivity/metallicity/transmission0, glossiness1 and emission0. Legacy
vertices retain clamp(1+colour.a) alpha; explicit surfaces (including glass) and
background have alpha1. Normal is bone-transformed, normalized, flipped on back
faces, with +Y fallback for zero length; view direction is camera-position minus
world position, falling back to normal when zero. If the shading normal still
opposes V, negate it before evaluating lighting. Standard depth/pose behavior
is retained. Uploaded material-only changes replace accepted material data too.

Let V point toward camera, N face V, g=glossiness, r=1-g. For opaque surfaces,
F0=mix(vec3(reflectivity),baseColor,metallicity). For transmissive surfaces, mix
that F0 toward vec3(((ior-1)/(ior+1))^2) by transmission. Schlick F=F0+(1-F0)*
(1-clamp(dot(N,V),0,1))^5. Diffuse weight=(1-metallicity)*(1-transmission)*(1-F)*baseColor.
Reflection weight=F; transmitted weight=(1-metallicity)*transmission*(1-F)*baseColor.
Radiance=emission + diffuseWeight*SH(normal) + F*prefilter(reflect(-V,N),r)
+ transmittedWeight*rawEnvironment(refract(-V,N,eta)), with eta=1/ior on front
faces, ior on back faces. Total internal reflection moves transmitted weight
to the same roughness-prefiltered reflected value used by F. This is a single visible-surface approximation:
no thickness, scene refraction, volume absorption or inter-object reflection.
No eta-squared radiance scaling or BRDF LUT is applied in this raster profile.

Existing frame point lights add unshadowed inverse-square Lambertian diffuse:
diffuseWeight/pi * max(dot(N,L),0) * clamp(lightRGB,0,1e6) /
max(distanceSquared,1e-6), with L the normalized point-to-light direction.
Finite emitter radius remains
ignored in raster. No hidden ambient/point lights. Material emission and direct
light RGB are clamped to [0,1e6] before arithmetic. Environment intensity multiplies
environment terms only. Apply the existing path-tracer display curve
linear ->1-exp(-max(linear,0))->sRGB, exposure fixed1. No-map output remains
unchanged. Background is a fullscreen unprojected-ray pass before depth-tested
geometry. Empty uploaded geometry with a valid frame still shows environment;
before any accepted frame capture retains existing opaque-black behavior.

Mapped GPU vertex extension is private to this profile: one additional interleaved
48-byte stream with locations5/6/7 vec4: baseColor/reflectivity, emission/metallicity,
glossiness/transmission/ior/explicitFlag. Existing uniform prefix224bytes is followed
by inverseVP64bytes, SH9 vec4s144bytes and environment vec4(intensity,rotation,0,0),
total448bytes. count.yz holds target width/height. Binding0 uniform,1 bones storage,
2 raw uint2D environment,3 uint2DArray prefilter. Both preview/capture use the same
immutable maps and accepted CPU state. Capture submits before first await as before.
Environment textures belong to the backend; failure/loss/disposal releases them
exactly once. No-map backends allocate no environment textures and preserve the custom shader binding ABI.

The playground opens environment demos in WebGPU raster on an automatic launch
and honors an existing WebGPU, WebGL2 or tracer selection. Passing an active map into createWebGPUBackend selects
this profile. Existing intensity/rotation controls work for both technologies.
Reuse the native disclosure: summary is Environment controls in mapped WebGPU,
Ray-tracing controls in tracer; tracer-only quality/lighting/progress fields are
hidden in raster, with a concise note describing absent scene reflections/shadows
and approximate glass. Disclosure open state survives switches. WebGL2 follows SPEC-1000 for HDR environments. WebGPU without a map follows SPEC-0980.

## IR Mapping

No IR/geometry format changes. Existing material tables drive private vertex
packing; EnvironmentMap remains host-owned input. STL/animation source unchanged.

## Errors and Edge Cases

Existing RND-E002/E004/E005/E006/E007/E008 meanings apply. Malformed input and
invalid projection do not replace accepted state. Shared material/geometry/frame
validation precedes GPU mutation. Loss makes submissions inert; capture rejects
loss/disposal. Zero intensity is black for demos without emission/authored lights.
SH can smooth/clamp ringing; prefilter can blur small features. No shadow/AO claims.

## Acceptance Criteria

Given no map, unassigned geometry and custom WGSL retain their previous output.
Only the built-in shader admits explicit surface-v1 records in the no-map preview.
Given constant coloured maps, preparation and GPU background/mirror/diffuse values
agree with independent oracles. Given a directional HDR, rotation changes sky,
illumination/reflections and roughness broadens highlights. Given all three bundled
demos, WebGPU raster compiles and shows sphere materials, including approximate glass.
Given intensity0, unlit/unemissive demos become black. Given mutations/rejected
geometry/frame and concurrent captures, accepted/saved images remain stable.
Given disposal, initialization failure or device loss, mapped resources are freed.
Given backend=webgpu direct links and UI switches, environment controls work,
tracer controls stay hidden in raster, and native disclosure state is preserved.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R134 | test/conformance/webgpu/environment.test.ts and ../modeler-playground/test/conformance/webgpu/environment.test.ts — pre-acquisition validation/snapshot/capability/default/custom compatibility |
| RND-R135 | same — SH constant/directional oracles, reproducible prefilters and material packing |
| RND-R136 | same gated native witness + scripts/webgpu-environment-browser.mjs — GPU lookup/material/background/projection/depth/pose and demo images |
| RND-R137 | same native script — repeat/concurrent capture, rejection/mutation, init failure/loss/dispose texture accounting |
| RND-R138 | tagged modeler-playground/test/browser.test.mjs case + gated witness — three demos/direct URLs, controls, mode/disclosure switching and PNG |

Full npm run check, wrapper build, targeted native WebGPU baseline/new/library/host
checks, screenshot inspection and independent conformance review precede Verified.
Record unrelated existing full-wrapper blockers separately without weakening tests.

## Parity Notes

WebGL2/legacy unchanged. New opt-in profile intentionally approximates indirect
lighting rather than matching ray-traced visibility/refraction. Background tone
mapping matches tracer; approximate surface images need not match tracer pixels.
SH background reference: [Ramamoorthi/Hanrahan](https://graphics.stanford.edu/papers/envmap/).
GGX prefilter reference: [Karis/Epic](https://blog.selfshadow.com/publications/s2013-shading-course/karis/s2013_pbs_epic_notes_v2.pdf).

## Open Questions

Future: visibility, BRDF LUT, environment importance sampling, general
surface materials without maps and faster GPU prefiltering for large maps.

## Changelog

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0980. A plain playground URL prefers WebGPU. Preserve its selection for environment demos. No-map explicit surfaces use studio preview lighting.

- 2026-12-05 — Verified after independent environment_review conformance PASS,
  screenshot inspection and full npm run check (1130 passing, 26 optional native
  skips; static checks and ESM/UMD/declaration builds pass). Dedicated native
  library run passes material/background/TIR/capture/resource oracles with 14
  environment textures freed exactly once. Native host regression run passes
  eight cases with zero skips, including all three mapped raster demos. Wrapper
  production build and public share assets/manifests pass. All five requirements
  are tagged; six unrelated Draft traceability gaps remain. The prior full-wrapper
  missing sample-path blocker and stale historical native fixture assertions are
  unchanged and are not claimed passing.
- 2026-12-05 — Implemented RND-R134–R138 after tagged CPU/host failures:
  deterministic CPU SH/GGX preparation, optional built-in mapped WGSL profile,
  strict snapshots/bounds/lifecycle, shared projection helper, and host demo/mode/
  disclosure integration. No-map/custom profile and WebGL2 remain unchanged.

- 2026-12-05 — Approved under ADR0009 after authoring/review checklist self-review
  and independent environment_review approval. Resolved tiny-map SH isotropy,
  exact deterministic GGX construction, TIR choice, mapped numeric bounds and
  companion API/profile/host contracts before implementation.

- 2026-12-05 — Proposed owner-selected WebGPU raster first delivery: bounded
  deterministic IBL, opt-in material/background profile and existing demo integration.

### Material base-color textures — 2026-12-05

SPEC0740 adds optional material texture/UV/sampler fields, WebGPU options.images
with copied RGBA8 TextureImage records, render snapshot/mip helpers and optional
BackendCapabilities.supportedMaterialTextures boolean. The opt-in images profile
uses mapped surface shading even without an environment, with the same limits.
Other backends reject textures. Assets supports PNG/JPEG and portable dependencies.
Existing non-opt-in behavior and material records remain unchanged. MATERIAL gains
texture STRING, uvscale numeric numeric, uvoffset numeric numeric, wrap STRING and
filter STRING. Empty texture clears inherited mapping. See0740 for exact semantics.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
- 2026-12-25 — SPEC-1050 adds optional raster shadow attenuation. PCSS uses the emitter radius to filter visibility while retaining point-light shading. Missing or zero radius keeps a point emitter. The playground explains the optional effect alongside mapped lighting.
