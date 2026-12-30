# Precomputing MDG transforms

[Measurements by stage](measurements.md) · [Raw timings](timings.json) · [Output comparisons](checks.json) · [Winding trace](winding.json) · [Experiment scope](SPEC.md)

## Recommendation

Prioritize preparing the retained animation replay order and reusing a frame
when it has exactly one consumer and that consumer is a child step. Keep the original
arithmetic. This was the clearest speedup with exact sampled poses on both
moving models. Before production, cover other kinds of retained plans,
live material validation, connection failures and memory per plan. Keep
direct live quaternion input as a separate API decision for physics engines.

### Retained sampling

The [initial experiment](replay-pilot.json) and [repeat run](replay.json)
gave these medians in microseconds per update. Percentages use the median of the ten ratios
to stock in the same round. Wins count faster rounds out of ten.

| Model | Stock | Prepared order | Order + reuse | Reuse setup once | Clones per update |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vehicle, initial | 389 | 353 (−10.3%, 8 wins) | 224 (−42.1%, 10 wins) | 91 | 165 → 58 |
| Vehicle, repeat | 344 | 315 (−10.0%, 10 wins) | 201 (−41.1%, 10 wins) | 78 | 165 → 58 |
| Kustvind, initial | 1,731 | 1,708 (−1.6%, 9 wins) | 1,628 (−7.5%, 10 wins) | 127 | 197 → 109 |
| Kustvind, repeat | 1,820 | 1,771 (−1.1%, 6 wins) | 1,670 (−6.6%, 9 wins) | 126 | 197 → 109 |

Both variants matched every output, including signed zeros, through forward
and reverse playback. They performed the same rotations as stock. The
vehicle benefits more because many transforms lie between observable
outputs. Sample-local frame reuse saves 107 clones while retaining all
39 outputs. Kustvind has 88 outputs and still has to sample its tracks.
In the initial run the middle six batch averages for the vehicle spanned 358–403 µs for
stock and 212–233 µs with reuse. For Kustvind those ranges were
1,622–1,929 µs and 1,562–1,657 µs. Different benchmark processes had
different baseline times, so compare variants within each run. These
figures describe CPU work per pose only.

### Precomputing Euler rotations

- Preparing individual static rotations (A) and the repeat control (step)
  preserved every compared numeric component. A reduced total build time
  by 3.4% on the recursive tree in the paired comparison. It moved 98,298
  axis-angle calculations out of the hot loop at a cost of six up front.
- Field Oak required only 252 prepared rotations instead of 263,264
  axis-angle calls during evaluation, yet total build time rose 1.2%.
  Both knot builds were also within 1.2% of stock. Kustvind was noisy,
  with the middle six stock builds spanning 943–1,555 ms. There is little
  evidence for enabling this optimization generally.
- The vehicle still needs the nine rotations driven by live values each
  sample. A removed the other 82, yet won only three of ten replay rounds.
  Full local poses (C) saved 40.4% in that run but failed geometry parity.

### Why folding is unsafe

The repeat control and A keep quaternion multiplication and normalization
in their original order. B and C change how the floating-point operations
are grouped. B stayed within tolerance on the six workloads, yet changed
4,950 buffer scalars in Field Oak. In a [small extrusion](winding.json)
with a parent rotation of 17° around Y, combining the child's Y rotation
of 1° and Z rotation of −29° reversed two triangles.

C changed the Kustvind command stream by at most 1.78 × 10⁻¹⁵, yet
**86 of 91,988 triangles reversed winding**, all in the BLADE profile.
[emitProfileTriangle](../../src/geometry/index.ts) swaps the second and
third vertices when the geometric normal dotted with the summed vertex
normals is negative. Near perpendicularity, rounding changes the sign.
For triangle 73,733 the dot changed from −1.00 × 10⁻¹³ to +2.15 × 10⁻¹³.
The probe verified every swap. The 0.083 buffer difference compares
different corners of a triangle. Separately, with a parent translation
of 1 and child translations of +10¹⁷ and −10¹⁷, C returned 1 where
stock returned 0. A change to the winding test alone would leave this
second problem unresolved.

## Design

The Pascal implementation in `TCFDGParamList.Rotate` accumulated quaternions
when parsing. Its translation routine rotated each local step before combining
it with the previous steps. Modern Modeler also stores quaternion orientations,
but a scalar rotation in `applyTransformValue` computes sine and cosine on
each visit, including live replay.

This experiment starts after parsing, parameter binding, unit conversion and
lowering. It preserves the input IR. The reference and all variants use
separate in-memory esbuild bundles of the same modeler-v2 source at
`1e25ce7`. The two experimental opcodes exist solely in the private executable
copy. The runtime adapters in [engine.mjs](engine.mjs) check that every source
hook matches exactly once. No production files or MDG samples are rewritten.

