---
id: SPEC-1350
title: CPU displacement metadata
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1350 — CPU displacement metadata

## Summary

Extend SPEC-0200 and SPEC-0970 with an optional, CPU-only height-map
descriptor on surface materials. This is the authoring and transport stage.

## Motivation

A CPU mesh builder needs the composed height settings and image identity
before generating geometry. A renderer needs only ordinary shading fields.

## Goals and Non-goals

Support named and anonymous material composition, validated IR and public
geometry inspection. Defer resource lookup, image decoding, scene manifest
extensions, subdivision, displacement, fold detection and GPU layout changes.
No parser or runtime dependency on the exploratory spike.

## Terminology

A displacement patch contains explicit assignments. A descriptor contains
all five resolved settings and a nonempty image name.

## Requirements

- **MAT-R023** (MUST) Material blocks MUST parse the five contextual properties below, retaining values and spans, and lower numeric parameters with the existing numeric binding rules.
- **MAT-R024** (MUST) Named inheritance, local overrides and consecutive frame assignments MUST compose individual displacement fields in source order with the scope and restoration rules of SPEC-0200 and SPEC-0970.
- **MAT-R025** (MUST) Lowering and SceneDef v1 validation MUST reject malformed displacement patches and preserve valid sparse patches through serialization.
- **MAT-R026** (MUST) CPU material tables and detached geometry snapshots MUST expose validated, canonically resolved descriptors with deterministic interning, omitting inactive descriptors.
- **MAT-R027** (MUST) Displacement metadata MUST leave vertex streams, analytic BALL geometry and packed shader field layouts unchanged relative to the same explicit material without displacement, and require no image binding or additional preview draw runs.

## Grammar and Interface

Extend the existing material property alternatives with

```ebnf
property = "displacement", string
         | ("amplitude" | "midpoint" | "subdivision"), numeric_value
         | "interpolation", ("linear" | "spline") ;
```

All new words are exact lowercase and contextual. Use AST property text
for the string and bare interpolation identifier, with empty values.
Keep ordinary numeric values and property spans from name through operand.
The package root exports the following type.

```ts
interface Displacement {
  readonly image: string;
  readonly amplitude: number;
  readonly midpoint: number;
  readonly subdivision: number;
  readonly interpolation: 'linear' | 'spline';
}
```

MaterialPatch gains readonly optional displacement of type Partial<Displacement>.
SurfaceMaterial gains readonly optional displacement of type Displacement.

## Semantics

| MDG | Descriptor key | Domain | Default |
| --- | --- | --- | --- |
| displacement | image | string up to 256 UTF-16 code units | empty, inactive |
| amplitude | amplitude | signed finite number finite after Float32 conversion | 1 |
| midpoint | midpoint | finite number in [0,1] | 0.5 |
| subdivision | subdivision | integer in [0,8] | 0 |
| interpolation | interpolation | linear (bilinear) or spline (Catmull–Rom) | linear |

Normalize negative zero to zero. The subdivision limit bounds metadata
only. Future geometry generation needs its own aggregate triangle budget.
Merge assigned keys individually without defaults until material resolution.
An empty image string clears the inherited binding, retaining other patch
fields for later reactivation. Other fields alone never activate a descriptor.
Keep texture and displacement names and samplers independent. Fixed-order
resolved records use image, amplitude, midpoint, subdivision, interpolation.
Intern by the complete resolved material within the existing builder. Distinct
descriptors can create separate IDs. Retain the existing per-triangle ID format.
Exclude the descriptor from raster preview binding keys. The ordinary surface
backend requirements still apply. No displacement data enters shader fields.

## IR Mapping

Map the MDG displacement operand to displacement.image and the other four
keys to their names under displacement. Omit the nested patch for unchanged
MDG. Existing MATERIAL commands and frame.material use this patch. Apply it
under the existing first-sample rule. compileGeometry and view.getGeometry
return the optional descriptor via geometry.materials.

## Errors and Edge Cases

Use MAT-E001 for duplicate keys, non-string image or non-identifier
operands for interpolation. Use existing syntax and binding errors for numeric
operands. Invalid domains including unknown interpolation identifiers fail
with MAT-E002 during lowering, even in unused declarations, with material
span and source ID. Validate nested IR objects as non-null non-array records
with only the five optional fields and valid values. Invalid patches fail
with MAT-E002. Resolved inputs require all five fields, nonempty image
and no extras. Reject invalid snapshots through existing material validation
and caller-specific error mapping. Missing height assets never cause errors
at this stage.

## Acceptance Criteria

Given inherited settings and a local amplitude, when scoped uses are compiled
and restored, then only the overridden field changes and equal descriptors
share a material ID. Given a named height map with no supplied image, when a
BALL is compiled, then the descriptor survives inspection and the base shape
and shader inputs match its undisplaced equivalent.

## Test Plan

All tests live in test/conformance/materials/displacement.test.ts.

| Requirement | Test |
| --- | --- |
| MAT-R023 | parses contextual properties, parameters and spans |
| MAT-R024 | composes sparse displacement and restores scoped settings |
| MAT-R025 | validates domains and round-trips sparse IR |
| MAT-R026 | interns descriptors and detaches public snapshots |
| MAT-R027 | preserves base geometry and shader packing |

## Parity Notes

New metadata for the TypeScript library. No legacy behavior changes.

## Open Questions

None for metadata. Image binding and geometry generation require separate approval.

## Changelog

- 2026-12-30 — Proposed CPU-only authoring and transport.
- 2026-12-30 — Approved under ADR-0009 after independent and self-review.
  Explicit field-level composition and snapshot rules are testable without
  changing rendering layouts or requiring a height resource provider.
- 2026-12-30 — Implemented contextual parsing, scoped composition, detached
  descriptor snapshots and preview grouping. All five tagged tests pass.
- 2026-12-30 — Verified after independent conformance review and npm run check.
  Both built ESM and UMD entries compiled the README example with matching
  descriptors, unchanged vertex streams and byte-identical single-material GLB.
