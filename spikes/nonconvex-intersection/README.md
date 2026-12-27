# Non-convex intersection

Open [index.html](index.html) offline. Select **Fork** or **Cutter** to see
which fragments of that input survive. Gray fragments are discarded.
Rotate the two views together by dragging or using the arrow keys. Toggle
**Mesh edges** to inspect subdivision. The selector switches between
four precomputed cuts. Each result downloads as a static GLB.

The [default GLB](fork-cut.glb) contains two disconnected shells. Teal faces
come from [fork.mdg](fork.mdg) and orange faces from [bar.mdg](bar.mdg).
All clipping lives under `spikes/`. No change to production MDG or the API.

## A result we can check by hand

The 6 × 6 fork has a 2 × 4 notch and depth 2, giving volume 56. The bar
covers y = 3 through 5 and extends beyond the fork in X and Z. Neither
input has a vertex inside the other. The intersection consists of two
2 × 2 × 2 cubes with X intervals [0,2] and [4,6]. Its four closed seams
contain 38 segments split by the original face diagonals. The retained
mesh has 68 triangles. Both shells have positive volume 8, including after
conversion to Float32.

| Cut | Components | Volume | Triangles |
| --- | ---: | ---: | ---: |
| Across both arms | 2 | 16 | 68 |
| Oblique bar, y increases by 1.25 over depth 5 | 2 | 16 | 68 |
| Through base and notch, y in [1,3] | 1 | 20 | 76 |
| Two offset forks | 1 | 36 | 74 |
| Across base only, y in [0.5,1.5] | 1 | 12 | 68 |
| Outside the fork | 0 | 0 | 0 |
| Inside the empty notch | 0 | 0 | 0 |
| Entirely inside one arm | 1 | 2 | 12 |

The fourth example uses two concave inputs. The cutter is a second fork
offset by (0.5, 1, 0) and twice as deep. The overlapping widths are
5.5, 3.5 and 3 over Y intervals of length 1, 1 and 3. Multiplying the
overlap area by depth 2 gives the expected volume 36.

## Algorithm

1. Evaluate each source into a static [SPEC-1210 mesh](../../spec/1210-intermediate-geometry.md).
   Interpret the pre-Float32 positions as exact rational numbers. The fixtures
   use dyadic coordinates. Orient the input by following adjacent faces and
   choosing positive signed volume. A concave shell can straddle its own planes.
2. Check triangle bounding boxes. For each candidate, section both triangles
   against each other's planes. Intersect the two intervals on their common
   line and give both faces the same exact segment. Require closed seam loops.
3. Project each affected triangle, subdivide it with the existing
   [planar experiment](../face-subdivision/README.md) and independently
   audit the pieces. Lift the corners onto the original face plane.
4. Classify each fragment centroid against the opposite solid by ray parity.
   Retry deterministically if the ray meets an edge, vertex or coplanar
   plane. Keep inside fragments with their original material and corner
   provenance. This also handles containment with no crossing segments.
5. Check every transition between operands against the registered cuts.
   Find components through shared edges. Audit each separately for opposite
   edge use, Euler characteristic 2, nonzero areas and positive signed volume.
   Recheck after rounding, then interpolate attributes on the source
   triangles using the [earlier adapter](../mdg-intersection/adapter.mjs).

The tests check exact volumes, repeated runs, operand swaps, component
bounds and the default cut's surface ownership and outward normals. They
also re-index the emitted buffers and run the Khronos GLB validator on
every nonempty result.

## Limits

Inputs must each be a single static, closed, orientable shell with no
handles or self-intersections. The same genus-zero condition applies to
each result component. The checks do not prove absence of self-intersections.
This experiment targets transverse cuts. It rejects coplanar triangle
candidates with overlapping bounding boxes, even if the triangles are
disjoint. Point contacts, overlapping edges, branching seams and nested
cavity shells have no general policy. A ray has at most 64 candidate
directions. The planar triangulator and Float32 conversion can still
reject thin fragments. There is no tolerance-based repair.

Testing every triangle pair and casting rays against every opposite
triangle is expensive. A spatial index for both operations would be useful
before a full-resolution vase cut.

## Lathe vase trial

[lathe.mjs](lathe.mjs) optionally takes the gallery file as input. It selects
`VASE` in memory, excluding the display disc. At default parameters the
96 sweeps emit 20,736 triangles. Exact numeric indexing leaves 387 single-use
edges, 22 edges used more than twice and 22 triangles with repeated IDs.

For this model only, the trial identifies each vertex by meridian point and
ring number modulo 96. Each of the two axial endpoints has one identity
across all rings. Dropping the resulting 192 collapsed triangles gives
10,274 positions and 20,544 triangles. Maximum movement was 3.55 × 10⁻¹⁵
model units. This shell passed the topology and Float32 checks, with
volume about 0.65945933. Ray parity puts (0,1,0) in the empty interior
and (0,0.08,0) in the solid floor. This trial prepares the input only.
No general seam inference or vase Boolean is implemented.

## Reproduce

From the library root with dependencies and Playwright Chromium installed,

```sh
node --import tsx spikes/nonconvex-intersection/check.mjs
node --import tsx spikes/nonconvex-intersection/build.mjs
node spikes/nonconvex-intersection/browser.mjs
```

Optional read-only trial with a sibling playground checkout,

```sh
node --import tsx spikes/nonconvex-intersection/lathe.mjs ../modeler-playground/public/samples/experimental/lathe-vase.mdg
```
