---
id: SPEC-0160
title: Retained Animation and Hierarchical Bones
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-12-30
---

# SPEC-0160 — Retained Animation and Hierarchical Bones

## Summary

[SPEC-1020](1020-local-sampling.md) — Retain sampling clocks with track bindings and check live links per clock.

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Separate animation sampling from procedural mesh generation. Retain geometry
for camera/light animation and eligible hierarchical `:` transforms; preserve
the CPU evaluation path for shape deformation and changing topology. A solar
system with planetary orbits, satellite orbits and independent axial spins is
the primary bone-animation acceptance case. The current tendrils camera orbit
requires no scene edits. This specifies the retained execution extension; implementation evidence is recorded below.
The execution-strategy decision is recorded in
[ADR-0015](../adr/0015-retained-animation-plans.md).

## Motivation

The legacy renderer generated vertex buffers once, then sampled hierarchical
bone transforms during playback. V2 already transports a bone index per vertex
and matrices in both raster backends, but its DSL evaluation currently bakes
animation into geometry. Even camera-only playback expands the grammar,
serializes a geometry key and submits unchanged buffers for value comparison.
Those costs scale with mesh size and explain much of the choppy tendrils
playback. Conversely, the breathing-ring example genuinely changes a profile:
retaining a CPU geometry path is necessary to keep that capability.

## Goals and Non-goals

**Goals**

- Compile time dependencies once per successful compile, with conservative
  eligibility decisions rather than per-frame mesh equality tests.
- Restore nested transform animation through existing `rulename : TRACK`
  notation, including several instances of the same rule.
- Keep camera, light, bone, export and seek results consistent.
- Define structural performance criteria that tests can enforce independently
  of GPU speed or machine load.

**Non-goals**

- A new animation DSL, implicit `t`, loop/wrap modes or changed interpolation.
- Blended skeletal skinning: each vertex still has exactly one bone index;
  generic four-component weights retain their existing meaning.
- Increasing the shared 32-matrix limit, draw batching, instancing, GPU morphs
  or compute deformation, or requiring partial buffer updates.
- Guaranteeing a hardware-independent frame rate, or migrating legacy models.

## Terminology

| Term | Meaning |
| --- | --- |
| Reference path | Existing pure `evaluate(scene, options)` plus `buildGeometry` at explicit `t`, with the current sampling, selectors and pruning semantics. |
| Animation plan | View-owned compiled dependency data and cached tracks for one scene/params/seed/options configuration. Not public serialized IR. |
| Uniform plan | Geometry is invariant; only camera/light frame inputs vary. |
| Bone plan | Geometry and vertex attributes are invariant in a proven binding space; pose matrices vary. |
| Dynamic plan | The reference CPU path evaluates geometry at the requested time. Covers deformation and topology changes. |
| Scope node | A concrete animated invocation occurrence with its placement operations, ancestor scope and track context. |
| Render binding | A mesh group proven to share one affine world transform, assigned one nonidentity palette index. A scope node may require zero, one or several render bindings. |
| Bind geometry | Immutable CPU buffers uploaded for a uniform or bone plan. |
| Pose | Absolute world-space matrices supplied to the renderer, not incremental rotations accumulated across ticks. |
| Geometry work | Geometry-pass rule expansion, profile generation, isosurface extraction, mesh building, geometry fingerprinting or scanning mesh arrays for equality. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **ANIM-R010** (MUST) Each successful view compile MUST create a dependency
  plan selecting uniform, bone or dynamic execution, conservatively using the
  dynamic path whenever retained execution cannot be established as equivalent
  under the eligibility rules below.
- **ANIM-R011** (MUST) For uniform-plan playback and seeks, the view MUST reuse
  the initially uploaded mesh without geometry work or backend `upload` calls;
  camera and lights MUST still reflect the requested scene time.
  This includes a camera with a single FRAME and no look-at target, attached
  by `:` to a time-independent sequence of keys. Sample the driver at scene
  time before applying the local FRAME transforms, including rotated offsets.
- **ANIM-R012** (MUST) Distinct animated invocation instances MUST have
  independent scope identities even when they share a rule or track name, with
  parent scope following invocation and iterator-clause order rather than names.
