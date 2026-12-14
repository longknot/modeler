---
id: SPEC-0550
title: Rule Animation Modes Foundation
status: Verified
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0550 — Rule Animation Modes Foundation

## Summary

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Introduce explicit dynamic constructions with a rigid default, without yet
extending retained triangle groups or the existing bone palette.

## Motivation

Owner approves rigid-by-default rules and explicitly tagged deformation.
Initial adjustment establishes syntax, propagation and animated-profile checks.

## Goals and Non-goals

Checked animated-profile contracts, CPU routing and preserved breathing-ring.
General all-time rigidity proof for every dependency, retained triangle groups,
hybrid scene partitioning and larger bone storage are subsequent increments.

## Terminology

Mode: optional rule animationMode, rigid or dynamic. Missing mode inherits an
enclosing construction's mode; the root default is rigid. Explicit rigid starts
a checked child boundary. A profile consumer is a geometry line invocation.

## Requirements

- **LANG-R032** (MUST) Rule headers MUST accept one optional rigid/dynamic modifier
  after iterator/weight/fps clauses and before the body. Omission preserves old
  AST shape; duplicates/conflicts/misplacement MUST return LANG-E009.
- **IR-R038** (MUST) Lowering/serialization MUST preserve optional animationMode;
  validation MUST reject other values with IR-E002, without an IR version change.
- **ANIM-R029** (MUST) Dynamic mode MUST propagate into untagged helper calls;
  explicit rigid MUST reset the inherited mode, and sibling calls MUST isolate
  modes in DFS and BFS. Reaching a dynamic geometry rule MUST disable retained
  execution for the whole scene in this increment, preserving CPU evaluation.
- **ANIM-R030** (MUST) For default/named profiles, a time-attached varying track
  reached during profile construction MUST require dynamic on every consuming
  geometry construction. Otherwise evaluation/compile MUST return ANIM-E003
  naming the profile. A dynamic profile declaration alone MUST NOT exempt a
  rigid consumer. Index-attached tracks under an iterate clause MUST remain
  static placements. Static profiles and rigid object motion MUST remain valid.
- **ANIM-R031** (MUST) Isolated breathing-ring and deformation test fixtures MUST
  tag their owning geometry construction dynamic and preserve time-varying output,
  deterministic seek/export and CPU behavior. Documentation MUST explain mode
  scope, diagnostic, initial enforcement boundary and unchanged palette limits.

## Grammar and Interface

rule = rule NAME {iterator} [weight] [fps rate] [rigid|dynamic] shape.
Rule AST/IR gain optional animationMode: 'rigid'|'dynamic'. No new view methods.

## Semantics

SPEC-0830 supersedes public gallery membership/design obligations: named
demos are isolated regression fixtures and need not remain shipped samples.
Active engine semantics and native behavioral gates remain unchanged.

Fixed geometry remains the default authoring contract. This first increment
checks known varying profile attachments; it does not certify all other forms
of rigidity. Existing conservative fallback for attributes/pruning/selectors,
unsupported rigid leaves and resource limits remains. Explicit dynamic is an
intentional CPU route even for currently static geometry. Track-only/auxiliary
rules do not force geometry fallback merely by their annotation. Profile errors
are determined across collected track keys, not only current sampled positions.

Variation uses trackVaries: compare resolved keyframes against the first frame
using Object.is on scale and every position/orientation/color/weight component.
Raw quaternion components are compared; antipodal equivalent quaternions count
as varying conservatively. Consumer mode is the effective inherited/reset mode
at each geometry line invocation, not the profile declaration's mode.

Mode is lexical: RESET/POP/continuation transfer geometry state without replacing
the enclosing invocation policy. Track-only annotations do not force CPU routing.

## IR Mapping

Optional rule metadata; mode stays internal to evaluator turtle frames and does
not alter public mesh/frame layouts. Existing recording retains CPU fallback.

## Errors and Edge Cases

