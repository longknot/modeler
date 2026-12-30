# CPU surface displacement

One displacement pass produced an island, a cratered sphere, an engraved vase
and a fluted tube. The resulting triangles work with the existing Modeler
preview, GLB and STL exporters. **The reusable part is the displacement pass.
Each surface still needs a well-defined base mesh, normals and UV chart.**

[Open the offline demo](./displacement.html) · [Edge comparison](#creases-material-boundaries-and-uv-seams) · [Measured results](./results.json) · [Spike scope](./SPEC.md)

![A synthetic lunar height map and the resulting displaced BALL in the offline demo](preview.png)

## What to try

1. On the Moon, choose **Show base**, then switch between linear triangles,
   cubic PN triangles and sphere projection. Look at the silhouette. Turn
   relief back on and drag the surface to check the poles.
2. On the island, compare bilinear and spline sampling at subdivision 1,
   then 3. Level 1 puts the vertices on the original 33 × 33 measurements.
   Level 3 produces 129 × 129 points and reveals the difference between the
   interpolants. The coastline changes slightly because splines can overshoot.
3. On the vase, raise the relief and rotate the engraving through the light.
   Look at the narrow cuts at levels 2 and 3. The lower resolution undersamples
   them. On the tube, reduce the relief to zero to isolate the base curvature.
4. Save a GLB or STL. Both contain the displaced surface at the selected
   settings. The WebGL lighting and island altitude colors are preview effects.
   The island, tube and vase have open boundaries. The Moon and the joined box
   were tested for closed topology.

The HTML is self-contained and requires WebGL2. Everything runs locally.
The four smooth examples time only the uncached stages of mesh preparation.
The Edges demo rebuilds every time and includes the edge audit in its CPU
readout. Both exclude compilation, display and download time.

## Authoring direction

This is **proposed syntax**. The production parser is unchanged.

```mdg
MATERIAL LunarSurface {
  displacement "MoonHeight"
  amplitude .105
  midpoint .5
  subdivision 3
  interpolation spline
}

startshape MOON
rule MOON { MATERIAL LunarSurface BALL }
```

The host resolves the equivalent record against named synthetic Float32
grids. No file decoding, shader displacement, new language or material
inheritance rules were implemented. Keep displacement separate from color
texture sampling, even when both use the same local UVs. Geometry needs
numeric values without an sRGB transfer or view-dependent mip selection.
For a production design, flatten inherited settings before generating a mesh.

## Pipeline

- [examples.mjs](examples.mjs) uses a regular grid for the island and compiles
  actual MDG for the other three bases. A temporary texture name activates
  the existing BALL UV generator in headless compilation. It is discarded
  along with analytic sphere metadata. Two LINETO sweeps accumulate U with
  each turn and assign V by meridian index. Their VERTEX rotations encode
  outward normals from the profile tangents. The engine uses these normals
  to orient triangles. Default tangent-facing normals caused adjacent faces
  to disagree in the first experiment.
- [surface.mjs](surface.mjs) indexes these known smooth charts by canonical UV.
  A triangular lattice divides each original face into four children per level.
  An undirected edge key includes the sample number measured from the lower
  vertex ID. Neighbors reuse the same point even when their winding differs.
  Positions use linear interpolation, cubic point-normal (PN) patches with
  shared edge controls, or radial projection for the unit sphere. Displacement
  directions use normalized interpolated source normals, or the radial vector
  on the sphere. The PN experiment evaluates cubic positions only.
- [height.mjs](height.mjs) samples top-first data with V increasing upwards.
  A bounded axis with N measurements has N−1 intervals. U on the tube, vase
  and sphere has N intervals, with no duplicate final column. The sphere
  derives UVs from each refined direction. A pole samples the mean of its
  row, independent of longitude. Triangle corners can still have different
  pole or seam U coordinates for texture interpolation. Bilinear and separable
  Catmull–Rom use the same grid nodes. Spline endpoint slopes extrapolate
  linearly and overshoot is preserved.
- Apply `P′ = P + N × amplitude × (height − midpoint)` once per logical point
  in local units. Measure bounds and reconstruct area-weighted normals from
  the displaced Float32 triangles. Expand to positions, normals and UVs for
  the public MESH resource, which has a 100,000 triangle limit per mesh.
  Modeler builds its ordinary geometry buffers and handles rendering and export.
- The one-entry cache keys preparation on base identity, reconstruction mode
  and subdivision. Final mesh reuse also depends on the resolved image object,
  amplitude, midpoint and interpolation. Inputs are immutable by convention.
  Changing appearance alone can reuse the same mesh. This is host-side reuse.
  Modeler still snapshots and expands the resource when compiling another view.
  The camera-only seek test measures one upload over compilation, seek and return.

## Measurements

Node 24.24.0 on Linux, Intel Core i7-8750H. One fresh process per combination,
one warm-up, then five builds with garbage collection before each. Values below
are independent medians in milliseconds at subdivision 3 with spline sampling.
Total includes stage transitions. Peak RSS includes Node, all example inputs,
warm-up and temporary allocations. Mesh size counts only the three expanded
MESH arrays. Timings exclude initial MDG compilation, map generation, subsequent
Modeler compilation, GPU upload and export.

| Example | Reconstruction | Points | Triangles | Prepare | Displace | Normals | Expand | Total | Mesh MiB | Peak RSS MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Island | Linear | 16,641 | 32,768 | 18.4 | 20.2 | 18.2 | 7.1 | 67.7 | 3.00 | 173.0 |
| Moon | Sphere | 30,722 | 61,440 | 26.0 | 20.2 | 24.3 | 11.6 | 80.4 | 5.63 | 205.0 |
| Vase | PN | 49,408 | 98,304 | 88.4 | 33.3 | 20.8 | 23.6 | 165.5 | 9.00 | 231.7 |
| Tube | PN | 24,832 | 49,152 | 53.3 | 18.0 | 18.2 | 13.6 | 106.0 | 4.50 | 214.9 |

**Curvature matters even before adding height.** The maximum radius error at
the sampled points of a unit sphere fell from 0.00956 with linear subdivision
to 0.000137 with PN triangles. Projection reached floating-point precision.
On the radius-0.65 tube the errors were 0.00313 and 0.0000226 respectively.
These measure the vertex locations before displacement. Triangle interiors
still approximate the curved surface.

**Avoid allocating UV arrays on every triangle.** In an earlier run the
Moon's spline expansion alone took 62.1 ms. Reusing the three-corner scratch
array, handling seams only where needed and writing directly to typed arrays
reduced this to 11.6 ms. SHA-256 hashes of the combined position, normal and
UV arrays matched across 18 combinations before and after the change.

**Use static geometry first.** Tens to hundreds of milliseconds per mesh are
reasonable for a cached build. Recomputing at each animation tick would be
expensive. The vase already approaches the mesh limit. A production pass
should retain the indexed representation until final emission, cap growth
before allocation and avoid the intermediate MESH round-trip.

## Creases, material boundaries and UV seams

Open **Edges** in the [offline demo](./displacement.html). Select **Separate
faces** and then **Intersect offset planes** without moving the camera. The
top changes from flutes to rings halfway across. The front repeats the same
map with a new UV origin. The outer edges have distinct face normals. In
**Pin to base**, look for the artificial groove down the front.

| Separate faces | Intersect offset planes |
| --- | --- |
| [![Gaps where separate faces meet](split.png)](split.png) | [![Continuous box with a sharp outer edge](edges.png)](edges.png) |

### What stayed connected

[joins.mjs](joins.mjs) builds a closed box from ten planar charts with 12
explicit source vertices. Each chart has its own UVs and height settings.
The two material records are simulated on the host. The exported mesh has
one display material. With amplitude 0.16, spline sampling and subdivision 5,
there are 20,480 triangles and 632 shared sample sites.

| Join policy | Unmatched edges | Max gap | Max height error | Error on compatible requests |
| --- | ---: | ---: | ---: | ---: |
| Separate faces | 1,088 | 0.1923 | <0.000001 | <0.000001 |
| Pin to base | 0 | 0 | 0.1360 | 0.1360 |
| Average offsets | 0 | 0 | 0.0971 | 0.0907 |
| Intersect offset planes | 0 | 0 | 0.0584 | <0.000001 |

Distances use local model units. Gap is the largest separation between
copies of a shared point. Height error measures how far the actual offset
along each incident normal differs from that material's request. The final
column excludes requests with conflicting heights along an identical normal.
All three joined meshes have exactly two opposite uses of every geometric
edge. [Binary export tests](joins.test.mjs) also read back the actual triangles
from GLB and STL at level 4, including the deliberately open control. Edge
pairing alone cannot certify that the surface is free of self-intersections.

### What the solver does

1. **Share positions by topology.** Carry the original vertex ID or both
   endpoint IDs and the subdivision step along the edge. Count from the lower
   ID on both sides. Unrelated pieces can occupy exactly the same space.
   Coordinate matching is used only to audit the resulting triangle soup.
2. **Preserve height at a crease.** Each chart requests an offset vector
   `d` with `dot(n, d) = h`. At a right angle, heights 0.1 and 0.2 along X and
   Y give `(0.1, 0.2, 0)`. Averaging the two vectors gives `(0.05, 0.1, 0)`
   and loses half the relief. Orthogonalizing up to three plane constraints
   gives the shortest solution, including at a three-face corner.
3. **Resolve incompatible requests explicitly.** Two heights along the same
   normal cannot both hold at one position. Average them once per incident
   chart, independent of triangle count. The top seam remains closed but
   has a steep transition. There is no blending band. A deliberate vertical
   step would require extra connecting faces. A UV-only split with matching
   heights needs no compromise.
4. **Rebuild shading separately.** Each joined sample is rounded to Float32
   once. Accumulate area-weighted normals by source point and smoothing group.
   Hard edges retain two normals, while a UV seam can share a normal and
   keep separate texture coordinates.

The solver uses the mean offset vector if the constraints are dependent,
a residual normal has length below 1e-6, more than three unique normals meet,
or the offset exceeds four times the largest absolute height. These are
experimental guards. The default box needed zero fallbacks. Tests exercise
all branches. The experiment assumes planar charts with consistent source
normals, matching subdivision and no T-junctions. It does not infer a crease
angle or support joining independently curved PN patches.

### When more subdivision hurts

In **Edges**, set amplitude to −0.040 with intersected planes. Level 4
passes. Level 5 rejects a triangle. Moving a corner inward shifts the edge
sideways along its neighboring face. Subdividing brings that face's first
interior row closer to the edge, while the sideways shift stays the same.
Once the edge passes that row a triangle can flip. The demo checks the sign
of each displaced triangle against its source normal, hides invalid results
and disables downloads until a valid rebuild.

| Amplitude | Last passing level tested | First rejected level |
| ---: | ---: | ---: |
| −0.160 | 2 | 3 |
| −0.080 | 3 | 4 |
| −0.040 | 4 | 5 |
| −0.020 | 5 | 6 |

These are measured pairs for this box and these maps. The fourfold cap
bounds the offset relative to the requested relief. It cannot guarantee
clearance relative to the local triangles.

## Recommendation

Start with planar patches and BALL using one scalar sampler and displacement
contract. Use exact projection for BALL. Try PN on explicitly smooth sweeps
with reliable authored normals. Keep bilinear as the conservative default
and offer spline sampling for smooth relief. A separate heightfield evaluator
looks unnecessary, although a convenient planar grid source would still help.

For hard surfaces, carry connectivity and smoothing groups from the source
builder through subdivision. Use intersected planes as the reference for
compatible creases. The next experiment should distribute sideways motion
over several interior rows and measure both foldovers and texture stretch.
Keep arbitrary joined meshes experimental until inward relief is reliable.
The checks here detect local orientation failure only. They do not repair
foldovers or detect collisions between distant parts of a model.

## Reproduce

From the library root with dependencies installed and Playwright Chromium available, run

```sh
npm run build
cd spikes/surface-displacement
node check.mjs
node joins.test.mjs
node build.mjs
CAPTURES=/tmp/displacement-renders node browser.mjs
cp /tmp/displacement-renders/split.png .
node bench.mjs > results.json
```

The browser check uses SwiftShader, validates all five previews without a
network, compares captures with and without relief, orbits the model, checks
both downloads and tests a 390 px viewport. Set `CAPTURES` to a directory
to also save one image per surface. Run the benchmark separately on an idle
machine. Timings vary with CPU load, garbage collection and JIT compilation.
