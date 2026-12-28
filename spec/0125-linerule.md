---
id: SPEC-0125
title: Line Profile Rule
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-28
---

# SPEC-0125 — Line Profile Rule

## Summary

SPEC-0440 extends BEVEL support to capped compound contours, including concave glyph boundaries, holes and islands; the other straight-sweep restrictions remain.

SPEC-0430 extends this contract with optional BEVEL metadata and convex profile bevels. Zero-length beveled segments reject GEO-E005 rather than being skipped; SPEC-0440 adds topology-preserving compound bevel support.

Defines how `linerule` supplies a reusable local line-profile template for segment
geometry, how `CLOSE` closes a profile loop, and how path-aware `CAP` fills the
open ends of an extruded path. This is a new feature; endpoint-aware legacy
profile evaluation is intentionally not used.

## Motivation

The original project used a line rule to generate a cross-section that was
extruded between consecutive line frames. v2 currently ignores `linerule` and
always generates a fixed-width quad. A reusable local profile preserves the
useful modeling concept while keeping evaluation deterministic and cacheable.

## Goals and Non-goals

**Goals**

- Evaluate a line rule once per time sample as a local template.
- Preserve open and closed line profiles without imposing a minimum point count.
- Add an optional `CLOSE` marker for profile loops.
- Add optional, path-aware `CAP` end fills.
- Keep geometry deterministic and independent of segment order.
- Preserve the current fixed-quad behavior when no `linerule` is declared.

**Non-goals**

- Endpoint-aware or per-segment profile evaluation.
- `SLINETO`/`BLENDTO` profile alignment details.
- Custom cap shapes/rules.
- Caps for non-planar or self-intersecting profiles.
- Replacing the existing fixed-width segment path when no `linerule` is present.

## Terminology

| Term | Meaning |
| --- | --- |
| Line profile | A local polygon/polyline produced by the `linerule`. |
| Profile pass | Evaluation of the line rule into a local template. |
| `CLOSE` | Profile marker that closes the point loop. |
| `CAP` | Profile marker that requests path-end fills. |
| Path | A contiguous run of segments with the same path id. |
| Cap | A filled profile surface at a path start or end. |

## Requirements

- **GEO-R010** (MUST) A non-null `SceneDef.settings.linerule` MUST be evaluated
  as a local profile template at `options.t`, once per evaluated stream, not
  once per segment. With no `linerule`, segment geometry MUST retain the current
  fixed-width quad behavior.
- **GEO-R011** (MUST) The profile pass MUST collect `VERTEX` emissions in source
  order as local points with position, normal, color, and weight. It MUST ignore
  segment, isosurface, light, camera, and frame-capture output.
- **GEO-R012** (MUST) The evaluated profile MUST be exposed as optional
  `CommandStream.lineProfile`; it MUST NOT be stored in `SceneDef`. The profile
  point count MUST NOT have a minimum; zero or one point produces no segment
  surface.
- **GEO-R013** (MUST) A `CLOSE` marker in a profile rule MUST set the profile
  closed state and MUST NOT emit a profile point. It is idempotent and is a
  no-op outside profile evaluation. The default profile state is open.
- **GEO-R014** (MUST) For each segment, the local profile MUST be transformed by
  the `from` and `to` frames and corresponding points connected. An open profile
  connects adjacent points only; a closed profile also connects the last point
  to the first. Fewer than two profile points produce no triangles.
- **GEO-R015** (MUST) Segment commands MUST support an optional non-negative
  `path` id. When any line profile is active—`settings.linerule` is non-null or
  any IR `CommandInvocation` with a present `profile` exists in a rule reachable
  from `settings.startshape` through command invocations, without depending on
  what is emitted at `t` (`SPEC-0126`)—the evaluator MUST assign a new path id
  for `MOVETO`, `AMOVETO`, `NEWLINE`, and
  `RESET`; `PUSH`/`POP` and ordinary transforms do not break a path. Path ids
  MUST be monotonic in stream order and MUST NOT reappear after a later path id.
  A malformed path sequence is `GEO-E006`. When no line profile is active,
  segment commands MUST NOT gain a path id.
