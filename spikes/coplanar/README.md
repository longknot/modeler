# Coplanar faces in solid Booleans

[Open the offline viewer](index.html). The left pane renders the downloadable
GLB. Drag or use arrow keys to rotate it. The right pane shows one input
plane after subdivision. Gray triangles belong to both operands. The area
readout measures the gray region on that plane alone.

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
node --import tsx spikes/coplanar/build.mjs
node spikes/coplanar/browser.mjs
```

## Limits and next step

- The viewer offers three operations. XOR passes six examples. In the
  overlapping boxes it leaves pieces meeting along edges. The closed
  manifold checks reject that result. Point and edge contacts still need
  an explicit policy. A touching loop can also fail during subdivision.
- Exactly coincident planes are grouped. A real gap remains a gap.
  A known failure uses the **Through bore** result as A via `asOperand`,
  then B from `cylinder(1.25, '24*{rz 15} VERTEX {x 1.125}')`. Some
  projected positions differ by about 3 × 10⁻¹⁷. Triangulation rejects a
  cell. An exploratory exact triangulation got past that check and then
  hit Float32 vertex collapse. No workaround or vertex merging is enabled.
- The planar graph accepts up to 8,192 input segments. Event and ownership
  checks scan source triangles on each plane. Dense tessellations may
  require a planar index. The spike assumes valid oriented solid inputs.
- Next separate harmless point contacts from contacts that would create
  non-manifold output. Keep Float32 robustness as a separate investigation.
