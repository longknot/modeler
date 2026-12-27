# Across the fold

Open [index.html](index.html) directly in a browser. Drag the fold or use
the arrow keys, move the plane, and compare the two projections. **Oblique
fold** shows a rounding disagreement. **Float32 collapse** shows a case
where even a shared vertex cannot preserve the geometry.

## Question and result

Can two non-coplanar triangles cut by one plane be triangulated in different
projections and still share an identical boundary in a non-indexed Float32
mesh? Yes for the tested folds, provided the resulting positions remain
representable as distinct, correctly oriented triangles.

**Compute the intersection once per source edge in 3D.** Keep that identity
through both local subdivisions. Round the shared position when expanding
the output streams. Earcut can triangulate the planar pieces. It has no
information about the other face or the identity of its vertices.

In the first example, the cutting plane is `-x + 3y + 2z = -4`. It crosses
AB at `P = (-1/3, -5/3, 1/3)`. Each face becomes three triangles. The XY
and YZ lifts recover exactly the same P. If we first round each projection
to Float32 and solve for its missing component, the two X values differ
by `2^-25` model units, one Float32 step here. The table shows the values
because the gap is too small to see at the scale of the drawing.

## Experiment

1. Start with two oriented faces ABC and BAD. Store each input number
   exactly as a binary rational. Classify the four corners against the
   plane. Reuse an on-plane endpoint and assign one ID per crossing of
   an undirected source edge. A cut along AB keeps AB intact.
2. On each face drop the largest normal component in magnitude. Pass
   reduced rational coordinates to the [planar subdivision spike](../face-subdivision/).
   Its exact audit checks boundary and cut coverage, area, triangle
   orientation and overlap after triangulation.
3. Solve the face plane for each missing component and require the exact
   lifted point to match a registered 3D vertex. Restore the source winding.
   Inspect the emitted triangle edges for the cut and for opposite boundary
   chains A → P → B and B → P → A, or the unsplit edge in both directions.
4. Convert each registered point via binary64 to Float32 and expand the
   triangles into separate XYZ buffers. Check the bits at every corner,
   finite values, distinct IDs remaining distinct, and positive signed
   area relative to each original normal. The viewer draws the construction
   in SVG and flags unsafe Float32 output. These checks run in memory.

## Evidence

With seed 173, perturb the four corners, permute the axes and cut each of
500 folds twice using the same numerator `k` between 1 and 30. All 500
use different projection axes on the two faces. Repeat with reversed
winding and reversed face visitation.

| Position along AB | Different Float32 copies after rounding each projection first | Different copies with shared 3D positions |
| --- | ---: | ---: |
| k/32 | 0 / 500 | 0 / 500 |
| k/31 | 217 / 500 | 0 / 500 |

These counts describe this deterministic input family. The k/32 points are
exactly representable in Float32 here. The comparison isolates the effect
of rounding before the lift. It does not estimate a failure rate for real
meshes or for implementations that retain doubles during the lift.

All seven examples passed the exact checks at all 97 slider positions.
Of 679 outputs, 657 passed Float32 checks. The 22 rejections all came from
the fold translated by `2^24` along Y. Twelve merged distinct IDs and ten
lost area or orientation. At the initial offset, `16777217` rounds to
`16777216` and P lands on A. The checks also detect deliberately flipped
triangles, same-direction seams and a one-bit mutation of one copy of P.

## Limits and next step

The patch has an open outer boundary. The experiment assumes known shared
IDs, one plane and at most one segment per face. It rejects a coplanar
face, a degenerate triangle or a zero plane normal. It does not resolve
coplanar overlap, classify solids, prove global manifoldness after rounding,
or exercise a GPU. No production code, API or dependency changes.

Next, cut a closed tetrahedron with a plane. Recover the ordered section
loop from the split faces, cap both halves and check opposite incidence
on every edge, positive volume and conservation of total volume. This
tests whether local seam agreement extends to a closed result before
introducing a second mesh.

## Reproduce from the library root

Run with the library dependencies installed. The last two commands require
Playwright Chromium. Both generated viewers work offline.

```sh
node --import tsx spikes/face-subdivision/check.mjs
node --import tsx spikes/folded-seam/check.mjs
node spikes/face-subdivision/build.mjs
node spikes/folded-seam/build.mjs
node spikes/face-subdivision/browser.mjs
node spikes/folded-seam/browser.mjs
```
