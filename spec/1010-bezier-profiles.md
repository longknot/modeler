---
id: SPEC-1010
title: Cubic Bézier profile segments
status: Verified
owners: [core]
created: 2026-12-22
updated: 2026-12-22
---

# SPEC-1010 — Cubic Bézier profile segments

## Summary

Extend profile rules with a cubic Bézier segment from the previous point.
The existing sweep, cap and export code consumes ordinary sampled profile points.

## Motivation

Silhouettes such as the cat and butterfly in The Shadow Sculptor use chains of
cubic curves. Their control points should remain editable in MDG.

## Goals and Non-goals

Support planar open and closed profiles, holes, helpers and parameters.
Defer silhouette intersections, arbitrary 3D paths and adaptive tessellation.

## Terminology

A chain is the current bare profile or the points of one CONTOUR. A segment
count N specifies N straight edges along a cubic.

## Requirements

- **LANG-R034** (MUST) The parser MUST recognize the case-insensitive BEZIERTO production below, preserve argument and command spans and respect exact rule shadowing.
- **IR-R040** (MUST) Lowering MUST bind numeric arguments into the SceneDef v1 tuple below. Validation MUST enforce ownership, shape, finiteness and segment bounds and preserve valid document round trips.
- **EVAL-R028** (MUST) Profile evaluation MUST append N deterministic cubic samples in the current chain using the positions and attributes below, without changing the frame or emitting a draw command. Other passes MUST ignore the built-in.
- **EVAL-R029** (MUST) The evaluator MUST handle closed seams, side normals, isolated chains and invalid or excessive curve input as specified below.
- **GEO-R073** (MUST) Sweeps MUST use the resulting ordinary profile points for walls and caps, including compound holes, preserving existing straight-only behavior.

## Grammar and Interface

```ebnf
bezierto = "BEZIERTO", "(", pair, ",", pair, ",", pair, [ ",", numeric_value ], ")" ;
pair = numeric_value, ",", numeric_value ;
numeric_value = signed | param_ref ;
```

Arguments are x1, y1, x2, y2, x3, y3 and optional N (default 16).
Use existing numeric literals and unsigned $name references. No adjustment
body. Like CONTOUR, an exact rule name declared in the same source, including
a forward declaration, takes precedence. Existing isosurface lookup applies.
Preserve the spelling of unshadowed BEZIERTO invocations in AST and IR,
an exception to normal uppercase canonicalization. This lets a lower-case
invocation coexist with an upper-case rule. Dispatch and metadata validation
match the built-in case-insensitively after exact named lookup.

## Semantics

In profile evaluation use ordinary expansion order, including the scope of
CONTOUR and the isolated rail and body passes of RAILWARP. BEZIERTO samples
count as bare VERTEX emissions for SPEC-0330 EVAL-R024, including rail u
checks and UVRECT ordering. P0 is the last
point already emitted in this chain. P1, P2 and P3 are absolute local XY
pairs transformed independently by the current frame as (x,y,0), including
uniform scale, rotation and translation. P0 is already transformed. Any
transformed control or endpoint within the z tolerance keeps its computed z.
The command leaves frame, stack and RNG unchanged. It has no body.

For i from 1 through N use t=i/N. Evaluate the cubic with de Casteljau
linear interpolation on adjacent points through three levels. Use P3
directly at N. Interpolate color and weight linearly from P0 to the
current frame by t, taking exact target attributes at N. Emit no extra P0.
Consecutive curves start at the preceding endpoint. N is independent of fps.

Finalize each chain after collection, before rail warping or geometry.
For a closed chain whose last point was emitted by BEZIERTO and lies within
1e-9 Euclidean units of the first, drop only that final duplicate and retain
the first attributes. CLOSE remains explicit. Open chains keep their endpoint.

