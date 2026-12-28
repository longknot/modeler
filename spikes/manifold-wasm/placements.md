# Manifold WASM placement sweep

Manifold 3.4.0 reported success for all 400 operations. **371 outputs
passed the Modeler export and boundary checks**, including 45 empties.
Native emitted 351. Counting successful calls alone hides a precision
tradeoff that matters even for a preview.

## Paired outcomes

The [same fixtures](../solid-placements/cases.mjs) exercise five shape
pairs, 20 placements and four operations per placement. Each row counts
operations. Native ran at 86eb46c with the standard solid implementation.

| Native outcome | WASM export passed | WASM export rejected |
| --- | ---: | ---: |
| Emitted | 348 | 3 |
| Construction rejected (GEO-E010) | 1 | 20 |
| Conversion rejected (GEO-E011) | 22 | 6 |

Of the 29 WASM rejections, one ball union had a zero geometric normal
at export. Modeler's boundary check reported 16 surface self-intersections,
9 open or non-manifold edges and 3 results over its 4,096 triangle limit.
The last three exceeded a resource limit and remain unclassified for
geometric validity. These counts describe the current bridge and Modeler
contract. For instance, welding equal positions at export can join two
individually closed shells along a touching edge.

## What survives comparison

- **347 of 348** common successes agreed on sorted shell depth and genus.
  In `ball-ball/overlap/union` native retained one connected shell and
  WASM emitted two. Their volumes differed by only about 1.26e-7.
- Of **23** additional WASM successes, 10 matched the native intermediate
  shell signature, 12 differed and one had no native reference
  (`ball-box/unit/ba`). Eight of those 12 were empty despite a positive
  native volume. For example, `fork-box/overlap/intersection` lost a
  sliver of volume 4e-8. In `fork-box/gap/union` two shells became one.
- All 13 differences and all three native-only successes occurred in
  the 60 operations with a 1e-8 offset, overlap or gap. Across the other
  340 operations WASM passed 322 and native passed 317, with all 317
  shared. This is a deliberately difficult sample, not a population estimate.
- Across 370 comparable results the largest absolute volume difference
  was 7.45e-7 cubic units (`cylinder-cylinder/large/union`). The largest
  absolute residual for the three internal WASM volume identities was
  1.36e-8 or less. Small absolute residuals can hide complete loss of
  a small solid.

## Method and decision

Both paths start from the same Modeler intermediate meshes. Native uses
the original positions and checks conversion through `solidBuffers`.
The [scene bridge](adapter.mjs) gives WASM Float32 positions plus corner
attributes. The sweep tags each unmaterialed input with a placeholder
material. It forces evaluation, checks status and permits empty results
with zero volume. For nonempty outputs the [audit](audit.mjs) welds the
final non-indexed Float32 stream by exact xyz equality and calls Modeler's
boundary validator without orientation repair. The audit recorded no
normal warnings on the meshes it received.

The comparison uses exact native intermediate volumes rounded to doubles
and the same calculation on audited exports. Separately, each WASM
intersection volume plus either difference or the union should recover
the corresponding operand volume or their sum. Matching shell signatures
and volume do not prove identical geometry or attribute fidelity.
Early Float32 rounding, kernel behavior and export all contribute to
the comparison. This run does not isolate their individual effects.

Keep native as the reference. An explicit preview option remains useful
given the [scene timings](README.md), but silently retrying failed native
conversions in WASM could discard geometry. A useful follow-up would run
the 60 sensitive operations with higher precision inputs where available
and inspect topology before and after export. Continue native connected
region classification independently.

## Reproduce

Use the temporary package directory from the [setup](README.md#reproduction)
and run from the library root with Node 24. The summary requires all 100
unique placements. For diagnosis append a pair or placement such as
`ball-ball/overlap` to the first command before redirection.

```sh
node --import tsx spikes/manifold-wasm/placements.mjs "$out/package" > "$out/sweep.jsonl"
node spikes/manifold-wasm/placement-summary.mjs "$out/sweep.jsonl"
```
