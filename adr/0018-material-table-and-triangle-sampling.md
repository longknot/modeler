# 0018 — Material table and first-vertex triangle sampling

- **Status:** Accepted
- **Date:** 2026-11-28
- **Deciders:** owner
- **Related specs:** [SPEC-0200](../spec/0200-surface-materials.md)

## Context

Material state should change through scoped DSL evaluation, while each triangle
has uniform material properties. Flexible authoring need not duplicate resolved
material records at every vertex. Shared records can later reference textures.

## Decision

Use a shared scene material table and one material reference per triangle.
Snapshot the resolved material state at the triangle's first logical vertex
sample and apply it to the entire triangle. Later vertex samples do not change
that selection, but their state changes still affect later geometry under normal
DSL scope rules. Subsequent authoring cannot mutate an already selected record.

First means construction order before winding reversal, vertex reordering or
backend packing. Backends must preserve that association rather than selecting
another material through their own provoking-vertex conventions. Generated
geometry must define its deterministic first sample before material support is
implemented for it.

DSL inheritance and adjustments are independent of storage. Equal resolved
records may share a table entry using exact semantic equality; do not merge nearly
equal values to improve reuse. Table construction/references are deterministic.
Unique records remain valid, including when every triangle has its own material.

This does not alter existing RGBA/weight attributes or their legacy interpolation.
Explicit material properties, including resolved base color, are uniform per
triangle. Future textures may vary shading within a triangle while its material
reference stays constant; texture/UV support is not authorized by this decision.

## Alternatives considered

- **Interpolated per-vertex material properties:** rejected; the owner chose
  uniform triangle materials.
- **Inline record per triangle:** avoids indirection but duplicates shared data;
  possible as backend-internal packing while preserving the scene contract.
- **Last-vertex or averaged properties:** rejected in favor of the owner's
  first-sample selection, without averaging categorical properties.

## Consequences

Repeated materials and future texture references can share records. References
add overhead when every record is unique. Changes within a triangle can produce
discontinuities, deliberately resolved by first-sample selection.

## Follow-ups

SPEC-0200 remains Draft apart from this accepted architectural decision. Settle
concrete table/reference layouts, legacy encoding, generated-geometry sampling,
validation and resource limits before implementation. Amend renderer/public API
contracts before changing them. This ADR does not approve final property names,
syntax, shading models or runtime implementation.
