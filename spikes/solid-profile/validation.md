# How much does flange validation cost?

[Flange fixture](../../test/fixtures/models/solid-flange.mdg) · [Baseline profiler](README.md) · [Experiment](validation.mjs)

**The median fell from 14.68 s to 3.62 s** on the fixed flange.
Skipping the six within-boundary triangle-pair scans accounted for
10.83 s of the 11.06 s difference, about 98% of the observed savings.
The remaining omissions saved another 0.22 s. Concentrate on making
pair validation cheaper while retaining its guarantees.

The current spike checks the [GEO-R115 layout](../solid-acceleration/README.md#single-loop-cap-follow-up)
and its 2,414-triangle GLB. Use the script and library at `cd1588e`
to replay the 2,978-triangle baseline below.

## Measured times

Seconds per compile on the engine at `d280551`. The timer excludes
one 13.71 s warm-up from the statistics. All 20 measured exports
matched the validated GLB byte for byte.

| Configuration | Round 1 | Round 2 | Round 3 | Round 4 | Median | Time saved | Speedup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 13.837 | 14.458 | 14.900 | 15.194 | 14.679 | — | 1.00× |
| Skip coplanar overlap checks | 6.825 | 6.901 | 9.383 | 8.487 | 7.694 | 47.6% | 1.91× |
| Pair checks only after rounding | 5.361 | 5.448 | 5.574 | 5.989 | 5.511 | 62.5% | 2.66× |
| Skip all six pair scans | 3.813 | 3.819 | 3.872 | 4.132 | 3.845 | 73.8% | 3.82× |
| Minimal checks | 3.598 | 3.608 | 3.636 | 3.888 | 3.622 | 75.3% | 4.05× |

The coplanar experiment still pays for finding candidates and determining
coplanarity. Its range was the widest. The minimal configuration cut
wall time by 74–76% in each individual round. These savings quantify
the cost of removing work on this model. A correct replacement would
still have to certify the geometry.

## Which stages benefit?

Median elapsed seconds, including the validation left in each stage.

| Configuration | Three inputs | Drill | Cut recesses | Float32 output | Other |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full | 0.382 | 2.927 | 9.102 | 2.051 | 0.029 |
| Skip coplanar overlap checks | 0.192 | 1.637 | 4.630 | 1.077 | 0.027 |
| Pair checks only after rounding | 0.088 | 0.861 | 2.560 | 1.977 | 0.027 |
| Skip all six pair scans | 0.090 | 0.899 | 2.511 | 0.333 | 0.028 |
| Minimal checks | 0.091 | 0.831 | 2.411 | 0.278 | 0.027 |

The counterbores remain the most expensive stage. A separate minimal-mode
CPU capture recorded 3,679 samples. The table weights them by measured
interval, assigning each sample to the first matching stack below.
No sample included `checkPair`. The residual group includes inspector
overhead and unrecognized or inlined frames.

| Stack | Sampled time |
| --- | ---: |
| Face subdivision (`subdivide`) | 32.92% |
| Fragment classification (`winding`) | 29.38% |
| Edge split planning (`planEdgeSplits`) | 3.00% |
| Cross-operand intersection (`meet`) | 11.25% |
| Rounded output (`solidBuffers`) | 7.95% |
| Input preparation (`prepareSolid`) | 2.46% |
| Garbage collection | 1.73% |
| Remaining samples | 11.31% |

## Scope of the experiment

The benchmark runs the same two subtractions on the same MDG input.
A process-local loader changes three in-memory modules, with assertions
on the transformed source and on the number of validation passes. The
library, public API, package and production checks stay unchanged.

These are separate configurations compared against the full baseline.
A pair scan searches for self-intersections within one boundary. All
configurations still intersect faces across the two Boolean operands.

| Configuration | Pair scans | Work omitted |
| --- | ---: | --- |
| `full` | 6 | None. The three inputs, two exact cuts and Float32 result each get a boundary audit. |
| `coplanarOff` | 6 | After `meet` identifies a common plane, skip vertex containment and edge crossing tests for that pair. |
| `roundedPairsOnly` | 1 | Skip pair scans on the three inputs and the two exact cut results. Keep the entire rounded audit. |
| `pairsOff` | 0 | Skip all six pair scans. Keep connectivity, orientation, shell, volume and other checks. |
| `minimal` | 0 | Also bypass both exact cut-result boundary validations and the entire Float32 audit, including any diagonal retry it would trigger. |

Even the last configuration keeps the work required to generate the
mesh. Input preparation corrects the winding of 480 triangles across
the blank and cutters. Input topology and shell orientation, exact
intersection, subdivision, fragment selection, local construction guards,
size limits, attribute interpolation and edge contraction remain active.
Contraction takes the final result from 2,998 exact to 2,978 output faces.

The digest comparison applies to this one valid flange. The experiment
cannot establish that another input is valid. For example, a triangle fan
on a planar cap can fold back over itself with unchanged edge incidence
and signed volume. Disabling checks can admit those overlaps, let an
invalid intermediate solid enter the next cut or miss a new intersection
introduced by Float32 rounding. Keep full validation in production.

## Measurement method

The benchmark uses Node 24.24.0 on Linux x64 and the existing tsx loader.
It times synchronous `compileGeometry` only. Imports, fixture reads, GLB
export, digest verification and file writes are outside that interval.
All five configurations share the same process, hooks and stage timers.
Exclude one full warm-up. Measure four rounds with reversed and rotated
orders. Use medians of four wall times and compare each with the full
median from this same series. Individual stage medians need not sum to
the median compile time.

The runner checks six face counts per compile and compares every GLB
with the SHA-256 digest of the previously validated 160,772-byte file.
It accepts only the recorded fixture. Run the separate V8 capture in a
fresh process to avoid sampling overhead in the timing series.

```sh
out=$(mktemp -d)
node --import tsx spikes/solid-profile/validation.mjs "$out"
node --import tsx spikes/solid-profile/validation.mjs "$out" --cpu
```

The timing series writes `validation.json`. Round zero is the warm-up.
The second command warms up minimal mode, then writes `minimal.cpuprofile`
with a requested 1 ms interval. Changes to the source, fixture or loader
may require updating the spike. Investigate any output mismatch before
drawing conclusions about savings.
