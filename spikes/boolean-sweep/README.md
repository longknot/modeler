# Can one sweep evaluate a whole Boolean expression?

> Historical comparison. Production now uses native clipping. The offline
> report still works here. To rerun the comparison with the original
> adapter and dependencies, use a separate checkout of `c674740` and
> run `npm ci` there first.

[Open the interactive report](./index.html) directly in a browser. Select a
fixture, switch methods and scrub across the drawing. The gold intervals
show which combinations of source profiles survive. Expand the source panel
to copy the MDG. The viewer contains recorded outlines and timings and works
offline.

**Yes, and the largest gain in this experiment is already available in MDG.**
On a plate with 12 holes, one variadic difference gave the same profile
and mesh as 12 nested differences. It took about 1.2 ms instead of 8 ms.
Both prototypes also avoided 4,224 intermediate vertices on that example.
Neither prototype consistently preserved the exact mesh across all cases.

Use [one call](./examples/variadic-drills.mdg) when authoring this pattern.
Compare the [nested version](./examples/nested-drills.mdg). A shorter example
of the change is

```mdg
rule NESTED = difference(difference(difference(A,B),C),D)
rule DIRECT = difference(A,B,C,D)
```

Keep the current engine for production. A useful next experiment would be a
planner that recognizes long chains of differences with independent cutters
and leaves shared or separately consumed intermediate profiles intact.
An automatic rewrite would have to preserve rejection of invalid intermediate
results, output ordering, CAP propagation and sample evaluation order.
The equivalence test here covers one specific plate.

## One arrangement, one expression

[Window](./examples/window.mdg) is the original case.

```mdg
rule RESULT = difference(union(A,B),intersect(C,D))
```

The result is filled where `(A || B) && !(C && D)`. For a piece of boundary
with membership `A + C` on one side and `A + B + C` on the other, both
states evaluate to true. Drop that piece. A transition from `A + B + C` to
`A + B + C + D` changes true to false. Keep it.

[Engine](./engine.mjs) uses the real MDG parser, lowering and profile
evaluation. It walks the reachable graph once, allocating one bit per distinct
source and evaluating shared nodes once per encountered membership mask.
Each method receives the same evaluated profiles. The reference result of
every MDG example is checked against the ordinary evaluator.

| Method | Boundary generation | Result construction |
| --- | --- | --- |
| Current | Modeler's `createProfileClipper` and one `polygon-clipping` operation per graph node | Builds intermediate profiles and reuses their polygon groups |
| APC bands | Adaptive index, explicit segment splitting and horizontal band queries | Assembles oriented final boundaries independently |
| Fused sweep | One Martínez sweep across all reachable sources | Selects final fragments using the complete expression, then uses the existing ring builder |

The two experiments share Modeler's input validation, nonzero winding
classification, output canonicalization and normal generation. The original
library, parser, installed packages and distribution are untouched.

### Fused sweep

[Private Vite instrumentation](./bundle.mjs) loads a second copy of the
installed `polygon-clipping` 0.15.7 ESM module in memory. It attaches bit
identities to input multipolygons and calls the predicate at the existing
before/after membership decision. The event queue, ordered active set,
intersection handling and ring reconstruction are the library's. The
instrumentation relies on private source layout and is specific to this
version. It exposes no supported plugin API.

An empty intermediate loses CAP even if one of its operands had CAP.
For instance, two rectangles meeting along a line have an empty area
intersection. Union with an uncapped third rectangle must stay uncapped.
The experiment records every node seen true on either side of any fragment
and then propagates CAP through nonempty nodes only. This avoids constructing
the intermediate polygons just to test emptiness.

The 8,192-point limit in [SPEC-1190](../../spec/1190-planar-booleans.md)
is observable. In `intersect(union(A,B),A)`, take two disjoint 4,100-point
circles. The unchecked sweep returns 4,100 points. Modeler rejects the
8,200-point union with `GEO-E005`. The guarded sweep reruns the ordinary
evaluator if a nested graph visits over 8,192 split segments. This catches
the witness. It can repeat expensive work and does not guarantee equivalent
diagnostics for all intermediate numerical or topology failures.

### APC bands

[Band implementation](./bands.mjs) uses the production contour index to
propose cross-source pairs, splitting edges at crossings and collinear
overlap endpoints. Coincident fragments share one entry with filled-side
bits. A separate horizontal index uses two count events per edge and
a prefix sum, following APC's `BuildScanLines` idea. It halves the number
of bands until stored references fit within eight times the edge count.

