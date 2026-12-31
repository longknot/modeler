---
id: SPEC-1450
title: Surface-normal alignment
status: Verified
owners: [core]
created: 2026-12-31
updated: 2026-12-31
---

# SPEC-1450 — Surface-normal alignment

## Summary

Opt into a tilt at an indexed projection site by wrapping the target
in `surface(...)`. The placement follows the same triangle that a host
can query through SPEC-1440.

## Motivation

Crystals on a displaced planet should follow the local slope. Lighthouses
can keep their radial orientation on the very same ground.

## Goals and Non-goals

Reuse the SPEC-1420 hit and index. Keep interpolation of shading normals,
partial tilt, selectable axes, material settings and general expression
bindings outside this extension. No new JavaScript methods.

## Terminology

A site is the world pose after composing the parent and indexed candidate.
Up and forward are the site's rotated local +Y and +Z axes, ignoring scale.
The normal is the winning hit's SPEC-1410 unit geometricNormal in world space.

## Requirements

- **LANG-R049** (MUST) The parser MUST recognize the contextual surface wrapper in either projection form, preserving plain names and reporting malformed headers as specified below.
- **IR-R051** (MUST) Lowering, qualification, validation and serialization MUST preserve the optional alignment flag in SceneDef v1 without changing plain projections.
- **EVAL-R042** (MUST) On a wrapped hit the evaluator MUST tilt the composed orientation onto the geometric normal by the rotation below before expanding the body.
- **EVAL-R043** (MUST) Wrapped and plain projections MUST retain identical target resolution, hit selection, miss handling, site position and nonrotation channels under SPEC-1420, including capture and dynamic reevaluation.

## Grammar and Interface

Replace the projection production in SPEC-1420 with the following.

```ebnf
projection = ":" "project" "(" target [ "," number "," number "," number ] ")" ;
target = identifier | "surface" "(" identifier ")" ;
```

Only lowercase `surface` followed by an opening parenthesis in this position
selects alignment. The inner identifier may be qualified. The plain target
in `project(surface)` is a rule named surface. Continue to require one star
iterator with terminal projection. The direction is still in world axes.

## Semantics

Use the SPEC-1420 position and SPEC-1410 winding, even on a back-face hit
or from inside a closed mesh. Never flip the normal toward the site or ray.
Use the final displaced CPU triangle. Shading normals, including smooth
shading, have no effect. Degenerate triangles remain excluded.

Let q be the composed unit XYZW orientation and n the normal rotated by
the inverse of q. In local space compute h = hypot(n.x, n.z).

- For h greater than 1e-12 use the shortest right-handed rotation from
  +Y to n. Its axis is (n.z, 0, -n.x) / h and its angle is atan2(h, n.y).
  This transports the authored heading without adding twist.
- At or below that threshold keep q for n.y >= 0. For n.y < 0 use a
  half-turn around local +Z to preserve the incoming forward direction.

Postmultiply q by this local rotation and normalize under SPEC-0570.
Site scale, including its sign, stays separate. Body offsets, anchors,
geometry and animated children inherit the tilted frame. A plain target
keeps the original orientation. Both modes reuse the same index by name
and obey the same per-sample capture, retained-parent restrictions and
dynamic resampling rules. A miss skips the body.

## IR Mapping

Add `readonly alignNormal?: true` to SurfaceProjection in the AST and IR.
Only wrapped projections set it. Absence preserves every existing v1
document's behavior. Qualify the underlying target as before. No wrapper
rule, new command, serialized surface data or separate cache entry.

## Errors and Edge Cases

Malformed wrappers, nesting, commas, missing arguments or wrong placement
use LANG-E014, subject to earlier existing lexical and numeric errors.
A zero direction remains LANG-E013. A defined flag other than literal
true gives IR-E002. Preserve SPEC-1420 target and evaluation diagnostics
and ANIM-E004 for invalid rotations.

## Acceptance Criteria

- Given a qualified surface, when serialized and parsed, then its flag,
  name and optional direction survive and a bare target has no flag.
- Given a rotated parent and a scaled, turned candidate, when hitting a
  slope, then the origin matches plain placement and local Y and Z offsets
  follow the tilted axes within 1e-6 for unit offsets.
- Given two sides of a reversed face, when either query hits, then both
  placements respect winding. Exact opposite up preserves forward.
- Given an animated dynamic placement, when seeking away and back, then
  the correct hit and tilt return. Shared queries build one index.

## Test Plan

Library-owned cases in test/conformance/evaluator/surface-alignment.test.ts.

| Requirement | Test |
| --- | --- |
| LANG-R049 | [LANG-R049] parses contextual wrappers and rejects malformed forms |
| IR-R051 | [IR-R051] qualifies and round trips aligned and plain projections |
| EVAL-R042 | [EVAL-R042] transports a composed heading and local offsets on a slope |
| EVAL-R042 | [EVAL-R042] follows winding on both sides and resolves opposite up |
| EVAL-R043 | [EVAL-R043] shares displaced hits and capture across modes and skips misses |
| EVAL-R043 | [EVAL-R043] resamples dynamic sites deterministically |

## Parity Notes

New opt-in MDG syntax with no legacy equivalent. Plain projections retain
SPEC-1420 behavior.

## Open Questions

None blocking.

## Changelog

- 2026-12-31 — Proposed placement alignment using existing triangle hits
  with deterministic handling of opposite directions.
- 2026-12-31 — Approved under ADR-0009 after independent and self-review.
  Winding matches host queries. A local half-turn around forward makes
  opposite up deterministic. Test both sides of the numerical threshold.
- 2026-12-31 — Implemented contextual parsing, the v1 flag and local tilt.
  Independent review confirmed all four requirements and their tagged
  coverage, including near-opposite rotation and animated children.
- 2026-12-31 — Verified with npm run check (1,579 passed, 21 skipped).
  Built ESM and UMD matched the five README marker offsets. Wrapping
  only the Lumen forest target in memory aligned all 298 crystal roots
  with their queried faces while preserving the six lighthouse anchors.
