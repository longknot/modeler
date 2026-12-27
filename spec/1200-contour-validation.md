---
id: SPEC-1200
title: Indexed compound contour validation
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1200 — Indexed compound contour validation

## Summary

Limit edge intersection tests for closed contours and reuse cap preparation
across repeated spans of one profile within a geometry build.

## Motivation

SPEC-0300 allows 8,192 edges. Comparing every pair costs 33,550,336 tests
even for a circle. Reclassifying each span also repeats work on the same
local coordinates.

## Goals and Non-goals

Preserve SPEC-0300 validation, winding and mesh semantics including their
use by SPEC-1190. Keep index storage linear. Dense overlapping bounds may
still take quadratic time. No change to clipping, containment, bevels,
single-loop sweep semantics, public APIs or package dependencies.

## Terminology

A candidate is an unordered pair of distinct edges. Its padded boxes are
their closed XY bounding boxes expanded by 1e-10 on every side. A band
is one equal subdivision along the selected axis. A reference is one
edge ID stored in one band.

## Requirements

- **GEO-R079** (MUST) For 32 to 8,192 edges the validation pass MUST offer
  exactly the pairs with overlapping padded boxes, once each, to the
  existing intersection predicates unless rejection ends the pass early.
  Smaller inputs MUST use direct pair enumeration.
- **GEO-R080** (MUST) The index MUST select the lower estimated cost axis
  and switch to sweep and prune before storing more than eight references
  per input edge on average, as specified below.
- **GEO-R081** (MUST) Geometry building MUST reuse the prepared cap points
  and triangle indices for repeated eligible non-beveled compound spans
  of each normalized profile within that build, preserving emitted buffers
  and isolating distinct profiles and builds.

## Grammar and Interface

No grammar, public type or IR changes. Internal enumeration takes edges in
contour order and calls a visitor with original indices i < j. Its internal
result identifies direct traversal, X/Y bands or X/Y sweep for testing.

## Semantics

Validate the existing profile limits and loop shape first. Test edge length
before pair traversal. Use the same coordinate, orientation and adjacency
tests on original endpoints, including collinear reversals and the closing
joint. Keep rings in original order for classification until the existing
area sort. Apply this validation separately per authored Boolean source.
Generated polygon groups keep their existing point-contact semantics.

For n indexed edges, use ceil(n / 4) bands on each padded axis extent.
Map endpoints by floor of the distance from minimum divided by band width,
clamped to the band range. Cover both endpoint bands inclusively. Collapse
zero or unrepresentable widths to band zero. Sum k(k-1)/2 for occupancies
k on each axis, choosing Y on ties. Use the chosen plan when total
references are at most 8n. Visit pairs in their first common band. Above
8n, sort on the chosen lower bound with input index as tie breaker and
keep active intervals through endpoint equality. Filter by both padded
axes before calling the visitor. All index storage is O(n).

A build reads each profile into private local data. Retain the initial
compound preparation when its contour point arrays already match the
normalized input in order. Otherwise prepare the normalized contours
once on first eligible cap use, preserving any ordering effects of
normalization. Generated polygon groups prepare caps lazily using their
explicit group offsets. Never share preparations between builds. Keep
the existing start/end, mixed-path and zero-length rules, per-placement
transforms, attributes and triangle order.

## IR Mapping

LineProfile contours and polygonStarts remain unchanged in the command
stream. Candidate indices and prepared caps are private geometry data.
Only the existing buffers or diagnostics leave the build.

## Errors and Edge Cases

Keep SPEC-0300 empty/open and nonfinite input handling, 8,192 point
limit and GEO-E005 for invalid closed geometry. Preserve diagnostic codes
and deterministic rejection. When several defects coexist the first
message may follow the new traversal order. Inputs rejected before edge
enumeration retain diagnostic precedence.

## Acceptance Criteria

```gherkin
Given small loops, indexed loops and an 8192-edge circle
When visiting candidate pairs
Then small loops visit all pairs, indexed loops match an exhaustive box oracle
And the circle visits only its 8192 adjacent pairs

Given 96 horizontal rectangles of width 2 and height 1/120 spaced 1/60 apart by center
And copies rotated 90 and 45 degrees about the origin
When selecting a traversal
Then horizontal slats use Y bands, vertical slats use X bands
And 96 equally spaced slats rotated by 45 degrees use the bounded sweep

Given a capped compound tube spanning multiple segments and a Boolean profile
When building each stream twice
Then each normalized profile prepares caps only once per build
And endpoint caps and all emitted buffers remain deterministic
```

## Test Plan

Test the 31/32 threshold, contacts at band boundaries, changed contour
order or winding and preparation counts separate from initial normalization.
Library-owned tests in `test/conformance/geometry/contour-validation.test.ts`.

| Requirement | Test title |
| --- | --- |
| GEO-R079 | [GEO-R079] matches exhaustive candidates and preserves contour rejection |
| GEO-R080 | [GEO-R080] adapts to slats and bounds references with sweep |
| GEO-R081 | [GEO-R081] reuses normalized caps within each geometry build |

## Parity Notes

The reference is the existing TypeScript compound classifier and mesh
builder. No change to the Pascal language or legacy profile behavior.

## Open Questions

None for this optimization. The direct cutoff and storage guard are based
on the contour-validation experiment. There is no wall-clock guarantee.

## Changelog

- 2026-12-27 — Drafted from the contour validation spike and the accepted
  trade-off for overlapping diagonal edges.

- 2026-12-27 — Approved under ADR-0009 after independent contour_spec review
  and self-review. The index guard, direct cutoff and per-build lifetime
  bound the change while retaining strict authored profile validation.
- 2026-12-27 — Implemented the adaptive index and build-local preparation
  reuse. Independent conformance review passed. Production matched the
  previous classifier on 1,229 profiles and five complete compile results.
- 2026-12-27 — Verified GEO-R079 through GEO-R081 with the full library
  check (1,332 passed, 21 skipped), 1,200 candidate comparisons, mesh
  parity against 43602e2 and a Chromium 148 production comparison.
