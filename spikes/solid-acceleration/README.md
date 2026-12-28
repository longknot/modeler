# How triangulation affects solid Boolean costs

**Try changing the layout of cap triangles first.** On the counterbored
flange, changing only the starting blank's triangulation, with the same
188 faces, nearly halved the number of candidate pairs on the finished
solid. Removing unnecessary diagonals between cuts had an even larger
effect. Tighter spatial bounds helped independently.

This is a research spike on library commit `7f55a91`, using Node 24.24.0
on Linux x64. No library behavior or specifications changed. See the
[earlier validation measurements](../solid-profile/validation.md).

## Control for triangle count

[triangulateProfile](../../src/geometry/index.ts#L1361) restarts its ear
search at index zero after every clip. On the convex blank this produces
a fan across each cap. A vertex shared by d triangles alone accounts
for d(d−1)/2 candidate pairs. Even perfect spatial bounds cannot reject
two triangles sharing a vertex as disjoint.

[blank.mjs](blank.mjs) retriangulates the prepared blank with the
existing compound cap triangulator. Both cutters, both subtraction
algorithms and all validation stay the same. No result is simplified.
The columns count exact faces, the largest number of triangles
incident on one vertex and the number of pairs returned by FaceIndex.

| Stage | Original faces | New faces | Original maximum | New maximum | Original pairs | New pairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blank | 188 | 188 | 49 | 12 | 4,146 | 1,880 |
| After through-holes | 1,248 | 1,008 | 96 | 32 | 42,168 | 16,346 |
| After counterbores | 2,998 | 2,574 | 135 | 58 | 90,926 | 46,836 |

The fan makes many long internal diagonals available to intersect the
cutters. The changed mesh has 14% fewer final triangles and 48% fewer
candidate pairs. This control also retriangulates the blank's wall quads
and may change face order. It does not isolate a particular ear heuristic.

## Spatial bounds with the original triangulation

The engine already has a [median-split bounding-box tree](../../src/geometry/solids/spatial.ts).
The following counts are for the exact, completed meshes, before
Float32 conversion. Each extra filter starts with the same closed,
axis-aligned bounding box (AABB) candidates. Counts are original face
pairs remaining after the filter.

| Mesh | AABB | Shared vertex | Sphere | Four child boxes | Diagonals | Both box refinements |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flange | 90,926 | 40,202 | 90,926 | 68,894 | 56,054 | 54,293 |
| Manifold | 15,567 | 10,004 | 15,565 | 12,980 | 12,620 | 12,106 |
| Sculpture | 1,523 | 1,229 | 1,519 | 1,387 | 1,346 | 1,329 |

- **Centroid and radius.** A sphere centered on the centroid and
  extending to the furthest vertex is loose for thin triangles.
  This floating-point count is exploratory only. A plane normal can
  still help identify coplanar regions.
- **Midpoint splitting.** Divide each triangle once into four child
  boxes for lookup only. The flange produced 298,431 child-box hits
  before deduplication. Selective subdivision of large faces remains
  untested. Avoid adding real edges just to improve lookup.
- **Diagonal directions.** Add bounds on x+y, x−y, x+z, x−z, y+z and y−z.
  Together with the coordinate axes these give 18 supporting planes
  (18-DOP). Compute each projected numerator exactly before monotone
  binary64 rounding. Reject only strict separation. Preserve touching
  intervals and original candidate order. Cache per vertex and face.
- **Sweep, sorting and hierarchical grids.** With the same final AABB
  overlap predicate and deduplication these change the work of finding
  candidates, leaving the same pairs to test. A sweep on projected
  edges within a planar region is a different algorithm and could
  avoid many tests. A grid with tighter triangle coverage could help
  too. Neither was benchmarked here.
- **Hough transform.** The meshes already provide exact faces and indexed
  adjacency. Start from a seed face and test the opposite vertex of each
  adjacent triangle against its plane. This avoids angular buckets,
  distance tolerances and grouping unrelated parallel surfaces.

[filter.mjs](filter.mjs) adds the diagonal rejection after the current
query for boundary validation only. The library's query contract remains
unchanged outside the process. A production version should retain the
SPEC-1250 face index and apply the rejection in the validator after
specification and regression work. The timing includes compileGeometry,
with all validation stages, excluding import, file reads and GLB export.
Each filtered export matched the original bytes.

| Model | Stock runs (s) | Diagonal runs (s) | Reduction in mean |
| --- | --- | --- | ---: |
| Flange | 14.034, 13.910 | 10.264, 10.409 | 26.0% |
| Manifold | 2.531, 2.477 | 2.344, 2.385 | 5.6% |
| Sculpture | 0.354, 0.352 | 0.343, 0.332 | 4.5% |

## Remove diagonals between cuts

[regions.mjs](regions.mjs) walks through shared edges within one source
mesh and material. It joins exactly coplanar faces, traces their oriented
outlines, preserves holes and drops straight-through points only when
no adjacent patch needs them. It projects along the largest normal
component and uses the library's existing compound cap triangulation.
The original exact vertices are used for geometric checks.

| Exact mesh | Planar regions | Original faces | Retriangulated faces | Original pairs | New pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drilled flange | 146 | 1,248 | 600 | 42,168 | 7,296 |
| Finished flange | 248 | 2,998 | 984 | 90,926 | 11,468 |
| Manifold | 99 | 1,016 | 396 | 15,567 | 4,302 |
| Sculpture | 24 | 186 | 80 | 1,523 | 614 |

The 984-face result is a **postprocessing** measurement. It pays the
original cost of both cuts. To test whether the first cut carries
unnecessary work forward, [chain.mjs](chain.mjs) merges only the drilled
result and runs the normal second cut on the 600-face intermediate.
This produces **1,796 exact faces and 23,969 AABB pairs** before rounding,
or 19,507 pairs with diagonal rejection. The rounded output has 1,780
triangles, compared with 2,978 originally.

Elapsed seconds from prepared operands through both differences and
solidBuffers, including the cost of rebuilding and fully validating
the intermediate where indicated. This timing excludes MDG compilation
and preparation of the operands. Two batches each ran in forward and reverse order. The second
batch also compared the exact outlines and material assignments after
each timed chain.

| Configuration | Pass 1 | Reverse 1 | Pass 2 | Reverse 2 | Median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 13.511 | 16.206 | 14.982 | 15.324 | 15.153 |
| Diagonal bounds | 10.827 | 11.786 | 11.400 | 10.677 | 11.114 |
| Merge after first cut | 6.727 | 8.439 | 6.344 | 8.057 | 7.392 |
| Merge and diagonal bounds | 5.453 | 5.617 | 5.379 | 5.482 | 5.468 |

The merge and its extra boundary audit cost 0.223–0.344 s. A small sample
and varying host speed make these directional results. They show a benefit
from removing diagonals after the first cut. They do not measure an engine
which postpones triangulation throughout.

## Correctness and next steps

The geometry experiment checks exact volume, shell depth and genus,
oriented outlines with material assignments, exact triangle orientation,
full boundary validation and successful Float32 conversion. It uses
fresh flat attributes where triangles cross old diagonals. It does not
preserve or test arbitrary interpolated normals, UVs, colors, weights,
original face identities or byte-identical exports for the merged path.
It assumes simple patch loops and explicitly assigned materials. Three
fixtures cannot establish compatibility across the placement sweep.

1. Test alternative ear selection on convex planar solid caps with
   constant attributes. Measure peak vertex incidence and the number of
   intersection segments as well as total time. Keep the existing path
   for incompatible attributes and compare acceptance and diagnostics on
   the [placement sweep](../solid-placements/README.md).
2. Exercise diagonal rejection on adversarial ties, near contacts,
   rotated meshes and rejected inputs. Require byte parity on successes.
3. For longer chains, investigate carrying planar outlines and their
   attribute seams through multiple operations. Keep original
   triangulation wherever interpolation would change. Compare against
   the cost of the simpler intermediate merge measured here.

## Replay

Run sequentially from the library root with Node 24 and existing dependencies.
Only deserialize the scratch data generated by this checkout.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/capture.mjs "$dir"
node --import tsx spikes/solid-acceleration/compare.mjs "$dir"
node --import tsx spikes/solid-acceleration/blank.mjs "$dir"
node --import tsx spikes/solid-acceleration/candidates.mjs "$dir" flange manifold shadows blank compact
node --import tsx spikes/solid-acceleration/filter.mjs
node --import tsx spikes/solid-acceleration/chain.mjs "$dir"
```

The candidate script prints meshes in file order. The chain script prints
the two settings, intermediate, exact and rounded triangle counts, then
milliseconds for drilling, merging, counterboring, rounding and the total.
