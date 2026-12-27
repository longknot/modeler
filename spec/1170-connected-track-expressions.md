---
id: SPEC-1170
title: Nested and connected track expressions
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1170 — Nested and connected track expressions

## Summary

Allow `rule SWING = rotation(connect(ORBIT, TILT))` and
`rule STROKE = connect(CRANK, GUIDE, $Length)` alongside SPEC-1160.

## Motivation

Select the rotation of a projected pendulum and solve a linkage at
fractional times without hand-written forwarding rules.

## Goals and Non-goals

Support nested right-hand sides, including derived guides. Keep existing
iterator syntax, animation solvers, camera restrictions and one-line
declarations. No arbitrary reordering of unary operations, free-standing
query commands, geometry queries or general arithmetic.

## Terminology

A stage can resample a source, select a component and invert that pose, in
that order. A connection produces a new source for the following stage.

## Requirements

- **LANG-R040** (MUST) Parse the nested grammar below with bounded depth, numeric and identifier spans and contextual operation names.
- **LANG-R041** (MUST) Bind both operands in lexical scope, including forward references and numeric parameters, with cycle and composition checks below.
- **IR-R044** (MUST) Preserve each connection as a deterministic live forwarding track and round trip guide operands through validated SceneDef v1.
- **ANIM-R084** (MUST) Resolve both forms of connect with the timing, guide keys, sampling order and error behavior below.
- **ANIM-R085** (MUST) Retain eligible rigid animations and reproduce inline poses at arbitrary seeks without extra geometry uploads.

## Grammar and Interface

Replace SPEC-1160 track_rhs with the following productions.

```ebnf
track_rhs = [ "~" ], ( stage_path | component, "(", stage_path, ")" ) ;
stage_path = base | "resample", "(", base, ",", numeric_value, ")" ;
base = ident | "connect", "(", track_rhs, ",", track_rhs, [ ",", numeric_value ], ")" ;
```

All names remain case sensitive. Bare operation names are identifiers.
At most 64 connect calls along any one path in a declaration.
Keep TrackExpression's original fields and add optional nonempty links.
Export TrackOperand for a recursively nested guide with the same track,
trackSpan, optional intervals, component, inverse and links fields. Its
track and modifiers describe the initial driver. Each link stores guide
(TrackOperand), span from connect through closing parenthesis, optional
radius (NumberLiteral or ParamReference) and optional intervals, component
and inverse applied to the result. List links from inner driver to outer.
No links property on expressions without connections.

## Semantics

Resolve every driver and guide, including unused declarations. Preserve
SPEC-1160's ordering within each stage, including through aliases.
Each connect permits a fresh stage. Resolve counts as in SPEC-1030 and
finite nonnegative radii as in SPEC-0890. Qualify every track and numeric
parameter at its declaration. Bind both driver and guide dependencies
iteratively across declarations. Reject more than 64 connected stages
along any expanded binding path including guide dependencies. Pure alias
chains retain SPEC-1160 behavior without this limit.

A binding may also serve as the identifier in an ordinary : connect
suffix. Leave that suffix's existing syntax and ordinary missing-guide
behavior intact. All other non-iterator restrictions remain.

Connect with a radius solves the first distance hit (SPEC-0890). Omission
projects to the closest point (SPEC-0900). Zero is a distance constraint.
Use every resolved guide key including any return key, applying guide
resampling before component selection and indexed inversion. Ignore the
guide clock. Keep the driver's rate, cyclic flag and placement seam.
At timed reads interpolate the driver, apply its selectors and inverse,
then solve before applying any outer selector or inverse. An explicit
resample of a connected track samples its solved key polyline as in
SPEC-1030. Indexed and paired reads, chaining, inline suffixes, retained
bounds, failures and seek behavior follow the equivalent forwarding rule.
A connection itself must consume no random number. Bindings remain lazy.

## IR Mapping

Lower each expression connect once to an appended forwarding rule
`rule INTERNAL * driver : connect(guide[, radius]) { FRAME {} }` with
one sequential selector so the helper consumes no RNG draw. Use unique
names beginning with @ (unspellable as MDG identifiers), deterministic
dependency order and the connection span and source ID. Other bindings
remain inlined. Keep original procedural rule order. Use the existing
collection cache and forwarded links. Preserve omission of absent fields.

Extend each RuleIterator connection with optional intervals, component and
inverse describing its guide. Validate them as for iterator operands,
retaining nonempty name and optional radius validation. No new IR version,
renderer or playback method. Existing plain suffixes retain their IR.

## Errors and Edge Cases

Malformed calls and direct illegal nesting use LANG-E014, subject to
ordinary lexical and reserved-token errors. Excess syntactic link depth
uses LANG-E005. Invalid counts or radii use LANG-E013 and existing PARAM
errors including PARAM-E005 for live numeric arguments. Binding cycles,
missing sources in expressions, excess expanded depth and illegal
composition through names use LANG-E016 with source ID and span.
Malformed serialized guide fields use IR-E002. Unreachable links use
ANIM-E008. Empty drivers, ties, singular inversions, budgets and other
runtime limits follow SPEC-0880, 0890, 0900 and 1030.

## Acceptance Criteria

- Given a guide and a driver in two aliased copies, when parameters differ,
  then each connection uses only its own inputs and bound radius.
- Given a forward cycle via a guide, when lowered, then the guide use is diagnosed.
- Given a projection of a moving driver, when selecting its angle, then only
  the rotation is inherited by the pendulum.
- Given a rod and a straight guide, when seeking between keys, then the
  constrained distance stays constant and one geometry upload suffices.

## Test Plan

Library tests in test/conformance/animation/connected-expressions.test.ts.

| Requirement | Test |
| --- | --- |
| LANG-R040 | nested spans, contextual syntax, invalid calls and depth |
| LANG-R041 | both dependencies, scopes, cycles, bounds and parameter diagnostics |
| IR-R044 | helper identity, JSON validation and RNG parity |
| ANIM-R084 | projection, radius, chaining, paired reads and complete guide keys |
| ANIM-R085 | fractional and out-of-order retained seeks against a forwarding rule |

## Parity Notes

An opt-in extension of MDG. The three newly legal SPEC-1160 RHS examples
and use as a guide move from negative tests to positive coverage. Keep
malformed counterparts and other invalid uses covered.

## Open Questions

General composition outside the existing operand order remains deferred.

## Changelog

- 2026-12-27 — Verified with npm run check and ESM/UMD comparisons.
  Rewritten projected pendulum, robotic arm and Infinite Clockwork
  examples matched the original geometry across fractional and reverse seeks.

- 2026-12-27 — Implemented with eleven tests covering the five requirements.
  Independent conformance review and 63 focused tests passed.

- 2026-12-27 — Approved under ADR-0009 after independent and checklist
  review. Forwarding preserves live solving and sequential selection keeps
  seeded model choices independent of intermediate names.

- 2026-12-27 — Proposed nested operations and two- or three-argument connect.
