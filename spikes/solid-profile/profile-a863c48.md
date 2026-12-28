# Solid compilation after indexed coordinate reuse

Measured on 2026-12-28 at `a863c48`. The [previous profile](profile-836ed12.md)
predates [exact ordering and split reuse](../solid-acceleration/order.md),
[dual rank pruning](../solid-acceleration/ranks.md) and
[indexed XYZ reuse](../solid-acceleration/xyz.md).

The flange median fell from **2.29 s to 1.91 s**. Boundary validation
remains the largest measured category. Classification and subdivision
now take similar shares. For a small next experiment, measure reuse of
barycentric weights during buffer conversion.

## Uninstrumented times

Five builds per fixture, including the first call. Times are milliseconds.
Process CPU includes other threads.

| Fixture | Previous median | Current median | Current range | Median process CPU | Output triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flange | 2,288 | 1,912 | 1,884–2,198 | 1,967 | 2,414 |
| Manifold | 728 | 702 | 635–800 | 838 | 884 |
| Sculpture | 168 | 143 | 133–209 | 208 | 186 |

All 39 timed runs matched the earlier source and GLB SHA-256 digests,
triangle counts and, where instrumented, structural counts. The same
Node version and CPU model were used. The two profiles were taken at
different times and cover several changes. The 16.5% lower flange
median is an observation across sessions. Use the linked alternating
replays to assess individual optimizations.

## Stage timers

Median percentage of elapsed compile time across five instrumented
runs per fixture. Each row has its own median. Triangle pair tests are
included in boundary validation. The rows cover selected work.

| Work | Flange before | Flange now | Manifold now | Sculpture now |
| --- | ---: | ---: | ---: | ---: |
| Boundary validation | 33.0% | 34.9% | 39.5% | 29.8% |
| ↳ Triangle pair tests | 15.7% | 16.4% | 18.6% | 11.0% |
| Fragment classification | 14.2% | 16.8% | 12.3% | 15.0% |
| Face subdivision | 19.6% | 15.9% | 13.8% | 13.7% |
| Edge split planning | 3.9% | 1.6% | 1.2% | 1.6% |

The six recesses consumed 52.5% of the flange build. Of 86,143
same-boundary pairs, 62,585 were resolved through a single shared
vertex (8.8% of compilation). The horizontal coplanar cases without
shared vertices accounted for 2.8%. Timed stage runs varied from
1.99 to 2.98 s for the flange, well beyond plain run variation.
A larger share alone does not establish an absolute slowdown.

## V8 CPU samples

Self time weighted by recorded sample intervals across three profiles
per fixture. The same work appears in the stage timers above.

| Function | Flange before | Flange now | Manifold now | Sculpture now |
| --- | ---: | ---: | ---: | ---: |
| `rounded` in rational.ts | 11.73% | 10.22% | 10.35% | 8.33% |
| `offset` in exact.ts | 12.08% | 9.29% | 6.56% | 4.78% |
| `gcd` in rational.ts | 8.68% | 7.55% | 8.14% | 7.04% |
| `lineSide` in rational.ts | 10.50% | 7.34% | 4.07% | 2.43% |
| Garbage collector | 2.96% | 3.13% | 4.62% | 6.36% |
| Inspector `post` | 2.86% | 4.26% | 7.00% | 20.74% |
| Samples | 6,070 | 5,052 | 1,886 | 462 |

On the flange, rounding under triangle construction fell from 3.22%
to 0.57% of all sample time. The share in `lineSide` under subdivision
fell from 7.85% to 4.12%. Of the remaining 9.29% in `offset`, 6.65
percentage points came from plane distance calculations, spread across
shared contacts, sections, ray parity and winding. Spatial queries
accounted for 9.04% inclusive. The inspector consumes a large share
of the short sculpture captures. Inlining can omit caller frames.

## Next experiment

See the [completed barycentric reuse experiment](../solid-acceleration/weights.md)
for timings and validation.

In [buffer conversion](../../src/geometry/solids/buffers.ts), each output
corner recomputes barycentric weights from an exact output vertex and
its source triangle. A separate untimed run counted these pairs by
object identity. Each run reproduced the corresponding GLB digest.

| Fixture | Calls | Unique pairs | Repeat calls | Inclusive sampled time |
| --- | ---: | ---: | ---: | ---: |
| Flange | 7,242 | 3,712 | 48.7% | 7.32% |
| Manifold | 2,652 | 1,410 | 46.8% | 7.28% |
| Sculpture | 558 | 286 | 48.7% | 6.68% |

Test a table local to one conversion keyed by both the original corner
triple and the exact vertex. Preserve source-specific weights across
seams, the outside-triangle diagnostic, rounding and output order.
Measure table overhead and verify byte identity before adopting it.
The repeat fraction alone cannot predict the time saved.

## Reproduction

Use the [previous profile commands](profile-836ed12.md#reproduction)
at `a863c48` with Node 24.24.0 on Linux x64 (Intel Core i7-8750H).
Only synchronous `compileGeometry` was timed. Source reads, imports,
export, hashing, rendering and playback are excluded. The local
`profile-a863c48.tgz` contains nine V8 profiles, per-scene reports,
run data, and the analysis scripts. From the library root, run
`node --import tsx /path/to/counts.mjs /path/to/extracted-directory`
to repeat the additional count. The four counts per row are calls,
unique pairs, unique pairs at an original corner and source triples.
