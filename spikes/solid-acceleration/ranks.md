# Pruning exact turns during solid subdivision

At `58ed6a3`, two faces with 108 and 111 points accounted for 205,396
of the flange's 378,630 fresh projected orientation tests. The main
cost was asking whether another point lay on a candidate diagonal.
On those two faces that question alone produced 134,443 cache misses.

## What changed

[GEO-R127 and GEO-R128](../../spec/1250-static-solid-booleans.md) keep
the same graph construction, diagonal order and final audit.

- Keep the original XYZ order for splitting constraints. Sort those
  indices again by Y on XY projections or by Z on XZ and YZ projections.
  Use exact cross multiplication. A stable sort preserves XYZ order on
  ties, even when an edge is parallel to an axis.
- An interior point must be strictly between the endpoints in both
  orders. On a segment, a varying coordinate interpolates strictly
  and a constant one defers to the next coordinate. The intersection
  of two properly crossing segments would be interior to both. Their
  open rank intervals must therefore overlap in both orders. The
  intersection itself need not have an integer rank. Surviving tests
  still use exact homogeneous signs.
- Visit existing segments newest first and test the candidate's two
  endpoints against the existing directed line first. This reuses
  cached signs across candidates. Only strict straddling requires the
  second pair of signs. Constraint insertion and tie choices are unchanged.

The second sort adds O(n log n) comparisons and O(n) rank storage on
a face with n points. Each segment stores two additional integer ranks.
The worst case still permits many overlapping candidates. The 128-point
limit and cubic turn cache are unchanged.

## Fresh orientation tests

Each count measures a call to `lineSide` after the turn cache misses.
The two large faces are included in the flange total.

| Input | Subdivisions | Previous | Current | Fewer tests |
| --- | ---: | ---: | ---: | ---: |
| Flange | 920 | 378,630 | 168,316 | 55.5% |
| Flange faces over 100 points | 2 | 205,396 | 57,907 | 71.8% |
| Manifold | 309 | 63,216 | 47,313 | 25.2% |
| Sculpture | 50 | 13,375 | 8,247 | 38.3% |

A separate counter attributed the first use of each sign to a phase.

| Flange phase | All before | All after | Large faces before | Large faces after |
| --- | ---: | ---: | ---: | ---: |
| Point on open segment | 206,047 | 62,997 | 134,443 | 32,348 |
| Proper crossing | 125,124 | 53,778 | 65,826 | 20,636 |
| Enumerating triangles | 47,459 | 51,541 | 5,127 | 4,923 |

Fewer signs are computed before triangle enumeration. This leaves
some extra cache misses in the last phase.

### Alternative considered

Deferring point-on-segment checks until after crossing tests helped
on the two large faces. Combined with testing existing lines first,
it took 86,665 fresh turns there. On a 100-spoke fan with collinear
tips it increased fresh turns from 51,657 to 217,668. That variant
also exceeded the existing 32-point rim test's budget. The implemented
version keeps the point check first.

## Timing

Node 24.24.0 on Linux x64. Each replay uses the same captured arguments
for both versions, verifies ordered results outside the timer and warms
both paths before timing. Each column gives the mean of eight passes
across two processes, alternating the execution order. The two large
faces also appear in the full flange group.

| Subdivision replay | Previous ms | Current ms | Less time |
| --- | ---: | ---: | ---: |
| Flange | 470.05 | 342.93 | 27.0% |
| Flange faces over 100 points | 158.12 | 75.86 | 52.0% |
| Manifold | 107.65 | 96.78 | 10.1% |
| Sculpture | 21.34 | 19.46 | 8.8% |

For complete builds each process ran both versions twice, including
the first compile. The second process reversed the order. The timer
covers only `compileGeometry`, excluding module loading and GLB export.

| Complete build | Previous median (range), ms | Current median (range), ms |
| --- | ---: | ---: |
| Flange | 2,377 (2,145–2,601) | 2,246 (2,018–2,516) |
| Manifold | 699 (655–762) | 677 (649–733) |
| Sculpture | 125 (115–131) | 119 (113–127) |

The flange median fell by 5.5%. All whole-build ranges overlap, so
the isolated replays give a better indication of the change in
subdivision cost. Counts measure avoided predicates, while elapsed
times also include the extra sort and interval checks.

## Verification

The replay compared the ordered tuples of every nontrivial subdivision
in the three fixtures. Whole builds compared exported GLBs byte for
byte. The [placement sweep](../solid-placements/README.md) matched all
400 operations on 100 placements, including 351 outputs, 21 construction
rejections, 28 conversion rejections and all repair decisions. All
280 available volume identities passed.

An additional comparison used five plane orientations and both
windings on nine inputs, including a 128-point rim, a fan, two grids
and a crossing less than one binary64 step from a tie. All 70 accepted
results retained tuple identities and order. The other cases retained
ten point-limit and ten crossing errors.

The [tagged tests](../../test/conformance/geometry/solid-subdivision.test.ts)
include a 24-cut comb. Its 97 triangles keep the same ordered vertex
indices with 10,786 fresh turns, down from 22,851.

## Replay

Run from the library root with Node 24 and `58ed6a3` in local Git
history. The control swaps only the subdivision function. The counter
hook is installed only with `--counts`. Run timings sequentially.

```sh
node --import tsx spikes/solid-acceleration/ranks.mjs --ranks --counts
node --import tsx spikes/solid-acceleration/ranks.mjs --ranks
node --import tsx spikes/solid-acceleration/filter.mjs --ranks
node --import tsx spikes/solid-acceleration/ranks.mjs --ranks
node --import tsx spikes/solid-acceleration/filter.mjs --ranks --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-ranks > ranks.jsonl
```
