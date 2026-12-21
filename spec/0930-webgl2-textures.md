---
id: SPEC-0930
title: WebGL2 base-color images
status: Verified
owners: [core]
created: 2026-12-20
updated: 2026-12-21
---

# WebGL2 base-color images

## Summary

The profiles here apply without environmentMap. SPEC-1000 governs mapped WebGL2.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0980 amendment supersedes conflicting defaults below. Omitting images retains original WebGL2 behavior unless materialPreview is requested.

Extend SPEC-0740 to WebGL2 with opt-in Phong shading. SPEC-0940 provides sphere coordinates.

## Motivation

Allow portable textured scenes on the default raster backend without changing legacy lighting.

## Goals and Non-goals

Reuse named resources and the existing texture sampler contract. Exclude new grammar, path tracing, environment lighting, new optical effects and custom shader image bindings.

## Terminology

A run is a contiguous range of triangles sharing a texture binding, UV transform, sampler and resolved base color. Legacy triangles use their existing vertex colors.

## Requirements

- **RND-R177** (MUST) WebGL2 MUST accept optional images and advertise the limited material profile below only when supplied, validating options and used materials before accepting a draw.
- **RND-R178** (MUST) The image profile MUST draw ordered runs using the sampling, tint and lighting semantics below, preserving legacy output on unassigned triangles.
- **RND-R179** (MUST) Accepted images MUST survive capture, mixed-part replacement, failed uploads and context restoration without per-frame image uploads or leaked GL handles.
- **RND-R180** (MUST) The playground MUST bind named images on both raster backends, keep an active raster choice for texture-only scenes, and preserve portable scenes and unsupported-backend errors.

## Grammar and Interface

Add optional `images?: TextureImages` to WebGL2BackendOptions with the same copied top-first RGBA8 data, limits and defaults as SPEC-0740. Without environmentMap, with images (including {}) and materialPreview absent or false advertise supportedMaterialTextures true and supportedMaterialModels ['phong-basecolor']. Without environmentMap, images or materialPreview retain the original ABI, capabilities and rejection of explicit materials. See SPEC-0990 for studio image support. In the Phong image profile accept only surface-v1 records with metallicity, emission and transmission zero, ior 1.5, glossiness 0.5 and reflectivity either zero or the resolved default. Both reflectivity values use existing Phong highlights. Validate only used IDs for profile admission. No other backend gains this capability implicitly.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

Preserve legacy native tint and Phong lighting exactly on legacy triangles. Use resolved linear baseColor for explicit records. Multiply by linear RGB from SRGB8_ALPHA8 when textured, ignore image alpha, preserve vertex opacity. Encode lit explicit RGB to sRGB. Use SPEC-0740 UV transforms then invert V for top-first bytes, wrap and filtering on both axes with linear-light mipmaps. Each distinct combination defining a run is one binding. Reject absolute u or v greater than 1e6 on textured triangles with RND-E008 before transforming coordinates. Limit to 256 distinct bindings and 4096 runs per part. Preserve bone texture unit zero. Share image handles across mixed parts on one backend. Keep the last accepted geometry and runs on rejection. Rebuild on context restore and dispose owned handles.

Keep WebGL2 or WebGPU when loading texture-only scenes. Choose WebGPU when opening one from ray tracing and retain WebGL2 for textured environments under SPEC-1000. Explicitly selecting ray tracing on used textures still fails. Recompile on image changes, including replacements and clearing the last image.

Under SPEC-0820 the playground must forward uploadParts when the active raster backend implements it. Derive shared preview lighting from all parts at the first successful render of each compile. Keep it fixed across mixed ticks without scanning rigid geometry. Preserve existing single-buffer behavior and rollback.

## IR Mapping

Unchanged MATERIAL, materialIds, weights.xy, bones, vertex colors and image manifest. No new serialized data.

## Errors and Edge Cases

RND-E006 for custom shaders plus images, unsupported optics, backend or profile. RND-E008 for invalid image data, missing named resources, binding or size limits. Existing GL initialization and device-loss semantics apply.

## Acceptance Criteria

Given a red and green material using one image, when drawing across legacy triangles, then preserve order and color and capture the same output. Given a rejected upload or context restoration, when drawing again, then retain accepted pixels. Given a portable textured scene, when switching raster backends, then both draw and ray tracing rejects it.

## Test Plan

- RND-R177/178/179 — test/conformance/render/textures.test.ts covers profile admission, ordered draws, snapshots, capture, parts, loss and cleanup.
- RND-R180 — playground test/browser.test.mjs covers opening, saving, switching, PNG and actual UV pixels. Run both checks and workspace traceability.

## Parity Notes

New raster feature. No legacy syntax or shader ABI changes.

## Open Questions

None.

## Changelog

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — SPEC-0980. Omitting images retains original WebGL2 behavior unless materialPreview is requested.

- 2026-12-20 — Verified after independent conformance review, both check suites and workspace traceability. Checked admission, capture, restoration, copied bytes, partial geometry, mixed parts and portable scene loading in both repositories. Native Chrome passed the four texture cases.

- 2026-12-20 — Implemented. Added the Phong image profile, shared image ownership, mixed preview lighting and raster backend selection.

- 2026-12-20 — Approved mixed lighting clarification under ADR-0009 after independent review and self-review. Keep the rig fixed for retained ticks.

- 2026-12-20 — Proposed clarification of RND-R180 for mixed uploads under ANIM-R048 and RND-R175. Test a mixed texture scene and cached lighting.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed after the WebGL2 spike and SPEC-0740.
