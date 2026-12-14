---
id: SPEC-0690
title: Compact Skirt Dancer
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
Add a compact dancing girl character with the owner's specified colors.

## Motivation
The owner requests a new attempt: pink skirt, orange trousers, yellow T-shirt,
purple hair with a tassel, and fewer vertices, taking inspiration from AURORA.

## Goals and Non-goals
A readable stylized girl and dance with efficient reusable profile geometry.
Preserve remaining samples; the owner-retired Human Dancer is not shipped.
No engine, API, renderer or legacy changes.
Photorealism, cloth simulation and runtime IK are outside scope.

## Terminology
World +Z is up and -Y is front. Tassel means a tied purple ponytail ending in
separated strands. Vertex count means emitted non-indexed positions.length / 4,
not source VERTEX tokens. The comparison is the immutable six-pose witness in
webapp/test/fixtures/reference/human-dancer-vertices.json, captured from the last
shipped human-dancer.mdg at commit68932234218119d894afe64be22d81db44d30312.
It records original source SHA256 and actual emitted vertex counts, never counts
inferred from source tokens or regenerated from the compact skirt model.

## Requirements
- **GEO-R067** (MUST) `skirt-dancer.mdg` MUST visibly depict a girl wearing a pink skirt over orange trousers and a yellow short-sleeved T-shirt, with purple hair and a tied tassel, readable eyes/mouth and two hands with five distinct digits. Native front/oblique pose review MUST confirm colors, outfit and connected anatomy.
- **GEO-R068** (MUST) The complete new sample MUST emit at most 6000 vertices and at most 40 percent of the captured human dancer baseline's vertices at each of 0, .5, 2, 4, 6 and 8 seconds, with finite positions/normals/colors. It MUST use reusable low-sided profile meshes for torso and limbs, with child joint pivots isolated from mesh pen motion, following AURORA's construction pattern.
- **GEO-R069** (MUST) The girl MUST perform an eight-second closed dance with independent torso/head, arm/leg and tassel motion. Repeated samples MUST match exactly, endpoint world vertices MUST match within 1e-6m, and intermediate poses MUST differ. Both actual shoe soles MUST remain within .005m of z=0 at quarter-second keys. Native sampled/playback review MUST show readable dance motion without obvious limb separation or skirt/leg penetration through the front of the skirt.
- **RND-R146** (MUST) The webapp MUST register `skirt-dancer.mdg` for selector/direct URL loading and searchable Gallery activation as `Skirt Dancer`, with a rendered thumbnail and source-matching provenance.

## Grammar and Interface
Existing .mdg profiles, extrusion, limited bevels, triangle joint markers and
absolute helper FRAME key tracks; existing manifests. Source is a standalone
editable DSL sample, with no imported model dependency or external resources.

## Semantics
Capped six/eight-sided limb sections replace dense elliptical triangle lofts.
Skirt uses a flared low-sided profile. Hair cap and separately hinged ponytail
and strands share the head hierarchy. Orange trousers remain visible below the
hem. A torso sway and front-facing arm groove accompany planted leg bends;
keys use offline two-bone solutions with the existing sampler.
AURORA remains unchanged. Human Dancer has been retired by the owner; its
historical six-pose vertex counts remain the unchanged comparison baseline. Existing dynamic/reference
evaluation may be selected to keep complete profile geometry submitted during seeks.

## IR Mapping
Existing profile extrusion and rigid animation groups; no new IR nodes.

## Errors and Edge Cases
Existing compiler diagnostics and seek clamping apply. No new clock or randomness.
Clothing and hair motion are rigid approximations; quarter-key planting does not
promise exact contact throughout interpolated frames.

## Acceptance Criteria
Given the skirt source and captured historical baseline, when evaluated at the six comparison times, then the
new source meets the finite geometry, absolute and relative vertex limits.
Given the new sample, when sampled across the dance, then endpoint/repeated
geometry matches and isolated tassel/limb tracks produce motion.
Given Gallery, when searching skirt dancer and opening its card, then its actual
image loads, source compiles and eight-second playback advances. Visual review
confirms all requested colors and tassel visibility at multiple poses.

## Test Plan
| Requirement | Evidence |
| --- | --- |
| GEO-R067 | `../webapp/test/conformance/geometry/skirt-dancer.test.ts` — tagged anatomy/palette checks; native visual review |
| GEO-R068 | same test — actual vertex counts versus the immutable human witness at six poses and finite buffers; profile construction inspection |
| GEO-R069 | same test — repeated/closed geometry, isolated tracks, actual sole bounds at all quarter keys; native playback/poses |
| RND-R146 | same test — catalog/registration/manifest/PNG/hash; native URL/gallery activation |

## Parity Notes
New authored model. AURORA is a construction reference, not a legacy parity target.

## Open Questions
None. Interpret hair tassel as a tied purple ponytail with separated ends.

## Changelog
- 2026-12-05 — Drafted for the owner request; independent spec review requested.
- 2026-12-05 — Approved under ADR0009 after author checklist self-review and independent skirt_review approval. Explicit emitted-vertex budgets, unchanged comparison fixture and isolated tassel/sole tests make the requested reduction and dance observable.
- 2026-12-05 — Approved clarification under ADR0009 after first native pose review: allow existing dynamic/reference evaluation for complete geometry submissions during seeks. Vertex budgets, anatomy and motion acceptance are unchanged.
- 2026-12-05 — Implemented: compact editable profile source, outfit/hair/tassel anatomy, dance and planted keys, catalog/manifest/rendered thumbnail. Actual3468vertices vs29688human at every comparison pose (88.3185percent reduction). Native direct/seek/playback, orbit/oblique capture and gallery activation pass. Final full suite underway on frozen source/provenance.
- 2026-12-05 — Verified: full npm run check exits0,1145pass/27existing optional skips,258passing files/eight skipped; static/spec/trace and ESM/UMD/types builds pass. Trace491IDs/485covered with six pre-existing Draft gaps. Independent final conformance PASS,5/5 focused; native front/oblique dance, gallery and playback checks pass. Counts3468vs29688 (88.3185percent fewer). Evidence /tmp/skirt-core-check-final.log, /tmp/skirt-browser-final.log, /tmp/skirt-independent-final.log and /tmp/skirt-dancer-*.png.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-09 — Proposed owner-retirement amendment before test changes: replace the now-deleted public comparator with immutable actual emitted vertex counts captured from its last shipped git object, including source commit/SHA and six times. Preserve every active anatomy, finite buffer, 6000-vertex, 40percent comparison, closed motion and planted-foot assertion. Do not retain or restore the retired public model.

- 2026-12-09 — Retirement amendment approved under ADR-0009 after explicit owner instruction, independent spec review and authoring self-review. Stable retired IDs/ownership remain; no active Skirt Dancer thresholds, geometry assertions, animation or native gates change. Independent review confirmed the historical source SHA; six captured counts are29688 at0,.5,2,4,6,8.

- 2026-12-09 — Retirement reconciliation Verified after independent conformance PASS, focused gallery/Skirt regressions and full playground check191pass17existingoptional skips plus four tracer-adapter cases. Gallery ships126valid entries and excludes Human Dancer; all Skirt assertions and historical29688-vertex comparator limits remain. Full library gate passes and combined traceability covers532active of541IDs with nineSuperseded exemptions.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
