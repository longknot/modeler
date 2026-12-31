---
id: SPEC-1440
title: Queryable compiled models
status: Verified
owners: [core]
created: 2026-12-31
updated: 2026-12-31
---

# SPEC-1440 — Queryable compiled models

## Summary

Bind an MDG program once, then request named surfaces, named tracks,
scene snapshots and independently controlled views. See [ADR-0020](../adr/0020-compiled-model-ownership.md).

## Motivation

Removing the last tree from a planet should leave the ground available to
a walker. A host should also be able to follow a route never drawn by the
start rule. Today capture only returns reached targets, and a view owns
both compilation and playback. The two [experiments](../spikes/queryable-model/README.md)
demonstrated which work can be shared safely.

## Goals and Non-goals

Preserve existing MDG, serialized scenes, one-shot compilers, renderer
selection and view factories. Expose read-only definitions and detached
samples. Exclude editing, name enumeration, occurrence selectors, profile
and solid query methods, surface alignment, cache controls, GPU sharing
and changes to the meaning of capture.

## Terminology

| Term | Meaning |
| --- | --- |
| Definition | An author-visible qualified name interpreted from its own root with fresh pass state |
| Occurrence | A placement in a particular scene evaluation, observable through SPEC-1320 anchors |
| Handle | A surface or track object borrowing model-owned data |
| Attached view | A compiled playback and rendering instance tied to one model until the view closes |

## Requirements

- **API-R080** (MUST) The package root MUST expose the typed interface below without new package subpaths or import-time DOM access.
- **API-R081** (MUST) compileModel MUST validate and bind once without evaluating the start rule, generating geometry, initializing a solid kernel or creating a renderer.
- **API-R082** (MUST) A model MUST use its compilation snapshots for all later operations, including async continuations and attached views.
- **API-R083** (MUST) Definition lookups MUST resolve exact author names independently of reachability and reject generated names and incompatible kinds.
- **API-R084** (MUST) Surface queries MUST expose the isolated SPEC-1420 target through SPEC-1410 queries and detached geometry copies.
- **API-R085** (MUST) The model MUST reuse one successful mesh and at most one lazily built index per target name across all consumers without caching failures.
- **API-R086** (MUST) Each named track MUST be collected in isolation without reading or advancing another definition's or scene's selector, random or clock state.
- **API-R087** (MUST) Timed track reads MUST sample the driver and solve connections at the requested time using MDG attachment semantics.
- **API-R088** (MUST) Indexed and guide reads MUST use the complete ordered resolved key polyline and return detached frames under the rules below.
- **API-R089** (MUST) Each scene sample MUST match the corresponding SPEC-0920 headless compilation and seek from the bound inputs.
- **API-R090** (MUST) Capture MUST report only requested targets reached during that sample, including cache hits, preserving SPEC-1430 one-shot behavior.
- **API-R091** (MUST) Attachment MUST prepare an already compiled view using the selected backend's admission checks and release a failed provisional view.
- **API-R092** (MUST) Attached views MUST isolate all mutable view state and retain the existing view and camera control contracts for the operations exposed below.
- **API-R093** (MUST) Async operations MUST follow demand-driven SPEC-1270 initialization and discard stale continuations without publishing results.
- **API-R094** (MUST) Model disposal MUST respect attached ownership, invalidate borrowed handles and preserve detached outputs.
- **API-R095** (MUST) Public calls MUST follow the diagnostic, miss and exception rules below without publishing partial results.

## Grammar and Interface

No grammar changes. Export the following declarations from the root.
Existing type names refer to the current root API.

