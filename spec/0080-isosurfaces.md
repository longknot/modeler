---
id: SPEC-0080
title: Isosurfaces and Marching Cubes
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0080 — Isosurfaces and Marching Cubes

## Summary

Defines six analytic isosurface primitives, the `{function ...}` field
evaluator, deterministic watertight extraction over a sampled grid, and how
`isosurface` commands become geometry. The exported name `marchingCubes` is a
compatibility name: extraction uses a fixed six-tetrahedron subdivision of each
cube rather than legacy's ambiguous 256-case table.

## Motivation

Legacy supports analytic primitives and user expressions through a large
marching-cubes implementation. We keep the capability but isolate the expression
sandbox and make extraction deterministic and testable.

## Goals and Non-goals

**Goals**

- Analytic primitives: sphere, torus, round cube, icosahedron, virus, double
  gyroid.
- A whitelisted, interpreted expression evaluator over `(x, y, z)` that reuses
  the `spec/0015-expression-language.md` AST and function set.
- Deterministic, watertight extraction with documented winding, normals, grid
  ordering, and degeneracy handling.
- A synchronous, pure core that a host may call directly or wrap in a Web
  Worker.

**Non-goals**

- Surface simplification, smoothing, or GPU raymarching.
- Arbitrary code execution, compiled `Function` bodies, parameters, or `t` in
  field expressions (ADR-0005).
- Indexed meshes, vertex welding, or level-of-detail selection.
- Resolution/UI-limit policy; callers choose grid sizes.

## Terminology

| Term | Meaning |
| --- | --- |
| Isosurface | Implicit surface `F(x,y,z) = isoValue`. |
| Scalar field | A `valueAt`/`gradientAt` pair plus finite bounds and resolution. |
| Grid | `(rx+1)·(ry+1)·(rz+1)` samples including both bounds; `rx/ry/rz` are cell counts. |
| Cell | Eight grid corners addressed by the documented corner order. |
| Tetrahedron | One of six fixed subdivisions of a cell used for watertight extraction. |
| Vertex identity | A grid sample index, or a canonical edge key `(min(i,j), max(i,j))` for two distinct grid sample indices `i,j` (see triangulation). |
| Interior edge | A mesh edge whose two endpoint identities are not both on one grid boundary plane. |

## Requirements

- **ISO-R001** (MUST) `primitiveField` MUST accept exactly the six names
  `sphere`, `torus`, `roundcube`, `icosahedron`, `virus`, and `doubleGyroid`
  (any other name is `ISO-E001`) and those primitives MUST implement the signed
  functions, default bounds, and default resolutions in the primitives table
  below, with `F > isoValue` identifying the solid.
- **ISO-R002** (MUST) `isosurface` definitions MUST resolve to a field by
  applying axis ranges in property order over documented defaults; the
  `function` body MUST be interpreted from the IR expression AST with the
  `spec/0015` whitelist. A structurally malformed definition or AST, a missing
  `function`, or wrong call arity MUST be `ISO-E001`; unknown functions or
  variables MUST be `ISO-E002`; invalid bounds or resolution MUST be
  `ISO-E003`.
- **ISO-R003** (MUST) Within one runtime, identical `ScalarField` behavior
  (`valueAt` and `gradientAt`), bounds, resolution, and `isoValue` MUST yield
  identical triangle order and
  bit-identical `Float32Array` positions and normals. Sampling and cell
  iteration MUST use the documented order, and no `Math.random()`, wall clock,
  locale, or container iteration order MAY affect output. Cross-engine
  bit-identity is not promised because `Math` transcendental results are
  implementation-defined.
- **ISO-R004** (MUST) The core (`primitiveField`, `expressionField`,
  `definitionField`, `marchingCubes`) MUST be synchronous and pure: it holds no
  module-level mutable state and completes before returning. A Web Worker
  adapter MAY wrap the core, but MUST NOT change results.
