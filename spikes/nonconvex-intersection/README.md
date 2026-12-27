# Non-convex solid Booleans

## Nested shells and successive cuts

Open [Nested shells](nested.html) offline. Each stage shows a cutaway
and the central cross section. Switch on mesh edges to inspect how the
cut faces follow the cavities. The two GLB downloads at each stage
contain the intact result and its positive-Y half.

| Operation | Shells | Solids | Signed volumes | Total |
| --- | ---: | ---: | --- | ---: |
| [Subtract a sealed cavity](nested.html#hollow) | 2 | 1 | 216 − 64 | 152 |
| [Add an island](nested.html#island) | 3 | 2 | 216 − 64 + 8 | 160 |
| [Hollow the island](nested.html#nested) | 4 | 2 | 216 − 64 + 8 − 1 | 159 |

```js
const hollow = partition(outer, cutter).select('difference');
const island = partition(asOperand(hollow), core).select('union');
const final = partition(asOperand(island), bore).select('difference');
```

`asOperand` reuses the exact indexed positions and oriented faces of a
selection. It expands the attributes in that face order. Empty selections
also work as operands. In the last example the symmetry cut leaves two
separate solids with no enclosed cavities. A second perpendicular cut
through the half yields volume 159/4 on either side, retaining exact
coordinates from the first subdivision.

Each `parts` entry describes one connected boundary. `parent` is the
immediately enclosing shell index or `null`. `depth` counts enclosing
shells. Even depths enclose material and odd depths enclose voids.
Each `solids` entry groups an even-depth outer shell with its immediate
cavities and sums their signed volumes. A sealed cavity adds a boundary
without adding a through-hole to the exterior.

[Shell classification](shells.mjs) first excludes disjoint bounding boxes.
For overlapping boxes, a triangle BVH and exact separating axes reject
touching or crossing shells. A parity ray from one vertex on each
connected shell then determines containment in the other. For instance,
a box inside the empty notch of the fork lies inside the fork's bounds
but outside the material. The experiment checks shell pairs, so the cost
of the bounding-box pass grows quadratically with shell count.

The [nested tests](nested-check.mjs) also subtract a double frame inside
a closed block, then place another cavity in a through-hole of the first.
Despite the nested bounding boxes, both cavities share the same parent.
The volume is 308 − 80 − 1/8 = 1823/8. Reversing all the faces of a
computed result must fail the audit. Input preparation can orient an
unordered collection of shells before performing an operation.

## Vase operations

Open the [drilled vase](vase.html#difference) offline. Compare the
[intersection](vase.html#cylinder) and [union](vase.html#union) from the
same cylinder through both walls. The detail pane shows the near bore,
one plug or the exposed surfaces of the cylinder. The bar is solid.

| Operation | Result | Triangles | Genus by shell | Volume |
| --- | --- | ---: | --- | ---: |
| [Intersection](cylinder.glb) | Two plugs | 996 | 0, 0 | 0.017595 |
| [Difference](difference.glb) | Drilled vase | 21,028 | 2 | 0.641865 |
| [Union](union.glb) | Vase with transverse bar | 21,120 | 1 | 1.078622 |

All three results share four seam loops and 370 seam edges. Volumes in
the table are rounded. The generator checks both volume identities with
exact fractions before writing the exports.

```js
const pieces = partition(vase, cylinder);
const plugs = pieces.select('intersect');
const drilled = pieces.select('difference');
const combined = pieces.select('union');
```

`partition` computes triangle intersections, subdivides both operands
and classifies each fragment once. Selection keeps inside fragments for
intersection, outside fragments for union, or A outside B and B inside
A for difference. Reverse both winding and normals on the retained walls
of B for difference. Each selection runs a fresh topology audit.
`intersect(a, b)` remains available for a single intersection.

## Other examples

Open [a block beside a frame](index.html#mixed) or [a double frame](index.html#double)
to compare solid topology. **Genus by solid** counts through-holes in each
connected shell, ordered by minimum X in model coordinates.

Open the [horizontal cut](vase.html#horizontal) offline. Use the selector
to inspect the six intersections, difference and union. Drag the result or use the arrow keys to
rotate it. **Mesh edges** reveals the triangles on both views. The viewer
reads each embedded GLB and downloads the same bytes. Teal faces come
from the first operand and orange faces from the second.

Open [the fork examples](index.html) offline. Select **Fork** or **Cutter** to see
which fragments of that input survive. Gray fragments are discarded.
Rotate the two views together by dragging or using the arrow keys. Toggle
**Mesh edges** to inspect subdivision. The selector switches between
eight precomputed cuts. Each result downloads as a static GLB.

The [default GLB](fork-cut.glb) contains two disconnected shells. Teal faces
come from [fork.mdg](fork.mdg) and orange faces from [bar.mdg](bar.mdg).
The experimental pipeline uses the library’s private [SPEC-1240
helpers](../../src/geometry/solids/index.ts) for shared edge splits and
fragment selection. The complete solid operations remain in `spikes/`.
MDG syntax and the public API are unchanged.

## Automatic genus detection

The caller supplies two operands to `intersect(a, b)`. The spike reports
`genus` and `euler` per shell in `parts` and directly on single-shell
operands. An empty intersection returns no parts. The number of seam loops alone cannot
determine genus.

1. Group triangles through shared edges. A vertex shared only at a point
   between groups is rejected.
2. Require two opposite traversals of every edge. At each vertex, the
   oriented incident triangles must form exactly one circular fan. Walk
   the neighboring vertices to confirm the shell is connected.
3. Count only the vertices V, undirected edges E and triangles F used by
   this component. Compute χ = V − E + F and g = (2 − χ) / 2. Reject a
   negative or fractional genus. Continue to require nonzero face areas
   and the sign required by nesting depth. Only source preparation can
   reorient faces. A wrong sign in an operation result fails the audit.
4. Recompute the genus after Float32 conversion and check it against the
   exact result. The viewer build also reads the exported GLBs, reunites
   coincident position records split by attributes, then recomputes
   components and genus for display.

[The window cutter](windows.mdg) has two square openings. Each removes
one unit of area through a depth of two in the fork. Move one opening
into the gap to leave the left arm intact. Lower the entire cutter to
keep the fork's connecting base instead.

| Result | Euler characteristic by solid | Genus by solid | Exact volume by solid |
| --- | --- | --- | --- |
| [Block and frame](mixed.glb) | 2, 0 | 0, 1 | 8, 6 |
| [Separate frames](frames.glb) | 0, 0 | 1, 1 | 6, 6 |
| [Double frame](double.glb) | −2 | 2 | 16 |

The two separate frames have total χ = 0. Applying the formula once
to the whole mesh would incorrectly report a single genus-one shell.
The tests also reject a pinched surface with χ = 0 and a mismatched
genus during buffer validation.

## Cuts of the gallery vase

| Result | Components | Seam loops | Seam edges | Triangles |
| --- | ---: | ---: | ---: | ---: |
| [Vertical](vase-cut.glb) | 1 | 1 | 536 | 13,018 |
| [Horizontal, below](horizontal.glb) | 1 | 2 | 384 | 9,984 |
| [Horizontal, above](upper.glb) | 1 | 2 | 384 | 12,096 |
| [Oblique neck cut](oblique.glb) | 1 | 2 | 402 | 15,042 |
| [Cylinder through both walls](cylinder.glb) | 2 | 4 | 370 | 996 |
| [Crossed vases](crossed.glb) | 1 | 3 | 394 | 1,260 |

[The horizontal slab](horizontal.mdg) ends at y = 1. Its triangulation
diagonal stays clear of the entire section. The two nested seam loops
therefore lie inside one cutter triangle. The existing planar subdivision
assembles the rings. Parity classification keeps the annulus and discards
the center. [The ring checks](annulus.mjs) require the correct plane,
outward orientation, exactly the registered seam edges along the boundary,
and an unobstructed center. The [oblique slab](oblique.mdg) repeats this
test at y = 13/8 + x/4.

The two horizontal pieces share identical seam coordinates. Their volumes
(about 0.39211119 and 0.26734814) sum **exactly** to the input volume in
rational arithmetic. Both cut faces have a hole. Only the upper piece
has a through-hole, because the floor closes the lower piece. That makes
the Euler characteristic 0 for the upper shell and 2 for the lower.
The upper test checks that the inferred genus is 1. The lower piece
has genus 0 despite having the same two seam loops.

The [24-sided cylinder](cylinder.mdg) crosses both walls and yields a
plug from each. This is solid intersection, so the two plugs are the
retained material. For the crossed pair, rotate the second full vase 90°
around X, then translate by (99, 60, −63)/64 in world coordinates. This
exercises two non-convex inputs, including their interior walls. The
rotation and translation preserve the second operand's exact volume.
Of 422,055,936 possible triangle pairs, 1,754 reach section tests. The
BVH reduces 876,489,216 potential ray–triangle pairs to 143,364 tests.
Both of these counts refer to the crossed pair at 96 steps per vase.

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
| Block and frame | 2 | 14 | 112 |
| Separate frames | 2 | 12 | 156 |
| Double frame | 1 | 16 | 172 |
| [Aligned double frame](index.html#aligned) | 1 | 16 | 156 |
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
   selecting the correct sign for each nesting depth. A concave shell
   can straddle its own planes.
2. Check triangle bounding boxes. For each candidate, section both triangles
   against each other's planes. Intersect the two intervals on their common
   line and give both faces the same exact segment. Require closed seam loops.
3. Register exact seam endpoints by source edge within each operand.
   Pass them to both adjacent faces, including faces that have no cutting
   segment of their own. Project each affected triangle, subdivide it with the existing
   [planar experiment](../face-subdivision/README.md) and lift the corners
   onto the original face plane. Check triangle orientation after rounding,
   try alternate diagonals within each cell and audit the planar pieces.
4. Classify each fragment centroid against the opposite solid by ray parity.
   Retry deterministically if the ray meets an edge, vertex or coplanar
   plane. Select fragments according to the requested operation and
   preserve source materials and corner provenance.
5. Check every transition between operands against the registered cuts.
   Find components through shared edges. Audit each separately for opposite
   edge use, vertex links, nonzero areas and signed volume. Infer genus.
   Recheck after rounding, then interpolate attributes on the source
   triangles using the [earlier adapter](../mdg-intersection/adapter.mjs).

The tests check exact volumes, repeated runs, operand swaps, component
bounds and the default cut's surface ownership and outward normals. They
also re-index the emitted buffers and run the Khronos GLB validator on
every nonempty result.

## Limits

The separate [coplanar experiment](../coplanar/README.md) handles shared
faces using planar subdivision and two-sided occupancy.

Source operands must consist of static, closed, orientable shells.
Different shells in one operand may nest and must have disjoint boundaries.
The checks do not prove absence of self-intersections within one shell.
There is no preset genus limit. The fixtures exercise genera 0, 1 and 2.

The two openings in `windows.mdg` retain the original ±1/8 Y offsets.
Before [SPEC-1230](../../spec/1230-compound-cap-boundaries.md), aligning
both openings gave the correct area of 16 per cap but left eight single-use
edges. The library now retains all 12 wall edges per cap in that case
and emits 52 triangles. The spike still rejects open input meshes and
does no operand repair.

With both Y offsets removed, the cutter passes input validation at genus 2
and volume 80. The `mixed` and `frames` placements also pass intersection.
The [aligned double frame](index.html#aligned) at Y = 1 previously had
four T-junctions where the seam met a fork triangle at a single point.
Sharing split points closes all four. Intersection gives volume 16,
union gives 120 and subtraction leaves five solids totalling 40.

This experiment targets transverse cuts. It rejects coplanar triangle
candidates with overlapping bounding boxes, even if the triangles are
disjoint. Point contacts, overlapping edges and branching seams between
operands have no general policy. A ray has at most 64 candidate
directions. The planar triangulator and Float32 conversion can still
reject thin fragments. There is no tolerance-based repair.

## Spatial index

[spatial.mjs](spatial.mjs) uses the path tracer's BVH builder to group
triangles. It reads the packed leaf indices and subtree end offsets,
then rebuilds all bounds from exact homogeneous points, bottom up.
Float32 rounding may change the grouping. Only exact comparisons can
discard candidates. A joint walk of both trees finds overlapping triangle
boxes. Each parity ray walks the opposite tree using closed slabs and
a nonnegative ray parameter. Sorting candidate IDs preserves input order.
The temporary intersection of a ray with a plane only needs a positive
denominator for the orientation tests. Skipping fraction reduction here
also speeds up the exhaustive reference. Stored seam vertices still use
canonical coordinates.

All twelve small cases compare the entire result with `indexed: false`.
The checks also cover 243 point classifications, negative and tangent rays,
and separate bounds whose endpoints coincide when rounded to Float32.

| Work | Fork and bar | Lathe vase and slab |
| --- | ---: | ---: |
| Possible triangle pairs | 336 | 246,528 |
| Node pairs tested | 55 | 39,931 |
| Cutter triangles tested against a leaf | 72 | 59,328 |
| Individual box pairs tested | 84 | 1,628 |
| Triangle pairs reaching section tests | 64 | 1,072 |
| Potential ray–triangle pairs | 3,880 | 22,529,088 |
| Ray–triangle tests performed | 287 | 29,373 |

Potential ray work counts every opposite triangle for each ray, including
retries. An exhaustive ray can stop early on an ambiguous hit. The long
slab overlaps many boxes. A leaf containing several faces of a slab can
cover the entire vase. Testing each cutter triangle against the opposite
leaf before expanding pairs cuts the oblique case from 246,528 individual
box tests to 21,768, with 98,304 triangle-to-leaf tests. Closed-box
comparisons retain tangencies throughout.

### Planar validation

The [audit index](../face-subdivision/audit-index.mjs) sorts exact rational
coordinates along each axis and assigns equal coordinates the same rank.
This lets the existing contour index reject disjoint edge boxes using
integers. A second query visits only points in each closed edge or triangle
box for T-junction and overlap checks. All final predicates are exact.
Constraint coverage and exact area checks remain independent. Single cuts
and meshes with more than 8,192 segments keep exhaustive checks. Dense
overlapping boxes can still take quadratic work.

On some curved cuts, Earcut selects a diagonal that creates a triangle
whose orientation becomes invalid in Float32. [diagonals.mjs](diagonals.mjs)
tries the other diagonal of a pair of triangles in the same planar cell.
It accepts the swap only if both triangles face forward in exact and
rounded coordinates. No vertex or constrained edge moves. The planar
and final buffer checks still run. Local swaps cannot repair every possible
degeneracy.

## Lathe vase trial

[lathe.mjs](lathe.mjs) takes the gallery file as input. It selects
`VASE` in memory, excluding the display disc. At default parameters the
96 sweeps emit 20,736 triangles. Exact numeric indexing leaves 387 single-use
edges, 22 edges used more than twice and 22 triangles with repeated IDs.

[closedLathe](sweep.mjs) explicitly assumes a static sweep about Y with
one open meridian running between two poles. The first frame starts at
(radius, 0, 0) in the identity orientation. It identifies vertices by
meridian point and command endpoint modulo the number of sweep steps.
The two axial endpoints each have one identity across all rings. A
16-step straight cup with a different radius independently checks this
construction against analytic polygonal volumes. An incomplete sweep
is rejected. The helper accepts this family of sweeps with no material
table. The gallery experiment assigns materials after preparing the mesh.

For the vase, dropping the 192 collapsed triangles gives
10,274 positions and 20,544 triangles. Maximum movement was 3.55 × 10⁻¹⁵
model units. This shell passed the topology and Float32 checks, with
volume about 0.65945933. Ray parity puts (0,1,0) in the empty interior
and (0,0.08,0) in the solid floor. General seam inference remains open.

The [slab](vase-cutter.mdg) ends at z = 15/128, slightly in front of the
axis to avoid the poles. Its front diagonal stays clear of the section.
The cut produces **one closed shell** with 13,018 triangles, a single loop
of 536 segments and volume 0.38196409. Float32 conversion changes the
volume by about 2.68 × 10⁻⁸ relative. The script reindexes the emitted
buffers and checks both materials and the GLB with the Khronos validator.

The original vertical `--verify` run matched exact geometry, fragment classifications,
source faces and the 363,276 GLB bytes. Intersection alone took 13.1 s
indexed and 178.0 s exhaustive on one Node 24 run. These figures exclude
preparing the input and exporting the result. They illustrate this cut
under local load and are not a benchmark for other scenes.

The cap exposed two issues with larger cuts.

- Earcut can lose almost collinear points where the cut crosses original
  quad diagonals. If both ordinary attempts fail, retry with those
  intermediate corners deferred. Restore the original IDs by splitting
  boundary triangles, then check exact orientations, area and edge use.
  No point moves during this step.
- Summing hundreds of fractions with different denominators produces
  very large integers. [addFraction](../face-subdivision/sum.mjs)
  uses the reduced running sum to limit the final common divisor check
  to the incoming denominator. Areas and volumes remain rational.

## Reproduce

From the library root with dependencies and Playwright Chromium installed,

```sh
node --import tsx spikes/face-subdivision/check.mjs
node --import tsx spikes/nonconvex-intersection/check.mjs
node --import tsx spikes/nonconvex-intersection/sweep-check.mjs
node --import tsx spikes/nonconvex-intersection/nested-check.mjs
node --import tsx spikes/nonconvex-intersection/build.mjs
node spikes/nonconvex-intersection/browser.mjs
```

The viewer build reads the checked-in GLBs. To regenerate all of them
from a sibling playground checkout, run the following before `build.mjs`.
`--cylinder` alone regenerates the three cylinder operations.
`--verify-audit` repeats each selection with exhaustive planar validation
and compares exact volume, vertices, faces, seams, classifications,
provenance and GLB bytes. Both passes use the triangle BVH. `--verify`
also disables the BVH for the reference run and is much slower, especially
for two vases. Use `--horizontal` in place of `--all` for just the two
halves. Omitting the case flags gives the original vertical cut.

```sh
node --import tsx spikes/nonconvex-intersection/lathe.mjs ../modeler-playground/public/samples/experimental/lathe-vase.mdg --all --verify-audit
```
