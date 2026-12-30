---
id: SPEC-0580
title: Retained Rigid Rotation Groups
status: Verified
owners: [core]
created: 2026-12-04
updated: 2026-12-30
---

# SPEC-0580 — Retained Rigid Rotation Groups

## Summary

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Extend SPEC0560 groups to rigid rotation and translation, using SPEC0570 unit
quaternions and the existing shared bone ABI.

## Motivation

The owner requests GPU retention after resolving quaternion consistency. Fixed
triangle and extrusion assemblies can now share one rigid transform across
rotation keys, including independently animated children, without mesh rebuilding.

## Goals and Non-goals

Retain rotating triangle helpers and eligible axial profile sweeps/caps/ordinary
bevels, simplify the existing group compiler, and provide a visible sample.
No varying group scale, new palette/table, hybrid meshes, blended skinning,
quantized edge-collapse meshes or general unsupported sweep admission.

## Terminology

Root: latest varying time-track FrameProgram node, identified by occurrence.
Rigid group: fixed geometry sharing root world rotation/translation and fixed
scale/attributes. Constant local suffix: operations after the root, including
static transforms and fixed indexed track placements.

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

- **ANIM-R038** (MUST) Eligible triangle and axial-profile groups MUST retain
  geometry under varying unit rotation and translation, including nested
  noncommuting ancestor/child rotations, translated pivots, static helpers,
  indexed placements, caps and ordinary/compound bevels. One root occurrence
  MUST share one group binding regardless of triangle count; independent roots
  MUST remain independent. Static geometry MUST use identity bone zero.
- **ANIM-R039** (MUST) Admission MUST prove fixed binding-space geometry across
  all supported times. All ancestor track scales and attributes MUST remain
  constant; current positive/bounded command scale, topology/path/triple,
  numeric/pruning/selection and 31 nonidentity binding guards MUST remain.
  Dynamic geometry, cross-root geometry, unsupported sweeps, quantized
  edge-collapse bevels, varying scales/attributes and uncertain numeric cases
  MUST use whole-scene CPU fallback without new source diagnostics. Generated
  profile extents and rotated normal uncertainty MUST enter the numeric proof;
  comparing selected poses MUST NOT replace structural admission.
- **ANIM-R040** (MUST) Retained rigid playback/seek/capture MUST reuse immutable
  uploaded geometry without core/raster mesh scans, evaluation or mesh building,
  preserving SPEC0160 surface/normal/attribute/order tolerances and deterministic
  current-pose STL/PNG. Both WebGL2 and WebGPU raster MUST execute the isolated
  rigid-motion fixture with no post-compile vertex uploads. The isolated
  rigid-motion fixture MUST exercise nested triangle/beveled-extrusion rotation.
  Path tracing retains its existing shader poses and CPU BVH refit/cache work.

- **ANIM-R092** (MUST) For otherwise eligible groups and full-pose leaves,
  the compiler MUST admit either proof under Numeric admission, using complete
  track and declared live bounds in both rigidchecks modes. Preserve
  ANIM-E005 when neither position proof succeeds. Keep SPEC-0160 component
  tolerances, fixed topology, deterministic exports and immutable uploads.

## Grammar and Interface

No syntax, public API/IR signatures or backend ABI change. Keep 32 palette slots:
identity zero plus 31 actual bindings. The wrapper demo is registered in the
sample selector and supports ?sample=rigid-motion.mdg.

## Semantics

SPEC-0820 ANIM-R050 supersedes the mandatory per-face margins in ANIM-R039 and the corresponding reference tolerance guarantee in ANIM-R040 only for generated sweep triangles in relaxed mode (the default). Keep the aggregate position and normal bounds, safe sweep checks and all other proofs in both modes.

SPEC-0830 supersedes public gallery membership/design obligations: named
demos are isolated regression fixtures and need not remain shipped samples.
Active engine semantics and native behavioral gates remain unchanged.

Local replay starts with root position zero, orientation identity, root's fixed
scale and fixed attributes. Replay the constant suffix using shared frame
operations; preserve final command material/color/weight. Bake root scale into
local geometry exactly once. Group matrix is poseMatrix(sampledRoot with scale1),
containing absolute world rotation and translation. Child matrices are absolute;
do not multiply their parent bone a second time. Existing BALL/isosurface leaves
keep full-pose matrices and separate binding identities even for the same root.

Keep SPEC0560 endpoint/path/contiguous-triple and axial XY sweep restrictions,
conditioning margins and edge-collapse exclusion. Source unit rotations imply
positions transform by R(t)p+T(t) and normals by R(t)n, so these geometric
predicates are invariant in real arithmetic; floating predicates require margins.
Use memoized all-ancestor constant-scale checks; orientation may vary. Track
keys already satisfy SPEC0570's normalization/SLERP validity checks.

### Numeric admission

