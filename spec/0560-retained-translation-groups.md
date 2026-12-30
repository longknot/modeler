---
id: SPEC-0560
title: Retained Translation Groups
status: Verified
owners: [core]
created: 2026-12-04
updated: 2026-12-30
---

# SPEC-0560 — Retained Translation Groups

## Summary

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Extend retained animation from independently framed BALL/isosurface leaves to
fixed triangle and profiled extrusion assemblies under shared translation scopes.

## Motivation

The owner approved extending GPU retention after establishing rigid/dynamic
rule modes. A fixed assembly should consume one binding per animated scope,
regardless of its triangle count. SPEC0570 replaces the earlier raw quaternion interpolation with unit SLERP.
This spec retains its bounded translation-only group proof; broader rotating
assemblies remain a separate retention increment.

## Goals and Non-goals

Retain fixed triangle groups, well-conditioned axial profile sweeps, caps and non-event bevels;
preserve the existing hierarchy, palette, renderers and CPU reference semantics.
Varying scale of these groups, edge-collapse bevels, mixed CPU/GPU
partitions and a larger bone table are outside this bounded increment. Existing
rotating/scaling BALL and isosurface retention remains supported.

## Terminology

Group root: the latest varying time-track node in a recorded frame program.
Local suffix: subsequent constant transforms/fixed-track applications.
Translation group: geometry whose group-root orientation and scale are constant
across every key in all ancestor tracks; only its position may vary.

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

- **ANIM-R032** (MUST) Eligible fixed VERTEX triangle assemblies and profiled
  LINETO assemblies MUST share one retained binding per group-root occurrence,
  including static helper calls, caps, ordinary bevels and nested independently
  translating children. Static geometry MUST retain identity bone zero. Admission
  MUST inspect all ancestor track keys and use the structural rules below,
  rather than equality at sampled scene times.
- **ANIM-R033** (MUST) Unproven assemblies MUST preserve reference CPU behavior:
  varying group scale/attributes (rotation is admitted by SPEC0580), triangles or segment endpoints
  spanning roots, capped paths spanning roots, edge-collapse bevels, unsafe
  numeric bounds, existing dependency failures and palette overflow MUST cause
  whole-scene fallback without new source errors. Explicit dynamic geometry and
  the breathing-ring deformation MUST continue using the CPU path.
- **ANIM-R034** (MUST) Admitted groups MUST preserve reference surface, normals,
  attributes, topology/order and current-pose STL/PNG behavior under SPEC0160
  tolerances, deterministically across seek/playback. Playback/seek MUST reuse
  immutable uploaded geometry without evaluator/geometry work or core/raster mesh scans.
  Both raster backends MUST accept the existing 32-matrix ABI unchanged; the
  path tracer MUST continue using its existing posed-triangle and CPU BVH-refit
  mechanisms, without a new GPU-refit claim.

## Grammar and Interface

No new syntax, public API, IR layout, shaders or palette format. Authoring remains
`rule ASSEMBLY : MOVE { ... }`, optionally `rigid`; `dynamic` opts into CPU work.
Public evaluate/buildGeometry continue returning world-space reference geometry.

## Semantics

SPEC-0580 ANIM-R092 extends the aggregate position check with a
component-relative proof, including local and generated extents. It
supersedes absolute-only Float32 position guards below. Keep all other
admission checks.

The compiler finds the latest time-track node by identity along each recorded
frame program. Each concrete attachment occurrence has its own identity, even
when names or values match. Roots consume palette slots only when geometry uses
them. Under SPEC0580 a constant local suffix is replayed with the root's fixed
scale/attributes, identity orientation and position zero; final material/color/weight come from
the recorded command. The group's absolute matrix contains sampled root rotation/translation
with scale1; root scale is already baked into geometry. Static translations, rotations, scaling and fixed indexed track
placements in the suffix are baked into the local mesh.

All ancestor time tracks must have constant scale; SPEC0580 permits varying unit orientation;
attributes must be invariant under the existing analysis. Bounds must be finite,
positive-scale/nondegenerate and satisfy the existing conservative Float32
absolute-term guard including local/profile extents. Thus proof covers complete
interpolation segments and clamped regions, not selected frames. Near-zero
segments and unsupported segment commands remain conservative CPU fallbacks.

