---
id: SPEC-0900
title: Closest point on a guide
status: Verified
owners: [core]
created: 2026-12-18
updated: 2026-12-18
---

# Closest point on a guide

## Summary

Extend SPEC-0890 with a one-argument connection that returns the guide pose closest to the driver position.

## Motivation

Projecting a circular track onto a diameter lets its guide encode a pendulum angle at each end. Composing the inverse of the matching unrotated projection keeps the pivot fixed.

## Goals and Non-goals

Use the existing connection timing, pose interpolation, and retention contracts. Exclude analytic spline projection, implicit closing segments, and history-dependent branch selection.

## Terminology

A projection is a connection with an omitted radius. A candidate is a point on the open polyline of expanded guide keys in shared local coordinates.

## Requirements

- **ANIM-R064** (MUST) Parse, lower, validate and round trip radius-free connections as specified below, preserving explicit zero as a distance constraint.
- **ANIM-R065** (MUST) Select the nearest 3D candidate on the whole guide and interpolate its full pose with deterministic traversal ties and the diagnostics below.
- **ANIM-R066** (MUST) Apply projection with SPEC-0890 indexed and live timing, composition, chaining and retained replay, including deterministic out-of-order seeks without reuploading unchanged geometry.

## Grammar and Interface

    link = ":", "connect", "(", ident, [ ",", numeric_value ], ")" ;

This replaces only the link production of SPEC-0890. A supplied comma requires a radius. The contextual keyword, spans, source ordering, parameter binding and two-argument semantics remain unchanged.

## Semantics

At each evaluated link with no radius, minimize Euclidean distance from the current origin to all guide segments. Project onto each segment's supporting line and clamp its fraction to [0,1]. For zero-length segments use fraction zero. A singleton returns its own pose. Select the least distance, breaking ties by earliest segment and then earliest fraction. Use double precision. Treat distances within 16 times machine epsilon times the larger distance as tied, retaining the earlier candidate. Interpolate the winning segment's complete pose using SPEC-0890 (including shortest-path quaternion interpolation, scale, color and weight). Use the exact endpoint pose for fractions zero and one.

Use the same driver sampling, inverse, forwarding, indexed guide expansion, frame replacement, local composition and retained analysis as a fixed-length link. Sample a live driver before projecting, including between driver keys. A nonempty finite guide can give a closest point even when the driver lies off the guide. Explicit zero continues to require coincidence under SPEC-0890.

## IR Mapping

In the public AST and SceneDef v1 omit the radius property for projections. All other fields follow SPEC-0890. When present the IR radius remains a finite nonnegative number. No new runtime method.

## Errors and Edge Cases

Malformed calls (including a trailing comma) use LANG-E014. Invalid serialized radii including null use IR-E002. An evaluated empty guide reports ANIM-E008 with its name. Nonfinite coordinates, unrepresentable segment lengths, distances or interpolated results report EVAL-E008. Other SPEC-0890 errors and empty driver behavior remain in force.

## Acceptance Criteria

Given both connect(G) and connect(G, 0), when serialized then only the second has a numeric radius and only the second requires a zero-distance hit.

Given a multi-segment guide, when a later segment is nearer then its interpolated pose wins. When two segments are equally near the earlier wins. Given an empty guide, when projected onto then ANIM-E008 names the guide.

Given driver keys beyond opposite ends of a guide, when seeking between keys then the current driver position is projected before clamping. Repeated seeks match reference evaluation with one retained upload.

## Test Plan

Library test/conformance/animation/connect.test.ts under SPEC-0790:

- ANIM-R064 — preserves omitted radius through parsing and SceneDef round trips.
- ANIM-R065 — projects onto the closest segment and interpolates its pose. Exercise clamps, ties, degeneracy and errors.
- ANIM-R066 — projects after sampling, composes links and replays retained seeks. Check the fixed pivot pendulum.

## Parity Notes

An additive operation with no legacy equivalent. Existing explicit radii retain their meaning.

## Open Questions

None.

## Changelog

- 2026-12-18 — Proposed for geometric control of animation from a sampled guide.
- 2026-12-18 — Approved under ADR-0009 after self-review and independent approval. Optional radius preserves fixed-distance calls and gives projection distinct semantics from zero. Aligned the main grammar production.
- 2026-12-18 — Implemented projection through the existing track sampler. Independent conformance review passed after testing distant drivers and intersecting segments with distinct poses.
- 2026-12-18 — Verified all three requirements with seven tagged tests, the library check, workspace traceability, retained full-scene seeks and a software Chromium video of the projected pendulum.
