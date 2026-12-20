---
id: SPEC-0720
title: Shared Webapp Preview Lighting Rig
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-20
---

# SPEC-0720 — Shared Webapp Preview Lighting Rig

## Summary

Supply a shared bounds-relative preview light rig as ordinary RenderFrame light
records to WebGL2, WebGPU raster and ray tracing for otherwise unlit webapp scenes.

## Motivation

The owner selected a shared preview rig for scenes such as sphere.mdg without
model lights or environments. Raster currently has only constant ambient shading;
ray tracing uses a separate fixed-position fallback in the wrapper adapter.

## Goals and Non-goals

Goals: one host policy/rig, shaped raster previews, bounded deterministic placement,
ray power calibration and authored-light/environment precedence. Non-goals: shader,
engine/API/DSL changes, identical backend pixels, new UI settings, lighting baked
into model source/manifests, moving lights with the camera or tracking every pose.

## Terminology

Declared lighting means a lightrule declaration, even one evaluating to zero lights.
Environment means an attached scene environment, even with zero intensity.
Rig bounds mean geometry in its initial uploaded pose, including first-frame bones.

## Requirements

- **RND-R156** (MUST) The webapp MUST supply the same three-light preview rig through RenderFrame.lights on every backend only when neither a lightrule nor an environment is defined and the input frame has no lights; declared empty lighting and zero-intensity environments MUST suppress it.
- **RND-R157** (MUST) Preview placement MUST derive deterministically from uploaded mesh and analytic-ball bounds in the first rendered bone pose, remain fixed through camera/retained-pose changes until the next geometry upload, and produce finite nonmutating light records for empty/degenerate geometry.
- **RND-R158** (MUST) Raster and ray tracing MUST share rig offsets/colors with ray light powers calibrated for inverse-square falloff; the existing authored-light ray compatibility conversion/Scene intensities opt-out MUST remain separate, without double-scaling preview lights.
- **RND-R159** (MUST) Preview lighting MUST work through backend/source changes, playback and PNG capture without modifying source, compiled light declarations, geometry or STL; existing authored-light and environment rendering MUST retain their lighting behavior.

## Grammar and Interface

No public/library API changes. Add a wrapper preview-lighting helper consuming
GeometryBuffers, first RenderFrame.bones and policy state, returning frame copies
only when rig injection is eligible. Built-in shaders keep existing lighting models
and ambient terms. The tracer adapter retains only existing authored-light unit
conversion; fallback construction moves to the shared helper.

## Semantics

Inject only if !authoredLights && !hasEnvironment && !(frame.lights?.length).
Declaration detection uses the existing parsed lightrule directive, never the number
of evaluated lights alone. An existing environment disables fallback even at intensity0.
Do not treat a camera/background as lighting. Authored input frames and nested records
are not mutated. Lighting mode Scene intensities controls authored ray-light conversion;
it does not remove a generated rig when a scene has no lighting to interpret.

Under SPEC-0930, mixed uploadParts calls are one upload for lighting purposes per compile. Use all parts for initial bounds. Subsequent part updates preserve the rig. Ordinary upload still invalidates it.

At geometry upload remember the geometry; on its first render compute bounds once.
Transform mesh XYZ through its vertex's first-frame bone matrix. Without a palette
use raw coordinates; with a palette, absent entries and all-zero matrices suppress
their geometry and are excluded from bounds.
Also include analytic ball center/extents transformed by its bone: each extent is
radius times the corresponding affine matrix row's linear-part norm. Include all
geometry, not only material-bearing triangles. Ignore nonfinite points defensively.
Empty geometry uses center[0,0,0], scale1. Otherwise center is AABB midpoint and scale
is half the largest axis extent, with zero extent using1 and nonzero scale clamped
to[0.0001,100]. Clamp center components to[-999000,999000]. These limits keep
generated positions/powers within the ray renderer's absolute1e6 input limit;
very large/tiny/far-translated scenes therefore use an approximate fitting rig. Bounds are a preview
heuristic; they do not track a retained animation's full swept extent. A subsequent
geometry upload invalidates the cache; orbit, resize and PNG capture do not.
Only successfully accepted backend uploads update pending geometry. Compile is a
host lighting transaction: on failure restore the previous rig/pending geometry,
legacy lighting reference, declaration flag and accepted source/display frame.
This prevents failed edited source from changing the last preview on redraw; it
does not add GPU/device-loss recovery guarantees beyond existing backends.

| Light | Offset in scale units | Raster RGB |
| --- | --- | --- |
| Key | [2,3,2] | [0.8,0.8,0.8] |
| Fill | [-2.5,-1,1.5] | [0.4,0.24,0.2] |
| Rim | [0,-2,-2.5] | [0.16,0.2,0.36] |

