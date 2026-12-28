# Which check should reject a diagonal first?

The [turn reuse experiment](turns.md) left 44,806 fresh orientation
tests in the two largest flange faces. A diagonal can be invalid for
two independent reasons. It can pass through an existing point, or it
can properly cross an edge already in the graph.

## Where the work went

The original algorithm checked for interior points first. On the two
faces, 5,265 of the 5,778 candidates with unconnected endpoints were
rejected by a crossing (91.1%). Just 105 were rejected by a point.

| Points on face | Added | Through a point | Blocked by an edge | Fresh point tests before a crossing rejection |
| ---: | ---: | ---: | ---: | ---: |
| 108 | 201 | 51 | 2,571 | 13,832 |
| 111 | 207 | 54 | 2,694 | 14,875 |

The last column counts cache misses during point scans of candidates
later rejected by a crossing. They account for 28,707 of 44,806 tests
(64.1%). Some of those signs help later queries, so skipping these
scans cannot save the full count.

## Comparing three policies

[GEO-R134](../../spec/1250-static-solid-booleans.md) starts each face
by checking points first. After a rejection, try the test that rejected
the last diagonal first. Keep the preference after a success or a
duplicate. This takes one local flag. The order of candidate diagonals
and the exact acceptance conditions are unchanged. Constraint splitting
and its error handling remain separate.

Fresh turn evaluations across the entire subdivision include constraint
processing and triangle emission. The flange includes both large faces.

| Input | Points first | Crossings first | Adaptive |
| --- | ---: | ---: | ---: |
| Flange, 108 points | 21,879 | 11,275 | 11,176 |
| Flange, 111 points | 22,927 | 11,412 | 11,308 |
| Entire flange | 96,112 | 62,618 | 61,073 |
| Manifold | 23,669 | 15,380 | 14,966 |
| Sculpture | 3,664 | 3,263 | 3,251 |
| 128-point split rim | 16,000 | 23,749 | 16,000 |
| 24-cut comb | 8,768 | 4,404 | 4,115 |

On the combined large faces, adaptive ordering cut fresh turns by
49.8%. Only 29 fresh point tests preceded crossing rejections. On
the rim, all 7,875 rejected candidates passed through other points.
Always checking crossings first would increase visited segment records
from 23,750 to 1,031,750. Adaptive ordering retained 23,750 visits.

The choice is a heuristic. Alternating rejection causes could make it
guess wrong repeatedly. Worst-case complexity stays the same. A
candidate with both defects can change its recorded reason, as in the
comb, without changing the graph.

## Timing and verification

The subdivision replay compared ordered triangle lists outside the
timed interval. The table gives medians over eight runs per version
in two processes. Complete builds used two more processes with opposite
starting orders. Each warmed both versions once, then ran three symmetric
cycles for 12 measurements per version. GLB export and comparison were
outside the timer.

| Measurement | Original ms | Adaptive ms | Change |
| --- | ---: | ---: | ---: |
| Two largest flange faces | 83.97 | 43.76 | −47.9% |
| Flange subdivision | 334.95 | 255.41 | −23.7% |
| Manifold subdivision | 82.74 | 71.59 | −13.5% |
| Sculpture subdivision | 15.61 | 15.16 | −2.9% |
| Flange compilation | 1,808.05 | 1,844.50 | +2.0% |
| Manifold compilation | 622.65 | 583.60 | −6.3% |
| Sculpture compilation | 108.70 | 104.80 | −3.6% |

The two large faces took 70–92 ms before and 39–53 ms after. Complete
flange builds varied from 1,544 to 3,228 ms before and 1,566 to
2,502 ms after. The local improvement supports keeping the change.
Whole-build ranges overlapped on every fixture, so the overall effect
remains uncertain.

All ordered subdivisions and three GLBs matched. Across 100 placements
all 400 Boolean operations matched the baseline, including 351 outputs,
21 construction rejections, 28 conversion rejections and the same repair
decisions. All 280 available volume checks passed.

## Reproduction

Run from the library root with Node 24.24.0 and local commit `d0edf62`.
The [counter](diagonal-rejection.mjs) installs temporary hooks for all
three policies and compares each ordered triangle list with that
commit. Timing processes run without counters.

```sh
node --import tsx spikes/solid-acceleration/diagonal-rejection.mjs --blocking
node --import tsx spikes/solid-acceleration/ranks.mjs --blocking
node --import tsx spikes/solid-acceleration/filter.mjs --blocking --repeat
node --import tsx spikes/solid-acceleration/ranks.mjs --blocking
node --import tsx spikes/solid-acceleration/filter.mjs --blocking --repeat --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-blocking
```
