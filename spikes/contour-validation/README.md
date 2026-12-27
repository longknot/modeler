# Contour validation experiment

[Open the interactive report](./index.html) directly in a browser. Select a
profile, change the band count or axis, then drag the slider or move over
the drawing. The edge counts update live. The timing tables show recorded
Chromium runs with the default band count.

**Production update.** [SPEC-1200](../../spec/1200-contour-validation.md)
adopted adaptive bands with a sweep fallback for 32 or more edges.
Smaller profiles keep the direct loop. The engine now also reuses prepared
caps within a build. The tables here isolate the original indexing
experiment and exclude that additional optimization.

## What changes in the experiment

Before SPEC-1200, the compound classifier tested every
pair of edges before determining ring nesting and nonzero winding. At the
8,192-point limit that means 33,550,336 pairs, even for one circle.

[The probe](./probe.mjs) builds the two benchmark variants in memory with
Vite. It reads the pre-optimization classifier and geometry builder from
Git commit `43602e2`, which must be present locally. The reference keeps
the all-pairs loop. In the other variant, we replace the nested pair loop
and run the original repeated-vertex check before enumerating pairs.
Both retain the original adjacency, contact and crossing tests, ring
classification, clipping and mesh generation. The correctness check also
compares [the current engine](../../src/geometry/compound-profile.ts)
against the reference. The standalone HTML needs no Git history.

[The index](./spatial.mjs) expands each edge's XY bounds by 1e-10 on each
side, matching the coordinate tolerance in the on-segment test. Inclusive
bounds retain endpoint contacts. Adjacent pairs still need checking for
collinear reversal. All geometric decisions use the original coordinates.

- **Sweep and prune** sorts intervals by their lower endpoint on X or Y.
  It retires disjoint intervals and checks the other axis on active pairs.
- **Bands** borrow the counting pass from APC's `BuildScanLines`
  (`third-party/APC/apc_vpr.pas`, lines 425–453 in the parent workspace).
  Each edge adds one at its first band and subtracts one just after its
  last. Prefix sums give occupancies and offsets for a flat edge ID array.
  No rasterization or rounding of vertices is involved.
- **Duplicate avoidance** places first appearances at the front of a band
  and continuing edges at the back. Compare each new edge with every later
  entry. Each pair is visited exactly in its first shared band, without
  storing a set of visited pairs. Both axes are checked before calling the
  original predicate.
- **Adaptive bands** estimate work on both axes with the sum of `k(k−1)/2`
  over band occupancies `k`. Pick the lower estimate, preferring horizontal
  bands on ties. The estimate can overcount long pairs spanning many bands.
  The default is `ceil(n/4)` bands. All band variants switch to a sweep on
  the chosen axis if more than `8n` edge references would be needed. The
  decision precedes allocation of the edge ID array. Both constants are
  experimental.

For `n` edges, `B` bands and `R` stored references, the band pass costs
`O(n + B + R + P)` where `P` counts unique pairs sharing a band. The sweep
costs `O(n log n + P)` with `P` counting overlapping intervals on its axis.
Both can still visit quadratically many pairs. Ring containment and grouping
are unchanged and can also become quadratic.

The adaptive scan allocates `40n + 16B + 12 + 2R` bytes of typed array
storage including both plans. A sweep alone uses `36n` bytes. On the
8,192-edge circle with 2,048 bands and 12,288 references, this is about
376 KiB versus 288 KiB. These estimates exclude inputs, JS objects, sort
scratch space and garbage collection. A fallback also pays for planning.

## Measurements

These ranges span two run medians in milliseconds on Chromium 148.0.7778.96
and an Intel Core i7-8750H. The last column compares methods within each run.
The first three rows time classification alone. The others measure complete
`compileGeometry` calls from MDG source through mesh generation, excluding
rendering.

| Workload | All pairs | Y sweep | Adaptive bands | Speedup over all pairs |
| --- | ---: | ---: | ---: | ---: |
| Circle, 8,192 edges | 668–981 | 2.58–3.80 | 1.88–2.65 | 356–370× |
| Flange, 304 edges | 1.10–1.17 | 0.126–0.129 | 0.094–0.118 | 9.9–11.7× |
| Diagonal slats, 384 edges | 1.88–2.10 | 1.53–1.92 | 1.55–1.96 | 0.96–1.35× |
| Flange difference | 5.65–6.00 | 4.60–4.80 | 4.75–5.00 | 1.19–1.20× |
| Lens, two 1,024-edge circles | 43.0–46.1 | 16.9–19.4 | 16.2–19.4 | 2.38–2.65× |
| Tube, 12 spans | 83.4–97.2 | 37.4–44.8 | 37.3–44.4 | 2.19–2.24× |

The dense circle reaches the original predicate only 8,192 times with
either index. For the flange, classification takes one compound input,
whereas MDG difference validates the disk, bore and bolt pattern separately
and also pays for clipping and triangulation. For the eight-edge circle
the adaptive speedup ranged from 0.93× to 1.09×.

Rotating 96 horizontal slats to vertical switches the chosen axis from Y to
X. At 45 degrees both projections overlap heavily. The plan would require
10,688 references, above the 3,072 limit. The sweep still forwards 18,720
pairs to the predicate. The guard bounds storage and offers no guarantee
about speed.

## Verification and reproduction

From the library root with dependencies and Playwright Chromium installed,
run the following. The two benchmark commands replace the recorded results.
The last two commands rebuild and test the self-contained HTML.

```sh
node spikes/contour-validation/check.mjs
node spikes/contour-validation/bench.mjs
node spikes/contour-validation/bench.mjs --reverse
node_modules/.bin/biome format --write spikes/contour-validation/*.json
node spikes/contour-validation/build.mjs
node spikes/contour-validation/browser.mjs
```

[Correctness checks](./check.mjs) matched all five indexed strategies
against the original classifier on 673 accepted and 556 rejected inputs.
They compare grouping, winding and point data on success. On failure,
they compare rejection since the first reported fault may change when a
profile has multiple faults. Two invalid MDG cases retained `GEO-E005`.
Five full compile results matched by deep equality. A separate brute-force
oracle checked 1,200 seeded candidate sets for omissions and duplicates,
cycling through 1, 2, 7, 32 and 127 bands.

[The benchmark](./timing.mjs) warms each engine with 60 compiles, calibrates
batch sizes to about 10 ms or a single slow call, then rotates method order
across two warm-up and nine measured batches per case. Index construction
is included. [Forward](./results.json) and [reverse](./reverse.json) fixture
orders ran in separate browser processes. Both files include quartiles.
These synthetic cases and one browser provide evidence for a design
decision. See the [production tests](../../test/conformance/geometry/contour-validation.test.ts)
for the final threshold, tolerance boundaries and cap reuse checks.