ANIM-R092 supersedes the absolute-only position gate in SPEC-0560, this
spec and SPEC-0820. All numbers below are conservative upper bounds. Use
T for the root translation magnitude bound or full-pose translation bound,
E for the local spatial extent including scale, D for the existing double
roundoff allowance and K = 8 * 2^-24. Require finite nonnegative inputs.
Accept either sufficient test, with no change to rendering or storage.

1. Absolute test: K * (T + E + 1) + D <= 1e-5.
2. Component-relative test: K * (2 * E + 3) + D <= 1e-5.

The second test follows from SPEC-0160. For a single output axis, write
the position as t + r, where t is the palette translation and r the
rotated local offset before Float32 rounding. The absolute dot-product
sum is bounded by E because the rotation row has unit length. Let
M = max(1, abs(reference Float32 component)). Then abs(t) <= E + 2*M,
allowing for reference rounding and D (at most 1e-5 on admission).
The existing absolute error budget for that component is therefore at
most K * (2*E + 2*M + 1) + D, bounded by the second test times M.
Use the same axis for both terms. A large X cannot hide cancellation
on Y. This argument bounds every pose, including crossings of zero.

Use Euclidean local position norm for explicit vertices and sweep
endpoints, generated maximum vertex L1 norm for sweeps and baked assets
(including bevels and miters), and local center norm plus sqrt(3) times
absolute scale for grouped BALLs. For independently sampled BALL and
isosurface leaves use sqrt(3) times maximum absolute scale times the
larger of 1 and all absolute axis endpoints, with D=0 as before (no
local suffix replay). Keep intermediate position sums in ProgramAnalysis
for finite checks and the double error budget. These double intermediates
are not individually rounded into the Float32 palette. Do not separately
apply the old absolute Float32 gate to their accumulated magnitude.

Keep the original double roundoff budget
256*Number.EPSILON*(programDepth+1)*(positionBound+1) for endpoint guards.
For grouped primitives and assets multiply the local frame's position
error below by (1+E). For profile conditioning multiply the largest
endpoint position error by (1+generatedL1Extent), accounting for
quaternion composition and rotated generated vertex coordinates. Bound transported
normal perturbation N by 256*Number.EPSILON*(maxProgramDepth+1), in addition to
existing Float32 inspection-normal uncertainty. For every explicit vertex as
well as sweep endpoint, use D = N*(positionBound+localPositionNorm+1)
in the position tests above, and require
8*sqrt(3)*2^-24+8*N <=1e-5 for transported unit normals. Thus raw triangles also
reject excessive composition depth/roundoff. For conditioned faces add
8*N/|summedStoredNormals| to the existing normal-direction uncertainty. The winding projection margin
MUST include this perturbation in the existing 1024*doubleCrossError +
8*floatCrossError + 8*area*normalQuantizationError predicate budget. Keep minimum
edge/area/alignment and safe axial/depth margins; ambiguous cases fall back.
Component accuracy does not imply resolution of details below one Float32
spacing at extreme world coordinates. These are compile-time inspections only. Runtime work scales with the animation
DAG and bindings; no generated mesh is captured by the pose sampler.

## IR Mapping

Existing command frame bone IDs and immutable GeometryBuffers only. Public
reference evaluate/buildGeometry remain world-space. Private group helper may
be renamed to rigid-groups; no dual translation/rotation compiler is required.

## Errors and Edge Cases

No new diagnostics. Preserve ANIM-E003 dynamic-profile ownership, ANIM-E004
invalid quaternion, existing geometry/camera/renderer errors and lifecycle.
Antipodal keys sample through SPEC0570 normally. Shared parent/child motion,
source-order transforms, RESET/POP/mode scoping and independent repeated
occurrences remain reference semantics. Existing static interleaved drawables
must not lose uniform retention solely because of extension boundary checks.

## Acceptance Criteria

Given independent XYZ live ranges spanning hundreds of units or a timed
track travelling kilometres with a compact rigid payload, when the
motion crosses zero or reaches its extremes, then the payload stays
retained and agrees with the reference per component. Given large
opposing palette and local offsets without a safe proof, compilation
must fail even when the initial pose looks valid.

Given a rotating assembly with many helper triangles, fractional SLERP seeks
match reference geometry with one binding. Given a translated rotating parent
and independently rotating child, both match noncommuting world poses without
double transformation or scale. Given capped/beveled axial profiles and mixed
BALL leaves, buffers/normals/materials/order remain current. Given31/32 groups,
retain/fallback preserves the palette budget. Given dynamic breathing geometry,
scale/attribute changes or numeric ambiguity, CPU behavior remains. Both raster
browsers show the demo, preserve current-pose exports and make no extra uploads.

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R092 | test/conformance/animation/world-position.test.ts — live and timed motion, reference comparisons, binding reuse, exports and unsafe cancellation |
| ANIM-R038 | test/conformance/animation/rigid-groups.test.ts and ../modeler-playground/test/conformance/animation/rigid-groups.test.ts — hierarchy, many triangles, helpers, indexed placement, sweeps/bevels and mixed leaves |
| ANIM-R039 | same file and groups.test.ts — scale/attribute/pruning/cross-scope/precision/palette/dynamic safeguards |
| ANIM-R040 | same file — reference/exports/no-work playback; wrapper browser.test.mjs — rigid-motion both raster backends and upload counters |

