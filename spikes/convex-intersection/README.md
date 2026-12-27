# Convex polyhedron intersection

Open [index.html](index.html) offline. In **Prism and pyramid**, choose
**Start** and step through the five clipping planes. Drag to orbit. Orange
marks a new cut when it faces the camera. **Swap solids** uses the eight
planes of the prism and reaches the same result. Try **Reverse order** or
disable **Merge flat faces** to compare triangulations.

| Default sequence | Clipping planes | Result corners | Triangles with retained edges | Triangles after merging |
| --- | ---: | ---: | ---: | ---: |
| Prism and pyramid | 5 | 20 | 90 | 36 |
| Opposing tetrahedra | 4 | 6 | 20 | 8 |
| Pyramid frustum | 6 | 8 | 12 | 12 |
| Clipped octahedron | 6 | 24 | 68 | 44 |
| Sixteen-sided prism | 18 | 32 | 554 | 60 |

Both triangle counts represent complete runs. With merging enabled, every
subsequent cut starts from the simplified solid. The percentages use the
volume of the starting solid, which can change on swap. The viewer computes
the unmerged comparison on demand for cutters with more than eight planes.
Keeping every cut edge can make this comparison slow.

## Indexed mesh input

The spike accepts an array of XYZ triples and zero-based polygon loops
in perimeter order. For example, from this directory using Node with
`--import tsx`, a square pyramid can be clipped by an existing box fixture.

```js
import { intersect } from './intersect.mjs';
import { box } from './cases.mjs';

const a = {
  vertices: [[-4,-4,0], [4,-4,0], [4,4,0], [-4,4,0], [0,0,8]],
  faces: [[0,1,2,3], [0,1,4], [1,2,4], [2,3,4], [3,0,4]],
};
const b = box([0,0,2], [4,4,2]);
const result = intersect({ a, b }).steps.at(-1);
console.log(result.volume); // [448n, 3n]
```

Each result vertex is a homogeneous BigInt tuple `[x, y, z, w]`. Divide
the first three components by `w` to recover Cartesian coordinates.
`faces` contains outward triangle indices. `volume` is a reduced fraction.

[Mesh ingestion](mesh.mjs) derives the exact supporting plane of each
face from three noncollinear corners. It checks planarity, verifies that
the face is convex and orients its normal away from the remaining
vertices. Reversing a loop is allowed. All vertices must be used, positions
must be unique and adjacent faces must share vertex IDs along the whole
boundary. The shell checks reject open edges and inconsistent subdivisions.

Triangles on the same plane give one clipping constraint. For instance,
a triangulated cube supplies six planes. The viewer labels distinct mesh
planes F1, F2 and so on in order of first occurrence. Equations use
reduced BigInt coefficients, including for noninteger input. A coordinate
such as `0.1` means its exact binary64 value. Nearly coplanar vertices
may therefore fail an exact planarity test. There is no tolerance weld.

## Box inputs

In **Two tilted cubes**, the final volume is exactly `99144/575`, about 79.83% of either cube.
Every one of the 720 plane orders produces the same merged mesh of 12
vertices and 20 triangles, including their order. The intermediate
shapes and the highlighted plane can change.

| Tilted cube experiment | Triangles with retained cut edges | Triangles after merging |
| --- | ---: | ---: |
| Default sequence | 88 | 20 |
| Reverse sequence | 84 | 20 |
| Swap operands | 84 | 20 |

The original box format supplies an integer centre, positive integer half extents
and an integer quaternion `[x,y,z,w]`. Scaling the rotation matrix by
the squared quaternion norm gives integer axes. This represents two
independent rotations with rational corners and integer plane equations.
That adapter uses JavaScript numbers for its plane equations and rejects
coefficients outside the safe integer range.

## Construction

1. Start with the outward triangles of one solid. For each outward
   plane of the second solid retain the half-space `n · p ≤ h`. The
   [section experiment](../tetra-section/) computes an exact crossing
   once per edge, splits affected triangles and seals the shared loop.
   It checks opposite edge use, outward orientation, convexity, Euler
   characteristic and signed volume conservation on both halves.
   Triangles entirely on one side pass through without subdivision.
   Each shell checks convexity once per distinct oriented plane.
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
triangles. Apply the same rule to the input so an untouched contained solid
matches the result of clipping the larger operand.

## Checks and limitations

- An independent calculation enumerates triples of supporting planes,
  solves each nonsingular system by Cramer's rule, and keeps only points
  inside all active half-spaces. Its exact corner set must match the merged
  mesh. It also checks intermediate steps in the default sequence.
- All 120 orders for the five pyramid planes give identical ordered vertices,
  triangles and volume. Reindexing vertices, reversing selected face loops
  and reversing the input face list preserve the merged result for the five
  mesh examples. All 24 seeded pairs of sheared prisms and pyramids passed,
  including three empty intersections.
- A 32-sided prism with 34 planes returns 64 vertices and
  124 triangles. Its volume matches the original contained prism.
- The opposing tetrahedra form an octahedron of volume 36. Removing the
  top half of the pyramid by height leaves volume 448/3. Trimming all
  six tips from the octahedron leaves volume 404/3.
- For the tilted cubes, the tests walk all 720 permutations, sharing common
  prefixes. They compare exact vertices, triangle indices, signed volumes
  and Float32 audit results. Two further checks reverse plane order and
  swap operands across the nine box examples and 50 seeded pairs. Eleven of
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

The inputs must be closed convex polyhedra with planar convex faces.
The spike does not handle unindexed triangle soups, nonconvex solids,
material seams, union or subtraction. The independent corner calculation
enumerates plane triples and is intended for tests on small meshes.

## Reproduce

From the library root with Node 24, project dependencies and Playwright
Chromium installed, run

```sh
node --import tsx spikes/convex-intersection/check.mjs
node --import tsx spikes/convex-intersection/polyhedra-check.mjs
node spikes/convex-intersection/build.mjs
node spikes/convex-intersection/browser.mjs
```

The earlier checks live in `spikes/box-section` and `spikes/tetra-section`.
Their standalone viewers still include the Float32 diagnostic for both
halves of a cut.