Malformed numeric slots before a recognized modifier retain existing numeric
diagnostics (for example fps dynamic is LANG-E014). Once a modifier is read,
any remaining header token before the body is LANG-E009.

ANIM-E003: animated profile consumed by a rigid construction; annotate owning
construction dynamic. Resource fallback does not indicate a contract violation.
Explicit rigid nested inside dynamic may still trigger a profile diagnostic.

## Acceptance Criteria

Given a breathing profile, an untagged consumer fails ANIM-E003; tagging only
profile still fails. Tagging owner dynamic succeeds and deforms across seeks.
Given dynamic parent and rigid sibling/child, scope isolation holds in DFS/BFS.
Given indexed profile placement or static profile, existing behavior remains.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R032 | test/conformance/animation/modes.test.ts and test/conformance/animation/dynamic-profile-regression.test.ts — header grammar/errors |
| IR-R038 | same file — lowered roundtrip/invalid metadata |
| ANIM-R029 | same file — mode propagation/isolation and CPU routing |
| ANIM-R030 | same file — profile contracts/default/named/indexed cases |
| ANIM-R031 | same file and retained.test.ts — breathing sample/fixture continuity |

## Parity Notes

No legacy edits. Existing unannotated deformation sources need dynamic on the
owner. General rigid triangle retention remains a future change.

## Open Questions

None for this foundation; broad rigidity certification is deliberately separate.

## Changelog

- 2026-12-04 — Approved under ADR-0009 after self-review of authoring and animation
  checklists. Owner explicitly approved rigid default; bounded foundation and
  profile diagnostics specified before code. Independent review requested.


- 2026-12-04 — Independent review blockers resolved before implementation:
  documented raw-component variation predicate and effective consumer mode;
  companion language/IR/evaluator/API/animation/retained contracts amended.

- 2026-12-04 — Independent conformance review clarified lexical mode: RESET,
  POP and continuation transfer turtle values without replacing rule policy.
  All five segment consumers (LINETO/ALINETO/SLINETO/BLENDTO/AMOVETO) check
  default-profile ownership. Auxiliary track collection cannot force dynamic
  geometry routing. Regression tests cover reset and all consumer spellings.

- 2026-12-04 — Implemented: nine mode tests pass plus eight API geometry-reuse
  tests after explicit owner migration. Prior24retained animation tests also
  pass, including default/named breathing fixture exports. Parser/AST/IR,
  lexical mode routing, five consumer spellings and profile diagnostics exist;
  initial general-rigidity/GPU grouping scope remains explicitly deferred.

- 2026-12-04 — Verified after independent specification and conformance approval.
  Final full check1027pass/19prior optional skips,242passing files/7skipped;
  typecheck/lint/spec/trace/ESM/UMD/declarations pass.62specs436IDs430covered,
  six prior Draft gaps unchanged. New9mode tests and API migration8pass; existing
  retained24pass. Browser against final bundle passes on both WebGL2 and WebGPU:
  breathing topology1728triangles, changing positions at2s, identical STL at4s,
  playback/seek/capture preserved. Header errors now exactLANG-E009 after a mode;
  independent scope/consumer/auxiliary/error-code probes pass. Documentation is
  explicit about initial profile-only checking and unchanged GPU eligibility/
  palette. Logs /tmp/modes-verified-check.log, /tmp/modes-final-focused.log,
  /tmp/modes-web-build-verified.log, /tmp/modes-browser-verified.log and independent
  /tmp/modes-independent-focused.log. No legacy edits or native GPU claim.

- 2026-12-04 — SPEC0570 changes track sampling to unit SLERP. The conservative
  trackVaries predicate still compares stored key components, including signs;
  equivalent q/-q keys may count as varying for profile/group eligibility, while
  sampling remains valid and cannot collapse. No mode or palette changes.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: decouple regression witnesses from public gallery membership; preserve dynamic ownership, retained geometry, deterministic seek/export and native integration assertions on stable fixtures.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