- **ANIM-R013** (MUST) Bone poses MUST preserve invocation-body placement,
  source-ordered transforms, attachment order and ancestor inheritance as
  defined by the reference evaluator, including an independent sibling scope
  for a planet's spin and its satellites' orbits.
- **ANIM-R014** (MUST) For bone-plan playback and seeks, the view MUST sample
  cached tracks and update pose/frame inputs without geometry work, rule
  expansion, track generation or backend `upload` calls.
- **ANIM-R015** (MUST) A retained bone plan MUST render the same posed surface
  and transported attributes as the reference path within the numeric rules
  below; it MUST NOT change interpolation or normalize sampled quaternions as
  a side effect of choosing the fast path.
- **ANIM-R016** (MUST) An attachment sampled by an enclosing `*` iterator MUST
  remain iteration-indexed and compile-time geometry placement, rather than
  becoming a time-driven bone merely because it uses `:` notation.
- **ANIM-R017** (MUST) An unproven or ineligible dependency MUST use the
  reference dynamic path without freezing topology, pruning, profile, color,
  weight or selector results to their compile-time values.
- **ANIM-R018** (MUST) Plans needing more than 31 nonidentity render bindings in
  addition to identity bone zero MUST fall back to CPU geometry with identity
  bone zero, without truncating, merging unrelated instances, or rejecting an
  otherwise valid DSL scene solely for this reason.
- **ANIM-R019** (MUST) An animated line profile consumed under effective dynamic mode (SPEC0550) MUST continue to change the
  generated surface at explicit `t` through the dynamic path, including named
  profiles and caps, without being misclassified as a whole-object transform.
- **ANIM-R020** (MUST) Cached tracks and selection state MUST preserve their
  complete invocation/pass context and deterministic RNG effects; caching by
  rule name alone MUST NOT change reference results or pass isolation.
- **ANIM-R021** (MUST) A direct seek and playback to the same time MUST produce
  byte-identical pose/frame submissions and STL output within the same plan,
  given identical host camera/view inputs, independently of previous seek
  order or paused/resumed playback.
- **ANIM-R022** (MUST) View STL export MUST bake the current world pose into
  a temporary CPU mesh before binary encoding, recompute facet normals using
  existing EXP semantics, and leave retained buffers and bindings unchanged.
- **ANIM-R023** (MUST) PNG capture MUST use the current pose, camera and lights
  under the existing capture-snapshot contract, without advancing scene time
  or re-uploading retained geometry solely to capture it.
- **ANIM-R024** (MUST) Recompile, failed compile and disposal MUST invalidate
  plan-owned data under existing API lifecycle rules; plan caches MUST NOT
  cross view or compile boundaries, even for identical source text.
- **ANIM-R025** (MUST) Retained execution MUST preserve the public renderer's
  accepted-value upload/mutation/recovery contract; geometry identity MUST NOT
  replace value validation for explicit host `upload` calls.
- **ANIM-R026** (MUST) Both WebGL2 and WebGPU MUST execute the eligible solar
  hierarchy through the bone path under the unchanged shared raster ABI.
- **ANIM-R027** (MUST) Uniform plans with fixed camera/light invocation graphs
  and time-independent track generation MUST sample cached auxiliary tracks
  without auxiliary rule expansion or track generation on playback and seeks.

- **ANIM-R087** (MUST) Each retained plan MUST prepare its frame-program
  order once after collecting all outputs. Every sample MUST use that order
  without walking input links or constructing a per-sample program lookup map.
- **ANIM-R088** (MUST) Replay MUST reuse a sample-local parent frame for its
  sole child exactly when no output references that parent and it has only
  one distinct child. Other children MUST receive independent copies.
- **ANIM-R089** (MUST) Prepared replay MUST reproduce the exact values and
  diagnostics of ordered clone-per-node replay, including signed zeros,
  without mutating retained inputs or earlier samples.

## Grammar and Interface

SPEC-0890. Replay connected tracks after driver sampling. Use guide pose bounds and decline connected look-at proofs.

SPEC-0910 bounds and replays selected tracks using the selected channels. Existing retention restrictions apply.

No new syntax or exported public symbols. Existing `:`, `*`, `FRAME`, track
`fps`, `duration`, `seek`, `play`, `pause`, `exportSTL` and `exportPNG` remain
the authoring/host interface. No public bone allocation is required of authors.