- **ISO-R005** (MUST) Primitives MUST expose analytic gradients; expression
  fields MUST use the documented central finite difference. Grid normals MUST be
  outward (`normalize(−gradient)`), or zero when that gradient is exactly zero
  or the normalized vector is non-finite or zero. Triangle winding is defined by
  `ISO-R006` and the Triangulation rules and does not depend on stored normals.
  A non-finite gradient is `ISO-E004` (`ISO-R006`), not a zero normal.
- **ISO-R006** (MUST) A successful extraction MUST return a non-indexed,
  watertight triangle soup: every interior edge appears in exactly two
  triangles with opposite direction, shared vertices have bit-identical
  positions and normals, all positions/normals are finite in `Float32Array`,
  and every non-zero-area triangle has the single global orientation defined by
  the tetrahedron's inside/outside corner centroids (see Triangulation), which
  is independent of stored normals. A zero-area triangle is exempt from the
  orientation and opposite-direction rules (it contributes no area) but is still
  emitted unless a vertex identity repeats.

## Grammar and Interface

```ts
import type { IrExpression, IsosurfaceDef, SourceRef } from '../ir/types.js';

export type Vec3 = readonly [number, number, number];

export interface FieldBounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface ScalarField {
  readonly bounds: FieldBounds;
  /** Cell counts per axis; the grid has resolution[i] + 1 samples per axis. */
  readonly resolution: readonly [number, number, number];
  valueAt(x: number, y: number, z: number): number;
  /** Gradient (not normalised); outward normals are normalize(−gradientAt). */
  gradientAt(x: number, y: number, z: number): Vec3;
}

export interface IsosurfaceMesh {
  /** 3 floats per non-indexed vertex: x, y, z. */
  readonly positions: Float32Array;
  /** 3 floats per non-indexed vertex: nx, ny, nz. */
  readonly normals: Float32Array;
}

export interface IsoDiagnostic {
  readonly code: string; // ISO-E001 … ISO-E005
  readonly message: string;
  readonly source?: SourceRef;
}

export type IsoResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly [] }
  | { readonly ok: false; readonly value: null; readonly diagnostics: readonly IsoDiagnostic[] };

export type PrimitiveName =
  | 'sphere'
  | 'torus'
  | 'roundcube'
  | 'icosahedron'
  | 'virus'
  | 'doubleGyroid';

export function primitiveField(name: PrimitiveName): IsoResult<ScalarField>;

export interface ExpressionFieldOptions {
  readonly bounds?: FieldBounds;
  readonly resolution?: readonly [number, number, number];
}

export function expressionField(
  expression: IrExpression,
  options?: ExpressionFieldOptions,
): IsoResult<ScalarField>;

export function definitionField(definition: IsosurfaceDef): IsoResult<ScalarField>;

/** `isoValue` defaults to 0. */
export function marchingCubes(field: ScalarField, isoValue?: number): IsoResult<IsosurfaceMesh>;
```

Default expression field bounds are `[-1, 1]³` with resolution `[10, 10, 10]`.

## Semantics

### Primitive table

Let `g = (1 + √5)/2`. `F > isoValue` (default `0`) is the solid for every
primitive, and `normalize(−gradient)` points outward.

| Name | Signed function `F(x,y,z)` | Default bounds | Default resolution |
| --- | --- | --- | --- |
| `sphere` | `1 − (x² + y² + z²)` | `[-1.5, 1.5]³` | `[12, 12, 12]` |
| `torus` | `1 − ((√(x² + y²) − 2)² + z²)` | `[-3.5, 3.5]³` | `[12, 12, 12]` |
| `roundcube` | `(x² + y² + z²) − (x⁴ + y⁴ + z⁴)` | `[-1.5, 1.5]³` | `[12, 12, 12]` |
| `icosahedron` | `Σ cos` terms below `− 2` when `x²+y²+z² < 35`, else `−1` | `[-5.1, 5.1]³` | `[12, 12, 12]` |
| `virus` | `−(x² + y² + z²) + cos(5x)·cos(5y)·cos(5z) + 0.245` | `[-1.2, 1.2]³` | `[16, 16, 16]` |
| `doubleGyroid` | `A² − 0.85`, minus `(r − 7.4)²` when `r > 7.4` | `[-8.6, 8.6]³` | `[16, 16, 16]` |

