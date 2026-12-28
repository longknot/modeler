---
id: SPEC-1260
title: Static solid rule expressions
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-28
---

# SPEC-1260 — Static solid rule expressions

## Summary

Exact solid semantics apply to the default native kernel. SPEC-1270 defines the explicit approximate Manifold alternative.

Expose SPEC-1250 through typed rule bindings. Draw a closed source or
Boolean result directly, preserving exact intermediates across named cuts.

## Motivation

An author can subtract a bore, reuse the drilled body and place the
result in an ordinary scene without exporting meshes between operations.

## Goals and Non-goals

Support static source geometry and normal placement frames. Defer
time-dependent operands, solid xor, implicit union of overlapping shells,
arbitrary mesh repair and persistent caches.

## Terminology

A source is a procedural rule evaluated at the origin. A solid binding
names a source, an earlier result or a binary operation. An occurrence
places the final result in its caller's frame.

## Requirements

- **LANG-R046** (MUST) Parse contextual solid sources and bind solid expressions with the type, dependency and use checks below.
- **IR-R047** (MUST) Preserve and validate solid operations, static sources and placements through v1 document and command stream round trips.
- **EVAL-R032** (MUST) Evaluate only demanded solid sources in isolated geometry passes and emit placements in ordinary traversal order.
- **GEO-R114** (MUST) Resolve exact solids per build and issue checked placed triangles or diagnostics under the rules below.

## Grammar and Interface

```ebnf
binding = "rule", ident, "=", (solid_source | solid_call | solid_name), newline ;
solid_source = "solid", "(", ident, ")" ;
solid_call = ("union" | "intersect" | "difference"), "(", operand, ",", operand, ")" ;
operand = solid_source | solid_call | solid_name ;
solid_name = ident ;
```

Extend SPEC-1190's single-line expression parser. Export SolidExpression
(kind solidExpression, name, solid, solidSpan and span) from language.
Add solidSource to BooleanOperand. Preserve the existing profileReference
AST tag for an unresolved bare operand. The binder determines its type.
Keep ordinary names, including solid, contextual. No new runtime method.

## Semantics

Resolve forward references and module names as in SPEC-1190. Infer the
domain of a Boolean call from its operands, which must all agree. Preserve
variadic profile operators and xor for profiles. Bare references inherit
the binding type. Wrap procedural rules explicitly. Allow solid(S) for an
existing solid binding too. Reject unknown names, collisions, cycles,
mixing domains, or solid operands as profiles, tracks or sampled calls,
including unused declarations. Allow solid names as startshape and normal
geometry invocations. A source must not call a solid binding.

Apply SPEC-1130's static dependency proof to source rules and their
helpers and profiles, including unused sources. Require a single untimed
definition with no selection, live changes, samples, continuation, recursion
or dynamic geometry. Allow its supported geometry and profile commands.
Unlike shared templates, sources own their path ends so capped sweeps
need no trailing NEWLINE. Permit ordinary numeric parameter binding.
Evaluate each demanded procedural source once per evaluation at the root
frame with the scene seed, defaults and profiles, without lights or camera.
Keep its commands separate from the caller. An empty mesh is valid. Open geometry is
checked when built under SPEC-1250. An unused open source is never built.

Resolve left and right in order, caching exact results per build. Use
ordered subtraction. Apply the occurrence's uniform scale, quaternion
rotation and translation to exact positions before the final SPEC-1250
audit. A negative scale reverses triangle order and transforms normals.
Zero scale emits nothing. Preserve original source corner interpolation,
add the frame color and weights and use the frame material for faces
without explicit source materials. Copy the placement bone. Empty results
emit nothing. Require complete prior triangles. Limit expanded solid
output to 200,000 triangles per build. Ordinary scenes remain unchanged.

## IR Mapping

SceneDef v1 optionally carries solidOperations in dependency order.
Each entry has a distinct name, op (solid with one operand or union,
intersect, difference with two) and operands naming procedural rules
or earlier entries. Source and alias entries add no Boolean depth.
Use SPEC-1190's depth and syntax nesting limits of 64. CommandStream v1
optionally carries the demanded solidOperations and solidSources, an
array of unique procedural names and corresponding source streams
({name, stream}). Sources cannot contain nested solids. A command
{kind: 'solid', name, frame} must reference a stream binding.
BigInt coordinates never enter serialized IR.

## Errors and Edge Cases

Use the existing parser diagnostics for malformed syntax, LANG-E016 for
binding errors, IR-E002 for invalid graphs and nonstatic sources, EVAL-E006
for invalid execution contexts. Reject invalid placement inputs using
ordinary geometry errors. Preserve source build diagnostics and GEO-E010
for unsupported solids or exceeded solid budgets and GEO-E011 for unsafe
rounded output. No partial geometry on failure.

## Acceptance Criteria

- Given named, nested or imported solids, parsing and binding preserve
  types, spans and references. Mixed kinds, cycles and solid xor fail.
- Given a valid document and evaluated scene, both survive serialization.
  Invalid graph order, nested source streams and dynamic sources fail.
- Given repeated placements and unused sources, each demanded source
  occurs once in the stream and only placements appear in the main pass.
- Given a chain of cuts, only drawn outputs require conversion. Source
  materials survive, mirrored placements face outwards, empty results
  succeed and unsafe meshes retain diagnostic codes.

## Test Plan

Library-owned test/conformance/geometry/solid-expressions.test.ts

| Requirement | Test title |
| --- | --- |
| LANG-R046 | [LANG-R046] binds solid sources, calls and aliases |
| IR-R047 | [IR-R047] round trips solid documents and streams |
| EVAL-R032 | [EVAL-R032] isolates demanded sources and repeats placements |
| GEO-R114 | [GEO-R114] draws exact chains and preserves materials |
| GEO-R114 | [GEO-R114] places and mirrors results before checked output |
| GEO-R114 | [GEO-R114] compiles static modules and rebinds ordinary numeric parameters |
| GEO-R114 | [GEO-R114] accepts empty sources and zero scale |
| EVAL-R032 | [EVAL-R032] resolves solid fixture flange into a single draw (solid-flange.mdg) |
| EVAL-R032 | [EVAL-R032] resolves solid fixture manifold into a single draw (solid-manifold.mdg) |
| EVAL-R032 | [EVAL-R032] resolves solid fixture shadows into a single draw (solid-shadows.mdg) |
| EVAL-R032 | [EVAL-R032] places the bore and six drills through the entire flange |

## Parity Notes

New syntax. The legacy evaluator has no corresponding binding.

## Open Questions

Consider variadic operators and broader source proofs after authoring trials.

## Changelog

- 2026-12-28 — Exact solid semantics apply to the default native kernel. SPEC-1270 defines the explicit approximate Manifold alternative.

- 2026-12-27 — Proposed an opt-in static expression path under SPEC-1250.
- 2026-12-27 — Approved under ADR-0009 after self-review and independent
  soliddsl_spec approval. Typed static operands keep the existing shape
  language and all exact and rounded checks. Clarified empty sources.
- 2026-12-27 — Implemented typed bindings, demand-driven evaluation and
  checked placement. Independent conformance review passed. Added further
  checks on serialized uses of solids as profiles and tracks.
- 2026-12-27 — Verified with npm run check (1,397 passed, 21 skipped)
  and all four requirements traced. Validated the three fixture GLBs
  and checked the flange depths and both sculpture projections.
