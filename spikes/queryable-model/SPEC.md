# Queryable compiled model experiment

Verified · 2026-12-31 · Throwaway work under spikes/ only.

Test Alternative E from the workspace note on a queryable compiled model.
Can a static definition serve MDG placements, host queries and a custom
renderer in either order, even after the last placement disappears?
Keep the production parser, API, serialized IR, views, samples and specifications
unchanged. This is the first headless experiment. Track handles, attached
views, a document hierarchy, live editing, asynchronous kernels, eviction
and alignment are later work. No legacy behavior is being changed.

## Experiment plan and acceptance

Use the library's parser, lowering, evaluation, geometry and surface queries.
Use spike-local IDs as in the Dustline experiment. Each check below runs
with Node from the library checkout. Lumen comparisons explicitly require
the external example. No sibling is required by the library checks.

- QUERY-S001. compileModel(source, options) MUST parse and bind once, resolve
  imports and snapshot height maps at compile, without running the start rule.
  Return {ok:true, model} or {ok:false, diagnostics}. Support resolver, params and heightMaps.
  check.mjs checks invalid syntax, one resolver call, changed input and a
  scene failure independent of a successful definition.
- QUERY-S002. model.surface(name) MUST return {ok:true, value} for an exact
  qualified target using SPEC-1420 isolation at time zero with live defaults.
  It works even when unused. The surface offers detached getGeometry() and
  SPEC-1410 raycast/closestPoint, sharing one successful mesh and at most
  one lazily built index per name with scene projection, in either order.
  check.mjs checks counters, empty targets, mutation, qualified names, both
  call orders, and definition versus occurrence. Reject unknown names or
  nested projection targets with EVAL-E001 or EVAL-E013 respectively. Never cache failure.
- QUERY-S003. model.sample({time}) MUST return a fresh scene geometry and
  anchor snapshot {ok:true, geometry, anchors} or diagnostics. Default time zero. Use fresh pass-local
  state per sample and compare static scenes against compileGeometry.
  check.mjs repeats times out of order on an animated fixture and compares
  sequential selectors and seeded choices with and without extra reads.
  Evaluate in world space. Backend admission and retained playback are out
  of scope. Reject negative or nonfinite times with API-E004.
- QUERY-S004. model.dispose() MUST release owned cache and compilation state,
  be idempotent and invalidate borrowed surfaces. Model calls then return
  API-E004 diagnostics and handle methods throw a typed API-E004 error.
  check.mjs verifies detached snapshots outlive the model.
- QUERY-S005. games.mjs MUST compare Lumen's two query orders with the
  capture path for globe buffers, scene geometry, anchors, direct beams
  and relay visibility. Removing both projected rules from the start
  traversal must leave a successful identical terrain query.
- QUERY-S006. games.mjs MUST reproduce the checked-in Dustline MDG spike's
  detached land positions, packed vertex data and gate poses with one
  isolated build and index. Measure fresh startup, repeated identical
  query workloads and retained memory against capture in bench.mjs.
  Report observations, no speed threshold. Include method and limitations.

## Changelog

- 2026-12-31 — Proposed a bounded spike to evaluate the first three steps
  of the note before considering new production requirements.
- 2026-12-31 — Approved under ADR-0009 after independent and self-review.
  Both games already have a reference implementation. A spike can measure
  reuse and memory without committing the library to a new API. Clarified
  diagnostics, lazy indexing and the empty start traversal check.
- 2026-12-31 — Implemented the isolated headless model, comparison fixtures
  and fresh-process benchmark. Extracted the Dustline spike's existing
  packing function for both callers.
- 2026-12-31 — Verified after independent conformance review. Seven focused
  checks, two game comparisons, all 25 existing Dustline CPU checks and
  npm run check passed. Benchmark observations are in README.md.
