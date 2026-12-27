# Can Modeler clip profiles without polygon-clipping?

> Historical comparison. Production now uses native clipping. The offline
> report still works here. To rerun the comparison with the original
> adapter and dependencies, use a separate checkout of `c674740` and
> run `npm ci` there first.

**Both private builds passed the comparison.**
The native clipper is smaller, and its filtered version was faster on ten of
the sixteen MDG examples in both fixture orders. Coincident edges and dense
arrangements still have substantial costs. One XOR example changes how the
result is connected near a floating-point rounding boundary.

[Open the offline report](./index.html) and select **Junction** to inspect
that case. Use the timing controls to switch between isolated clipping
and MDG evaluation through mesh construction. The report contains measured
geometry and timings, with no external scripts.

## What was replaced

[The build harness](./bundle.mjs) redirects exactly one import in a private
Vite build. Modeler's [Boolean adapter](../../src/geometry/planar-booleans.ts),
input validation, evaluation order, per-node limits, normals, CAP propagation,
canonicalization, Earcut triangulation and geometry builder remain in place.
This tests one operation at a time. The previous
[expression sweep](../boolean-sweep/README.md) also investigated merging
several operations into a single pass.

Neither native variant calls `polygon-clipping` for difficult cases. Both
reject imports of that package, `splaytree` and `robust-predicates` in their
private builds. The harness inspects emitted modules and disallows external
or dynamic imports. Each full UMD ran independently in a fresh Chromium
page and compiled all 16 MDG examples. The only remaining bundled npm
package in the native builds was `earcut`.

| Full UMD | Bytes | Gzip bytes |
| --- | ---: | ---: |
| Current | 430,750 | 132,859 |
| Native exact | 410,132 | 127,027 |
| Native filtered | 413,304 | 128,186 |

The filtered version saves 17,446 bytes (4,673 gzip). Measurements cover
the JS chunk only and exclude source maps. No files in `src/`, manifests,
installed modules or production build settings were changed. The ordinary
library still uses `polygon-clipping` 0.15.7.

## Algorithm

The private contract accepts Modeler's already classified multipolygons.
Exteriors are counterclockwise, holes clockwise and the filled side is
always on the left. Inputs can include generated polygon groups sharing
vertices. This code assumes valid input regions. It does not provide the
general input repair or permissive fill semantics of a standalone clipper.

1. [Exact coordinates](./exact.mjs) express the finite binary64 inputs as
   integers with a common power-of-two scale per operation. Intersections
   are homogeneous rational points reduced to unique integer triples.
   Distinct edges meeting at the same rational point share a graph vertex.
2. [Native clipping](./native.mjs) uses SPEC-1200's adaptive bands and
   sweep fallback to select candidate edge pairs. Combined inputs above
   8,192 edges are tiled into blocks, keeping each index invocation within
   its contract. Split proper intersections, endpoint contacts and
   collinear overlaps, then combine coincident fragments.
3. Each fragment has two directed half-edges. Sort outgoing rays by exact
   orientation. Seed each connected component with one horizontal ray
   query from a rational fragment midpoint. Propagate operand membership
   around vertices and across twin edges by toggling incident bits.
   This avoids taking an epsilon-sized step to either side of an edge.
4. Retain a directed edge exactly when its left side is filled and its
   right side is empty. Follow the first retained clockwise turn from
   the incoming twin. Split repeated-vertex walks, remove exact collinear
   vertices, determine winding and attach holes to the innermost containing
   exterior. A midpoint of an original split fragment tests containment
   away from shared vertices.
5. Round new coordinates to binary64 at the operation boundary, with
   ties to even. The next operation receives those output doubles.
   Exact arithmetic within a call does not eliminate inter-operation
   rounding, source trigonometry errors or eventual Float32 mesh rounding.

[Filtered clipping](./filtered.mjs) uses ordinary arithmetic to decide
well-separated orientation signs. The filter compares the determinant
against a conservative multiple of the product magnitudes and a subnormal
floor. Proper crossings still use rational construction. For simple loops
it determines the initial membership once per ring, toggles bits along the
ring at crossings and links unambiguous output edges directly. A disjoint
bounding box can finish an intersection early.

Uncertain signs, overlaps, multiple cuts on an edge, branching output
junctions, more than 30 operands or over 8,192 total source edges can
trigger a complete retry with the native exact algorithm. This is a
prototype filter with empirical verification and no formal error proof.
The split budget of 250,000 distinct interior cuts per call bounds one
source of temporary storage. It is an experimental limit beyond SPEC-1190.
Dense overlap, block pairing and many disconnected components can still
take quadratic work. Large BigInt masks and rational coordinates add cost.

## Evidence and discrepancies

[Recorded checks](./checks.json) and [test harness](./check.mjs) use fixed
seeds. Four operations run for each generated input. The counts below are
operation cases, not distinct models.

