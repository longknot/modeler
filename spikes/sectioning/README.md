# Plane sections

Open [index.html](index.html) directly in a browser. The demo works offline. This is a throwaway experiment with six built-in MDG models. It leaves the production parser, runtime and package dependencies unchanged.

## Try it

1. **Torus** starts with seven oblique planes. Select thumbnails 2, 3 and 5 to see a single region split in two and join again. Choose **Horizontal** for a ring with a hole, then **Vertical** for two separate disks. Both have two loops.
2. **Lathe vase** uses the gallery's Bézier profile without the display disc. Choose one plane and move **Offset** toward −90% to find the solid base. Tilt the plane to see the inside and outside join at the mouth.
3. **Linked rings** shows multiple disjoint components. **Terrain** cuts a closed height field. Select **Model** to overlay all elevation contours.
4. **Ship hull** starts with transverse planes. Choose **Ribs**, set **Planes** to 11 and **Spacing** to 8%. Orbit by dragging and zoom with the wheel. Download the reconstructed stack and open it in the playground.
5. The inspector lists the plane basis normal, position and local axes of every sample, the generated rib MDG and the input source. To draw the gold sites in Modeler, uncomment the `MARKERS` call inside `STACK` in the download. Every loop of the selected section gets its own track, so its placements can be reused with `*`.

**Cutaway** removes the side toward the viewer and shows the cap in gold. **Model** draws the curves through the whole object as a visual guide. **Ribs** compiles the exported MDG and highlights the selected midplane outline. The software preview uses its own shading. The thumbnails share a common scale, while the large 2D view fits the selected region.

Offset moves the middle plane. The minimum and maximum vertex projections correspond to −100% and +100%. Spacing is a percentage of the full projected span. Positive tilt rotates the normal from world +Y toward +Z, then yaw turns it about Y. Rib depth is in model units and each rib straddles its plane.

## What the experiment established

**Keep the plane frame, the filled region and the individual contour loops.** Two loops can mean either two outer boundaries or an outer boundary and a hole. A single sequence of poses loses this distinction. Only after selecting a loop do arc-length samples provide an unambiguous placement track.

| Model and plane | Result | Measured area |
| --- | --- | ---: |
| Unit sphere, equator | Regular 32-gon | 3.121445 |
| Torus, horizontal at center | Annulus | 4.2695 |
| Torus, vertical at center | Two disks | 0.723353 |
| Lathe vase, Y = .83 | Hollow wall with radii .86 and .78 | 0.4119 |

The sphere illustrates the accuracy limit. Its equatorial cut is about 0.64% smaller in area than a mathematical disk of radius one. Increasing the frame count only adds placements along the same polygon. Improving the section requires more detailed input triangles.

The default torus produces 1, 1, 2, 2, 1, 1 and 1 loops in plane order. A vertical cut at Z = .66 passes through a saddle point. The two branches touch and the spike rejects that single section. This is a useful test case for deciding how a future section operator should handle topology changes.

## How it works

- [models.mjs](models.mjs) supplies the MDG inputs. Modeler's existing `compileGeometry()` emits the non-indexed triangle positions. The terrain is built from a deterministic grid of explicit triangles. The vase and torus are revolved profiles. The ship is a tapered sweep of a Bézier section.
- [cuts.mjs](cuts.mjs) centers the mesh on its bounding box and welds duplicate vertices in quantized cells of width 1e-7 times the box diagonal. Collapsed triangles are discarded. The preview reports the remaining face count.
- Project the vertices once for the current orientation. At each level, classify signed heights and interpolate one shared point per crossed mesh edge. If an edge lies in the plane, keep it only when its two incident triangles extend to opposite sides. An isolated tangency encloses no area.
- Traverse the resulting degree-two graph as independent loops. Remove redundant collinear points, classify nesting by parity and orient outer loops counterclockwise and holes clockwise. Modeler's existing compound profile code checks boundaries and triangulates caps. Material is on the left of the oriented edges.
- Place the first sample at the leftmost vertex, breaking ties by lowest local Y. Space samples by polygon arc length and omit the repeated endpoint. X follows the outgoing edge, Y points left and Z is the plane normal. Neither the seam nor the loop number implies persistent identity across cuts.
- Export each nonempty level as an independent capped `LINETO` sweep of a compound `CONTOUR` profile. The enclosing rule transforms all sections from their shared local basis back to the original world coordinates.

## Limits

The method assumes closed, nonintersecting mesh shells. It does not repair nonmanifold surfaces or resolve arbitrary overlaps. Faces coincident with the plane, open paths, ambiguous branches and invalid compound profiles block the entire export. Adjust the angle or offset to move past them. Empty sections are skipped. Overlapping rib thicknesses produce a warning.

This experiment uses fixed examples, a linear triangle scan per plane and finite tolerances. It does not define a new MDG operator, interpolate between levels, track branches over time or implement general solid Booleans.

## Reproduce

From the library root with dependencies installed, run

```sh
node --import tsx spikes/sectioning/check.mjs
node spikes/sectioning/build.mjs
node --import tsx spikes/sectioning/browser.mjs
```

The numerical checks exercise 540 cuts across six models and ten orientations plus reference dimensions, exact degeneracies, deterministic repeats and exported frame transforms. They recompile the six default rib stacks, measure the cap areas and verify both faces of each rib in world coordinates. The browser check requires local Playwright Chromium and tests offline controls, diagnostics, export and narrow layout. Rebuild the standalone file after any source change.

See [compound profiles](../../spec/0300-compound-line-profiles.md), [Bézier profiles](../../spec/1010-bezier-profiles.md) and [the public API](../../spec/0100-public-api.md). Production integration requires a separate approved specification.