The following illustrates scopes, not a new scene format:

```text
SCENE
  SUN mesh
  PLANET_ORBIT : ORBIT_TRACK
    PLANET_POSITION { x orbitalRadius }
      PLANET_SPIN : SPIN_TRACK -> planet mesh
      MOON_ORBIT : MOON_TRACK
        MOON_POSITION { x satelliteRadius }
          MOON_SPIN : MOON_SPIN_TRACK -> satellite mesh
```

A translated child under an orbit attachment revolves about the parent's
origin. Putting spin on the mesh's child rule leaves the satellite branch
outside that spin's scope. Tracks have independently authored rates and keys;
their existing endpoint clamping remains in force.

The implementation may use private plan/pose types. Such types do not change
`SceneDef`, `CommandStream`, `irVersion`, or package export paths. Public
`evaluate` remains the reference path and does not silently start returning
bind-space geometry in place of world-space evaluated commands.

### Companion contracts

SPEC-0070 remains the sampling/timeline contract; SPEC-0160 adds compiled
execution. The companion SPEC-0100 API-R004/R013/R014/R015/R022 amendments
permit bind geometry, sampled palettes, world-posed STL and zero-upload reuse
and capture. SPEC-0070's non-goal is blended skinning, not rigid single-bone
animation. No public signature changes are required. SPEC-0030, SPEC-0050,
SPEC-0060, SPEC-0090, SPEC-0130 and SPEC-0140 retain their existing public
layouts, validation, encoding and backend responsibilities.

## Semantics

### Prepared frame programs

For each uniform or bone plan (including a retained partition), visit outputs
in existing order, including bones, lights, direct camera programs and moving
anchors. Iteratively schedule each distinct program identity once after its
parent. Preserve repeated output indices and the first encounter order of
independent branches. Record parent and output indices privately for the
plan lifetime. Empty output lists are valid. Compile-only binding proofs
can prepare their own one-shot programs. No public API or IR changes.

For each sample check all required live connections first, including those
with no output, preserving failure order and ANIM-E008. Start each constant
with a fresh clone. Replay each child in order using the existing scalar,
fixed-frame or timed-track operation. Preserve live defaults and angle
conversion, local clocks, empty-track behavior and the normalization that
cloning performs before each operation, even on reused frames. Preserve
validated material values. Never fold operations or transfer ownership of
an output, constant source or track key. Scratch state belongs to one sample,
including on failure. Existing time validation and numeric errors still apply.

### Plan compilation and dependency boundary

Plan construction uses the same lowered scene, parameters, seed, traversal
mode, limits, selector state and pass isolation as reference evaluation.
Compile-time work may expand the grammar, generate tracks/profiles/isosurfaces,
build buffers, and inspect arrays. Ordinary playback, seeking, camera rerender
and capture reuse the resulting plan until recompilation.

The mandatory retained subset comprises:

1. Time-invariant geometry with camera/target tracks and a fixed invocation
   graph of lights whose tracks can be generated independently of time. This
   includes the existing tendrils scene without changes to its authoring.
2. A fixed, finite hierarchy of time-attached transform rules and independent
   rigid leaf meshes, with fixed attributes and expansion decisions, no
   geometry spanning different animated scopes, no animated profiles, no
   time-sensitive selectors, and no time-dependent size pruning. This includes
   the solar fixture described below, not only a single rotating object. The
   mandatory bone path applies when its affine mesh groups fit the palette;
   the explicit budget fallback applies otherwise.

Outside this subset the implementation may prove additional safe cases, but
must otherwise choose dynamic execution. Classifying the required fixtures as
dynamic merely to satisfy output comparisons fails ANIM-R011/R014/R026/R027.
Admission must be based on dependencies across all supported times, not on
two sampled times, a matching hash, or a mesh that happens to match at `t=0`.
For unbounded seeking without scene duration, proof must cover all admitted
seek times, including the track clamping regions.

Whole-scene dynamic fallback is sufficient for this first implementation.
Partitioning a mixed bone/deformation scene into independently updated meshes
is a later optimization, not a new semantic category or a prerequisite here.

### Binding, placement and pose

