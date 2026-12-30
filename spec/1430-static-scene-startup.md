---
id: SPEC-1430
title: Static scene startup
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1430 — Static scene startup

## Summary

Allow a headless client to draw an already evaluated projection target.
Reduce redundant sorting and frame preparation without changing scene results.

## Motivation

Dustline builds one displaced terrain for placement and another for display.
Spatial indexing and frame copies also take significant startup time.

## Goals and Non-goals

Reuse the existing isolated geometry. No automatic substitution of ordinary
rule calls, persistent caches, new DSL syntax, or timing guarantees.

## Terminology

A reached target has a successfully built SPEC-1420 index. A leaf is a
SPEC-0190 BVH node containing at most four triangles.

## Requirements

- **API-R078** (MUST) Both headless compilers MUST optionally return the requested reached projection targets from the same evaluation as the result, without evaluating them again.
- **API-R079** (MUST) Capture MUST preserve failure atomicity, buffer isolation and default result shapes as specified below.
- **RND-R256** (MUST) Median BVH construction MUST preserve node bytes and triangle order of the full-sort builder while avoiding full subrange sorts at every internal node.
- **EVAL-R041** (MUST) The evaluator MUST omit continuation-only snapshots on scenes without continuations and preserve frame independence and unit orientation semantics.

## Grammar and Interface

Add `captureProjectionTargets?: readonly string[]` to CompileGeometryOptions
and `readonly projectionTargets?: ReadonlyMap<string, GeometryBuffers>` to
the successful CompileGeometryResult. Applicable to sync and async calls.
SPEC-0100 and SPEC-0920 cover the rest of the public interface.

## Semantics

Snapshot requested names before compilation. Use exact lowered target names
(including module qualification), no trimming, deduplicate. With the option
present, return a map in first successful resolution order containing only
requested names reached during initial compilation or sampling. Empty requests
and no matches yield an empty map. A reached empty surface has empty buffers.
Include the complete isolated time-zero buildGeometry result, independent of
the requested sample time. Expose no index or live state. Allow transfer of
private buffers after successful sampling. Mutation must not affect other
targets, inputs, visible geometry, or later compiles. Preserve cold kernel
replay and lazy evaluation. Omit the field for undefined and all failures.

Keep existing BVH axis selection, midpoint floor, triangle ID tie break,
padding, preorder escape links and leaf ordering. A bounded fallback sort
is permitted. Keep original triangle IDs for queries and path tracing.

Respect nested continuation markers anywhere in rule bodies, including
repeats. Scenes containing them may use the existing snapshot path.
Avoid redundant normalization of known unit rotations, retaining SPEC-0570
checks at input and composition boundaries. Cloned vectors remain independent.
Preserve materials, lexical clocks, program identity, anchors, seeded choices
and diagnostics.

## IR Mapping

Read existing SceneDef shapes and projection names. No serialized changes.

## Errors and Edge Cases

Report API-E004 for a defined option other than an array of nonempty
strings, including holes. Unknown names do not force resolution. Propagate
ordinary failures without partial captures. Keep degenerate triangle and
equal-center ordering. Preserve ANIM-E004 for invalid rotations.

## Acceptance Criteria

Given a requested target used by two placements, when compilation succeeds,
then one isolated build supplies the index and returned buffers.

Given omitted, invalid, missing or failing requests, when compiled, then the
field is absent or empty and diagnostics follow the rules above.

Given tied, ordered and irregular triangles, when indexed, then the hierarchy
and ID array match the full-sort reference byte for byte.

Given sibling frames and nested continuations, when evaluated, then only
scenes needing continuation state pay for snapshots and poses remain correct.

## Test Plan

Library-owned Vitest checks in test/conformance.

| Requirement | File and tagged case |
| --- | --- |
| API-R078 | evaluator/surface-projection.test.ts — [API-R078] captures reached targets |
| API-R079 | evaluator/surface-projection.test.ts — [API-R079] isolates and validates capture |
| RND-R256 | pathtracer/median.test.ts — [RND-R256] matches full sorting |
| EVAL-R041 | evaluator/frame-cost.test.ts — [EVAL-R041] skips unused snapshots and preserves frame semantics |

Recheck both Dustline editions. Compare static vertex buffers and report
startup timings separately from correctness gates.

## Parity Notes

No legacy equivalent for projection capture. Existing MDG behavior remains.

## Open Questions

None.

## Changelog

- 2026-12-30 — Proposed after profiling duplicate terrain generation, BVH
  sorting and evaluator copies in Dustline.
- 2026-12-30 — Approved under ADR-0009 after independent and self-review.
  Opt-in ownership and differential checks preserve existing users. Clarified
  visible versus captured metadata in SPEC-0920.
- 2026-12-30 — Implemented opt-in capture, median partitioning and
  continuation-aware snapshots. Added tagged API, BVH and evaluator checks.
- 2026-12-30 — Verified all four requirements by independent review and
  npm run check (1,552 passed, 21 skipped). The built ESM and browser
  bundles both captured the README dome with 960 triangles. Dustline's
  packed buffers, anchors and collision surfaces matched c19614b. Both
  editions passed native Chrome desktop and emulated touch checks.
