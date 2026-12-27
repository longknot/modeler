---
id: SPEC-1190
title: Planar Boolean profile expressions
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1190 — Planar Boolean profile expressions

## Summary

Combine filled XY profiles with union, intersect, difference and xor. The
result is a profile for further operations, LINETO, ALINETO or linerule.

## Motivation

Cut a bore and a repeated pattern of bolt holes from a plate without
authoring a polygon mesh. Preserve independent areas even when two
boundaries never cross or the result consists of several pieces.

## Goals and Non-goals

Support nested variadic profile operations and reuse ordinary sweeps.
No contacts, solid operations, self-intersecting inputs, alternate fill
rules, implicit closure, automatic repair, bevel or attribute transfer.

## Terminology

A polygon comprises an exterior and zero or more holes. A region is a
collection of polygons with disjoint interiors. A source is a procedural
profile. A named profile may resolve to a source or to an operation.

## Requirements

- **LANG-R044** (MUST) Parse the one-line expressions below with typed, located operands and reject malformed calls.
- **LANG-R045** (MUST) Bind Boolean names and operands in lexical module scope as profiles with the dependency and kind checks below.
- **IR-R046** (MUST) Lower and round-trip the operation graph and generated polygon groups in v1, validating their structure.
- **EVAL-R031** (MUST) Resolve consumed profile dependencies once per sample and propagate time variation and shared eligibility through the graph.
- **GEO-R076** (MUST) Classify operands independently by nonzero winding using SPEC-0300 contour validation.
- **GEO-R077** (MUST) Compute regularized area results for all four operations with deterministic boundary ordering.
- **GEO-R078** (MUST) Sweep generated profiles with the cap, attribute, component and empty-result behavior below.

- **GEO-R082** (MUST) Native clipping MUST preserve distinct representable
  crossings and point contacts using the input coordinates and per-operation
  rounding below. It MUST reject an adjacent edge collapsed by rounding or
  an exhausted subdivision budget with GEO-E005.

## Grammar and Interface

```ebnf
boolean_binding = "rule", ident, "=", boolean_call, newline ;
boolean_call = op, "(", operand, ",", operand, { ",", operand }, ")" ;
op = "union" | "intersect" | "difference" | "xor" ;
operand = ident | profile_call | boolean_call ;
profile_call = "profile", "(", ident, ")" ;
```

As in SPEC-1180, EOF may end the declaration. Lowercase call names are
contextual. Inline operands are permitted inside the declaration. Line
commands keep the SPEC-1180 selector syntax and use the result by name.
Export BooleanExpression (kind booleanExpression, name, value, span)
in TopLevel, BooleanCall (kind booleanCall, op, operands, span) and
BooleanOperand (call or a leaf of kind profileSource for profile(P)
or profileReference for P, with name and identifier span) from language.

## Semantics

A bare operand must name a profile binding. Use profile(P) for a procedural
rule or a profile binding. Accept forward references, nested calls and
SPEC-1180 aliases. Enforce the same collision, cycle, context and module
rules, including unused declarations. Allow up to 64 Boolean operations
on any dependency path after alias resolution.

Start with demanded profiles in the existing default then selector order.
Evaluate dependencies left to right with a sample-local cache by canonical
name. Do not expose intermediate profiles in the command stream unless
selected separately. Use the existing seeded profile pass for sources.
A varying operand makes the result varying for rigid checks. Shared proof
follows every operand with normal profile restrictions and CAP propagation.

Accept simple closed local XY loops including sampled curves and compounds.
Apply GEO-R027 per source, including its point limit and tolerances. An
empty source with no points or contours and no CAP is empty. A declared
open or empty contour is invalid. No touching or crossing within a source.
Different operands may cross, coincide or touch. Ignore inactive boundaries
between nonzero winding levels. A prior operation supplies its own polygons.

For points off boundaries use each operand's filled membership independently.
Union keeps any, intersect keeps all, difference keeps the first excluding
all others, xor keeps odd counts. Take the closure of filled area only.
Discard isolated points, shared lines with no area and redundant internal
walls. Preserve disconnected pieces, holes and islands. Orient outer loops
CCW and holes CW. Start each at the lexicographically least XY vertex.
Sort polygons by their exterior vertex sequences and holes within each
polygon by their vertex sequences (lexicographic XY, shorter prefix first).
No duplicate closing vertex. Repeated evaluation must reproduce the result.

Evaluate each operation independently on its classified input rings using
the supplied binary64 positions. Keep exact contacts and coincident segments
distinct from near misses. Split crossings and overlap endpoints, retain
only boundaries across which filled membership changes, and separate loops
meeting only at a vertex. Remove straight continuations. A fast path may
handle simple configurations, with native rational predicates and construction
for uncertain signs and general junctions. Round new intersections to nearest
binary64 (ties to even) for each operation. Nested calls consume those results.
There is no additional snap grid or configurable precision. Authored contour
tolerances, nonzero fill and triangulation checks remain in force.

Generated profiles use ordinary compound points at z=0 with zero additive
colour and weight. Use normalized outward bisectors of incident unit edge
normals. Discard operand bevels. Any input CAP requests result caps unless
the result is empty. Empty results discard CAP, including in nested calls. Apply existing path endpoint rules and triangulate
polygons independently, even when separate pieces meet at a vertex.
An empty region produces no walls or caps and remains a valid operand.

