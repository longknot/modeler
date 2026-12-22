---
id: SPEC-0330
title: Two Rail Profile Deformation
status: Verified
owners: [core]
created: 2026-11-30
updated: 2026-12-22
---

# SPEC-0330 — Two Rail Profile Deformation

## Summary

Explicit planar two-rail deformation of closed profiles before extrusion.

## Motivation

Bend complete glyph outlines and their counters between authored guides.

## Goals and Non-goals

Support GLYPHS and authored contours, piecewise linear rails and existing caps.
No 3D rails, automatic text shaping, implicit UV attributes, nested warps or Boolean repair.

## Terminology

Rail: open sequence of VERTEX and sampled BEZIERTO points with strictly increasing weight.x (u), spanning 0 to1.
UV rectangle: source XY bounds mapped to dimensionless u,v.

## Requirements

- **LANG-R026** (MUST) RAILWARP(lower,upper) MUST accept two case-sensitive rule
  identifiers and a required shape body. UVRECT(x0,y0,x1,y1) MUST accept four finite
  signed number literals, x1>x0 and y1>y0, and no body. Built-ins are case-insensitive;
  exact custom rules shadow them as with GLYPHS. Malformed syntax MUST return
  LANG-E009 or LANG-E014.
- **IR-R036** (MUST) AST/lowering/IR MUST preserve optional rails:{lower,upper} and
  uvrect:[x0,y0,x1,y1] metadata. Document validation MUST require these only on the
  matching unshadowed built-ins, require valid bodies/argument shapes, and reject
  nonfinite values as IR-E003, other invalid structures as IR-E002.
- **EVAL-R024** (MUST) RAILWARP and UVRECT MUST be inert outside profile passes. In profile
  passes it MUST collect both rails and body separately from identity frames and
  isolated frame stacks, using the current pass RNG and shared evaluation limits,
  depth-first even in BFS. Rails MUST be open bare VERTEX sequences
  including sampled BEZIERTO points under SPEC-1010 (no
  contours/glyphs/CAP/warp/UVRECT). Body MUST contain exactly one UVRECT before any
  source emission, including VERTEX, BEZIERTO and empty GLYPHS; it MAY call helper rules. Nonempty body geometry MUST contain closed
  contours or GLYPHS; bare closed VERTEX profiles are also accepted. CAP inside,
  nested warps, mixed bare/compound geometry and UVRECT outside warp body MUST
  fail GEO-E005. Collected output MUST join the enclosing compound profile, with
  CAP requested outside the warp. Enclosing transforms and additive color/weights
  MUST apply once to the output; source attributes MUST be retained. Empty glyph
  output MUST remain valid and emit no geometry. Unknown rail rules MUST return
  EVAL-E009. Existing u/v transforms MUST retain additive attribute semantics.
- **GEO-R030** (MUST) Rails MUST be finite XY polylines (z tolerance1e-9), with
  at least two points and strictly increasing u from0 to1. Interpolate each rail
  linearly by authored u, independent of vertex count. Source XY MUST map by
  u=(x-x0)/(x1-x0), v=(y-y0)/(y1-y0), then P=(1-v)A(u)+vB(u).
  u outside[0,1] (tolerance1e-9) MUST fail GEO-E005; v MAY extrapolate for descenders.
  Edges MUST split at every rail u knot and at global u=k/128 knots for integer k from0 through128. Interpolated attributes MUST follow the source edge. Source/output MUST
  satisfy existing simple closed compound topology and8192-point limits. Collapsed,
  folded or nonplanar mappings MUST fail GEO-E005, using consistent-sign Jacobians of magnitude greater than1e-10
  at both ends of every common rail interval (one-sided derivatives at knots)
  and at the minimum/maximum v of all source vertices and final compound validation. Output normals
  MUST be regenerated from normalized boundaries, outer CCW/holes CW, then transformed
  by the enclosing frame with the sign of its scale applied to normals. Zero
  enclosing scale MUST fail GEO-E005 for nonempty output. Results MUST repeat under seek.
The historical RND-R093 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

```ebnf
railwarp = "RAILWARP", "(", identifier, ",", identifier, ")", shape ;
uvrect = "UVRECT", "(", number, ",", number, ",", number, ",", number, ")" ;
```

No new public functions; CommandInvocation gains optional rails/uvrect metadata.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

Rails are guides, not rendered geometry. Collect LOWER, UPPER, then body.
Rail helpers, repeats, transforms, FRAME and PUSH/POP are allowed; only emitted
geometry must be bare VERTEX or BEZIERTO samples. Empty sources still validate rails and UVRECT but
skip Jacobian/output topology checks. All edge point attributes interpolate linearly. u values are existing additive attributes;
VERTEX bodies isolate their transforms as before. UVRECT maps positions, not stored
u/v attributes. Rectangle bounds are in the body's identity coordinate system.
Subdivision is a deterministic polygonal approximation, not an exact curve fit.
Rail direction must agree; loops require an authored seam outside all glyphs.

## IR Mapping

Existing profile contours and irVersion remain unchanged after evaluation.

## Errors and Edge Cases

Geometry/scope failures are diagnostic values GEO-E005; limits retain existing codes.
The initial version requires planar guides and output; topology repair is excluded.

## Acceptance Criteria

Given a square with a counter and two widening rails
When warped and capped
Then counter remains hollow and output follows the bilinear map.

Given crossed rails or a UV rectangle with zero width
When compiled
Then a diagnostic value is returned.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R026 | two-rail.test.ts — syntax and shadowing |
| IR-R036 | two-rail.test.ts — roundtrip and malformed metadata |
| EVAL-R024 | two-rail.test.ts — scopes, isolation, BFS, limits and errors |
| GEO-R030 | two-rail.test.ts — mapping, holes, normals and invalid geometry |
| RND-R093 | two-rail.test.ts — real font sample and seek; wrapper native smoke |

Tests live under test/conformance/geometry unless stated otherwise.

## Parity Notes

Additive feature; legacy remains read-only. No existing attribute semantics change.

## Open Questions

None for initial planar delivery. 3D rails and additional coordinate modes deferred.

## Changelog

- 2026-12-22 — Accept SPEC-1010 sampled points for rail and body collection. All existing u and topology checks apply.

- 2026-11-30 — Approved under ADR-0009 following owner instruction and self-review
  against spec-authoring: explicit scopes, units, subdivision, interpolation,
  limits, errors and compatibility. Independent review requested before coding.

- 2026-11-30 — Resolved independent rail_review blockers: source ordering, global
  subdivision knots, Jacobian tolerance/extents, empty sources, authoring and RNG
  order clarified. Approval retained after self-review.

- 2026-11-30 — Conformance review clarified nonprofile UVRECT inertness and
  empty bodies; corrected negative enclosing scale normal semantics explicitly.

- 2026-11-30 — Implemented and Verified after independent rail_review conformance
  approval. Full npm run check passes (844 tests,16 optional skips); additional
  seeded/attribute regression brings the focused suite to10 passing tagged tests.
  Wrapper typecheck/build and native Chrome158 NVIDIA/Pascal fallback=false sample
  selector/direct URL witness pass. Screenshot visually inspected: curved solid
  MODEL with open counters and end caps. Spec lint/traceability pass after final
  documentation updates (362 requirements,356 covered; remaining6 pre-existing
  Draft requirements). Evidence: /tmp/rail-check.log, /tmp/rail-tests.log,
  /tmp/rail-web-build.log, /tmp/rail-browser.log, /tmp/two-rail-text-native.png.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.