```ts
type CompileModelOptions = Omit<CompileGeometryOptions, 'time' | 'captureProjectionTargets'>
type SampleOptions = Pick<CompileGeometryOptions, 'time' | 'captureProjectionTargets'>
type AttachOptions = Omit<ModelerOptions, keyof CompileModelOptions>
type AsyncAttachOptions = Omit<AsyncModelerOptions, keyof CompileModelOptions>
type AttachedView = Omit<ModelerView, 'compile' | 'compileAsync' | 'setParams'>
type AsyncAttachedView = AttachedView & Pick<AsyncModelerView, 'technology'>

type CompileModelResult =
  | { readonly ok: true, readonly model: CompiledModel, readonly diagnostics: [] }
  | { readonly ok: false, readonly diagnostics: Diagnostic[] }
type ModelResult<T> =
  | { readonly ok: true, readonly value: T, readonly diagnostics: [] }
  | { readonly ok: false, readonly diagnostics: Diagnostic[] }

declare function compileModel(source: string, options?: CompileModelOptions): CompileModelResult

interface CompiledModel {
  readonly solidKernel: SolidKernel
  surface(name: string): ModelResult<ModelSurface>
  surfaceAsync(name: string): Promise<ModelResult<ModelSurface>>
  track(name: string): ModelResult<ModelTrack>
  sample(options?: SampleOptions): CompileGeometryResult
  sampleAsync(options?: SampleOptions): Promise<CompileGeometryResult>
  attach(options: AttachOptions): ModelResult<AttachedView>
  attachAsync(options: AsyncAttachOptions): Promise<ModelResult<AsyncAttachedView>>
  dispose(): void
}

interface ModelSurface extends SurfaceIndex {
  getGeometry(): GeometryBuffers
}
interface TrackFrame {
  readonly position: Vec3
  readonly orientation: Quaternion
  readonly scale: number
  readonly color: readonly [number, number, number, number]
  readonly weight: readonly [number, number, number, number]
}
interface ModelTrack {
  keys(): readonly TrackFrame[]
  sampleTime(seconds: number): TrackFrame | null
  closestPoint(center: Vec3): TrackFrame | null
  firstIntersection(center: Vec3, radius: number): TrackFrame | null
}
```

Widen the view parameter of attachOrbitControls and attachFirstPersonControls
to AttachedView. Existing ModelerView values remain assignable. Keep every
other argument and return contract unchanged. The excluded mutators are
absent at runtime too. Expose no engine records, cache counters or internal
frame fields such as bone and material.

## Semantics

### Binding and naming

Use SPEC-0920 option validation, parse, resolve imports, bind parameters and
validate the lowered program once. Preserve all existing eager language
and IR checks, including invalid unused expressions. A successful result
does not guarantee a successful scene or definition. Snapshot parameter
values including quaternion tuples, resolved defaults, mesh data and
height maps with their existing validators before returning. Copy the
font table and preserve the selected provider references. Providers
remain trusted deterministic host services and must stay usable for the
model lifetime. Retain the selected kernel and loader identity. Never call
the resolver again. A new compilation is required to change these inputs.

Names are nonempty strings compared exactly, case sensitive, without
trimming or fallback to an unqualified name. Use SPEC-1150 qualification.
A procedural group is eligible for either interpretation, subject to the
ordinary context checks. Author solid bindings can be surfaces. A track
expression including a bare track alias can be a track. Profile bindings
are neither. Hide all generated helpers, including qualified helper names.
An eligible rule yielding zero triangles or frames gives an empty handle.

### Definitions

A surface lookup builds the isolated mesh on demand. Use SPEC-1420 identity
root, time zero, seed zero, live defaults, independent selectors and no
light or camera passes. Keep the definition's transforms. No ordinary
visible call or transformed occurrence substitutes for this build.
getGeometry returns a deep copy each time. A first valid spatial query or
reached MDG projection builds the index. Geometry reads alone never do.
Return SPEC-1410 hits including original triangle IDs in definition space.

Cache successful resources until model disposal. Share inside one model,
including parallel async requests. Recheck the cache after any wait.
Publish only completed resources. An independent successful target may
survive a later enclosing scene failure. No shared meshes, indices or
track results across models. Loader initialization follows SPEC-1270.