Position=center+scale*offset on all backends. Raster uses RGB above. Ray tracing
uses each component times PI*scale^2*dot(offset,offset), matching reference incident
irradiance at bounds center under its existing point-light units. This is calibration,
not a promise of identical Phong/path-traced materials, shadows, tone maps or pixels.
Lights are points (no radius), use at most3 of the existing4 slots, and remain world
fixed during camera interaction. Rig colors are never fed into legacy authored-light
normalization. Existing legacy authored-light conversion and physical/environment
opt-out retain their previous semantics. The shared path also handles Lighting
selector redraws so fallback cannot disappear or be applied twice.

Host render wrapping applies the policy for preview, camera redraws, animation,
resize and library PNG capture. No generated lights enter source/manifest/compiler
metadata or geometry, and STL remains independent of preview lighting.

## IR Mapping

None. This is host RenderFrame adaptation; the modeler still produces zero model
lights when the source has no lightrule, as specified by SPEC0115.

## Errors and Edge Cases

Empty/pointlike/all-hidden geometry has deterministic defaults. Extreme scales use documented
clamps. No palette uses raw coordinates; missing/zero entries in a provided palette are excluded; valid affine bones include translations
and nonuniform scale. Explicit empty lightrule suppresses fallback for emissive demos.
Environment resource/render failures must not silently substitute the preview rig.
The existing renderer errors remain unchanged. No injected randomness or timers.

## Acceptance Criteria

Given sphere.mdg, each backend shows shaped lighting from three ordinary host lights.
Given an authored nonempty/empty lightrule, existing frame lights or an environment,
then the helper leaves the frame untouched. Given translations/scales/bone poses and
analytic balls, then bounds/positions follow the specified initial pose; changing only
camera/bones after cache acceptance does not move the rig. Given rays versus raster,
then normalized rig colors/positions agree under the stated distance calibration.
Given switching source/backend, light modes, orbit/reset, playback or PNG export,
then the same policy remains active, source/STL remain unchanged and no stale rig
leaks into declared-light/environment scenes.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R156 | browser-harness/preview-lighting.test.ts — CPU policy matrix including empty declarations/environment; native sphere/explicit-empty on three backends |
| RND-R157 | same — mesh/bone/analytic bounds, translated/scaled/empty/degenerate/finite output, cache/rollback/hidden-palette behavior and wrapper native lifecycle |
| RND-R158 | same — offsets/RGB/power math and no mutation/double normalization; retained tracer-adapter authored-light tests |
| RND-R159 | same — native backend/source/mode/camera/PNG/STL and authored/environment regressions; existing animation/resize workflows |

Tests first, wrapper type/build, tagged CPU checks, native three-backend lighting and
existing environment/export/playback regressions, full npm run check and independent
conformance review precede Verified. Inspect screenshots and current public build.

## Parity Notes

No legacy edits. Engine absence of lighting remains unchanged. Webapp raster scenes
without lighting intentionally gain directional shading; ray fallback placement and
powers become bounds-relative. Backend shading differences remain intentional.

## Open Questions

None. No new UI toggle in this scope; declared lighting/environment is the explicit
scene mechanism for opting out of host fallback.

## Changelog

- 2026-12-20 — Approved mixed lighting clarification under ADR-0009 after independent review and self-review. Keep the rig fixed for retained ticks.

- 2026-12-05 — Proposed owner-selected shared preview rig with explicit scene
  precedence, initial-pose bounds, backend power calibration and host-only injection.

- 2026-12-05 — Independent review revisions: bounded rig scale/center against ray1e6 limits, excluded missing/zero palette entries, and specified rollback of host lighting/cache/policy after failed compilation. Historical gallery thumbnails remain unchanged in this scope.

- 2026-12-05 — Approved under ADR0009 after independent re-review and authoring/self-review; renderer-safe bounds, palette semantics and failed-compile transaction are explicit and covered by tagged tests.

- 2026-12-05 — Implemented shared preview-lighting helper, initial-pose bounds/cache,
  renderer-safe calibration and compile rollback; all host render/redraw/capture paths
  use it once. Removed tracer-only fallback while retaining authored-light conversion.
  Six tagged CPU cases, all three native backend subcases and corrected playback
  fixture pass. Failed-edit pixel checks snapshot canvas directly to exclude DOM
  diagnostics. Adapter suite4/4 and existing environment/camera/export regressions pass.

- 2026-12-05 — Verified after full core check, wrapper build, native three-backend
  lighting/failed-edit tests, corrected playback, authored/environment/camera/export
  regressions and independent conformance review. Existing catalog/list mismatch was
  synchronized under RND-R139 without restoring the removed selectable animation.
  Public build and all three backend screenshots inspected; handover updated.
