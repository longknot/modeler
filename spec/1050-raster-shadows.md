---
id: SPEC-1050
title: Opt-in raster soft shadows
status: Verified
owners: [core]
created: 2026-12-25
updated: 2026-12-25
---

# SPEC-1050 — Opt-in raster soft shadows

## Summary

SPEC-1080 — Allow the surface hook to use shadow helpers while full overrides remain excluded.

Move gallery floor shading to portable, opt-in WebGL2 and WebGPU passes and add light-driven self-shadowing. Replaces SPEC-1040's private backend and selection policy.

## Motivation

Animated contact should travel with exported scenes, preserve HDR reflections and work on models with arbitrary bone counts. Shadows between objects also require light-space visibility.

## Goals and Non-goals

Preserve the default profiles, built-in materials, texture sampling, antialiasing and path tracer. No MDG syntax, implicit floor geometry, custom shader ABI extension or transparent shadow transport.

## Terminology

Contact is height-dependent floor attenuation. PCSS means percentage-closer soft shadows with blocker search and distance-dependent filtering. A moving caster has a nonzero bone index.

## Requirements

- **API-R048** (MUST) Both root factories and direct raster backends MUST accept and snapshot the optional shadows profile below, preserving it on automatic fallback and rejecting incompatible overrides.
- **RND-R202** (MUST) Both raster backends MUST apply contact shading to existing surfaces on the horizontal receiver plane using the current transformed triangles, optional moving-only filtering and automatic or fixed bounds.
- **RND-R203** (MUST) Both raster backends MUST offer PCSS between surfaces including self-shadowing, modulating each active direct light separately with a blocker-dependent penumbra while retaining indirect lighting.
- **RND-R204** (MUST) Preview and capture MUST share deterministic shadow state across all parts, reuse a valid map on camera-only changes, invalidate on geometry, relevant light or pose changes and release resources on disposal or loss.
- **API-R049** (MUST) Scene v1 MUST validate and retain optional render.shadows at root and preset level, including an explicit false opt-out.
- **RND-R205** (MUST) The playground MUST expose off, contact and PCSS, strength, softness, resolution and receiver height, persist the settings in portable scenes, and apply them to both native raster backends without sample-name selection.
- **RND-R206** (MUST) Both raster backends MUST implement PCSS with fixed disk offsets and hardware nearest cube lookups, retaining 24 search and 24 filter positions per light for nonzero penumbra without runtime indexing of the tap table.
- **RND-R207** (MUST) For PCSS each raster backend MUST exclude demonstrably disjoint rigid caster batches from each cube face while preserving every potentially overlapping triangle, draw order and current bone transforms.

## Grammar and Interface

Export ShadowOptions from root and render. ModelerOptions, AsyncModelerOptions, WebGL2BackendOptions, WebGPUBackendOptions and SceneRender accept shadows?: false | ShadowOptions.
A strict ShadowOptions object accepts mode ('contact' default or 'pcss'), strength (0..1, .8), softness (0..1, .6), resolution (128, 256, 512 default or 1024), ground (finite world Y, default 0), casters ('all' default or 'moving') and bounds (optional [centerX,centerZ,positiveWidth] square in world units). Numeric settings must be representable as finite float32. Ground, bounds and casters affect contact only.

## Semantics

The dedicated setting explicitly supersedes SPEC-0130’s omitted features restriction for this effect. Omitted, false or zero strength allocates no shadow pass. Keep the existing features array admission rules. An enabled instance advertises shadows in supported and enabled features. Injected backends own their own settings. The playground honors explicit renderer choices, retains the standard automatic preference and keeps tracing independent. Active custom shader overrides take precedence in the playground with a visible explanation. Hosts select manifest.presets[name].render.shadows when defined and otherwise inherit manifest.render.shadows. No external resources or new resolver required.

Contact projects with a fixed (-.18,-.12) horizontal offset per unit height. For moving-only projection, suppress triangles by a flat flag from the provoking vertex (backend-defined for mixed indices, use one index per triangle for portable filtering). Ignore coplanar or lower geometry. Fit padded bounds from transformed per-bone boxes unless specified. Store the closest height as four attenuations and filter with increasing widths. Apply at the receiver within a small scale-relative tolerance. PCSS uses omnidirectional maps for up to four lights, deterministic disk samples, depth bias and emitter radius. Zero or omitted radius gives point-light comparisons. Zero softness gives a hard comparison. Preserve alpha, sky and texture bindings.

PCSS keeps the center and 23 golden-angle disk taps in order in each phase. A fully lit search can stop before filtering. Keep hard comparisons for zero radius or softness. Use the standard +X, −X, +Y, −Y, +Z, −Z cube orientation with nearest sampling at level zero. Exact face ties and texel boundaries follow the device's cube sampler. Use one cube per light slot on WebGL2 and a cube array on WebGPU. Preserve the same resolution, bias, receiver-plane correction and light ranges.

