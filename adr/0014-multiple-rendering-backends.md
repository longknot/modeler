# 0014 — Shared rendering contract and explicit backend construction

- **Status:** Accepted
- **Date:** 2026-11-18
- **Deciders:** owner, core
- **Related specs:** `spec/0130-rendering-backend-contract.md`,
  `spec/0060-renderer-webgl2.md`, `spec/0100-public-api.md`, `spec/0090-export.md`
- **Related ADRs:** `0006-renderer-contract-and-v1-backend.md`,
  `0007-public-api-packaging-and-editor-separation.md`

## Context

The renderer already accepts common geometry/frame data behind `RenderBackend`,
but its written contract assumes GLSL, WebGL2 context loss, and GL readback.
WebGPU and ray tracing are being considered. Technology and rendering technique
are independent: a WebGPU implementation may rasterize, trace, or combine both.
The existing synchronous API and injected backends should remain usable.

## Decision

Adopt a separate shared contract (`SPEC-0130`) and retain `SPEC-0060` as the
WebGL2 implementation contract, preserving all existing requirement IDs/tests.
Backend-specific shaders and initialization live in concrete factory specs.
Asynchronous factories finish before their result is injected into synchronous
`createModeler`; imports acquire no graphics resources.

The common interface keeps the six existing methods, with optional capability
discovery for legacy compatibility and mandatory metadata for new described
backends. Metadata distinguishes technology, selected mode, supported effects,
and enabled effects. Backend selection and replacement are explicit; missing
capabilities do not authorize silent substitution.

Keep DSL evaluation and CPU geometry/STL export independent of rendering.
Progressive refinement does not advance animation; capture uses a snapshot and
fixed quality/sampling settings supplied by a future mode spec. Shared tests
check data/camera/lifecycle/capture semantics; mode-specific tests define image
tolerances instead of demanding pixel identity between rasterization and tracing.

This decision extends the future architecture beyond ADR-0006's v1 WebGL2-only
decision; it does not withdraw that implementation guarantee or approve WebGPU,
effects, or ray-tracing code. Accepted under ADR-0009 after independent SPEC-0130 review and owner authorization
to adapt WebGL2 on 2026-11-18.

## Alternatives considered

- **Replace WebGL2 immediately:** loses a verified implementation and obscures
  whether regressions come from the new API, shading, or geometry. Rejected.
- **Put all backends in SPEC-0060:** mixes shared behavior with GL mechanisms.
  Rejected in favor of a small common boundary and backend-specific specs.
- **Make createModeler asynchronous:** unnecessary for ready injected backends
  and breaks an established API. Prefer asynchronous factory preparation.
- **One backend identity per effect:** confuses rendering technique with API
  technology and encourages duplicated scene contracts. Rejected.
- **Require new methods on every existing injected backend:** breaks legacy
  hosts and tests without improving their existing behavior. Prefer optional
  metadata with explicit conformance for described backends.

## Consequences

**Positive**

- Preserves the current WebGL2 implementation and public factory semantics.
- Gives future backends reusable conformance fixtures and explicit capabilities.
- Makes capture, resource recovery, and progressive determinism design inputs.

**Negative**

- Supporting two implementations adds shader, lifecycle, and GPU-test work.
- Each additional backend must satisfy the shared suite and its own visual tests.
- Future ray-tracing modes need separate material/sampling/performance decisions.

## Follow-ups

- Shared contract approved for WebGL2 adoption on 2026-11-18.
- WebGL2 described raster adapter and tagged/shared browser suite verified on
  2026-11-18; use them when adding separately specified backends.
- Draft backend-specific WebGPU and progressive/ray-tracing specifications.
- Amend the public API/package surface before adding new factories or subpaths.
