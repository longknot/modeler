# Where boxes overlap

Open [index.html](index.html) offline. Select **Start** and step through
the six planes of **Two tilted cubes**. The orange face is the current
cut when it faces the camera. Drag to orbit. Try **Reverse order** and
**Swap boxes** at step six, then turn off **Merge flat faces**.

The final volume is exactly `99144/575`, about 79.83% of either cube.
Every one of the 720 plane orders produces the same merged mesh of 12
vertices and 20 triangles, including their order. The intermediate
shapes and the highlighted plane can change.

| Tilted cube experiment | Triangles with retained cut edges | Triangles after merging |
| --- | ---: | ---: |
| Default sequence | 88 | 20 |
| Reverse sequence | 84 | 20 |
| Swap operands | 84 | 20 |

The two columns represent complete runs. With merging enabled, every
subsequent cut starts from the simplified solid. The percentages in the
viewer use the volume of the starting box, which can change on swap.

## Construction

Each fixture supplies an integer centre, positive integer half extents
and an integer quaternion `[x,y,z,w]`. Scaling the rotation matrix by
the squared quaternion norm gives integer axes. This represents two
independent rotations with rational corners and integer plane equations.
The existing plane input takes JavaScript numbers, so coefficients outside
the safe integer range are rejected.

1. Start with the twelve outward triangles of one box. For each outward
   plane of the second box retain the half-space `n · p ≤ h`. The
   [section experiment](../tetra-section/) computes an exact crossing
   once per edge, splits affected triangles and seals the shared loop.
   It checks opposite edge use, outward orientation, convexity, Euler
   characteristic and signed volume conservation on both halves.
2. Keep the negative side. A redundant constraint changes nothing.
   An empty result stays empty. This experiment returns only positive
   volume solids, so contact at a face, an edge or a point is empty.
3. Rebuild coplanar patches when merging is enabled. Group triangles by
   supporting plane, walk each perimeter, remove collinear points, and
   project the remaining convex polygon for Earcut. Verify the rebuilt
   shell and require exactly the same volume as the retained half.
4. Discard unused IDs. Carry reduced rational coordinates forward.
   Earcut uses projected doubles to choose diagonals. The triangles
   reference the exact 3D points. Float32 conversion is a separate
   diagnostic and never feeds the next cut.

The [single box cut](../box-section/) showed that simplifying just a cap
leaves unmatched edges. Here every neighboring face is rebuilt together.
Both sides of a shared edge drop the same redundant subdivisions. This
relies on a closed convex shell with one connected patch per supporting
plane.

## Why ordering matters

A planar quad has two valid diagonals. Rotating its list of corners can
change which one Earcut chooses. Float32 conversion can move the four
corners slightly out of plane, so the chosen diagonal can affect the
rounded volume. The first implementation reproduced this difference even
while the exact volume and set of corners agreed.

For each merged patch, start the boundary at the smallest exact XYZ
coordinate in lexicographic order. Sort the surviving vertices, cyclically
rotate each outward triangle to start at its smallest ID and sort the
triangles. Apply the same rule to the source box so an untouched contained
box matches a box obtained by clipping the larger operand.

## Checks and limitations

- An independent calculation enumerates triples of supporting planes,
  solves each nonsingular system by Cramer's rule, and keeps only points
  inside all active half-spaces. Its exact corner set must match the merged
  mesh. It also checks intermediate steps in the default sequence.
- For the first pair, the tests walk all 720 permutations, sharing common
  prefixes. They compare exact vertices, triangle indices, signed volumes
  and Float32 audit results. Two further checks reverse plane order and
  swap operands across the nine examples and 50 seeded pairs. Eleven of
  the seeded pairs were empty.
- Known volumes include an octagonal prism of volume 180, an offset
  overlap of 120, a nested box of 16 and identical tilted cubes of 216.
  Negative controls include a zero quaternion, invalid half extent,
  repeated plane index and coefficients outside the safe integer range.
- **Large coordinates** has exact overlap volume 36. At `2^25`, distinct
  world positions collapse in Float32. Subtracting a shared origin before
  conversion passes the buffer checks here. The viewer reports the
  original failure and draws the exact construction at screen resolution.
  These checks exercise CPU buffers and SVG display, with no GPU upload.

This spike covers intersection of two oriented boxes. It assumes convex
geometry and known supporting planes. It does not handle arbitrary
triangle soups, nonconvex solids, material seams, union or subtraction.
The next useful test is clipping other convex polyhedra with different
face counts and verifying less symmetric cases against the same
plane-triple calculation.

## Reproduce

From the library root with Node 24, project dependencies and Playwright
Chromium installed, run

```sh
node --import tsx spikes/convex-intersection/check.mjs
node spikes/convex-intersection/build.mjs
node spikes/convex-intersection/browser.mjs
```

The earlier checks live in `spikes/box-section` and `spikes/tetra-section`.
Their standalone viewers still include the Float32 diagnostic for both
halves of a cut.
