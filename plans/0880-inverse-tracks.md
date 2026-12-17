# Inverse track clauses

All tagged tests belong to test/conformance/animation/inverse.test.ts.

- ANIM-R055 — tokenization, parser, AST, lowering and IR validation. Check both modes, diagnostic locations and serialization.
- ANIM-R056 — shared frame inversion in ordered iterator expansion and nested track collection. Verify fractional cancellation, paired indices, spline and the pendulum construction.
- ANIM-R057 — validate continuous scales once and discrete keys only on use. Exercise empty, negative, singular and unknown tracks.
- ANIM-R058 — retain inverse intent in cached track views and certify bounds. Compare seeks and uploads with the direct evaluator.

Verify the Motion sample separately using existing RND-R139 and RND-R176. Preserve unrelated work in the live catalog.
