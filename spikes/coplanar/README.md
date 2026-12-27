# Coplanar faces and contacts in solid Booleans

[Open the offline viewer](index.html). The left pane renders the downloadable
GLB. Drag or use arrow keys to rotate it. For coplanar examples the right
pane shows one input plane after subdivision. Gray triangles belong to
both operands. The area readout measures that plane alone.

For [point contact](index.html#point), [edge contact](index.html#edge)
and [a cut with a separate contact](index.html#mixed), the right pane
shows both inputs with the contact marked in pink. In the fork example,
try switching between A − B and union. The wedge cuts one arm and just
touches the other. The difference leaves the second arm intact. A union
would put four faces along the highlighted edge. The viewer distinguishes
an empty solid (volume zero) from a rejected result (no volume reported).

Start with **Blind bore** and switch to **Through bore**. Both tools start
flush with the plate. Subtraction removes the top patch in both cases.
The second tool ends flush with the bottom and leaves an open passage.
Then try **Shared face** with union. The shared patch disappears even
though the rest of each box remains.

[Stepped counterbore](index.html#counterbore) starts with the through
bore on the right. A second 24-sided tool widens only the upper part of
the hole. Compare the floor of the recess with the smaller lower opening.
The [GLB](counterbore.glb) is the subtraction result.

The result pane and downloads use the private
[SPEC-1250 implementation](../../src/geometry/solids/index.ts).
The planar diagrams and contact markers come from the independent
experiment described below. The builder checks their agreement on
volumes and rejected contacts. XOR remains experimental. The public
API, ordinary builds and MDG grammar are unchanged.

## Research results

### Branching seams

[Two roofs](precision.mjs) share the same base. One has a flat top at
height 2. The other alternates between heights 1 and 3 around a central
vertex at height 2. Four seam edges meet at the center. The union and
intersection are closed surfaces of genus zero with volumes 26/3 and
22/3. Subtraction leaves two lobes pinched together at the center.

The decisive check is whether the incident triangles form a single fan
around each vertex, with two opposite uses of each edge. Counting two
seam edges at every vertex rejected both valid roofs. The experimental
viewer counts independent cycles using E − V + C on the seam graph.
The library validates the selected surface directly.

### Rounding after the final cut

Some projected points in the counterbore differ by about 3 × 10⁻¹⁷.
A bounded exact ear selection retry in the experiment resolves the
binary64 triangulation failure. The original strict buffer check then
reports coincident Float32 positions. Simply dropping small triangles
can open holes or join shells across a gap.

The library keeps exact coordinates through the chain. For Float32
conversion it can contract an edge whose endpoints become identical
if its two incident triangles supply exactly the common neighbours.
It then checks the surviving orientations, contacts, shell depths and
genus. Equal coordinates on unrelated shells are rejected. Each emitted
corner gets its attributes from the original source triangle. See
[the diagonal retry](#float32-diagonal-retry) for cuts that fail the first
audit.

| Second operation | Exact library triangles | Emitted triangles | Genus |
| --- | ---: | ---: | ---: |
| Difference | 380 | 376 | 1 |
| Intersection | 416 | 408 | 1 |
| Union | 432 | 424 | 0 |

### Library integration

Use `prepareSolid` on an unmodified static `IntermediateGeometry`.
Pass the two successful values to `combineSolids(op, a, b)`. Feed a
successful exact result into another operation or call `solidBuffers`
once for rendering or export. [library.mjs](library.mjs) demonstrates
this sequence. GEO-E010 describes an unsupported input or operation.
GEO-E011 describes an unsafe conversion and leaves the exact solid intact.

The library uses the nonparallel walls adjacent to a shared patch to
locate its boundary. Inside each triangle it completes the graph of
required segments with visible diagonals. It preserves isolated hits
and avoids overlaying every internal diagonal from the other mesh.
The original experiment below builds a full overlay for comparison.

Keep inputs and results within 4,096 triangles and subdivisions within
128 points per source triangle. The [CPU face index](../../src/geometry/solids/spatial.ts)
prunes disjoint boxes. Dense overlap can still produce a quadratic
number of pairs, and completing a face can take cubic time in the
local point count. See [measurements](#indexed-queries-and-deferred-reduction).

## One selection rule

Use the oriented face normal to name two sides. Material in the source
solid lies on the minus side. Each side has two occupancy bits, one each
for A and B. Evaluate the requested Boolean on both sides. A transition
from filled to empty keeps the winding, empty to filled reverses it, and
equal answers discard the face.

For a fragment oriented by A, the [classifier](occupancy.mjs) gives these
results. A plus sign keeps the fragment. A dash discards it.

| Location | Minus | Plus | Intersection | Union | A − B | XOR |
| --- | --- | --- | --- | --- | --- | --- |
| Outside B | A | empty | — | + | + | + |
| Inside B | A and B | B | + | — | — | reverse |
| Shared, aligned normals | A and B | empty | + | + | — | — |
| Shared, opposite normals | A | B | — | — | + | + |

For a face belonging only to B, exchange the occupancy bits before
evaluating the operation. This reverses an interior B wall for A − B.
No offset distance or perturbation of a coincident surface is needed.

## Point and edge contacts

The experiment returns regularized solids with closed manifold boundaries.
A face, line or point by itself encloses no volume. A possible alternative
would keep touching components as separate objects. That would require a
different output contract for shell separation and further cuts.

| Configuration | Intersection | Union | A − B | XOR |
| --- | --- | --- | --- | --- |
| External point or edge contact only | Empty | Reject | A | Reject |
| B inside A, tangent at point or edge | B | A | Reject | Reject |
| A inside B, tangent at point or edge | A | B | Empty | Reject |
| Boxes on opposite sides of a shared face | Empty | Joined solid | A | Joined solid |
| Wedge cutting one fork arm, touching the other | 10/3 | Reject | 158/3 | Reject |

The table assumes each operand is a single solid and there are no other
intersections beyond those described. For the wedge, the common region
has trapezoidal area 5/3 and height 2. The fork starts with volume 56.
The tool removes exactly 10/3. The second arm contributes no seam.

[Contact classification](contacts.mjs) works before triangle subdivision.
The operation decides whether a contact is acceptable.

1. For coplanar triangles an exact separating-edge test identifies
   positive-area overlaps. Only those need a shared planar graph. For
   other planes retain both isolated points and nonzero intervals. Merge
   repeated intervals by their exact endpoints. Exclude segment endpoints
   and points covered by shared patches from the isolated point set.
2. For each open segment away from shared patches, look along the line.
   Each input contributes two rays in this cross-section. The oriented
   face normals tell us where we enter and leave material. Sort the four
   rays by cross products and walk the two occupancy bits around the line.
   Four distinct masks mean a crossing, including a cut along an existing
   mesh edge. A repeated mask means tangency. Only crossings subdivide
   the source triangles here. Shared patches use the planar path below.
3. Count changes of the selected Boolean around the line. Zero leaves
   no wall, two leave an ordinary boundary, and four give a non-manifold
   edge. This also explains why XOR fails at an ordinary transverse cut.
4. An isolated point is invalid if both inputs contribute surviving
   surfaces there. Their neighborhoods meet only at that point. Testing
   the selected triangles includes a tip touching the middle of a face
   even when the mesh indices have no vertex in common.
5. If a contact passes through the usual centroid, try positive homogeneous
   combinations with weights (1, k, k²). Each contact line blocks at most
   two choices and each point blocks one. This changes only the interior
   sample. It never shifts a surface or closes a small gap.

## Subdivision

1. [Collect candidate pairs](boolean.mjs) using the existing triangle BVH.
   Group equal reduced plane equations up to sign. Keep the original
   normals. Other pairs still contribute ordinary intersection segments.
2. [Project each group](plane.mjs) into one rational planar graph. Insert
   all source edges, including internal diagonals, and transverse cuts.
   Register new points on source edges with both incident triangles.
   Rebuild a graph if it received extra points from another face.
3. Walk bounded cells and triangulate with the existing Earcut path.
   A triangle interior sample identifies which source faces cover each
   cell. Ignore uncovered gaps. Check every fragment vertex against its
   owners and account for each original triangle's exact projected area.
4. Emit each shared cell once. A supplies the material and corner
   attributes when both qualify. For a single owner, use the existing
   parity test against the other solid. Cache the two occupancy masks.
5. Select fragments per operation. Check every seam between surviving A
   and B triangles against a registered transverse segment or the rim of
   a shared cell. Require even seam degree and audit the resulting shells.
   The original transverse path still checks its complete set of cuts.

## Evidence

A is a 4 × 4 × 2 plate. V is the volume of the 24-sided tool, with radius
0.875 and depth 1.25 or 2. Values below are volumes.

| Input B | Intersection | Union | A − B |
| --- | ---: | ---: | ---: |
| Identical box | 32 | 32 | 0 |
| Same box, opposite cap diagonals | 32 | 32 | 0 |
| Adjacent box | 0 | 64 | 32 |
| Smaller attached box | 0 | 38 | 32 |
| Overlap at equal heights | 15 | 49 | 17 |
| Blind or through tool | V | 32 | 32 − V |

`check.mjs` compares indexed and exhaustive results, operand swaps, an
exact shear into oblique planes, repeated selection, normals, topology
and GLB validation. It also checks 115 integer box placements, identical
cubes, a small gap, nested shells and agreement with an ordinary fork cut.

A chained test drills an octagonal hole of radius 7/8 and then widens
only the upper 5/4 units to radius 9/8. The aligned profiles have area
3r². The annular material removed by the second cut has volume 15/8.
The result has volume 817/32, two seam loops and one through-hole.
Reapplying the original drill leaves the bored plate unchanged in volume.

```sh
node --import tsx spikes/coplanar/check.mjs
node --import tsx spikes/coplanar/contact-check.mjs
node --import tsx spikes/coplanar/precision.mjs
node --import tsx spikes/coplanar/library-check.mjs spikes/coplanar/counterbore.glb
node --import tsx spikes/coplanar/volume-check.mjs
node --import tsx spikes/coplanar/build.mjs
node spikes/coplanar/browser.mjs
```

`contact-check.mjs` adds 52 edge and eight corner placements in both
orders. It checks internal tangencies, contacts on centroids, oblique
planes, a re-entrant corner, both sides of a cavity wall, a crossing
along an existing edge, a small gap and a slight overlap. Two mixed
fork cuts exercise a separate tangent point or edge. The wedge results
also pass GLB validation.

`library-check.mjs` verifies eight fork examples, a separate cut with a
tangent edge, the seven shared-plane examples, the counterbore and 245
box placements. It runs Khronos GLB validation on the nonempty fork,
wedge, shared-plane and counterbore exports.

`volume-check.mjs` times three runs of the stepped cut and two differences
of native BALL meshes. It reports construction and first exact volume read
separately. Each reduced result must match a sequential global-origin
sum using the earlier spike accumulator. Each case must also pass Float32
conversion on its first run. Timing excludes that conversion.

### Hybrid fraction addition and CPU profile

Local Node 24.24.0 medians in milliseconds for the three runs above,
comparing `a5b1109` with GEO-R108. The counterbore includes preparation
and both cuts. The ball cases time subtraction on prepared operands.
Construction excludes the first volume read. Repeated reads use the cache.

| Case | Build before | Build after | Exact read before | Exact read after |
| --- | ---: | ---: | ---: | ---: |
| Counterbore | 403 | 416 | 25 | 15 |
| BALL against BALL {x .5} | 869 | 876 | 119 | 54 |
| BALL against BALL {x .47 y .11 rz 17} | 934 | 941 | 416 | 119 |

A separate V8 CPU profile used a 500 µs sampling interval, one warm-up,
then three operations followed by three first reads on the fresh results.
The table groups construction samples by the outermost named stage,
including its callees. It omits setup and other smaller costs. Inlining
can move samples to the caller, so use the percentages as estimates.

| Construction stage | Translated balls | Rotated balls |
| --- | ---: | ---: |
| Validate output face pairs (`checkPair`) | 29.7% | 35.0% |
| Classify fragments (`winding`) | 29.6% | 23.8% |
| Intersect input faces (`meet` outside validation) | 21.1% | 20.0% |
| Subdivide faces | 6.1% | 8.6% |
| Estimate shell volume | 0.4% | 0.5% |

GCD itself accounted for 25.0% and 27.7% of construction samples,
mostly reducing intersection coordinates inside the first and third
rows. These percentages overlap the stage totals. GCD took 84.9% and
91.8% of the separate first-read profiles. On the counterbore, face-pair
validation was the largest measured construction stage at 44.3%.

Before indexing, both ball cases scanned 921,600 input triangle pairs. Only 2,986 and 2,063
pairs respectively survive the existing inclusive bounding-box test.
Output validation likewise visits 813,450 and 857,395 pairs, with
11,198 and 11,527 overlapping bounds.

### Indexed queries and deferred reduction

The renderer BVHs assume Float32 input, with GPU packing or draw ranges.
The earlier experiment refitted a GPU partition. Library solids can lie
outside Float32 range and already have binary64 bounds, so GEO-R109
builds a CPU tree directly over these boxes. Each query orders its
candidates by original face index. Only strict separation can discard a
pair. The same index serves singleton point queries and positive parity
rays. Preparation and Float32 conversion use the same boundary audit.

GEO-R110 keeps temporary crossings in positive-weight homogeneous
coordinates. Comparing two intervals only needs cross multiplication.
A retained endpoint is reduced before it is used as a key or sent to
either operand. This also removes GCD work from boundary contact checks.

Construction medians in milliseconds from three local runs per column
of `node --import tsx spikes/coplanar/volume-check.mjs` on Node 24.24.0.
The fixtures and timing boundaries match the previous table.

| Case | Baseline `295236c` | Index only | Index and deferred reduction |
| --- | ---: | ---: | ---: |
| Counterbore | 394 | 430 | 360 |
| Translated balls | 858 | 636 | 422 |
| Rotated balls | 946 | 694 | 475 |

The smaller counterbore showed no clear indexing benefit. The two
larger cases took about half the previous time with both changes.
Across 49 operations the revised results matched `295236c` including
vertices, faces, source data, volumes, buffers and diagnostics. At that
revision both ball differences failed Float32 expansion with GEO-E011.

The follow-up V8 construction profile used the same sampling procedure.
Approximate shares include callees. The GCD row cuts across stages.

| Stage | Translated balls | Rotated balls | Counterbore |
| --- | ---: | ---: | ---: |
| Boundary face validation | 27.5% | 33.4% | 40.4% |
| Fragment classification | 28.6% | 19.9% | 17.7% |
| Subdivision | 12.0% | 16.4% | 18.2% |
| GCD self time, index alone | 33.9% | 35.9% | 19.9% |
| GCD self time, both changes | 4.1% | 5.9% | 3.2% |

Optional first exact volume reads remain separate. GCD still dominates
those reads. The next construction experiments should focus on
face validation and classification while preserving exact contact rules.

### Float32 diagonal retry

Both BALL differences are valid in exact coordinates. Rounding reverses
some narrow triangles along the cut. In the rotated case, repairing only
the reversals leaves forward-facing slivers crossing the nearby surface.
The corresponding intersections exposed the opposite problem. Slivers
retaining just 6–8% of their projected area also crossed the surface.

| Second BALL | Operation | Exact triangles | Emitted triangles |
| --- | --- | ---: | ---: |
| `x .5` | Difference | 1,276 | 1,236 |
| `x .47 y .11 rz 17` | Difference | 1,310 | 1,310 |
| `x .5` | Intersection | 940 | 900 |
| `x .47 y .11 rz 17` | Intersection | 1,014 | 1,014 |

The existing edge contractions account for the 40 fewer triangles in
each translated case. Twenty pairs of vertices coincide at Float32
precision. The diagonal changes preserve all surviving positions and
face counts.

After a failed audit, GEO-R111 permits one pass over the surviving faces.
The two differences had 14 and 13 reversed triangles respectively. The
retry considers reversals, collapses and any triangle whose projected
area falls to half its original value or less, or doubles or more.
The new diagonal must lie inside a strictly convex pair on one source
triangle.
Both new triangles must pass the same stability test. The complete
rounded mesh must pass the original checks again. A repair that would
cross a source boundary still fails with GEO-E011.

GEO-R112 preserves the exact coordinates used to interpolate attributes.
The three barycentric subareas now share the cut point as their anchor
so their homogeneous denominators scale equally. A linear color ramp
at x = 0.5 on a slab spanning −1 to 1 now yields 0.75 instead of 0.60.
For both placements, intersection, union and both orders of subtraction
passed Khronos GLB validation, with unit normals pointing out of the
remaining solid. The counterbore GLB was unchanged.

## Limits of the original experiment

- The viewer offers three operations. XOR passes six of the original
  seven examples. Overlapping boxes leave pieces meeting along edges.
  The spike rejects these before mesh assembly. General junctions where
  multiple cut loops meet a shared patch still rely on the planar graph
  and shell audits. A touching loop can still fail during subdivision.
- The planar graph accepts up to 8,192 input segments. Event and ownership
  checks scan source triangles on each plane. Dense tessellations may
  require a planar index.
- Contact checks assume valid, oriented triangle meshes. Testing isolated
  points against surviving triangles can cost the product of those counts.
  The viewer highlights contact geometry even when it is hidden by a face.
