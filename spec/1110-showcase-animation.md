---
id: SPEC-1110
title: Interactive showcase animation players
status: Verified
owners: [webapp]
created: 2026-12-25
updated: 2026-12-25
---

# SPEC-1110 — Interactive showcase animation players

## Summary

Extend SPEC-1100 with Vingslag and Vesper IX as independently addressable animation pages.

## Motivation

Visitors can inspect a mechanical flight and a transforming vehicle at their own pace.

## Goals and Non-goals

Reuse gallery resources, native HDR rendering and seek. Keep the two hosts outside the library. No saved edits, audio, new public API or change to Halcyon controls.

## Terminology

A chapter is a labeled start time in seconds. A look is a temporary presentation setting.

## Requirements

- **RND-R216** (MUST) Animation entries MUST provide the shared discovery, navigation, preset and timeline behavior below at both SPEC-1100 mounts.
- **RND-R217** (MUST) The flight player MUST provide the defined camera modes, four chapters and adjustable lens effects.
- **RND-R218** (MUST) The transformation player MUST provide the defined inspection modes, orbit and finish controls.

## Grammar and Interface

Keep SPEC-1100 links and view fallback. Distinguish walkthrough and animation entries, expose each from the landing page and retain the gallery launch and editor links. Each animation has three preset previews. The selected view opens paused at the corresponding preview time in the scene. The player supplies camera selection, chapters, a seconds scrubber, play/pause, speed (at least 1× and ¼×), reset and hide/show controls. Arrow keys step through paused frames outside controls. Space toggles playback outside controls. Touch and keyboard can use native controls.

## Semantics

Derive elapsed time from a monotonic timestamp and an anchor. Clamp time to the finite scene interval, stop on the last frame and replay from the beginning. Scrubbing or selecting a chapter pauses. Camera changes preserve time and pause. Reset restores the launch preset and preview time, speed 1, default look and orbit. Pause on document hide, resize to the viewport, release resources on final page exit. Provide visible startup/error feedback with navigation. Opening the editor keeps authored defaults.

Load the shared source, referenced textures, HDR environment and any authored shadows. Allow a host-owned WebGL2 color/depth target for a display pass after native HDR rendering. Settings are local to the page and redraw the current pose without advancing time while paused.

Flight uses Cinematic, Chase and Macro. Mark takeoff, pond, oak and landing shots at frames 0, 192, 300 and 503 at 24 fps. Preserve hard cuts. Provide independently adjustable depth-dependent mist, defocus around the subject distance, and sunlight level. Zero mist or defocus disables the corresponding effect.

Vesper uses Hero, Profile and unskinned Rig. Provide drag orbit at any stage, transformation chapter jumps, three or more paint choices including the original and three lighting looks (Hangar, Showroom and Night). Paint may remap the red range in the rendered image, including livery accents. Lighting adjusts illumination and/or grading. Do not modify gallery materials or textures.

## IR Mapping

Existing ModelerView compile, preset binding, orbit, RenderFrame and seek. Use the same version 1 scene manifest as the editor. Playback uses seconds and the authored 24 fps for frame steps.

## Errors and Edge Cases

Nonfinite time requests fall back to zero. Missing preset or unsuccessful load, compile or renderer setup displays an error. Replacing a mode cancels pending playback. Hiding controls retains a visible restore action.

## Acceptance Criteria

- Given either mount, when selecting a preview and refreshing the launched page, then the matching camera and preview time load and the editor link resolves the shared sample.
- Given a paused flight, when adjusting mist or aperture, then the current image changes without advancing the timeline. Selecting the oak chapter seeks to frame 300.
- Given a paused deployment, when orbiting, changing finish or switching to Rig, then the time stays fixed. Reset restores the launch state.

## Test Plan

Implement registry and timeline helpers, shared HDR player and scene-specific controls, then extend Pages smoke checks. Keep tagged unit cases isolated from live artwork. Exercise actual registered pages through registry-driven smoke checks.

| Requirement | Tagged case in test/conformance/deployment/showcase.test.ts |
| --- | --- |
| RND-R216 | Timestamp playback, bounds, previews and relative links |
| RND-R217 | Flight chapters, cut timing and focal depth |
| RND-R218 | Finish and lighting settings and transformation chapters |

## Parity Notes

New playground-only pages. Existing editor, gallery samples and walkthrough remain available.

## Open Questions

None.

## Changelog

- 2026-12-25 — Drafted film and transformation inspection behavior.
- 2026-12-25 — Approved under ADR-0009 after independent and self-review of timeline semantics, camera modes, host-only effects and isolated coverage.
- 2026-12-25 — Implemented the two HDR players, registry navigation, chapter and look controls, tagged tests and live browser checks.
- 2026-12-25 — Verified after independent conformance review, both project checks, eight showcase tests including unrelated LOOK rotations, and Pages checks at / with SwiftShader and /modeler-playground/ with native Chromium. Native frame comparisons confirmed lens, paint and light changes.
