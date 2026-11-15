---
id: SPEC-0080
title: Isosurfaces and Marching Cubes
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0080 — Isosurfaces and Marching Cubes

## Summary

Defines analytic isosurface primitives, the `{function ...}` expression
evaluator, and deterministic marching-cubes triangulation.

## Motivation

Legacy supports analytic primitives and user expressions through a large
marching-cubes implementation. We keep the capability but isolate the expression
sandbox and make triangulation deterministic and testable.

## Goals and Non-goals

**Goals**

- Analytic primitives: sphere, torus, round cube, icosahedron, virus, double
  gyroid.
- A whitelisted, compiled expression evaluator over `(x, y, z)`.
- Deterministic, watertight marching cubes with documented winding.

**Non-goals**

- Surface simplification, smoothing, or GPU raymarching.
- Arbitrary code execution in expressions.

## Terminology

| Term | Meaning |
| --- | --- |
| Isosurface | Implicit surface `F(x,y,z)=0`. |
| Grid | Sampled scalar field over a bounding box at a resolution. |
| Cell | Eight grid corners used for triangulation. |

## Requirements

- **ISO-R001** (MUST) The six analytic primitives MUST implement the documented
  signed functions and constraints.
- **ISO-R002** (MUST) Expression bodies MUST be parsed and evaluated with a
  whitelisted function/identifier set; unknown identifiers MUST produce a coded
  error.
- **ISO-R003** (MUST) Marching cubes MUST be deterministic: identical input
  yields identical triangle order and vertex positions.
- **ISO-R004** (MUST) The core MUST be synchronous and pure; a Web Worker adapter
  MAY wrap it without changing results.
- **ISO-R005** (SHOULD) Gradients SHOULD use analytic derivatives where cheap,
  otherwise documented finite differences.

## Grammar and Interface

```ts
export interface ScalarField {
  bounds: { min: Vec3; max: Vec3 };
  resolution: [number, number, number];
  valueAt(x: number, y: number, z: number): number;
}
export function marchingCubes(field: ScalarField, isoValue: number): GeometryBuffers;
```

## Semantics

- Grid sampling includes both bounds; resolutions follow the legacy `x y z res`
  declaration.
- Edge interpolation is linear on the scalar value; degenerate denominators are
  handled deterministically.

## IR Mapping

Produces `GeometryBuffers` (see `spec/0050-geometry-drawables.md`) from an
`isosurface` command.

## Errors and Edge Cases

- Invalid expression → `ISO-E001` with location.
- Unknown function/identifier → `ISO-E002`.
- Zero/negative resolution passed directly to `marchingCubes`/`ScalarField` →
  `ISO-E003`. A non-positive `.mdg`/`SceneDef` resolution is rejected earlier
  during IR lowering/validation as `IR-E002` (`SPEC-0035`).
- Non-finite sample → `ISO-E004`.

## Acceptance Criteria

```gherkin
Given a sphere field sampled on a grid
When marching cubes runs twice
Then both outputs are byte-identical

Given an expression using an unknown function
When it is compiled
Then an ISO-E002 error is returned
```

## Test Plan

| Requirement | Test |
| --- | --- |
| ISO-R001 | `test/conformance/isosurfaces/primitives.test.ts` — `[ISO-R001] ...` |
| ISO-R002 | `test/conformance/isosurfaces/expressions.test.ts` — `[ISO-R002] ...` |
| ISO-R003 | `test/conformance/isosurfaces/marching-cubes.test.ts` — `[ISO-R003] ...` |
| ISO-R004 | `test/conformance/isosurfaces/worker.test.ts` — `[ISO-R004] ...` |
| ISO-R005 | `test/conformance/isosurfaces/gradients.test.ts` — `[ISO-R005] ...` |

## Parity Notes

Legacy uses finite differences for all gradients; analytic gradients are a
candidate divergence to validate.

## Open Questions

- Expression compilation strategy (AST interpreter vs. validated `Function`).
- Whether to expose resolution limits to prevent UI lockups.

## Changelog

- 2026-11-15 — Scoped `ISO-E003` to direct `ScalarField`/marching-cubes input;
  non-positive `.mdg`/`SceneDef` resolutions are `IR-E002` during lowering.
- 2026-11-15 — Created.
