# 0017 — Separate WebGPU path-tracing implementation

- **Status:** Accepted
- **Date:** 2026-11-18
- **Deciders:** owner, core
- **Related specs:** SPEC-0130, SPEC-0140, SPEC-0160, SPEC-0180, SPEC-0190

## Context

The owner wants to draft a WebGPU raytracer. The existing contract distinguishes
graphics technology from rendering mode and already describes progressive
invalidation/capture. WebGPU raster has a verified implementation. Tracing adds
BVH traversal, bone-bound refits, stochastic transport and an independent preview
scheduler; these are different responsibilities from the raster draw pipeline.

## Decision

Expose a separate asynchronous createWebGPUPathTracerBackend factory returning
the existing described RenderBackend interface plus tracer-specific progress.
Report technology webgpu, mode path-traced. Keep createWebGPUBackend as the
raster factory and WebGL2 as createModeler's default. Backend selection stays
explicit; one effect does not create a separate backend identity.

Keep a separate implementation and WGSL module for tracing. Share canonical
validation, device/lifecycle/readback helpers where semantics agree. Keep
geometry generation, retained animation sampling and STL above the renderer.
Use compute traversal without depending on experimental hardware ray queries.

The proposed first profile is progressive diffuse transport with optional
direct-light shadows. Glossy materials, refraction and artificial AO are not
implicitly added. The full profile and unresolved compatibility choices are in
SPEC-0190; this ADR is not implementation approval.

## Alternatives considered

- Add tracing inside the raster class: couples unrelated resources, scheduling
  and failure paths, making the verified raster implementation harder to review.
- Replace the common backend interface: unnecessary; it already separates
  synchronous submission from asynchronous completion and fixed-budget capture.
- Add a backend for each effect: confuses capabilities with rendering technique
  and duplicates lifecycle/scene handling.
- Expose only a single factory with a mode switch: possible later as a thin
  explicit dispatcher; it does not remove the need for separate implementations.

## Consequences

The webapp gains an optional third renderer choice in a later implementation
step. Geometry/camera/light/bone contracts remain shared. Tracing owns its own
conformance, image oracles, memory budget and performance measurements. Reusing
geometry does not make BVH refit/traversal free, and changing images reset
convergence. A future hardware-accelerated traversal path can replace internal
mechanisms without changing the evaluated scene boundary.


2026-11-28: accepted by owner for the SPEC-0190 production baseline, under
`src/render/pathtracer/`. Experimental spike modes remain isolated.
