# Spatial queries and exact plane distances

The [CPU profile](../solid-profile/profile-a863c48.md) identified two
frequent computations. Both can do less work without changing the BVH,
adding a cache or changing precision.

- **Box separation.** Read both arrays once and compare indexed endpoints
  through the first strict gap. The same loop handles XYZ bounds and the
  six diagonal axes. Contact at an endpoint still passes this filter.
- **Plane distance.** For a homogeneous point p and face origin o,
  each axis contributes `n[i] * (p[i] * o[3] - o[i] * p[3])`. A zero
  normal component eliminates two BigInt products and a subtraction
  before the normal multiplication. This also avoids allocating an
  offset vector for dense normals. Edge crossings still use the full
  signed integers at their original scale.

See [GEO-R131 and GEO-R132](../../spec/1250-static-solid-booleans.md).
Both changes have the same asymptotic cost as before.

## Measurements

The [replay](predicates.mjs) captures calls during one compilation of
each fixture. It checks every ordered query result and signed integer
against the previous functions from `10b4f58`. The table gives median
milliseconds per complete batch over 16 runs per version in four
Node 24.24.0 processes. Timing includes collecting the results and
excludes equality checks. Query replay covers the XYZ traversal.
Full builds also exercise diagonal bounds. Retained inputs and result
arrays change memory pressure, so the two replay savings cannot
simply be added to predict compile time.

| Batch | Calls | Original ms | Updated ms | Change |
| --- | ---: | ---: | ---: | ---: |
| Flange queries | 21,083 | 234.72 | 159.53 | −32.0% |
| Flange distances | 241,933 | 270.34 | 190.68 | −29.5% |
| Manifold queries | 7,728 | 73.38 | 54.12 | −26.2% |
| Manifold distances | 75,446 | 96.58 | 88.47 | −8.4% |
| Sculpture queries | 1,447 | 8.27 | 5.53 | −33.2% |
| Sculpture distances | 9,517 | 13.44 | 11.93 | −11.2% |

### Complete compilation

Each of four processes compiled the fixtures in a symmetric order,
alternating which version ran first across processes. These medians
include all eight runs per version, including startup. GLB export
and byte comparison took place outside the timed interval.

| Fixture | Original ms | Updated ms | Change |
| --- | ---: | ---: | ---: |
| Flange | 2,012.95 | 1,878.45 | −6.7% |
| Manifold | 631.10 | 606.25 | −3.9% |
| Sculpture | 107.70 | 106.20 | −1.4% |

The ranges overlap. The original flange ranged from 1,876 to 4,255 ms
and the updated one from 1,699 to 2,198 ms. A separate process warmed
each version once, then ran three symmetric cycles (six measurements
per version). Its medians changed by +0.9% on flange, −5.4% on manifold
and +0.7% on sculpture. Run times drifted upward during that series.
The replay evidence supports cheaper predicates. A consistent reduction
in total compile time remains uncertain.

All three GLBs matched byte for byte. Across 100 placements the
comparison matched exact results, buffers, diagnostics and repair
decisions for all 400 operations. There were 351 outputs, 21 construction
rejections and 28 conversion rejections. All 280 available volume
identities passed. The other 20 lacked a required operand result.

## Reproduction

Run from the library root. The preload installs the in-memory switch
before the comparison harness imports geometry. It affects only this
Node process. Use a fresh process for each invocation.

```sh
node --import tsx spikes/solid-acceleration/predicates.mjs
control=./spikes/solid-acceleration/predicates.mjs
node --import tsx --import "$control" spikes/solid-acceleration/filter.mjs --predicates
node --import tsx --import "$control" spikes/solid-acceleration/filter.mjs --predicates --reverse
node --import tsx --import "$control" spikes/solid-acceleration/filter.mjs --predicates --repeat
node --import tsx --import "$control" spikes/solid-placements/run.mjs --compare-predicates
```
