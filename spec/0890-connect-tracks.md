---
id: SPEC-0890
title: Distance-constrained track sampling
status: Verified
owners: [core]
created: 2026-12-17
updated: 2026-12-18
---

# Distance-constrained track sampling

## Summary

Resolve a link of fixed length from a driver to the first point in traversal order on a sampled guide.

## Motivation

Cranks, pistons and curved guides need a geometric constraint at playback time. Interpolating solved destinations alone introduces gaps between keys.

## Goals and Non-goals

Provide a deterministic local track operation, including chained links and retained seeks. No constraint graph, automatic branch continuation, rod alignment, analytic recovery of a curve from its samples, or changes to ordinary track interpolation.

## Terminology

A link modifies the preceding named driver clause. The driver and guide use the same local coordinates before application to the caller. A forwarding rule exposes a constrained track without baking its output positions.

## Requirements

- **ANIM-R059** (MUST) Parse contextual connect suffixes including numeric parameters, preserve order and spans, lower and validate the representation below and round trip it through SceneDef v1 JSON.
- **ANIM-R060** (MUST) Return the first 3D sphere intersection and interpolated guide pose using the geometric semantics below, independently of guide rate once sampled.
- **ANIM-R061** (MUST) Apply links in geometry and track collection, including indexed, paired, timed, chained and forwarding uses with the timing and local-frame rules below.
- **ANIM-R062** (MUST) Diagnose invalid references, missing hits and invalid numeric inputs as specified without substituting a pose or dropping a key.
- **ANIM-R063** (MUST) Replay live solutions deterministically on retained seeks without rebuilding or reuploading unchanged geometry, with conservative guide bounds and typed sampling errors.

## Grammar and Interface

    iterator = ( "*" | ":" ), [ "~" ], ident, { link } ;
    link = ":", "connect", "(", ident, ",", numeric_value, ")" ;

SPEC-0910 permits component selection on the named driver, before clause inversion and suffix links.

SPEC-0900 extends this production with an optional radius. The sphere intersection rules below apply when the radius is supplied.

Lowercase connect followed by a left parenthesis is contextual. Bare connect remains a legal track name. No star or tilde on the link itself. Whitespace follows the normal lexer. Numeric values accept signed literals and unsigned numeric parameter references under SPEC-0025. A radius is a nonnegative finite Euclidean length in local units, never time or arc length.

## Semantics

For forwarding rules only, the following driver rate and solve-after-sampling rules take precedence over SPEC-0070 ANIM-R006 and ANIM-R007 and SPEC-0040 EVAL-R015. For live connections SPEC-0160 permits a query-time ANIM-E008 failure before submission. All other retention proofs remain required.

Resolve the driver by the usual clause rules (including any inverse). For each link use its current position as center. Visit the guide's expanded keys as an open polyline in authored order. Use the first intersection in increasing segment index then increasing fraction in [0,1]. Include the starting point, endpoints, tangencies, zero radius, and stationary or singleton points on the sphere. Do not join last to first implicitly. Use ordinary double precision with scale-relative roundoff tolerance at boundaries. Interpolate the complete guide frame as in SPEC-0070 and SPEC-0570 at the winning fraction. Replace the driver pose with that frame, including orientation, scale and additive attributes. Repeat for further links. Apply the result once to the incoming frame using ordinary track composition. A guide that is itself connected supplies all its resolved indexed keys before searching. Hits need not be continuous across branch changes.

In indexed uses solve from the selected driver key. Preserve count, missing paired index and empty driver behavior. For a live colon outside iteration, sample the driver at t first and then solve. No previous seek state is consulted. For example, a sampled circle still follows its chords between keys.

When collected as a named track, a rule with exactly one linked star iterator and only an empty FRAME {} command forwards that live constrained track. It inherits the driver's rate unless the forwarding rule specifies fps, which retimes the same keys. Star consumers still get the resolved keys. Inverse consumers invert the solved pose. Other rule bodies and nested expansions collect ordinary frames with ordinary interpolation and retention limits. Empty guides cannot satisfy an evaluated link.

Conservative retained analysis uses the last guide's full pose range for attributes, scale and position, including existing inverse scale checks on that range. Connected tracks may jump, so decline retained look-at proofs involving connected camera or target tracks under the existing strict retention failure. Preserve existing profile, geometry, capacity and mixed-part restrictions.

## IR Mapping

Optional RuleIterator.connections is a nonempty ordered array. AST entries carry name, radius (number or parameter name string) and span from the colon through the closing parenthesis. IR entries carry a nonempty guide name and resolved finite nonnegative numeric radius. Omit connections on ordinary iterators. No new public runtime method.

## Errors and Edge Cases

Malformed syntax uses LANG-E014, lexically nonfinite numbers retain LANG-E012, negative literal or bound radius LANG-E013 and existing parameter binding errors, malformed IR IR-E002. Unknown rules use EVAL-E006 and cycles EVAL-E003. A sampled origin with no hit, including an empty guide, reports ANIM-E008 with the guide name. Nonfinite geometry or an unrepresentable result reports EVAL-E008. Existing invalid quaternion and inverse diagnostics apply. Resolve misses on demand, including while collecting indexed output. Live misses during retained seek surface as ModelerError with ANIM-E008 before submission. A later valid seek is independent. Existing evaluator depth and track budgets apply.

## Acceptance Criteria

Given a segment from -2 to 2 along X and a unit sphere at zero, when traversal reverses, then the selected X changes from -1 to 1. Given the midpoint of a guide with a 90 degree turn, when tangent there, then orientation is halfway. Given a two-key driver and straight guide, when seeking between keys, then the distance is the specified radius even if endpoint interpolation would shorten it. Given a miss, then report a diagnostic. Given ordinary syntax, then preserve existing behavior.

## Test Plan

Library test/conformance/animation/connect.test.ts covers ANIM-R059 syntax, parameters and JSON, ANIM-R060 geometry and orientation, ANIM-R061 local composition and live/indexed timing, ANIM-R062 diagnostic cases and ANIM-R063 seek parity, recovery after a failed seek and uploads.

## Parity Notes

New operator with no legacy equivalent. No legacy corpus changes.

## Open Questions

None.

## Changelog

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-18 — Extend connections with closest-point projection under SPEC-0900.

- 2026-12-17 — Proposed after the isolated first-hit experiment. Keep the driver clock independent of the guide sampling rate.
- 2026-12-17 — Approved under ADR-0009 after self-review and independent approval. Explicit forwarding retains the distance constraint between keys and clarifies precedence over ordinary baking.
- 2026-12-17 — Implemented contextual links, live forwarding, guide intersection and retained diagnostics. Independent review passed after tangent and empty-output seek regressions were fixed. Clarified existing lexer diagnostic precedence.
- 2026-12-17 — Verified ANIM-R059 through ANIM-R063 with 12 tagged tests, library and playground checks, workspace traceability, retained playback and a browser test of the two-spline Motion sample.
