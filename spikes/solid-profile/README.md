# Profiling the counterbored flange

See the [current CPU profile at `a863c48`](profile-a863c48.md) and the
[previous profile at `836ed12`](profile-836ed12.md) for all three fixtures.

## Original baseline at `6ebd102`

The main cost is **checking pairs of triangles on the same boundary**.
On this model, 98,693 checks between triangles on a common horizontal
plane consumed almost half the compilation time. I would first test a
cheaper exact overlap test for coplanar faces.

[Detailed measurements](results.md) · [MDG fixture](../../test/fixtures/models/solid-flange.mdg) · [Boundary validator](../../src/geometry/solids/boundary.ts)

See the [follow-up experiment](validation.md) for measured savings when
individual validation passes are omitted on the same flange.

## Where the time goes

The three plain compiles took 14.92–15.89 seconds (median 15.51).
The table uses six separate instrumented compiles. Each column gives
its own median, so rows need not add to the total.

| Work | Seconds | Share of compile |
| --- | ---: | ---: |
| Prepare and validate the three inputs | 0.47 | 2.8% |
| Subtract the bore and six drills | 3.14 | 19.6% |
| Subtract the six recesses | 10.20 | 61.6% |
| Convert and validate Float32 output | 2.40 | 15.4% |
| Remaining work including MDG evaluation | 0.06 | 0.3% |
| Complete instrumented compile | 16.47 | 100% |

The second cut alone consistently took 60–63% of the compile.
Measuring a complete drilled model separately also pays for drawing
and auditing that intermediate mesh. Here the exact chain draws only
the final result. Of the second cut's time, 74% went to certifying its
2,998-triangle boundary.

The following percentages overlap the stages above.

- Boundary checks consumed 74.9% of compilation. Within those checks,
  234,898 triangle pairs went through `checkPair` (70.8% of compilation).
  The corresponding V8 stack occupied 68.9% of sampled time.
- The two cuts together tested 9,798 pairs across operands. The
  234,898 figure instead counts pairs within individual boundaries after
  spatial filtering, including input checks and the rounded output.
- All coplanar pairs consumed 52.1% of compilation. The horizontal
  subset consumed 48.4% (46–50% across all six runs). Of those 98,693
  horizontal pairs, 43,126 share no vertex, 51,487 share one and
  4,080 share an edge. A shared-edge shortcut alone would miss most
  of the work.
- Subdivision consumed 8.6%, fragment classification 7.4% and edge
  split planning 0.8%. Contraction took 3.5 ms, removed 20 triangles
  and needed no diagonal retry. The rounded mesh still required
  90,716 pair checks.
- The median bit length of the homogeneous vertex weight grew from
  209 after drilling to 262 after cutting recesses. The 95th percentile
  grew from 362 to 581. The rounded mesh had a median of 26 bits.
  Exact and rounded audits checked similar numbers of pairs with
  different arithmetic costs. This correlation does not isolate a
  causal effect from differences in geometry or contact types.

## CPU evidence and next experiment

In two V8 captures, self time accumulated in `offset` (43.91%),
`dot` (14.50%) and `cross` (11.30%). The three operate on BigInts.
GCD took 1.83% and garbage collection 1.20%. These are another view
of the same work. Adding them to stage times would double-count it.

After establishing coplanarity, `checkPair` tests vertex containment
and segment crossings. Each call to `side` builds two homogeneous
offsets and a 3D cross product, then takes a dot product. For a common
horizontal plane, try a projected XY orientation sign with the normal's
Z sign and positive homogeneous weights. Benchmark the generalization
to any nonzero projection axis separately. Preserve exact zero tests,
shared vertex and edge semantics, and all existing rejection cases.

Compare accepted buffers and rejection diagnostics against the baseline
on this fixture and the [placement sweep](../solid-placements/README.md).
Keep both exact and rounded checks. Halving the horizontal pair time alone
would save about 24% of total time if every other cost stayed fixed.
This is a budget estimate, not a measured improvement.

## Reproduce

Run from the library root with Node 24 and the existing dependencies.
Choose an empty output directory. Commands run sequentially.

```sh
out=$(mktemp -d)
node --import tsx spikes/solid-profile/run.mjs plain "$out/plain" 3
node --import tsx spikes/solid-profile/run.mjs cpu "$out/cpu" 2
node --import tsx spikes/solid-profile/run.mjs stages "$out/stages" 6
node spikes/solid-profile/report.mjs "$out" > "$out/results.md"
```

Append a self-contained MDG path after each run count to profile another
static solid fixture. Use a single draw for the clearest attribution.
The observer labels operations in evaluation order. The report checks
that inputs and GLB digests match across modes and that stage counts
are stable. Use a CPU profile viewer to open the two `.cpuprofile` files.

## Measurement boundaries

- Library at `6ebd102`, Linux x64, Node 24.24.0, TypeScript via the
  existing tsx loader. Only synchronous `compileGeometry` is timed.
  Source reads, module imports, GLB export and hashing are outside.
  The runtime here differs from the earlier built ESM benchmark.
- Plain and CPU runs load untouched sources. CPU capture uses the
  built-in inspector with a requested 1 ms interval. Weight samples by
  recorded time deltas. V8 may omit optimized callers. Use stage timers
  to attribute boundary time even when its frame disappears.
- In stages mode a Node load hook wraps function bindings in memory.
  Timers perturb execution. Two batches of three compiles gave
  14.81–27.66 seconds. All six are included, including the slow first
  run. The reason for the outlier is unknown. The detailed tables
  report means and per-run data. This summary uses medians of times
  and of within-run shares to reduce sensitivity to that outlier.
- Every recorded run exported the same 2,978 triangles and identical
  GLB bytes as the validated reference. This is a static CPU workload
  from one scene. No rendering, GPU work or playback is measured.
