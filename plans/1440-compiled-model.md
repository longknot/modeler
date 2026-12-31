# Implement queryable compiled models

[SPEC-1440](../spec/1440-compiled-model.md) is Approved for implementation.
[ADR-0020](../adr/0020-compiled-model-ownership.md) sets the ownership
boundary. This plan covers library work only. Preserve the existing
factories, package entry points, one-shot lifetimes, serialized IR and
MDG. Do not copy the probe's bundle substitutions or import spikes.

## Requirement map

Implementation paths are relative to src. New library tests live under
test/conformance/api. Each row gives the test title to write first.

| Test file | Case | Implementation |
| --- | --- | --- |
| `compiled-model.test.ts` | `[API-R080] exposes compiled models and narrows attached views` | api/types.ts, api/index.ts and index.ts export the root contract |
| `compiled-model.test.ts` | `[API-R081] binds once without executing the start rule` | api/compiled-model.ts and api/modeler.ts separate binding from preparation |
| `compiled-model.test.ts` | `[API-R082] snapshots mutable inputs before queries and waits` | api/compiled-model.ts uses existing parameter, mesh and height snapshots |
| `compiled-model.test.ts` | `[API-R083] resolves exact qualified names and hides helpers` | language/rule-expressions.ts and language/lower.ts preserve author metadata beside the document |
| `model-surfaces.test.ts` | `[API-R084] matches isolated geometry and detached hits` | evaluator/index.ts and api/surface.ts share isolated evaluation and query validation |
| `model-surfaces.test.ts` | `[API-R085] shares lazy builds in either order and retries failures` | evaluator/projection.ts and api/compiled-model.ts separate mesh and index lifetimes |
| `model-tracks.test.ts` | `[API-R086] isolates nested selectors and qualified aliases` | evaluator/index.ts exposes a typed internal fresh track collection operation |
| `model-tracks.test.ts` | `[API-R087] solves the unit rod between keys in either seek order` | api/model-track.ts delegates to animation/tracks.ts for timed solves |
| `model-tracks.test.ts` | `[API-R088] preserves closing keys and ordered guide hits` | api/model-track.ts delegates to animation/connect.ts and animation/tracks.ts for polyline reads |
| `model-samples.test.ts` | `[API-R089] matches headless clamping admission and snapshots` | api/modeler.ts and api/compiled-model.ts reuse headless preparation and seek |
| `model-samples.test.ts` | `[API-R090] records reached names on warm and cold samples only` | evaluator/projection.ts records each sample’s reached names on resolution including hits |
| `model-views.test.ts` | `[API-R091] checks capacity and cleans up admission upload and render failures` | api/modeler.ts separates renderer creation and bound preparation with failure cleanup |
| `model-views.test.ts` | `[API-R092] isolates views and accepts both control helpers` | api/compiled-model.ts, camera/controls.ts and camera/first-person.ts expose the narrower view |
| `model-lifetime.test.ts` | `[API-R093] shares cold loads and cancels delayed built-in renderer acquisition` | api/compiled-model.ts, geometry/solids/manifold.ts and render/webgpu.ts guard async resumptions |
| `model-lifetime.test.ts` | `[API-R094] rejects early disposal and expires handles` | api/compiled-model.ts releases references and counts only published views |
| `model-lifetime.test.ts` | `[API-R095] distinguishes misses diagnostic results and typed errors` | api/errors.ts, api/compiled-model.ts and api/model-track.ts preserve codes and result shapes |

## Order of work

1. **Binding and ownership.** Write isolated fixtures for a qualified
   module, an unused expression, a missing resource on demand and a
   mutable height map. Prove a single resolver pass and absence of
   backend, kernel and geometry work. Separate immutable inputs from
   per-view state in the existing compiler. Keep public lowerProgram
   results and serialized SceneDef unchanged. Start with internal tests
   for these operations. Publish the factory only with the full contract.
2. **Static surfaces.** Exercise both query orders using a displaced
   triangle target, an empty track and an ordinary transformed occurrence.
   Count isolated builds and index creation with spies. Factor a typed
   resolver out of ProjectionTargets. Provide a model-owned cache and a
   short-lived one-shot implementation that can drop mesh attributes.
   Keep the reached set local to each sample. Test warm reads, misses,
   duplicate requests, failures and mutation of returned arrays.
3. **Scene parity.** Compare sample results with compileGeometry at
   negative, zero, in-range and beyond-duration times. Cover mixed parts,
   retention failure, an invalid late pose, ordered anchor copies and
   capture during initial evaluation or dynamic seek. Verify that a
   failed sample does not change a subsequent result.
4. **Tracks.** Add a sequential selector and a seeded nested dependency
   read in different orders, a qualified resampled loop and a connected
   rod. Check endpoint, tangent, zero radius, empty, singleton, tie and
   failed inner connection cases. Verify singular and component inverses,
   cyclic timing, detached outputs and shuffled seeks. Consume resolved
   operands through existing collection and animation code.
5. **Views.** Use two fake backends and manual schedulers. Compare pose,
   camera, callback, live and upload histories after independent updates.
   Exercise controls, failed admission, unavailable rendering, throwing
   initial upload and render, repeated disposal and a surviving peer.
   Return only the permitted view methods. Check renderer cleanup and
   that no model can be disposed while a published view is still open.
6. **Async integration.** Use a controlled loader and mocked built-in
   backend acquisition. Exercise concurrent requests for one target,
   sync access during the wait, failure and retry, disposal during
   initialization and acquisition, automatic fallback and late success
   or rejection. Verify no cache resurrection, late canvas claim, upload
   or render. Explicit backends preserve their existing selection rules.
7. **Packaging and documentation.** Test the installed ESM and browser
   entries and strict TypeScript consumers via scripts/verify-package.mjs.
   Include negative type tests for recompiling and overriding bindings.
   Demonstrate independent canvases in Chromium and a headless client
   with no globals. Document disposal, definitions versus occurrences
   and capture compatibility in the root and API documentation.

## Risks and verification

Pass-local track state, loss of aliases in lowering, and backend ownership
during asynchronous failure are the main risks. An API spy can detect an
extra parse or index build even when the buffers agree. Timing and heap
thresholds are unsuitable as acceptance criteria. Use deterministic
output, call counts and disposal checks.

Finish with all 16 tagged requirements covered under library ownership,
npm run check, npm run test:package, independent conformance review and
the SPEC-1440 status and changelog updates. Keep the two game comparisons
as optional evidence. No sibling checkout is required by the library.
