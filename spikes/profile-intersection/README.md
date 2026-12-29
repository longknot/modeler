# Profile intersection experiment

Open [index.html](index.html) directly in a browser. The file is self-contained and works offline. This experiment runs entirely under `spikes/`. It uses Modeler's existing evaluator and geometry compiler. No Boolean keywords or operators have been added to MDG.

## Try it

1. Start with **Two circles**. Drag either letter, or use the controls to translate, rotate and scale each profile independently. Switch between intersection, union and A minus B. The two boundary crossings stay in place as the filled region changes.
2. Select **Contacts only**, expand the inspector and press **Swap A ↔ B**. For intersection the area stays the same. The local axes change because the first operand supplies the outgoing tangent.
3. Choose **Split ring** and **Rim sites**. Change the site count and orbit the solid. Both pieces get a full set of placements. Try **Offset hole** to see a clockwise inner loop and **Leaf cut** to see a sampled Bézier profile.
4. Try **Tangent circles** and switch to union. Two regions meeting at just one point cannot be passed to the existing compound capper. **Shared edge** demonstrates a contact interval. **Coincident rings** exercises complete overlap.
5. Download the MDG and open it in the playground. It contains ordinary baked coordinates. To change the input shapes or operation, change the experiment and export again.

## Findings

**Separate the contacts, filled region and sampled frames.** A contained disk can produce a filled intersection with zero boundary crossings. Tangent disks can have one contact with zero filled area. Overlapping edges yield intervals with no unique placement. These cases would be ambiguous if every operation returned one flat track.

The experiment emits each output loop as its own `CONTOUR` in a capped `SECTION`. Modeler sweeps that profile with `LINETO(SECTION)`. The preview uses the resulting triangle positions from `compileGeometry()` with a software depth buffer, flat shading and analytical markers. The exported scene uses Modeler's regular camera, shading and `BALL` geometry.

Two ordinary MDG tracks demonstrate different consumers of the same calculation. The export includes the selected placement rule when it has sites.

```mdg
// With Contacts only, use the isolated boundary events.
rule PEARLS * CONTACTS { BALL {z .65 s .05} }

// With Rim sites, use the arc-length samples instead.
// rule PEARLS * SITES { BALL {z .65 s .036} }
```

These tracks are suitable for distributing objects. Connecting their frames into a continuous path would bridge separate loops. A future sweep or animation consumer should select a loop and define its start, traversal and timing explicitly.

| Example | Isolated contacts | Result | Measured area |
| --- | ---: | --- | ---: |
| Two circles, intersection | 2 | One lens | 1.226875 |
| Split ring, intersection | 4 | Two separate regions | 0.581087 |
| Leaf cut, difference | 2 | One curved cutout | 1.261873 |
| Offset hole, difference | 0 | One opening | 2.354513 |
| Shared edge, union | 0 | Two rectangles joined along one edge | 5.200000 |

The analytic unit-circle lens at center spacing 1 has area `2π/3 − √3/2 ≈ 1.228370`. With 96 polygon edges per circle the error is about 0.12%. Increasing the number of rim sites changes placement density alone. Improving geometric accuracy requires finer input contours.

## Method and limits

- [model.mjs](model.mjs) evaluates five fixed MDG profiles including a concave star, a ring and a two-segment `BEZIERTO` leaf. The experiment operates on the resulting XY polygons. Each operand has simple loops with material on their left.
- [planar.mjs](planar.mjs) splits both boundaries at segment intersections and endpoints of coincident intervals. Winding at the midpoint classifies the other operand on unshared spans. On shared spans both orientations are known. Applying the Boolean operation to each side selects the edges that separate filled from empty space.
- Each kept edge runs with material on its left. Outer loops run counterclockwise and holes clockwise. Samples start at the leftmost vertex, breaking ties by lowest Y. Sites divide each loop into equal arc lengths, excluding the duplicate endpoint. X follows the outgoing edge, Y points left and Z points out of the plane. At isolated contacts the frame comes from A. Swapping operands can change both contact order and orientation.
- The calculation uses pairwise segment comparisons, floating-point predicates and a fixed vertex merge tolerance of 1e-9 in the demo's small coordinate range. It assumes valid, pre-oriented input. Very close contacts, tiny fragments and large coordinate ranges need more robust treatment. The export is disabled for empty regions, ambiguous junctions and failed extrusions.
- No arbitrary source import, self-intersecting operands, persistent animated correspondence, mesh slicing, three-dimensional Booleans or projected silhouette reconstruction are included. A separate visual hull experiment would be needed for The Shadow Sculptor.

## Reproduce

From the library root with dependencies installed, run

```sh
node --import tsx spikes/profile-intersection/check.mjs
node spikes/profile-intersection/build.mjs
node --import tsx spikes/profile-intersection/browser.mjs
```

The first command checks the examples, cap areas, exported frame positions and orientations, and 125 transformed pairs with area and occupancy checks. The second rebuilds the standalone HTML from the current library and demo sources using esbuild. The last requires local Playwright Chromium and checks offline interaction, small-screen layout and compilation of an actual download.

Relevant contracts are [compound profiles](../../spec/0300-compound-line-profiles.md), [profile curves](../../spec/1010-bezier-profiles.md) and [frame iteration](../../spec/0040-evaluator.md). Any production extension needs a separate design and approved specification.
