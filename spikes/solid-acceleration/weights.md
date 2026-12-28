# Barycentric reuse during solid buffer conversion

The [CPU profile](../solid-profile/profile-a863c48.md) found that
barycentric interpolation occupied 7.32% of sampled flange time,
including its callees. Subdividing a source triangle can emit the
same exact vertex repeatedly in that triangle's local basis.

| Model | Output corners | Distinct pairs | Repeated evaluations avoided |
| --- | ---: | ---: | ---: |
| Flange | 7,242 | 3,712 | 3,530 |
| Manifold | 2,652 | 1,410 | 1,242 |
| Sculpture | 558 | 286 | 272 |
| Uncut sphere | 2,880 | 2,880 | 0 |

## Scope of reuse

[GEO-R130](../../spec/1250-static-solid-booleans.md) uses the original
ordered corner triple and the exact local vertex as reference keys.
A position alone cannot identify its triangle basis. A shared
vertex can have different colors, weights or normals on opposite
sides of a seam.

The first lookup runs the original exact subarea checks and rounding.
Later uses of the same pair reuse just the three factors. Each corner
still reads its own attributes and applies winding, placement and
normal fallback. The table lasts one conversion and stores at most
one entry per emitted corner. An uncut mesh pays for lookups and
allocations even when it cannot reuse any factors.

## Timings

Linux x64 with Node 24.24.0. For each fixture the replay captures
the solid and placement at the buffer conversion boundary, warms
both paths, and compares every buffer after each timed conversion.
The values below are medians of eight passes per version across two
processes. They include Float32 conversion, validation and packing.

| Buffer conversion | Direct ms | Cached ms | Change |
| --- | ---: | ---: | ---: |
| Flange | 431.71 | 345.80 | −19.9% |
| Manifold | 146.75 | 117.73 | −19.8% |
| Sculpture | 26.75 | 19.46 | −27.3% |
| Uncut sphere | 74.92 | 74.06 | −1.1% |

For the cut models even the slowest cached pass was faster than the
fastest direct pass. The sphere ranges overlap and show no clear
benefit or penalty. Reuse adds temporary memory proportional to
the number of distinct pairs. Peak memory was not measured.

The first complete-build comparison was mixed. Four calls per version
included the first compile, reversing the starting order in the second
process. Median flange time rose from 2,061 to 2,646 ms and manifold
time from 643 to 719 ms. Sculpture time was 118 versus 117 ms.
Cached flange builds ranged from 1,911 to 3,133 ms.

To investigate the apparent slowdown, a second comparison used one
process, warmed each fixture with direct, cached, cached, direct
compiles, then timed four cycles alternating which version went first.
Every run checked the GLB bytes after timing.

| Warm compile | Direct ms | Cached ms | Direct CPU ms | Cached CPU ms |
| --- | ---: | ---: | ---: | ---: |
| Flange | 1,966 | 1,810 | 1,954 | 1,839 |
| Manifold | 648 | 610 | 658 | 611 |
| Sculpture | 127 | 128 | 130 | 129 |

These are medians of eight runs per version. The initial slowdown
did not persist. Keep the change for its consistent reduction in
conversion cost. Whole-build variability precludes a reliable
percentage improvement for the entire pipeline.

## Verification

The [placement comparison](../solid-placements/README.md) runs four
operations on each of 100 operand placements. The direct and cached
paths matched on 351 outputs, 21 construction rejections, 28 conversion
rejections and every diagonal repair decision. All 280 available volume
identities passed. The three profiled models produced identical GLB
bytes across modes.

[Regression tests](../../test/conformance/geometry/solid-booleans.test.ts)
check evaluation counts across consecutive conversions, face-specific
colors and weights, and an outside-source error after earlier faces
have already visited the same vertices.

## Replay

Run sequentially from the library root with Node 24 and tsx. The
in-memory control switches the factor lookup between direct and cached
evaluation. Both use the same arithmetic and validation code.

```sh
node --import tsx spikes/solid-acceleration/weights-control.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --weights
node --import tsx spikes/solid-acceleration/weights-control.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --weights --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-weights > weights.jsonl
```
