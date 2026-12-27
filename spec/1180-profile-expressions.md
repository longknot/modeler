---
id: SPEC-1180
title: Named profile expressions for sweeps
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-27
---

# SPEC-1180 — Named profile expressions for sweeps

## Summary

SPEC-1190 extends profile bindings with Boolean results. Resolve aliases to their underlying operation when applicable.

Bind an MDG rule as a line profile with `rule SECTION = profile(OUTLINE)`.
Consume SECTION through LINETO, ALINETO or linerule. Resolve the profile
to its original procedural rule before evaluating the scene.

## Motivation

A section can have a public name independent of the rule that constructs
its contours. A binding can choose a profile from another module and
reuse it on several segments without changing the identity of the sweep.

## Goals and Non-goals

Introduce a profile result kind alongside tracks. Reuse existing profile
evaluation, topology checks and path semantics. No Boolean operations,
automatic filling or closure, slicing, profile transforms or new renderer API.

## Terminology

A profile is the local line template collected by a profile pass. It may
be open. Its canonical name is the qualified name of its source rule group.
A bare alias is a declaration with just an identifier on its right side.

## Requirements

- **LANG-R042** (MUST) Parse named and inline profile expressions as specified below, retaining existing identifier behavior and spans.
- **LANG-R043** (MUST) Bind profiles and bare aliases in lexical scope and diagnose conflicts, cycles and incompatible uses before evaluation.
- **IR-R045** (MUST) Resolve named profiles in explicit selectors and defaults to their canonical rule names in SceneDef v1 without mutating the AST.
- **GEO-R075** (MUST) Preserve direct sweep geometry, profile identity, attribute, cap and validation behavior through profile expressions.

## Grammar and Interface

```ebnf
profile_binding = "rule", ident, "=", profile_call, newline ;
profile_call = "profile", "(", ident, ")" ;
profile_selector = "(", ( ident | profile_call ), ")" ;
profile_command = ( "LINETO" | "ALINETO" ), [ profile_selector ], [ shape ] ;
```

The binding must fit on one line, including rule and closing parenthesis.
EOF may terminate it. Follow the SPEC-1160 binding name restrictions.
Lowercase profile followed by a left parenthesis is contextual in the
two productions above. Bare profile remains an ordinary identifier.
Use existing whitespace and case rules for line commands. No nested calls
inside profile. The linerule directive still takes one identifier.

Expose ProfileExpression in the language entry point and TopLevel union.
It has kind profileExpression, name, profile (source identifier string),
profileSpan for the source identifier and span from rule through the closing
parenthesis. Preserve the SPEC-1160 AST for bare aliases. Inline
LINETO(profile(P)) is syntactic shorthand for LINETO(P) and stores P in
Command.profile. Same for ALINETO. The command span includes the wrapper.

## Semantics

Use SPEC-1150 lexical qualification on both binding and source. Resolve
all named bindings, including unused and forward declarations, together
with tracks. Enforce uniqueness against other bindings, procedural rules,
isosurfaces and selector targets. Keep parameters and materials separate.
Detect cycles iteratively even across kinds. Preserve ordinary recursive
rule evaluation. Never infer the kind from the body of a procedural rule.

- profile(P) accepts a procedural rule group or a profile binding. The
  latter keeps its canonical name. Reject a named track as its source.
- A bare alias of a binding inherits that binding's kind. A bare alias of
  a procedural rule still means a track under SPEC-1160.
- A profile binding can be consumed only as a profile source, bare alias,
  line selector or linerule. Reject it in drawing or sample calls, rails,
  track operations including both connection inputs, iterator clauses,
  connection suffix guides and other rule directives. Reject track bindings
  in profile contexts. Check even unused rule bodies and nested shapes.
  Directives discarded during module qualification remain discarded.

## IR Mapping

After qualification replace aliases in Command.profile and settings.linerule
with the canonical name. This includes implicit local linerule selectors
from SPEC-1150. Elide profile declarations. Preserve command source references
and the original AST, rule order and source table. No helper, random draw,
new serialized field or IR version. Reuse SPEC-0126's default normalization,
per-sample profile pass and cache, including across different aliases.
Shared-rule validation sees the canonical profile.

## Errors and Edge Cases

Use LANG-E014 for malformed calls and multiline declarations, subject to
ordinary lexical and reserved-name diagnostics. Keep LANG-E009 for selectors
on unsupported commands. Use LANG-E016 for missing named binding sources,
cycles, collisions and wrong kinds with source ID, offending span and name.
Existing MOD-E004 prefix conflicts take precedence. Raw selectors, including
the inline shorthand, retain EVAL-E009 for unknown profiles at consumption.

Evaluate profile contents only on demand. Preserve open, closed and empty
profiles, compound contour winding, holes and islands, explicit CAP,
BEZIERTO, bevels and point attributes. Keep ordinary GEO-E005 failures,
including CAP on open profiles. No automatic planar-region interpretation.

## Acceptance Criteria

- Given a forward profile alias of a module rule, when selected explicitly
  or as a default, then both IR names identify the same original rule.
- Given a profile and a track, when either appears in the other's consumer,
  then lowering returns LANG-E016 before any geometry is built.
- Given adjacent aliases of one capped section, when swept, then the path
  has the same caps and other geometry as direct uses of that section.
- Given an open ribbon or a hollow closed tube, when swept through a binding,
  then the ribbon stays open and the hole stays empty.

## Test Plan

Library tests in test/conformance/geometry/profile-expressions.test.ts.

| Requirement | Evidence |
| --- | --- |
| LANG-R042 | AST, exact spans, contextual syntax and malformed calls |
| LANG-R043 | type checking, forward chains, cycles, nested uses and modules |
| IR-R045 | canonical explicit and default references, source mapping and v1 round trip |
| GEO-R075 | open and compound geometry, caps, curves, reuse and invalid profiles |

## Parity Notes

An opt-in extension of MDG. The existing profile pass still constructs
geometry. No legacy text substitution.

## Open Questions

A future filled-region operation must define its own input validation
for open, degenerate and nonplanar contours.

## Changelog

- 2026-12-27 — SPEC-1190 extends profile bindings with Boolean results. Resolve aliases to their underlying operation when applicable.

- 2026-12-27 — Verified with npm run check and ESM and UMD comparisons
  for the README pipe, projected pendulum and lathe vase.

- 2026-12-27 — Implemented all four requirements. Nine tagged tests and
  the independent conformance review passed.

- 2026-12-27 — Approved under ADR-0009 after independent and checklist
  review. Canonicalizing before sweep evaluation preserves profile sharing
  and prevents spurious caps at alias boundaries.

- 2026-12-27 — Proposed named line profiles as the third expression phase.
