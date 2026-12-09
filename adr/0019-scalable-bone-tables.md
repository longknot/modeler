# 0019 — Scalable bone tables

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** core under ADR0009, owner authorized scalable bone storage
- **Related specs:** [SPEC0590](../spec/0590-scalable-bone-tables.md)

## Context

Retained rigid groups make the31-moving-binding uniform limit restrictive.
Geometry already transports Uint16 indices. The tracer uses the minimum eight
storage buffers, so another binding would exceed its portable budget.

## Decision

Use a device-bounded table advertised as maxBones including identity0. WebGL2
stores four RGBA32F texels per matrix; raster WebGPU uses read-only matrix
storage. The tracer appends matrices after its immutable attribute prefix in
binding6, including private capture and photon-job payloads. Shader count guards
make missing tracer slots zero; raster clears through its attempted high water.
Unknown custom capacities retain32. Capacity overflow chooses existing CPU
fallback and preserves all rigidity/numeric guards. Revise WIP shader overrides
explicitly, with no legacy uniform shim; the owner waived compatibility.

## Alternatives considered

- Larger uniforms remain device limited and do not solve the Uint16 use case.
- A ninth tracer storage binding exceeds the guaranteed binding budget.
- A dedicated texture for all backends adds sampler/texture management where
  WebGPU storage can address matrix arrays directly.
- Per-frame full-capacity uploads waste CPU and bandwidth; active/high-water
  updates suffice. Tracer shader logical count makes shrinking tails inaccessible.

## Consequences

Capacity is negotiated from actual device limits, up to65,536 entries. GPU table
allocation can reach4MiB per raster backend. Tracer reserves half its storage
binding limit for matrices and validates the combined attribute/table payload.
Capture and photon jobs duplicate storage to preserve saved poses while live
scenes change. Existing CPU BVH refits and cache rebuilding remain; this change
makes no performance claim about those operations.