Partition consecutive whole triangles into bounded batches when indexing immutable geometry. For a batch on one bone, test the transformed box against each face. Cull only if the largest forward distance is less than the minimum absolute transverse distance on either axis by more than a floating-point safety margin. Keep uncertain cases, including mixed-bone batches, nonfinite bounds and face ties. Clear each active face even with no surviving draws. Camera-only reuse, capture, loss and restoration still follow RND-R204. No frame skipping or playback-specific reduction.

## IR Mapping

Reuse accepted non-indexed triangle buffers, Uint16 bone ownership, existing palette and frame light data. Never rescan retained vertices while seeking. No IR changes.

## Errors and Edge Cases

Malformed options fail before device access with RND-E008, custom shader conflicts with RND-E006. Preserve root factory error mapping. Scene errors use API-E006. Empty geometry or an empty filter casts nothing. Clamp a degenerate automatic span to at least 1e-5 world units. Zero lights leave PCSS unshadowed. Use existing pipeline, submission and capture errors and WebGL2 restoration semantics. A failed initialization cannot poison subsequent instances.

## Acceptance Criteria

Given invalid settings, when submitted then reject before device access. Given a valid async profile and failed automatic startup, when retried then WebGL2 receives the initial snapshot.
Given unchanged poses and geometry, when orbiting then reuse the map. After replacement, light movement in PCSS, pose change or restoration regenerate on next render. Dispose releases all resources.
Given no opt-in, when rendered, then existing shaders and feature lists remain unchanged.
Given contact mode and a raised caster above a floor, when a pose moves the caster then a soft footprint follows in preview and capture on both technologies.
Given an intervening object and a light, when PCSS is enabled then the occluded direct contribution decreases and exposed pixels remain lit.
Given a saved scene, when reopened then controls and native shadow settings survive independent of the file name.
Given casters along all six signed axes, when each is between a light and its receiver then each occludes its own receiver on both backends. Given a small isolated rigid batch along +X, when rendered then only the +X face submits it. Moving it to −Z changes that selection, and a batch spanning the +X/+Y seam remains on both faces.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R048 | test/conformance/render/shadows.test.ts — profile admission and snapshots |
| RND-R202 | test/conformance/render/shadows.test.ts — automatic and moving-only bounds, native pixels |
| RND-R203 | test/conformance/render/shadows.test.ts — light state and native occlusion |
| RND-R204 | test/conformance/render/shadows.test.ts — reuse, invalidation and native capture |
| API-R049 | test/conformance/render/shadows.test.ts — strict scene and preset profiles |
| RND-R205 | playground test/conformance/render/studio.test.ts and test/browser.test.mjs — renderer selection, editing at a paused time, export and renamed scene reload |
| RND-R206 | test/conformance/render/shadows.test.ts — fixed disk taps and native six-axis visibility |
| RND-R207 | test/conformance/render/shadows.test.ts — disjoint, seam, moving and mixed batches, native face draw counts |

## Parity Notes

New raster effect. No legacy fallback. Replaces the WebGL2-only exception of SPEC-1040 with ordinary renderer selection. The former gallery caster and pose checks move to library-owned coverage.

## Open Questions

None.

## Changelog

- 2026-12-25 — SPEC-1080 — Allow the surface hook to use shadow helpers while full overrides remain excluded.

- 2026-12-25 — Drafted to generalize the gallery prototype.
- 2026-12-25 — Approved under ADR-0009 after independent review and checklist review. Dedicated immutable options preserve generic feature rejection, zero-radius semantics and disabled rendering. Ownership and superseded gallery behavior are explicit.
- 2026-12-25 — Implemented API-R048–049 and RND-R202–205 in the library and playground. Native tests exercise offscreen rendering, light isolation, cache invalidation, context restoration, disposal and fallback.
- 2026-12-25 — Verified all six requirements after independent conformance review and both repositories' full checks. Native WebGL2 and WebGPU previews and captures passed. Regression cases cover retry after failed allocation, clearing empty scenes and restoring settings on reload. Vesper exported byte-identical scene files on both backends.
- 2026-12-25 — Proposed RND-R206–207 to reduce receiver and caster work in animated PCSS scenes without reducing sample count or update frequency.
- 2026-12-25 — Amendment approved under ADR-0009 after independent spec review and checklist review. Fixed offsets and conservative face rejection address measured GPU costs while retaining deterministic filtering and full animation updates.
- 2026-12-25 — Implemented RND-R206 and RND-R207. Native cube sampling replaces per-tap software projection. WebGL2 groups four taps per sampler selection. The two backends share conservative batch bounds and exclude incomplete legacy triangle tails.
- 2026-12-25 — Verified RND-R206 and RND-R207 through independent conformance review, full library checks, native six-face and draw-count tests, and playback and PNG export on both backends. Interleaving 16 five-frame batches of an orbiting four-light model at 960 × 720 with 512-pixel maps on a GTX 1050 Ti Max-Q reduced median batch time per frame from 64.1 to 19.9 ms on WebGPU and from 66.75 to 28.3 ms on WebGL2. These measurements are hardware-specific observations.