Profile admission is deliberately narrower than arbitrary fixed sweeps: points
must be in XY (z=0); each segment must have identical endpoint raw orientation
and scale, and positive axial alignment cosine at least 1-1e-12 relative to the
normalized frame Z axis. This gives a strong cap-direction sign margin. Segment
length must exceed 1e-5 and 1e7 times a conservative double-roundoff budget
`256*Number.EPSILON*(programDepth+1)*(positionBound+1)`. For bevels, the world-space gap
`distance - 2*depth*from.scale` must exceed `1e7*roundoff`. Thus zero-length,
axial alignment and depth validation cannot switch under admitted translation.

Compile-time construction/inspection of each candidate group's segment mesh
MUST reject failed geometry, degenerate/sliver triangles or near-tangent stored
normals: every emitted triangle must have edge lengths above 1e-5 and 1e7 times
the roundoff budget; its normalized area `|u x v|/(|u||v|)` and absolute geometric/stored-normal
alignment (using normalized summed stored normals; reject a degenerate sum) must exceed 1e-4; cross-product magnitude must exceed 1e-8.
With edges u/v, use cross-error bound
`16*roundoff*(|u|+|v|+roundoff)`; both cross magnitude and its absolute projection
onto normalized summed stored normals must exceed 1024 times that bound.
Because inspection uses Float32 buffers, require an additional margin for
vertex quantization: per-triangle position error `2^-24*maxAbsCoordinate`,
its corresponding cross-error budget, and normalized-sum normal quantization
error `16*2^-24/|summedNormals|`. Reject sums shorter than 1e-4; the absolute
projection must exceed 1024*doubleCrossError + 8*floatCrossError +
8*crossMagnitude*normalQuantizationError, and cross magnitude must exceed the
same bound without the normal term. These conservative margins keep world-space winding
and normalization branches stable. The Float32 guard includes actual generated
vertices (including bevel/miter extents), root position bounds and recorded
intermediate absolute position sums. Ambiguous tangent faces/caps use CPU;
matching meshes at selected times cannot substitute for these structural proofs.

Explicit vertex triples must be contiguous and have the same root (or all be
static). A retained profiled LINETO has two endpoints under the same root; all
segments sharing its path ID must share that root, including static segments.
Eligible sweeps satisfy the axial and numeric margins above. Profiles are time-invariant under the existing mode/dependency checks. Ordinary
simple/compound capped profiles and bevels are eligible; edge-collapse bevels
are excluded because their triangulation uses world-space Float32 quantization.
Non-profiled/SLINETO/BLENDTO/ALINETO/AMOVETO animated segments are outside this
increment. Existing static segment behavior is preserved.

## IR Mapping

Private program analysis and command localization only. Generated local frames
carry existing bone IDs; no public FrameProgram or new serialized fields.

## Errors and Edge Cases

No new diagnostics. Existing profile contract ANIM-E003, geometry diagnostics,
mode scope, selectors/pruning/numeric guards and 31 nonidentity binding fallback
remain. A failed proof selects CPU. SPEC0580 admits rotations with identical first/last
keys and varying intermediate keys when the complete rigid proof succeeds. Mixed old retained leaves and new
groups share the same palette budget. A cap cannot bridge groups silently.

## Acceptance Criteria

Given a many-triangle translated assembly, helper geometry shares one binding
and seeks change only matrices. Given independently moving children or repeated
instances, their bindings/poses stay independent. Given fixed capped/beveled
extrusions, arbitrary between-key seeks match reference buffers. Given varying
scale, unproven geometry, cross-scope vertices/paths or dynamic breathing geometry, CPU
output remains current. Given 31/32 group occurrences, retain/fallback follows
the existing budget. Both raster backends render the new fixture and exports
match the current pose without uploads after compile.

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R032 | test/conformance/animation/groups.test.ts — grouping, static geometry, hierarchy, all-key proof |
| ANIM-R033 | same file — unsafe scopes, scale/attributes, quantized bevels, palette, dynamic |
| ANIM-R034 | same file — reference normals/topology, no-work playback, seek/STL; wrapper browser integration — both raster backends and capture |