Bone zero is identity. Nonidentity render bindings use indices 1 through 31.
Logical scope nodes form the dependency hierarchy; multiple source-ordered
attachments can form nested scopes. A scope identity is the invocation
occurrence (including repeat/iteration context), not the text of the rule name.
An ancestor that only places children needs no palette slot of its own. One
invocation whose geometry needs several distinct affine transforms needs
several render bindings. The palette budget counts these actual nonidentity
render bindings, not rule names, track names or logical scope nodes. Static
geometry uses bone zero. An empty track contributes no transform and needs no
animated scope or render binding solely for that empty attachment.

Each retained scope node stores the static placement operations between its
ancestor and attachment and its cached track context. Its affected geometry is
partitioned into proven affine mesh groups with their own render bindings.
Invocation-body transforms happen before that invocation's rule clauses, as
in SPEC-0040. Sibling rule calls start with their specified caller state; a
child-only spin must not leak into a sibling satellite orbit. `PUSH`/`POP` and
`RESET`, if admitted, must preserve the same scope effects as the reference
path; otherwise those cases use the dynamic path.

At time `t`, sample each time-driven track using SPEC-0070, then resolve the
hierarchy from ancestors to children using the reference frame-composition
operations. Construct absolute world-space pose matrices for the renderer.
SPEC0570 makes orientation unit length throughout SLERP sampling, composition
and translation. Positive uniform-scale rigid transforms are consequently
algebraically equivalent to parent-by-local matrix multiplication. Retention
still requires whole-mesh equivalence, topology/attribute/numeric safety and
existing scope/palette constraints; SPEC0560 group admission stays translation
only until separately extended. Geometry ingestion normalizes external frames;
pose and CPU construction share unit rotation and independent scalar scale.

For a leaf whose local mesh is fixed, write its reference world transform as
`W_b(t)`. If bind vertices are stored in the world coordinates of an invertible
bind transform `B_b`, the submitted matrix is `W_b(t) * inverse(B_b)`; if they
are stored in the fixed local coordinates, submit `W_b(t)`. These are
alternative internal representations with the same observable pose. A
singular bind transform cannot be inverted; choose a valid local binding
representation or use the reference fallback. Do not divide by zero.

The affine-equivalence check covers positions, normals and attributes across
the entire affected mesh, not only the turtle origin. A profile tube, blended
line or polygon crossing animated scopes is not automatically a rigid mesh.
No extra smoothing or multi-bone weights are introduced by this spec.

### Eligibility hazards and dynamic behavior

Dependencies that require a proof or conservative fallback include:

- `hash`/`autohash` or track selection dependent on animated position/state;
- scale animation affecting SPEC-0150 minsize pruning, recursion or limits;
- time-varying profile geometry, caps, colors or generic weights;
- context-sensitive nested tracks or selection/RNG order;
- geometry bridging bindings, singular placement and non-factorable frame math.

The compiler must not detach a transform from those effects simply because its
source spelling is `:`. The dynamic path retains the existing profile,
selector, error and geometry-reuse behavior; full reevaluation/rebuild is
allowed when dependencies change. A scene exceeding the compiled bone budget
also takes that path, with posed world vertices and bone zero. Direct callers
of the low-level renderer/geometry APIs still receive their existing errors
for explicit out-of-range bone inputs.

### Determinism, numeric comparison and failures

Sampling and hierarchy resolution start from retained base state for every
time request. Never accumulate rotations or mutate bind vertices per tick.
Direct seek and playback at identical `t` must produce identical Float32 pose
arrays and identical exports on the same execution path. Seeded selection is
unchanged by tick count or renderer choice.

Comparison between the reference CPU path and posed bind geometry allows
absolute error `1e-5 * max(1, abs(reference component))` per world-position
component and `1e-5` per normalized nonzero normal component. Colors, generic
weights, triangle count and triangle/vertex order remain exact. This tolerance
allows matrix/Float32 rounding, not changed interpolation, branch choices or
surface shape. PNG validation uses projected landmarks, visibility and opaque
coverage rather than cross-backend pixel identity. Byte identity is still
required for repeated exports/seek at the same time within one plan.