- **GEO-R016** (MUST) A `CAP` marker MUST request caps for every path whose
  segments all use that profile; with multiple profiles, `SPEC-0126` `GEO-R023`
  decides mixed-profile paths. Caps are placed only at the first segment’s
  `from` frame and the last segment’s `to` frame; internal joins are not capped.
  `CAP` is a no-op outside profile evaluation, requires `CLOSE`, and has no
  effect when fewer than three profile points exist. `CAP` without `CLOSE` is
  `GEO-E005`.
- **GEO-R017** (MUST) Caps MUST triangulate the closed profile deterministically
  using ear clipping. The profile MUST be planar and simple; a non-planar,
  self-intersecting, or otherwise untriangulable profile with `CAP` is
  `GEO-E005`. Start and end caps MUST use opposite winding appropriate to the
  path direction.
- **GEO-R018** (MUST) Side and cap vertices MUST use the endpoint frame’s
  transformed profile positions. Their color and weight MUST be the componentwise
  sum of the endpoint frame and the corresponding profile point. Their bone MUST
  be the endpoint frame’s bone. An unknown `linerule` is `EVAL-E009`; a non-finite
  profile point is `GEO-E005`.
- **GEO-R019** (MUST) Profile weight channels MUST remain generic additive
  attributes. The core MUST NOT assign texture-mapping semantics to them; hosts
  MAY interpret `u`/`v`/`H`/`L` as texture coordinates or other attributes.
- **GEO-R020** (MUST) In this revision, profiled extrusion applies only to
  `LINETO` and `ALINETO`. `SLINETO`, `BLENDTO`, and `AMOVETO` retain their
  existing geometry behavior; paths containing those commands do not receive
  caps.
- **GEO-R021** (MUST) The profile pass MUST use independent RNG, selector, hash,
  and frontier state from the geometry pass, reset from the same seed. Geometry
  selection MUST NOT affect profile generation and vice versa.
- **GEO-R115** (MUST) For a single closed loop passing GEO-R017 validation,
  use the checked Earcut layout below when eligible. Preserve the existing
  first-ear layout for other single loops and if the checked layout fails.

## Grammar and Interface

```ebnf
profile_command = "CLOSE" | "CAP" | ... ;
```

`CLOSE` and `CAP` are accepted inside rule bodies as profile markers. They are
inert in ordinary geometry, light, and camera passes.

```ts
export interface LineProfilePoint {
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly color: Vec4;
  readonly weight: Vec4;
}

export interface LineProfile {
  readonly points: readonly LineProfilePoint[];
  readonly closed: boolean;
  readonly cap: boolean;
}

export interface CommandStream {
  readonly irVersion: 1;
  readonly commands: readonly Command[];
  readonly lights?: readonly Light[];
  readonly camera?: CameraPose;
  readonly lineProfile?: LineProfile;
}
```

The segment command defined by `SPEC-0030` gains one additive field:

```ts
readonly path?: number;
```

## Semantics

- The profile is evaluated in a canonical local frame; endpoint frames apply
  afterward.
- `CLOSE` adds the last→first profile edge for two or more points. It does not
  cap the extruded path.
- `CAP` fills the first and last profile surface of each path. It does not
  affect profile closure.
- `CAP` with an open profile is an error, not an implicit close.
- A path is a contiguous segment run with the same path id. Segments without a
  path id form independent paths only for backward-compatible fixed-quad
  geometry; `CAP` requires explicit path ids.
- The profile pass is independent of geometry state and is sampled once per `t`.
- Caps use ear clipping; profile point order defines the polygon boundary.
- Side and cap colors/weights are endpoint-context plus profile-point offsets.
  This preserves additive color/weight behavior and lets hosts use weight channels
  as UVs or other attributes. Bone remains endpoint-owned.
- `SLINETO` and `BLENDTO` profile alignment remain deferred; their existing
  segment behavior is unchanged until a later spec.

### Single-loop cap layout

A fan of long diagonals can multiply triangle intersections in downstream
solid operations. For each single-loop cap, including inset bevel rings,
use the existing dominant-axis projection and simplicity, planarity and
area checks before selecting diagonals. A loop is eligible exactly when

