---
id: SPEC-0880
title: Inverse transformation tracks
status: Verified
owners: [core]
created: 2026-12-17
updated: 2026-12-18
---

# Inverse transformation tracks

## Summary

Apply the inverse of a track pose at the current sample or index.

## Motivation

Use one authored phase for both sides of a conjugation. Clockwork motion can then reuse a single tilt and phase without repeating signed angles.

## Goals and Non-goals

Support ordinary and spline-generated tracks, including rigid playback. No reverse playback, powers, new time variables or changes to legacy unmarked tracks.

## Terminology

A timed attachment is a colon outside iteration. An indexed clause is a star or a colon paired with a preceding star.

## Requirements

- **ANIM-R055** (MUST) Parse a single optional tilde on either iterator clause and preserve the modifier through AST, lowering and IR validation.
- **ANIM-R056** (MUST) Invert each consumed pose as defined below in geometry and nested track collection, preserving sample order and index pairing.
- **ANIM-R057** (MUST) Diagnose noninvertible poses and continuous scale crossings under the rules below.
- **ANIM-R058** (MUST) Replay retained inverse attachments with the same sample-then-invert semantics and conservative bounds, preserving deterministic seeks and unchanged geometry uploads.

## Grammar and Interface

    iterator_clause = ( ":" | "*" ) , [ "~" ] , ident ;

SPEC-0910 permits a component operand in place of ident. Invert the selected pose and check its scale.

Whitespace follows ordinary token rules. Tilde is punctuation. The operator is confined to iterator clauses. Missing names and doubled tildes fail with LANG-E014 at the offending token. Other misplaced tokens use standard syntax diagnostics.

## Semantics

Resolve the same named track once per existing collection cache. Each clause acts independently. Indexed clauses invert the selected frame, preserving count, order and missing-index behavior. For timed attachments sample with the existing clamp, interpolation and SLERP first, then invert. This makes adjacent forward and inverse attachments cancel even between keys. A nested track constructed from indexed frames is subsequently interpolated normally.

For position p, normalized quaternion q, uniform scale s and additive color and weight vectors, use conjugate(q), reciprocal scale, position -rotate(conjugate(q),p)/s and componentwise negated color and weight. Apply as an ordinary track frame. Material patches remain outside track composition. Preserve parent transform order. Retained playback must store inverse intent and sample original keys. Bound inverse scale by [1/maxScaleSigned,1/minScaleSigned] and position magnitude by original maximum position norm divided by minimum absolute scale. Attribute magnitude and variation bounds stay unchanged. Existing strict retention guards still apply.

## IR Mapping

Optional readonly inverse?: boolean on AST and SceneDef v1 RuleIterator. Omit on ordinary source. Absent or false means forward. Nonboolean values fail IR-E002 at the property. No new public draw command.

## Errors and Edge Cases

Empty tracks contribute no transform or iterations as before. Unknown tracks keep EVAL-E006. Invalid quaternions use ANIM-E004. Reject zero, nonfinite or unrepresentable reciprocal scale, or nonfinite inverse position or attributes with ANIM-E007. For timed inverse attachments validate the source scale sequence once before use, rejecting any adjacent sign change with ANIM-E007 because linear interpolation crosses zero. Indexed clauses validate only consumed keys. Negative nonsingular scales are invertible, subject to existing renderer restrictions.

## Acceptance Criteria

Given a translated, scaled rotation with additive attributes, when paired with its inverse at arbitrary times, then the original frame is recovered to floating-point tolerance. Given star inversion, when iterating a two-key path, then emit the inverse first pose first. Given a timed positive-to-negative scale track, when evaluating even at time zero, then reject inversion. Given a retained rotating offset, when seeking between keys, then match direct evaluation without reupload.

## Test Plan

Library test/conformance/animation/inverse.test.ts covers ANIM-R055 tokenizer, spans, malformed syntax and JSON round trip, ANIM-R056 noncommuting and nested poses and paired indices, ANIM-R057 diagnostics, ANIM-R058 bounds, fractional seeks and uploads. Compare pendulum poses separately without binding tests to gallery content.

## Parity Notes

New MDG extension. No legacy syntax or file changes.

## Open Questions

None.

## Changelog

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-17 — Proposed inverse clauses for symmetric track composition.
- 2026-12-17 — Approved under ADR-0009 after self-review and independent approval. Invert after sampling to preserve cancellation between keys without changing interpolation.
- 2026-12-17 — Implemented ANIM-R055 through ANIM-R058 with cached timed inverse views and direct per-index inversion.
- 2026-12-17 — Verified by independent conformance review, six tagged tests, both repository checks and Chromium gallery playback. All 33 pendulum orientations match the earlier version within 8e-16 quaternion distance up to sign.
