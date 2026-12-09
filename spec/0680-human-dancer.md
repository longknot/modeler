---
id: SPEC-0680
title: Human Dancer Scene
status: Superseded
owners: [core]
created: 2026-12-05
updated: 2026-12-09
---

## Summary
Superseded by the owner's 2026-12-09 gallery retirement decision recorded in
SPEC-0660. Human Dancer is no longer shipped, selectable, generated or required
as a public sample. The original requirements below are historical; their stable
IDs remain, exempt from active coverage. SPEC-0690 retains its original skirt
comparison thresholds against an immutable captured vertex-count baseline.

Historical scope: add a fairly realistic, clothed adult human performing a relaxed dance.

## Motivation
Owner requests a human model able to dance, following the Christmas character.

## Goals and Non-goals
Natural adult proportions, shaped anatomical surfaces and a coordinated dance.
Procedural approximation, not photorealism or motion capture. No engine/API changes.

## Terminology
World +Z is up, -Y faces the audience. Nominal adult height is approximately 1.8m.

## Requirements
- **GEO-R065** (MUST) `human-dancer.mdg` MUST render a clothed adult with shaped torso, pelvis, neck, head, facial eyes/nose/mouth/ears/hair, paired upper/lower limbs, shoes, and hands with five distinct digits. Geometry MUST be finite, nonempty and bounded below 100000 triangles; authored camera visual review MUST confirm human proportions and readable anatomy.
- **GEO-R066** (MUST) The model MUST perform a closed eight-second dance with body weight shifts and independently articulated spine/head, shoulders/elbows/wrists and hips/knees/ankles. Repeated sampling MUST be deterministic, endpoint world vertices MUST match within 1e-6m and intermediate poses MUST differ. Authored leg targets MUST maintain shoe bottoms within .005m of the floor at each quarter-second key; visual review MUST check quarter-cycle poses for obvious limb separation and ground penetration. Between-key interpolation is an approximation, not an IK solver.
- **RND-R145** (MUST) The webapp MUST register `human-dancer.mdg` for selector/direct URL loading and searchable Gallery activation under `Human Dancer`, including an actual rendered thumbnail.

## Grammar and Interface
Existing DSL, keyframe tracks and manifest format. A deterministic authoring script
may generate explicit surface triangles and pose keys; the browser loads plain DSL.

## Semantics
Skin, dark hair, teal shirt, dark trousers and sneakers distinguish anatomy.
Smooth shaded elliptical cross sections form body surfaces. Skeleton child pivots
remain independent of mesh drawing. Quarter-second keys close at eight seconds.
Leg targets use offline two-bone solutions for planted feet; core sampling unchanged.
Existing timeline clamps seeks; no custom clock or randomness.
The scene may opt into the existing dynamic/reference evaluation path to preserve
complete surface submissions when sampling this dense explicit triangle mesh.

## IR Mapping
Existing non-indexed VERTEX geometry and rigid animation groups.

The floor is the mathematical z=0 plane; no visible platform is required.

## Errors and Edge Cases
Existing compiler diagnostics apply. No external resources or new error codes.

## Acceptance Criteria
Given source, when compiled/sampled at 0/2/4/6/8 seconds, then finite bounded
geometry and visibly different dance poses result, with matching endpoints.
Given Gallery, when searching human dancer and opening the card, then its thumbnail
loads, scene compiles and eight-second playback advances. Visual review checks the
face, proportion, fingers, planted shoes and connected joints.

## Test Plan
| Requirement | Evidence |
| --- | --- |
| GEO-R065 | `../webapp/test/conformance/geometry/human-dancer.test.ts` — tagged finite geometry/anatomy; native screenshots |
| GEO-R066 | same file — deterministic closed motion, limb-isolation and generated foot-target checks; native seek/playback |
| RND-R145 | same file — registration, catalog, manifest and PNG; native search/activation |

## Parity Notes
New authored sample; no legacy comparison.

## Open Questions
None. A clothed adult with a relaxed groove is the initial interpretation.

## Changelog
- 2026-12-05 — Drafted; independent spec review requested before implementation.
- 2026-12-05 — Approved under ADR0009 after author checklist self-review and independent dancer_review approval. Tests will check actual transformed shoe vertices and isolate joint tracks, as recommended by review. Existing deterministic geometry/track contracts bound the scope.
- 2026-12-05 — Approved amendment under ADR0009: permit existing dynamic/reference evaluation for this mesh sample after native pose captures exposed incomplete retained surface submissions. No engine behavior change or weaker geometry/visual criteria.
- 2026-12-05 — Approved clarification under ADR0009: use the z=0 reference plane without an optional platform. Independent diagnostics show stationary platform data remains identical through API submission, while native capture intermittently omits it; renderer diagnosis is outside this sample task. Shoe-ground acceptance remains unchanged.
- 2026-12-05 — Implemented: deterministic authoring script/explicit mesh, joint hierarchy and quarter-second IK keys, metadata/registration and rendered thumbnail. Native final direct-load/seek/playback and gallery activation pass. Final full suite underway after fixing stale provenance from an earlier in-progress source revision.
- 2026-12-05 — Verified: final full npm run check exits0,1140pass/27existing optional skips,257passing files/eight skipped; static/spec/trace and ESM/UMD/types builds pass. Trace487IDs/481covered, six pre-existing Draft gaps. Independent conformance PASS; final native browser gallery/direct-load/seek/playback and visual review pass. Evidence /tmp/dancer-core-check-final.log, /tmp/dancer-browser-final.log and /tmp/human-dancer-*.png.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-09 — Owner explicitly requested complete removal after deleting public source/manifest in playground commit7e52ccd. Superseded by SPEC0660 retirement scope; remove only this sample's selector/catalog/provenance, authoring generator and four dedicated tests. Preserve stable IDs and historical requirements, ownership records and active skirt anatomy/motion/absolute and relative vertex limits.

- 2026-12-09 — Retirement amendment approved under ADR-0009 after explicit owner instruction, independent spec review and authoring self-review. Stable retired IDs/ownership remain; no active Skirt Dancer thresholds, geometry assertions, animation or native gates change. Independent review confirmed the historical source SHA; six captured counts are29688 at0,.5,2,4,6,8.

- 2026-12-09 — Retirement verified: no public files, selector/catalog/provenance or authoring-generator entry remains. Dedicated historical tests removed under the approved scope; ownership and all three stable IDs retained as Superseded. Active gallery and Skirt assertions, full checks and both production mount smoke tests pass.
