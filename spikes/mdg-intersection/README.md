# Intersecting compiled MDG geometry

Open [the viewer](index.html) offline. Compare **Compact hull** with
**Material seams**, then turn off **Mesh edges** to inspect the two bands.
Drag or use the arrow keys to rotate. The selector changes the cutter.
The viewer embeds precomputed snapshots and offers a GLB of each result.
[banded.glb](banded.glb) is the default cut.

The experiment takes ordinary `compileGeometry()` output from two MDG
sources and returns static buffers for `exportGLB()`. It uses the
[indexed convex intersection experiment](../convex-intersection/README.md).
It adds no language syntax, public API or runtime dependency.

## Results

The [block](banded.mdg) has 60 emitted corners at 12 positions. Two capped
`LINETO` runs meet at a material boundary. The [diamond](cutter.mdg) has
36 corners at eight positions. The intersection removes four right triangles
of area 2 from a 6 × 6 square. Its volume is (36 − 8) × 4 = 112.

| Cutter | Volume | Compact triangles | Triangles keeping source boundaries | Positions in that mesh |
| --- | ---: | ---: | ---: | ---: |
| Diamond | 112 | 28 | 100 | 52 |
| [Moving diamond](moving.mdg) at 0.5 s | 104 | 24 | 80 | 42 |
| Moving diamond at 1 s | 84 | 16 | 44 | 24 |
| Diamond with final scale 0.5 | 72 | 28 | 68 | 36 |

The moving test samples 0, 0.5, 1, 1.5 and 2 seconds independently.
Volumes are 112, 104, 84, 104 and 112. Each sample has a closed shell
after writing and re-indexing Float32 buffers. Topology varies with time.
The 7,172-byte default GLB has three material groups, including the orange
faces contributed by the cutter. The Khronos validator reports zero errors
and zero warnings for that GLB.

## Where the triangles come from

1. [adapt](adapter.mjs) indexes exactly equal finite XYZ coordinates, treating
   signed zeros alike. The original triangle and corner order still addresses
   colors, normals, weights and materials. A small difference in XYZ stays
   distinct. Inputs must be baked, closed convex triangle shells.
2. Compute the compact intersection as a reference. Separately clip each
   original triangle against the other solid's supporting planes in exact
   homogeneous coordinates. Keep the parent triangle ID. On a shared outward
   plane the left input supplies the visible surface. Swapping the inputs can
   therefore change the material of a coincident face.
3. Insert points from neighbouring edges to eliminate T-junctions before
   triangulation. The default cut requires 36 such insertions. Check the
   oriented shell and require exact agreement with the reference volume.
4. Sample each parent with projected barycentric coordinates. Interpolate
   colors and weights (including UVs), normalize normals and use the outward
   geometric normal for zero or inward results. Remap material IDs by input
   and local ID, preserving the legacy sentinel. Emit non-indexed Float32
   buffers with bone slot zero. Empty intersections return `buffers: null`.

The 100 triangles include the original face diagonals, even where attributes
are continuous. This is a conservative baseline. A future simplifier could
merge coplanar neighbours where materials and interpolated attributes agree.
The viewer shades by base color. GLB checks cover material groups, base colors
and index counts. Texture fidelity, animated GLB and analytic primitives are
outside this experiment.

## Precision boundary

[diagnose](adapter.mjs) counts source triangles with vertices on both sides
of their plane. For each such plane, take the furthest distance on each side
and report the smaller of those two distances. The table gives the maximum
over the mesh in model units.

| Compiled input | Positions | Straddled planes / triangles | Maximum distance | Strict check |
| --- | ---: | ---: | ---: | --- |
| [Block](block.mdg) | 8 | 0 / 12 | 0 | pass |
| Block with `rz 30` | 8 | 0 / 12 | 0 | pass |
| Block with `rx 27 ry 31` | 8 | 4 / 12 | 4.27 × 10⁻⁷ | reject |
| `BALL` triangle fallback | 482 | 448 / 960 | 5.36 × 10⁻⁸ | reject |

The tilted block recovers all eight shared positions. Its rounded faces
can still bend across a diagonal. Welding duplicate corners cannot restore
planarity. The spike rejects these cases and leaves the input unchanged.
The plane diagnostic and edge synchronization use exhaustive scans intended
for small fixtures. Concave, hollow and open inputs remain unsupported.

The standalone check also runs the tilted block through the internal
[SPEC-1210 mesh](../../spec/1210-intermediate-geometry.md) and applies the
same plane predicates to its unrounded positions. The maximum drops from
4.27 × 10⁻⁷ to 4.31 × 10⁻¹⁶ model units. Four triangle planes still have
points on both sides. Expanding that mesh reproduces the compiled buffers.

The next experiment should derive supporting planes from the saved local
profile and placement frames. Check closure after final conversion and
measure displacement. Keep the triangulated sphere as a separate test of
source tessellation. A global weld tolerance risks erasing thin features.

## Reproduce

From the library root with dependencies and Playwright Chromium installed,

```sh
node --import tsx spikes/mdg-intersection/check.mjs
node --import tsx spikes/mdg-intersection/build.mjs
node spikes/mdg-intersection/browser.mjs
```

The first command runs the standalone assertions. The second regenerates
the HTML and GLB from the MDG files. The third checks the offline page,
interaction, mobile layout and downloaded GLB bytes.

For a minimal example in this directory using Node with `--import tsx`,

```js
import { readFile } from 'node:fs/promises';
import { compileGeometry, exportGLB } from '../../src/index.ts';
import { cut } from './adapter.mjs';

async function snapshot(file) {
  const result = compileGeometry(await readFile(file, 'utf8'));
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.geometry;
}
const result = cut(await snapshot('banded.mdg'), await snapshot('cutter.mdg'));
if (result.buffers) console.log(exportGLB(result.buffers).byteLength);
```
