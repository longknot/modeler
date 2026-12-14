---
name: isosurfaces-marchingcubes
description: Work on isosurfaces and the expression evaluator. Use when implementing analytic primitives (sphere, torus, roundcube, icosahedron, virus, double gyroid), user {function ...} expressions, marching cubes, grid sampling, or the worker boundary.
---

# Isosurfaces and marching cubes

Owns `src/isosurfaces/`, `spec/0080-isosurfaces.md`.

## Components

- Evaluate the restricted expression AST from `src/language/expression.ts` under
  SPEC-0015. Enforce the variable, function and arity rules. Keep evaluation pure.
- **Primitives**: pure functions `(x,y,z) -> value` plus bounds/constraints.
  Use analytic gradients for primitives and central differences for expression
  fields. Use outward normals from the negative gradient (ISO-R005).
- **Marching cubes**: deterministic triangulation with a fixed edge table and
  consistent winding. Linear interpolation on the iso value.

## Determinism and performance

- Same input -> identical triangle order and vertex positions.
- No `Math.random()`. Handle degenerate/zero-denominator interpolation.
- Marching cubes may run in a Web Worker; the core stays synchronous and pure so
  it is testable. Worker is a host adapter.

## Tests

- Known primitives: sample values at exact points (e.g. sphere radius).
- Expression evaluator: valid/invalid expressions, error codes.
- Marching cubes: triangle count/watertightness on a sphere; golden snapshot.
- Titles tagged `[ISO-RNNN]`.

## Checklist

- [ ] Expression sandbox/whitelist policy in spec.
- [ ] Gradient strategy documented.
- [ ] Determinism test + primitive value tests added.
