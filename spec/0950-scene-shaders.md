---
id: SPEC-0950
title: Playback time and portable raster shaders
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-21
---

# Playback time and portable raster shaders

## Summary

Expose the sampled time to raster shader overrides and allow version 1 scene manifests to carry those overrides into the playground.

## Motivation

Atlantis encodes time in a fourth light and depends on a separate HTML host. A shader should replay deterministically and leave all four lights available.

## Goals and Non-goals

Keep existing shaders, bare MDG, lighting and backend selection compatible. No material language, scripts, wall clock, new path tracer shading or shader compilation by manifest loaders.

## Terminology

A variant is one complete GLSL ES 300 pair or one complete WGSL module for the existing Modeler raster ABI.

## Requirements

- **API-R042** (MUST) Modeler MUST send the accepted nonnegative sample time in seconds on every frame, including retained and dynamic seeks and timeline ticks. Compile starts at zero. Redraws and rollback retain the accepted sample.
- **RND-R183** (MUST) Both raster backends MUST deliver frame time at float32 precision to overrides as specified below. Absent time means zero. Ignore absent or inactive uTime and reject active non-scalar-float declarations (including arrays) at setup with RND-E003. Reject negative, nonfinite or float32-overflowing values with RND-E008 before replacing the frame.
- **API-R043** (MUST) The scene entry MUST validate named shader references without I/O and offer explicit shader loading for the root or a named preset. Ordinary loadScene MUST skip shader resources.
- **RND-R184** (MUST) The playground MUST support adding, replacing, assigning and removing named shader assets and saving and reopening portable manifests. An explicit detach and remove action for a referenced stage clears the affected variant including preset bindings, preserving unrelated resources and variants.
- **RND-R185** (MUST) The playground MUST enable assigned scene shaders by default on open and first assignment, offer a Use scene shaders checkbox beside the Preview backend selector, use only a compatible selected backend variant, explain fallback and surface shader failures with recovery via disabling.

## Grammar and Interface

RenderFrame gains optional readonly time in seconds. WebGL2 shaders may use uniform float uTime. WebGPU binding 0 keeps the 224-byte layout of SPEC-0590. The final vec4 becomes count: vec3<f32>, time: f32, with time at byte 220. Existing vec4 declarations still work and can read count.w. All other shader contracts remain in force.

SceneResource gains kind "shader" without format. SceneRender gains optional shaders of type SceneShaderReferences. Example using resource names:

```json
{"shaders":{"webgl2":{"vertex":"city.vert","fragment":"sea.frag"},"webgpu":"sea.wgsl"}}
```

At least one variant is required when shaders is present. Both WebGL2 fields are required together. Keys are closed. loadSceneShaders(manifest, options?) returns Promise<SceneResult<SceneShaders | null>>. Options accept baseURL, load and preset as for loadSceneEnvironment. SceneShaders has the same optional keys with source strings instead of names.

## Semantics

Use existing timeline bounds and explicit seek behavior, with no autonomous clock. An explicit preset shader group replaces the whole root group, otherwise inherit it. Load just the selected group's resources through existing URI, byte limit and host loader rules. Return null if absent. Never compile in a manifest loader.

The playground uses root bindings. Opening a gallery or local document with a root shader group or assigning the first group checks Use scene shaders and immediately applies the compatible variant. With no group the checkbox is hidden and unchecked. Removing the last binding resets the preference. While bindings remain, preserve the user's choice through edits and backend switches. Stale asynchronous completions cannot activate a shader for a new document. Keep the checkbox adjacent to the selector and usable on narrow displays. Avoid a separate row for normal shader status. Missing variants, path tracing and active raster image or environment profiles use the built-in shader with a visible reason. Compile errors remain visible and controls remain usable. Switching off preserves the manifest.

## IR Mapping

No IR changes. Frame time belongs to the accepted sample and is independent of geometry upload and lights.

## Errors and Edge Cases

API-E006 for schema, wrong kinds, unknown references or unknown preset. API-E007 for unreadable shader data, malformed UTF-8, NUL or blank text. Existing backend errors govern shader compilation and linkage.

## Acceptance Criteria

Given a shader reading time, seeking twice to the same instant produces the same uniform even after a redraw. Given a saved dual variant scene, reopening it checks the inline control and uses the selected backend variant. Switching off and changing backend keeps built-in shading. Reopening restores the default. A faulty shader can be disabled without losing the source.

## Test Plan

All paths are relative to the owning repository's test/conformance directory.

- API-R042 — api/playback.test.ts, "[API-R042] tracks accepted sample time through redraw and rollback" with retained and dynamic scenes.
- RND-R183 — render/shaders.test.ts, "[RND-R183] uploads optional scalar time and rejects invalid values and types" and webgpu/backend.test.ts, "[RND-R183] preserves time in the final word of the raster state".
- API-R043 — scene/shaders.test.ts, "[API-R043] resolves only selected shader sources" and "[API-R043] rejects invalid references and source data".
- RND-R184 — playground scene/shaders.test.ts, "[RND-R184] round trips bindings and removes only dependent variants".
- RND-R185 — playground scene/shaders.test.ts, "[RND-R185] defaults to assigned scene shaders and selects only compatible variants" plus playground test/browser.test.mjs covering placement, assignment, reopening, recovery and removal. Exercise both raster variants on a real scene.

## Parity Notes

New optional host behavior. No Pascal or MDG changes.

## Open Questions

None.

## Changelog

- 2026-12-21 — Verified the new default after independent conformance review, playground checks and workspace traceability. Native Chrome confirmed inline placement at 320, 390 and 1440 pixels, first assignment, error recovery and removal. Atlantis opened with custom shading from the gallery and a saved file, and kept the disabled choice across backend switches.

- 2026-12-21 — Implemented the checked default and inline control, retaining fallback explanations and recovery after compiler errors.

- 2026-12-21 — Approved under ADR-0009 after independent review and self-review. Respect authored shading on open and keep a direct way to turn it off for recovery.

- 2026-12-21 — Owner requests the compatible shader variant by default with an inline Preview checkbox. The library remains explicit.

- 2026-12-21 — Verified after independent conformance review, both check suites and workspace traceability. Native Chrome rendered the dual-backend Atlantis scene. PNG exports of stationary geometry changed with shader time and matched byte for byte after rewind on each raster backend. Browser tests covered opt-in, compiler recovery and portable reopening.

- 2026-12-21 — Implemented. Aligned the opt-in and explicit shader removal exceptions with SPEC-0320 and SPEC-0750 after conformance review.

- 2026-12-21 — Approved under ADR-0009 after independent review and self-review. Preserve all lighting slots and the existing buffer layout, validate optional uniforms and gate execution per document.

- 2026-12-21 — Proposed for portable animated raster effects.
