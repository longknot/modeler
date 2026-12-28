# Solid compilation after triangle-plane reuse

Measured on 2026-12-28 at `836ed12`, after [GEO-R124](../solid-acceleration/sections.md).

The flange takes **2.29 seconds** to compile. Cutting the six recesses
takes about half the build. Boundary validation is still the largest
measured category across the whole build, but horizontal coplanar pairs
without shared vertices account for just **2.6%**. I would test a simpler
exact point comparison next.

## Plain builds

Five sequential calls to `compileGeometry` per fixture. Times in milliseconds
include the first call. Process CPU includes work on other threads.

| Fixture | Median elapsed | Range | Median process CPU | Exact faces | Output triangles | GLB SHA-256 prefix |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Flange | 2,288 | 2,195–2,393 | 2,429 | 2,418 | 2,414 | `f0bdb6ac2c21` |
| Manifold | 728 | 680–817 | 867 | 884 | 884 | `e880edb2b39d` |
| Sculpture (shadows) | 168 | 150–216 | 230 | 186 | 186 | `8fb0081fc0e0` |

All 13 runs per fixture produced the same GLB digest across all three
modes. The [original flange profile](results.md) produced 2,978 output
triangles. Geometry and several algorithms changed since then, so these
two snapshots cannot isolate the speedup of any single change.

## Where the time goes

The five instrumented flange builds took a median of 2,184 ms. Preparing
the inputs took 5.7%, drilling 22.2%, cutting the recesses 52.3% and
converting and validating the output 18.7%. The remainder includes MDG
evaluation. The following table groups work across those stages.
Each cell is an independent median of within-run shares.

| Work | Flange | Manifold | Sculpture |
| --- | ---: | ---: | ---: |
| All boundary validation | 33.0% | 37.2% | 29.8% |
| ↳ Triangle pair checks | 15.7% | 18.0% | 10.5% |
| ↳ Other boundary work | 18.0% | 18.9% | 19.6% |
| Face subdivision | 19.6% | 14.9% | 14.5% |
| Fragment classification | 14.2% | 11.0% | 13.3% |
| Edge split planning | 3.9% | 5.2% | 5.4% |

Pair checks and other boundary work are components of the first row.
Other boundary work includes face construction, topology, spatial queries
and volume checks. The table leaves out work outside these timers.

The flange made **86,143 same-boundary pair checks** across six audits.
Of these, 62,585 were resolved through a single shared vertex (7.8% of
the build), 10,116 through a shared edge (0.7%), 6,859 were separated
on the general path (4.5%), 6,573 were horizontal coplanar pairs (2.6%)
and 10 were other coplanar pairs. Separately, the two cuts examined
2,350 cross-operand candidates. The second cut alone tested 1,734.

## CPU attribution

Self time as a percentage of the total recorded V8 sample intervals.
These rows describe work already included in the stage timings.

| Function | Flange | Manifold | Sculpture |
| --- | ---: | ---: | ---: |
| `offset` in exact.ts | 12.08% | 10.85% | 6.48% |
| `rounded` in rational.ts | 11.73% | 13.23% | 9.08% |
| `lineSide` in rational.ts | 10.50% | 4.93% | 4.16% |
| `gcd` in rational.ts | 8.68% | 10.30% | 8.18% |
| Anonymous functions in spatial.ts | 7.42% | 7.33% | 4.41% |
| Garbage collector | 2.96% | 3.90% | 4.94% |
| Inspector `post` | 2.86% | 6.52% | 17.80% |
| Samples | 6,070 | 2,017 | 496 |

The sculpture's short captures are particularly sensitive to profiler
overhead. Use plain runs for elapsed times. Optimized V8 code can omit
caller frames, so use instrumented timers for whole stages.

Looking up the flange call stacks gives four useful distinctions.

- Of the 12.08% in `offset`, 5.34 percentage points came from plane
  distances, 4.62 from point comparisons and 1.88 from normals.
- Of the 11.73% in rational rounding, 5.95 points came through Cartesian
  conversion (including 3.22 for face construction), 3.58 through
  barycentric interpolation and 1.26 through diagonal bounds.
- Of the 10.50% in `lineSide`, 7.85 points came from subdivision.
  Faces with 108 and 111 points accounted for 205,396 of 378,630
  fresh orientation tests. This concentration makes [subdivision](../solid-acceleration/subdivision.md)
  especially interesting for the flange.
- Of the 8.68% in GCD, 7.05 points came through point canonicalization.
  Edge split planning alone accounted for 2.39 of those points. All
  2,310 points canonicalized there had already been canonicalized by
  the Boolean operation. Any reuse must still handle independent callers
  passing unreduced points.

## First experiment to try

See the [subsequent implementation and timing results](../solid-acceleration/order.md)
for both early exit and reuse of canonical split events.

[The solid comparator](../../src/geometry/solids/exact.ts) computes all
three homogeneous differences before testing X, Y and Z in order.
[Edge split planning](../../src/geometry/solids/edge-splits.ts) already
stops on the first nonzero difference. Test sharing that implementation.
A separate untimed pass counted the first deciding coordinate for each
call to `exact.ts`'s comparator and checked the same GLB digest.

| Fixture | X | Y | Z | Equal | Differences now | With early exit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flange | 43,798 | 12 | 3,816 | 0 | 142,878 | 55,270 |
| Manifold | 16,505 | 167 | 1,102 | 0 | 53,322 | 20,145 |
| Sculpture | 2,256 | 0 | 205 | 12 | 7,419 | 2,907 |

That would avoid 61.3% of the flange comparator's coordinate differences.
The whole-build opportunity is much smaller. Only 4.62% of sampled time
was spent in `offset` under `compare`. Measure the actual effect with
alternating builds and check equal points, large weights, ordered
intersections, rejection diagnostics and the placement sweep.

## Reproduction

Linux x64, Intel Core i7-8750H, Node 24.24.0, TypeScript via tsx.
Run from the library root. Each mode starts a fresh process. Only the
synchronous compile is timed. Reads, imports, GLB export, hashing,
rendering and playback are excluded. CPU mode requests a 1 ms interval
and pools all three captures weighted by their recorded time deltas.
Stage mode installs timers in memory. The generated reports give means
and raw run times. This summary uses medians for elapsed times and
stage shares.

```sh
out=$(mktemp -d)
for name in flange manifold shadows; do
  dir="$out/$name"
  mkdir -p "$dir"
  input="test/fixtures/models/solid-$name.mdg"
  node --import tsx spikes/solid-profile/run.mjs plain "$dir/plain" 5 "$input"
  node --import tsx spikes/solid-profile/run.mjs cpu "$dir/cpu" 3 "$input"
  node --import tsx spikes/solid-profile/run.mjs stages "$dir/stages" 5 "$input"
  node spikes/solid-profile/report.mjs "$dir" > "$dir/report.md"
done
```

The accompanying local archive contains all nine V8 profiles, the run
data, per-fixture reports and the untimed counter script. To repeat the
counts, run `node --import tsx /path/to/counts.mjs "$out"` from the
library root. The counter hooks depend on tsx output at this revision.
