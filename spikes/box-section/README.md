# Cutting a triangulated box

Open [index.html](index.html) offline. Choose **Hexagon with six extra
points** and toggle **Flip diagonals**. The box and plane stay fixed.
The same hexagon needs either four or ten triangles per cap, depending
on how the six original faces were triangulated. Teal dots mark the
extra vertices that a cap must share with the outer surface.

Drag the model or use the arrow keys to rotate. **Separate** moves the
pieces for display only. **Plane offset** adjusts `h` in `n · p = h` in
quarter steps. The offset is a geometric distance only for unit `n`.

## Why keep a vertex on a straight line?

The centre cut of a 6 × 6 × 6 cube produces a square. Each side crosses a
face diagonal, so the surrounding mesh has two edges along each side.
A cap formed from only the four corners creates four T-junctions.

| Cap on the negative half | Boundary vertices | Cap triangles | Unpaired edges | Signed volume |
| --- | ---: | ---: | ---: | ---: |
| Corners only, negative control | 4 | 2 | 12 | 108 |
| All crossings restored | 8 | 6 | 0 | 108 |

Each T-junction contributes one long edge and two short edges. The
unmatched edges occupy the same line and can look sealed on screen.
The volume check alone misses this error. The test deliberately constructs
the first cap and requires the edge audit to reject it.

## Construction

The box supplies eight shared corner IDs and twelve outward triangles.
One bit per face chooses the diagonal. The shared [tetrahedron section
code](../tetra-section/section.mjs) now accepts a convex surface with a
single section loop. It reuses exact 3D intersections from the
[folded seam](../folded-seam/) and splits each source triangle in its
own projection. No angle sort or proximity weld is needed.

1. Walk the unmatched edges on each side and verify opposite loops.
   Find a noncollinear third vertex to define the projection. The first
   three IDs on the loop sometimes lie on a straight line.
2. Orient the projected loop counterclockwise. The [planar triangulator](../face-subdivision/)
   records the collinear chains, sends just the corners to Earcut, then
   splits the triangles along the omitted chains. Check for exactly
   `rim length − 2` cap triangles using all rim IDs.
3. Reverse the same triangles on the other half. Check opposite edge
   incidence, Euler characteristic, outward orientation, convexity and
   positive signed volume. Recheck the expanded Float32 streams for
   bit identity, collapse, orientation, closure and positive volume.

For each input diagonal with endpoints strictly on opposite sides, the tests
require a distinct restored vertex lying exactly on both the diagonal and
the section plane. No extra restored vertices may remain.

For the integer fixtures, the tests compute both expected volumes
directly from the bounds and the plane, independently of any mesh.
Reflect negative axes so the plane coefficients are nonnegative.
After translating to the lower corner, the cut bounds a simplex in the
active axes. Inclusion–exclusion subtracts portions beyond the upper
bounds. Axes parallel to the plane contribute their full width.
Scale the plane by four to keep all quarter-step offsets integral.

## Evidence

- All 64 diagonal layouts for each of five cuts passed. In 128 of the
  320 trials the first three rim points were collinear.
- All 1,552 slider positions across eight presets and two diagonal
  layouts passed exact checks. The translated example at `2^25` produced
  six world-space Float32 rejections. Subtracting a shared origin before
  conversion recovered the exact volume of each half in the local buffer check.
- With seed 731, 250 generated integer boxes were each tested twice,
  reversing the plane and flipping all diagonals on the second run.
  Exact piece volumes matched the independent calculation throughout.
  All 500 rounded meshes preserved the total volume. Individual volumes
  changed in 471 runs, with maximum relative error about `3.73 × 10^-8`.
  Opposite copies of the cap cancel in the total, even if a rounded cap
  moves slightly. The exterior faces in these cases stay on the original
  representable, axis-aligned planes.

This spike tests one plane at a time on axis-aligned boxes. It assumes
known vertex IDs and does not address disconnected rims, holes, arbitrary
mesh intersections or GPU transforms. No production code or dependencies
changed. The next experiment could clip a box by successive half-spaces,
carrying exact coordinates and only the active vertex IDs into each
subsequent cut. Check volume and closure after each step and compare
different plane orders.

## Reproduce

From the library root with Node 24, the project dependencies and Playwright
Chromium installed, run

```sh
node --import tsx spikes/box-section/check.mjs
node --import tsx spikes/tetra-section/check.mjs
node spikes/box-section/build.mjs
node spikes/tetra-section/build.mjs
node spikes/box-section/browser.mjs
node spikes/tetra-section/browser.mjs
```
