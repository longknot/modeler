# geometry

Consumes the evaluator's resolved `vertex`/`segment` commands and emits plain
non-indexed typed buffers. Frame-stack execution belongs to the evaluator.

Spec: `spec/0050-geometry-drawables.md`. Skill: `geometry-drawables`.

Quaternion-based normals, deterministic ribbon winding and smoothstep `BLENDTO`.

## Surface displacement

[SPEC-1390](../../spec/1390-surface-displacement.md) opts in through
`GeometryOptions.heightMaps`. The builder collects complete VERTEX triples
with matching displacement settings or a single BALL. The displacement
pass shares geometric sites during refinement, then emits ordinary
non-indexed corners. Keep seam-specific weights separate and never emit
an analytic sphere over the displaced triangles. Intermediate solid
sources remain on the original geometry path.

## Internal geometry for analysis

[SPEC-1210](../../spec/1210-intermediate-geometry.md) adds an opt-in path
for evaluated command streams. From a module in this directory,

```ts
import { buildIntermediateGeometry } from './index.js';
import { expandGeometry } from './intermediate.js';

const result = buildIntermediateGeometry(stream, options);
if (result.ok) {
  const mesh = result.mesh;
  const boundary = mesh.edges.filter(edge => edge.corners.length === 1);
  const buffers = expandGeometry(mesh);
}
```

Triangle `i` occupies corners `3*i` through `3*i+2`. At corner `c`,
`mesh.positions[mesh.indices[c]]` is the pre-bone XYZ before final Float32
conversion. Indexing uses identical XYZ and bone slot. Normals, colors,
weights and sources still use `c`. Material IDs use `i`. Edge incidence
keeps every directed use, so a pair of uses alone does not prove a solid.

`mesh.sources[c].profile` records the local point, translation, normalized
quaternion and signed scale for a swept corner. These can reconstruct the
placement even when the transformed positions have lost exact planarity.
Other commands supply the source command index only. Ordinary builds omit
the topology and placement capture. This interface is private to the library.

## Solid fragments

[Solid helpers](solids/index.ts) implement [SPEC-1240](../../spec/1240-solid-fragments.md).
For one prepared, indexed solid, `planEdgeSplits` takes exact positions,
oriented faces and seam endpoints tagged by face index. Supply each
affected face with its ordered boundary points even if it has no cutting
segment. Use a separate plan per operand. The three-argument call reduces
accepted points. Only [the Boolean pipeline](solids/boolean.ts) supplies
already reduced events with the fourth argument `'canonical'`. Both paths
use the same checks and compare exact coordinates in X, Y, Z order,
stopping at the first difference.

After classification, `fragmentWinding` returns 0 to discard a fragment,
1 to retain it and −1 to reverse both winding and normals. See
[SPEC-1250](../../spec/1250-static-solid-booleans.md) for the full
Boolean pipeline. Both helpers are internal.

## Convex profile preparation

[`prepareConvexProfile(mesh)`](convex.ts) consumes a successful, unmodified
intermediate mesh. [SPEC-1220](../../spec/1220-convex-profile-planes.md)
covers a single closed convex shell of profile triangles in bone slot zero.
The result preserves vertex and face IDs, orients triangles and supplies
distinct outward integer planes. A point `[x,y,z,w]` lies inside the
half-space `[a,b,c,h]` when `a*x + b*y + c*z <= h*w`.

The support test uses exact rational placement and checks all positions
against every triangle plane. Inputs above four million vertex–triangle
pairs or outside the supported scope return `GEO-E008`. Only the
[standalone experiment](../../spikes/mdg-intersection/README.md) consumes
these planes for clipping.