Collect a track as the corresponding named attachment with identity
parent, no invocation time modifiers, time zero, seed zero and fresh
pass-local state. References inside that collection use normal traversal,
including shared selectors within the pass. Never supply a separately
queried track as an input to that pass or any scene. Cache reuse for
repeated host reads of the same name is allowed. Resolve qualified aliases,
resampling, components, inversion and forwarding under SPEC-0880, 0910,
1030, 1160 and 1170. Apply attachment validation on lookup, including
scale-range checks. Defer a connection solve until its pose is needed,
including any keys needed as guides during collection.

sampleTime accepts finite nonnegative seconds on the track clock,
independent of scene duration. Use the source rate, endpoint clamping or
SPEC-1020 cyclic wrapping, shortest-path unit quaternion interpolation
and SPEC-0890/0900 connection order. Never interpolate pre-solved driver
endpoints for a live constraint. Preserve explicit resampling semantics.

keys resolves all indexed poses in order, including a resampled closing
key omitted by placement. It adds no synthetic closing edge. Guide methods
search this same open polyline in definition space. closestPoint takes the
earliest minimum. firstIntersection takes the first point on the sphere
in traversal order including tangency, endpoints and radius zero. Use
SPEC-0890/0900 segment selection and full pose interpolation. Return
only the indicated frame fields with unit XYZW orientation. Every frame,
tuple and list is detached from the model and subsequent reads.

### Scenes, capture and views

sample and sampleAsync use the respective compileGeometry and
compileGeometryAsync rules after binding. Use a fresh logical headless
compile at zero with seed zero, model defaults, full bone capacity
including identity, multipart support and normal retained checks. Then
seek in seconds, default zero, clamping negative values to zero and
above a positive scene duration to that duration. Return detached world
geometry and anchors. Share successful isolated surfaces only. Any
optimization must preserve the same failures, traversal and snapshots.

Each capture request starts with an empty reached set. Record resolution
even on a cache hit, including an empty candidate track. Return fresh
copies for requested reached names only, in first reach order. A previous
query, sample or attachment never makes a target reached. Do not query
unknown or unused requests. Omitted capture has no result field. Existing
one-shot compilers keep their independent temporary lifetime.

attach uses createModeler options for synchronous WebGL2 or an injected
backend. attachAsync uses createModelerAsync built-in selection and reports
technology. Each uses the corresponding view's compile or compileAsync
semantics from the already bound inputs. Check SPEC-0590 capacity,
SPEC-0820 retention and part submission, live parameter eligibility and
renderer compatibility per attachment. Success starts paused at zero
with ordinary initial rendering. Each client supplies a distinct canvas
or backend for concurrent views. The client owns an injected backend
until successful view construction. From then on the provisional view
owns it, including on admission failure. Dispose failed provisional views
exactly once. No failed attachment counts as an open view.

An unavailable backend still permits attachment without an initial
submission. If initial upload or rendering throws, attachment fails.
Return diagnostics preserving the RenderError code and message (API-E005
for an uncoded backend exception), release the provisional backend once
and expose no view. A cleanup exception cannot mask the primary failure.
This is specific to attachment, where the caller has no view yet. Ordinary
ModelerView.compile retains the SPEC-0100 renderer exception behavior.

Each view owns playback, progress callbacks, pending batches, camera and
lens, live patches, uniforms, anchors, upload state and backend lifetime.
View metadata and getParamValues match a fresh view compiled with the
same options. Only live edits apply in place. Disposing a view unregisters
it once. Other views, snapshots, definitions and later attachments remain
independent.

### Waiting and disposal

Only async methods may initiate a load, only for demanded solid sources.
A cold synchronous demand fails even during a pending load. Follow
SPEC-1270 for loader sharing, retry, and SPEC-1420 interrupted replay.
Snapshot sample options and capture names at call time. Apply the existing
async factory's resource lifetime rules to renderer inputs. Independent
requests never supersede one another.

