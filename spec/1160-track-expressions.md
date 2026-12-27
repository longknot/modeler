---
id: SPEC-1160
title: Named track expressions
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1160 — Named track expressions

## Summary

SPEC-1180 — Bare aliases of profile bindings inherit the profile kind. Bare aliases of procedural rules remain tracks.

SPEC-1170 — Allow nested calls and derived guides. Connections begin new stages and lower to live forwarding rules. This supersedes the original one-operation and procedural-guide restrictions.

Bind an existing iterator operand to a name with `rule PATH = resample(ROUTE, 48)`.
Consumers can share that definition without building a fresh FRAME track.

## Motivation

A single loop can drive both placements and a moving object. Explicitly
recapturing its keys can lose its closing interval or change its playback rate.

## Goals and Non-goals

Phase one names track operands usable with * and :. SPEC-1170 extends
these bindings with nested calls and connections. Keep the existing
animation model. Defer general operators, geometry queries and new runtime
value kinds.

## Terminology

A binding names an immutable operand. The source is the ordinary rule group
(including spline or forwarding rules) at the end of a dependency chain.

## Requirements

- **LANG-R038** (MUST) Parse a one-line named track expression with source spans and the syntax below.
- **LANG-R039** (MUST) Resolve unique bindings and forward references in lexical module scope and reject invalid dependencies and uses.
- **IR-R043** (MUST) Lower each use to the equivalent existing iterator, binding interval counts in the declaring module.
- **ANIM-R083** (MUST) Preserve indexed, paired and timed inline operand behavior, including closed resampling and inverse order during retained seeks.

## Grammar and Interface

```ebnf
track_binding = "rule", ident, "=", track_rhs, newline ;
track_rhs = [ "~" ], ( stage_path | component, "(", stage_path, ")" ) ;
stage_path = base | "resample", "(", base, ",", numeric_value, ")" ;
base = ident | "connect", "(", track_rhs, ",", track_rhs, [ ",", numeric_value ], ")" ;
component = "position" | "rotation" | "scale" | "color" | "weight" ;
```

EOF may terminate a declaration. Normal rule name restrictions apply.
Also reserve the remaining built-in commands (including profile commands)
for procedural use. Operation names are contextual, exact lowercase.
Expose TrackExpression in the language entry point and TopLevel union.
It has kind trackExpression, name, track (source identifier string), span
from rule through the last token and trackSpan for the source identifier.
Optional fields include inverse (true), component (TrackComponent), intervals
(NumberLiteral or ParamReference) and links under SPEC-1170.
No procedural body or header modifiers.

## Semantics

Resolve after import expansion and SPEC-1150 qualification. Prefix name,
track and interval parameter in the declaring scope. Keep original spans.
Bindings must be unique among bindings, ordinary rules, isosurfaces and
selector targets. Other namespaces such as parameters remain separate.
Resolve all bindings including unused ones. Check counts as in SPEC-1030
including unused definitions. Evaluate poses lazily only on consumption.

Follow named dependencies in any declaration order. Reject missing sources
and cycles of bindings. Ordinary procedural recursion keeps the existing
evaluation limits and diagnostics. Do not recurse on the host stack for
long alias chains.

At each * or : operand, including paired reads, combine operations starting
at the source and ending at the use. Allow aliases at any point. Allow
at most one resample, then at most one component, then at most one inversion,
each optional, matching the inline operand grammar. Reject any other ordering
or duplication rather than commuting operations or baking keys. Keep any
existing connection suffix on the consumer. SPEC-1170 also accepts a
binding as its guide and restarts the operation order after each link.
A binding cannot be invoked as a command,
sample target, line profile, rail, startshape, linerule, lightrule, camerarule
or cameratarget. Check these references even in unused rules, including
nested shapes. Scene directives discarded by SPEC-1150 have no effect.

## IR Mapping

Preserve the AST and source table. Elide bindings from SceneDef v1. Replace
each use with the resolved name, intervals, component and inverse on the
existing RuleIterator, retaining its mode and connections. Only SPEC-1170
connections generate helper rules. No new runtime cache, additional RNG
draw or new scene version. Existing
SPEC-0880, 0910 and 1030 govern clocks, indexed and timed reads,
interpolation before inversion, bounds, resource budgets and caching.

## Errors and Edge Cases

Use LANG-E014 for malformed expression syntax, following ordinary lexer,
reserved-name and token diagnostics where applicable. Use LANG-E013 for
invalid interval counts, retaining existing parameter errors including
PARAM-E005 for live counts. Use LANG-E016 for binding conflicts, unknown
sources, binding cycles, incompatible composition and unsupported uses.
Name the offending reference or binding and identify its declaration or
use by span and source ID. Empty and stationary tracks follow SPEC-1030.

## Acceptance Criteria

- Given a forward chain of named tracks, when parsed and lowered, then the
  consuming iterator matches its inline counterpart and no alias rule remains.
- Given two modules using the same local names, when compiled, then each
  count and reference binds to its own module.
- Given a binding cycle or drawing call, when lowered, then LANG-E016
  identifies the error even without playback.
- Given a closed loop, when consumed by * and :, then only timed reads
  use the return key. Given an inverse at a fractional time, when seeking,
  then its pose matches the inline inverse and cancels the forward transform.

## Test Plan

Library tests in test/conformance/animation/track-expressions.test.ts.

| Requirement | Test |
| --- | --- |
| LANG-R038 | parses expressions and spans, rejects malformed syntax |
| LANG-R039 | resolves forward and long chains, diagnoses invalid uses and cycles |
| IR-R043 | binds module counts and emits ordinary inline iterator IR |
| ANIM-R083 | preserves loop sites, paired samples, timing and retained inverse seeks |

## Parity Notes

An opt-in MDG extension. No legacy text expansion or runtime change.

## Open Questions

General expression composition and other consumers are deferred.

## Changelog

- 2026-12-27 — SPEC-1180 — Bare aliases of profile bindings inherit the profile kind. Bare aliases of procedural rules remain tracks.

- 2026-12-27 — SPEC-1170 — Allow nested calls and derived guides. Connections begin new stages and lower to live forwarding rules. This supersedes the original one-operation and procedural-guide restrictions.

- 2026-12-27 — Verified with npm run check and the README example.
  Named and inline operands produced matching geometry in ESM and UMD
  at both interval counts, including the closing segment and return key.

- 2026-12-27 — Implemented parsing and lexical binding into existing iterators.
  Independent conformance review passed. Nine tests cover the four requirements.

- 2026-12-27 — Approved under ADR-0009 after independent and checklist review.
  Existing inline operands preserve timing and allow binding without new runtime state.

- 2026-12-27 — Proposed named iterator operands as the first expression form.
