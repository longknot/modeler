---
id: SPEC-1240
title: Shared edge splits and solid fragment selection
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1240 — Shared edge splits and solid fragment selection

## Summary

Provide private helpers for conforming subdivision and Boolean selection
on static indexed solids. Keep a single record of each split on a shared edge.

## Motivation

A seam can touch a face at just one point while cutting its neighbour.
Subdividing only faces with a cut segment leaves a T-junction. The aligned
two-window experiment has four such junctions. After subdivision, several
operations can use the same fragment classifications.

## Goals and Non-goals

Work on one indexed operand at a time with the exact homogeneous XYZ
representation used by SPEC-1220. Support already classified fragments
of two solids crossing transversely or separated without contact.
Exclude mesh validation, intersection discovery, triangulation, coplanar
classification, nested-shell assembly, rendering and public MDG/API changes.

## Terminology

A face is a triangle of position IDs. An event associates a face index
with an exact seam endpoint on or inside that face. A fragment is an
oriented piece of a face, classified by its interior relative to the other
operand. A split is a point strictly inside a source edge.

## Requirements

- **GEO-R095** (MUST) For each source edge the planner MUST return the
  distinct exact splits reported by any incident face, in directed
  traversal order on every incident face.
- **GEO-R096** (MUST) The planner MUST isolate calls and indexed edges,
  ignoring source corners and face-interior events and rejecting invalid
  references or nonpositive homogeneous denominators with GEO-E009.
- **GEO-R097** (MUST) Fragment selection MUST return the winding decision
  for each operation, source and inside flag according to the table below.

## Grammar and Interface

Internal TypeScript only in `src/geometry/solids/index.ts`. Tuple and
Triangle match `src/geometry/convex.ts`. No public exports.

```ts
type Event = readonly [face: number, point: Tuple]
type SplitPlan =
  | { ok: true, byFace: ReadonlyMap<number, readonly Tuple[]> }
  | { ok: false, diagnostics: readonly GeometryDiagnostic[] }
function planEdgeSplits(vertices: readonly Tuple[], faces: readonly Triangle[],
                        events: readonly Event[]): SplitPlan
type SolidOperation = 'intersect' | 'union' | 'difference'
function fragmentWinding(op: SolidOperation, source: 0 | 1, inside: boolean): -1 | 0 | 1
```

## Semantics

Assume a prepared mesh with nondegenerate faces and geometrically valid
events. Use integer arithmetic for collinearity and segment membership.
Identify edges by unordered position IDs within this operand. Canonicalize
split coordinates by dividing all four components by their positive GCD.
Do not merge distinct rationals that round to the same binary64 number.

Return only faces with splits, in increasing face index order. Concatenate
the points for edges 0→1, 1→2, 2→0, each ordered from its first endpoint
to its second. The split list excludes the corners. Every incident face
receives the same points irrespective of event order or duplicate reports.
No input mutation, global cache or all-pairs edge search. Empty inputs
yield an empty map.

Source 0 is A and source 1 is B. Difference means A minus B. A positive
decision keeps original outward winding, zero discards, negative reverses
winding and requires reversed surface normals from the consumer.

| Operation | A outside | A inside | B outside | B inside |
| --- | --- | --- | --- | --- |
| intersect | 0 | 1 | 0 | 1 |
| union | 1 | 0 | 1 | 0 |
| difference | 1 | 0 | 0 | -1 |

## IR Mapping

Use local indexed positions and source face order from prepared geometry.
The caller supplies events and classifications. Plans and decisions are
transient and do not enter serialized IR or ordinary geometry builds.

## Errors and Edge Cases

For typed inputs, reject any noninteger or out-of-range vertex or face
reference, or nonpositive denominator in any vertex or event. Return one
GEO-E009 diagnostic and no partial map. Callers remain responsible for
manifold topology, membership of events in the named face, and avoiding
ambiguous classifications on coincident surfaces.

## Acceptance Criteria

```gherkin
Given two triangles traversing a diagonal in opposite directions
When one face reports two exact splits including a repeated scaled point
Then both faces receive both points in opposite order

Given coincident edges with distinct indices
When only one receives an event
Then the other edge and subsequent empty calls receive no splits
And malformed references or denominators return GEO-E009

Given the same inside and outside fragments of A and B
When selecting the three operations
Then only B fragments inside A reverse in A minus B
And every selection matches the table
```

## Test Plan

Library-owned `test/conformance/geometry/solid-fragments.test.ts`.

| Requirement | Test title |
| --- | --- |
| GEO-R095 | [GEO-R095] shares exact edge splits in face traversal order |
| GEO-R096 | [GEO-R096] isolates edge IDs and rejects invalid events and meshes |
| GEO-R097 | [GEO-R097] selects oriented fragments for each solid operation |

## Parity Notes

New internal geometry functions with no legacy parser or rendering effect.

## Open Questions

How to handle contacts and cavities remains outside these helpers.

## Changelog

- 2026-12-27 — Drafted from the non-convex intersection experiments.
- 2026-12-27 — Approved under ADR-0009 after independent solid_spec
  review and self-review. Limiting the interface to indexed edge events
  and classified pieces permits direct testing before solid integration.
- 2026-12-27 — Implemented the exact split plan and winding selector.
  Independent solid_conformance review and all three tagged tests passed.
- 2026-12-27 — Verified GEO-R095 through GEO-R097 with the full library
  check (1,357 passed and 21 skipped), aligned-window regression and
  exact volume identities in the fork and lathe experiments.
