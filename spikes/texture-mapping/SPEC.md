# Texture mapping feasibility spike

Status: Verified — 2026-11-29

## Scope

Owner authorized initial texture mapping after agreeing to preserve existing hue
behavior and disable hue by default on textured surfaces. Throwaway experiment
only in spikes/; no production DSL/API/backend contract changes. Uses actual v2
geometry, camera, WebGL2 backend and PNG capture with host-overridden shaders.
No claim of production texture/material or path-tracing support.

## Requirements

- TEX-S001: Existing u/v weights supply per-vertex coordinates, interpolated before
  fragment texture sampling. A quad and a swept profile demonstrate both axes;
  authored weights are not changed or clamped by the adapter.
- TEX-S002: A host-selected local PNG/JPEG (up to 16MiB encoded, 4096 per dimension
  and 16 million decoded pixels) replaces an original built-in checker. Invalid or
  superseded loads retain the last accepted image; there are no network uploads.
- TEX-S003: Texture off preserves the default shader behavior. Texture on disables
  hue by default; explicit hue toggle permits texture plus existing hue. Sampling
  multiplies the original vertex RGB in linear space. Input sRGB is decoded by
  SRGB8_ALPHA8; textured output is sRGB-encoded. Alpha is ignored in this milestone.
- TEX-S004: Repeat/clamp and nearest/linear filtering plus positive UV scale and
  finite offset are adjustable independently of model weights. No mipmaps yet.
- TEX-S005: Scene PNG export captures the same texture/settings without controls.
  Texture ownership includes replacement, context restoration and disposal;
  asynchronous file selection cannot overwrite newer selections or disposed views.
- TEX-S006: Node checks validate data/settings and real-engine coordinate output;
  actual native GPU tests distinguish UV orientation, both axes, repeating,
  sampling settings, hue/off compatibility, local-file loading, rejection and
  capture. Full core check remains green. UI/README clearly label this a spike.

UV convention: u increases left to right; v increases bottom to top. Image input
rows are top-first and are explicitly row-flipped before GPU upload. Transform is
uv = weights.xy * scale + offset, then sampler wrap/filter. Vertex RGB is treated
as linear in the textured branch. Texture off ignores the hue toggle and preserves
the original fragment shader calculation exactly.

## Decisions and follow-up

One host-bound texture across the scene. Stable decoded bytes retained for restore.
No material declarations, named slots, generated mapping, analytic sphere mapping,
WebGPU raster or path tracer. Those require a reviewed production specification,
including material capabilities, cache invalidation and BVH/photon fallbacks.

## Review and approval

2026-11-29: Approved under ADR0009 after independent docs_spec_review and
self-review. Clarified coordinate orientation/transform and color/legacy behavior.
All six requirements have concrete bounded observations and a test plan. Adapter
may redraw once to configure custom uniforms; no performance claims.


2026-11-29: Implemented and Verified after independent conformance review by
 docs_spec_review. Four CPU tests pass, native Chrome158 NVIDIA/Pascal pixel and
lifecycle tests pass all six spike requirements, build/lint pass, core check
828pass/12optional skips. Final logs and decisions in results.json and README.
No production DSL/API/render changes. Reference capture visually inspected.
