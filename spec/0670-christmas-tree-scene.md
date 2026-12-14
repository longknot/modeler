---
id: SPEC-0670
title: Happy Christmas Tree Scene
status: Superseded
owners: [core]
created: 2026-12-05
updated: 2026-12-14
---

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.
Add a cheerful animated Christmas tree sample to the webapp.

## Motivation
The owner requests a happy Christmas tree with arms, hands, eyes and mouth.

## Goals and Non-goals
A readable decorated character and closed greeting animation using existing DSL.
No engine, public API, renderer or legacy changes.

## Terminology
Front is world -Y; world +Z is up. A loop closes when samples at 0 and 8 seconds match.

## Requirements
- **GEO-R063** (MUST) `christmas-tree.mdg` MUST compile into finite, nonempty geometry with three green foliage tiers, trunk, gold star, red/gold ornaments, two white eyes with dark pupils, an upturned mouth, two arms and two hands with individually separated digits, readable from the authored camera.
- **GEO-R064** (MUST) The scene MUST provide an eight-second animation with visible body sway and a waving hand, identical geometry at repeated seeks to the same time and matching endpoint poses (world vertex tolerance 1e-6), using existing keyframe tracks.
- **RND-R144** (MUST) The webapp MUST register `christmas-tree.mdg` for selector and direct URL loading and include a searchable gallery manifest titled `Happy Christmas Tree` with an actual rendered thumbnail.

## Grammar and Interface
Existing `.mdg` grammar and scene-manifest schema; no extensions.

## Semantics
Finite named anatomy, fixed camera and lights. Absolute pose helper calls isolate
keyframes from accumulation. All motion keys return to the initial pose at eight seconds.
The sample does not replace the default document. Playback uses existing controls.

## IR Mapping
Existing profile extrusion, triangle vertices and rigid animation groups.

## Errors and Edge Cases
Existing compiler diagnostics apply. No external font or environment dependencies.

## Acceptance Criteria
Given the sample, when compiled and sampled at 0, 2, 4 and 8 seconds, then geometry
is finite, intermediate poses differ, repeated samples agree and endpoints match.
Given Gallery, when searching Christmas, then the named card and thumbnail appear;
opening it compiles the scene and enables eight-second playback.
Visual review confirms separated digits, readable eyes/smile and visible waving.

## Test Plan
| Requirement | Evidence |
| --- | --- |
| GEO-R063 | `../webapp/test/conformance/geometry/christmas-tree.test.ts` — tagged finite geometry and anatomy checks; browser visual review |
| GEO-R064 | same test — tagged deterministic seek, intermediate motion and endpoint equality checks; browser playback |
| RND-R144 | same test — tagged registration/catalog/metadata/PNG checks; browser direct URL and gallery activation |

## Parity Notes
New authored scene; no legacy parity target.

## Open Questions
None. Green layered foliage, white gloves and a gold star are chosen for readability.

## Changelog
- 2026-12-05 — Drafted for the owner request; submitted for independent review.
- 2026-12-05 — Approved under ADR-0009 after author checklist self-review and independent spec_review approval. Existing DSL keeps scope bounded; finite anatomy, sampled motion and gallery artifacts provide testable evidence. Endpoint comparisons allow 1e-6 numerical tolerance.
- 2026-12-05 — Implemented: authored scene, selector/catalog registration, rendered gallery thumbnail and three tagged tests. Independent conformance review passes; native start/wave inspection confirms requested anatomy and solid foliage.
- 2026-12-05 — Verified: full npm run check exits 0 (1136 pass, 27 existing optional skips; 256 files pass/eight skipped), 484 IDs/478 covered with six pre-existing Draft gaps; wrapper production build passes. Native Chrome158 NVIDIA/Pascal browser confirms direct loading, seek/playback, searchable gallery thumbnail and card activation. Evidence /tmp/christmas-{core-check,browser-final,web-build-final}.log and /tmp/christmas-tree-{start,wave}.png.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
