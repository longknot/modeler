---
id: SPEC-0740
title: Material-bound Base-color Textures
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-26
---

# SPEC-0740 — Material-bound Base-color Textures

## Summary

SPEC-1140 extends playground dependency discovery to reachable scene MDG modules.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0930 extends this contract to WebGL2 through the optional `images`
table. SPEC-0940 supplies local UVs to textured BALLs on both raster backends.

Promote base-color image mapping to production material records, image resources,
both raster profiles and playground Assets/portable scenes.

## Motivation

The owner approved attaching textures to materials and implementing the proposed
first production slice after the isolated WebGL2 spike demonstrated feasibility.

## Goals and Non-goals

Goals: named per-material images, explicit UVs, bounded immutable resources, correct
sRGB/mips, raster rendering/capture, Assets and portable scenes. Non-goals include
ray texture rendering, alpha blending/cutouts, automatic UV generation beyond BALL,
normal/roughness maps, atlases, backend pixel parity or a new general material editor.

## Terminology

Image is top-first sRGB RGBA8 pixels supplied by host. Texture binding is a material
reference plus UV transform and sampler. Texture profile is WebGPU's opt-in images
profile, using the existing mapped surface shader with actual or black environment.

## Requirements

- **MAT-R017** (MUST) MATERIAL MUST accept texture, uvscale, uvoffset, wrap and filter, preserve scoped/inherited state and material deduplication, and reject malformed values through existing MAT error values without changing old material records.
- **MAT-R018** (MUST) Named image resources MUST be validated/snapshotted with finite bounded dimensions/bytes and complete sRGB-correct mip chains; caller mutation MUST NOT affect accepted pixels or material bindings.
- **RND-R164** (MUST) WebGPU raster MUST sample each material's named image using interpolated u/v, UV transforms, repeat/clamp and nearest/linear mip filtering, multiply resolved linear base color, ignore texture alpha and render/capture mixed materials in original triangle order.
- **RND-R165** (MUST) Unsupported backends, custom-shader combinations, missing images and device/size-limit violations MUST report clear typed errors before accepting invalid texture geometry; failed uploads MUST preserve accepted drawable resources.
- **RND-R166** (MUST) Assets MUST add/replace named PNG/JPEG image resources, validate used texture dependencies, preserve edits through Save scene/reopen and prevent stale decoding from replacing newer source/assets.
- **RND-R167** (MUST) Texture resources MUST follow backend initialization/upload/capture/loss/disposal lifecycles, with bounded draw bindings and no texture resource leaks; scenes not opting into texture images MUST retain existing shader/material behavior.

## Grammar and Interface

```
materialProperty = existingProperty
                 | "texture" STRING
                 | "uvscale" numeric numeric
                 | "uvoffset" numeric numeric
                 | "wrap" STRING
                 | "filter" STRING ;
```

Example: MATERIAL { basecolor 1 1 1 texture "Brick" uvscale 2 3
uvoffset 0 0 wrap "repeat" filter "linear" }. Only literal strings for texture/wrap/
filter; numeric parameters remain supported for UV pairs. Duplicate/unknown properties
are MAT-E001; invalid resource/sampler/value is MAT-E002. texture "" clears an
inherited binding; other material state remains. Name <=256 UTF16 units; wrap is
repeat|clamp, filter nearest|linear. UV finite Float32 pairs, absolute<=1e6; zero/
negative scales allowed. No string parameter interpolation. Existing error locations
and parser-as-value behavior preserved.

MaterialPatch adds optional texture:string, uvScale:vec2, uvOffset:vec2,
textureWrap/textureFilter. Resolved SurfaceMaterial retains exactly old7 fields when
untextured; textured records add all5 canonical fields, default scale[1,1], offset[0,0],
wrap repeat/filter linear. All nested arrays copied by validation. Texture fields
travel through existing IR/frame/material table; changing texture/sampler separates
material identity. No URLs or pixel bytes in MATERIAL.

WebGPUBackendOptions.images?:Readonly<Record<string,TextureImage>>, where TextureImage
is {width,height,data:Uint8Array} sRGB RGBA8. Export type/snapshot/mip helpers from
render entry point. Capabilities.supportedMaterialTextures?:boolean defaults false;
Both raster image profiles advertise true. No ModelerOptions image field needed: backend
owns decoded snapshots, MATERIAL transports references. Public API spec amended.

