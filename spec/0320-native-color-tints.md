---
id: SPEC-0320
title: Native Hue and Lightness Tints
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-21
---

# SPEC-0320 — Native Hue and Lightness Tints

## Summary

Native vertex-color H/L tinting in WebGL2, WebGPU raster and WebGPU path tracing.
Retire duplicated wrapper shaders and CPU hue preprocessing; lighting is separate.

## Motivation

The wrapper interprets H as a shading switch and u as hue. The owner explicitly
replaces this with H hue turns and signed L lightness; zero is identity. The owner
approved those units on 2026-11-29. u/v remain independent generic attributes.

## Goals and Non-goals

Native consistent color tinting, interpolation and cache/capture support. No new
DSL syntax, public API, raster surface materials, textures, studio-light redesign,
implicit global lights, or changes to geometry, RNG, alpha and material emission.
Existing wrapper legacy-light conversion/lighting controls remain separate.

## Terminology

H=weight.z, L=weight.w. Base=clamp(vertex RGB,0,1). Color channels are treated as
linear working values, consistent with existing renderer inputs. HSL here is an
algebraic color transform in that working space, not perceptual color management.

## Requirements

- **RND-R089** (MUST) Built-in shaders MUST use H as additive HSL hue rotation in
  turns, wrapping H modulo1, and L clamped to[-1,1] as adjustment of HSL lightness
  l: L>=0 gives l+(1-l)*L, otherwise l*(1+L). Saturation stays fixed. H=L=0 MUST
  preserve in-range RGB; H1 is a full turn; L-1 gives black and L1 white. u/v MUST
  NOT affect native color. Alpha and generic attribute/evaluator semantics stay
  unchanged. Authored nonfinite input remains rejected by existing validation.
- **RND-R090** (MUST) Raster fragment shaders MUST tint interpolated RGB/H/L before
  existing lighting, preserving default light equations/ambient and custom-shader
  ABI. Path tracing MUST apply the same transform after barycentric RGB/H/L
  interpolation (uniform invocation weights for analytic BALL). Explicit surface
  material baseColor and emission MUST remain unchanged by vertex H/L. Custom
  host shaders retain ownership of their color semantics.
- **RND-R091** (MUST) Path tracer snapshots/captures/photon surface evaluation MUST
  preserve accepted H/L input without mutating caller arrays. Weight-only changes
  MUST invalidate shading accumulation/caches while reusing the same BVH object when positions are unchanged.
  BVH material summaries for legacy triangles MUST use tinted centroid RGB/H/L
  (area/normal spatial averaging remains approximate); explicit materials retain
  existing eligibility/color rules. No added GPU storage binding is permitted.
- **RND-R092** (MUST) Wrapper raster initialization MUST use native default shaders
  unless a compatible scene shader is assigned and enabled under SPEC-0950.
  Wrapper geometry MUST be submitted without CPU hue modification. Old shader
  modules MAY remain deprecated aliases to the defaults, with no custom shader
  code. Remove H>0.5 lighting switch. Preserve existing separately configured
  tracer lighting adapter; no replacement studio lights or DSL light declaration.
  Document intentional appearance changes and provide a lit opt-in H/L sample.

## Grammar and Interface

Existing additive H/L transforms; no API or DSL extension. This supersedes the
u-driven built-in tint in SPEC0060/0140 and wrapper H switch. Native tinting does
not change shared material-table contracts or enable explicit materials in raster.
Internal path-tracer binding7 may append 3vec4 per primitive (H,L,0,0 per vertex)
after existing material records (zero padding before the tail preserves the shared
144-byte GPU buffer minimum); shader derives tail offset from array length and
state primitive count. Existing triangle stride, position/normal flags and material
record indexing stay unchanged. Packed material table remains separately exposed
internally for tests; combined shading payload is immutable accepted data.

## Semantics

SPEC-0830 explicitly amends RND-R092 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

Convert clamped interpolated RGB to HSL (achromatic hue/saturation zero), rotate
hue by fract(H), apply signed lightness formula, convert back. Gray remains gray
under hue alone. Clamp L at the shading point, not before interpolation. No use of
u/v or CPU pre-tinted vertex interpolation. Neutral and full-turn hue should agree
within floating point error. Explicit material baseColor already resolves authoring
RGB at geometry generation and bypasses H/L until future material tint authoring.

## IR Mapping

No IR/GeometryBuffers shape change. Existing weights carry H/L across frames,
profiles, blends, bones and host submission. Scene shading payload stores H/L.