`r = √(x² + y² + z²)` and
`A = cos x·sin z + cos y·sin x + cos z·sin y`.

The `icosahedron` sum is
`cos(x + g·y) + cos(x − g·y) + cos(y + g·z) + cos(y − g·z) + cos(z − g·x) + cos(z + g·x)`.

Analytic gradients:

- `sphere`: `(−2x, −2y, −2z)`.
- `torus`: with `ρ = √(x² + y²)`,
  `(2(2−ρ)x/ρ, 2(2−ρ)y/ρ, −2z)`, using `0` for the first two components when
  `ρ ≤ 1e-12`.
- `roundcube`: `(2x − 4x³, 2y − 4y³, 2z − 4z³)`.
- `icosahedron` (inside `r² < 35`):
  - `∂F/∂x = −sin(x+gy) − sin(x−gy) + g·sin(z−gx) − g·sin(z+gx)`
  - `∂F/∂y = −g·sin(x+gy) + g·sin(x−gy) − sin(y+gz) − sin(y−gz)`
  - `∂F/∂z = −sin(z−gx) − sin(z+gx) − g·sin(y+gz) + g·sin(y−gz)`
  - outside the branch: `(0, 0, 0)`.
- `virus`: `∂F/∂x = −2x − 5·sin(5x)·cos(5y)·cos(5z)`, with analogous `y`/`z`
  terms (the second factor is the other two cosines).
- `doubleGyroid`: base gradient `2A·(cos y·cos x − sin x·sin z,
  cos z·cos y − sin y·sin x, cos x·cos z − sin y·sin z)`; when `r > 7.4`,
  subtract `2(r−7.4)·(x/r, y/r, z/r)`.

### Definition resolution

- Each `axis-range` property is applied in declaration order. `xyz m M r` sets
  all three axes; `x`/`y`/`z` set one axis. Later properties override earlier
  ones.
- Axes not set default to `min = −1`, `max = 1`, `resolution = 10`.
- The last `function` property wins. When a definition is resolved (by
  `definitionField` or a referencing `isosurface` command), a definition
  without a `function` property is `ISO-E001`. All properties, including
  superseded ones, are still validated.
- `min[i] < max[i]` is required (equality is invalid); all bounds values must
  be finite. Resolution values must be integers `>= 1`. A violation is
  `ISO-E003`.
- `definitionField` takes exactly one definition; duplicate definitions are a
  scene/evaluator concern (`spec/0040`, `spec/0050`) and the last one wins
  there. `definitionField` never selects an analytic primitive by name; the
  primitives are reached only through `primitiveField`.
- A `.mdg`/`SceneDef` resolution that is non-positive is rejected earlier by IR
  validation as `IR-E002` (`spec/0035`); `ISO-E003` is the direct-field error.
- `primitiveField` with a name outside `PrimitiveName` is `ISO-E001`.
- Validation is first-error-only and ordered: definition shape (name a string,
  `properties` an array, each property a valid `AxisRange`/`FunctionProperty`
  object) → property kinds/missing `function` (`ISO-E001`); axis-range values
  in property order (`ISO-E003`); function ASTs in property order, structurally
  (`ISO-E001`), then identifiers in pre-order argument order (`ISO-E002`); the
  last function is the one used. Only the first diagnostic is returned.

### Expression fields

- The stored IR expression is validated structurally and against the
  `spec/0015` whitelist before it is accepted. `x`, `y`, `z` are the only
  variables; function names and arities are exactly the `spec/0015` set.