- it has at least five vertices,
- every consecutive triple including wraparound has projected cross product
  greater than 1e-12 after orienting the loop counterclockwise, and
- all four color and all four weight components are equal across the loop
  by numeric equality. Changing diagonals could otherwise change interpolation.

Pass the projected coordinates in original order, no holes and the absolute
projected area to the candidate generation and validation steps of
SPEC-1230 GEO-R091 through GEO-R093. Require n − 2
positively oriented triangles with the original boundary, paired internal
edges and checked area. Only interior diagonals and triangle order may change.
Keep the original point references, cap normal and endpoint winding.
If no checked layout succeeds, or the loop is ineligible, scan from the
first remaining vertex in counterclockwise order (reverse the original list
for negative area), clipping the first valid ear each time as before.
Failure there remains GEO-E005. Compound contours retain SPEC-0300.

## IR Mapping

- `CommandStream.lineProfile?: LineProfile` is additive within `irVersion` 1.
- `segment.path?: number` is additive within `irVersion` 1.
- `LineProfile.closed` and `LineProfile.cap` are evaluated profile metadata.
- The `SPEC-0030` IR amendment for these fields is implemented and verified.

## Errors and Edge Cases

- Unknown `linerule` → `EVAL-E009`.
- Non-finite profile point or cap-introduced coordinate → `GEO-E005`.
- `CAP` without `CLOSE` → `GEO-E005`.
- Non-planar, self-intersecting, or untriangulable capped profile → `GEO-E005`.
- Malformed path ids, or a path id reappearing later → `GEO-E006`.
- Fewer than two profile points with no `CAP` → no segment triangles.
- Fewer than three profile points with `CAP` → no cap triangles, no error.
- Absent `linerule` → no `lineProfile`; existing fixed-quad behavior.

## Acceptance Criteria

```gherkin
Given a linerule with four VERTEX points and no CLOSE
When a scene with one segment is built
Then the segment has three profile edges and no caps

Given the same profile with CLOSE and CAP
When a scene with one segment is built
Then the profile has four edges and both path ends are capped

Given a profile with fewer than three points and CAP
When geometry is built
Then no cap triangles are emitted and no error is returned

Given a regular 48-point unit circle with uniform attributes
When swept along its normal with CLOSE and CAP in either winding
Then each end has 46 triangles and no vertex belongs to more than 12 of them

Given the same profile with one color or weight component changed at one point
When capped
Then the original first-ear diagonals are retained on both ends

Given CAP without CLOSE
When geometry is built
Then GEO-E005 is returned

Given two paths and a single segment in each
When CAP is requested
Then each path has exactly two caps

Given a non-planar closed profile with CAP
When geometry is built
Then GEO-E005 is returned
```

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R010 | `test/conformance/geometry/linerule.test.ts` — `[GEO-R010] ...` |
| GEO-R011 | `test/conformance/geometry/linerule.test.ts` — `[GEO-R011] ...` |
| GEO-R012 | `test/conformance/geometry/linerule.test.ts` — `[GEO-R012] ...` |
| GEO-R013 | `test/conformance/geometry/linerule.test.ts` — `[GEO-R013] ...` |
| GEO-R014 | `test/conformance/geometry/linerule.test.ts` — `[GEO-R014] ...` |
| GEO-R015 | `test/conformance/geometry/linerule-path.test.ts` — `[GEO-R015] ...` |
| GEO-R016 | `test/conformance/geometry/linerule-cap.test.ts` — `[GEO-R016] ...` |
| GEO-R017 | `test/conformance/geometry/linerule-cap.test.ts` — `[GEO-R017] ...` |
| GEO-R018 | `test/conformance/geometry/linerule-cap.test.ts` — `[GEO-R018] ...` |
| GEO-R019 | `test/conformance/geometry/linerule-attributes.test.ts` — `[GEO-R019] ...` |
| GEO-R020 | `test/conformance/geometry/linerule-scope.test.ts` — `[GEO-R020] ...` |
| GEO-R021 | `test/conformance/geometry/linerule-state.test.ts` — `[GEO-R021] ...` |
| GEO-R115 | `test/conformance/geometry/simple-cap-layout.test.ts` — `[GEO-R115] ...` |