The caller closes all successfully attached views before disposing the
model. An attempt while any remain throws ModelerError API-E004 without
changing state. Pending operations alone do not block disposal. Successful
disposal is idempotent and releases owned references, including caches.
A pending operation invalidated before publication resolves as a stale
failure even if initialization also fails. Discard its provisional view
and release its backend. Never repopulate disposed state. Detached copies
and hits remain usable. The solidKernel value stays readable.

For attachAsync, guard every resumption, including inside SPEC-0980
preparation, before acquiring a canvas context, starting a fallback,
initializing a kernel, uploading, rendering or publishing. Once disposed,
start none of those steps. Release any provisional backend or device
already owned, including a device delivered late. A stale operation may
wait for the in-flight step to settle. Disposal need not reverse a canvas
context claim already made. A live model retains ordinary SPEC-0980 timeout
and fallback rules. A failed view admission never triggers fallback.

## IR Mapping

Preserve SceneDef v1 and its serialization. Keep a private table of
qualified author bindings and resolved operands from lowering beside the
validated scene. The table can reference generated forwarding rules
internally. The public serialized document alone cannot reconstruct
elided aliases. The model accepts MDG source only. Handles, renderer
objects, caches, execution plans and promises remain outside the IR.

## Errors and Edge Cases

- A failed result carries nonempty diagnostics and no model or value.
  Failed samples have null geometry and anchors and no capture field.
  Async methods resolve equivalent result envelopes for contract failures.
  Preserve the underlying codes and order from the corresponding phase,
  including factory and renderer codes. Later operations on an attached
  view keep the existing ModelerView error contract.
- On entry check disposal first. Closed model operations return API-E001
  diagnostics. Borrowed handle methods throw ModelerError API-E001.
  Work already waiting when invalidated resolves with API-E009.
  Model disposal itself follows the ownership rules above.
- Use API-E004 for invalid source type, malformed option objects, nonstring
  or empty names, invalid times, or malformed capture lists. An option
  object is non-null and non-array. Reject defined sample or attachment
  options that override compilation inputs, and defined time or capture
  at compileModel, with API-E004. Keep existing parameter, resource,
  scheduler, backend and canvas diagnostics. A missing or ineligible
  surface gives EVAL-E001, a missing or ineligible track EVAL-E006.
  Preserve EVAL-E013 on forbidden nested projection and original evaluation
  errors on a valid name. Cold or failed initialization gives API-E008.
- Handle argument errors throw ModelerError API-E004 before any search.
  Use SPEC-1410 surface checks. Track centers are arrays of exactly three
  finite numbers and radius is finite and nonnegative. Preserve engine
  errors as ModelerError with the original code, including ANIM-E004 for
  invalid rotation, ANIM-E007 for singular inversion, ANIM-E008 for a
  failed required connection, EVAL-E008 for nonfinite connection math.
  An unsolved key needed to build a guide is a failure even if the outer
  query could miss. A valid explicit search miss returns null. Empty
  tracks return an empty array and null for valid single-frame reads.
  A singleton guide tests its sole point. Failed reads leave other times
  and unrelated resources usable.

## Acceptance Criteria

Given a module with an unused resampling alias and a missing mesh in
the start traversal, when compiled and queried twice, then the import
resolves once, the alias works and only scene sampling fails.

Given a displaced target and two views, when a host reads geometry,
both views project onto the target and a host ray hits it, then one
mesh and one index serve them. Reversing the order yields identical hits.
A requested but unused warmed target stays absent from capture.

Given a sequential selector consumed first by a different group, when
the host queries the guide before and after the scene, then the host sees
the first key and the scene retains the second.

Given a driver moving from Y = −0.8 to +0.8 in one second and a guide
from X = −2 to +2, when sampled at 0.5 seconds with unit radius, then
the slider reaches X = −1 and the unit rod matches both view anchors
within 1e-5. Its two indexed X values are both −0.6 within 1e-5.

