# Plane signs at shared vertices

On the exact flange boundary at `6ef2df2`, 28,572 of 33,878 candidate
pairs share at least one vertex. Counting the shared-contact predicate's
plane evaluations by face and vertex identity showed that nearly half
repeated a previous evaluation. This count excludes any work in the
general checker after a shortcut declines a pair.

| Final exact boundary | Sign requests | All repeats | Repeats against current query face | Peak entries for one face |
| --- | ---: | ---: | ---: | ---: |
| Flange | 64,293 | 30,681 | 25,141 | 63 |
| Manifold | 21,872 | 10,486 | 8,176 | 38 |
| Sculpture | 2,861 | 1,368 | 1,014 | 17 |

GEO-R121 keeps one map for the current query face. Reverse tests use
the other face's plane directly. The map stores just the sign, including
zero, and keys by vertex tuple identity. The next query face clears it.
The flange therefore avoids 25,141 evaluations while storing at most 63
entries at once. A cache covering both directions across the boundary
would hold 33,612 distinct entries for only 5,540 additional hits.

## Two ways to reduce the remaining work

GEO-R122 uses the same cyclic projection and strict exterior predicate
for coplanar shared edges, shared vertices and disjoint index sets.
For example, the flange has 13,191 coplanar single-vertex contacts and
2,190 coplanar shared edges. A zero sign still cannot establish strict
separation.

GEO-R123 handles a different case. Two triangles in distinct planes share
a vertex P. Neither triangle lies strictly on one side of the other's
plane. Each triangle therefore meets the planes' intersection line in a
segment starting at P. Opposite directions mean P is the only contact.
The existing four plane signs determine the two directions, even when
a triangle edge lies on the intersection line. See the [sign derivation
in SPEC-1250](../../spec/1250-static-solid-booleans.md#opposite-intersection-rays).
For coincident rays the general check still supplies the original error.

This resolved the remaining 2,010 incident flange pairs, 744 manifold
pairs and 126 sculpture pairs. In the 6,972-pair fan the previous 3,840
proofs still held and 1,980 additional pairs passed early. The same 1,068
pairs failed. A separate comparison generated 624 directed triangles
from the origin and two noncollinear points on the surrounding 3×3×3
grid. Among the 149,952 ordered pairs sharing only the origin with
noncoplanar sections on both sides or touching an edge, 98,592 separated
and 51,360 intersected beyond the origin. Every decision matched the
general checker.

## Isolated timings

The comparison replays the same ordered incident pairs after candidate
generation. Each mode warms up once. The means below include two passes
in forward then reverse mode order. Uncached includes both new geometric
tests. Each cached pass starts with an empty map.

| Boundary | Previous (ms) | Uncached (ms) | Cached (ms) |
| --- | ---: | ---: | ---: |
| Flange | 220.25 | 113.89 | 96.94 |
| Manifold | 92.36 | 45.60 | 35.84 |
| Sculpture | 17.98 | 9.21 | 6.70 |

## Complete builds

Two series ran the previous checker first and last, with the current
checker twice in between. The table shows medians and ranges over
four builds per version. Source reads and GLB export were outside the
timer. Host load varied and the ranges overlap, so the isolated checks
give better evidence of where time was saved.

| Scene | Previous median (range), ms | Current median (range), ms |
| --- | ---: | ---: |
| Flange | 3,101 (2,436–3,973) | 2,494 (2,321–2,936) |
| Manifold | 979 (802–1,138) | 845 (731–972) |
| Sculpture | 160 (131–258) | 138 (127–172) |

All three GLBs matched byte for byte. The placement sweep matched all
400 operations on exact solids, sources, buffers and diagnostics. There
were 351 outputs, 21 construction rejections, 28 conversion rejections
and 79 repair attempts. All 280 available volume checks passed.

## Replay

Run sequentially from the library root with Node 24 and commit `6ef2df2`
available locally. Deserialize only the captures made by this checkout.
The comparison harness loads the historical contact predicates in the
benchmark process. The library has no runtime switch.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/capture.mjs "$dir"
node --import tsx spikes/solid-acceleration/adjacency.mjs "$dir"
node --import tsx spikes/solid-acceleration/signs.mjs "$dir"
node --import tsx spikes/solid-acceleration/filter.mjs --signs
node --import tsx spikes/solid-profile/run.mjs stages "$dir/stages" 1
node --import tsx spikes/solid-placements/run.mjs --compare-signs > "$dir/placements.jsonl"
```
