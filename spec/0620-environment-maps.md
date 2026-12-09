---
id: SPEC-0620
title: HDR Environment Maps
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-05
---

# SPEC-0620 — HDR Environment Maps

## Summary

Explicit Radiance HDR resource preparation and equirectangular environment maps
for the WebGPU path tracer, connected to SPEC-0610 manifest metadata.

## Motivation

Scene manifests describe environment resources, but rendering currently sees only
a constant background. Directional radiance should illuminate and reflect in scenes.

## Goals and Non-goals

Goals: HDR decoding without browser/GPU dependencies, explicit manifest loading,
directional backgrounds, diffuse illumination, glossy/mirror/glass transport,
deterministic captures, immutable backend snapshots and owned GPU lifetime.
Non-goals: raster IBL/skyboxes, editor UI, EXR/JPEG/PNG decoding, cubemaps,
environment importance sampling, automatic scene/preset activation or live updates.

## Terminology

EnvironmentImage is top-to-bottom, row-major, interleaved linear RGB Float32 data.
EnvironmentMap adds intensity and longitude rotation to an EnvironmentImage.
An environment is infinitely distant; translation does not move it.

## Requirements

- **API-R030** (MUST) `decodeRadianceHDR` MUST return bounded linear RGB pixels or API-E007 diagnostics for malformed/unsupported input, without I/O or thrown decode errors.
- **API-R031** (MUST) `loadSceneEnvironment` MUST explicitly load/decode the selected manifest environment with scene/preset precedence and snapshotted metadata/options, returning no partial value on failure.
- **RND-R125** (MUST) The path tracer MUST validate and copy an optional EnvironmentMap before platform acquisition, preserving existing constant-environment behavior when omitted.
- **RND-R126** (MUST) Map radiance MUST use the defined equirectangular orientation, seam-wrapped/pole-clamped bilinear filtering, intensity and rotation for every environment escape in camera and surface transport.
- **RND-R127** (MUST) Mapped transport MUST preserve deterministic sample budgets and isolated captures, releasing its GPU texture on disposal, initialization failure and device loss.

## Grammar and Interface

```ts
interface EnvironmentImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Float32Array; // exactly width * height * 3 linear RGB values
}
interface EnvironmentMap extends EnvironmentImage {
  readonly intensity?: number; // default 1
  readonly rotation?: number; // finite radians, default 0
}
// Added to WebGPUPathTracerOptions (./render):
// readonly environmentMap?: EnvironmentMap;
// EnvironmentImage and EnvironmentMap types exported by ./render and ./scene.
// Added to ./scene:
decodeRadianceHDR(bytes: Uint8Array): SceneResult<EnvironmentImage>;
interface SceneEnvironmentLoadOptions extends SceneLoadOptions { readonly preset?: string }
loadSceneEnvironment(manifest: SceneManifest, options?: SceneEnvironmentLoadOptions):
  Promise<SceneResult<EnvironmentMap | null>>;
```

## Semantics

Dimensions are integers 1..4096, at most 4,194,304 pixels. Every pixel channel is
finite and in [0,1e6]. Intensity is finite in [0,1000]; rotation is finite and
normalized modulo 2*pi in double precision before GPU conversion. Unknown map
fields, non-Float32 pixels and incorrect lengths are rejected. Zero intensity is
valid. Backend input (including pixels) is copied before the first await.
Device dimension limits are checked before texture allocation.

