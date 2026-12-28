# Reusing plane evaluations within a triangle

At `43042cf`, each directed edge in a triangle-plane section evaluated
both endpoints. Each vertex belongs to two edges. GEO-R124 computes
three full signed values locally and passes them to edges (0,1), (1,2)
and (2,0). A crossing needs the exact magnitudes as interpolation
weights. The sign cache for shared contacts cannot provide those weights.

Each call to `meet` can visit zero, one or two sections. The box check
can reject a pair immediately. A coplanar or empty first section skips
the second. Counts from the three instrumented builds include both
operand intersections and the general boundary checker.

| Fixture | Triangle pairs | Sections | Previous evaluations | Current evaluations |
| --- | ---: | ---: | ---: | ---: |
| Flange | 15,792 | 23,983 | 143,898 | 71,949 |
| Manifold | 5,870 | 9,284 | 55,704 | 27,852 |
| Sculpture | 471 | 837 | 5,022 | 2,511 |

The isolated replay compares each flange result before reducing
homogeneous coordinates. A separate 9,000-case comparison varied axis,
oblique projection, vertex order, operand order and positive weights
including a factor of 2⁵⁰⁰. All 1,152 empty, 72 coplanar, 1,728 point
and 6,048 segment results matched, including references to input vertices.

## Timing and verification

Across eight passes per version in alternating order, replaying all
15,792 flange triangle pairs averaged 269.5 ms before and 230.1 ms
after. This measures the complete intersection routine, including
section construction and interval clipping. Reducing the number of
plane evaluations by half saved about 15% of that time.

| Complete build | Previous median (range), ms | Reused median (range), ms |
| --- | ---: | ---: |
| Flange | 2,363 (2,089–2,824) | 2,258 (2,110–2,662) |
| Manifold | 737 (705–790) | 761 (659–801) |
| Sculpture | 130 (119–144) | 126 (118–146) |

These four builds per version exclude source reads and export. The
differences are small relative to the variation between runs. All
three GLBs matched byte for byte. The placement sweep matched all 400
operations, including 351 outputs, 21 construction rejections, 28
conversion rejections and 79 repair attempts. All 280 available volume
identities passed.

## Replay

Run sequentially from the library root with Node 24 and commit `43042cf`
in local Git history. The harness switches only `meet` at both call sites.

```sh
dir=$(mktemp -d)
node --import tsx spikes/solid-acceleration/parity.mjs --section
node --import tsx spikes/solid-acceleration/filter.mjs --section
node --import tsx spikes/solid-placements/run.mjs --compare-section > "$dir/sections.jsonl"
```
