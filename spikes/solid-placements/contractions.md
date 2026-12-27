# Contracting vertices that round together

[Original sweep](results.md) · [Placement IDs and replay commands](README.md) · [GEO-R113](../../spec/1250-static-solid-booleans.md)

## Results

The same 100 placements produced **350 checked outputs in 400 operations**,
up from 337. All 337 previously successful buffers matched the converter
at `3bb8717` in a deep comparison on the same exact solids. The 13 new
outputs passed Khronos GLB validation without errors or warnings.

| Outcome | Before | GEO-R113 |
| --- | ---: | ---: |
| Exact results | 379 | 379 |
| Rejected during contraction | 25 | 9 |
| Rejected later in conversion | 17 | 20 |
| Checked buffers including 37 empty results | 337 | 350 |
| Placements with all four outputs | 66 | 68 |

All 280 available volume identities passed again. The same 20 equations
were unavailable because construction rejected an operand of the equation.
These are counts for deliberately challenging fixtures. The rerun included
comparison work and concurrent checks, so its timings are unsuitable for
benchmarking.

## Why order matters

Consider a chain of three points, A–B–C, that rounds to a single
Float32 position. If the vertex list starts with A, C, B, the previous
converter tried to contract A and C before they shared an edge.
Contracting A and B first can turn the remaining pair into a legal edge.
The same reasoning applies to edges with extra common neighbours.
Recheck the link after the surrounding triangles change.

GEO-R113 retains every legal step of the initial index scan and defers
blocked pairs. It then visits surviving triangles in slot order and
contracts eligible edges using current vertex-to-face incidence.
Each contraction removes two triangles and one duplicate position.
If a scan makes no progress, conversion stops with GEO-E011. Source
attributes still come from the original exact corners. Diagonal repair
and the complete boundary audit still run under their existing rules.

## Trial and implementation

The baseline had 25 rejections during contraction. The trial tried
three greedy orders on those exact results, scanning edges in face
order, reverse face order and vertex index order. All three recovered
the same 13 outputs. The implementation preserves the original
fast path for successful placements.

These are the newly accepted operations, with emitted triangle counts.
A dash indicates no new success for that operation.

| Placement | Intersection | Union | A−B | B−A |
| --- | ---: | ---: | ---: | ---: |
| `ball-ball/unit` | 580 | 1,716 | 1,148 | 1,148 |
| `ball-box/half` | 898 | 354 | 330 | — |
| `ball-box/unit` | 544 | — | 544 | — |
| `ball-box/offset` | 332 | 928 | 912 | 348 |

Eleven of the thirteen also needed diagonal repair. The two
`ball-box/unit` successes passed directly after contraction. Its union
now reaches the orientation check, which rejects a collapsed or reversed
triangle. The intersection and union of `cylinder-cylinder/tiny` also
advanced past contraction and failed the orientation check.

## Why some contractions must fail

The following read-only diagnostic examines the original exact faces.
It never uses a forced merge to produce output. Run it on a fresh sweep.

```sh
node --import tsx spikes/solid-placements/run.mjs > /tmp/placements.jsonl
node --import tsx spikes/solid-placements/blocked.mjs < /tmp/placements.jsonl
```

- **Disconnected vertices.** Contractions can only combine endpoints
  of an edge within one rounded position. Such operations cannot bridge
  two disconnected components of that group. The two differences in
  `ball-ball/tiny` and the unions in `cylinder-cylinder/gap` and
  `fork-box/gap` have disconnected groups.
- **Too many faces on one edge.** Every original triangle with three
  distinct rounded positions survives any complete contraction sequence.
  If four such triangles share a rounded edge, a legal sequence cannot
  produce that boundary. The link check preserves two incident faces
  per edge. All nine remaining cases have such edges.
  The five with connected groups are both differences for
  `cylinder-cylinder/tiny` and `fork-box/tiny`, plus the intersection
  for `cylinder-cylinder/overlap`.

Trying more orders cannot fix these two obstructions. Passing both
diagnostic checks alone does not establish that a safe order exists.
