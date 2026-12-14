---
id: SPEC-0600
title: Nested Bone Animation Scenes
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0600 — Nested Bone Animation Scenes

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Four authored scenes demonstrate many nested rigid joints using the existing
animation grammar and scalable bone tables.

## Motivation

The owner requests three jointed animated scenes in webapp/public/samples/bones.
The 256-tile example demonstrates breadth; these examples demonstrate hierarchy.
The later humanoid addition demonstrates a detailed articulated character.

## Goals and Non-goals

Create a mechanical centipede, an articulated branching tree and a clockwork
aviary, plus a detailed humanoid robot. No engine, grammar, public API, inverse kinematics or skinning changes.

## Terminology

Moving binding: a distinct nonidentity bone used by geometry. Joint depth: number
of attached varying time-track occurrences on one geometry command's ancestry.

## Requirements

- **ANIM-R042** (MUST) The original nested-rig collection MUST contain these four scenes (the Bones folder may include separately specified additions):
  01-mechanical-centipede.mdg, 02-kinetic-canopy.mdg, 03-clockwork-aviary.mdg
  and 04-aurora-humanoid.mdg.
  Each MUST compile without diagnostics, use64..256 moving bindings on a backend
  advertising65536 slots, and have joint depth at least5. Each MUST use finite
  geometry below15000 triangles and an eight-second closed rotation/translation
  cycle with constant scales and attributes. Models MUST be distinct geometries.
- **ANIM-R043** (MUST) Each scene MUST retain one geometry upload through repeated
  fractional seeking and its closed cycle. Posed positions/normals MUST match
  reference evaluation under SPEC0580 tolerances at1.35 and3.2 seconds. Current
  pose binary STL MUST change during the cycle and restore exactly at0 and8;
  repeated seeks MUST produce identical poses and exports.
- **RND-R124** (MUST) All four samples MUST be registered in the wrapper selector
  and load via their sample URL. A folder README MUST explain each hierarchy,
  moving binding count and8-second playback. Both raster backends MUST show a
  visible framed model and a visibly changed fractional pose, support STL/PNG,
  and perform no extra vertex uploads during seek/play/capture. Browser checks
  MUST exercise the actual public files, including portrait and landscape views.

## Grammar and Interface

Existing .mdg rules, explicit attached keyframe tracks, repeat transforms,
VERTEX and capped profiles only. No new directives or engine interface changes.

## Semantics

Finite named levels bound the spine, branch tiers, wing chains and humanoid
spine/limb/digit chains. The humanoid must visibly include a head/visor, torso,
two arms with five articulated digits per hand, and two legs with articulated
feet/toes; beveled armor and a display plinth provide a finished presentation.
Its closed performance includes a wave, head/torso motion and finger curling. Separate
POSE_KEY helper calls author absolute keys, including identical first/last keys.
Authored camera/light rules frame the models; bones remain default rigid.
Joint counts exclude static identity0. Capture/export follows the sampled pose.

## IR Mapping

Existing scene/track IR and geometry bone indices; no version change.

## Errors and Edge Cases

Use existing diagnostics. No changes to eligibility, numeric guards, capacities
or CPU fallback. A fallback in any authored sample is a sample defect to fix.

## Acceptance Criteria

Given each public file and a65536-capacity recording backend, compiling and
seeking produces64..256 moving bindings, an ancestry with at least5 joint tracks,
finite bounded geometry, one upload and matching reference poses. At8 seconds,
pose/STL equals0 exactly. Given either raster backend in the webapp, each URL
selects the public file, animation changes the image, exports work and mesh upload
counts do not increase. Portrait/landscape previews keep the geometry visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R042 | ../webapp/test/conformance/animation/nested-scenes.test.ts — public files, counts, depth, bounds; humanoid executable joint tree identifies two palm roots, each with five three-joint digit chains, and two foot roots with three animated toes each |
| ANIM-R043 | same — fractional reference positions/normals, repeated seeks and exact loop STL; humanoid palm rises above its shoulder during the wave, head/torso/digit local tracks change at a fractional pose |
| RND-R124 | same — catalog/README; webapp/test/browser.test.mjs — real files, views, exports and uploads |

## Parity Notes

No legacy edits. New sample models use existing v2 semantics.

## Open Questions