| Variant | Preparation |
| --- | --- |
| stock | Pass lowered IR directly to the original evaluator. |
| step | Prepare each repeat increment once, dividing by the total or taking the appropriate root for scale. This isolates division and repeated temporary transform allocation. |
| A | Also replace each static axis rotation with its XYZW quaternion. Keep the existing multiply and normalization order. |
| B | Also reduce each adjacent run of static rotations from the identity, in source order. Apply its product once. |
| C | Also collapse contiguous static translations, rotations and scalar scales into local poses, using the existing fixed-track composition and bounds logic. Single operations keep A's representation and rotation-only runs use B. |

The pass stops at live variables, material and attribute edits, commands
and repeat boundaries. It processes nested bodies independently. Rebinding
ordinary parameters would require preparing the scene again. Changing live
values uses the original retained replay. The spike has no live quaternion
parameter or physics engine.

## Workloads and method

- The recursive tree creates 16,383 branches, one triangle per branch, with
  two six-operation child transforms per invocation. It intentionally puts
  more work into the evaluator than into triangulation.
- Knots uses the gallery defaults and a second run with the p_5_16_18
  settings. Its three orbit tracks divide their rotations over 4,000 or
  2,000 increments. The five-sided profile stays unchanged.
- Kustvind uses the complete gallery model, including its setting, moving
  linkages and camera. Field Oak uses the default leaf density.
- The synthetic live vehicle uses one body, four wheels and 34 anchors.
  Ten changing numeric inputs drive position, body attitude, steering,
  wheel spin and suspension travel. Anchor detail is deliberately high
  to exercise replay beyond the five rendered parts. The small translation
  ranges satisfy the current retained BALL precision check.

[fixtures.mjs](fixtures.mjs) uses MDG files directly from the adjacent
playground checkout (`3f28c0c`), with default settings from each grammar. The experiment
does not load scene manifests, images or shaders. Workload hashes include
the source and overrides.

Each measurement forces garbage collection before starting the timer.
Two warm-up rounds precede ten measured rounds per scene. Rotate the five
variants, then reverse and rotate again. Each occupies each execution position
twice. Measure preparation, recorded evaluation and strict retained plan plus
geometry construction with seed 0. Total spans the three stages. The reference
preparation measures a pass-through call and clock overhead. Retained sampling
uses 128 prebuilt time inputs per Kustvind build or 512 live poses per vehicle
build. The vehicle has no time tracks, so only its live map affects the
pose in the primary 16-second sweep. The separate correctness run
instruments transform dispatches, repeat
divisions and axis-angle calls. The playback counters there cover five samples.

These are CPU timings in Node on one machine. They exclude parsing, lowering,
public API patch validation, rendering, uploads and physics. The GC setup
cannot prevent collections during measurement. JIT specialization, CPU
frequency and allocator behavior can affect comparisons. Check the spreads
and paired wins before interpreting small differences.

## Retained replay follow-up

[order.mjs](order.mjs) walks the retained program graph once, in the
same parent-first order as [samplePrograms](../../src/animation/program.ts).
The ordered variant replaces the per-sample traversal, stack and node map
with a list of steps and integer parent indices. The reuse variant also
lets a child take over its parent's scratch frame when it is the only
consumer. Every output counts as a consumer, including an anchor that's
also a parent. A fresh array holds the frames for each sample. Reuse
preserves the orientation normalization normally performed by cloning.

[replay.mjs](replay.mjs) starts from unmodified scalar instructions in all
three cases. It checks every sampled output against stock in forward and
reverse order, including previously returned poses and the original inputs.
It then measures two warm-ups and ten rounds with rotating starts and
alternating direction. Each round measures the schedule separately before
timing a batch of 384 live poses or 96 Kustvind seeks. The batch uses each
model's own duration. Timing includes building bone matrices and anchors.
Clone counts refer to frame clones in the replay loop. The initial run
counted clones during setup. The repeat run queries counts separately,
outside both timers. The commands below reproduce the repeat run and
retain the initial run for comparison. No heap sizes or GPU costs were
measured.

## Reproduce

From the library root with dependencies installed and modeler-playground as a
sibling, run each command separately.

```sh
cd spikes/transform-preparation
node check.mjs
node probe.mjs
node --expose-gc bench.mjs
node --expose-gc replay.mjs
node report.mjs
../../node_modules/.bin/biome format --write *.json
```

The parity check writes its results before asserting the acceptance criteria.
It exits with a failure for C on Kustvind. This is a measured rejection.
The probe traces the responsible decisions. Timings for rejected candidates
are included for comparison. Keep the machine idle during timing. The report
checks fixture hashes, counts, execution order, medians and ranges.
