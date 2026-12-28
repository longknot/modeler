# Diagonal bounds and exact contact checks

The engine now uses six extra projection directions after querying its
axis-aligned bounding box (AABB) tree. This reduced the number of exact
triangle checks in both boundary validation and cross-operand intersection.
The largest measured saving came from boundary validation.

## Library change under GEO-R116

For a triangle, the minimum and maximum of a linear projection occur at
vertices. Project onto x+y, x−y, x+z, x−z, y+z and y−z. Together with the
three coordinate intervals, these give 18 supporting planes (18-DOP).

For a homogeneous vertex, compute each numerator exactly before rounding
the quotient once. For example, coordinates 2⁶⁰+1 and 2⁶⁰ round to the same
binary64 value, but their exact difference is 1. Monotone rounding of the
projection preserves interval overlap. Strict separation permits rejection.
Equal endpoints remain candidates, including signed overflow ties.

[FaceIndex.pairs](../../src/geometry/solids/spatial.ts) requests the original
ordered box candidates, then applies these six tests before exact contact
predicates. The index caches vertex projections and face intervals by
identity on demand. Point and ray queries use only the coordinate tree.
This retains the GEO-R109 query contract. No public options were added.

## Results after the Earcut change

The measurements in this section are from `5d7ab62`, before shared-contact
validation. See [the complete build comparison](#shared-contacts-in-complete-builds)
for the subsequent change.

The [timing experiment](filter.mjs) compares the same code in three modes.
It runs the modes in forward and reverse order using Node 24.24.0 on Linux
x64. Each cell gives two local compile times in seconds. File reads, imports
and GLB generation are outside the timer. The script compares exported GLB
bytes across all modes, and all comparisons passed.

| Fixture | AABB only | Refine boundary checks | Refine both stages |
| --- | ---: | ---: | ---: |
| Flange | 9.902, 8.808 | 7.805, 7.613 | 7.577, 7.631 |
| Manifold | 2.420, 2.280 | 2.225, 2.277 | 2.228, 2.203 |
| Sculpture | 0.357, 0.344 | 0.334, 0.339 | 0.340, 0.329 |

The mean flange time fell from 9.36 to 7.60 seconds, about 19%. The first
control includes cold execution. The additional 0.10-second difference
between refining validation alone and both stages is small relative to
run-to-run variation. Avoid extrapolating these timings to arbitrary scenes.

| Flange scan | AABB pairs | Refined pairs |
| --- | ---: | ---: |
| Blank against drills | 952 | 616 |
| Drilled boundary against recess cutters | 2,872 | 1,734 |
| Exact drilled boundary validation | 16,645 | 11,669 |
| Exact finished boundary validation | 46,285 | 33,878 |

A separate instrumented compilation recorded 396 and 759 intersecting
pairs during the two cuts. The exact result still had 2,418 faces and
the rounded result had 2,414. The checked GLB matched the prior digest.
The exact final boundary spent 2.55 seconds in pair tests. Coplanar pairs
sharing just one vertex accounted for 1.23 seconds of that time.

## Placement sweep

All 100 placements prepared successfully. Of 400 operations, 379 produced
exact solids and 351 produced checked buffers. All 280 available volume
identities passed. The 21 construction failures and 28 conversion failures
kept their previous diagnostics. All successful geometry buffer digests
matched the pre-change run at `c545527`.

The [placement runner](../solid-placements/run.mjs) can compare values
with and without refinement using `--compare`. All 400 matched, including
exact positions, face order, volumes, shell topology, source references
and corner data, buffers and failures. Compare values directly because V8
can serialize equal arrays differently depending on their internal storage.

## Investigating shared vertices and edges

Of the 33,878 surviving flange pairs, 28,572 share at least one vertex.
Any conservative bounding volume includes that point. More projection
directions cannot remove those pairs.

[The adjacency experiment](adjacency.mjs) now exercises the library's
[shared-contact tests](../../src/geometry/solids/contacts.ts) on a boundary
with unique indexed positions. All comparisons use exact signs.

- For a shared edge, different planes intersect along the common line.
  Nondegenerate triangles meet that line only along their common edge.
  Within one plane, require the opposite vertices on strictly opposite
  sides of that edge.
- For one shared vertex, if both remaining vertices of one triangle
  lie strictly on the same side of the other's plane, the shared vertex
  is their only contact.
- For coplanar triangles with one shared vertex, try the two incident
  edges of each triangle. If both other vertices are strictly exterior
  across one such edge, there can be no further contact.
- The full pair checker handles every inconclusive case, including
  collinear ties and pairs without shared indices. Never skip a pair
  solely because it shares a vertex.

The following measurements predate [plane sign reuse and opposite
intersection rays](signs.md). The experiment verified the original checker on every candidate before
timing. It also tried same-side overlaps, a crossing away from the shared
vertex, duplicates and a separate set of 6,972 ordered pairs around one
vertex. Of these, 3,840 passed a shortcut and the original checker agreed
on all of them. The original checker rejected 1,068 of the remaining pairs.

| Exact finished boundary | Pairs | Resolved early | Full check remaining | Original ms | Experiment ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flange | 33,878 | 26,562 | 7,316 | 2,450, 2,438 | 1,071, 1,075 |
| Manifold | 11,369 | 8,608 | 2,761 | 786, 805 | 237, 231 |
| Sculpture | 1,346 | 1,103 | 243 | 107, 108 | 31, 32 |

These times cover the pair predicates on precomputed candidates only.
The flange's 56% reduction applies to this part of boundary validation.
These original measurements used the isolated prototype at `5d7ab62`.

## Shared contacts in complete builds

GEO-R117 applies the exact shared-contact tests during input preparation,
between cuts, and in the Float32 audits including repair retries. The
original general checker still runs for every inconclusive pair. The
cross-operand intersection scan never infers adjacency.

The Node comparison harness intercepts the contact helper import only
during the benchmark. In the control it always requests the full check.
Both modes retain 18-DOP bounds and the same exact geometry. The harness
times compilation with each mode twice, in forward then reverse order.
Each GLB matched its control byte for byte.

| Fixture | General check (s) | Shared contacts (s) | Mean time saved |
| --- | ---: | ---: | ---: |
| Flange | 7.896, 7.555 | 5.498, 5.503 | 29% |
| Manifold | 2.266, 2.231 | 1.523, 1.461 | 34% |
| Sculpture | 0.348, 0.341 | 0.240, 0.235 | 31% |

These are local measurements with two runs per mode. The first general
check includes cold execution. The benchmark excludes export and file I/O.

The flange profiler counted the same 33,878 candidates in its final exact
boundary. All 3,627 common edges and 22,935 single-vertex contacts were
resolved early. The remaining 7,316 pairs went through the general checker.
Of those, 2,950 horizontal coplanar pairs without a shared vertex took
about 0.75 seconds of the 1.03 seconds spent checking pairs in that audit.
The rounded boundary resolved 27,213 of 34,037 pairs early and emitted
the same 2,414 triangles.

The `--compare-contacts` placement sweep compared exact solids, source
attribution, buffers and diagnostics with the general checker alone.
All 400 operations matched. This includes 351 outputs, 21 construction
rejections and 28 conversion rejections. All 280 available volume
identities passed. The previous sweep at `5d7ab62` also matched for
triangle counts, diagnostics and repair decisions, including 79 cases
where diagonal replacement was attempted.

## Coplanar pairs without shared vertices

GEO-R118 addresses the remaining coplanar work after GEO-R117.
For triangles in the same plane, dropping a coordinate with a nonzero
normal component preserves intersection. Keeping the two other axes
in cyclic order makes the corresponding normal component's sign the
interior sign for each directed edge, even if the windings differ.

The validator forms each projected line once per pair with the planar
clipping predicates. Three strictly exterior vertices prove separation.
It checks edges from both triangles and stops at the first proof. Contact
or overlap still goes through the original diagnostic checks. This uses
exact integers and positive homogeneous weights throughout, with no
persistent cache. A gap of 2⁻⁵⁰⁰ remains distinguishable from contact
even where binary64 rounds the vertices to the same point.

The grid test compares 22,982 ordered pairs with overlapping coordinate
bounds on four planes. The two paths agree on acceptance and the first
error. The `--coplanar` benchmark and `--compare-coplanar` placement
runner disable only the projected test in their controls. Both runs
retain 18-DOP bounds and shared contact checks. The older `--contacts`
and `--compare-contacts` controls disable both shortcuts.

The 100 placements matched across all 400 operations, including exact
solids, source data, emitted buffers and first diagnostics. The 351
outputs, 21 construction rejections, 28 conversion rejections and 79
diagonal repair attempts also match the sweep at `f4a0ca1`. All 280
available volume identities passed.

### Local timings

For the isolated comparison, replay only final exact boundary pairs
without shared indices that survive the spatial filter and are coplanar.
Time the general checker, including coplanarity detection. All pairs
in these three sets separated on a projected edge. Each time below is
the mean of eight passes per mode, alternating the order.

| Fixture | Pairs | Original (ms) | Projected (ms) |
| --- | ---: | ---: | ---: |
| Flange | 2,953 | 755.38 | 48.63 |
| Manifold | 369 | 78.58 | 7.44 |
| Sculpture | 28 | 6.74 | 0.62 |

For complete builds, the first series had large timing swings (the
flange control took 7.55 and 16.20 seconds). The figures below use two
fresh series after the checks finished, four runs per mode in total.
All three GLBs matched byte for byte in every series.

| Fixture | Original mean (range), s | Projected mean (range), s |
| --- | ---: | ---: |
| Flange | 7.04 (5.95–7.83) | 5.23 (4.88–5.77) |
| Manifold | 1.66 (1.51–2.05) | 1.60 (1.44–1.90) |
| Sculpture | 0.302 (0.254–0.351) | 0.287 (0.253–0.319) |

The flange took 26% less time on average. For the other two fixtures
the differences are small relative to run-to-run variation. In one
instrumented flange build, subdivision across the two cuts took 2.53 s
and winding classification took 0.86 s. The 2,950 horizontal pairs in
the final exact audit took 58 ms. Subdivision is the next area to profile.

## Replay

From the library root, use a fresh scratch directory for the captured
meshes. Only deserialize files created by the local capture command.
Run benchmarks sequentially.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/filter.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --contacts
node --import tsx spikes/solid-acceleration/filter.mjs --coplanar
node --import tsx spikes/solid-profile/run.mjs stages "$dir/stages" 1
node --import tsx spikes/solid-acceleration/capture.mjs "$dir"
node --import tsx spikes/solid-acceleration/candidates.mjs "$dir" flange manifold shadows
node --import tsx spikes/solid-acceleration/adjacency.mjs "$dir"
node --import tsx spikes/solid-acceleration/coplanar.mjs "$dir"
node --import tsx spikes/solid-placements/run.mjs --compare > "$dir/placements.jsonl"
node --import tsx spikes/solid-placements/run.mjs --compare-contacts > "$dir/contacts.jsonl"
node --import tsx spikes/solid-placements/run.mjs --compare-coplanar > "$dir/coplanar.jsonl"
```
