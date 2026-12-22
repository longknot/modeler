# Cubic Bézier profile segments

SPEC-1010 is approved. All tests are in
test/conformance/geometry/bezier-profiles.test.ts. Run them first against
the unmodified engine, then implement the following steps in order.

- LANG-R034 — src/language/ast.ts and parser.ts. Test argument spans,
  diagnostics, defaults and exact rule shadowing.
- IR-R040 — src/language/lower.ts and src/ir/{types,validate}.ts. Test
  numeric binding, document round trips and malformed invocation data.
- EVAL-R028 — src/evaluator/{index,bezier}.ts. Test positions, transforms,
  sampling, parameter attributes and separation from geometry passes.
- EVAL-R029 — finalize each chain before consumption. Test seam removal,
  normals, rail isolation, degenerate geometry and the shared point budget.
- GEO-R073 — check existing wall and cap construction with the two-cubic
  petal and a curved hole. No renderer or mesh format changes.

Document the working example. Verify the library check, tagged coverage,
a compile/export smoke test and independent conformance review. Keep
silhouette intersection and release work outside this change.
