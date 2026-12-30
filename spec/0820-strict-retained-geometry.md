---
id: SPEC-0820
title: Strict retained geometry and explicit dynamic partitions
status: Verified
owners: [core]
created: 2026-12-13
updated: 2026-12-30
---

# SPEC-0820 — Strict retained geometry and explicit dynamic partitions

## Summary

[SPEC-1060](1060-live-pose-parameters.md) — Include live transforms as motion roots and require a wholly retained scene for live controls.

Geometry is rigid by default. Playback/seek may rebuild geometry only for
constructions under effective dynamic mode. Replace implicit whole-scene CPU
fallback with retained partitions or explicit diagnostics. This supersedes
contrary fallback allowances in SPEC0160/0550/0560/0580/0590/0760.

## Motivation

The owner-approved Aster model has fixed tapered/twisted sweeps and BALL details
under one rotating root, yet previously rebuilt approximately 500,352 triangles
per tick. Default rigid must be an enforceable contract rather than a heuristic.

## Goals and Non-goals

Retain fixed local geometry under connected hierarchical bone motion; retain
rigid siblings in mixed scenes; preserve ordering, materials, deterministic
seek and current-pose exports. Retain the existing single-bone-per-vertex model.
No blended skinning, automatic dynamic annotation or relaxation of topology checks. No requirement to support mixed partitions on a
backend that cannot submit them: fail explicitly rather than reupload siblings.
Initial mixed rendering support is WebGL2 and WebGPU raster; path tracing and
injected backends without the optional partition method report capability error.
Pure retained and wholly dynamic scenes remain usable on those backends.

## Terminology

Geometry means bind-space vertex/topology/normal/attribute buffers. Bone palettes,
camera/light uniforms and renderer acceleration work are pose/rendering data;
updating them is not grammar-driven geometry reconstruction. A partition is an
ordered independently uploaded mesh, with immutable rigid buffer identity.
Dynamic is permission to rebuild, not a requirement to defeat safe reuse.

## Requirements

- **ANIM-R050** (MUST) Omitted `rigidchecks` and explicit `rigidchecks relaxed` MUST skip the per-triangle conditioning test on retained LINETO sweeps, including rigid parts of mixed scenes. This exception to ANIM-R046/R047 covers edge lengths, area, aspect, summed normals, winding projection and their error margins. All other checks and failure codes MUST remain in force, including finite geometry, aggregate precision, safe sweep, topology, dependencies and bone capacity. Explicit `rigidchecks strict` MUST enforce the per-triangle test. Each compilation MUST resolve the mode independently.

- **ANIM-R046** (MUST) Root/default rigid and explicit rigid reset MUST forbid silent reference geometry rebuilding. Fixed scenes MUST use a retained plan; unsupported rigid dependencies, varying topology/attributes/pruning, cross-scope connected geometry, or capacity/numeric failures MUST return ANIM-E005 at compile. Existing varying-profile ANIM-E003 remains. No fallback may infer dynamic from geometry complexity.
- **ANIM-R047** (MUST) Fixed geometry sharing a varying root MUST bake once in root-local coordinates and share its root binding, including static taper, twist, caps, profiles and BALLs. Connected independent moving roots MUST retain distinct hierarchical bindings. Static geometry uses identity zero. Pure rigid playback/seek MUST perform zero post-compile evaluator/geometry-build calls and zero vertex uploads, preserving existing numeric/order/material tolerances. Explicit dynamic-only scenes MAY use reference evaluation.
- **ANIM-R048** (MUST) Mixed scenes MUST partition rigid and effective-dynamic geometry in reference command order. Only dynamic partitions may be rebuilt/replaced; rigid buffer identity and GPU resources MUST remain unchanged across dynamic updates, including dynamic vertex-count changes. Effective modes inherit/reset lexically in DFS/BFS. Connected triangle/path geometry spanning incompatible partitions or unprovable boundary changes MUST produce ANIM-E005, never convert rigid siblings to dynamic. Reference grammar traversal to resolve dynamic inputs is allowed in this increment; rebuilding or scanning cached rigid mesh arrays during normal mixed ticks is not. Seed/selector evaluation and original ordering MUST remain equivalent to reference evaluation.
- **ANIM-R049** (MUST) Seek order, playback, paused orbit/resize, STL/PNG capture and teardown MUST preserve current-pose output and deterministic source semantics. Unsupported source/backend partition capability MUST return ANIM-E006 before rendering. Failed dynamic evaluation, geometry preparation or submission MUST leave the last accepted parts, palette, materials/resources, lights, camera and timeline/progress coherent; pause playback and surface the original coded error. Commit reported time/progress only after successful update. Source-stage failures during both wholly dynamic and mixed updates preserve their original stage code (for example CAM-E002 or GEO-E003), superseding the older API-E004 wrapper for these failures. Device-loss failures retain existing unavailable-backend behavior; no promise of recoverable pixels on a lost device. resources and listeners MUST be disposed. Existing compile failure clearing behavior remains.
- **RND-R175** (MUST) WebGL2 and WebGPU raster MUST support ordered independent geometry partitions through optional uploadParts(parts). Unchanged part buffer identities MUST preserve their GPU vertex resources; changed/new parts MUST validate and prepare transactionally before adopting the new ordered set. Removed parts MUST release resources. Draw/capture MUST preserve shared depth, ordering, materials, bones and context/device recovery behavior. The outer GeometryBuffers object identifies each immutable accepted part; changed contents require a new object. Accepted snapshots protect against caller mutation, but unchanged objects are not rescanned and mutation is a caller contract violation. Repeated objects draw repeatedly with shared resources; reordering changes draw order without reupload. Existing upload() retains its same-object mutation/snapshot semantics. Legacy single upload and custom backends remain structurally compatible.
- **API-R037** (MUST) RenderBackend MAY implement uploadParts(parts: readonly GeometryBuffers[]): void. Determine mixed capability from logical rigid/dynamic construction boundaries at compile, including empty dynamic output; reject incapable backends before first rendering. Absence MUST not affect single-part scenes; mixed scenes MUST return ANIM-E006 without concatenating/reuploading rigid geometry. Built-in raster backends MUST implement it; renderer/API docs and public types MUST explain capability detection. No new ModelerView methods or automatic version/publication changes.

