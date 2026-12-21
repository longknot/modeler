---
id: SPEC-1000
title: HDR environment lighting on both raster backends
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-21
---

# SPEC-1000 — HDR environment lighting on both raster backends

## Summary

Extend SPEC-0650 to WebGL2 and automatic startup, including textured materials.

## Motivation

A scene should keep its illumination, reflections and background on a WebGL2 device.

## Goals and Non-goals

Reuse the existing panorama format, controls and CPU preparation. No new DSL,
scene reflections, raster shadows, tracer textures or custom shader bindings.

## Terminology

Mapped means a built-in raster backend with an explicit SPEC-0620 EnvironmentMap.

## Requirements

- **API-R047** (MUST) Library-created synchronous and asynchronous views MUST accept environmentMap alongside optional images and preserve the accepted map across automatic startup fallback.
- **RND-R196** (MUST) WebGL2 MUST validate the mapped options and submissions, advertising surface-v1 for every mapped backend and texture support exactly when images is supplied.
- **RND-R197** (MUST) Mapped WebGL2 MUST render and capture the SPEC-0650 panorama and material lighting, including textured surfaces.
- **RND-R198** (MUST) Mapped WebGL2 MUST share immutable lighting resources across retained parts, restore them on context recovery and release them on failure or disposal.
- **RND-R199** (MUST) The playground MUST preserve a selected raster backend and environment controls for mapped scenes, including automatic WebGL2 fallback and PNG export.

## Grammar and Interface

Add readonly environmentMap?: EnvironmentMap to WebGL2BackendOptions and
ModelerOptions, inherited by AsyncModelerOptions. WebGPU already accepts it.
Injected backends keep ownership. No-map behavior stays unchanged except the
playground demo selection below. No new backend names.

## Semantics

Validate and copy the map as in SPEC-0620 before context or adapter acquisition.
Async startup snapshots before its first await and applies SPEC-0980 retry policy
with the same map and images. A map selects mapped lighting instead of studio.
WebGL2 reuses SPEC-0650 preparation, projection, bounds, linear radiance,
longitude wrap, pole clamp, rotation, intensity, SH diffuse, six prefiltered
roughness levels, material equations, direct lights and display curve. Apply
SPEC-0990 WebGL2 image sampling and preview draw grouping before lighting.
Use the private WebGL2 draw uniforms and texture units 2 and 3 for float maps.
Keep units 0 and 1 for bones and material images. Render one directional
background per target before depth-tested geometry, even on an empty frame.
Capture before any frame stays black. Rebuild lost resources from accepted
snapshots. Rejected frames or uploads preserve the last accepted capture.

SPEC-0630/0640/0650 and SPEC-0930 demo and texture selection are amended.
Honor either current raster selection for HDR demos, manifests and asset changes.
Keep tracer selection for untextured HDR demos if already tracing, and the
existing switch to WebGPU for used textures from tracing. Both mapped raster
modes expose the same environment controls, hide tracer-only fields and
suppress injected lights. Preserve disclosure state and settings across
switches. Automatic startup remains eligible with a map. Explicit backend
choices retain their existing no-retry policy.

## IR Mapping

Unchanged geometry, frames and material tables. EnvironmentMap is host data.

## Errors and Edge Cases

Direct WebGL2 rejects map with custom shaders or materialPreview true using
RND-E006. Invalid maps, mapped geometry and frame bounds per SPEC-0650,
singular projections and excessive device dimensions use RND-E008.
Invalid async maps reject with RND-E008 before fallback. Library-created
WebGL2 views retain API-E005 wrapping. Existing shader, allocation, missing
image, capture and disposal contracts remain in force.

## Acceptance Criteria

- Given delayed WebGPU failure, when the caller edits map pixels after startup,
  then the fallback renders the original colors.
- Given a malformed map or conflicting profile, when creating WebGL2, then
  validation fails before requesting a context.
- Given a mapped textured metal and empty background, when capturing, then
  both the image modulation and the panorama appear. Zero intensity extinguishes
  indirect lighting. A directional panorama rotates.
- Given retained parts, when the context is restored, then one set of maps is
  recreated and repeated disposal releases each live handle once.
- Given a WebGL2 HDR demo, when adjusting rotation and intensity, then PNG
  output changes and switching renderers preserves the settings.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R047 | test/conformance/webgpu/backend.test.ts — [API-R047] automatic map snapshot |
| RND-R196 | test/conformance/materials/backend.test.ts — [RND-R196] mapped admission and rollback |
| RND-R197 | test/conformance/webgpu/browser.test.ts — [RND-R197] real raster conformance |
| RND-R198 | test/conformance/materials/backend.test.ts — [RND-R198] shared map lifecycle |
| RND-R199 | ../modeler-playground/test/browser.test.mjs — [RND-R199] WebGL2 raster environment |

## Parity Notes

Additive built-in profile. The Pascal renderer has no equivalent contract.

## Open Questions

None.

## Changelog

- 2026-12-21 — Verified after independent conformance review, passing library and playground checks, workspace audit and 39 WebGPU suite tests including native mapped rendering. Eight playground browser cases passed across runs, including WebGL2 selection, rotation, zero intensity and automatic fallback. The installed 0.3.0 UMD rendered the panorama on both raster APIs. The Studio Metals captures on this device differed by less than 0.00003 normalized mean absolute error.

- 2026-12-21 — Implemented API-R047 and RND-R196 through RND-R199 with tagged validation, pixel, lifecycle and browser tests following failing admission and fallback cases.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. Existing mapped equations, bounded data and explicit profile selection make fallback and capture testable. Clarified earlier demo and unmapped defaults.

- 2026-12-21 — Proposed shared HDR semantics for WebGL2 and automatic views.
