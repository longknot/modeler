---
id: SPEC-1080
title: Native texture and shadow bindings for custom surface shaders
status: Verified
owners: [core]
created: 2026-12-25
updated: 2026-12-25
---

# SPEC-1080 — Native texture and shadow bindings for custom surface shaders

## Summary

SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

Expose a trusted host-supplied fragment function in the studio raster pipelines.

## Motivation

A walkthrough can customize emissive displays, sky and metallic panels while retaining native material, light, shadow and image management.

## Goals and Non-goals

Preserve existing full shader overrides. This is a separate opt-in hook. No arbitrary new bindings, HDR environments, multipass effects, scene manifest changes or path tracing extension.

## Terminology

A surface is a surface-v1 material. The hook computes the final fragment RGBA on those surfaces. Legacy vertex colors retain native shading.

## Requirements

- **API-R052** (MUST) The root synchronous factory and direct raster backends MUST accept a surfaceShader string in the target language. The asynchronous root MUST accept a pair and preserve the selected source and textures across automatic fallback.
- **RND-R208** (MUST) WebGL2 MUST compile and call the GLSL hook with native textures, material properties, camera, lights, time and enabled shadow inputs for preview, mixed parts, restore and capture.
- **RND-R209** (MUST) WebGPU MUST compile and call the WGSL hook with equivalent inputs and preserve the same material semantics on preview, mixed parts and capture.

## Grammar and Interface

ModelerOptions and WebGL2BackendOptions gain surfaceShader?: string (GLSL ES 3.00). WebGPUBackendOptions gains surfaceShader?: string (WGSL). AsyncModelerOptions gains surfaceShader?: {readonly webgl2:string, readonly webgpu:string}. Require both nonblank strings even for an explicit backend. Snapshot before asynchronous device selection. Injected backends own their own shader settings.

    vec4 shadeSurface(vec4 shaded, vec3 base, vec3 normal, vec3 eye)
    fn shadeSurface(vertex: Vertex, shaded: vec4<f32>, base: vec3<f32>, normal: vec3<f32>, eye: vec3<f32>) -> vec4<f32>

Supply a function definition without entry point or version header. shaded is the ordinary studio result including alpha and configured shadows, base is linear texture times authored color, normal and eye are the studio world-space normal and surface-to-camera direction. Return display RGBA. cameraForward() returns the normalized world view direction from the fourth row XYZ of the projection matrix, falling back to +Z for a zero vector. Shadow access is conditional on the enabled mode.

## Semantics

Run the hook for each surface, even without an image. Studio mode is implicit. Preserve ordinary legacy shading, UV transforms and vertical flip, wrap/filter, white fallback, emission, mipmaps, resource lifetimes, context handling and SPEC-1050 shadow reuse. Existing image caps apply. Geometry and vertex entry points are unchanged.

GLSL exposes vWorldPosition, vColor, vWeight (xy = UV), vCameraPos, uPMatrix, uTime, uLightPosition, uLightColor, uLightCount, uMaterialMode, uBaseColor, uMaterialImage, uUVTransform (scale.xy and offset.zw for textured surfaces), uEmissionMetal and uSurface (glossiness, transmission, IOR, reflectivity).
WGSL exposes vertex.world, color, weight, base (RGB and reflectivity), emission (RGB and metallicity), surface (glossiness, transmission, IOR, presence), state.projection, camera, lightPositions, lightColors, count.x and time. Expose baseImage, baseSampler and textureState.transform and enabled.x even for an empty image table.
Both expose shadowMap and contactFactor(world) for contact or visibility(index,world,normal) for PCSS, with int indices in GLSL and u32 in WGSL. For contact, shadowMap is sampler2DArray or texture_2d_array<f32>. For PCSS it is samplerCube[4] or texture_cube_array<f32>. The hook may ignore inputs. Native and raw shader contracts stay compatible when omitted.

## IR Mapping

Use existing geometry materials, UVs and RenderFrame. Source is a runtime option only.

## Errors and Edge Cases

Reject blank or malformed options (RND-E008, API-E004 for malformed async pair), and combinations with a raw shader or environment map (RND-E006). Existing root factory error wrapping and automatic fallback apply. Preserve compile/link diagnostics on the direct backends. Source must be trusted by the host.

## Acceptance Criteria

- Given native image resources and a custom hook, when rendered and captured, then the hook can combine sampled color and shadowed lighting while unmodified surfaces without materials retain legacy behavior.
- Given automatic selection, when WebGPU is unavailable, then the GLSL source and snapshotted textures are used.

## Test Plan

Implement direct shader generation and bindings before factory forwarding. Use test/conformance/render/surface-shader.test.ts and native browser pixel checks.

| Requirement | Tagged case |
| --- | --- |
| API-R052 | root selection, validation and fallback |
| RND-R208 | GLSL material, texture and shadow inputs |
| RND-R209 | WGSL material, texture and shadow inputs |

## Parity Notes

New host API. Existing raw shader pairs and modules remain independent.

## Open Questions

None.

## Changelog

- 2026-12-25 — SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

- 2026-12-25 — Drafted the opt-in shader function and bindings.
- 2026-12-25 — Approved under ADR-0009 after independent review and self-review. The opt-in contracts, lifecycle, diagnostics and tagged acceptance tests are explicit and preserve existing defaults.
- 2026-12-25 — Implemented the reviewed contract and tagged conformance tests.
- 2026-12-25 — Verified after independent conformance review, npm run check and the tagged Chromium tests on native WebGL2 and WebGPU. Captured pixels confirm constant and textured hooks, legacy draws and both shadow modes.