## Parity Notes

GEO-R115 intentionally changes eligible single-loop cap diagonals in v2.
The original boundary and endpoint attributes remain unchanged.

Legacy evaluated a line rule in each endpoint frame and could produce
endpoint-dependent profiles. This specification intentionally uses a single
local template per time sample. Common local profile rules are equivalent;
endpoint-dependent selectors/state are not reproduced. Path-aware caps are new
and were not implemented in the original project.

## Open Questions

- Whether profile evaluation can be cached across `t` when it is time-independent.
- `SLINETO`/`BLENDTO` profile alignment and whether caps apply to them.
- Custom `caprule`/`linecaprule` shapes.
- Explicit path closure and whether to suppress caps for closed paths.

## Changelog

- 2026-12-28 — Verified the single-loop amendment after independent conformance review and npm run check (1,400 passed, 21 skipped). The flush bore retained identical exact volume with both layouts.

- 2026-12-28 — Implemented GEO-R115 with tagged tests for layout, endpoint winding, attribute compatibility and fallback.

- 2026-12-28 — Approved under ADR-0009 after self-review and independent earcut_spec review. Use checked Earcut for uniform strictly convex caps to reduce downstream solid fragmentation while preserving attribute interpolation.

- 2026-11-17 — Verified after implementing the `SPEC-0126` multiple line-profile amendments.

- 2026-11-17 — Recorded the move to `In review` for the `SPEC-0126`
  multi-profile amendments pending implementation.

- 2026-11-16 — Clarified `GEO-R016` caps for multi-profile paths (`SPEC-0126`)
  and generalized `GEO-R015` path-id activation to explicit profile
  selectors (`SPEC-0126`) while preserving no-profile behavior.

- 2026-11-16 — Conformance fix: capped profiles reject self-intersection and
  cap winding/normals follow the path direction; strengthened cap tests with a
  non-degenerate self-intersection fixture and distinct endpoint frames/bones;
  removed the duplicate `SegmentCommand` shape in favour of the `SPEC-0030`
  segment command; clarified that the `SPEC-0030` IR amendment is implemented.

- 2026-11-15 — Implemented and verified: template profile in
  `CommandStream.lineProfile`, independent profile pass, `CLOSE`, monotonic
  path ids, LINETO/ALINETO extrusion, path-aware `CAP`, ear clipping, and
  additive color/weight. Tagged GEO-R010–GEO-R019 tests; `npm run check` is
  green.

- 2026-11-15 — Decided that profile color/weight are additive endpoint-context
  offsets for side and cap vertices, while bone is endpoint-owned. Weight
  channels remain generic and may be used for texture mapping by hosts.

- 2026-11-15 — Drafted the template profile model, `CLOSE`, path-aware `CAP`,
  path ids, fixed-quad fallback, and cap triangulation decisions.


## Compound profile extension (SPEC-0300)

[SPEC-0300](0300-compound-line-profiles.md) adds scoped CONTOUR bodies and optional
LineProfile.contours: readonly { points: readonly LineProfilePoint[]; closed: boolean }[].
When present, legacy points is empty and closed is false; cap is profile-wide.
Single-contour streams and existing profile selection remain unchanged.

Changelog: 2026-11-29 — Approved additive compound-profile extension under ADR-0009;
SPEC-0300 owns its grammar, validation, evaluation and geometry requirements.

- 2026-12-02 — Approved SPEC-0430 extension under ADR-0009 after self-review, including the zero-length bevel exception and optional metadata.

- 2026-12-02 — Approved SPEC0440 extension under ADR-0009 after self-review; compound bevel rejection superseded by topology-preserving offset support.

- 2026-12-02 — SPEC0440 compound bevel extension approved under ADR-0009 after self-review and Verified after independent review, numeric/font/browser witnesses and full909-test pass. Existing syntax/metadata unchanged; compound rejection superseded for safe topology-preserving offsets.