## Errors and Edge Cases

Empty geometry, grayscale, black/white, negative/large finite H/L, material/legacy
mixed geometry, analytic versus fallback BALL, context restore/capture, weight-only
updates and device buffer limits must follow existing validated lifecycle contracts.
Out-of-range RGB clamps for native albedo; HDR material emission is unaffected.

## Acceptance Criteria

```gherkin
Given red geometry with H one-third and L zero
When rendered using native color evaluation
Then its albedo is green and u/v changes do not affect it

Given nonuniform vertex colors and H/L values
When a ray hits a triangle
Then tinting uses interpolated attributes rather than pre-tinted vertex RGB

Given an explicit material and H/L changes
When traced
Then resolved material color and emission remain unchanged
```

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R089 | test/conformance/render/color-tints.test.ts and ../modeler-playground/test/conformance/render/color-tints.test.ts: independent HSL vectors and edge cases |
| RND-R090 | scripts/color-tints-browser.mjs through tagged browser test: actual GL/WGSL compute/raster/capture interpolation, BALL/material |
| RND-R091 | color-tints.test.ts: packing/centroid/snapshot/BVH reuse; native test: accepted update/capture/photon pipeline |
| RND-R092 | native wrapper browser smoke and source wiring checks; existing lighting adapter tests retained |

## Parity Notes

Legacy modeler/ remains read-only. Appearance intentionally changes: neutral weights
now preserve RGB, u no longer tints, H1 is neutral rather than a lighting switch,
and wrapper raster no longer injects three studio lights or its special Phong
branch. No sample corpus migration; existing H1 comments explaining the switch
should be corrected. Different renderer lighting remains visible and separate.

## Open Questions

None for approved owner H/L units. Studio/global lighting and surface raster
materials remain distinct follow-up scopes.

## Changelog

- 2026-12-21 — Align RND-R092 with the requested default for scenes with assigned shaders in SPEC-0950.

- 2026-12-21 — Approved under ADR-0009 after review. Keep native raster defaults with the explicit compatible scene opt-in of SPEC-0950.

- 2026-11-29 — Drafted following explicit owner request and confirmed H/L semantics.

- 2026-11-29 — Approved under ADR0009 after independent docs_spec_review and
  self-review. BVH reuse means unchanged object identity from packScene; old
  renderer contracts receive explicit supersession references before code changes.

- 2026-11-29 — Clarified physical tint-tail padding to the shared144byte binding
  minimum before correcting packing; native GPU capture exposed zero-padding
  lookup when small scenes allocated larger buffers than their logical payload.

- 2026-11-29 — Implemented and Verified after independent docs_spec_review
  conformance review. Stable piecewise HSL and bounded saturation address native
  GPU near-black/white precision. Four CPU tests plus actual GL/WGSL vectors,
  interpolation, analytic BALL, material bypass, accepted snapshots and map/photon
  invalidation pass. Native wrapper tint/legacy-lighting tests pass2/2; unchanged
  lighting adapter CPU tests pass4/4. Full corecheck834pass/16optional skips,
  type/lint/spec/trace/build pass. New behavior replaces the obsolete HSV helper
  witness while preserving all shader ABI/alpha/light assertions. Texture custom
  shader spike passes native regression after adapting to default shader source.
  Evidence /tmp/native-tints-final-check.log, /tmp/native-tints-boundary-gpu.log,
  /tmp/native-tints-wrapper.log and /tmp/native-tints-texture-browser.log.
  Documentation reference renders regenerated from this exact engine build.

- 2026-11-29 — Broad wrapper regression exposed a slow legacy-tendrils map
  preparation path. Preserve exact full-turn/zero-L identity without HSL work and
  compute centroid inputs directly, avoiding per-triangle map/reduce allocations.
  This is an implementation optimization of the approved identity semantics.

- 2026-11-29 — Final optimized verification: MODELER_TINT_BROWSER=1 npm run check
  passes836tests/14optional skips, including both actual native GPU/wrapper tint
  witnesses. Cache preparation regression passes with original timeout unchanged
  (dense tendrils128/8 wall18.8s, preparation2.37s). Final CPU/GPU saturation uses
  equivalent delta+2*min(low,1-high) to avoid complementary-sum reassociation;
  additional non-unit near-white regression passes. Independent final algebra/
  identity conformance approved. Evidence /tmp/native-tints-verified-check.log and
  /tmp/native-tints-fast-browser.log. Final docs renders/provenance refresh follows
  this engine build; broader unrelated browser outcomes remain in the handover.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
