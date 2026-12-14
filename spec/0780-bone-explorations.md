---
id: SPEC-0780
title: Bone Animation Explorations
status: Superseded
owners: [core]
created: 2026-12-05
updated: 2026-12-14
---

# SPEC-0780 — Bone Animation Explorations

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Six additional standalone animated scenes in webapp/public/samples/bones explore distinct rigid-joint compositions.

## Motivation

Owner requests six more Bones scenes and different ideas, extending the existing four.

## Goals and Non-goals

Orrery, manta ray, blooming lotus, robotic gripper, concertina instrument and pendulum mobile. Reusable geometric motifs and finite named hierarchies. No engine/API/skin/IK changes, physical simulation or new asset dependencies.

## Terminology

Moving bindings exclude identity0. Joint depth counts varying track ancestors. Retained playback reuses bind geometry and uploads only pose matrices.

## Requirements

- **ANIM-R044** (MUST) Sources05-orbital-orrery,06-clockwork-manta,07-mechanical-lotus,08-robotic-gripper,09-concertina and10-pendulum-mobile MUST compile deterministically with finite geometry below20000 triangles and4..128 moving bindings, maximum varying ancestry at least2, and closed8-second loops with constant track scales/colors/weights. Original four sources remain unchanged.
- **ANIM-R045** (MUST) Each new scene MUST retain one geometry upload through repeated fractional seeks; posed positions/normals MUST match reference evaluation at1.35 and3.2 seconds using SPEC0580 tolerances. STL MUST differ from start at1.35, repeat identically when reseeked and return byte-exact to start at0/8. Visual review of start and a fractional pose MUST confirm distinguishable geometry motion, readable subject and unclipped framing.
- **RND-R173** (MUST) The six scenes MUST extend the existing Bones category to ten registered samples, each with a titled/described/tagged manifest, current rendered192px thumbnail/provenance, and documented hierarchy. Native checks MUST open all six and show changed fractional renders on both raster backends, with PNG/STL exports exercised for at least one new scene per backend.

## Grammar and Interface

Existing .mdg attached tracks, repeat transforms, profiles and explicit triangle geometry. No public API or IR additions. New sources <=160 lines; repeated structural motifs use named helpers/repeats.

## Semantics

Each track uses five absolute isolated FRAME poses at fps.5 (0,2,4,6,8), equal endpoints. Scales and appearance are static. Native loop geometry is artistic mechanism motion, not a physical constraint solver. Cameras/lights authored and static. No recursive random branching.

## IR Mapping

Existing retained rigid groups and uint16 bones. Backend advertises65536 capacity for tests; moving bindings stay within128. Static identity and animated ancestors coexist.

## Errors and Edge Cases

Compile diagnostics, fallback/reupload, over-budget geometry, mismatched poses, stale provenance or obscured/clipped subjects block verification. Existing diagnostics unchanged.

## Acceptance Criteria

Given each public source, compile and fractional seek preserve bind buffers/upload count and match reference output. Given0/8, STL matches byte-exact. Given native start/fractional screenshots on both raster backends, subject and changing articulated parts are visible. Given gallery, ten Bones entries comprise the original four plus the new six.

## Test Plan

ANIM-R044/045: ../webapp/test/conformance/animation/bone-explorations.test.ts tests actual files, bounded geometry/bindings/track depth/static attributes, reference poses, one upload, repeat/loop STL.
RND-R173: same catalog/README/manifest checks, existing gallery/provenance suite; webapp/test/browser.test.mjs native six-scene raster/seek/exports. Independent visual and conformance reviews, full check and wrapper build precede Verified.

## Parity Notes

No legacy edits. SPEC0600 covers its original four scenes rather than exhausting the folder; this extension adds six without altering their rig requirements.

## Open Questions

None.

## Changelog

- 2026-12-05 — Proposed owner-requested six varied retained bone animations, reuse, visual/motion and gallery acceptance.

- 2026-12-05 — Approved under ADR0009 after independent spec review and authoring self-review; inclusive128limit clarified. Original-four folder contract and full-ten acceptance tests are coordinated before new rig implementation.

- 2026-12-05 — Implemented six DRY standalone rigs and ten-scene membership, metadata/native previews. Explicit outward radial sweep normals preserve retained admission, including manta fin root edges. Reference/fractional/repeated seek/loop tests pass individually for all rigs; final full/native checks follow. Original four sources unchanged.

- 2026-12-05 — Verified after independent conformance PASS: full check exit0,1202passed33optional skips,269filespass9skip; native6/6pass0skip across both rasters including start/fractional portrait/landscape, STL/PNG and invariant upload counts. All six visual reviews accepted.85specs532IDs526covered, six preexisting approved-spec gaps unchanged. Final wrapper and library builds green;17public files exactly match.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
