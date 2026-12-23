---
id: SPEC-1030
title: Uniform arc-length resampling of tracks
status: Verified
owners: [core]
created: 2026-12-23
updated: 2026-12-23
---

# Uniform arc-length resampling of tracks

## Summary

Use `* resample(PATH, 48)` to place objects at equal distances along
the sampled 3D polyline. A timed attachment can use the same poses.

## Motivation

Source keys may encode speed, pauses or uneven tessellation. Authors need
predictable rivet counts and spacing independent of those choices.

## Goals and Non-goals

Reuse existing iterator, track and playback semantics. No curve smoothing,
tangent generation, spacing or density arguments, or intersection syntax.

## Terminology

A key is a full local pose. A site is an indexed placement. M counts intervals.
Closure describes endpoint positions. Cyclic describes playback.

## Requirements

- **ANIM-R075** (MUST) Parse contextual resample operands, bind numeric interval counts, and validate and round trip their SceneDef v1 representation.
- **ANIM-R076** (MUST) Generate equally spaced poses by cumulative 3D distance using the interpolation, tie and endpoint rules below.
- **ANIM-R077** (MUST) Expose distinct seam sites for indexed consumers and preserve the return key for timed reads and named forwarding as specified below.
- **ANIM-R078** (MUST) Reuse each immutable resampling by source identity and count within an evaluation pass, with the specified budget, diagnostic and composition behavior.
- **ANIM-R079** (MUST) Replay timed results with deterministic local clocks, live suffix constraints and SPEC-0820 retained geometry behavior.

## Grammar and Interface

    operand = path_operand | component, "(", path_operand, ")" ;
    path_operand = ident | "resample", "(", ident, ",", numeric_value, ")" ;

Extend SPEC-0010 iterator operands after * or : and optional ~. Lowercase
resample is contextual only before a left parenthesis. Bare identifiers
keep their meaning. Accept one named source and a positive safe integer M
(literal or numeric parameter). No recursive resampling expressions.
Use named intermediate tracks for additional operations. Connection guides
remain identifiers.

## Semantics

Resolve the source once in the current evaluation pass. Use all stored keys,
including any return key, in order. Resolve each key as an indexed pose
including the source's own connections. This explicitly bakes a polyline of
solved poses. To enforce a live constraint between new keys, resample the
driver and put the link after the operand. Apply an enclosing component
selector, inversion and suffix links in existing order to the resampled
track. Measure before any caller transforms or local time offsets.

Accumulate Euclidean XYZ segment lengths. For positive total length L, store
M + 1 keys at distances i L / M for i = 0 through M. Preserve the exact
first and last poses. For interior distances choose the first positive-length
segment whose cumulative end reaches the target. At an exact interior tie
use the arriving pose. Treat a segment end within 4 × Number.EPSILON
times the target distance as an exact tie to absorb rounding. Skip
zero-length segments, allowing the last coincident
pose to start the next nonzero segment. Use SPEC-0570 shortest-path quaternion
SLERP and linear position, scale, color and weight interpolation. Empty input
produces no keys. A nonempty track with zero total length produces its first
pose once. Use a monotone scan with O(N + M) work for N resolved input keys.

When L > 0 and endpoint distance is at most 1e-10 times L, omit key M
for star and paired-index reads only. This avoids duplicate placements
including for accumulated rotations. Other paths expose M + 1 sites. Never
invent a closing edge. A cyclic track with endpoint separation above the tolerance
keeps both sites. Other coincident sites, including self-crossings, remain.
Ordinary tracks keep all existing indexed reads. Missing paired indices
still contribute no transform.

Timed reads interpolate the stored keys at the source rate, retaining
clamp or cyclic behavior. M intervals at rate F take M/F seconds, so changing
density can change duration. The original source stays unchanged. A named
rule whose sole clause is a plain star resample (no inverse, component or
links) and sole body item is an uncontinued empty FRAME {} forwards the
resampled track, including its site policy and rate. SPEC-0890 pure linked
forwarders also retain the site policy. An explicit rule fps overrides the
forwarded rate and cyclic can opt into looping. Other bodies collect ordinary
keys from visited sites under the existing rules. A guide uses the entire
stored polyline. Local sample clocks affect timed reads only.

Cache before applying clause-specific selectors, inversions, links or
clocks. Scope reuse to one evaluation pass, including nested rule calls.
Do not reuse across parameter changes or scene compilations. Reuse keys
in retained replay. Preserve bounds, seek errors and camera safety checks.

## IR Mapping

Add optional RuleIterator.intervals to the public AST (spanned NumberLiteral
or ParamReference) and SceneDef v1 (bound number). Keep the original name,
component, inverse, links and iterator span from operator through closing
delimiter or last suffix. Omit intervals otherwise. Site counts and cached
tracks are private. No new runtime methods or draw commands.

## Errors and Edge Cases

Malformed calls and unsupported nesting use LANG-E014 with existing lexical,
directive and string error precedence. Invalid literal or bound counts use
LANG-E013 at the argument. Use SPEC-0025 parameter errors. Invalid IR counts
or empty resampled names use IR-E002. Unresolved tracks use EVAL-E006 and
recursive collection uses EVAL-E003. Before allocating output require
M + 1 <= min(maxiter, 1000000) even for closed or degenerate inputs, following
the spline budget. Fail with EVAL-E011 on excess. Reject nonfinite distances,
totals or pose channels with EVAL-E008. Preserve source, quaternion, inverse
and connection errors. No extrapolation across gaps or discarded keys.

## Acceptance Criteria

Given X coordinates 0, 1, 4 and 10, when M is 5 then placements are
0, 2, 4, 6, 8 and 10. Given a closed square and M = 4, when iterated then
four sites appear. When read by time at 1 Hz then the last interval returns
to the start at four seconds. Given a stationary track with changing angles,
when resampled then only the first pose remains.

Given multiple consumers of one track, when requested with equal counts
then generated keys are shared. When counts differ then the results stay
independent. Given a resampled driver with a live link, when seeking between
keys under two clocks then each pose matches direct evaluation and rigid
geometry uploads once.

## Test Plan

Library-owned test/conformance/animation/resample.test.ts under SPEC-0790.

- ANIM-R075 — contextual syntax, spans, parameters, malformed inputs and JSON.
- ANIM-R076 — uneven segments, corners, all pose channels, pauses and empty paths.
- ANIM-R077 — seam placement, forwarding, timed returns and paired indices.
- ANIM-R078 — cache identity, budgets, diagnostics, selection and connection ordering.
- ANIM-R079 — retained replay, seek order, reverse offsets and live constraints.

## Parity Notes

New MDG operation with no legacy equivalent. Plain track reads are unchanged.

## Open Questions

None for this increment.

## Changelog

- 2026-12-23 — Proposed explicit equal-distance resampling and separate site and playback endpoints.
- 2026-12-23 — Approved under ADR-0009 after self-review and independent approval. Separate indexed sites from playback keys to preserve the closing interval. Reuse spline output limits.
- 2026-12-23 — Approved a numerical clarification under ADR-0009 after reproducing an exact tie rounded beyond a pause at distance 7 of 25. Preserve arriving attributes within a relative floating-point tolerance.
- 2026-12-23 — Implemented contextual operands, pass-local caching, distance interpolation and closed-site forwarding. Independent conformance review and all 14 focused regressions passed.
- 2026-12-23 — Verified by npm run check (1217 passed, 18 skipped), matching ESM and UMD geometry across four counts and seven times, and an independent 500-path numerical check.
