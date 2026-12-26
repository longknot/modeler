---
id: SPEC-0970
title: Named material composition
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-26
---

# SPEC-0970 — Named material composition

## Summary

SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

Declare reusable material patches, derive a patch from one parent and
specialize it at a use site. This extends SPEC-0200 and SPEC-0740.

## Motivation

Studio Metals repeats metallicity and reflectivity. A named palette allows
unrelated rules to share those values without relying on drawing order.

## Goals and Non-goals

Preserve anonymous materials and support use in existing material contexts.
Shader-visible identities, custom attributes, multiple parents in a declaration,
new rendering profiles and material animation are outside this amendment.

## Terminology

A patch contains only assigned properties. A parent is a referenced declaration.
A use applies a patch to the current frame.

## Requirements

- **MAT-R019** (MUST) The parser MUST preserve declarations, parent references, uses and optional use-site assignments with source spans, retaining the existing anonymous AST.
- **MAT-R020** (MUST) Lowering MUST bind declarations across the expanded program with forward references and reject duplicate names, missing targets and cycles with source locations.
- **MAT-R021** (MUST) Lowering MUST compose validated patches in ancestor, child and local order using the bound parameter values, including material texture properties.
- **MAT-R022** (MUST) A named use MUST have the same IR command semantics and geometry as its flattened anonymous equivalent, including scope, context restrictions and deduplication.

## Grammar and Interface

```ebnf
declaration = material_keyword, identifier, [":", identifier], block ;
material_item = material_keyword, (block | identifier, [block]) ;
block = "{", { property }, "}" ;
```

Add declaration to top level. The keyword MATERIAL is case-insensitive.
Identifiers use MDG identifier tokens and exact case. Properties use the
SPEC-0200/0740 grammar. A following block always belongs to the reference.
The language entry exports MaterialDeclaration, a TopLevel with kind
`materialDeclaration`, name (string), nameSpan, optional parent
(IdentifierLiteral), body (anonymous Material covering the braces) and span.
Material gains optional reference (IdentifierLiteral). A bare reference has
empty properties. Omit absent fields. Item spans include the keyword.

## Semantics

Use a separate global material namespace across the root and all imports
expanded under SPEC-0025. A rule may share a material name. Collect names
before resolving uses. Validate every declaration even if unused, including
assignments later overridden. A declaration accepts zero or one parent.
Resolve acyclic chains without relying on host recursion depth. Resolve
numeric parameters at lowering time with existing binding rules.

Merge by property, replacing entire tuples. A child wins over its parent
and a local block wins over both. Do not fill defaults during composition.
Apply the result like a single anonymous MATERIAL, retaining unspecified
frame properties. Consecutive uses thus layer in source order. Existing
call isolation, sampling, fallback color, IOR-derived reflectivity, resets,
and texture clearing via an empty string continue unchanged. No use mutates
a declaration or another use.

## IR Mapping

Declarations emit no commands. Each use emits the existing SceneDef v1
MATERIAL command with a validated MaterialPatch and the use's SourceRef.
Names do not enter geometry or affect interning. No new backend capability.

## Errors and Edge Cases

Use MAT-E005 for binding errors, with offending name and sourceId/span
of the second declaration name, unresolved reference or cycle-closing
parent edge. Process declarations in expanded source order, following
parents from each unresolved declaration. Self-reference is a cycle.
Existing LANG syntax, MAT-E001 property, MAT-E002 domain, PARAM reference,
and MAT-E004 unsupported context diagnostics continue to apply. Preserve
the defining module for errors in declarations. Empty blocks are valid.

## Acceptance Criteria

Given a rule using a later derived material and an imported parent,
when lowered with a numeric parameter, then the command contains all
inherited and overridden values with the rule's use span.

Given a cyclic or unknown parent in an unused palette, when lowered,
then MAT-E005 identifies the offending identifier in the defining source.

Given two names with identical values and a local override on one ball,
when evaluated, then only equal surfaces share a record and subsequent
calls observe the original values.

## Test Plan

All tests live in test/conformance/materials/named.test.ts.

| Requirement | Test |
| --- | --- |
| MAT-R019 | `[MAT-R019] parses named declarations and uses with precise spans` |
| MAT-R020 | `[MAT-R020] binds forward and imported names and diagnoses bad edges` |
| MAT-R021 | `[MAT-R021] composes parameters, inherited texture properties and overrides` |
| MAT-R022 | `[MAT-R022] matches anonymous geometry, scope and material interning` |

## Parity Notes

An additive MDG feature. Legacy compatibility requires no migration.

## Open Questions

None. Shader identity can be designed independently of physical record indices.

## Changelog

- 2026-12-26 — SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

- 2026-12-21 — Verified MAT-R019–022 after conformance review and both check suites. Studio Metals reproduced all geometry buffers and byte-identical WebGPU PNG exports with the new palette.

- 2026-12-21 — Implemented named declarations, iterative inheritance resolution and scoped overrides. Verified the new tagged cases in the focused materials suite.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. Flatten patches during lowering to preserve the existing material and geometry contracts.

- 2026-12-21 — Proposed named patches to share material palettes without changing the renderer.
