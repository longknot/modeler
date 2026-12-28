# Reusing native solid fragment classifications

Research only, based on library revision `14ddb90`. The loader in
`control.mjs` changes the Boolean and subdivision modules in memory for
this Node process. There is no runtime switch, dependency or bundle change.
All modes use the native kernel, including the fixture named `manifold`.

## What can be shared?

Fix an operation and one of its operands. On a conforming subdivision,
a fragment interior away from the opposite boundary lies entirely inside
or entirely outside. Two such interiors have the same parity if a path
between them avoids that boundary. One short path goes from each interior
to a common original corner. Test the corner against the other operand's
face index, with exact plane and triangle predicates for every candidate.
A corner on the surface cannot establish connectivity. Use tuple identity
to recognize original corners and never infer connectivity from rounded
coordinates. Start a fresh cache for every operand of every operation.

- **Stars** groups triangles incident to each proven off-surface corner
  using disjoint sets. Replay fragments in source order using the first
  winding decision in each witnessed component.
- **Regions** adds links across optional subdivision diagonals within
  one input triangle. Required constraints already include the face
  perimeter and cut chains. An optional diagonal connects interiors
  without crossing a constraint. This assumes a complete split, including
  coplanar patch boundaries. Both grouping modes classify every fragment
  in components lacking an off-surface corner individually. They retain
  per-fragment sources, reversal and output order.
- **Stream** keeps the original per-fragment homogeneous sample, surface
  test, shared patch ownership and emission order. Only parity is cached.
  A fragment with no known corner still casts a ray, even when a later
  fragment will join it to an already classified component. Propagate its
  answer to newly encountered off-surface corners.
- **Guarded** uses the streaming cache only after proving the native
  first ray could finish. For each candidate parallel to the X axis,
  reject reuse if the sample lies in its plane. For other candidates,
  reject reuse if the sample projects onto any edge line in YZ. These are
  exact integer tests. A hit on a line extension can also force a full
  query. All uncertain cases restart the original classifier at k = 0.

Buffering an entire operand in the first two modes may change which
error comes first if a later subdivision fails before an earlier emission
would hit the triangle limit. The limit on emitted triangles also does
not bound the number of temporary fragments by 4,096. Streaming needs
only a vertex cache plus lazily cached projected lines in guarded mode.

## A counterexample to unconditional reuse

`ambiguity.mjs` prepares two validated, disjoint operands. The second
face of a tetrahedron has its interior sample at the origin. Place a
small closed tetrahedron with a corner at (1, k, k²) for each k from
0 to 62. The 64th direction succeeds. Add the corner at (1, 63, 3969)
and all 64 rays encounter vertices.

| Number of obstacles | Native | Stars, regions and stream | Guarded |
| ---: | --- | --- | --- |
| 63 | Empty | Empty | Empty |
| 64 | GEO-E010 | Empty | GEO-E010 |

An empty intersection is geometrically correct in both cases. The
64-obstacle result changes the required `Ambiguous solid classification`
diagnostic under [SPEC-1250, GEO-R120](../../spec/1250-static-solid-booleans.md).
The success of one sample proves nothing about the next sample's ability
to finish within its ray budget. This is separate from shell nesting,
which is unchanged throughout the experiment.

## Measurements

Counts below are sums over all operations in one scene compilation.
A parity query means a call to `inside` from fragment classification.
It may try multiple directions. The table excludes shell nesting, corner
probes and the separate guard checks.

| Fixture | Fragments | Native queries | Stars | Regions | Stream | Guarded | Guard checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Flange | 6,532 | 6,532 | 1,557 | 1,182 | 1,588 | 1,588 | 4,944 |
| Manifold | 2,336 | 2,336 | 476 | 453 | 497 | 497 | 1,839 |
| Shadows | 472 | 472 | 228 | 198 | 228 | 233 | 244 |

Guarded still traverses the ray index once for each attempted reuse.
It saves full parity evaluations, while retaining the same or slightly
more spatial queries. Five checks on Shadows fell back to the full test.

| Fixture | Original corner probes | Optional diagonals | Components after linking | With a witness | Fragments classified individually | Peak buffered fragments per operand |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flange | 972 | 3,465 | 291 | 34 | 1,148 | 2,526 |
| Manifold | 436 | 1,116 | 82 | 11 | 442 | 752 |
| Shadows | 50 | 276 | 58 | 4 | 194 | 246 |

