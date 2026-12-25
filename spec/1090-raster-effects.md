---
id: SPEC-1090
title: Planar reflections, post-processing and auxiliary images
status: Verified
owners: [core]
created: 2026-12-25
updated: 2026-12-25
---

# SPEC-1090 — Planar reflections, post-processing and auxiliary images

## Summary

Extend native raster preview and capture with three optional host settings on both backends.

## Motivation

Halcyon needs a real mirrored image on its deck, a soft contact mask, and screen-space glow. Hosts should be able to use these without implementing their own renderer.

## Goals and Non-goals

Provide one world plane, one final fragment function and a small set of data textures. Keep default costs unchanged. No DSL, saved scene, path tracer, HDR environment integration, recursive reflections or new generic feature flags.

## Terminology

World coordinates follow RenderFrame. Screen UV and auxiliary UV use top-left origin, positive Y down. Color targets store display RGBA8.

## Requirements

- **API-R053** (MUST) Root factories and direct raster backends MUST accept, validate and snapshot the options below, preserving both images and shader selection on automatic fallback.
- **RND-R210** (MUST) Both raster backends MUST render a clipped reflected view of the same submitted scene and provide the specified automatic and custom reflection behavior.
- **RND-R211** (MUST) Both raster backends MUST run the supplied full-screen function after the completed main pass with color, depth, time and dimensions as specified.
- **RND-R212** (MUST) Both raster backends MUST expose named auxiliary samples to surface and post functions independently of base-color sampling.
- **RND-R213** (MUST) Effects MUST operate on complete multipart geometry in preview and capture, reuse shadow data, and follow the resource lifecycle below.

## Grammar and Interface

ModelerOptions, WebGL2BackendOptions and WebGPUBackendOptions add these optional fields. AsyncModelerOptions uses the same fields with postShader replaced by the same required language pair as surfaceShader when supplied. Export PlanarReflectionOptions from the root and render entries.

    planarReflection?: false | PlanarReflectionOptions
    postShader?: string
    auxiliaryImages?: TextureImages
    interface PlanarReflectionOptions {
      readonly plane?: readonly [number, number, number, number]
      readonly resolutionScale?: number
      readonly roughness?: number
      readonly strength?: number
    }

plane defaults to [0,1,0,0]. Use normalized coefficients for n dot world + d = 0, with positive side visible to the mirror. Require four finite numbers, normal length at least 1e-6 and finite, normalized absolute offset <= 1e12. resolutionScale defaults to .5 in [.125,1], roughness .25 and strength .35 in [0,1]. All finite. false or omitted disables. Reject unknown reflection keys.

Provide trusted GLSL ES 3.00 or WGSL function definitions without entry points. GLSL signatures follow. WGSL uses fn syntax, vec2<f32>, vec3<f32>, vec4<f32> and f32 equivalents and identical names and argument order.

    vec4 postProcess(vec2 uv, vec2 size, float time)
    vec4 sceneColor(vec2 uv, float lod)
    float sceneDepth(vec2 uv)
    vec4 aux_NAME(vec2 uv)
    vec4 planarReflection(vec3 world, vec2 offset)
    bool reflectionPass()

Hosts provide postProcess and/or SPEC-1080 shadeSurface. The library provides sceneColor and sceneDepth in post, planarReflection and reflectionPass in surface when enabled, and aux_NAME in both for each provided name.

## Semantics

Use SPEC-1080 factory language rules. Injected backends own their own settings. Preserve omitted behavior. Reflection selects built-in studio for surfaces. Post alone preserves the selected built-in material profile. These effects support built-in contact and PCSS shadows. No full raw shader or explicit environmentMap may be combined with active effects.

Render once per submitted view into a mirror target with each dimension ceil(output dimension times resolutionScale), minimum one. Reflect eye and view-projection across the plane. Preserve world positions, normals, lighting, bones and time, and account for reversed winding. Clip fragments at signed distance <= .0001 in the reflected pass. Bind no active attachment for reading. reflectionPass returns true only for this pass. planarReflection returns zero during it. Also return zero for projected w equal to zero. Otherwise project world with the main matrix into screen UV and add offset in UV units. Sample clamped reflected RGB at mip level 5 times roughness. Return strength in alpha. The helper is independent of receiver eligibility. Automatically mix RGB by strength, preserving original alpha, for fragments within .0001 of the plane with absolute normalized normal alignment >= .999. This applies to legacy and studio materials before the custom hook. A hook may replace the mix. No implicit floor.

Render the full scene into color and depth before postProcess. Return the function's display RGBA without additional grading. size is output pixels and time is RenderFrame seconds or zero. sceneColor uses clamp, bilinear filtering and linear blending between mip levels (zero is full resolution, clamp to available chain). sceneDepth reads nearest clamped raw window depth in [0,1], with background 1 and WebGPU multisample depth from sample zero. Preserve existing WebGPU coverage setting. Use the same functions on capture at capture dimensions, including when a submitted frame contains no geometry. Before the first submission capture keeps the existing clear behavior.

auxiliaryImages is a separate table of up to four top-first RGBA8 images with existing TextureImages dimension, byte and pixel limits. Names match [A-Za-z][A-Za-z0-9]{0,31}. Expose normalized channels directly with bilinear clamp and no sRGB conversion. Empty table is equivalent to omission. A nonempty table requires a surface or post hook.

Allocate size-dependent targets per view size, reuse on repeated preview frames and release on replacement or disposal. Capture may use temporary targets. Preserve viewport, framebuffer, normal depth state and accepted scene across captures. Rebuild WebGL2 resources after context loss. Dispose owned resources on construction failure. Share the existing shadow pass across reflected and main draws. Retain geometry and evaluate once per submitted pose.

## IR Mapping

Runtime only. Use existing geometry, material tables and RenderFrame.

## Errors and Edge Cases

Malformed settings use RND-E008 and incompatible combinations RND-E006. Invalid async pairs use API-E004. Direct shader failures use RND-E002. Existing factory wrapping, resize, submission, capture diagnostics and automatic selection rules apply.

## Acceptance Criteria

- Given geometry over a plane, when a reflected view is enabled, then a reflected object appears on the plane and objects below it are clipped.
- Given a post shader, when capturing a different size, then the shader sees that size, current color, raw depth and time.
- Given a named mask, when the caller edits the source bytes after creation, then both hooks see the original sample.

## Test Plan

Implement shared admission and shader definitions, then the WebGL2 and WebGPU pass scheduling, then root forwarding. All cases in test/conformance/render/raster-effects.test.ts, with native pixels via scripts/effects-browser.mjs.

| Requirement | Tagged case |
| --- | --- |
| API-R053 | validation, snapshots and fallback |
| RND-R210 | plane math, mirror and clipping |
| RND-R211 | post color, depth, time and size |
| RND-R212 | named data sampling and limits |
| RND-R213 | multipart preview, capture, resize and resource lifetime |

## Parity Notes

New runtime extension independent of legacy raster behavior.

## Open Questions

None.

## Changelog

- 2026-12-25 — Drafted the shared raster pass and function contracts.
- 2026-12-25 — Approved under ADR-0009 after independent review and self-review. The opt-in settings, coordinate conventions, failure behavior and GPU acceptance cases are defined.
- 2026-12-25 — Implemented the three raster options on both backends and added tagged host, shader, lifecycle and browser tests.
- 2026-12-25 — Verified after independent conformance review, fixes for WebGL2 texture limits and plane normalization on fallback, full npm run check (1246 passed), native WebGL2 and WebGPU pixel tests, and an interactive Halcyon walkthrough with PNG export.