- Unknown variable/function names are `ISO-E002`. Wrong arity, non-finite
  numeric literals, or any other malformed AST are `ISO-E001`. A malformed AST
  is any node whose `kind` is not one of `number`, `variable`, `unary`,
  `binary`, or `call`, a missing/invalid operator or operand, a non-array call
  argument list, a non-string call name, or a non-finite number.
- `expressionField` defaults its bounds to `[-1, 1]³` and its resolution to
  `[10, 10, 10]`. Supplied `ExpressionFieldOptions` bounds/resolution are
  validated with the same direct-field rules as `marchingCubes`
  (`ISO-E003`). Validation is first-error-only: AST structure (`ISO-E001`),
  then identifiers (`ISO-E002`), then options (`ISO-E003`). Hand-built ASTs are
  evaluated iteratively and are not subject to the parser's 256-level nesting
  cap.
- In `.mdg` source, the parser runs `parseExpression` first, so malformed
  expressions and whitelist violations surface as `EXPR-E###` before lowering.
  `ISO-E001`/`ISO-E002` are the direct/hand-built-IR boundary.
- `valueAt` interprets the IR AST with the `spec/0015` operator/function
  semantics and returns its IEEE-754 double, including `NaN`/`±Infinity`.
  Non-finite values are detected when a grid is sampled.
- `gradientAt` uses central differences with `h = 1e-5`:
  `(F(x+h)−F(x−h), F(y+h)−F(y−h), F(z+h)−F(z−h)) / (2h)`.

### Grid, cells, and sampling

- The grid has `(rx+1)·(ry+1)·(rz+1)` samples; sample `(ix, iy, iz)` is at
  `min[j] + (max[j]−min[j])·i[j] / resolution[j]` for each axis `j`, so both
  bounds are included.
- Samples are stored at index `ix + (rx+1)·(iy + (ry+1)·iz)` (x fastest) and
  evaluated in ascending `iz` (outer), then `iy`, then `ix` (inner) order.
  Cells are visited with `ix` (outer), then `iy`, then `iz` (inner).
- Corner order for cell `(ix, iy, iz)`:
  `0=(ix,iy,iz)`, `1=(ix+1,iy,iz)`, `2=(ix+1,iy,iz+1)`,
  `3=(ix,iy,iz+1)`, `4=(ix,iy+1,iz)`, `5=(ix+1,iy+1,iz)`,
  `6=(ix+1,iy+1,iz+1)`, `7=(ix,iy+1,iz+1)`.
- Every grid sample is evaluated before extraction. A non-finite `valueAt`
  result, a non-finite `gradientAt` component, or a thrown `valueAt`/`gradientAt`
  call is `ISO-E004`. A zero gradient is allowed; its normal is the zero vector.

### Triangulation

- Each cell is subdivided into six tetrahedra with corner index sets
  `{0,1,2,6}`, `{0,2,3,6}`, `{0,3,7,6}`, `{0,7,4,6}`, `{0,4,5,6}`,
  `{0,5,1,6}`. This fixed decomposition gives adjacent cells the same diagonal
  on every shared face.
- Within a tetrahedron, corners are considered in the order they are listed in
  its corner set. Let `inside` be the tetrahedron corners with
  `value > isoValue`, in that order, and `outside` the remaining corners, also
  in that order.
  - 0 or 4 inside corners produce nothing.
  - 1 inside `a` and outside `c0,c1,c2` produce one triangle in order
    `[a–c0, a–c1, a–c2]`.
  - 3 inside `a0,a1,a2` and outside `d` produce one triangle in order
    `[a0–d, a1–d, a2–d]`.
  - 2 inside `a,b` and outside `c,d` produce a quad in order
    `[a–c, b–c, b–d, a–d]`, emitted as triangles `[a–c, b–c, b–d]` and
    `[a–c, b–d, a–d]` (diagonal `a–c`→`b–d`).