None.

## Changelog

- 2026-12-04 — Drafted before authoring samples; owner requests three scenes.

- 2026-12-04 — Approved under ADR0009 after independent spec review (approve,
  no blockers) and self-review of authoring/animation/conformance checklists.
  Counts use distinct nonzero geometry indices; depth uses executable track
  ancestry. Existing numeric/eligibility guards remain unchanged.

- 2026-12-04 — Implemented all three authored hierarchies, catalog entries,
  folder README, tagged public-file conformance and real browser checks. Measured
  bindings/depth/triangles: centipede86/15/3780, canopy64/7/4684,
  aviary80/9/3068. No engine changes or guard relaxations.
- 2026-12-04 — Verified after independent conformance approval, visual review of
  all twelve captures and full npm run check exit0 (/tmp/nested-final-check.log):
  1,102 tests pass/20 optional skips,249 passing files/seven skipped; typecheck,
  lint, specs, traceability, ESM/UMD/declarations pass.67 specs/454 IDs/448 covered,
  six pre-existing Draft gaps unchanged. Wrapper build /tmp/nested-web-build.log
  and actual Chromium SwiftShader /tmp/nested-browser-final.log pass (three
  cases,zero skips,required WebGPU,both raster backends and window layouts).
  Browser checks cover public URLs, changed previews, exact loop STL, PNG,
  >5px silhouette border margins and zero extra vertex uploads through seek,
  play,resize and capture. Source/normal reference checks and all-vertex frustum
  tests pass. No native GPU/performance claim.

- 2026-12-04 — Drafted owner-requested additive humanoid amendment before sample
  changes. ANIM-R042/R043/RND-R124 extend to the fourth file with all prior
  checks intact; no engine or eligibility changes. Humanoid anatomy and
  presentation are explicit, with its precise measured joint count documented
  after construction. Independent amendment review requested.

- 2026-12-05 — Amendment review requested explicit anatomy/performance witnesses.
  Added executable joint-tree and isolated-component track-signature tests to
  identify hands/digit chains/feet and verify hand elevation and local head,
  torso and digit motion. Status is In review until amendment approval; earlier
  three-scene verification remains recorded above.

- 2026-12-05 — Humanoid amendment Approved under ADR0009 after independent
  re-review (approve, no remaining blockers) and self-review of authoring,
  animation, geometry and conformance checklists. Preserve all earlier sample
  requirements and their tests; this is an additive fourth rig.

- 2026-12-05 — Humanoid amendment Implemented: AURORA has80 moving bindings,
  depth14,3856 triangles and1546 emitted commands. Scoped mesh helpers preserve
  anatomical pivots; profile chamfers remain within supported sweep dimensions.
  Added executable hand/digit/toe structure and wave/head/torso/digit witnesses;
  retained/reference/loop/frustum checks apply to fourth scene. Independent
  conformance approval, focused2/2 pass and actual browser1/1 pass (zero skips,
  both raster backends/layouts plus peak greeting) with six inspected captures.
  First full run passed all1,104 tests/20 optional skips before process SIGTERM
  ahead of build; standalone core and wrapper builds pass. Complete bounded-
  worker check rerun pending /tmp/robot-final-check.log.

- 2026-12-05 — Humanoid amendment Verified. Complete npm run check exits0 with
  VITEST_MAX_THREADS/MAX_FORKS=4 and MIN_THREADS/MIN_FORKS=1:
  /tmp/robot-final-check.log,1,104 pass/20 optional skips,249 passing files/seven
  skipped; typecheck/lint/spec/trace and ESM/UMD/declarations pass. Existing test
  and coverage settings unchanged.67 specs/454 IDs/448 covered, six prior Draft
  gaps unchanged. Wrapper /tmp/robot-final-web-build.log and actual required-
  WebGPU browser /tmp/robot-browser.log pass. Independent conformance approval,
  /tmp/robot-independent.log two humanoid cases and six visually inspected
  previews (/tmp/robot-contact.png) confirm anatomy, loop and greeting.

- 2026-12-05 — Approved companion amendment for SPEC0780: this spec retains all original-four rig criteria but no longer exhausts the Bones folder. Its membership test checks the original four, while0780 asserts the complete expanded ten-scene set. No source/rig acceptance weakening.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
