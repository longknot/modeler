---
id: SPEC-1020
title: Local frame sampling and cyclic tracks
status: Verified
owners: [core]
created: 2026-12-23
updated: 2026-12-23
---

# Local frame sampling and cyclic tracks

## Summary

[SPEC-1030](1030-track-resampling.md) — Keep local clocks independent of resampling and retain the closing key for playback.

Invoke a rule at a fractional frame offset, optionally in reverse. Opt a named
track into cyclic timed sampling using its existing closing key.

## Motivation

Six phase variants of a linkage can use one set of driver keys. The chassis
and the other legs keep their own clocks.

## Goals and Non-goals

Support hierarchical playback, including retained bones and constraints.
Keep scene playback, indexed construction and selector order intact. No
automatic endpoint synthesis, normalized phase, speed controls or mesh instancing.

## Terminology

A clock maps scene seconds to local seconds. A key is a stored FRAME.
The final key of a cyclic track closes its last interpolation interval.

## Requirements

- **ANIM-R071** (MUST) Parse contextual sample calls and cyclic headers with spans, bind numeric offsets and round trip their validated SceneDef v1 representation.
- **ANIM-R072** (MUST) Compose scoped clocks for rule invocations in either traversal order, including nested calls, repeats and timed attachments, while preserving indexed expansion.
- **ANIM-R073** (MUST) Wrap cyclic timed track reads before interpolation and constraint resolution according to the interval and forwarding rules below.
- **ANIM-R074** (MUST) Replay scoped reads and connection checks at the correct local times across deterministic seeks and playback with SPEC-0820 retention and failure behavior.

## Grammar and Interface

    sample_call = "sample", "(", ident, ",", [ "reverse" ], numeric_value, ")", [ shape ] ;
    ordinary_rule = "rule", ident, { iterator_clause }, [ numeric_value ],
                    [ "fps", numeric_value ], [ "cyclic" ], [ "rigid" | "dynamic" ], shape ;
    spline_rule = "rule", ident, [ "fps", numeric_value ], [ "cyclic" ], "spline",
                  "{", timed_frame, timed_frame, { timed_frame }, "}" ;

Extend rule_ref in SPEC-0010 with sample_call including repeat targets and
continuations. Keywords are contextual lowercase. Bare sample is still a
rule name. The target is an exact rule name. The optional shape has the same
local effect as an ordinary invocation body. Use ordinary signed numbers
or numeric parameters per SPEC-0025.

## Semantics

Start with the identity clock. At sample(R,d) apply d/F + parentTime,
or d/F − parentTime for sample(R,reverse d). F is scene fps or 24, regardless
of individual key rates. Compose before clamping or wrapping. Apply this
clock to R's timed attachments and those of descendants in its expansion.
Preserve the caller's spatial pose, selection, limits and traversal semantics.
Returning or continuing from a pose never transfers the callee's clock.
Sibling calls and other passes stay independent.

Track definitions are collected once by name per pass from an identity root
clock. A sample call inside construction scopes the invoked child as usual.
A reader's clock changes when it reads the resulting named track. It does
not change how that track is built. Stars and paired attachments keep their
stored indices, including the closing key except for closed resampled
sites under SPEC-1030. Timed reads use each track's rate.
Existing retention restrictions on time-dependent key construction remain.

For N >= 2 cyclic keys and local seconds s, use the Euclidean remainder
of s × trackRate modulo N − 1 as the fractional key index. Interpolate up
to key N − 1, returning key zero at exact wraps even if endpoints differ.
To absorb seconds-to-frame rounding, treat indices within
min(1e-8, 4 × Number.EPSILON × max(1, abs(s × trackRate))) frames
of either seam as key zero. No extra closing interval. Authors choose matching endpoints for smooth loops.
Empty and singleton tracks retain existing behavior. Unmarked tracks clamp.
Cyclic applies to the named track, including spline and direct camera or target
tracks. Components, inverses and link suffixes preserve the driver policy.
A pure connected forwarding rule per SPEC-0890 inherits cyclic from the driver
or can opt in itself. Other newly collected tracks require their own marker.
Wrapping never affects indexed reads, the timeline duration or the guide search.

Retained bindings keep clock and track together. Distinct clocks may share
immutable frames but must resolve live connections independently, including
empty drawing bodies. Preserve interpolation before link solving. Do not
rebuild rigid geometry on seek or bypass existing conservative safety proofs.

## IR Mapping

Rule.cyclic?: true in AST and SceneDef v1. A sample invocation is a command
named for its target with optional sample metadata containing offset (spanned
NumberLiteral or ParamReference in AST, finite number after lowering) and
reverse (required boolean). Its span covers the call and optional body.
Omit both additions on unchanged syntax. No clock data in output frames.

## Errors and Edge Cases

Use LANG-E014 for missing delimiters, targets or numeric values, with existing
lexer, directive and string precedence. Use existing rule-header syntax errors
for misplaced cyclic. Apply ordinary numeric parameter diagnostics. Invalid
sample metadata, empty sampled names, sampled spline keys or invalid cyclic
flags use IR-E002. An unresolved sampled rule, including an unshadowed
drawable, uses EVAL-E006. Nonfinite composed clock or cyclic index arithmetic
uses EVAL-E008. Preserve ANIM-E008 for missed links. Conservatively reject
retained look-at plans involving cyclic camera or target tracks with ANIM-E005
because the finite interval proof does not cover subsequent cycles.

## Acceptance Criteria

Given scene fps 2 and a 4 Hz track, when an invocation advances by 0.5
frames then it starts at key 1. Given nested reversed calls, when sampled
then both signs compose before boundary handling and siblings are unchanged.
Given three cyclic keys, when read at −0.5 frames then interpolate keys
1 and 2 equally. When iterated then all three keys remain available.
Given two phases of a linked rigid part, when seeking backward and forward
then both match reference evaluation with one geometry upload. Given a
missed link at just one clock then the seek fails even for an empty body.

## Test Plan

Library-owned test/conformance/animation/local-sampling.test.ts under SPEC-0790.

- ANIM-R071 — parse, lower, validate JSON and diagnose malformed input.
- ANIM-R072 — evaluate offsets, mixed rates, nested reversal, traversal and indexed calls.
- ANIM-R073 — sample negative and exact wraps, splines, short and connected tracks.
- ANIM-R074 — compare reference and retained poses, upload counts and missed links on seek.

## Parity Notes

New MDG features. Legacy unmarked tracks retain clamping.

## Open Questions

None for this increment.

## Changelog

- 2026-12-23 — SPEC-1030. Keep local clocks independent of resampling and retain the closing key for playback.

- 2026-12-23 — Proposed frame offsets and inferred cyclic intervals for shared linkage motion.
- 2026-12-23 — Approved under ADR-0009 after self-review and independent spec review. Scene-frame units keep differently sampled descendants synchronized. Clock-specific bindings preserve shared track storage and rigid playback.
- 2026-12-23 — Approved numeric clarification under ADR-0009 after review reproduced a one-frame wrap at 49 Hz. Bound the rounding tolerance to preserve nearby fractional reads.
- 2026-12-23 — Implemented contextual calls, clock-aware track bindings and cyclic reads. All 13 focused tests passed, including profile clock propagation and wrap regressions. Independent conformance review passed.
- 2026-12-23 — Verified by npm run check (1203 passed, 18 skipped), matching ESM and UMD geometry for the README example, and 1153 retained samples comparing a single-cycle linkage to all six original drive definitions.