- An edge intersection uses canonical endpoints (lower grid index first):
  `t = (isoValue − v0) / (v1 − v0)`, clamped to `[0, 1]`. If
  `|v1 − v0| ≤ 1e-12`, `t = 0.5`.
- Vertex identity: when `t ≤ 1e-12` the intersection is the lower-index grid
  sample; when `1 − t ≤ 1e-12` it is the upper-index grid sample; otherwise it
  is the canonical edge key `(min(i,j), max(i,j))` of the two grid sample
  indices `i,j` (this covers axis edges, face diagonals, and the body
  diagonal). Positions/normals are cached by identity, so shared vertices are
  bit-identical across tetrahedra and cells.
- A candidate triangle whose vertices do not have three distinct identities is
  skipped. Skipping such a triangle cannot remove a required interior edge: a
  repeated identity means the edge between them has zero length and is not a
  distinct interior edge, and the same collapse is reproduced by every cell
  sharing that sample.
- A vertex normal is determined by identity and cached: a grid sample uses
  `normalize(−gradient)` (zero when the gradient is zero or the normalized
  vector is non-finite or zero); an edge key linearly interpolates the two
  endpoint sample normals when both are non-zero and finite, then normalizes,
  using zero when either endpoint normal is zero/non-finite or the result is
  non-finite/zero. Zero normals are emitted as `(0, 0, 0)` and are finite.
- Every non-skipped triangle is oriented geometrically so that its normal points
  from the tetrahedron's solid side to its empty side. Let `insideCentroid` and
  `outsideCentroid` be the arithmetic means of the tetrahedron's inside and
  outside corner positions (using the same `value > isoValue` classification),
  and swap `v1`/`v2` (and `n1`/`n2`) when
  `dot(cross(v1−v0, v2−v0), outsideCentroid − insideCentroid) < 0`. A triangle
  whose cross product is exactly zero (coincident or collinear positions) has no
  orientation: it is emitted in its combinatorial order and is exempt from the
  opposite-direction requirement because it contributes no area. Every triangle
  with any non-zero cross product, however small, is oriented by this sign test,
  so uniformly rescaling a field does not change its winding. This rule
  uses no field call and does not consult stored normals, so adjacent
  tetrahedra traverse every shared edge in opposite directions. Orientation is
  therefore a property of the sampled field's sign classification alone, which
  keeps winding consistent even where interpolated vertex normals rotate
  sharply between grid samples.
- The zero-area clause is defensive rather than a production path. The 1-inside
  and 3-inside cases cannot produce three distinct collinear cut points: a line
  through three cut points and the shared inside/outside vertex would put all
  four tetrahedron corners in one plane, contradicting the non-degenerate
  subdivision. In the 2-inside case the two quad triangles are non-degenerate
  for every emitted default-primitive triangle; the watertight test asserts each
  emitted triangle has a strictly positive squared cross product in addition to
  the opposite-direction rule. A repeated vertex identity is always skipped.
- Output vertices are emitted triangle-by-triangle in cell/tetrahedron order and
  stored as `Float32Array`. A finite double that becomes non-finite when
  rounded to `Float32` is `ISO-E004`.
- An edge is a boundary edge only when both endpoint identities lie on the same
  grid boundary plane (one axis at index `0` or `resolution[axis]`). Every other
  edge must be shared by exactly two triangles with opposite direction.

### Worker boundary

The core functions are synchronous, pure, and free of module-level mutable
state. A host Web Worker adapter may reconstruct a field from a definition or a
serializable description, call `marchingCubes`, and transfer the two typed
arrays; it must not alter sample order or orientation.

## IR Mapping

`SceneDef.settings.isosurfaces` holds the definitions (`spec/0030`). The
evaluator emits `{ kind: 'isosurface', name, frame }` commands for defined
names (`spec/0040`, `EVAL-R009`). Geometry is called as
`buildGeometry(stream, { isosurfaces })`; each command resolves its definition,
extracts with `isoValue = 0`, and appends the frame-transformed triangles
(`spec/0050`, `GEO-R009`). Field construction and extraction never read the
scene or frame; they are pure functions of the definition and grid.

