# Static transform preparation experiment

Status: Verified (experiment only) · 2026-12-30

Compare the legacy idea of precomputing rotations against the current CPU
evaluator and retained plan. Isolated throwaway code only. No library,
serialized IR, public API, live quaternion syntax or gallery changes.

## Decisions and test plan

- TRP-S001. The reference MUST run unmodified source. A MUST precompute
  static axis quaternions. B additionally MUST fold adjacent static rotations
  in source order. C additionally MUST compose contiguous static translations,
  rotations and uniform scales as a local pose. Divide repeat operands before
  preparing them, using the existing exponent rule for scale. Live bindings,
  attributes, calls, repeats and other instructions MUST break runs. Reuse
  existing retained replay and unit quaternion rules. Test ordered mixed
  transforms, barriers, noncommutation, negative scales and divided increments.
- TRP-S002. Check all candidates against the reference with fixed seeds,
  including a recursive branching tree, two actual knot configurations,
  Kustvind and a live articulated vehicle. Compare command structure, numeric
  frames, geometry streams and retained output (bones, anchors, camera,
  lights) over repeated seeks, changed live poses and a return. Report exact
  changes and magnitude separately. Fail on missing/reordered structure,
  nonfinite numbers or changes beyond 1e-5 absolute or relative for these
  ordinary workloads. A MUST preserve exact output. Include separate hostile
  numeric probes and report divergences even if no ordinary model fails.
- TRP-S003. Measure preparation, recorded evaluation, plan plus geometry,
  total from lowered IR and retained sample time separately with warm-up,
  balanced execution order and at least seven measured samples. Record
  workload sizes, operation counts, sample spread, environment and raw
  timings. Keep correctness comparisons and instrumentation out of timings.
  Include reproducible instructions and limitations. No speed threshold.

Local experimental tags only. Run check.mjs for TRP-S001–002, bench.mjs for
TRP-S003. Compare only valid, lowered inputs with fixed parameter values.
C may change rounding, pruning, intermediate checks and conservative bounds.
Do not promote it on performance alone. Public grammar/IR validation,
malformed-input behavior and GPU frame rate are out of scope.

Approved 2026-12-30 after independent and self-review. Include a repeat-only
control to isolate the effect of preparing divided increments in A–C. Require
exact output for that control too. Compare numbers with Object.is and use
1e-5 × max(1, |reference|, |candidate|) as the absolute tolerance. Keep a
count of changed components even below tolerance. This experiment runs from
lowered IR, using private in-memory evaluator bundles.

## Retained replay follow-up · Approved · 2026-12-30

- TRP-S004. On Kustvind and the anchor-heavy vehicle, compare the unmodified
  retained sampler with a preplanned execution order using the original
  scalar operations. Build the order once for stable plan outputs. Preserve
  every operation and normalization in order. Never mutate input tracks,
  constants, live maps, earlier outputs or results from other samples.
  Check exact equality including signed zero for all sampled fields across
  moving inputs, repeated time and a return to the initial pose. Fail on
  any difference. Measure one-time schedule cost separately, operation and
  clone counts, and sample time with balanced paired order over ten rounds
  after warm-up. Exclude compile, inputs, counters and validation from
  timings. Record reproducible results and limitations. No speed threshold.

Use replay.mjs with a tagged comparison and a separate timed phase.
This is a spike-only ablation to investigate C’s retained speedup.

Approved 2026-12-30 after independent and self-review. Include both a
scheduled version retaining clone calls and one reusing unobserved, single-use
parents. The shared chassis, wheel mounts and hub anchors exercise fanout.

## Changelog

- 2026-12-30 · Approved TRP-S001–003 after review to isolate preparation
  cost and expose any changes in output. Approved TRP-S004 separately to
  test exact replay without regrouping arithmetic.
- 2026-12-30 · Implemented and verified TRP-S001–004 after independent
  conformance review. Moved clone counting outside the setup timer and
  repeated the replay benchmark. Both replay variants matched all reference
  poses. The parity check rejected C on Kustvind and the winding probe
  exposed a separate counterexample for B. Verification covers the
  experiment and its evidence only. No library change is approved here.
  Library `npm run check` passed with 1,482 tests passing and 21 skipped.
  See [results and reproduction](README.md).
