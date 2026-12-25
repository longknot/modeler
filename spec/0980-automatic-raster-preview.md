---
id: SPEC-0980
title: Automatic raster selection and material preview
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-25
---

# SPEC-0980 — Automatic raster selection and material preview

## Summary

SPEC-1080 — Accept an explicit bilingual surface hook for automatic raster selection.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

Prefer WebGPU for asynchronous views and the playground. Provide visible
untextured surfaces on both built-in preview paths without requiring an HDR file.

## Motivation

Named materials should be useful in an embedded viewer even without image
resources, and hosts need to know which renderer actually initialized.

## Goals and Non-goals

Preserve synchronous callers, custom shader interfaces, default unassigned
shading, mapped raster and tracing. No new MDG, shader identifiers, automatic
device-loss switching, WebGL HDR processing or implicit path tracing.

## Terminology

Automatic means a WebGPU raster attempt with WebGL2 startup fallback.
Preview is a direct-light and analytic studio-light approximation of surface-v1.

## Requirements

- **API-R045** (MUST) The root asynchronous factory MUST select WebGPU first, report the actual technology and honor explicit choices, preserving the synchronous API.
- **RND-R190** (MUST) The standard built-in WebGPU raster backend MUST shade untextured explicit materials in preview and capture including mixed and multipart geometry.
- **RND-R191** (MUST) WebGL2 MUST provide the untextured preview on opt-in, preserving its original default, texture and override contracts.
- **RND-R192** (MUST) The playground MUST default to WebGPU raster with startup fallback and display the active backend while honoring explicit choices for ordinary scenes.

## Grammar and Interface

```ts
type AsyncModelerOptions = Omit<ModelerOptions, 'element' | 'backend' | 'shaders' | 'materialPreview'> & {
  readonly element: HTMLCanvasElement
  readonly backend?: 'auto' | 'webgpu' | 'webgl2'
}
type AsyncModelerView = ModelerView & { readonly technology: 'webgpu' | 'webgl2' }
function createModelerAsync(options: AsyncModelerOptions): Promise<AsyncModelerView>
```

Export from the root including the UMD factory. Add optional boolean
materialPreview to WebGL2BackendOptions and synchronous ModelerOptions.
True selects the preview shader on a library-created WebGL2 backend.
Injected backends retain ownership of their shading policy.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

Validate arguments before acquisition. createModeler remains synchronous.
Omitting backend on createModelerAsync is auto. For auto, try the default
WebGPU raster backend and fall back to WebGL2 with materialPreview (environmentMap instead when supplied) on
missing API, adapter, device or failed preparation. Bound the asynchronous
WebGPU preparation to ten seconds. Acquire the caller's WebGPU canvas
context only after successful preparation. A late result must release its
device and never claim the canvas. Never replace the caller's canvas. A
failure after the canvas is locked to WebGPU is terminal. Explicit WebGL2 also enables materialPreview without a map. Explicit choices
do not retry or use the automatic timeout. The returned view owns the backend, uses the canvas aspect,
and supports the existing resize, compile, capture and disposal contracts.

Built-in no-map WebGPU and preview WebGL2 advertise surface-v1 and
advertise texture support only with an image table under SPEC-0990. Keep the existing unassigned Phong shading and alpha,
bone transport, winding, sample counts and resource lifetimes. Use the
resolved base color for explicit surfaces, add emission, and use glossiness
to narrow highlights. Metal tints reflections and reduces diffuse. Use
reflectivity for opaque dielectrics and IOR-based Fresnel for transmission.
Approximate reflection and transmission against a fixed analytic studio
gradient with a soft highlight, with ambient light even without scene lights.
Clamp output to display range. Keep vertex alpha independent of transmission.
No scene reflections or traced refraction. Maintain source order and
mixed legacy draws. Apply SPEC-0930 ordered run limits to WebGL2 preview,
including all surface properties in draw grouping. No additional per-vertex
material uploads for unassigned WebGPU geometry. Custom shaders retain the
existing inputs and reject explicit materials. HDR and image-only profiles
retain their original shading.

For ordinary playground loads without an explicit backend, try WebGPU
and fall back after acquisition rejection or ten seconds, disposing late
results and using a fresh canvas. Display the actual technology in the
selector and status. Explicit URL or UI selection disables automatic retry.
Preserve existing tracer-specific sample rules, texture handling and
environment-demo selection when WebGPU is already selected. WebGL2 without
environments or custom shaders uses materialPreview, including with images. Compilation
errors, bad custom shaders, unsupported profiles and subsequent device loss
must not cause an automatic retry. Keep prior controls and lifecycle.

## IR Mapping

Unchanged IR and geometry. Use existing triangle material records for shading.
This supersedes earlier no-map rejection for built-in WebGPU and opt-in
WebGL2 under MAT-R014, RND-R029 and RND-R177. Explicit backend factories
still never choose another technology.

## Errors and Edge Cases

Invalid async backend, shader or preview options yield API-E004. Invalid
canvas yields API-E002. WebGPU acquisition errors use RND-E007 and pipeline
failures RND-E002. WebGL2 initialization follows API-E005 for factory views.
Direct backend invalid preview types use RND-E008. Conflicting shaders
or an explicit HDR map with studio lighting yield RND-E006. Using textures
without supplying an image table still fails with RND-E006. WebGL2
preview exceeding 256 unique bindings or 4096 runs fails RND-E008.

## Acceptance Criteria

Given automatic startup and an available adapter, when initialization
succeeds, then technology is webgpu. Given unavailable or delayed startup,
then an eligible canvas instead renders with webgl2 and ignores late GPU work.

Given named metal and emissive surfaces and no environment, when captured
with either preview, then both are visible, different colors remain distinct
and unassigned vertices keep native shading.

Given an explicit WebGPU URL without an adapter, when the playground starts,
then it reports failure and keeps the selected renderer.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R045 | test/conformance/webgpu/backend.test.ts — automatic and explicit choices, timeout and disposal. scripts/verify-package.mjs checks installed ESM, UMD and declarations |
| RND-R190 | test/conformance/webgpu/backend.test.ts and browser.test.ts — default pipeline, material and legacy pixels |
| RND-R191 | test/conformance/materials/backend.test.ts and test/conformance/webgpu/browser.test.ts — preview admission and actual pixels |
| RND-R192 | ../modeler-playground/test/browser.test.mjs — automatic selection and explicit failure |

## Parity Notes

An additive host API. Existing synchronous callers retain WebGL2.

## Open Questions

None.

## Changelog

- 2026-12-25 — SPEC-1080 — Accept an explicit bilingual surface hook for automatic raster selection.

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — Verified after independent conformance review. Both repositories passed their checks. The native browser suite verified both raster previews, HDR and custom shader admission. Playground browser tests exercised startup, missing and stalled adapters, explicit choices and named materials. Installed ESM, UMD and declarations passed package checks.

- 2026-12-21 — Implemented the async factory, both material previews and playground startup with tagged unit and browser tests.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. Keep synchronous creation and explicit backend selection stable while enabling automatic material previews.

- 2026-12-21 — Proposed automatic startup and an untextured material preview for embedded scenes.
