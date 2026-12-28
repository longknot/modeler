# Exact ordering and canonical edge splits

The [December 28 profile](../solid-profile/profile-836ed12.md) identified
two repeated calculations in the solid Boolean path. [SPEC-1250](../../spec/1250-static-solid-booleans.md)
covers the changes in GEO-R125 and GEO-R126.

1. For positive homogeneous weights, the first nonzero cross-multiplied
   coordinate difference decides the XYZ order. The shared comparator
   now stops there. Full displacement vectors are still needed for
   normals and plane distances.
2. The cut producer already reduces both endpoints before using them
   as keys. Its typed events supply those same tuples to the split
   planner. This avoids a second reduction and allocation per accepted
   split event, including duplicate reports. Ordinary three-argument
   calls still reduce their inputs. Both paths validate indices and
   denominators before sharing split points across incident faces.

The counts below follow from the previous profile's deciding-axis
histograms and counts of already reduced events. The coordinates refer
to the old `exact.ts` comparator alone. The old planner already stopped
at the first difference.

| Fixture | Coordinate differences before | After | Repeated reductions avoided |
| --- | ---: | ---: | ---: |
| Flange | 142,878 | 55,270 | 2,310 |
| Manifold | 53,322 | 20,145 | 744 |
| Sculpture | 7,419 | 2,907 | 200 |

## Timing

Timed on Linux x64. For the flange replay, each process collected
the actual triangle pairs and both operand plans for each cut, warmed
both implementations, then alternated the order of timed calls.
Across two processes each version ran eight times. The numbers are
elapsed milliseconds for a complete pass over the captured inputs.

| Flange replay | Calls per pass | Previous mean | New mean | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Triangle intersections | 15,792 | 203.3 | 161.0 | 21% |
| Edge split planning | 4 | 101.7 | 32.0 | 69% |

These are separate replays of the affected routines. Whole-build
measurements below include the rest of the geometry pipeline. Four
processes each ran both versions in forward and reverse order. Two
started with the previous version and two with the new one. All eight
runs per version are included, including first calls.

| Complete build | Previous median (range), ms | New median (range), ms |
| --- | ---: | ---: |
| Flange | 2,924 (2,204–5,202) | 2,546 (2,155–5,031) |
| Manifold | 915 (634–1,460) | 808 (648–1,130) |
| Sculpture | 151 (112–285) | 145 (113–191) |

All three medians fell. The ranges overlap substantially, especially
for the flange. The isolated timings provide stronger evidence for
the two local improvements. Further sampling under stable machine
load would be needed to estimate a reliable end-to-end speedup.

## Equivalence

All triangle intersections and ordered split plans matched the
reference, as did the exported GLB bytes for all three fixtures.
The [placement sweep](../solid-placements/README.md) agreed on 400
operations over 100 operand placements, including exact vertices,
faces, source provenance, shell data, volumes, output buffers and
diagnostics. There were 351 successful conversions, 21 construction
rejections and 28 conversion rejections. All 280 available volume
identities passed. Comparing the per-operation retry records with the
previous sweep also gave the same 79 proposed diagonal repairs and
13 attempts without a proposal.

## Reproduction

Run sequentially from the library root with Node 24.24.0, tsx and
`2ec133e` in local Git history. The comparison hook substitutes the
previous intersection routine, direct comparator and edge planner in
memory. The original planner ignores the extra argument. Each replay
checks every output against the previous algorithm outside the timed
region. Whole builds time `compileGeometry` and compare exported GLBs
afterwards.

```sh
for round in 1 2; do
  node --import tsx spikes/solid-acceleration/order-control.mjs
  node --import tsx spikes/solid-acceleration/filter.mjs --order
done
for round in 3 4; do
  node --import tsx spikes/solid-acceleration/filter.mjs --order --reverse
done
node --import tsx spikes/solid-placements/run.mjs --compare-order > order.jsonl
```
