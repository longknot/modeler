# Arc-length resampling

SPEC-1030 is approved. Use isolated fixtures in
test/conformance/animation/resample.test.ts. Run tagged tests against the
old grammar first, then implement the following steps in order.

1. ANIM-R075 — contextual syntax and v1 JSON. Extend src/language AST,
   parser and lowering, src/ir types and validation. Test argument
   spans, bound parameters, malformed operands and JSON round trips.
2. ANIM-R076 — uniform poses in src/animation/resample.ts. Check uneven
   tracks, 3D lengths, interpolated fields, stationary segments and ties.
3. ANIM-R077 — indexed sites and forwarded tracks in src/evaluator/index.ts
   and src/animation/tracks.ts. Test closed placements, paired indices,
   source rates and timed reads at the final interval.
4. ANIM-R078 — pass-local cache and composition. Check source identity,
   interval bounds, missing sources and live versus baked connections.
5. ANIM-R079 — compare retained and direct geometry after out-of-order
   seeks with a reverse clock, checking a single upload and live links.

Keep density, orientation generation and intersection syntax separate.
Document the difference between resampling and shifting time, run the
library check, audit traceability and verify the built example and
independent conformance review.