Existing duration/clamping, invalid-time, callback, compile-failure and
resource-limit diagnostics remain authoritative. Dependency analysis must
preserve an error that reference evaluation would produce at the requested
time; uncertainty means dynamic fallback, not suppressed diagnostics. If a
reference-path geometry/track error is time-dependent, the scene is not
eligible for a retained plan. Backend unavailability does not advance time or
invalidate valid CPU plan state; existing recovery may re-upload its accepted
snapshot, which is outside ordinary playback's zero-upload requirement.

### Export and ownership

View STL export evaluates the current pose against immutable CPU bind vertices
into temporary positions, then uses the existing binary STL encoder and
geometric facet-normal computation. It does not export the unposed bind mesh
or bake the pose into retained arrays. The low-level `exportSTL(buffers)`
function stays a raw CPU-buffer encoder with its current signature.

PNG uses the same pose/frame as on-screen rendering at the selected time and
the requested output aspect. Existing snapshot isolation governs asynchronous
capture; a later seek cannot roll an earlier capture forward. Export-time
per-vertex work and accepted-snapshot context recovery are permitted, distinct
from ordinary playback. Host mutations followed by explicit backend uploads
still require full accepted-value validation under SPEC-0130.

## IR Mapping

`SceneDef` and `RuleIterator` supply dependency and scope information. Cached
tracks, placement operations, scope hierarchy, render bindings and plan choice are private
derived data. The reference `CommandStream` stays world-evaluated. A compiled
bind stream may use the existing optional `Frame.bone` to build the unchanged
`GeometryBuffers` layout. `RenderFrame.bones` contains the resulting absolute
world/bind-correction matrices, with identity at zero. Camera and light frame
inputs remain world-space; the backend neither expands grammar nor knows DSL
rule names. No serialized IR version bump is needed for private derived data.

## Errors and Edge Cases

No new user error codes. Unsupported optimization cases fall back, not fail.
Keep ANIM-E001/E002 for timeline validation; EVAL codes for evaluation guards,
unknown rules, invalid input and track cycles; GEO codes for malformed/nonfinite
geometry; RND codes for explicit renderer validation/device failure; EXP codes
for export failures. No malformed user source may throw through compile's
diagnostic result boundary. Zero/signed scale, empty tracks/scenes, reverse seek,
duration endpoints, shared rule instances and the 31/32-binding boundary are
explicit test cases. Dynamic fallback must not hide later reference errors.

## Acceptance Criteria

```gherkin
Given a retained plan with shared and repeated outputs
When live values and sample times change and return
Then one prepared order serves all samples and each reachable node executes once
And only single-child non-output parents avoid a frame copy
And exact results match cloning at each step and earlier samples remain unchanged

Given a required connection with no output
When a seek misses its guide and then returns to a valid time
Then replay reports ANIM-E008 and the next valid sample remains reproducible
```

```gherkin
Given a one-frame camera attached to a continued path without a look-at target
When seeking between keys, to the endpoint and back to the start
Then the pose matches direct evaluation with the local offset applied after sampling
And the mesh is uploaded once and the path is never regenerated during playback

Given the existing tendrils scene with its camera orbit and following light
When a successful compile is followed by seeks and scheduled playback ticks
Then camera/light frame inputs change without geometry work or upload calls

Given two planets with different orbital radii and spin rates
And one satellite for each planet, with independently authored orbit/spin tracks
When fractional times between keys are played and directly sought
Then each planet orbits the sun and each satellite follows its own planet
And changing one planet's spin track leaves its satellite's orbit unchanged
And no grammar expansion, track generation, geometry work or upload occurs

Given multiple invocations of the same animated planet rule
When their distinct parent placements are evaluated at the same time
Then they retain independent scopes and match reference world positions/normals

Given the breathing-ring profile animation
When seeking from thin to thick and then to the duration endpoint
Then vertices change with 1728 triangles and return to identical starting STL
And this geometry deformation is not classified as a whole-object bone pose

Given a scene requiring 32 nonidentity render bindings besides bone zero
When compiled and played
Then the CPU fallback produces the reference scene without dropped objects

Given more than 31 logical scope nodes but only two required render bindings
When affine eligibility is proven and the scene is compiled
Then logical node count alone does not force palette-budget fallback

Given a planet with nonidentity spin and an independently orbiting satellite
When STL and PNG are exported at the current time
Then both artifacts represent the current pose without modifying bind geometry
```

### Required fixtures and instrumentation