## IR Mapping

SceneDef.profileOperations is an optional dependency-first array of
{name, op, operands: string[]} with unique nonempty names distinct from
procedural rules. Use qualified binding names and deterministic private
names for nested calls. References must resolve to rules or prior operations.
Selectors and defaults carry the canonical result name. No synthetic draw
commands. Omit the field for scenes without operations.

Generated LineProfile uses contours, points=[], closed=false and always sets
polygonStarts (zero-based contour indices of exteriors, strictly increasing
from zero, empty iff no contours). Following contours up to the next start
are holes. Require closed rings of at least three points, no bevel, no
empty cap, and at most 8192 points per result. Authored profiles omit this
field and retain all existing validation.

## Errors and Edge Cases

LANG-E014 for malformed or multiline syntax including nesting beyond 64.
LANG-E016 for wrong kinds, unknown names, conflicts, cycles or bound depth
over 64, with source and span. Preserve ordinary lexical and module errors.
IR-E002 for invalid graph structure, depth, op, arity or polygon grouping.
Reject invalid consumed regions, nonfinite geometry, excessive result size
and clipping or triangulation failures with GEO-E005. Use existing source
diagnostics and ANIM-E003 for rigid consumers of time-varying results.
Allow at most 250,000 distinct (edge, interior split point) pairs in
total per operation, independent of the existing 8,192-point result limit.
Each inserted point on two edges counts twice. Repeated incidences of the
same point on the same edge count once. Preserve the existing result limit
on every operation even when a parent discards most of the area.
Numerical clipping uses floating-point coordinates within ordinary profile
tolerances. No exact representation guarantee for sub-tolerance features.

## Acceptance Criteria

- Given a nested, forward module reference, when lowered and reloaded,
  then its operation order and canonical sources survive.
- Given a named track or cyclic operand, when bound, then a located
  diagnostic identifies the problem even in an unused expression.
- Given a shared source and two consumers, when sampled, then one source
  pass suffices and the next sample evaluates afresh.
- Given nested loops of equal and opposite winding, when classified,
  then only boundaries separating empty and filled area remain.
- Given three partially overlapping regions, when combined, then the
  area matches each membership predicate including odd parity.
- Given a plate cut by holes, when swept, then both caps preserve the holes.
  Given only point contact, intersection emits zero triangles.

- Given two disjoint squares separated by one representable step at x=1,
  when unioned, then both polygons survive. Given a shared side, the
  same operation removes that internal boundary.
- Given a rational crossing at one third, when clipped, then the result
  uses the nearest binary64 value. Given a triangle clipped so its two
  adjacent corners round to the same point, then return GEO-E005.
- Given a dense subdivision exceeding the split budget, when the consuming
  rule is evaluated, then return GEO-E005 even for a small final region.

## Test Plan

Library tests in test/conformance/geometry/planar-booleans.test.ts.

| Requirement | Test |
| --- | --- |
| LANG-R044 | parses nested variadic calls and rejects malformed syntax |
| LANG-R045 | resolves lexical profiles and rejects incompatible dependencies |
| IR-R046 | round-trips the graph and polygon groups and rejects malformed IR |
| EVAL-R031 | caches sources per sample and tracks shared and animated dependencies |
| GEO-R076 | validates closed XY sources and normalizes winding |
| GEO-R077 | combines overlapping, coincident and contained regions deterministically |
| GEO-R078 | sweeps hollow, touching and empty results |

Additional library tests in `test/conformance/geometry/native-clipping.test.ts`
cover GEO-R077 and GEO-R082 with directed unit-cell boundaries, reversed
operand order for symmetric operators, exact crossings, shared junctions,
holes, point limits, numerical collapse and the subdivision budget.

## Parity Notes

An additive MDG extension. No legacy behavior changes. Earlier floating-point
clipping could join near-coincident vertices. The native implementation may
separate them, changing polygon grouping, normals and triangle order at
sub-tolerance junctions such as the three-circle XOR example.

## Open Questions

Future work may add explicit controls for generated surface attributes.

## Changelog

- 2026-12-27 — Verified with independent conformance review, npm run check,
  5,232 differential operations and 16 installed UMD browser examples.
  The repeated-operand test covers a corrected ring identity check.
- 2026-12-27 — Implemented GEO-R082 with filtered intersections and exact
  arrangement fallback. Added regression and work limit tests.
- 2026-12-27 — Approved the native implementation under ADR-0009 after
  independent native_spec review and self-review. The filtered path retains
  general handling of contacts and the aggregate split guard bounds work
  on dense arrangements. Sub-tolerance grouping may change.

- 2026-12-27 — Proposed native clipping after the filtered experiment.
  Retain per-operation semantics and specify rounding and failure limits.

- 2026-12-27 — Verified with npm run check and npm run test:package.
  The flange matched across ESM and UMD and rendered in Chromium.
  A separate grid check matched 320 rectangle combinations.

- 2026-12-27 — Implemented all seven requirements. Nine tagged tests,
  package notices and independent conformance review passed.

- 2026-12-27 — Approved under ADR-0009 after independent and checklist
  review. Explicit polygon grouping supports point contacts without
  weakening validation of authored contours. Use polygon-clipping for
  the common clipping algorithm and include bundled dependency notices.

- 2026-12-27 — Proposed variadic planar operations with independently
  classified operands and explicit polygon groups for point contacts.