| Corpus | Cases | Completed on the fast path | Independent check |
| --- | ---: | ---: | --- |
| Integer rectangles | 4,000 | 1,570 | Unit-cell area and every directed unit boundary edge |
| Radial polygons | 1,200 | 287 | 76,800 point-membership comparisons against the input predicates |
| Contact and containment fixtures | 32 | 12 | 6,400 membership probes plus explicit grouping checks |

For all 5,232 operations the two native variants agreed, including cyclic
ring starts and operand permutations preserving the subject of difference.
The current library agreed on filled area within `1e-8 * max(1, |area|)`
and the sorted counts of rings per component. This last statistic alone
cannot establish topological equality. The corpus includes common edges,
tangent holes, coincident vertices, islands, empty inputs and triple crossings.

Both native variants also passed the 156 existing geometry tests unchanged
in separate Vitest runs. For the 16 MDG examples the two variants returned
identical results. Compared with the current implementation, all 16 passed
area, sampled membership and cap checks and had identical triangle counts.
Nine meshes were identical. Five differed only in normals. Two differed in
both position and normal buffers. Odd parity changed vertex order. Hole
and island had a maximum position component difference below 2e-16.
The largest
observed symmetric nearest-vertex distance on profile outlines was under
4.6e-16 model units.

**Odd parity is the outstanding topology witness.** Three sampled circles
have nearly coincident vertices near `(0, 1.0422431864335453)`. The current
library returns three pieces with 155 vertices. The exact native arrangement
returns four pieces with 156 vertices, including one point shared by the
upper and central pieces. Both give 608 triangles and the same measured
area. See the [interactive comparison](./index.html). The intended behavior
at this scale needs a policy decision. Reproducing the current grouping
and honoring exact intersections of the sampled doubles are different goals.

The harness additionally checks near-parallel crossings, tiny gaps and
slivers over five scales, large translations, shared and reversed operands,
32 cutters, 900 output pieces and an 8,200-edge combined input. Invalid
sources and an oversized intermediate retain the existing GEO-E005
diagnostics. Precision stress cases exercise the kernel directly because
ordinary profile validation has absolute tolerances. An explicit triangle
test demonstrates the representational limit. Points at x = 1 and
x = 1 + 2⁻⁵⁵ round to the same double. An adjacent edge collapsing at output
raises an error. Other rounding-induced changes to topology remain possible.

## Performance

[Chromium measurements](./bench.json) on an Intel Core i7-8750H running
Chromium 148.0.7778.96. Ranges span forward and reverse medians in ms.
The first table takes classified rings directly to clipped polygons.

| Clipping only | Current | Exact | Filtered |
| --- | ---: | ---: | ---: |
| Lens, 1,024 edges | 1.46–1.50 | 11.4 | 0.348–0.355 |
| Disjoint disks | 0.255–0.313 | 10.8–12.3 | 0.029–0.033 |
| Identical disks | 1.22–1.24 | 10.4–10.7 | 10.7 |
| Crossed strips | 20.4–21.1 | 67.1–68.9 | 67.7–70.2 |
| Diagonal slats | 0.62–0.77 | 8.9–9.2 | 1.90–1.93 |

The next table starts with lowered MDG and includes evaluation, clipping,
output conversion, triangulation and mesh emission. It excludes parsing,
lowering and rendering.

| MDG evaluation and geometry | Current | Exact | Filtered |
| --- | ---: | ---: | ---: |
| Dense lens | 6.8–7.1 | 16.3–17.0 | 5.5–6.0 |
| Nested drills | 14.4–15.9 | 62.0–63.1 | 8.7–9.2 |
| Variadic drills | 7.0–8.0 | 13.4–13.6 | 5.9–6.4 |
| Odd parity | 1.86–2.60 | 3.40–4.35 | 3.40–3.95 |

[The benchmark](./bench.mjs) calibrates batches near 8 ms or a single slow
call. It rotates build order, discards two warm-up batches and records the
lower quartile, median and upper quartile of nine timed batches for each
fixture order. Both orders share a browser page and JIT history. Treat
small differences and sub-millisecond measurements cautiously.

## Recommendation

Keep the filtered variant as the research candidate. Next, measure whether
localizing exact work to ambiguous connected components can avoid repeating
a whole operation. Add a direct path for identical operands and measure
how often each reason triggers a retry on real profiles. Before adoption
decide the near-contact policy, establish resource limits, test rounded
outputs for topology changes and expand coverage across browsers. A
production change requires an approved spec and package/license updates.

## Reproduce

From the library root with Node 24, project dependencies and Playwright
Chromium installed, run the following. Checks and benchmarks rewrite their
JSON data. The report generator rebuilds the offline page.

```sh
node spikes/native-clipping/check.mjs
CLIP_EXACT=1 npm test -- --config spikes/native-clipping/vitest.config.mjs
npm test -- --config spikes/native-clipping/vitest.config.mjs
node spikes/native-clipping/bench.mjs
node_modules/.bin/biome format --write spikes/native-clipping/*.json
node spikes/native-clipping/report.mjs
node spikes/native-clipping/browser.mjs
npm run check
```