Author isolated fixtures under `test/fixtures/models/`; do not import the legacy
solar-system model. Files are `anim-solar-hierarchy.mdg` and
`anim-profile-breathing.mdg`; camera/light and palette-budget sources are
authored in the shared retained test helpers/suite. The solar fixture has a sun, two planets and at least one
satellite per planet, with distinct orbit/spin tracks and repeated leaf-rule
instances. Use fixed attributes, deterministic position-independent expansion,
no minsize pruning and independent leaf meshes (e.g. one isosurface command per
body). Off-center landmarks or asymmetric bodies must make axial spin
observable; a uniformly colored sphere alone cannot test it. Compare the
reference at keyframes, fractional times and endpoints, including non-unit
interpolated quaternions. Changing a spin track must not move satellite orbit
centers, though changing the planetary orbit must move both planet and moon.

Use a fake scheduler/backend and spies at evaluation, track collection,
profile/isosurface generation, geometry construction, key construction and
upload boundaries. Reset counters after compile. Retained-path tests must
assert zero forbidden calls and unchanged bind-array bytes, not merely stable
triangle counts or backend write suppression. Renderer upload skips after
large value comparisons do not satisfy these tests. Browser tests exercise
both real raster backends; report explicit unavailable skips and require a
passing run for verification. Record timings as supporting evidence, not a
flaky wall-clock FPS gate. A bounded tendrils camera/light fixture may be used
in CI alongside a manual full-sample run.

## Test Plan

The shared retained conformance suite uses the listed stable tags. Related
cases share fixtures and independent reference-comparison helpers.

| Requirement | Tagged conformance cases |
| --- | --- |
| ANIM-R010 | `test/conformance/animation/retained.test.ts` — `[ANIM-R010] selects retained plans only for proven dependencies` |
| ANIM-R011 | `test/conformance/animation/retained.test.ts` — `[ANIM-R011] animates camera and light without geometry work or uploads` |
| ANIM-R012 | `test/conformance/animation/retained.test.ts` — `[ANIM-R012] retains independent invocation scopes` |
| ANIM-R013 | `test/conformance/animation/retained.test.ts` — `[ANIM-R013] composes orbit placement and independent spin scopes` |
| ANIM-R014 | `test/conformance/animation/retained.test.ts` — `[ANIM-R014] plays and seeks nested bones without mesh or grammar work` |
| ANIM-R015 | `test/conformance/animation/retained.test.ts` — `[ANIM-R015] matches reference positions normals and attributes between keys` |
| ANIM-R016 | `test/conformance/animation/retained.test.ts` — `[ANIM-R016] keeps iteration-indexed attachments static` |
| ANIM-R017 | `test/conformance/animation/retained.test.ts` — `[ANIM-R017] preserves pruning selectors attribute changes and later errors` |
| ANIM-R018 | `test/conformance/animation/retained.test.ts` — `[ANIM-R018] retains all objects at and beyond the binding budget` |
| ANIM-R019 | `test/conformance/animation/retained.test.ts` — `[ANIM-R019] animates default named and capped profiles through CPU geometry` |
| ANIM-R020 | `test/conformance/animation/retained.test.ts` — `[ANIM-R020] preserves invocation RNG selector context and pass isolation` |
| ANIM-R021 | `test/conformance/animation/retained.test.ts` — `[ANIM-R021] reproduces pose bytes and exports after arbitrary seek order` |
| ANIM-R022 | `test/conformance/animation/retained.test.ts` — `[ANIM-R022] bakes the current pose into STL without mutating retained buffers` |
| ANIM-R023 | `test/conformance/animation/retained.test.ts` — `[ANIM-R023] captures the selected pose without advancing or uploading` |
| ANIM-R024 | `test/conformance/animation/retained.test.ts` — `[ANIM-R024] isolates and invalidates plans across views compile failure and disposal` |
| ANIM-R025 | `test/conformance/render-contract/animation-reuse.test.ts` — `[ANIM-R025] preserves explicit same-object mutation validation and recovery snapshots` |
| ANIM-R026 | `test/conformance/animation/solar-browser.test.ts` — `[ANIM-R026] renders orbital and spin landmarks on WebGL2 and WebGPU` |
| ANIM-R027 | `test/conformance/animation/retained.test.ts` — `[ANIM-R027] samples fixed camera and light graphs without auxiliary expansion` |
| ANIM-R087 | `test/conformance/animation/replay.test.ts` — `[ANIM-R087] prepares once per plan and preserves output order` |
| ANIM-R088 | `test/conformance/animation/replay.test.ts` — `[ANIM-R088] reuses only unobserved single-child frames` |
| ANIM-R089 | `test/conformance/animation/replay.test.ts` — `[ANIM-R089] matches ordered clones across seeks and errors` |

