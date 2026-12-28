# Sharing Cartesian coordinates during indexed face construction

The [CPU profile](../solid-profile/profile-836ed12.md) attributed 3.22%
of sampled flange time to rational rounding under triangle construction.
Every corner independently converted its exact tuple to a binary64
position, even if a neighbouring face had just converted the same vertex.

[GEO-R129](../../spec/1250-static-solid-booleans.md) gives each indexed
face build a temporary array keyed by vertex index. A triangle first
resolves all three original corner references and checks its exact
normal. Only then does it request Cartesian coordinates for its closed
XYZ bounds. The table fills on demand and dies with the build. Separate
operands and exact and rounded audits each get their own table.

Distinct indices can have identical rounded positions. Neither their
source tuples nor their normals are merged. Diagonal intervals still
project the original homogeneous points before rounding. For example,
separately rounding X and Y can erase a small X−Y difference.

## Measurements

Linux x64 with Node 24.24.0. Mean elapsed milliseconds for eight
alternating passes per version across two processes.

| Face construction | Builds | XYZ conversions before → after | Previous ms | Cached ms | Time saved |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flange | 10 | 25,968 → 4,336 | 134.20 | 56.63 | 58% |
| Manifold | 14 | 10,392 → 1,752 | 51.13 | 19.81 | 61% |
| Sculpture | 6 | 1,668 → 290 | 8.66 | 3.33 | 62% |

For the isolated replay each process captures the indexed inputs to
both production call sites, warms both paths, then alternates them.
The comparison uses the per-corner construction from `3f064db` with
the same normal check, Cartesian conversion and bounds calculations.
Counts sum corners and distinct referenced indices **per build**.
The replay compares all ordered faces outside its timers.

Complete compile times include first calls, with four runs per version
and the starting order reversed between processes. GLB export is
outside the timer.

| Complete build | Previous median (range), ms | Cached median (range), ms |
| --- | ---: | ---: |
| Flange | 2,278 (2,123–2,598) | 2,194 (2,122–2,555) |
| Manifold | 729 (710–815) | 794 (751–798) |
| Sculpture | 130 (118–135) | 131 (127–138) |

The two smaller builds initially had higher medians with reuse. An
additional run in a single process warmed each small fixture with one
direct, cached, cached, direct cycle, then timed four more cycles.
Median manifold times were 711 ms direct and 682 ms cached. Sculpture
times were 125 and 120 ms respectively. The initial slowdown did not
repeat. The isolated improvement is clear, but the complete build
ranges overlap and the size of the overall benefit remains uncertain.

## Verification

The [placement comparison](../solid-placements/README.md) matched all
400 operations over 100 placements, including exact geometry, shell
data, provenance, emitted buffers, repair decisions and diagnostics.
There were 351 successful conversions, 21 construction rejections and
28 conversion rejections. All 280 available volume identities passed.
Exported GLB bytes matched for all three fixtures.

## Replay

Run sequentially from the library root with Node 24 and tsx.

```sh
node --import tsx spikes/solid-acceleration/xyz-control.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --xyz
node --import tsx spikes/solid-acceleration/xyz-control.mjs
node --import tsx spikes/solid-acceleration/filter.mjs --xyz --reverse
node --import tsx spikes/solid-placements/run.mjs --compare-xyz > xyz.jsonl
```
