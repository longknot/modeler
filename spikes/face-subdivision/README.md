# Subdividing a triangle with Earcut

[Open the offline viewer](./index.html). Switch between **Cuts**, **Faces** and
**Triangles** to see how a seam becomes a set of shared edges. Turn on the
vertical cut and drag the slider to subdivide the current example again.
Hover over a vertex to see its exact homogeneous coordinates as fractions.

**Result.** Earcut 3.0.2 plus Modeler's native intersection arithmetic was
enough for all eight proposed cases and three additional cases. The
experiment runs entirely in two dimensions. It keeps both sides of every
cut so a later solid operation can decide which patches to keep.
No parser, public API, package or production clipper changes are needed
to run it.

## What worked

Each example starts with the same triangle of area 320. Edges count unique
required fragments of the rim and cuts. They exclude triangulation diagonals.
Restorations count vertex insertions per incident face.

| Example | Vertices | Edges | Faces | Triangles | Restorations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single chord | 5 | 6 | 2 | 3 | 0 |
| Bent seam | 8 | 9 | 2 | 9 | 0 |
| Independent cuts | 9 | 12 | 4 | 7 | 0 |
| Interior loop | 8 | 8 | 2 | 11 | 0 |
| Corner crossing | 4 | 5 | 2 | 2 | 0 |
| Coincident cuts | 7 | 8 | 2 | 7 | 4 |
| Six-way junction | 7 | 12 | 6 | 6 | 0 |
| Collinear rim | 11 | 12 | 2 | 11 | 8 |
| Nested loops | 11 | 11 | 3 | 17 | 0 |
| Twin windows | 9 | 9 | 3 | 13 | 0 |
| T junction | 7 | 9 | 3 | 6 | 1 |

**Area alone misses broken seams.** In *T junction*, one side sees two
segments and the other sees a straight continuation. Replacing the latter
with a single edge would preserve the area while leaving an unmatched
vertex. We deliberately remove straight continuations from each ring
before triangulation, remember each chain, then fan the incident triangle
from its opposite corner through the chain. This preserves even a
boundary that is split only because its neighbour needs the extra vertex.

**Earcut needs a check on its output.** In *Twin windows*, two holes in
the same face have horizontal edges on the same line. The first call
produced nine triangles for the outer face. With nine corners and two
holes, it needs eleven to retain all edges. One retry with the local
coordinate transform `(x, y) → (x, y + x)` produced eleven. Both inner
triangles bring the total to thirteen. Only the numbers passed to Earcut
change. All output indices still refer to the original rational vertices.
A shear changes which horizontal bridges Earcut considers. It is a useful
fallback for this example and has no general success guarantee.

## How it works

1. [Split and clip](./subdivide.mjs). Feed the triangle sides and all
   segments to the [contour index](../../src/geometry/contour-index.ts).
   Use the [native rational operations](../../src/geometry/clipping/rational.ts)
   for exact turns, proper crossings, ordering and vertex identity.
   Split collinear overlaps at all endpoints and discard exterior fragments.
   Sorting vertices and edges gives a repeatable local numbering.
2. Walk both sides of the resulting graph. Each directed edge continues
   clockwise from its twin, with its face on the left. Group each clockwise
   loop with the innermost strictly containing shell. Drop the unbounded
   exterior. This spike adapts the method in the [native arrangement](../../src/geometry/clipping/arrangement.ts)
   for open input segments. It imports the arithmetic, orientation helper
   and spatial index directly. It does not call the closed-profile Boolean
   selector or rely on private exports.
3. Triangulate each face with its holes. Subtract a local origin exactly
   before converting the coordinates to doubles. Check corner counts and
   orientation, retry once if necessary, then restore straight boundary
   chains. A closed interior cut has an outer face with a hole and a
   separate inner face that fills it.
4. [Audit](./audit.mjs) the result using the original exact points. Clip
   each input segment independently against the three half-planes and check
   the complete chain of required edges. Require positive triangle winding,
   exact area conservation, one use of each rim edge and two opposite uses
   of each internal edge. Check face boundaries, unsplit edges, crossings,
   interior overlap and the disk Euler characteristic.

## Evidence and limits

[The checks](./check.mjs) repeat each valid case with reversed triangle
winding, reversed cut directions and reversed cut order. They cover all
352 extra slider positions, 200 seeded sets of up to seven lines, 34
parallel cuts exercising the spatial index, and a narrow gap translated
by 2³⁵. Two adjacent triangles independently obtain the same rational
crossing on their shared edge. Negative controls detect wrong winding
and a missing constraint even when the total area is unchanged.

- The input consists of finite binary64 endpoints. Intersections retain
  exact rational coordinates. All triangle indices use local vertex IDs.
- Cuts must separate faces or lie along existing edges. A dangling
  interior slit or a boundary walk that repeats a vertex is rejected.
  Isolated point contacts do not generate a face.
- Earcut uses floating point. A failed retry or failed audit rejects
  the experiment. Keep the audit with the triangulation in experiments.
  Its pairwise overlap checks suit small fixtures. The 8,192-segment
  index limit includes the three sides and does not bound the number
  of intersections. This is a fixed-example viewer.
- No three-dimensional intersection construction, stitching, solid
  membership, material interpolation or Float32 mesh validation is
  attempted here.

**Next test.** Cut two adjacent, non-coplanar triangles with one plane.
Compute their shared 3D edge hit once, carry its ID through distinct
local projections, and check the matching edge chains and winding after
lifting and Float32 conversion. This isolates the main remaining seam
risk before attempting solid classification.

## Reproduce

From the library root with dependencies installed and Node 24, run

```sh
node --import tsx spikes/face-subdivision/check.mjs
node spikes/face-subdivision/build.mjs
node spikes/face-subdivision/browser.mjs
```

The build embeds the geometry code, Earcut and its license in a single
HTML file. The last command requires Playwright Chromium and checks the
viewer offline, including its controls and mobile layout.
