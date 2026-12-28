---
id: SPEC-0300
title: Compound Line Profiles
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-28
---

# SPEC-0300 — Compound Line Profiles

## Summary

SPEC-1190 uses separate polygon groups for generated Boolean profiles so point contacts can be swept. Authored contours retain strict validation.

SPEC-0440 extends BEVEL support to capped compound contours, including concave glyph boundaries, holes and islands; the other straight-sweep restrictions remain.

SPEC-0430 extends this contract with optional BEVEL metadata and convex profile bevels. Zero-length beveled segments reject GEO-E005 rather than being skipped; SPEC-0440 adds topology-preserving compound bevel support.

Extend named line profiles with explicit contour blocks. Font resource binding
and GLYPHS are a subsequent delivery using this representation.

## Motivation

Single loops cannot express hollow sections or disconnected glyph components.
The font spike demonstrated shared walls, attributes and compound caps.

## Goals and Non-goals

Support authored compound profiles with existing LINETO/ALINETO selection.
Font parsing/resources, GLYPHS, bevels, topology changes and self-collision
solving are outside this first delivery. Existing profiles keep exact behavior
except for eligible single-loop cap layouts under SPEC-0125 GEO-R115.

## Terminology

A contour is one point sequence. A compound profile contains separate contours
and a profile-wide cap request. A boundary separates zero and nonzero winding.

## Requirements

- **LANG-R024** (MUST) CONTOUR MUST parse as a case-insensitive built-in command
  with a shape body; missing body MUST fail LANG-E009 unless an exact rule shadows the built-in. Ordinary exact rule names
  continue to shadow built-ins. Profile selectors remain exclusive to LINETO/ALINETO.
- **EVAL-R022** (MUST) In profile evaluation CONTOUR MUST evaluate its body in
  isolated cloned frame and PUSH/POP state, collecting VERTEX and CLOSE into one
  contour. Helper rules MUST complete depth-first inside each block even in BFS
  mode, using the existing pass RNG and limits. Nested contours, mixing bare
  VERTEX/CLOSE with contour blocks, and CAP inside a block MUST fail GEO-E005.
  Outside profile passes CONTOUR and its body MUST be inert. Empty contours are
  allowed without caps; capped contours require at least three points and CLOSE.
- **IR-R034** (MUST) LineProfile MUST optionally expose contours as an array of
  {points, closed}; when present points MUST be empty and closed MUST be false.
  cap remains profile-wide. Validation MUST reject malformed structure as IR-E002
  and nonfinite tuples as IR-E003. Legacy shape MUST remain valid unchanged.
- **GEO-R027** (MUST) Compound profiles MUST connect corresponding points of each
  contour independently using existing endpoint attribute/material/bone semantics.
  Open contours MUST remain independent polylines when uncapped. Closed contours
  MUST be simple XY loops with z=0 within 1e-9, at most 8192 total points; touching,
  crossing, degenerate loops or mixed open/closed contours MUST fail GEO-E005.
  Closed compounds use nonzero fill: internal boundaries with nonzero winding
  on both sides MUST emit no wall. Active boundaries MUST orient outer CCW/holes CW,
  preserving point attributes. Normals remain authored as for existing profiles.
- **GEO-R028** (MUST) CAP on compound profiles MUST triangulate the complete filled
  region deterministically, retaining holes and islands, and emit caps only at
  existing eligible path endpoints. All contours MUST be closed with at least
  three points; errors MUST be GEO-E005. Single-loop caps MUST follow
  SPEC-0125 GEO-R017 and GEO-R115. Mixed-profile path suppression and
  zero-length segment behavior MUST remain unchanged.

## Grammar and Interface

```ebnf
contour_command = "CONTOUR", shape ;
```

```ts
interface LineProfileContour {
  readonly points: readonly LineProfilePoint[];
  readonly closed: boolean;
}
// LineProfile gains contours?: readonly LineProfileContour[]
```

## Semantics

When contours is present, this specification overrides SPEC-0125 single-loop
points/CLOSE/CAP assumptions; all legacy profiles retain SPEC-0125 behavior.

Contours share the profile-pass random stream but frame/stack changes cannot
escape a contour. CLOSE applies to the current contour. CAP outside all contour
blocks requests compound caps. Uncapped all-open profiles need not be planar.
Closed contours are classified using nonzero winding, independent of input order.
Compound caps use Earcut. Single-loop profiles follow SPEC-0125 GEO-R115.
Compound frame reflection/self-intersection is not repaired automatically.