## Grammar and Interface

SPEC-0010 defines the scene directive `rigidchecks relaxed` (default) or `rigidchecks strict`. Preserve rigid/dynamic modifier syntax and lexical
scope from SPEC0550. Add only the optional RenderBackend method above.
A strict plan distinguishes retained, explicit dynamic, and mixed geometry;
null cannot mean unrestricted rigid CPU fallback. ANIM-E005 identifies an
unsupported rigid retention boundary; ANIM-E006 identifies missing partition
submission capability. Profiles cannot be made dynamic merely by tagging the
profile declaration instead of its consuming construction.

## Semantics

SPEC-0580 ANIM-R092 extends the aggregate position check with a
component-relative proof, including local and generated extents. It
supersedes absolute-only Float32 position guards below. Keep all other
admission checks.

Relaxed faces retain their generated vertices and normals without repair or dynamic fallback. Near collapsed poles may flicker or shade differently from reference evaluation. Only generated sweep faces admitted under relaxed checks lose the strict numeric equivalence guarantee. Retained playback and deterministic seeks remain required.

Prove invariant local construction inputs structurally over complete tracks.
Static endpoint taper/twist is not time variation. Except as specified by ANIM-R050, existing guards must protect
precision, winding, selectors and pruning; unsupported cases fail visibly.
Group common-root BALLs with the same rigid assembly, not independent palette
entries for every leaf. Preserve independent hierarchical motion roots as absolute palette transforms with distinct bindings. This requires articulated assemblies whose separate rigid meshes can meet physically; a single triangle or connected sweep spanning different roots remains unsupported and must diagnose rather than infer blended skinning.

Mixed evaluation can traverse the reference grammar to obtain dynamic streams
and mode/boundary metadata. Cache rigid geometry and its retained sampling plan;
never call the geometry builder for rigid partitions on a tick. Partition
boundaries include empty dynamic constructions so later geometry emergence does
not reorder/rebuild rigid siblings. Reject unprovable connected/cross-boundary
cases rather than freezing incorrect results. Renderer partition methods own
immutable accepted snapshots and transactional resource preparation.

The initial mixed proof conservatively rejects reachable explicit rigid resets
inside dynamic owners, and mixed construction graphs using multiple-rule or
hash/autohash selection or HASH state. These dependencies can change retained
membership through shared traversal state even when command counts match;
ANIM-E005 is required until an invariant provenance proof exists. Pruning guards
include initially absent rigid invocations. Empty dynamic boundaries cannot
split a connected path or triangle triple. Grouped primitive localization must
include baked primitive/asset extent in the existing absolute precision bound.

## IR Mapping

Settings.rigidchecks is optional per SPEC-0030. Rule mode and construction provenance remain private evaluator/compiler metadata.
Public Frame/CommandStream and saved MDG remain unchanged. Geometry part arrays
are backend submission data, not a new serialized scene format.

## Errors and Edge Cases

Backend limits still apply. Capacity failure under rigid is ANIM-E005 rather
than silent fallback. Missing mixed backend protocol is ANIM-E006. Preserve
ANIM-E003/004, malformed-source values, resource validation and unavailable
backend recovery. Tracer acceleration rebuild/refit is distinct from rebuilding
procedural mesh data; mixed tracer submission is explicitly unsupported until
its partition protocol is implemented and verified.

## Acceptance Criteria

Given an otherwise admissible animated sweep with a nearly collapsed pole, explicit strict compilation returns ANIM-E005. Compiling again without a directive or with explicit relaxed mode retains a moving bone without reupload on seek. Given an unsupported dependency or exhausted palette, relaxed compilation still returns ANIM-E005.

