---
id: SPEC-0150
title: Scaled Growth and Size Termination
status: Verified
owners: [core]
created: 2026-11-18
updated: 2026-11-18
---

# SPEC-0150 — Scaled Growth and Size Termination

## Summary

Restore scale-aware turtle movement and size-based recursive termination,
allowing compact, self-similar growth comparable to the legacy tendrils model.

## Motivation

V2 separated unit quaternion orientation from scale but omitted scale in local
translations. Its minsize setting is stored but unused. Thin constant-radius
loops replace the legacy's tightening spirals; the earlier bounded wrapper
sample also lost recursive branching. The owner authorizes these corrections.

## Goals and Non-goals

Goals: uniform scaling of local movement, predictable pruning, finite recursive
growth, deterministic seeded output. Non-goals: loading the legacy corpus,
legacy uniform/backslash syntax, implicit animation time, or renderer changes.

## Terminology

Local offset: a turtle-space vector. Cutoff: positive scene.settings.minsize.
Live invocation: an ordinary geometry/light rule call not removed by the cutoff.

## Requirements

- **EVAL-R019** (MUST) Local x/y/z translations MUST multiply their offset by
  the current signed frame.scale before quaternion rotation and position
  addition. Transform source order MUST remain observable. Attached (`:`) and iterated (`*`) track
  positions MUST likewise be multiplied by the caller's scale before applying
  the sampled track scale, orientation and attributes.
- **EVAL-R020** (MUST) With positive minsize, ordinary rule invocations in
  geometry/light passes whose absolute scale is less than or equal to minsize
  MUST expand to nothing before selector/RNG/frontier/depth effects. The test
  uses the frame after invocation-body transforms; it includes the startshape.
  Profiles and track collection (including camera/target tracks) MUST be exempt.
  Omitted/null/zero minsize disables pruning. Invalid negative/non-finite
  minsize MUST return EVAL-E008 for direct evaluator input. Live invocations
  retain hard depth/stack errors. Pruning MUST be deterministic for DFS/BFS.

## Grammar and Interface

No new grammar, IR fields, exports, or API options. Existing `minsize NUMBER`
activates the cutoff. Existing transform and Settings types are retained.

## Semantics

Translation becomes p' = p + rotate(q, scale * localOffset). Negative scale
mirrors local movement; zero scale produces no movement. Each transform uses
its current frame state, so `s 2 x 1` moves 2 but `x 1 s 2` moves 1. This rule
applies to geometry, light/profile evaluation and FRAME track generation.
Track composition scales the sampled position by the incoming caller scale,
then multiplies the caller scale by the sampled scale.

Pruning applies to known ordinary rule calls only, after local transforms and
before invocation checks/selection. Unknown names still fail resolution. A live
rule may emit a segment below the cutoff; its next recursive call is pruned.
Pruning is not drawable clipping and does not truncate bounded repeats. A
non-shrinking recursive rule still fails existing resource guards. Independent
profile/template and track passes remain governed by their existing guards.

## IR Mapping

SceneDef.settings.minsize now affects ordinary expansion; frames/CommandStream
retain their structure. Scale affects generated positions and profile sizes;
geometry builders and GPU backends consume unchanged frame contracts.

## Errors and Edge Cases

EVAL-E008: invalid minsize. EVAL-E003: live recursion/frontier limits.
Threshold equality prunes. Absolute scale supports mirrored growth. With pruning
disabled, zero-scale recursion is still subject to hard limits. No user-source
error throws through the evaluate result boundary.

## Acceptance Criteria

```gherkin
Given frame scale .1
When LINETO { z .2 } executes
Then the segment length is .02

Given minsize .125 and recursive shrink by .5 starting at scale 1
When evaluated
Then only scales 1, .5 and .25 execute and the .125 call is pruned

Given a shrinking branch and an independent camera track
When the geometry reaches minsize
Then geometry terminates while the camera track remains available
```

## Test Plan

| Requirement | Test |
| --- | --- |
| EVAL-R019 | `test/conformance/evaluator/scaled-growth.test.ts` — scaled axes, signed scale, order, attached/iterated track composition and shrinking steps |
| EVAL-R020 | `test/conformance/evaluator/scaled-growth.test.ts` — DFS/BFS thresholds, RNG exclusion, guards, input validation and auxiliary-pass exemptions |

Tests precede implementation. Run full checks; update existing expectations
only where their previous numeric results explicitly depended on unscaled
translation. Preserve or strengthen behavioral assertions. Adapt affected
wrapper samples' local dimensions to preserve their stated world dimensions.
Real webapp tests compare tendrils output across WebGL2/WebGPU and verify
recursive branch detail, exports, camera orbit, opacity and framing.

## Parity Notes

Legacy applies quaternion-carried scale in TCFDGEntry.Transform and prunes
using its quaternion size. V2 uses a separate signed scalar and explicitly
compares absolute scalar scale; negative scale is supported rather than legacy
square-root behavior. Seed algorithms remain intentionally different. This is
structural/visual fidelity, not a promise of identical random branches/pixels.
Wrapper tendrils will restore recursive ARM/RARM choices, radius-one profile,
red increment .0075, and direct-RGB Phong lighting through host shader options.
Legacy shader syntax and implicit tracks remain intentionally unsupported.

## Open Questions

None blocking. User source that relied on unscaled movement changes behavior;
record this compatibility correction instead of adding an ambiguous mode.

## Changelog

- 2026-11-18 — Implemented and Verified: independent conformance review PASS,
  18 new scaled-growth tests, and full check with both real rendering suites:
  686 tests / 187 files pass; 233 requirement IDs / 227 covered, six superseded.
  All 12 webapp browser cases pass with WebGPU required. Tendrils restores
  recursive ARM/RARM growth and direct-RGB Phong material; headlight follows
  the camera at radius 400, and radius-40 viewing keeps the full orbit framed.
  Geometry has 27,829 segments and 455,044 triangles for the current seed.
  No old test expectations were weakened or changed for this correction.

- 2026-11-18 — Approved under ADR-0009 after independent spec-reviewer PASS
  and self-review of deterministic semantics, guards, parity, stable IDs and
  test mapping. Owner explicitly authorized this compatibility correction.

- 2026-11-18 — Created for owner-authorized legacy growth correction. No new
  material semantics: reference shading belongs to the separate wrapper.
