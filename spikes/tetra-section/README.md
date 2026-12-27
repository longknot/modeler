# A solid in two

Open [index.html](index.html) offline. Drag the tetrahedron or use the arrow
keys. **Separate** pulls the pieces apart along the plane normal without
changing the geometry used for measurements. Set it to zero to reassemble
the solid. **Plane offset** changes the right-hand side of `n · p = h` in
steps of 0.25. It measures distance only for a unit normal.

## Result

A single plane splits the tested tetrahedra into two closed, outward-facing
meshes. Both halves agree exactly on every section vertex and cap triangle.
Their signed volumes add up to the original volume using rational arithmetic.

| Example at offset zero | Loop | Triangles per solid | Exact volumes |
| --- | --- | --- | --- |
| Square section | 4 new vertices | 8 and 8 | 36 + 36 = 72 |
| Corner cut | 3 new vertices | 8 and 4 | 63 + 9 = 72 |
| Oblique section | 4 new vertices | 8 and 8 | 1482527/28875 + 1039223/28875 = 262/3 |
| Through a vertex | 2 new, 1 reused | 4 and 6 | 162/5 + 198/5 = 72 |
| Through an edge | 1 new, 2 reused | 4 and 4 | 36 + 36 = 72 |
| Along a face | No interior cut | 4 | 72 |
| Float32 collapse | 4 new vertices | 8 and 8 | 847/12 + 17/12 = 72 |

A plane that misses the interior or only touches the original boundary
leaves one solid. No duplicate face or zero-volume piece is emitted.

## How it works

1. Orient each source face away from its opposite vertex. Reuse the
   [folded-seam experiment](../folded-seam/) to classify vertices and
   compute each crossing exactly once per undirected source edge.
2. Project each face independently, subdivide it and verify the exact lift.
   Classify each triangle from its nonzero vertex signs. A triangle with
   vertices strictly on both sides signals a missing cut.
3. On each half, pair opposite edges of the outer triangles. The remaining
   single-use edges define the rim. Follow them backwards to get the cap
   winding. Require a single loop on each side and the same vertex IDs
   in opposite order. This also handles a cut containing an original edge.
4. Triangulate just one loop in a local projection with the
   [planar Earcut helper](../face-subdivision/). Reverse those same triangles
   on the other half. This keeps even the diagonal of a four-sided section
   identical after rounding.
5. For each closed half require two opposite uses of every edge, Euler
   characteristic 2, nonzero triangles, all vertices inside each outward
   face half-space and positive signed volume. Sum `a · (b × c) / 6` over
   the oriented triangles. Compare the sum for both halves with an
   independent determinant of the input tetrahedron. All these checks use
   exact rational coordinates, with no tolerance or welding step.

## What changes in Float32

The two non-indexed XYZ streams are checked in memory. Every occurrence
of a vertex ID must match its canonical Float32 bits. Check distinctness,
finiteness, face orientation, edge pairing and positive volume again on
decoded positions. Report the absolute drift of the combined volume divided
by the original volume. Rounding can warp a planar quad, so the exact
convexity test applies only before conversion.

**Float32 collapse** translates the input by `2^25` along X. The original
edge at `2^25 + 3` and the section at `2^25 + 2.5` both round to
`2^25 + 4`. The small half has distinct vertices, paired edges and faces
that pass the normal checks, yet its volume becomes zero. This is why
the volume check also runs on the emitted streams.

As a control, subtract the same exact first vertex from both pieces before
conversion. All 97 offsets of that translated example then pass with zero
total volume drift. That result depends on the chosen coordinates. A
renderer would also have to preserve the local detail when applying the
world transform. The viewer keeps the original rejection visible.

## Evidence and bounds

- For a regular tetrahedron, assigning each corner a negative, zero or
  positive signed distance gives 78 nonconstant sign patterns. All 78
  passed independent checks of loop size and expected piece volumes.
  With equal absolute nonzero distances, an isolated corner keeps half
  of each incident edge to an opposite sign. Each such edge halves the
  corner volume.
- All 679 positions across seven slider presets passed the exact checks.
  Three world-space Float32 results were rejected, all in the translated
  example. Volume drift is a measurement, not a general acceptance bound.
- Seed 271 produced 385 triangular and 115 quadrilateral sections across
  500 perturbed tetrahedra. Reversing the plane swapped the two volumes.
  Swapping two input vertices preserved them. The largest relative total
  volume drift on the original 500 was about `5.40 × 10^-8`.
- Negative controls remove, duplicate or invert caps, reverse an entire
  shell, flip one position bit and supply invalid planes and tetrahedra.

This is a spike for a single convex tetrahedron and a plane. The viewer
projects the geometry into SVG. It exercises no GPU or production API.
General meshes may require multiple loops, holes, coplanar patches and
solid membership tests. No arbitrary mesh Boolean operation is implemented.

A useful next test is a triangulated box. Its face diagonals can add
collinear vertices along a section. Preserving those vertices in both
caps would exercise the planar helper's boundary restoration on a closed
mesh. Repeating the operation with several planes could then test convex
solid intersection.

## Reproduce from the library root

Use Node 24 with the library dependencies installed. The browser check
uses Playwright Chromium offline.

```sh
node --import tsx spikes/face-subdivision/check.mjs
node --import tsx spikes/folded-seam/check.mjs
node --import tsx spikes/tetra-section/check.mjs
node spikes/tetra-section/build.mjs
node spikes/tetra-section/browser.mjs
```