## Parity Notes

No legacy edits. Retention uses current unit-quaternion reference semantics.
This extends SPEC0560 eligibility; it does not change authored motion.

## Open Questions

Positive uniform-scale group admission and larger palettes remain future tasks.

## Changelog

- 2026-12-30 — Implemented and verified ANIM-R092 after independent
  conformance review. Five tagged cases passed, including live and timed
  motion, cancellation and the absolute boundary. Library checks and
  workspace traceability passed.

- 2026-12-30 — Approved ANIM-R092 and companion amendments under ADR-0009
  after independent and self-review. The existing per-component tolerance
  permits long travel while still bounding cancellation on every axis.

- 2026-12-30 — Proposed a component-relative alternative for translated
  assemblies and independent poses. The previous absolute-only condition
  rejected ordinary travel even for compact local meshes.

- 2026-12-15 — Implemented and verified the relaxed default with ANIM-R050, independent conformance review, Node 24 library checks and WebGL2 PNG comparisons.

- 2026-12-15 — Approved under ADR-0009 after self-review and independent review. The owner requested relaxed sweep checks by default so nearly collapsed poles can render without annotation. Explicit strict mode preserves the previous checks.

- 2026-12-15 — Implemented and verified the rigidchecks amendment with tagged conformance tests, Node 24 library checks and WebGL2 pose captures.

- 2026-12-15 — Amendment approved under ADR-0009 after self-review and independent review. Limit the exception to generated sweep faces to preserve structural retention guarantees.

- 2026-12-04 — Drafted before implementation. Owner authorizes rotational GPU
  retention; initial independent design review supports local replay with scale
  baked once, absolute child poses and strengthened rotational numeric margins.

- 2026-12-04 — Approved under ADR-0009 after self-review against authoring,
  animation/geometry/renderer checklists and independent specification approval.
  Root-I factorization, absolute poses and strengthened raw/generated numeric
  margins are explicit; no remaining review blockers before implementation.

- 2026-12-04 — Independent implementation review confirmed the factorization
  over300 randomized poses. Demo loop keys must use isolated helper calls,
  because track collection intentionally ignores non-FRAME commands including
  RESET. Require the authored closed cycle's t4 STL/pose to equal t0 exactly;
  preserve existing track semantics rather than adding RESET behavior.

- 2026-12-04 — Implemented one renamed rigid-groups compiler, constant-scale
  all-ancestor proof, root-I local replay and shared poseMatrix rotation/translation
  matrices. Strengthened raw/generated position and transported-normal budgets;
  retained existing fallback guards.21new tests cover hierarchy, caps/bevels,
  materials, palette/lifecycle, path-tracer refit, exact demo loop and an active
  numeric-boundary witness (.07151 retained/.07152 CPU). Two old unconditional
  rotation-fallback cases replaced with stronger positive retention witnesses
  under the amended SPEC0560 requirement. Public demo and browser harness exist;
  final checks/review/browser evidence pending before Verified.

- 2026-12-04 — Verified after independent specification and conformance approval.
  /tmp/rotation-final-check.log exits0:1083tests pass/19prior optional skips,
  245passing files/7skipped; typecheck/lint/spec/trace/ESM/UMD/declarations pass.
  65specs446IDs440covered; six prior Draft gaps unchanged. Independent21tests
  pass (/tmp/rotation-independent-final.log);30models/300poses have max errors
  1.18e-7 positions/6.81e-8 normals (/tmp/rotation-independent-probe.log).
  Final wrapper build /tmp/rotation-final-web-build.log passes. Actual Chromium
  SwiftShader /tmp/rotation-browser.log exits0:4tests pass/0skip with
  REQUIRE_WEBGPU=1 on BOTH raster backends: breathing-ring, solar hierarchy,
  translated groups and the public rigid-motion sample. Rigid demo has no
  post-compile vertex uploads on seek/play/capture, preserves current-pose
  PNG/STL and exact t4/t0 cycle exports; posed STL is backend-independent.
  Both /tmp/modeler-rigid-groups-{webgl2,webgpu}.png previews visually inspected.
  No native GPU/performance claim, legacy edits, changed track semantics or
  larger palette. Path tracer retains its existing CPU refit responsibilities.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: decouple regression witnesses from public gallery membership; preserve dynamic ownership, retained geometry, deterministic seek/export and native integration assertions on stable fixtures.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
