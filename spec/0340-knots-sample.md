---
id: SPEC-0340
title: Knots Webapp Sample
status: Verified
owners: [core]
created: 2026-11-30
updated: 2026-12-14
---

# SPEC-0340 — Knots Webapp Sample

## Summary

Recreate the owner-selected legacy knots scene using existing v2 features.

## Motivation

Expose synchronized orientation tracks and additive tube extrusion in the webapp.

## Goals and Non-goals

One sample, its controls and ten presets. No corpus migration or
pixel-exact legacy parity claim; no repair of self-intersections or welded seam.

## Terminology

Frequency: total axis revolutions across a sampled track.

## Requirements

The historical RND-R094 sample contract is retired in SPEC-0840; see SPEC-0830.

- **EVAL-R025** (MUST) In geometry evaluation ALINETO MUST connect from the last
  emitted segment endpoint (or last MOVETO target, or incoming frame if neither)
  to that endpoint position plus the command's locally transformed target position.
  The endpoint retains target orientation/scale/color/weight. Local turtle frame
  advancement MUST remain the locally transformed target, not the accumulated
  position. Other segments update this last endpoint without changing their
  semantics. NEWLINE and RESET MUST clear the endpoint. Rule calls/iterator
  invocations and PUSH/POP MUST NOT reset it. Each evaluation MUST start empty;
  profile/light/track passes MUST retain their existing inert segment behavior.
  Accumulated geometry MUST remain on reference CPU execution for seek safety.

## Grammar and Interface

Existing rules, semantic params/presets and iterator syntax. No API changes.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Use five unique radial profile vertices and explicit CLOSE, no CAP (open ends).
The entire trajectory is present at time0; duration does not animate its growth.

## IR Mapping

Existing tracks, segments and single-loop profile only.

## Errors and Edge Cases

Zero radius or step size may produce empty/degenerate geometry by existing rules;
finite nonempty geometry is required only for defaults and bundled presets.

## Acceptance Criteria

Given knots.mdg is selected
When compiled with defaults or any of its ten presets
Then finite geometry is generated and the default scene is visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| EVAL-R025 | test/conformance/evaluator/additive-line.test.ts — accumulated endpoints, resets and iterator traversal |
| RND-R094 | ../modeler-playground/test/conformance/geometry/knots-sample.test.ts — default/presets/seek; modeler-playground/test/browser.test.mjs — selector, controls, preset and direct URL |

## Parity Notes

Legacy modeler/models/knots.mdg remains read-only. Replace @ declarations with
semantic params/presets, dotted preset names with underscores, repeated closing
profile point with CLOSE and radial normals. Replace legacy camera reference and
lighting and reduce uniform scene scale for current framing; H uses current hue semantics. Orientation-track/additive construction
and preset numbers retained. No exact geometry/image equivalence asserted.

## Open Questions

None for this delivery.

## Changelog

- 2026-11-30 — Approved under ADR-0009 after owner request and self-review against
  spec-authoring: concrete sample, controls, preset values, scope and witnesses.
  Independent review requested before implementation.

- 2026-11-30 — Resolved independent knots_review blocker with explicit preset
  table. Approval retained after self-review.

- 2026-11-30 — Approved necessary EVAL-R025 correction after native rendering
  exposed missing additive endpoint accumulation. CPU compilation alone had not
  proved legacy construction. No test/acceptance weakening; independent review
  requested on this explicit engine amendment.

- 2026-11-30 — Existing GEO-R020 scope fixture now uses ALINETO z2 after MOVETO
  z-1 so its segment remains nonzero under approved additive semantics; exact
  profile vertex-count assertions remain unchanged. Independent conformance
  approved; new EVAL-R025 tests cover endpoint arithmetic explicitly.

- 2026-11-30 — Implemented and Verified after independent knots_review approval.
  Full npm run check passes849 tests,16 optional skips,220 passing files, all
  builds. Focused4 tests prove EVAL-R025 continuity and every RND-R094 preset
  (exact tuples, geometry counts, finite arrays, distinct full SHA256 hashes),
  deterministic seek. Native Chrome158 NVIDIA/Pascal fallback=false passes
  selector/controls/preset/direct URL; corrected screenshot visually inspected.
  Evidence /tmp/knots-check.log, /tmp/knots-tests.log, /tmp/knots-browser.log,
  /tmp/knots-web-build.log and /tmp/knots-native.png. Legacy unchanged.

- 2026-12-03 — Path-only verification integration after the existing workspace
  sample-folder reorganization: The workspace now stores the knots sample under webapp/public/samples/legacy/knots.mdg. Its conformance fixture reader follows that location; parameter/preset/geometry assertions remain unchanged. No model or runtime URL behavior changed in this follow-up.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
