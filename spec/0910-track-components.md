---
id: SPEC-0910
title: Track component selectors
status: Verified
owners: [core]
created: 2026-12-18
updated: 2026-12-23
---

# Track component selectors

## Summary

Select a single component of a named pose in an MDG iterator clause.

## Motivation

A projected guide can encode a pendulum angle and an unrelated translation. Selecting its orientation directly fixes the pivot. Other components allow independent motion and attribute tracks to share a source.

## Goals and Non-goals

Preserve normal sampling, frame composition, inverse and connection semantics. No Euler extraction, selector nesting, component lists, new draw commands or changes to renderer capabilities.

## Terminology

A selector here is a component of a sampled frame, independent of rule selection strategies. A source pose is the result of reading the named track, including its own connections.

## Requirements

- **ANIM-R067** (MUST) Parse contextual component clauses, preserve iterator spans and lower, validate and round trip their representation in SceneDef v1.
- **ANIM-R068** (MUST) Keep only the selected component of each consumed source pose as defined below for time, star and paired indices in geometry and track collection.
- **ANIM-R069** (MUST) Apply selection after resolving the named track, before clause inversion and before any suffix links, including the scale checks below.
- **ANIM-R070** (MUST) Replay selected poses with deterministic retained seeks, bounds and variation checks on the selected output and unchanged upload and dynamic-partition rules.

## Grammar and Interface

    iterator_clause = ( ":" | "*" ) , [ "~" ] , operand , { link } ;
    operand = path_operand | component , "(" , path_operand , ")" ;
    path_operand = ident | "resample", "(", ident, ",", numeric_value, ")" ;
    component = "rotation" | "position" | "scale" | "color" | "weight" ;

This extends the iterator production of SPEC-0010. Links retain SPEC-0900 syntax. The five lowercase names are contextual only when followed by a left parenthesis in operand position. Bare names remain ordinary track names. Whitespace follows the lexer. A selector accepts one named track or a resampling of that track under SPEC-1030. The inverse precedes the selector. A guide argument of connect remains an identifier.

## Semantics

Resolve the named track as for an unmodified clause, preserving source caching, deterministic rule selection, timing, clamping, interpolation, indexed order, missing indices and empty tracks. For a live attachment sample at the requested time including any inherited links before selection. For a star or paired attachment use the corresponding resolved key. Preserve existing sampling failures.

Start from the identity frame (zero position, quaternion [0,0,0,1], unit uniform scale, zero color and weight vectors). Copy only the requested field. Rotation uses the normalized quaternion orientation. Position uses XYZ, scale uses the signed uniform scale, color uses RGBA and weight uses the full (u,v,H,L) vector. Neither attribute is clamped. Material patches remain outside track composition. Composition with the caller remains local and ordered. In particular identity components preserve the caller's components.

Apply SPEC-0880 inversion to this selected pose, then apply any following SPEC-0890/0900 links in order. A suffix replaces the whole pose. Select the result of a link by referring to its named forwarding track, e.g. rotation(SWING). A pure linked forwarding rule still forwards under SPEC-0890. Without a suffix a star producing FRAME keys still collects ordinary frames at its own rate. Nested rules with a timed attachment keep their existing retention restrictions.

Only scale selection retains the source scale for a subsequent inverse. Validate timed inverses over the selected range, conservatively using the last guide range for connected sources. Indexed inverses validate only consumed keys. Checks within the source itself still apply.

For retained analysis ignore variation in discarded channels. For a selected output of a live connection with a varying driver, conservatively use the full selected final guide range. Preserve the original positions when solving connections and check live misses even when the selected result is constant. Keep SPEC-0820 restrictions on varying attributes, scale, profiles and explicit dynamic geometry. No additional GPU bindings are required for discarded components.

## IR Mapping

Public AST and SceneDef v1 RuleIterator gain an optional component property holding the exact lowercase selector. The name field holds the underlying identifier and the AST iterator span runs from the operator through the closing parenthesis or last suffix. Omit component on plain clauses. Other fields and document versions stay unchanged.

## Errors and Edge Cases

Malformed calls, unrecognized function names, nested component selectors, multiple component arguments and misplaced inverse syntax in an iterator use LANG-E014 at the offending token. Existing lexical errors, directive errors and string diagnostics retain precedence. Invalid IR component values or empty selected names use IR-E002. Missing source tracks use EVAL-E006. Preserve existing cycle, invalid quaternion, connection and retention diagnostics. A singular inverse or a timed inverse scale crossing uses ANIM-E007 per SPEC-0880. Unsupported rigid varying color or weight on geometry still uses ANIM-E005.

## Acceptance Criteria

Given a selected inverse with a link, when parsed and serialized then component, source name, inverse and link remain distinct. Given a bare rotation track, when consumed then its full pose remains intact.

Given a source with all five fields, when sampling each selector then all four other fields are identities. Given a paired index beyond a shorter source, then the attachment contributes nothing.

Given a position with a singular source scale, when inverting just position then translation is negated. When inverting scale instead then ANIM-E007 is reported. Given a projected swing, when consuming rotation then the pivot stays fixed. Given a selected driver with a suffix, then the link sees its selected and optionally inverted origin.

Given a rotation track with varying scale and attributes, when seeking out of order on a rigid triangle then geometry uploads once and posed vertices match reference evaluation. Given selected varying color or weight, then the same rigid geometry rejects unsupported variation.

## Test Plan

Library-owned test/conformance/animation/components.test.ts under SPEC-0790:

- ANIM-R067 — parses component clauses, spans, malformed syntax and JSON.
- ANIM-R068 — isolates all five fields at timed and indexed poses, nested composition and missing indices.
- ANIM-R069 — selects before inversion and suffix links, after forwarded links.
- ANIM-R070 — replays retained poses, checks selected variation, dynamic attributes and connected misses.

## Parity Notes

New MDG syntax with no legacy equivalent. Existing unselected iterators retain their semantics.

## Open Questions

None.

## Changelog

- 2026-12-23 — SPEC-1030 permits component selection after resampling.

- 2026-12-18 — Proposed five component selectors for the pendulum and independent channels of motion.
- 2026-12-18 — Approved under ADR-0009 after self-review and independent approval. Selecting before inversion preserves unrelated singular scales. Keep existing lexical error precedence, connection timing and retention limits.
- 2026-12-18 — Implemented contextual operands, selected pose sampling and retained variation analysis. Added tagged coverage for ANIM-R067 through ANIM-R070.
- 2026-12-18 — Verified by independent conformance review, both repositories’ checks and workspace traceability. The projected pendulum retained identical bone matrices across 513 seeks.
