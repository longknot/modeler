# Exact subdivision of cut faces

See [pruning exact turns](ranks.md) for the later second rank filter,
segment traversal changes and timings on the two largest faces.

After the coplanar boundary check at `2cb893d`, subdivision took 2.34 s
of a 4.89 s instrumented flange build. A separate V8 profile attributed
2.28 s to stacks containing `subdivide`. Within those stacks, homogeneous
offsets, cross products and dot products accounted for 1.87 s combined.
The time includes both the drill cut and the subsequent recess cut.

## Where the arithmetic went

Of the 1,912 faces visited, 920 needed triangulation. Two had 111 and
108 distinct points. Together those two faces required 657,039 of the
998,110 fresh orientation evaluations. A small number of faces with many
constraints therefore had an outsized effect on the total.

GEO-R119 retains the same graph construction. It changes how the
subdivider answers its orientation and intersection questions.

1. Project once per face using the cyclic projection from GEO-R118.
   Reuse a directed line across queries against different vertices.
   The sign of the selected normal component accounts for winding.
2. Sort point indices by exact XYZ order once. The first coordinate
   in which two endpoints differ varies strictly along the segment.
   Therefore an interior point must be strictly between the endpoints
   in that order. Exclude out-of-range points before testing collinearity.
3. Store the open rank interval of each connected segment. Disjoint
   intervals rule out a proper crossing. Intervals (0, 2) and (1, 3)
   overlap even though no integer rank lies inside both. The intersection
   point need not be an existing vertex. Check such pairs exactly.

| Work on the flange | Previous | GEO-R119 |
| --- | ---: | ---: |
| Calls to the local turn test | 3,482,588 | 1,070,006 |
| Fresh exact evaluations | 998,110 | 378,630 |
| Fresh evaluations on the two largest faces | 657,039 | 205,396 |
| Projected lines formed | — | 36,011 |

These counts come from instrumenting the turn entry and cache misses
separately from timing. The per-face line table can grow quadratically.
The existing cubic byte table for turn signs and the 128-point limit
are unchanged. Both tables are local to one subdivision. Overlapping
rank intervals can still leave many exact tests. The ordering of
diagonals uses the original 3D lengths, including ties.

## Verification

Replaying the same 920 nontrivial flange subdivisions in one process
gave identical ordered fragments. The two passes of the previous method
took 3.55 and 3.28 s. The projected method took 0.88 and 0.71 s. The
order was projected, previous, previous, projected. The 4.3× ratio of
means applies only to subdivision. These times exclude the spatial
index, intersections, winding classification and boundary validation.

The placement comparison matched all 400 operations on exact solids,
source data, buffers and diagnostics. There were 351 outputs, 21
construction rejections and 28 conversion rejections. All 280 available
volume identities passed. The same 79 cases attempted diagonal repair.
All three fixture GLBs were byte-identical across implementations.

## Complete compilation

Two runs of the comparison harness timed four builds per mode in total.
Each run used the previous method first and last. Export was outside the
timer. These timings varied widely, including on the unchanged parts of
the pipeline. Treat the observed reductions as local measurements.

| Fixture | Previous mean (range), s | Projected mean (range), s |
| --- | ---: | ---: |
| Flange | 8.29 (7.64–8.68) | 4.92 (3.64–7.67) |
| Manifold | 3.56 (2.76–5.61) | 1.55 (1.12–2.31) |
| Sculpture | 0.354 (0.290–0.406) | 0.245 (0.201–0.300) |

Two separate instrumented flange builds spent 0.69 and 1.16 s on
subdivision and 1.06 and 1.46 s on fragment classification. Investigate
point location and winding next. Keep exact handling near seams and
shared patches.

## Replay

Use Node 24 from the library root with commit `2cb893d` available locally.
The comparison harness loads only the previous subdivision module from
Git. It keeps the rest of the library, including the boundary checker,
fixed. Run timings sequentially on an idle machine.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/filter.mjs --subdivision
node --import tsx spikes/solid-profile/run.mjs stages "$dir/stages" 1
node --import tsx spikes/solid-profile/run.mjs cpu "$dir/cpu" 1
node --import tsx spikes/solid-placements/run.mjs --compare-subdivision > "$dir/placements.jsonl"
```
