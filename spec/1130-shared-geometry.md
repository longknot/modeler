---
id: SPEC-1130
title: Shared local geometry
status: Verified
owners: [core]
created: 2026-12-26
updated: 2026-12-26
---

# SPEC-1130 — Shared local geometry

## Summary

Declare rigid rules whose local construction is invariant across invocations
in one compiled configuration. Share immutable CPU mesh templates during
compilation and preserve existing expanded geometry for every consumer.

## Motivation

A procedural shoot can choose thousands of placements of a single leaf.
The leaf definition is reusable even when its callers are stochastic.

## Goals and Non-goals

Check the declaration, including helper and profile dependencies. Preserve
seeded expansion, caller attributes, animation, culling and export. This is
a semantic guarantee about local construction, independent of the allocation
strategy. Native GPU instance draws, independent model files, global caches
and automatic inference for ordinary rules are separate work.

## Terminology

A template is an immutable local vertex and triangle layout. A placement
supplies evaluated frames, including position, orientation, scale, appearance
and bone bindings. A configuration fixes the lowered scene and resources.

## Requirements

- **LANG-R036** (MUST) Parse contextual shared declarations and reject incompatible headers as specified below.
- **IR-R042** (MUST) Preserve shared declarations in version 1 and validate the transitive construction proof during lowering and document validation.
- **EVAL-R030** (MUST) Preserve ordinary expansion semantics and reject partial construction due to nested size pruning.
- **GEO-R074** (MUST) Reuse a compilation-local mesh template for eligible repeated shared sweeps and emit equivalent expanded buffers as defined below.

## Grammar and Interface

```ebnf
shared_rule = "rule" , identifier , ( "shared" , [ "rigid" ] | "rigid" , "shared" ) , shape ;
```

Lowercase contextual header token only. A rule or command can still be named
shared. The AST and Rule carry optional shared?: true. A shared declaration
implies animationMode rigid, including for the dynamic-parent exclusion in
SPEC-0820. No new public rendering methods or buffer format.

## Semantics

Validate every marked definition after module expansion and parameter
binding, including unused definitions. It and each reachable helper or line
profile must have a single definition, weight 1, no selector, no timing
metadata or iterator and no dynamic mode. Ordinary helpers need no modifier.
Reject cycles, missing dependencies and live operands anywhere inside this
closure, including repeat transforms and command bodies. Use exact user-rule
lookup before built-ins. An ordinary caller can still select a placement
randomly, animate a rigid parent or supply live placement operands.

Allow constant transforms, fixed repeats, material patches, ordinary helper
calls and built-in BALL, MESH, VERTEX, MOVETO, LINETO and NEWLINE. Follow
explicit and default line profiles and allow profile construction with
VERTEX, BEZIERTO, CLOSE, CAP and BEVEL in profile context. Exclude continuation,
sample calls, stateful commands, other built-ins and isosurfaces. A profile
used for caps must be self-contained. For a profile with CAP or BEVEL anywhere in its dependency
closure require the consuming LINETO to belong to a straight sequence of one
or more such lines in the same shape, immediately bracketed by a built-in
MOVETO and NEWLINE. Require the same profile for the sequence. Otherwise
reject that capped dependency. Check helper bodies in the context in which
they are used. A transform-only command body admits transforms and MATERIAL.
Check invariant local construction before triangle grouping (a shared vertex
helper need not emit a multiple of three vertices).

Keep the reference command stream, including RNG consumption, search order,
path identifiers, limits and diagnostics. Ordinary size pruning may omit a
whole invocation. If it would omit a nested helper inside a shared invocation
in geometry mode, reject that construction. The contract applies before
placement-dependent numerical degeneracy tests. Zero and mirrored scale
follow the ordinary geometry rules.

During a fully retained single-part build, eligible flat shared rules with
only a MOVETO followed by one or more explicit LINETO calls using the same
simple, uncapped, single-contour profile reuse one local mesh layout per definition. Store
profile points and endpoint bindings once, including triangle connectivity.
Evaluate vertices against each placement's own segment frames, sharing
identical adjoining rings within the sweep. Use ordinary length checks,
normal generation, winding and per-corner attributes. Preserve original
command and material order. No cache survives the build. Other shapes,
multipart scenes and unsafe placements may use ordinary expansion. Preserve
the same arrays, diagnostics and independent animated poses as the corresponding
ordinary rigid scene. No new command kind or renderer-specific path.

## IR Mapping

Rule.shared is absent for ordinary rules. A present flag must be true with
animationMode rigid, no splineTimes, fps, cyclic, iterators or non-unit weight.
Private recording metadata connects ordered sweep ranges to their definitions.
It does not enter serialized IR or public geometry.

## Errors and Edge Cases

Use LANG-E009 for repeated or incompatible modifiers, including weights,
iterators, fps, cyclic, spline or dynamic on the marked declaration. Use
IR-E002 for malformed IR metadata and IR-E006 for an unproven construction,
identifying the shared root and failing dependency. Use EVAL-E012 for nested
pruning. Existing independent language and geometry errors remain valid.

## Acceptance Criteria

- Given a shared blade, when parsed, lowered and round-tripped, then the
  marker survives. A shared dynamic declaration fails at its header.
- Given a marked parent, when its helper is recursive, random or live, then
  lowering fails even if the parent is unused.
- Given a stochastic caller, when sharing is enabled, then commands and
  subsequent selections agree. A pruned inner helper produces EVAL-E012.
- Given repeated leaf sweeps, when compiled, then one template is constructed
  and expanded geometry matches the ordinary version under varied transforms.

## Test Plan

Library evidence in test/conformance/geometry/shared.test.ts.

| Requirement | Evidence |
| --- | --- |
| LANG-R036 | Header syntax, contextual names and invalid combinations |
| IR-R042 | Round-trip, helper and profile proof, malformed markers |
| EVAL-R030 | Seeded parity, branch pruning and animated placements |
| GEO-R074 | Template construction count, buffer equality and cache lifetime |

## Parity Notes

An opt-in MDG extension. No legacy keyword or migration is required.

## Open Questions

Native compact instance submission requires separate backend contracts.

## Changelog

- 2026-12-26 — Verified with the full library check and ESM and UMD export comparisons. The Yggdrasil scene used one shared definition for 46,992 leaf placements and matched all unmarked buffers.

- 2026-12-26 — Implemented contextual headers, dependency validation, pruning checks and retained CPU sweep templates. Independent conformance review and 11 focused tests passed.

- 2026-12-26 — Approved under ADR-0009 after independent review and checklist self-review. Conservative validation and CPU template reuse preserve deterministic evaluation and existing renderer contracts.