## Errors and Edge Cases

- Malformed definition shape, missing `function`, malformed IR expression,
  wrong arity, or an invalid `primitiveField` name → `ISO-E001`. Definition
  diagnostics carry the definition `source` when available.
- Unknown expression variable/function → `ISO-E002`.
- Invalid direct field input: non-finite or non-increasing bounds, non-integer
  or non-positive resolution, non-finite `isoValue`, or a malformed
  `ScalarField` object → `ISO-E003`. A `ScalarField` is malformed unless it has
  an object `bounds` with three finite `min`/`max` components per axis and
  `min[i] < max[i]`, a `resolution` of three integers `>= 1`, and function
  `valueAt`/`gradientAt`.
- Non-finite sample/gradient, a thrown `valueAt`/`gradientAt` call, or a value
  that overflows `Float32` → `ISO-E004`.
- Geometry validates only definitions referenced by an `isosurface` command;
  unreferenced definitions are ignored there and are validated only when passed
  to `definitionField`.
- Each function returns at most the first diagnostic (`diagnostics` length 0 or
  1); errors are values.
- An `isosurface` command whose name has no supplied definition → `ISO-E005`,
  surfaced by geometry as a `GeometryDiagnostic` with the command index.
- A well-formed field with no sign change produces an empty mesh, not an error.
- Functions return `IsoResult` values; they MUST NOT throw for user-supplied
  fields, expressions, or definitions.

## Acceptance Criteria

```gherkin
Given a sphere field sampled on a grid
When marching cubes runs twice in one runtime
Then both outputs are byte-identical

Given a sphere mesh not touching the grid boundary
When its interior edges are counted
Then every interior edge belongs to exactly two oppositely wound triangles

Given a hand-built IR expression using an unknown function
When expressionField runs
Then an ISO-E002 error is returned

Given `.mdg` source using an unknown function
When it is compiled
Then an EXPR-E002 diagnostic is returned before lowering

Given a direct field with zero resolution
When marching cubes runs
Then an ISO-E003 error is returned

Given a field that returns NaN at one grid sample
When marching cubes runs
Then an ISO-E004 error is returned
```

## Test Plan

| Requirement | Test |
| --- | --- |
| ISO-R001 | `test/conformance/isosurfaces/primitives.test.ts` — `[ISO-R001] implements the documented primitive values and inside signs`; `[ISO-R001] exposes documented default bounds and resolutions`; `[ISO-R001] rejects unknown primitive names` |
| ISO-R002 | `test/conformance/isosurfaces/expressions.test.ts` — `[ISO-R002] applies axis ranges in order with defaults`; `[ISO-R002] reports unknown identifiers as ISO-E002`; `[ISO-R002] reports malformed definitions as ISO-E001`; `[ISO-R002] reports invalid bounds and resolutions as ISO-E003`; `[ISO-R002] validates direct expression field options`; `[ISO-R002] uses first-error validation order`; `[ISO-R002] uses the last function property`; `[ISO-R002] validates AST structure before identifiers`; `[ISO-R002] accepts shared expression nodes`; `[ISO-R002] validates superseded function properties`; `[ISO-R002] applies expression field defaults`; `[ISO-R002] surfaces EXPR-E002 for an unknown function before lowering` (`test/conformance/api/isosurfaces.test.ts`) |
| ISO-R003 | `test/conformance/isosurfaces/marching-cubes.test.ts` — `[ISO-R003] repeats extraction byte-identically`; `[ISO-R003] preserves cell and triangle order`; `[ISO-R003] emits cells in ascending axis order`; `[ISO-R003] does not share mutable state between fields` |
| ISO-R004 | `test/conformance/isosurfaces/worker.test.ts` — `[ISO-R004] core is synchronous, pure, and adapter-free`; `[ISO-R004] returned field metadata cannot mutate core defaults` |
| ISO-R005 | `test/conformance/isosurfaces/gradients.test.ts` — `[ISO-R005] primitive gradients match finite differences`; `[ISO-R005] expression fields use central differences`; `[ISO-R005] normals are outward`; `[ISO-R005] a tiny non-zero gradient still produces a unit normal`; `[ISO-R005] zero gradients produce zero normals`; `[ISO-R005] reports a non-finite gradient as ISO-E004, not a zero normal` |
| ISO-R006 | `test/conformance/isosurfaces/marching-cubes.test.ts` — `[ISO-R006] primitive meshes are watertight with opposite edge directions`; `[ISO-R006] orientation is invariant under uniform rescaling`; `[ISO-R006] skips coincident-identity triangles`; `[ISO-R006] orients non-zero-area triangles from inside to outside`; `[ISO-R006] shares bit-identical vertices across cells`; `[ISO-R006] reports non-finite samples and Float32 overflow as ISO-E004`; `[ISO-R006] rejects malformed scalar fields as ISO-E003`; `[ISO-R006] reports thrown field evaluation as ISO-E004`; `[ISO-R006] emits no triangles without a sign change` |

