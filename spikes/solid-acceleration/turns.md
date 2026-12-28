# Reusing exact orientations in face subdivision

The [CPU profile](../solid-profile/profile-93459a0.md) counted repeated
evaluations of the same three points in different orders. The existing
[rank filters](ranks.md) avoid many tests before the first lookup.
[GEO-R133](../../spec/1250-static-solid-booleans.md) addresses the
surviving tests.

## Why the result can be reused

The orientation is the sign of a determinant of three homogeneous
points multiplied by the projected face winding. Rotating the three
rows preserves the determinant. Exchanging any two rows negates it.
The winding factor is constant within one subdivision.

For a fresh result s, write 2 + s for all three cyclic permutations
and 2 − s for the reversed ones. The bias reserves zero for an unknown
entry and stores collinearity as 2. A hit still takes one indexed
lookup. This adds five byte writes per miss, including some entries
that will never be read. The existing n³-byte table remains local to
one face, at most 2 MiB for 128 points. Directed projected lines are
still computed lazily. Constraint order and validation are unchanged.

## Measurements

The control loads the original subdivider at `ab7d327` and uses the
same working tree for its dependencies. A separate counting process
intercepts `lineSide`. Counts agree with the distinct triples from the
earlier profile. The two large faces are included in the flange total.

| Input | Subdivisions | Original tests | Updated tests | Fewer tests |
| --- | ---: | ---: | ---: | ---: |
| Flange | 920 | 168,316 | 96,112 | 42.9% |
| Flange faces over 100 points | 2 | 57,907 | 44,806 | 22.6% |
| Manifold | 309 | 47,313 | 23,669 | 50.0% |
| Sculpture | 50 | 8,247 | 3,664 | 55.6% |

The replay runs both versions on identical nontrivial subdivisions and
compares the ordered triangles outside the timed interval. Each median
covers eight runs per version across two processes with symmetric
ordering. Complete compilation uses two more processes with opposite
starting orders. Each warms both versions once, then runs three
symmetric cycles for 12 measurements per version across both processes.
GLB export and comparison are outside the timed interval.

| Median elapsed time | Original ms | Updated ms | Change |
| --- | ---: | ---: | ---: |
| Flange subdivision | 373.01 | 281.39 | −24.6% |
| Flange faces over 100 points | 80.62 | 72.16 | −10.5% |
| Manifold subdivision | 105.91 | 82.80 | −21.8% |
| Sculpture subdivision | 19.16 | 14.88 | −22.3% |
| Flange compilation | 1,695.90 | 1,669.40 | −1.6% |
| Manifold compilation | 558.35 | 574.50 | +2.9% |
| Sculpture compilation | 98.40 | 100.50 | +2.1% |

Keep the change for its subdivision savings without additional table
space. Even the slowest flange replay (322 ms) beat the fastest
original (334 ms). Complete builds had overlapping ranges for each
fixture. The manifold, for example, took 544–594 ms before and
518–636 ms after. These measurements establish no consistent
whole-build speedup. Replay retains face inputs and runs subdivisions
back to back, so its absolute savings cannot be subtracted from
the complete compile time.

The two largest flange faces still account for 46.6% of the remaining
tests. Investigate how many of those tests are spent rejecting candidate
diagonals before changing the traversal or the cache again.

All ordered triangle replays and three GLB exports matched. Across
100 placements all 400 operations matched the reference, including
351 outputs, 21 construction rejections, 28 conversion rejections,
repair decisions and all 280 available volume identities.

## Reproduction

Run from the library root with Node 24.24.0 and local Git history.

```sh
node --import tsx spikes/solid-acceleration/ranks.mjs --turns --counts
node --import tsx spikes/solid-acceleration/ranks.mjs --turns
node --import tsx spikes/solid-acceleration/ranks.mjs --turns
node --import tsx spikes/solid-acceleration/filter.mjs --turns --repeat
node --import tsx spikes/solid-acceleration/filter.mjs --turns --repeat --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-turns
```