Given two attachments with independent clocks, when one changes pose
and camera and a third fails admission, then the peer keeps its frame
and anchors. Closing one leaves the other usable.

Given a throwing initial upload or render, when attaching, then the
original renderer code is returned, the backend is closed once and a
later attachment with a working backend succeeds.

Given a delayed automatic WebGPU preparation, when the model closes
before the device arrives, then neither success nor failure claims the
canvas, starts fallback or submits a frame. Release a late device once.

Given a pending cold load, when the last view closes and the model is
disposed before the load settles, then the pending result reports API-E009,
no backend survives, borrowed handles fail and prior copies remain valid.

## Test Plan

Library-owned cases in test/conformance/api. Use isolated fixtures and
injected backends with deterministic scheduling. Count builds with
internal test spies. No public counters or sibling dependencies.

| Requirement | File and tagged test |
| --- | --- |
| API-R080 | `compiled-model.test.ts` — `[API-R080] exposes compiled models and narrows attached views` |
| API-R081 | `compiled-model.test.ts` — `[API-R081] binds once without executing the start rule` |
| API-R082 | `compiled-model.test.ts` — `[API-R082] snapshots mutable inputs before queries and waits` |
| API-R083 | `compiled-model.test.ts` — `[API-R083] resolves exact qualified names and hides helpers` |
| API-R084 | `model-surfaces.test.ts` — `[API-R084] matches isolated geometry and detached hits` |
| API-R085 | `model-surfaces.test.ts` — `[API-R085] shares lazy builds in either order and retries failures` |
| API-R086 | `model-tracks.test.ts` — `[API-R086] isolates nested selectors and qualified aliases` |
| API-R087 | `model-tracks.test.ts` — `[API-R087] solves the unit rod between keys in either seek order` |
| API-R088 | `model-tracks.test.ts` — `[API-R088] preserves closing keys and ordered guide hits` |
| API-R089 | `model-samples.test.ts` — `[API-R089] matches headless clamping admission and snapshots` |
| API-R090 | `model-samples.test.ts` — `[API-R090] records reached names on warm and cold samples only` |
| API-R091 | `model-views.test.ts` — `[API-R091] checks capacity and cleans up admission upload and render failures` |
| API-R092 | `model-views.test.ts` — `[API-R092] isolates views and accepts both control helpers` |
| API-R093 | `model-lifetime.test.ts` — `[API-R093] shares cold loads and cancels delayed built-in renderer acquisition` |
| API-R094 | `model-lifetime.test.ts` — `[API-R094] rejects early disposal and expires handles` |
| API-R095 | `model-lifetime.test.ts` — `[API-R095] distinguishes misses diagnostic results and typed errors` |

## Parity Notes

New JavaScript ownership and lookup API. No Pascal behavior changes or
new MDG semantics. Existing evaluation, rendering and capture remain
the compatibility references.

## Open Questions

None blocking. Consider name enumeration, occurrence queries or optional
resource release separately after measuring actual host needs.

## Changelog

- 2026-12-31 — Proposed a typed production contract following both spikes.
  Adopted SPEC-0920 scene clamping and API-E001 for expired handles.
- 2026-12-31 — Approved for implementation under ADR-0009 after independent
  review and self-review. Both experiments support separating definitions
  from occurrences and backend admission. Clarified initial renderer
  failures, provisional ownership and stale acquisition before approval.
  Type-checked the proposed declarations with strict consumer examples.
  Production implementation and conformance evidence remain pending.
- 2026-12-31 — Implemented API-R080 through API-R095 in the library.
  Added binding metadata, isolated definitions, per-sample capture,
  independent views and guarded async preparation. Added tagged cases in
  the API suite and a WebGPU cancellation regression in backend.test.ts.
- 2026-12-31 — Verified all 16 requirements after independent conformance
  review. The library check and installed-package tests passed, including
  strict consumer type checks and two independent WebGL2 views in Chromium.
