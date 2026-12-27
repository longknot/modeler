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

This is an isolated experiment. The [transverse spike](../nonconvex-intersection/README.md)
still rejects coplanar candidates. The library, public API and MDG grammar
are unchanged.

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
   a shared cell. Require closed seam loops and audit the resulting shells.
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
node --import tsx spikes/coplanar/build.mjs
node spikes/coplanar/browser.mjs
```

`contact-check.mjs` adds 52 edge and eight corner placements in both
orders. It checks internal tangencies, contacts on centroids, oblique
planes, a re-entrant corner, both sides of a cavity wall, a crossing
along an existing edge, a small gap and a slight overlap. Two mixed
fork cuts exercise a separate tangent point or edge. The wedge results
also pass GLB validation.

## Limits and next step

- The viewer offers three operations. XOR passes six of the original
  seven examples. Overlapping boxes leave pieces meeting along edges.
  The spike rejects these before mesh assembly. General junctions where
  multiple cut loops meet a shared patch still rely on the planar graph
  and shell audits. A touching loop can still fail during subdivision.
- Exactly coincident planes are grouped. A real gap remains a gap.
  A known failure uses the **Through bore** result as A via `asOperand`,
  then B from `cylinder(1.25, '24*{rz 15} VERTEX {x 1.125}')`. Some
  projected positions differ by about 3 × 10⁻¹⁷. Triangulation rejects a
  cell. An exploratory exact triangulation got past that check and then
  hit Float32 vertex collapse. No workaround or vertex merging is enabled.
- The planar graph accepts up to 8,192 input segments. Event and ownership
  checks scan source triangles on each plane. Dense tessellations may
  require a planar index.
- Contact checks assume valid, oriented triangle meshes. Testing isolated
  points against surviving triangles can cost the product of those counts.
  The viewer highlights contact geometry even when it is hidden by a face.
- Next investigate junctions between multiple cuts and shared patches,
  especially where the true boundary is manifold but the seam graph
  branches. Keep Float32 robustness as a separate investigation.