## Parity Notes

- Legacy's six primitive classes use slightly different curves: its torus uses
  `√(x²+y²+z²)` and an unsquared minor radius; its round-cube is the negation
  used here; sphere/virus/gyroid default bounds and resolutions also differ.
  The canonical signed functions above are intentional divergences.
- Legacy uses the classic 256-case table, which can crack on ambiguous faces.
  v2 uses a fixed six-tetrahedron decomposition specifically to guarantee
  `ISO-R006` watertightness. Triangle order therefore differs from legacy.
- Legacy's gyroid has the same radial falloff at `r > 7.4`; v2 keeps it and
  documents its gradient so the default mesh is closed.
- Legacy computes normals with forward differences `h = 1e-5` for every
  primitive; v2 uses analytic primitive gradients and central differences for
  expression fields.
- Legacy applies the isosurface drawable through the turtle context; v2
  transforms the mesh by the emitted `isosurface` command frame in geometry.

## Open Questions

- Whether to add a maximum grid-cell budget or progressive sampling for UI
  responsiveness. Deferred: the core is synchronous and host policy owns limits.
- Whether to expose welded/indexed meshes for renderer efficiency. Deferred with
  ADR-0006.

## Changelog

- 2026-11-15 — Verified: closed the `ISO-R006` zero-area evidence question
  without weakening the requirement. The watertight primitive test now asserts
  every emitted triangle has a strictly positive squared cross product alongside
  the opposite-direction/edge-count checks, and the Triangulation section
  documents why distinct-identity zero-area triangles are defensive/unreachable
  for the fixed non-degenerate subdivision. `npm run check` passes (119 files /
  450 tests); all `ISO-R001`–`ISO-R006` have tagged evidence.
- 2026-11-15 — Verification hardening after conformance review: added tagged
  tests for non-finite gradients (`ISO-R005`), global inside-to-outside triangle
  orientation (`ISO-R006`), superseded-property and malformed-definition
  validation plus expression-field defaults (`ISO-R002`), and the `.mdg`
  unknown-function `EXPR-E002` acceptance path. Updated the Test Plan. Status
  remains `Implemented` pending a follow-up independent review.
- 2026-11-15 — Follow-up conformance review confirmed the new evidence. The
  only remaining evidence question is the `ISO-R006` zero-area/boundary clause:
  a distinct-identity zero-area triangle cannot arise from a valid tetrahedron
  (three distinct cut edges of a non-degenerate tetrahedron are not collinear;
  a vertex-on-plane intersection repeats an identity and is skipped), so the
  clause is currently vacuous rather than contradicted. Recorded here for the
  next verification pass instead of weakening the requirement.