### Implementation sequence (completed)

1. Amend the companion API clauses/tests before implementation. Add isolated
   fixtures, private dependency/plan types and failing tests for uniform reuse,
   lifecycle and contextual track caching (ANIM-R010/R011/R020/R024/R025/R027).
   Implement camera/light retention first; verify tendrils unchanged.
2. Add failing hierarchy, placement, reference-parity and iterator tests;
   implement bindings and absolute poses using existing geometry/render fields
   (ANIM-R012–R016). Resolve quaternion factorization by preserving reference
   frame math, not changing its interpolation contract.
3. Add fallback, profile, budget and deterministic-seek tests, then integrate
   conservative admission and CPU fallback (ANIM-R017–R021).
4. Add posed STL/capture tests before export integration (ANIM-R022/R023).
   Run both browser backends with solar landmarks and the full tendrils sample
   (ANIM-R026). Update wrapper documentation and optionally add a solar sample.
5. Run full `npm run check`, both browser conformance suites, independent
   conformance review and coverage reporting before Implemented/Verified.

## Parity Notes

Legacy `TCFDGRule.AddBones` in `modeler/src/CFDGParser.pas` allocates hierarchical
attachments; iteration-indexed attachments are static placements. Its
`TWebGLView.CreateBuffers`/`Render` in `modeler/src/WebGLView.pas` retain vertex
buffers and update bone/camera matrices. These are architectural evidence.
V2 retains its own explicit time, interpolation, seeded selection, scale-aware
movement, minsize pruning, shared raster ABI and CPU export semantics. It does
not adopt legacy mutable global timers, exact RNG output or shader syntax.
Conservative CPU fallback beyond 31 nonidentity render bindings is an explicit v2
policy, preserving valid procedural scenes without expanding renderer limits.

## Open Questions

None blocking. Recorded decisions:
whole-scene CPU fallback is sufficient initially; bone zero reserves one of
32 slots; excess render bindings fall back; no new public API/DSL; interpolation
is preserved; mixed-scene partitioning and larger palettes require later specs.

### Surface material authoring and transport

SPEC-0200 static material patches survive retained rigid leaves, including
BALL bind geometry. Patches are not bone transforms; material authoring in track
definitions is deferred with MAT-E004. Existing varying-RGBA fallback remains
conservative when RGB supplies an explicit material base color.

## Changelog

- 2026-12-30 — Implemented and verified ANIM-R087–089 with five tagged
  cases, independent conformance review and the full library check. Poses
  matched the previous implementation across 384 live vehicle inputs and
  96 Kustvind seeks in both directions. Packaged ESM and UMD matched
  previous vehicle anchor and GLB results.

- 2026-12-30 — Approved ANIM-R087–089 under ADR-0009 after independent
  review and self-review. Structural tests can verify preparation and
  ownership without a timing threshold. Existing API and IR stay unchanged.

- 2026-12-30 — Proposed ANIM-R087–089 to remove repeated graph traversal
  and unnecessary frame copies while preserving exact operation order.

- 2026-12-23 — SPEC-1020. Retain sampling clocks with track bindings and check live links per clock.

- 2026-12-19 — Implemented and verified ANIM-R011/027 and EVAL-R026.
  The new retained camera test first reproduced a frozen intermediate pose,
  then matched direct evaluation on all six seeks. Independent conformance
  review passed. Full library check passed with 1,142 tests passing and
  18 skipped. The extension's original VSC-R017 test and an unmodified
  historical rollercoaster camera passed with this local build.

- 2026-12-19 — Approved under ADR-0009 after independent spec review and
  self-review. Replay the cached pose operations to preserve the local
  offset and deterministic seeks without rebuilding geometry or tracks.