## Semantics

SPEC-0830 explicitly amends RND-R164 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

Image dimensions integers1..4096; byteLength exactly width*height*4; max16 named images,
aggregate16M base pixels, resource names nonempty <=256. Own-property names only.
Factory validates options before device creation, snapshots all data, rejects shader
plus images with RND-E006. Mips include base through1x1, floor-halving odd dimensions,
area-weighted averaging in linear RGB and sRGB encoding; alpha not used for shading.

WebGPU creates separate immutable rgba8unorm-srgb mip textures and samplers; contiguous
triangle runs share binding when image/transform/sampler agree. Preserve draw order,
geometry UV weights/bones and depth. At most256 binding descriptors/4096 draw runs;
excess RND-E008 atomically. Bind white1x1 for untextured runs. UV = weights.xy*scale+
offset; U left->right/V bottom->top (flip V before GPU sampling). Texture RGB multiplies
resolved baseColor before existing mapped lighting/display transform; alpha comes
from existing material rules. nearest uses nearest mag/min/mip; linear uses linear
mag/min/trilinear. Mips generated once per image snapshot, not per draw.

With images alone the WebGPU texture profile uses mapped surface lighting
with the supplied environment or a black environment with no IBL/background
contribution. Ray-style inverse-square power calibration applies only to
mapped lighting. The playground uses the SPEC-0990 studio profile and raster
light intensity for images without a panorama. Untextured siblings use the same profile, consistently with mapped
surface rendering. Without images option, default/custom/environment behavior is
unchanged. This is explicit opt-in, not global replacement of the raster shader.

Material upload validates resource existence before allocating draw resources.
WebGL2 without images and ray tracing reject any used material texture
with RND-E006, including direct backend upload (not only Modeler admission). Unused
material records may be validated but need not trigger unsupported errors. Images
alone do not add geometry. Missing image is RND-E008 with resource name. No silent
fallback to flat color. Texture pointers are strings, never GPU handles in geometry. WebGPU without an
images option rejects used textures RND-E006 before surface-model admission; an
images profile (including empty images:{}) instead rejects an absent name RND-E008.
Bounds/snapshot validation precedes admission/resource checks; no device work occurs
for invalid factory image options. Both actual/black environment profiles inherit
SPEC0650 geometry/frame/IOR bounds (including abs(weights)<=1e6), so transformed
UV magnitude remains finite (<=~1e12). Textured BALL follows the same checks as textured triangles under SPEC-0940.

Webapp decodes referenced PNG/JPEG bytes through browser image APIs. Check encoded
magic/header dimensions before decode, encoded<=16MiB, decoded<=4096/16M pixels,
release temporary bitmaps/canvases. Only opaque PNG/JPEG are admitted by the browser
asset decoder in this slice (transparent PNG rejected clearly; core RGBA alpha is
ignored). Browser decode uses color-managed sRGB canvas RGB and default image orientation;
header limits and final decoded dimensions both checked (orientation can swap axes).
All decoded alpha must equal255 for the browser adapter. Core mip levels retain base
alpha bytes but set generated alpha255; sampling ignores alpha at every level.
Existing thumbnails/unreferenced images remain lazy opaque resources.
Use parsed AST material string references, not source regex, for dependency discovery.
Dependency set is conservative: every nonempty texture literal anywhere in the parsed
root AST, including unreachable rules and subsequently overridden/cleared bindings,
sorted/deduplicated. Empty clearing literals add no name but do not erase earlier
mentions. Invalid source yields no decoded-dependency set and remains savable/editable.
For webapp module discovery see SPEC-1140. Library callers supply images
for materials produced through modules via backend options as usual.
Invalid MDG remains editable/savable as existing asset workflow; valid source's active
texture references must resolve and decode before acceptance/save. Decode failures
retain accepted asset/document state; generation guards include metadata/source edits.
On manual Compile, newly referenced images are prepared asynchronously before backend
reconfiguration/compile. WebGPU bindings rebuilt only when names/image snapshots change;
UV/sampler/source-only edits use normal material upload. Existing unsupported backend
selection reports errors; opening a textured scene may choose WebGPU automatically.

Assets adds image-name/file fields and concise binding syntax help; no full material
form. Image changes do not rewrite MDG. Current source/resources/metadata are preserved
by existing portable embedding; a fresh reopened scene resolves named images without
local file dependencies. Add two-material quad and explicit-UV swept-profile demos,
with authored material references, repeat seam handling and local original test image.