Aster and isolated equivalent fixtures retain tapered/twisted sweeps plus many
BALLs under one root. Multiple connected bones preserve independent motion with
one immutable geometry upload. A mixed scene with animated rigid siblings and
an explicit dynamic profile changes only its dynamic mesh/GPU allocation across
shuffled seeks, including changing dynamic vertex counts and empty output.
Rigid variants of actual deformation or unsupported retention fail with coded
diagnostics; adding dynamic at the appropriate owner permits rebuilding.
Both raster backends render/capture mixed parts correctly and retain unchanged
resources; incapable custom/tracer backends reject mixed submission explicitly.

## Test Plan

ANIM-R050 — `test/conformance/animation/rigid-groups.test.ts` covers pole admission, playback, mixed scenes, reset to relaxed and remaining rejection cases.

| Requirement | Evidence |
| --- | --- |
| ANIM-R046 | strict animation conformance: coded rejection vs explicit dynamic, pruning/attributes/capacity and old fallback fixtures amended to new approved policy |
| ANIM-R047 | Aster/isolated fixtures, connected bones, geometry-build spies, upload counts and reference pose comparisons |
| ANIM-R048 | mixed modes DFS/BFS, empty/changing dynamic output, shuffled seeks, stable rigid arrays and source-order parity |
| ANIM-R049 | API exports, failed update rollback, missing capability and lifecycle/capture browser regressions |
| RND-R175 | render-contract partition resource/write/recovery tests plus real software WebGL2/WebGPU mixed captures |
| API-R037 | public type/capability tests and legacy custom backend compatibility |

## Parity Notes

This v2-only directive addresses retained animation precision. Legacy syntax and evaluation are unchanged.

No legacy changes. Reference evaluation remains the output oracle, but silent
CPU fallback is no longer accepted for unmarked rigid constructions. Existing
fallback tests must preserve their output checks under explicit dynamic owners
or assert the newly specified diagnostic; no skipped assertions or weaker
numeric/output tolerances.

## Open Questions

None. The owner approved strict retention and mixed geometry boundaries.
Partition support on non-raster backends is an explicit capability diagnostic,
not an implicit full-mesh fallback. Public library release remains separate.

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

- 2026-12-25 — SPEC-1060. Include live transforms as motion roots and require a wholly retained scene for live controls.

- 2026-12-15 — Implemented and verified the relaxed default with ANIM-R050, independent conformance review, Node 24 library checks and WebGL2 PNG comparisons.

- 2026-12-15 — Approved under ADR-0009 after self-review and independent review. The owner requested relaxed sweep checks by default so nearly collapsed poles can render without annotation. Explicit strict mode preserves the previous checks.

- 2026-12-15 — Implemented and verified the rigidchecks amendment with tagged conformance tests, Node 24 library checks and WebGL2 pose captures.

- 2026-12-15 — Amendment approved under ADR-0009 after self-review and independent review. Allow authored pole triangles to remain rigid with explicit consent and unchanged strict defaults.

- 2026-12-13 — Drafted for independent review following owner approval. Architecture separates retained geometry from pose sampling and explicit dynamic partitions; extends backend submission instead of concealing rigid reuploads in concatenation. Existing owner gallery changes remain outside scope.

- 2026-12-13 — Approved under ADR0009 after authoring self-review and independent architecture/spec review PASS. Clarified immutable outer-object part identity, atomic accepted state/time on failures, capability checks for empty dynamic boundaries, and articulated meshes versus unsupported cross-root primitives. Owner explicitly approved strict/dynamic semantics; no runtime changes precede approval.

- 2026-12-14 — Conformance review clarified conservative mixed dependency admission, initially absent rigid pruning, connected empty boundaries, and extent-aware primitive precision. These are explicit unsupported-case diagnostics under existing requirements, not relaxed output tolerances. Self-reviewed and approved under ADR0009 before the corrective implementation.

- 2026-12-14 — Implemented strict admission, common-root taper/twist/primitive baking, ordered mixed partitions, atomic update/time acceptance, raster GPU resource retention and optional API capability. Independent conformance review PASS after correcting selector/pruning provenance, connected empty boundaries, grouped primitive extent, additive endpoints, collector mode isolation and shared-device subscriptions. All six new IDs have tagged tests; full verification is pending.

- 2026-12-14 — Verified after independent conformance PASS and full npm run check exit0: 1051 passing tests, 17 existing optional skips, types/lint/spec/traceability and ESM/UMD/declarations green. Final real Chromium159 native NVIDIA/Pascal (fallback=false) passes WebGL2 and WebGPU mixed captures across shuffled seeks, unchanged rigid identity, shared-depth and equal-depth reordered draws, and deterministic STL. Aster regression retains1,501,056vertices across seeks with zero evaluator/build/vertex-upload calls. Logs: /tmp/modeler-strict-check.log and /tmp/modeler-strict-browser-final.log. No release, push or publication performed.
