# Surface intersections

Open [index.html](index.html) directly in a browser. The demo is self-contained and runs offline. All inputs are MDG models compiled with the existing `compileGeometry()` API. Intersection, frame construction, rendering and export live in this spike. No new parser syntax is required.

## Try it

1. **Offset pipes** starts with a weld along one nonplanar loop. Drag to orbit, scroll to zoom, then select **Isolate seam**. Compare **A normal**, **Bisector** and **Min. twist**. Watch the green axis and the signed roll chart. Play the blue rider or scrub through four seconds.
2. **Two spheres** gives a nearly circular loop. Choose **Rivets** and **A normal**. Swap A and B to change the attachment surface and reverse the direction. Move B to X = 1.5 for an isolated touch, above 1.5 for separation, or to −0.5 for coincident surfaces.
3. **Crossed pipes** has two junctions, marked in pink. Choose one of four open arcs. The rider stops at the endpoint. Give one pipe a small Z offset to break the symmetry and change connectivity.
4. **Sphere and torus** has two disjoint closed loops. **Vase and pipe** uses the hollow Bézier gallery vase without its display disc. Four loops trace the two walls on entry and exit. Other components appear in white.
5. Download the selected curve as ordinary MDG. The file draws the chosen tube, weld or rivets and a moving rider. Uncomment the `FIRST` and `SECOND` calls inside `DISPLAY` to include the input meshes. The path is baked. Editing the input rules in the download does not recompute the intersection.

## Results

| Default example | Curves | Junctions | Triangle pairs tested | Polyline lengths |
| --- | --- | ---: | ---: | --- |
| Offset pipes | 1 loop | 0 | 656 | 6.41343 |
| Two spheres | 1 loop | 0 | 1,468 | 5.41439 |
| Crossed pipes | 4 arcs | 2 | 1,504 | 2.59669 each |
| Sphere and torus | 2 loops | 0 | 3,585 | 6.29278, 6.02202 |
| Vase and pipe | 4 loops | 0 | 62,934 | 2.74164, 2.73417, 2.73062, 2.71658 |

For two unit spheres a unit apart, the analytic circle has radius √3/2 and circumference π√3 ≈ 5.44140. The mesh intersection is about 0.50% shorter. Increasing **Steps** resamples the extracted polygonal line. Higher input tessellation is needed to improve the underlying intersection.

### Orientation and closure

Local Z (blue) is the chord tangent. Y (green) is the up direction perpendicular to Z. X (red) completes a right-handed frame. The chart measures the signed angle between the transported previous Y axis and the next Y axis about the new tangent. The vertical scale fits each mode with a minimum range of ±1°. The peak label gives the absolute maximum.

| Frame selection | Construction | Peak absolute roll per step on offset pipes, 48 intervals |
| --- | --- | ---: |
| A normal | Project the interpolated first surface normal perpendicular to the tangent | 5.78° |
| Bisector | Project the sum of the two unit surface normals | 4.26° |
| Min. twist | Start at A normal, parallel transport between tangent directions, then close the frame | 0.96° |

On that loop the uncorrected transported frame needs a **−46.05°** roll to close. Applying the correction in equal increments across the loop gives a continuous periodic frame with a small, nonzero roll at every step. This makes the asymmetric weld profile particularly useful for testing. A circular tube can hide twist.

### Implications for MDG

A mesh intersection can be empty, an isolated contact, a graph of curves or an overlapping patch. The equal crossed pipes can be described analytically by two intersecting ellipses, but a graph vertex of degree four has no unique continuation. The experiment stops there and lets the user choose an arc. A future language operation should keep that connectivity until the caller selects a path.

Geometry, traversal and orientation are separate decisions. The default orientation order gives a useful convention for rivets. A bisector suits the weld. Transport with closure correction is useful when smooth motion matters more than alignment to either surface. Swapping the operands preserves the curve geometry while reversing regular traversal and changing the reference surface.

## Method and limits

- [models.mjs](models.mjs) builds two independently transformed meshes. Pipes are capped cylinders. The torus and vase are swept profiles. The spherical mesh uses Modeler's standard BALL tessellation.
- [intersect.mjs](intersect.mjs) builds a bounding volume hierarchy for each mesh. Candidate triangle pairs are clipped to each other's planes. Overlap of their intervals on the common line gives a segment or contact. Interpolated mesh normals are carried with both endpoints.
- Nearby endpoints are welded by spatial hashing. Duplicate edges collapse. Walks stop at junctions, preserving open arcs and independent loops. Loop seams start at a lexicographic minimum. The path direction is selected by accumulated agreement with the cross product of the normals. Sorting uses length, then length-weighted center to distinguish the equal arcs. This ordering is deterministic for the examples. It does not track persistent identities through topology changes.
- [frames.mjs](frames.mjs) samples by polyline arc length. Open paths have one more placement than intervals. Closed paths omit the repeated endpoint for rivets and include it for playback. The frame uses a transported or auxiliary up direction when the requested projection vanishes. Near reversals can be rejected.
- [export.mjs](export.mjs) converts successive absolute poses into relative LINETO transforms for sweeps. Rivets use `rule RESULT * SITES` and the rider uses `rule RIDER : TRAVEL`. Both the preview and the downloadable scene interpolate position linearly and orientation by Modeler's quaternion interpolation.
- [view.mjs](view.mjs) uses a software depth buffer per input and a highlighted reconstruction layer. Transparency blends the nearest surface from each operand. Curves, frame axes and rider remain visible through the meshes for inspection.
- The solver uses floating-point predicates at the scale of these examples. Plane tolerance is 2e−7 and endpoint welding distance is 1.5e−6 model units. Nearby contacts can merge. Coplanar interior overlap blocks the result. Grazing contact, coincident edges, sharp normal discontinuities and nonmanifold inputs need further study. Large profile radii can self-intersect. The experiment does not repair meshes, compute solid Booleans or guarantee fabrication geometry.

## Reproduce

From the library root with dependencies installed, run

```sh
node --import tsx spikes/surface-intersection/check.mjs
node spikes/surface-intersection/build.mjs
node --import tsx spikes/surface-intersection/browser.mjs
```

The numerical checks exercise the five examples, tangent and coincident spheres, all 12 component choices in three orientation modes and operand reversal. They compile 45 animated exports covering the first component of each example in every orientation and reconstruction mode. They compare sweep poses, rivet directions and rider poses including between-key times. The final command uses local Playwright Chromium offline and checks interaction, diagnostics, responsive layout and an actual MDG download. Rebuild the standalone file after editing the sources.
