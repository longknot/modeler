---
id: SPEC-0990
title: Base-color textures in studio previews
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-25
---

# SPEC-0990 — Base-color textures in studio previews

## Summary

SPEC-1080 — Expose studio materials and sampled base color to optional fragment hooks.

Combine SPEC-0740 base-color images with SPEC-0980 studio materials on both
raster backends. Supersede the preview/image exclusion in SPEC-0930 and SPEC-0980.

## Motivation

Textured metals and other named surfaces should work in the playground and
embedded viewers without a panorama and survive automatic fallback.

## Goals and Non-goals

Reuse the image table, UVs and draw order. Keep explicit image-only profiles
and HDR lighting. No new grammar, path tracing of images, shader overrides
with textures, normal maps, new lighting algorithms or UI backend choices.

## Terminology

Studio means the SPEC-0980 lighting approximation. Image table means
TextureImages from the render entry point, including an explicit empty table.

## Requirements

- **API-R046** (MUST) Root view factories MUST accept optional named images, snapshot them before asynchronous acquisition and preserve them across automatic fallback.
- **RND-R193** (MUST) Built-in WebGL2 studio preview MUST shade textured surfaces and advertise texture support when an image table is supplied.
- **RND-R194** (MUST) Built-in WebGPU studio preview MUST shade textured surfaces without an environment and advertise texture support when an image table is supplied.
- **RND-R195** (MUST) The playground MUST use studio lighting for ordinary built-in raster views with image resources and retain the existing HDR, shader and tracer policies.

## Grammar and Interface

Add `readonly images?: TextureImages` to ModelerOptions and thus AsyncModelerOptions.
Add `readonly materialPreview?: boolean` to WebGPUBackendOptions.
Both explicit factory options accept `{materialPreview: true, images}`.
No change to texture syntax, render subpath exports or shader override inputs.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

Without environmentMap, async views request studio lighting for raster images. Synchronous
createModeler passes images and materialPreview through for a library-created
WebGL2 backend. An injected backend retains ownership and ignores these options.
Validate and copy the image table using SPEC-0740 limits before acquiring a
device or context. Keep the copy for any WebGL2 retry. No change to API-R045
timeouts, actual technology reporting, explicit choices or canvas ownership.

Direct backends without environmentMap but with images and absent/false materialPreview keep SPEC-0930
Phong or SPEC-0740 mapped lighting. With true and images, both advertise
surface-v1 and supportedMaterialTextures. True alone retains SPEC-0980.
An actual WebGPU environment selects mapped lighting and is incompatible with
explicit true. Studio WebGPU allocates no environment textures and keeps the
five-buffer legacy path for parts without explicit surfaces. Share the
immutable WebGPU image textures and samplers across retained parts. Each
part owns its ordered bindings. Replacement must release obsolete bindings
without duplicating image uploads or invalidating retained draws.

On explicit textured triangles multiply resolved linear base RGB by linear
sampled RGB before studio shading. Preserve emission, other optical parameters
and vertex alpha independently. Ignore image alpha. Untextured surfaces and
unassigned vertices retain SPEC-0980 shading. Preserve SPEC-0740 sampling
(top-first sRGB RGBA8 bytes, UV scale/offset then V flip, sampler, mips),
ordered runs and resource limits including 256 bindings and 4096 runs per part.
Apply SPEC-0930's absolute 1e6 UV bound to each textured triangle on both
studio profiles. WebGL2 grouping includes the complete material, WebGPU uses
per-vertex materials. Keep upload rollback, multipart rendering, capture,
disposal and restoration/loss behavior under SPEC-0740/0930.

Playground passes the existing decoded images to the studio profiles,
including WebGL2 fallback. Use the same raster preview light intensities
with or without images. With a panorama use the selected mapped path per SPEC-1000.
Keep existing Assets and save/reopen behavior. Tracing textured geometry
continues to fail explicitly.

## IR Mapping

Unchanged triangle materials and UVs. Image resources are host inputs only.

## Errors and Edge Cases

Direct factories reject nonboolean preview with RND-E008 and incompatible
custom shaders or WebGPU environment plus true with RND-E006. Invalid images
yield RND-E008 before acquisition for direct and async factories. Synchronous
WebGL2 initialization retains API-E005 wrapping. No table with a used texture
gives RND-E006. A missing named image with a supplied table, excessive UVs or
binding limits gives RND-E008 before accepting geometry. Preserve diagnostics
through compile. Never silently discard a texture on fallback.

## Acceptance Criteria

Given a textured metal with zero scene lights, when either studio profile
renders and captures it, then pixels show the texture colors. When the image
is white it retains the plain surface color. Emission remains visible on black.

Given an auto view and a delayed missing adapter, when source pixels mutate
during startup, then WebGL2 uses the original bytes. Invalid tables fail before
requesting an adapter.

Given a textured playground scene with optical properties, when switching
raster backends, then both compile and export while tracing still rejects it.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R046 | test/conformance/webgpu/backend.test.ts — [API-R046] async image snapshot and fallback |
| RND-R193 | test/conformance/materials/backend.test.ts — [RND-R193] combined WebGL2 admission and rollback, test/conformance/webgpu/browser.test.ts — real texture pixels |
| RND-R194 | test/conformance/webgpu/backend.test.ts — [RND-R194] studio bindings without environment, test/conformance/webgpu/browser.test.ts — real texture pixels |
| RND-R195 | ../modeler-playground/test/browser.test.mjs — [RND-R195] textured metals on both raster backends |

## Parity Notes

Additive host options with no legacy grammar changes.

## Open Questions

None.

## Changelog

- 2026-12-25 — SPEC-1080 — Expose studio materials and sampled base color to optional fragment hooks.

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — Verified after independent conformance review, both project checks, package verification, native WebGPU and WebGL2 pixel captures, and six playground browser cases. Checked HDR texture sampling, shared uploads, rollback, restored bindings and the original quadrant color thresholds.

- 2026-12-21 — Implemented the combined studio profiles, API image inputs and playground integration with tagged tests.

- 2026-12-21 — Clarified RND-R194/195 after reviewing multipart texture lifetime and seeing washed-out WebGPU colors. Share image uploads across parts and use raster light power for studio images. Approved under ADR-0009 to preserve SPEC-0740 resource bounds and SPEC-0980 lighting.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. The explicit preview option permits richer materials without changing existing direct image-only profiles.

- 2026-12-21 — Proposed combined studio and image profiles so embedded views can use textured named materials.
