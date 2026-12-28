# Boundary validation outside triangle contacts

The [earlier CPU profile](profile-93459a0.md) attributed 17.5% of
flange compilation to boundary work outside pair tests. A more detailed
[timing run](boundary.mjs) at `40c1ceb` after the diagonal changes
measured 17.13%. Most of this time went into finding candidate pairs.

## Stage breakdown

After setting aside a session affected by a background process, we ran
five instrumented compilations per fixture after one warmup, Node
24.24.0 on Linux x64. Figures are median percentages of synchronous
compile time, with independent medians for elapsed milliseconds.
Small differences can reflect timer overhead or host load.

| Work | Flange ms | Flange | Manifold | Sculpture |
| --- | ---: | ---: | ---: | ---: |
| All boundary work | 550.1 | 35.46% | 38.03% | 28.16% |
| Triangle contact tests | 284.4 | 18.01% | 20.94% | 13.64% |
| Remaining boundary work | 267.8 | 17.13% | 17.48% | 14.29% |
| ↳ Input checks | 6.3 | 0.38% | 0.52% | 0.44% |
| ↳ Indexed face construction | 31.8 | 2.01% | 2.29% | 2.51% |
| ↳ Connectivity and orientation | 13.5 | 0.84% | 0.83% | 0.85% |
| ↳ Main spatial tree construction | 29.1 | 1.86% | 1.09% | 1.14% |
| ↳ XYZ queries and ordering | 86.0 | 5.54% | 5.29% | 2.66% |
| ↳ Diagonal refinement and query overhead | 60.9 | 3.86% | 4.04% | 3.25% |
| ↳ Shell grouping, depth and genus | 5.7 | 0.35% | 0.12% | 0.15% |
| ↳ Shell volume and orientation | 37.6 | 2.35% | 2.59% | 3.09% |

Each query gets one timer around its entire contact loop. The
remaining time includes the candidate loop and instrumentation.
The diagonal row subtracts the nested XYZ timer from candidate time.
The shell row includes any extra per-shell trees and finalization.
No timing wrapper forces evaluation of the lazy exact volume.

The flange has six boundary scans including rounded output. The
XYZ queries returned 116,858 pairs and diagonal refinement retained
86,143. The corresponding counts were 35,143 and 29,477 for the
manifold and 3,842 and 3,321 for the sculpture.

## Skipping ineligible subtrees

A boundary query for face i can only return faces with indices below
i. Previously this restriction was checked at individual leaf entries.
[GEO-R135](../../spec/1250-static-solid-booleans.md) stores the least
input index in each node. A query skips the node before reading
spatial bounds if its least index is already too high. This adds one
number per node, preserves the spatial split and keeps the original
candidate order. Fully overlapping inputs can still be quadratic.

The [replay](../solid-acceleration/boundary-index.mjs) counts XYZ box
comparisons using the single bounds read per operand from GEO-R131.
It also tests an alternative tree built from contiguous input ranges
with the same cutoff. Counts include node and eligible leaf comparisons.
All ordered results matched the original for both layouts.

| Fixture and face order | Original | Spatial with cutoff | Contiguous with cutoff |
| --- | ---: | ---: | ---: |
| Flange | 944,279 | 849,544 | 975,169 |
| Manifold | 313,577 | 272,781 | 241,426 |
| Sculpture | 24,840 | 21,619 | 18,040 |
| Flange shuffled | 913,340 | 862,190 | 5,982,445 |
| Manifold shuffled | 347,425 | 318,964 | 914,300 |
| Sculpture shuffled | 26,663 | 25,310 | 42,037 |

Contiguous groups avoid sorting but can span most of the model when
faces are reordered. The shuffled flange needed nearly seven times
as many comparisons as the spatial tree with the cutoff. The spatial
tree reduced comparisons in all six cases.

## Timing the cutoff

We excluded the initial run affected by a background process and a
comparison that loaded the baseline and candidate through different
TypeScript transforms. The latter suggested a 7.1% flange compile
slowdown, which did not repeat with matched loaders. The table uses
tsx for both versions, alternating their order. Every timed comparison
includes the extra work of building the index.

| Median elapsed time | Original ms | Cutoff ms | Change |
| --- | ---: | ---: | ---: |
| Flange index and XYZ queries | 119.10 | 105.69 | −11.3% |
| Manifold index and XYZ queries | 32.73 | 30.36 | −7.2% |
| Sculpture index and XYZ queries | 3.27 | 2.98 | −9.0% |
| Flange compilation | 1,560.70 | 1,544.50 | −1.0% |
| Manifold compilation | 521.45 | 518.90 | −0.5% |
| Sculpture compilation | 90.30 | 91.60 | +1.4% |

The index replay builds the main trees for all captured boundary scans
and collects ordered XYZ candidates. Each version ran eight times in
two processes. A separate main-thread CPU replay with 12 measurements
per version reduced median CPU time by 13.9%, 13.0% and 5.8% respectively.
Shorter inputs were batched to reduce timer quantization. Another
cross-check using Node's built-in TypeScript transform for both trees
also showed lower median index CPU time on all three fixtures.

Complete builds include all checks, point and ray queries and diagonal
refinement. Each of two processes warmed both versions once, then ran
three symmetric cycles in opposite starting orders for 12 measurements
per version. Timing excludes GLB export and comparison. Ranges overlapped
for every fixture, and a sculpture build took 374 ms. The cutoff
consistently reduced local work. No overall speedup is established.

All three GLB exports matched byte for byte. Across 100 placements the
comparison matched 351 outputs, 21 construction rejections, 28 conversion
rejections, all repair decisions and 280 available volume identities.

## Reproduction

Run from the library root with Node 24.24.0. The first command measures
the checked-out tree. To reproduce the original stage breakdown, copy
the standalone boundary.mjs into spikes/solid-profile in a checkout
of `40c1ceb` with dependencies installed. The other commands run on
the updated tree. The [control](../solid-acceleration/cutoff-control.mjs)
removes only the cutoff in memory after tsx transforms the module.

```sh
node --import tsx spikes/solid-profile/boundary.mjs
node --import tsx spikes/solid-acceleration/boundary-index.mjs --counts
node --import tsx spikes/solid-acceleration/boundary-index.mjs --cpu
node --import tsx spikes/solid-acceleration/boundary-index.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --cutoff --repeat
node --import tsx spikes/solid-acceleration/boundary-index.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --cutoff --repeat --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-cutoff
```