- 2026-11-15 — Implemented: primitives, expression fields, deterministic
  extraction, geometry/API integration, and tagged tests. Independent
  verification pending.
- 2026-11-15 — Corrected the triangle-orientation algorithm. The previous
  normal-sum/outside-triangle-centroid rule could orient adjacent tetrahedra the
  same way, violating `ISO-R006` watertightness for `icosahedron`, `virus`, and
  `doubleGyroid`. Orientation now uses the tetrahedron's inside/outside corner
  centroids, independent of stored normals, and guarantees opposite edge
  directions. The per-triangle "geometric normal agrees with the sum of stored
  vertex normals" clause was removed from `ISO-R006`: with the analytic normals
  required by `ISO-R005` and the fixed default resolutions, those normals can
  rotate by more than 90° across one triangle on oscillatory fields, so normal
  agreement and watertightness are mutually unsatisfiable there. Under the
  required global orientation, 159/2976 `icosahedron` and 1536/13320
  `doubleGyroid` triangles have a stored-normal sum opposing their geometric
  normal; flipping those triangles individually would break opposite edge
  directions, while flipping the whole surface would invert the rest. Higher
  resolutions approach zero but the specified defaults do not. Outward sample
  normals, interpolated
  edge normals, finite values, vertex sharing, and watertight opposite
  directions remain required and tested. Also clarified that a non-finite
  gradient is `ISO-E004`, not a zero normal (`ISO-R005`), and that grid normals
  are zero only for an exactly zero gradient or a zero/non-finite normalised
  result. Discovered during independent conformance review.
- 2026-11-15 — Approved under ADR-0009 after two independent `spec-reviewer`
  rounds and self-review. Resolved the remaining blockers: canonical edge keys
  cover face/body diagonals; zero-area triangles are emitted with cached
  (possibly zero) finite normals and are exempt from normal agreement; a
  gradient-free outside-centroid fallback fixes winding and watertightness when
  the normal sum is zero; per-vertex normal agreement was restated as
  triangle-level winding agreement with the stored normal sum; first-error
  validation order, referenced-only definition validation, and the
  `ISO-E001`–`ISO-E005` boundaries are explicit; `expressionField` options and
  malformed `ScalarField` rules are testable; `ISO-R001` now owns unknown
  primitive names. Integration specs were aligned for exact isosurface-name
  invocations, inverse-transpose normals, lazy options validation, and
  `commandIndex` error reporting. Rationale: unblocks the last non-deferred
  engine feature with deterministic, testable behavior.
- 2026-11-15 — Addressed the first review: amended the integration specs
  (`0030`/`0040`/`0050`/`0100`) for emitted isosurface commands and geometry
  options; negated the torus/round-cube functions so `F>0` is inside; restored
  the gyroid radial falloff; made `gradientAt` required and defined
  thrown-field/degenerate handling; defined vertex identities, boundary edges,
  zero-area triangles, and normal agreement; clarified the `.mdg` `EXPR-E###`
  versus direct-IR `ISO-E###` boundary and determinism scope; renamed the
  primitive result and `isoValue` default in the interface.
- 2026-11-15 — Filled the draft: exact primitive formulas/bounds/resolutions and
  gradients; `IsosurfaceDef` axis/function resolution and defaults; whitelisted
  AST interpretation (not compiled `Function`); grid/cell/tetrahedron ordering,
  canonical edge cache, interpolation degeneracy, and outward winding; defined
  `IsoResult`, `ISO-E005`, geometry integration, and watertightness (`ISO-R006`);
  resolved the open questions (interpretation strategy, no core resolution cap).
- 2026-11-15 — Scoped `ISO-E003` to direct `ScalarField`/marching-cubes input;
  non-positive `.mdg`/`SceneDef` resolutions are `IR-E002` during lowering.
- 2026-11-15 — Created.