## Parity Notes

No legacy edits and no interpolation changes. This increment accelerates a
proven subset, preserving all other valid scenes through reference evaluation.

## Open Questions

General polygon rotation now has coherent unit-quaternion semantics under
SPEC0570, but requires a separate retained-group proof. Uniform-scale group
proof and larger palettes remain follow-up work.

## Changelog

- 2026-12-30 — Implemented and verified ANIM-R092 after independent
  conformance review. Five tagged cases passed, including live and timed
  motion, cancellation and the absolute boundary. Library checks and
  workspace traceability passed.

- 2026-12-30 — Approved ANIM-R092 and companion amendments under ADR-0009
  after independent and self-review. The existing per-component tolerance
  permits long travel while still bounding cancellation on every axis.

- 2026-12-30 — Refer aggregate position admission to SPEC-0580 ANIM-R092
  so compact rigid assemblies can translate across larger worlds.

- 2026-12-04 — Drafted before implementation; independent specification and
  conformance design review requested. Bounded translation-only subset avoids
  changing interpolation or freezing deformation.

- 2026-12-04 — Independent review identified near-tangent cap/face winding
  switches under translated-double cancellation. Added axial XY profile boundary,
  program-depth roundoff budget, strict segment/bevel depth margins and generated
  mesh area/normal/extent checks. Cancellation bounds include intermediate sums.

- 2026-12-04 — Approved under ADR-0009 after self-review against spec-authoring,
  geometry and animation checklists and resolution of independent design-review
  blockers. Structural all-key proof and explicit conservative numeric margins
  bound this increment; no interpolation/ABI change. Final independent rereview
  remains required before verification.

- 2026-12-04 — Independent specification rereview approved; clarified normalized
  area and stored-normal alignment definitions. No remaining blockers.

- 2026-12-04 — Before final numeric implementation, added explicit Float32
  inspection-error margins so emitted-buffer analysis certifies double-space
  winding predicates rather than relying on rounded face signs.

- 2026-12-04 — Independent conformance review clarified world units for the
  bevel-depth margin; implementation and the recorded roundoff budget agree.

- 2026-12-04 — Implemented private translation-root analysis/local replay and
  shared binding allocation with distinct full-pose leaf semantics.25 tagged
  group tests pass, including nested/repeated groups, indexed placements,
  compound caps/bevels, intermediate ancestor hazards, materials, numeric
  fallbacks, palette, poisoned-mesh playback, current-pose exports and preserved
  static-interleaved uniform retention. Existing modes/retained45 pass in the
  earlier focused run; full check1047pass/19existing skips before final5tests
  and static-subset regression fix. Both raster browsers plus breathing-ring
  passed with actual GL/WebGPU vertex-upload counters unchanged during playback,
  seek and capture. Final check/rebuild/review required before Verified.

- 2026-12-04 — Verified after independent specification/conformance approval.
  Final full check /tmp/groups-final-check.log exits0:1052tests pass/19prior
  optional skips,243passing files/7skipped; typecheck/lint/spec/trace/ESM/UMD/
  declarations pass.63specs439IDs433covered, six prior Draft gaps unchanged.
  Independent25tests pass (/tmp/groups-independent-verified.log). Final wrapper
  build /tmp/groups-final-web-build.log passes. Actual Chromium SwiftShader
  /tmp/groups-final-browser.log exits0,2tests pass/0skip, REQUIRE_WEBGPU=1:
  both raster backends preserve posed STL/current-pose PNG, exact seek returns
  and zero additional mesh-buffer uploads during seek/play/capture. Dynamic
  breathing-ring deformation remains1728triangles with deterministic full cycle.
  Lit fixture screenshots /tmp/modeler-translation-groups-webgl2.png and
  /tmp/modeler-translation-groups-webgpu.png; WebGL2 image visually inspected.
  No native GPU or GPU BVH-refit claim. No legacy changes.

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