## IR Mapping

Existing material patch/SurfaceMaterial records gain optional texture fields; no
geometry layout expansion for UVs (weights.xy). Existing H/L tint channels and old
scenes remain compatible. Material data snapshots/hash retain new fields.

## Errors and Edge Cases

Malformed image/resource, duplicate names, opaque-only decoder, unavailable WebGPU,
generated pole and seam coordinates on BALL, stale loads, invalid sampler names, degenerate/negative
UV transforms, odd image dimensions, capture restore and device loss have explicit
tests. Zero/hidden bones remain handled by existing bone ABI. No texture state is
baked into vertex colors/STL. Rejected uploads do not delete the accepted texture set.

## Acceptance Criteria

Given two material-bound images, render distinct correct colors in one scene and PNG.
Given explicit-UV sweep, preserve seam/repeat/filter behavior. Given sample changes,
resource replacement and save/reopen, restore mappings without mutating input bytes.
Given a backend without texture support or a missing image, fail clearly; switching back to supported mode
recovers. Given old untextured scenes, existing native/CPU regressions remain green.

## Test Plan

| Requirement | Test |
| --- | --- |
| MAT-R017 | conformance/materials/textures.test.ts parser/lowering/inheritance/invalid/dedup/IR snapshots |
| MAT-R018 | same: image limits/copy/odd linear-light mip colors and immutable records |
| RND-R164 | same GPU packing and gated native texture demos: UV/colors/mixed slots/transforms/wrap/filter/mips/PNG |
| RND-R165 | CPU admission/missing/BALL/atomic upload mocks and native backend recovery |
| RND-R166 | native Assets PNG load/replacement/invalid/stale/portable save/reopen |
| RND-R167 | mock GPU lifecycle/capture/loss/dispose, existing untextured regression suite |

Tests first, production library/webapp builds, full core check, native hardware pixel/
asset/PNG cases, independent spec/conformance review and handover precede Verified.

## Parity Notes

No legacy changes. Prototype remains isolated. New textures opt in through materials
and backend images. Existing generic u/v data are not globally reinterpreted.

## Open Questions

None for this slice. Later: ray rendering, image alpha,
normal/roughness textures and cache-aware textured transport.

## Changelog

- 2026-12-26 — SPEC-1140 extends playground dependency discovery to reachable scene MDG modules.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-12-05 — Proposed owner-approved material texture production slice, bounded
  images/mips/WebGPU draw bindings, explicit UVs and portable Assets integration.

- 2026-12-05 — Review revisions: conservative root-AST dependency scope, explicit profile/missing-image/BALL error precedence, inherited mapped-profile bounds, mip alpha and browser decoding policy.

- 2026-12-05 — Approved under ADR0009 after independent re-review and authoring self-review; scope, bounds, admission, sampling and dependency semantics are explicit and tagged tests planned.

- 2026-12-05 — Implemented material fields, image snapshots/mips, WebGPU bindings, typed admission and Assets/portable demos; focused CPU/mock and hardware UV sampling pass, final verification in progress.

- 2026-12-05 — Verified after independent conformance PASS for all six requirements.
  Full npm run check exit0:1166 tests pass/32 optional skips;262 files pass/9 skip,
  library and wrapper builds pass. Native NVIDIA acceptance4/4, existing wrapper
  regressions5/5 and legal constructor image-name/JPEG-race edge1/1 pass. Both
  explicit-UV demos have rendered192PNG previews and hashed image dependencies.
  Final screenshots inspected; public bundle/manifests/assets checked byte-for-byte.
  All new IDs covered; six preexisting uncovered requirements remain unchanged.

- 2026-12-05 — SPEC0750 approved UI amendment supersedes immediate import commits with explicit staged Add/Replace, protects known referenced resources from UI removal, and provides grouped previews/reference helpers and a visible shared Save scene. Existing library APIs remain unchanged.

- 2026-12-05 — Cross-reference SPEC0760/SPEC0750 independently approved lifecycle erratum: accepted-document Assets refresh precedes async material-image preparation so its own form resets do not suppress a missing-resource diagnostic. Subsequent source/asset edits still cancel stale work; existing RND-R166 contract is unchanged.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.
