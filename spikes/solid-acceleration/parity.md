# Exact ray parity for fragment classification

The flange build at `d126122` spent 773 ms of 3,169 ms in fragment
classification. A separate V8 profile attributed 748 ms to stacks
containing `winding`, including 493 ms in homogeneous offsets, cross
products and dot products. The classifier first checks for a shared
surface patch. For other samples it determines whether the point is
inside the opposite solid by counting forward crossings modulo two.
The same parity routine determines shell nesting during boundary audits.

## Workload

A separate instrumented build visited 6,532 fragment samples and made
6,604 parity queries including shell nesting. The first direction
(1, 0, 0) completed all but seven queries. The remaining seven completed
on (1, 1, 1). The two directions visited 53,111 and 266 face candidates
respectively. Of these, 21,695 required a forward hit test.

## Projection

For direction (1, k, k²), use (Y − kX, Z − k²X, W) on homogeneous
points. Translating along the ray leaves the two Cartesian values
unchanged. For k = 0 this simply keeps Y and Z. The projected orientation
of the triangle has the sign of its normal dotted with the direction.
Compare that sign with the three planar edge turns at the projected ray
origin. This avoids constructing a large 3D intersection point.

The signed plane test still excludes hits behind the origin and at
the origin. Parallel faces in the same plane still trigger a retry.
Exclude points outside the triangle before checking for zero turns.
A point on the extension of an edge can be outside another edge.
Only an actual boundary hit restarts the parity count in the next
direction. Shared patch ownership and the spatial queries are unchanged.

A prototype that cached projected edge equations for the first direction
saved about 40 ms more on this workload. GEO-R120 keeps the uncached
version to avoid per-index storage and a second path for retries.

## Measurements

The isolated replay records the arguments to both parity callers once
and times the checks in alternating order. All 6,604 decisions matched.
Across four passes per method, the previous mean was 645.6 ms and the
projected mean was 228.0 ms. This includes the ray query and excludes
fragment sampling, the separate shared-patch test and the rest of the
compiler. Complete builds also produced identical GLB bytes for each
fixture.

Two complete benchmark series gave four timed compilations per method.
Each series ran the previous method first and last. Export and source
reads are outside the timer. The flange control included an unusually
slow first build in the second series, so the table reports medians
and full ranges in milliseconds.

| Fixture | Previous median (range) | Projected median (range) |
| --- | ---: | ---: |
| Flange | 3,062 (2,748–8,957) | 2,573 (2,414–2,764) |
| Manifold | 974 (873–1,078) | 822 (798–895) |
| Sculpture | 159 (151–194) | 158 (132–174) |

The flange and manifold medians fell by about 16%. The sculpture
difference was small relative to variation. Timing depends on host load.

The placement sweep matched all 400 operations on exact solids, sources,
buffers and diagnostics. Both methods emitted 351 results and rejected
21 during construction and 28 during conversion. The same 79 operations
attempted diagonal repair. All 280 available volume checks passed.

In the two subsequent flange profiles, validation of the 2,418-face
exact boundary took 713 and 1,479 ms. Its largest pair category was
22,935 single-vertex contacts resolved by the existing shortcut.
Measure repeated plane evaluations in these checks before adding more
storage or changing the classification algorithm.

## Replay

From the library root with Node 24 and commit `d126122` available in
local Git history, run these separately. The comparison harness reads
the pinned implementation of `inside` and substitutes it for both callers.
All other predicates use current code. The Node type-stripping warning
applies only to loading the historical source for comparison.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/parity.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --parity
node --import tsx spikes/solid-profile/run.mjs stages "$dir/stages" 1
node --import tsx spikes/solid-placements/run.mjs --compare-parity > "$dir/placements.jsonl"
```
