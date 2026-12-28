# Solid Boolean placement sweep

[Results and replay IDs](results.md) · [MDG fixtures](cases.mjs) · [SPEC-1250](../../spec/1250-static-solid-booleans.md)

See [the follow-up on contraction order](contractions.md) for the
GEO-R113 results. The original matrix below remains the baseline.

## Findings at `72812a9`

All 100 pairs prepared. Of 400 operations, 379 produced an exact solid
and 337 passed Float32 conversion, including 37 valid empty outputs.
All four operations converted in 66 placements. All 280 available volume
identities passed. Rejected construction left 20 equations unavailable.

| Stage | What happened | Replay |
| --- | --- | --- |
| Exact construction | 17 rejections involved edge or vertex topology. Edge-only contact makes a union non-manifold. | `cylinder-cylinder/touch` |
| Exact budget | Four operations exceeded the 4,096-triangle limit with a concentric one-degree rotation. | `ball-ball/rotate` |
| Float32 contraction | 25 rejections preceded any diagonal retry. Fourteen failed the edge-link test and eleven failed the vertex-collapse test. | `ball-ball/unit` |
| Diagonal retry | 61 of 78 calls recovered the mesh. Thirteen found no eligible swap and four revised meshes failed validation. | `ball-ball/half` and `ball-ball/diagonal` |

The three poses `tiny`, `overlap` and `gap` differ from coincidence or
nominal contact by 10⁻⁸. Together they account for 25 of the 42 conversion
rejections. Fourteen contraction rejections occur outside those poses,
all on `ball-ball/unit` or `ball-box/{half,unit,offset}`.

**Investigate contraction order first.** For `ball-ball/unit`, grouping
the exact vertex IDs by their rounded XYZ gives 18 groups with more than
one member in each operation. Each group is connected by edges inside
the group, with up to eight vertices rounding together. At this revision,
conversion merged into the first vertex encountered in index order.
Try alternate sequences of individually legal edge contractions in a
spike, then rerun the full boundary audit. Connectivity alone does not
prove that any sequence is safe. Keep `fork-box/gap` as a negative control.
Its union has four disconnected pairs rounding together across a gap.

A separate replay without the observer matched the emitted counts and
diagnostics of all 24 operations for `ball-ball/{unit,half}`,
`ball-box/half`, `cylinder-box/touch`, `cylinder-cylinder/touch` and
`fork-box/gap`. Construction time varied substantially. The largest
individual call was A−B on `ball-box/turn` at 4.86 seconds. Repeat timings
under controlled load before drawing performance conclusions.

## Reproduce

Run from the library root with dependencies installed. The recorded run
used Node 24.24.0 and the library at `72812a9`. The spike uses Node's
synchronous module hooks. No browser, renderer or sibling project is needed.

```sh
node --import tsx spikes/solid-placements/run.mjs > /tmp/placements.jsonl
node spikes/solid-placements/report.mjs < /tmp/placements.jsonl > /tmp/placements.md
```

Replay one placement or a whole pair by passing its ID. The runner writes
one JSON line per placement. The report expects the complete sweep.

```sh
node --import tsx spikes/solid-placements/run.mjs ball-ball/unit
node --import tsx spikes/solid-placements/run.mjs cylinder-box
```

Append `--compare` to replay the same placements with only the original
axis-aligned boxes. Each placement checks the [GEO-R116 diagonal filter](../solid-acceleration/bounds.md)
against this reference. It compares exact coordinates, faces, source data,
volumes, shells, output buffers and diagnostics directly. Reserve this
mode for correctness checks since it reads lazy volumes for comparison
and retains both runs in memory per placement.

Use `--compare-contacts` instead to retain 18-DOP filtering in both runs
and compare both contact shortcuts against the full check on every candidate.
Use `--compare-coplanar` to isolate GEO-R118. This keeps the shared-contact
checks (GEO-R117) active in both runs and disables only projected separation
in the control. Use `--compare-subdivision` to compare GEO-R119 with the
[previous 3D subdivider](../solid-acceleration/subdivision.md) at
`2cb893d`. Use `--compare-parity` to compare GEO-R120 with the previous
[ray parity checker](../solid-acceleration/parity.md) at `d126122`.
Use `--compare-signs` to compare GEO-R121–123 with the
[shared-contact tests](../solid-acceleration/signs.md) at `6ef2df2`.
Use `--compare-section` to compare GEO-R124 with the
[triangle-plane sections](../solid-acceleration/sections.md) at `43042cf`.
These four modes need the respective commit in local library history.
The comparison covers intermediate boundaries and rounded output, including
unsuccessful conversions and repair retries.

To print the two input grammars for a case, use the same fixture generator.

```sh
node --input-type=module <<'JS'
import {cases, source} from './spikes/solid-placements/cases.mjs';
const {a,b,pose} = cases.find(c => c.id === 'ball-ball/unit');
console.log(source(a), source(b,pose));
JS
```

## Interpretation

Five shape pairs share 20 deterministic transforms. A stays fixed. The
native BALL has 960 triangles. The box, 24-sided cylinder and U-shaped
fork are capped LINETO profiles with 12, 92 and 28 triangles. All inputs
initially span −1 to 1 along each axis. The cylinder profile uses fixed
decimal coordinates to make its four axial extremes exact.

The grid deliberately includes difficult inputs. Treat the counts as
diagnostics for these fixtures. They do not estimate the probability of
failure in arbitrary models. The `touch` pose aligns bounding boxes.
At x = 2 the two BALL extrema differ in Z by about 1.22 × 10⁻¹⁶.
Two polygonal balls in this pose therefore remain disjoint. The cylinder
pair shares an edge, and the fork and box share a face.

- **Preparation and construction** (GEO-R098–101, GEO-R105).
  Each pair is prepared once per placement. All four operations use
  those inputs. A rejected operation does not prevent the other three
  from running. A zero-triangle result is a valid empty solid.
- **Volumes** (GEO-R099, GEO-R107). Read the exact result before expansion.
  Let I denote intersection. Check V(union) + V(I) = V(A) + V(B),
  V(A−B) + V(I) = V(A) and V(B−A) + V(I) = V(B) by integer cross
  multiplication. The checker uses its own unreduced sums. A missing
  operand for an equation makes just that check unavailable. A failed
  identity or input preparation makes the process exit unsuccessfully.
  Consistency alone cannot certify the shape of the result.
- **Float32** (GEO-R104, GEO-R111–112). The runner intercepts the
  diagonal helper import in buffers.ts and forwards each call unchanged.
  It records whether the helper proposed a replacement and whether
  conversion ultimately succeeded. Rejected contractions can occur
  before this helper is reached. The library keeps every validation gate.
- **Time**. The report separates MDG preparation, exact construction,
  first volume read and buffer conversion. The raw times exclude report
  generation and checking the equations. Empty results and early exits
  can be cheap. Single-run values include JIT and GC variability.