HDR decoding accepts at most 16MiB, `#?RADIANCE`/`#?RGBE`, LF or CRLF header,
exactly one `FORMAT=32-bit_rle_rgbe`, and Y-major signed Y/X resolution lines.
All four Y/X sign combinations normalize to top-to-bottom, left-to-right data.
Flat pixels, old RGBE repeat runs and modern per-channel scanline RLE are supported;
truncated/overflow runs, modern zero-length packets, mismatched widths, trailing bytes, XYZE/other formats,
X-major ordering and over-limit dimensions/radiance fail. Zero exponent is black;
otherwise a channel is `(mantissa+0.5)*2**(exponent-136)`. Cumulative positive finite
EXPOSURE and per-channel COLORCORR header factors are divided out; invalid factors,
nonpositive/nonfinite cumulative products or combined channel divisors fail.
Legacy repeat counts are base-256 digits: zero digits are allowed, each successive
marker advances the shift by eight, and shifts above 24 or runs beyond the current
scanline fail. A marker requires a previous literal pixel in the current scanline.
Other header lines are descriptive/ignored.
The decoder does not gamma-correct or tone-map RGBE data. Format reference:
[Radiance picture format](https://floyd.lbl.gov/radiance/refer/Notes/picture_format.html).

The manifest helper revalidates the manifest before I/O, snapshots load options
before awaiting, and returns API-E006 for an unknown explicitly requested preset.
A preset's environment overrides the scene environment; absent preset environment
falls back to the scene environment. No selected environment yields success(null)
without loading. Only the selected environment resource is loaded (using existing
SPEC-0610 URI/size/loader behavior). HDR decoding and renderer-bound intensity
limits fail as API-E007. The helper does not compile, activate, create a GPU device,
load source/fonts/thumbnails, or change the manifest. Existing loadScene remains lazy.

A map replaces the constant environment entirely. For a normalized world ray d,
u=fract(atan2(d.z,d.x)/(2*pi)+0.5+rotation/(2*pi)),
v=acos(clamp(d.y,-1,1))/pi. At the poles longitude is defined as zero
(u=fract(0.5+rotation/(2*pi))). Texel centers are ((x+0.5)/width,(y+0.5)/height).
Interpolation wraps x and clamps y, with no gamma conversion. Intensity multiplies
linear radiance before the existing exposure/tone mapping. Backgrounds, diffuse
escapes, glossy/perfect reflections and glass use the same lookup. Map-enabled
rendering bypasses the normal-map indirect-light cache shortcut so its point-light
approximation cannot drop environment transport. Existing stochastic surface
sampling and interaction budget apply; at least two interactions are needed for
a diffuse surface followed by an environment escape. No extra unshadowed ambient
term, new RNG stream, importance sampling, or environment photon emission is added.
Small bright HDR features can converge slowly. Omitted maps retain prior output.

The texture is immutable for a backend lifetime, shared by preview and captures;
changing a map requires a new backend. Captures retain independent accumulation.
Initialization errors destroy any allocated texture/device; loss/disposal release
the texture once. No new root exports, dependencies, DSL or geometry fields.

## IR Mapping

No IR changes. ./scene returns host-owned EnvironmentMap; host passes it to
createWebGPUPathTracerBackend from ./render. Existing Modeler source/font flow
and manifest preset parameter ownership are unchanged.

## Errors and Edge Cases

API-E006 for manifest/preset validation; API-E007 for loading/HDR/map preparation.
RND-E008 for invalid map options/device dimensions; existing RND-E002/E007 for
shader/platform failures. Errors preserve existing accepted scenes. Raster
backend contracts remain unchanged and do not accept this tracer-only option.

## Acceptance Criteria

Given flat and compressed RGBE fixtures, when decoded, then known linear pixels,
orientation and exposure corrections match; invalid packets produce diagnostics.
Given scene and preset environment references, when explicitly prepared, then only
the selected resource loads and its intensity/rotation reach the renderer options.
Given a directional map, when camera rays rotate or reflect, then sampled colours
follow the defined world directions, seam and poles; uniform maps match constants.
Given a white diffuse surface without lights, when traced with a uniform map and
sufficient interactions, then it is lit; mirrors and glass also see the environment.
Given repeated seeded captures and mutations of the caller's pixels, then captures
remain equal; disposal/loss/failure leave no owned map texture alive.

## Test Plan

| Requirement | Test evidence |
| --- | --- |
| API-R030 | test/conformance/scene/environment.test.ts — flat/old/new RLE, signs, corrections, malformed/bounded input |
| API-R031 | same — preset precedence, no-I/O absence, errors and async snapshots |
| RND-R125 | test/conformance/pathtracer/environment.test.ts — map validation/snapshots and default compatibility |
| RND-R126 | same plus scripts/environment-browser.mjs — GPU direction/seam/poles/rotation/intensity and actual background/diffuse/mirror/glass images |
| RND-R127 | same browser script — repeated/caller-mutated captures and texture lifecycle instrumentation |

Full npm run check and independent conformance review are required. Real-device
browser evidence is required before Verified; an unavailable GPU is recorded,
never counted as a pass.

## Parity Notes

New optional path-tracer feature; legacy is unchanged. Raster IBL remains separate.

## Open Questions

Future: environment importance sampling/MIS, EXR and LDR decoders, raster IBL,
wrapper environment selection, live map updates and environment photon emission.

## Changelog

- 2026-12-05 — Implemented, then Verified after independent environment_review
  conformance PASS. Tests first: /tmp/environment-red.log and
  /tmp/environment-browser-red.log record missing-function failures. Focused
  scene/path-tracer suite: 55 pass, 13 gated skips. Native NVIDIA/Pascal browser
  run /tmp/environment-browser.log passes directional/filter probes, four material
  comparisons, background/cache-bypass/rotation/snapshot/concurrent-capture checks
  and 16 textures released once, including initialization failure and device loss.
  Full npm run check exits 0 (/tmp/environment-full-check.log): 1122 pass,
  21 optional skips, 252 passing files/seven skipped; typecheck/lint/spec/trace
  and ESM/UMD/declarations pass. Built scene/render imports prepare an embedded
  HDR manifest in Node; root exports remain isolated. All five requirements are
  covered (464 total, 458 covered; six prior Draft gaps unchanged).

- 2026-12-05 — Approved under ADR-0009 after authoring/review checklist self-review
  and independent environment_review approval. Resolved legacy repeat zero digits,
  correction underflow and companion API/baseline scope; deterministic bounded
  behavior and all five requirement-to-test mappings are explicit. Spec lint passes.

- 2026-12-05 — Drafted environment-map delivery after scene manifests: explicit
  HDR preparation plus immutable path-tracer maps; bounded format and transport.