- 2026-12-19 — Proposed ANIM-R011 clarification after the extension's
  VSC-R017 test reproduced a frozen attached camera. Given a continued
  path and a one-frame camera riding it, out-of-order seeks must reproduce
  evaluator poses at keys and between keys with one geometry upload.
  Test in retained.test.ts. Preserve existing look-at safety checks,
  diagnostic codes and ANIM-R027 cached playback.

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-18 — Implemented and Verified after independent conformance review
  PASS. Shared immutable frame programs, track/frame/camera math and a private
  compile recorder serve both unchanged raster backends. Eligible camera/light
  and hierarchical isosurface playback performs no grammar/track generation,
  mesh building, fingerprinting, array scans or uploads. Dynamic profiles,
  selectors/pruning, negative leaf winding, palette overflow and unsafe numeric
  precision conservatively use the reference path. Current-pose STL baking,
  retained PNG capture and compile/recovery lifecycle are covered.
  Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1
  MODELER_ANIMATION_BROWSER=1 npm run check passes: 712 tests / 190 files,
  all 18 new requirements covered; 251 total IDs / 245 covered, six superseded,
  no orphan tags or uncovered active requirements. All 14 webapp browser tests
  pass with WebGPU required, including the new solar-system sample and existing
  tendrils/breathing ring. Local dummy-backend full-tendrils probe: one upload,
  40 seeks, median 0.028 ms versus previous 261–277 ms; this measures CPU work,
  not physical GPU FPS. Companion API and ADR-0015 CPU-first clarification were
  independently reviewed; no existing behavioral tests were weakened.

- 2026-11-18 — Approved under ADR-0009 after independent spec-reviewer PASS
  and self-review against the spec-authoring/review checklist: structure,
  stable IDs, observable requirements, deterministic frame/sampling semantics,
  error/fallback policy, executable acceptance cases, test mappings and parity.
  Rationale: the owner agreed the retained camera/light and hierarchical
  orbit/spin direction; conservative eligibility preserves deformation and
  existing evaluation results. Review resolved logical-scope versus palette
  binding allocation and retained existing geometry-boundary normalization.
  Full check with both renderer browser suites passes (686 tests / 187 files).
  All 18 new requirements have planned tests; implementation remains pending.

- 2026-11-18 — Created for the owner's agreed retained-animation direction:
  tendrils camera/light caching, nested solar-system orbit/spin bones and
  preserved geometry deformation. Implementation and tagged tests are pending.

## Rule animation mode foundation

SPEC0550 adds optional rigid/dynamic rule metadata and a rigid root default.
Dynamic geometry owners preserve animated-profile CPU deformation. Untagged or
explicit rigid owners consuming known varying profiles return ANIM-E003;
profile-only tagging is insufficient. Other conservative eligibility fallbacks
remain. This supersedes unconditional unannotated profile-deformation acceptance.

- 2026-12-04 — SPEC0550 approved foundation: rule-header mode after fps,
  optional animationMode in AST/IR, inherited dynamic/explicit rigid reset,
  whole-scene CPU routing and animated-profile consumer diagnostics. Existing
  API signatures/IR version unchanged; broader rigid mesh retention deferred.


SPEC0560 extends retained execution to fixed triangle and profiled-extrusion
translation groups with occurrence-based bindings and unchanged public ABI.
Varying group rotation/scale and quantized edge-collapse bevels remain CPU cases;
existing retained leaf rotation/scaling is unchanged.

- 2026-12-04 — SPEC0560 bounded translation-group extension specified before
  implementation; preserve all-time reference equivalence and32-slot budget.

- 2026-12-04 — SPEC0570 approved direction supersedes raw quaternion LERP:
  unit orientations, independent scale, SLERP, shared1e-12 validity threshold
  and normalization-on-consumption; schema and existing retention scope unchanged.


SPEC0580 extends SPEC0560 eligibility to unit-quaternion rotation with constant
track scales/attributes. Its root-local orientation is identity, fixed root scale
is baked once, and group bones carry absolute rotation/translation with scale1.
SPEC0560's rotation fallback is superseded; scale/attribute/dynamic/topology/
numeric/palette exclusions remain. No public layout or renderer ABI changes.

- 2026-12-04 — SPEC0580 rotational-retention extension specified before code;
  explicit local/world factorization and strengthened generated-geometry margins.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.
