# Solid compilation after barycentric reuse and predicate changes

Measured on 2026-12-28 at `93459a0`. Since the [previous profile](profile-a863c48.md),
the library began [reusing barycentric weights](../solid-acceleration/weights.md)
and [simplifying box and plane tests](../solid-acceleration/predicates.md).

The flange median fell from **1.91 s to 1.68 s**. Boundary validation
remains the largest stage. Subdivision is the next largest and has
a measurable source of repeated exact orientation tests.

## Compilation time

Five plain runs per fixture including startup, in milliseconds.
Only synchronous `compileGeometry` was timed. Process CPU includes
other threads. Imports, file reads, export, hashing, rendering and
playback are excluded.

| Fixture | Previous median | New median | Change | New range | Median process CPU | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flange | 1,911.6 | 1,677.3 | −12.3% | 1,572–1,827 | 1,801 | 2,414 |
| Manifold | 702.2 | 560.3 | −20.2% | 546–648 | 677 | 884 |
| Sculpture | 143.0 | 110.7 | −22.6% | 103–169 | 171 | 186 |

All 39 builds matched the previous source and GLB SHA-256 digests,
triangle counts and all recorded structural data, including candidate,
cut, validation and timer call counts. Both sessions used Node 24.24.0
on Linux x64 and the same CPU model (Intel Core i7-8750H). The sessions
ran at different times. Warmup and host load can affect the comparison.
Use the alternating replays linked above to assess individual changes.

## Stage timers

Median percentage of elapsed compile time across five instrumented
builds. Rows have independent medians. Pair tests are part of validation.

| Work | Flange before | Flange now | Manifold now | Sculpture now |
| --- | ---: | ---: | ---: | ---: |
| Boundary validation | 34.9% | 34.2% | 37.1% | 28.2% |
| ↳ Triangle pair tests | 16.4% | 16.6% | 19.3% | 12.2% |
| Face subdivision | 15.9% | 19.5% | 16.0% | 16.6% |
| Fragment classification | 16.8% | 15.4% | 11.6% | 12.4% |
| Edge split planning | 1.6% | 1.6% | 1.3% | 1.6% |

On the flange, validation took a median 578 ms, including 277 ms
testing pairs. Pairs sharing exactly one vertex consumed 150 ms.
The operation cutting the six recesses accounted for 53.0% of the
build. Subdivision grew as a share while its median elapsed time
fell from 359 to 330 ms. The previous instrumented builds varied
from 1.99 to 2.98 s and the current ones from 1.63 to 1.86 s.

## V8 CPU samples

Shares pooled over three captures per fixture and weighted by
recorded intervals. Inclusive rows include callees and overlap.
These measurements also overlap the stage timers above.

| Function | Flange before | Flange now | Manifold now | Sculpture now |
| --- | ---: | ---: | ---: | ---: |
| Spatial query, inclusive | 9.04% | 7.57% | 5.75% | 3.35% |
| Plane distance, inclusive | 9.87% | 7.98% | 11.09% | 5.37% |
| Barycentric factors, inclusive | 7.32% | 4.56% | 4.60% | 3.32% |
| Rational rounding, self | 10.22% | 9.54% | 9.18% | 7.01% |
| Exact line side, self | 7.34% | 8.36% | 4.58% | 5.31% |
| GCD, self | 7.55% | 8.16% | 9.15% | 8.53% |
| Inspector post, self | 4.26% | 4.02% | 7.04% | 20.74% |
| Samples | 5,052 | 4,446 | 1,653 | 391 |

On the flange, 4.80 percentage points of rounding occurred under
Cartesian conversion and 2.22 under barycentric evaluation. Canonical
point reduction accounted for 5.87 points of GCD. Inlining can hide
callers. The longest flange sample interval reached 116 ms despite
the requested 1 ms interval. Inspector overhead is particularly large
on the short sculpture captures. Treat small differences cautiously.

## Next experiment

[Face subdivision](../../src/geometry/solids/subdivision.ts) caches
turn signs by ordered triple of local point indices. Cyclic permutations
preserve the sign and swapping two points negates it. Collinear triples
stay zero. An untimed pass counted cache misses and checked the sign
against the first occurrence of each unordered triple on that same face.
All three exports matched their reference digests.

| Fixture | Evaluations | Distinct triples | Potentially redundant |
| --- | ---: | ---: | ---: |
| Flange | 168,316 | 96,112 | 42.9% |
| Manifold | 47,313 | 23,669 | 50.0% |
| Sculpture | 8,247 | 3,664 | 55.6% |

Try recording the other five signs on a miss in the existing face-local
table. Compare extra writes against saved computations without sorting
on the lookup path. Keep line construction lazy and preserve the original
constraint traversal. Check ordered triangles and diagnostics across
the placement sweep. On the flange, `lineSide` under subdivision was
only 4.78% of sampled time, and constructing projected lines another
1.94%. The repeat rate measures work available for reuse. The impact
on complete builds remains open.

## Reproduction

Use the [original commands](profile-836ed12.md#reproduction) at
`93459a0`. The ignored local archive `profile-93459a0.tgz` contains
the nine V8 profiles, run data, reports and analysis scripts. Extract
both archives side by side. From the library root, with `dir` set to
the new extracted directory, run the following.

```sh
python3 "$dir/summary.py"
python3 "$dir/verify.py" "$dir/../profile-a863c48"
node --import tsx "$dir/counts.mjs" "$dir"
```

Counter columns are fixture, faces with a turn evaluation, evaluations,
distinct triples, directed lines and lines whose reverse was also built.
The instrumentation depends on the tsx output at this revision.