Generate side normals for curve samples and for a starting VERTEX with
default normal (0,0,1) immediately followed by a curve. Preserve other
authored normals. For each such point take the normalized sum of incoming and
outgoing unit XY edge directions (wrap closed ends, use one direction at open
ends). Use the outgoing direction if the sum has length at most 1e-12.
Rotate this tangent right, (dy,-dx,0). Reverse this normal for a clockwise
closed bare chain (negative signed area). For compound contours author outer
loops counterclockwise and holes clockwise, so right faces the empty side.
Existing winding, cap and rail rules still apply.

## IR Mapping

AST Command.bezier optionally holds the six or seven NumberLiteral or
ParamReference nodes in order. CommandInvocation.bezier optionally holds a
readonly seven-number tuple including resolved N. Body is null. The command
retains a source reference. Only the built-in owns this field. CommandStream
uses existing LineProfilePoint values without any curve metadata.

## Errors and Edge Cases

- Missing or extra coordinates, punctuation or signed references follow the
  existing numeric and punctuation diagnostics (LANG-E014 for missing numbers
  or delimiters). Reject a body with LANG-E009. Nonfinite numeric literals give
  LANG-E012 at lexing. Reject literal N outside integer 1..256 with
  LANG-E009 at the argument.
- Bind parameters as for transforms (PARAM-E003 unknown, PARAM-E002
  nonnumeric). Reject an invalid resolved N with LANG-E013 at the argument.
  Invalid IR metadata, count, body, selector or owner gives IR-E002, nonfinite
  tuple entries IR-E003.
- In profile mode return GEO-E005 for missing start, curve after CLOSE,
  a nonfinite transformed control, sample or attribute, or any of P0..P3
  outside the profile XY plane (absolute z greater than 1e-9).
  Each profile evaluation can generate at most 8192 Bézier samples total,
  including dropped endpoints and nested contours or rails. Fail with GEO-E005 before
  expanding a curve that exceeds this limit. Existing compound limits additionally apply.
- Reject missing or degenerate adjacent XY edges (length at most 1e-12)
  needed for a generated normal with GEO-E005, except the absent edge at
  an open endpoint. A closing curve that collapses the entire chain to a
  single point also fails with GEO-E005. Repeated control handles alone are
  allowed.

## Acceptance Criteria

Given a start at (0,0) and controls (0,1),(1,1) ending at (1,0)
When N is two
Then the added positions are (.5,.75,0) and (1,0,0).

Given a petal made of two default cubics returning to the start
When CLOSE and CAP are used and it is swept once
Then 32 distinct profile points produce 64 side and 60 cap triangles.

Given a CONTOUR following a completed curve
When it begins with BEZIERTO without its own starting point
Then evaluation fails with GEO-E005.

## Test Plan

All tests live in test/conformance/geometry/bezier-profiles.test.ts.

| Requirement | Evidence |
| --- | --- |
| LANG-R034 | Arguments, spans, malformed syntax and shadowing |
| IR-R040 | Binding, round trip and invalid metadata |
| EVAL-R028 | Midpoint, transformed helpers, attributes, chaining and inert passes |
| EVAL-R029 | Scope, seams, finite unit normals, degeneracy and bounds |
| GEO-R073 | Petal extrusion and compound hole |

## Parity Notes

New profile operation for MDG. Legacy BLENDTO and path interpolation are unchanged.

## Open Questions

None for the initial planar command.

## Changelog

- 2026-12-22 — Verified after independent conformance review and the full library check. The browser bundle rendered the documented petal with 124 triangles and exported the same GLB bytes as compileGeometry plus exportGLB.
- 2026-12-22 — Implemented all five requirements. The eleven focused tests cover the parser, binder, IR round trip, profile sampling, rail use, compound holes and capped geometry.

- 2026-12-22 — Clarified the degenerate edge case for a one-segment return to the only vertex. Added independent review cases for closing normals and large translations.

- 2026-12-22 — Approved under ADR-0009 after self-review and independent spec review. Fixed-count sampling keeps existing profile consumers intact. Clarified binding, exact shadowing, rail scope and expansion limits.

- 2026-12-22 — Proposed a bounded, parameterized cubic for editable silhouettes.