At a fragment midpoint a horizontal ray finds membership in the other
sources. The oriented source edges already identify the incident filled
sides. Parity is valid for this query because the ordinary nonzero classifier
has removed redundant interior contours. The algorithm retains directed
edges with fill on the left, takes the first clockwise outgoing edge from
the reverse incoming direction at a junction, splits repeated-vertex walks,
removes nearly collinear points and assigns holes to the smallest containing
exterior.

The band prototype accepts 8,192 total input edges. It uses floating-point
intersections and a fixed 1e-10 grid for identifying vertex events while
keeping the first actual coordinate. Very close or large coordinates can
merge or separate incorrectly. The guard bounds the index, while split
fragments can still grow quadratically. Long diagonal edges and heavily
overlapping inputs remain expensive.

## Chromium results

Ranges below span two medians in milliseconds on Chromium 148.0.7778.96
and an Intel Core i7-8750H. They measure Boolean evaluation, including
classification, indexing and output profile construction. MDG parsing,
source sampling, graph planning, mesh building and rendering are excluded.

| Fixture | Current | APC bands | Fused sweep |
| --- | ---: | ---: | ---: |
| Window | 0.54–0.70 | 0.38–0.47 | 0.67–0.79 |
| Shared branch | 0.85–0.90 | 0.39–0.41 | 0.66–0.71 |
| Nested drills | 8.00–8.40 | 1.11–1.12 | 1.65–1.67 |
| Variadic drills | 1.22–1.25 | 1.12–1.13 | 1.62–1.68 |
| Masked grid | 2.43–2.45 | 0.83–0.84 | 2.97–3.17 |
| Dense lens | 1.77 | 1.54–1.63 | 2.55–2.60 |
| Early rejection | 0.33–0.34 | 0.90–0.93 | 1.52–1.62 |

The masked grid is a second promising case. Its 81 rectangular intersections
cost 324 intermediate vertices before clipping by a smaller disk. Bands
took about one third of the original time. The fused sweep still split all
those edges. In early rejection the current intersection can stop at
disjoint operand bounds. Generalized cutting pays to process irrelevant
geometry. These results favor selective evaluation based on the expression.

[Timing data](./timings.json) includes all 16 cases with lower quartile,
median and upper quartile. [The harness](./bench.mjs) runs forward and
reverse fixture orders in the same browser page, warms each method,
calibrates batches near 10 ms and rotates method order over two warm-up
and nine measured batches. The two orders share JIT history. Small timing
differences on one machine should be treated cautiously.

## Equivalence checks

[The checks](./check.mjs) exercise real MDG profile evaluation and the
geometry builder with a unit-depth extrusion. The caps are measured on both
ends. The two prototypes reproduced all 16 areas, sampled interiors and
CAP flags, and returned deterministic profiles on a second evaluation.

| Agreement with the current evaluator across 16 MDG examples | APC bands | Fused sweep |
| --- | ---: | ---: |
| Same number of rings per component, ignoring component order | 15 | 16 |
| Same vertex count | 15 | 14 |
| Identical serialized profile | 7 | 14 |
| Byte-identical positions, normals, colors, weights and bones | 9 | 14 |

- Window and Shared branch both retained four extra vertices in the fused
  sweep. Some otherwise invisible input edges subdivide the final outline.
  Window changed from 108 vertices and 432 triangles to 112 and 448.
- Odd parity yielded four components with bands and three in the reference.
  The reference includes edges below 1e-15 near coincident crossings.
  Equal measured area cannot establish identical topology.
- An independent unit-cell oracle checked all three methods on 400 seeded
  integer rectangle graphs covering 40,000 cells per method. Another 120
  seeded radial polygon cases matched on sampled membership, area and CAP.
  The harness also checks invalid input, the oversized intermediate and
  equality of the two drill fixtures. These tests are evidence on a bounded
  corpus, with no general numerical robustness guarantee.

Both prototypes use up to 30 unique sources and one consumed result per
sample. The fixture loader assumes a fixed root selector and deterministic
static source rules. It does not model multiple consumers, shared work across
outputs, time-varying inputs or full error-location parity. No production
specification or dependency change is proposed here.

## Reproduce

From the library root with existing npm dependencies and Playwright Chromium
installed, run

```sh
node spikes/boolean-sweep/check.mjs
node spikes/boolean-sweep/bench.mjs
node_modules/.bin/biome format --write spikes/boolean-sweep/timings.json
node spikes/boolean-sweep/build.mjs
node spikes/boolean-sweep/browser.mjs
```

The benchmark replaces the recorded timings. The build regenerates the
standalone HTML and example MDG files. To keep the recorded timings, omit
the benchmark and formatting commands.