## IR Mapping

CommandInvocation CONTOUR retains a Shape body through lowering. Evaluated
LineProfile adds contours without changing the irVersion or old profile shape.
Public API documentation must describe the additive field.

## Errors and Edge Cases

GEO-E005 covers invalid compound geometry or profile scope. Existing iteration,
depth and frontier limits remain effective within contour blocks. Empty compound
arrays emit no geometry without CAP; CAP with no contours fails GEO-E005.

## Acceptance Criteria

```gherkin
Given a profile with outer square and oppositely wound inner square
When two LINETO segments select it with CAP
Then walls remain separate and only two hollow end caps are emitted

Given disconnected closed contours
When swept
Then each component has its own walls and filled endpoints

Given a pre-existing single-loop profile
When evaluated and built
Then its buffers remain unchanged except for cap layout under GEO-R115

Given nested CONTOUR or bare vertices mixed with CONTOUR
When evaluated
Then GEO-E005 is returned
```

## Test Plan

All cases live in test/conformance/geometry/compound-profiles.test.ts.

| Requirement | Test title |
| --- | --- |
| LANG-R024 | [LANG-R024] parses contour blocks and rejects missing bodies |
| EVAL-R022 | [EVAL-R022] isolates contours and rejects ambiguous scopes |
| IR-R034 | [IR-R034] validates compound profile shape and tuples |
| GEO-R027 | [GEO-R027] connects independent contours and rejects invalid loops |
| GEO-R028 | [GEO-R028] preserves hollow caps and disconnected components |

## Parity Notes

New additive syntax; no legacy corpus migration. SPEC-0125
GEO-R115 permits different interior diagonals on eligible single loops.

## Open Questions

None for this delivery. Font resources and GLYPHS follow separately.

## Changelog

- 2026-12-28 — Verified the single-loop amendment after independent conformance review and npm run check (1,400 passed, 21 skipped). The flush bore retained identical exact volume with both layouts.

- 2026-12-28 — Implemented GEO-R115 with tagged tests for layout, endpoint winding, attribute compatibility and fallback.

- 2026-12-28 — Approved under ADR-0009 after self-review and independent earcut_spec review. Avoid conflicting compatibility guarantees by delegating single-loop cap layout to SPEC-0125 GEO-R115. Compound caps are unchanged.

- 2026-12-27 — SPEC-1190 uses separate polygon groups for generated Boolean profiles so point contacts can be swept. Authored contours retain strict validation.

- 2026-11-29 — Drafted compound contour foundation from the verified spike.

- 2026-11-29 — Approved under ADR-0009 after independent contour_spec_review
  and self-review: scoped collection, compatibility, limits and failures are
  explicit and testable. Font integration remains the next delivery.

- 2026-11-29 — Corrected initial IR ID allocation collision with SPEC-0210;
  compound validation is IR-R034. No behavior change.

- 2026-11-29 — Implemented and Verified after independent conformance approval.
  Nine tagged compound tests and full check pass (816 passed, 11 optional skips).
  Native NVIDIA tendrils regression passes both WebGL2/WebGPU; wrapper build passes.

- 2026-11-29 — Owner explicitly approved the compound-profile extension and
  preservation of previous line-profile syntax.


## Font profile resources (SPEC-0310)

[SPEC-0310](0310-font-profile-resources.md) adds GLYPHS string arguments and host
font resources. Evaluated outlines use the same compound-profile representation.
For empty glyph-only output it normalizes CAP to false, overriding the empty
compound CAP error. Previous profile syntax and contour semantics remain valid.

Changelog: 2026-11-29 — Approved additive font integration under ADR-0009.

- 2026-12-02 — Approved SPEC-0430 extension under ADR-0009 after self-review, including the zero-length bevel exception and optional metadata.

- 2026-12-02 — Approved SPEC0440 extension under ADR-0009 after self-review; compound bevel rejection superseded by topology-preserving offset support.

- 2026-12-02 — SPEC0440 compound bevel extension approved under ADR-0009 after self-review and Verified after independent review, numeric/font/browser witnesses and full909-test pass. Existing syntax/metadata unchanged; compound rejection superseded for safe topology-preserving offsets.
