# Track definitions and attached views

Verified · 2026-12-31 · Throwaway follow-up to ../SPEC.md under spikes/ only.

Exercise step four of the workspace queryable compiled model note. Use the
engine's actual track, connection, animation and view implementations. A local
bundle may expose private compilation boundaries in memory. Keep production
files, serialized IR, MDG, package exports and the first experiment's behavior
unchanged. Limit this probe to synchronous native geometry, seed zero, model
defaults for definition reads and explicit seeks. Exclude cache eviction,
editing, external meshes, custom fonts, occurrence queries and new syntax.

## Experiment plan and acceptance

Run the tagged Node checks in check.mjs after building the local bundle.
Use the same bundle for a headless Chromium check with WebGL2.

- QUERY-S007. model.track(name) MUST look up an isolated named rule or
  resolved expression, even if unused, by exact qualified name. Return
  {ok:true,value} or {ok:false,diagnostics}. Hide generated helpers from
  both host lookups, using EVAL-E006 for unknown tracks and the existing
  EVAL-E001 for unknown surfaces. Test a qualified resample alias, one
  resolver call across queries and attachments, and a sequential selector
  whose first scene consumer differs from the isolated definition. Extra
  reads before or after evaluation MUST leave samples unchanged.
- QUERY-S008. keys() MUST return detached resolved frames. sampleTime(t)
  MUST solve live connections at nonnegative finite seconds. Compare a
  unit rod with a moving driver against analytic positions and scene
  anchors between keys, including reversed seek order, within 1e-5.
  Show an error above 0.39 for interpolation of solved endpoints.
  closestPoint(center) and firstIntersection(center,radius) MUST return
  detached frames on the ordered key polyline or null for a miss. Test
  traversal order and mutation. Handle methods MUST throw typed errors for
  invalid time, center (three finite numbers) or radius (finite, nonnegative)
  with API-E004 and for an unsolvable timed connection with ANIM-E008.
  Empty tracks yield no keys and null reads for valid inputs.
- QUERY-S009. model.attach(options) MUST return a view in the same result
  envelope using the existing lowered input and shared static surface cache.
  Each view owns its backend, animation plan, pose, camera and live values.
  Test two injected backends with different seeks, camera and live edits,
  unchanged peer anchors and rendering state, one mesh and index across
  projections and host reads, and failed admission at low bone capacity
  without affecting peers. Over-capacity live scenes MUST return
  {ok:false,diagnostics} with ANIM-E005 and dispose the failed backend.
  In browser.mjs check that two WebGL2 canvases render nonblank images,
  a change in one leaves the other unchanged on redraw and seeking back
  restores the original pixels. Set the peer time only once. Illustrate
  independent seeks, camera and live settings in a local two-canvas demo.
- QUERY-S010. Disposing a model with attached views MUST throw API-E004
  and leave it usable. Disposing a view twice MUST be safe and leave its
  peer usable. After the last view closes, model disposal MUST be idempotent.
  Track and surface methods then throw API-E004, model lookups and attach
  return API-E004 diagnostics, and detached frames remain valid.

## Changelog

- 2026-12-31 — Proposed this experiment to test definition isolation,
  continuous constraints and separate view ownership before API design.
- 2026-12-31 — Approved under ADR-0009 after independent and self-review.
  Clarified miss versus error semantics and failed view cleanup. The probe
  can test both boundaries without shipping a new compilation contract.
- 2026-12-31 — Clarified QUERY-S007 and QUERY-S009 after conformance
  review. Approved under ADR-0009 to avoid exposing generated names and
  resetting the peer during verification. The demo uses the same fixture.
- 2026-12-31 — Implemented the track handle and view adapter with a
  guarded local build and an offline two-view example.
- 2026-12-31 — Verified after independent spec and conformance reviews.
  Six Node checks, two Chromium checks, the earlier seven checks, both
  game comparisons and npm run check passed. See README.md for results.