For example, the flange has 34 witnessed components and 257 other
components. The latter contain 1,148 fragments, giving 34 + 1,148
classification calls. Stars alone already finds those 34 witnessed
components but leaves 1,523 fragments for individual classification.
Streaming spends only 31 extra queries over stars on this fixture.

### Complete compilation

Node 24.24.0 on an i7-8750H. One instrumented pass per variant collects
counts, followed by ten timed passes per variant with counters disabled.
Each variant occupies each position twice, in forward and reverse order.
The timer covers `compileGeometry` and excludes file reads and GLB export.
Each export is compared byte for byte with the native result.

Median milliseconds with the full range in parentheses. All 150 timed
exports matched the corresponding native GLB.

| Mode | Flange | Manifold | Shadows |
| --- | ---: | ---: | ---: |
| Native | 1,536.2 (1,421–2,850) | 513.3 (473–623) | 92.2 (83–111) |
| Stars | 1,341.9 (1,234–1,817) | 461.2 (433–831) | 87.7 (79–137) |
| Regions | 1,393.9 (1,214–2,518) | 471.1 (445–973) | 88.4 (82–179) |
| Stream | 1,394.6 (1,277–1,808) | 478.2 (462–522) | 88.8 (84–103) |
| Guarded | 1,469.8 (1,372–1,776) | 508.1 (478–901) | 92.4 (87–160) |

Stars had the lowest median for all three fixtures. Diagonal links
removed another 375 full parity calls on Flange, though that did not
reliably translate into faster builds. The median paired Flange savings
within each round were 208 ms for stars and 241 ms for regions. Given
the overlapping ranges and outliers, the ranking between those two is
uncertain. Guarded beat native in 9 of 10 Flange rounds, 6 of 10
Manifold rounds and 5 of 10 Shadows rounds.

The instrumented pass separates some of the work. On Flange, disjoint
set construction and corner testing took 14.2 ms for stars and 17.7 ms
including diagonal extraction for regions. These figures exclude the
final traversal. The streaming cache lookup and corner probes took
about 8 ms. Guarding added 86 ms for first-ray checks. The native
fragment classifier itself took 285 ms on that pass. Timers here are
single-pass estimates with warm-up effects. Use complete compilation
medians for the performance comparison.

### Placement comparisons

The [placement sweep](../solid-placements/README.md) applies intersection,
union and both differences at 100 placements across five operand pairs.
The harness checks exact positions, face order, volume, shells, source
attribution, buffers, repair decisions and diagnostics against a fresh
native execution.

Regions with the winding audit, stream and guarded each matched all 400
native outcomes. Across these three sweeps all non-timing fields agreed.
There were 351 emitted meshes, 21 construction rejections and 28 buffer
rejections per sweep. Repair ran 92 times and recovered 73 results.
All 280 available volume identities passed, with 20 unavailable. None of
the standard cases exhausted the ray budget. Keep the 64-obstacle test
alongside this corpus when evaluating changes to classification.

### Recommendation

Keep the current classifier. The largest median reduction on Flange
was 12.6% with stars, which loses a required diagnostic. Guarded
streaming kept the diagnostic in the counterexample but only reduced
median compile time by 4.3% on Flange and 1.0% on Manifold. Shadows was
0.2% slower. The smaller differences are within run-to-run variation.

If pursuing classification further, first compare guarded streaming
with the [previously explored first-ray edge cache](../solid-acceleration/parity.md)
alone. The guard already computes exact projected line signs. Using
those signs directly in the existing parity calculation could avoid
the extra connectivity machinery while preserving every sample and
retry. Retain the current policy on diagnostics pending an explicit
specification decision.

## Replay

From the library root with Node 24 and installed development dependencies,
run the benchmark separately from the sweeps and the test suite.

```sh
node --import tsx spikes/solid-regions/ambiguity.mjs
node --import tsx spikes/solid-regions/run.mjs
dir=$(mktemp -d)
for mode in regions stream guarded; do
  node --import tsx spikes/solid-placements/run.mjs --compare-"$mode" > "$dir/$mode.jsonl" || exit 1
  node spikes/solid-placements/report.mjs < "$dir/$mode.jsonl" > "$dir/$mode.md" || exit 1
done
```

Use `run.mjs 0` for counters and GLB comparisons alone. The placement
runner accepts a trailing case filter such as `fork-box/half`.
`--compare-regions` also recomputes each reused decision and checks
its winding. This audit can reproduce an error that an unguarded cache
would skip. The streaming sweeps exercise actual reuse without an audit.
