# Static surface projection experiment

Verified · 2026-12-30. Spike-local Node and offline browser checks.
Investigate placing MDG rule bodies on arbitrary triangle surfaces without
changing the production language, library, or Dustline.

## Interface and scope

The synchronous spike runner accepts ordinary static MDG with a single
explicit startshape and one or more headers of this form, plus the same
geometry resources as compileGeometry. Each header starts a line.

```mdg
rule PLACEMENT * CANDIDATES : project(TARGET, 0, -1, 0) { CACTUS {} }
rule NEAREST * CANDIDATES : project(TARGET) { MARK {} }
```

Names are simple ASCII identifiers. Use either no direction or three
finite decimal literals (optional sign and exponent) with nonzero vector
length. Use unique placement rule names and independent deterministic
target rules, with target transforms inside the named rule. No comments
or strings containing synthetic headers, animated inputs, modules,
projection in track construction, nested projections or placement variants.
This is a fixture adapter, not a parser proposal. Return geometry, anchors
and per-target and per-candidate evidence. Report invalid directions,
missing target rules, failed compilation and target evaluation invoking a
placement as errors, without returning partial results.

## Requirements, plan and acceptance

- PROJ-S001. The adapter MUST build one SPEC-1410 index per distinct target
  per run from the target rule compiled as an isolated identity root via
  SPEC-0920. In check.mjs verify reuse across placements, changed geometry
  on a fresh run, unrelated scene geometry excluded and the errors above.
- PROJ-S002. After composing the parent and indexed candidate, a direction
  MUST select the first forward hit in fixed world axes, including hits
  at distance zero and either face. A miss MUST skip the body and continue in order. Use SPEC-1410
  ties, coplanar rays and degenerate handling. Test stacked surfaces,
  a through-hole, an underside, an oblique ray and a transformed wall.
- PROJ-S003. Without direction the adapter MUST use unsigned closest point
  on the same triangles. Test a point inside a closed shape, a point outside
  a finite face and an empty target (no placements).
- PROJ-S004. A hit MUST replace only the composed position before evaluating
  the body. Compare anchors and emitted geometry to unprojected controls
  for orientation, scale, color, weights and local offsets. Repeat a seeded run.
- PROJ-S005. The same mechanism MUST ground a road-driven set of at least
  100 variable-scale cacti on Dustline's displaced LAND triangles. Check
  all base anchors against the independent ground sampler within 0.0001 m,
  verify no misses, and report triangle count and index and query timings
  separately. Timings are observations, with no speed threshold.
- PROJ-S006. An offline WebGL2 preview MUST display actual target triangles,
  projected marker geometry and optional origin-to-hit guides from the
  experiment. In browser.mjs check that switching from down to up to
  nearest changes placements on the same layered target, that the displayed
  counts agree with the fixture, and that orbit and guide controls redraw
  without errors or external requests. This preview is separate from Dustline.

Every test in check.mjs carries the corresponding spike ID. Use 1e-5
absolute coordinate tolerance unless otherwise specified. The experiment
uses an in-memory evaluator hook at indexed expansion, leaving other
iterator paths alone. No legacy counterpart or production parity claim.

## Changelog

- 2026-12-30 · Proposed a static test of surface queries inside MDG iteration.
- 2026-12-30 · Approved under ADR-0009 after independent and self-review.
  The isolated experiment has observable acceptance checks and delegates
  distance and tie semantics to SPEC-1410. Clarified zero-distance hits.
- 2026-12-30 · Approved PROJ-S006 after independent and self-review under
  ADR-0009. A visual comparison makes directional misses and edge snaps
  observable on the same candidates.
- 2026-12-30 · Implemented PROJ-S001–006 in the isolated bundle and offline
  preview. Guard target dependencies even for empty tracks.
- 2026-12-30 · Verified after independent conformance review, ten CPU
  checks, the native Chrome preview check and the library check suite.
  See README.md for the placement comparison and timings.
