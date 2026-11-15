---
id: SPEC-0040
title: Rule Evaluator
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0040 — Rule Evaluator

## Summary

Defines how a `SceneDef` is expanded into a `CommandStream` for a given
`(params, seed, t)`: rule selection, recursion, traversal mode, and limits.

## Motivation

The legacy evaluator embeds selection, randomness, and recursion in parser
classes. We define it independently so determinism and limits are explicit.

## Goals and Non-goals

**Goals**

- Deterministic evaluation from an injected RNG and clock-independent `t`.
- Support legacy selectors and BFS/DFS modes.
- Explicit depth/stack limits as typed errors.

**Non-goals**

- Geometry generation (`GEO`) and rendering (`RND`).

## Terminology

| Term | Meaning |
| --- | --- |
| Selector | Strategy choosing a rule alternative. |
| Traversal | BFS or DFS expansion order. |
| Frame | Turtle state carried through expansion. |

## Requirements

- **EVAL-R001** (MUST) Evaluation MUST be a pure function of
  `(scene, params, seed, t)`; identical inputs MUST produce an identical
  `CommandStream`.
- **EVAL-R002** (MUST) The evaluator MUST implement the selectors `sequential`,
  `weight`, `depth`, `hash`, and `autohash` as specified.
- **EVAL-R003** (MUST) BFS and DFS traversal MUST be supported and MUST produce
  the documented command order.
- **EVAL-R004** (MUST) The evaluator MUST accept an injected RNG and MUST NOT use
  `Math.random()` or wall-clock time.
- **EVAL-R005** (MUST) Exceeding the configured depth or stack limit MUST raise a
  typed error (`EVAL-E###`), never silently truncate.
- **EVAL-R006** (MUST) In v1 the evaluator MUST operate statically at `t = 0`;
  `duration` MAY be stored but MUST NOT change evaluation until `ANIM` lands
  (ADR-0005).
- **EVAL-R007** (MUST) `hash`/`autohash` MUST use the documented quantized
  spatial hash, and a zero total weight MUST produce `EVAL-E004`.
- **EVAL-R008** (MUST) The evaluator MUST accept a params map of
  `number | boolean | string` but MUST NOT require parameter metadata, defaults,
  or presets in v1 (deferred with `PRE`, ADR-0005).

## Grammar and Interface

```ts
export interface EvalOptions {
  params: Record<string, number | boolean | string>;
  seed: number;
  t: number;
  rng: Rng;
  limits: { depth: number; stack: number };
}
export function evaluate(scene: SceneDef, options: EvalOptions): CommandStream;
```

## Semantics

- Rule weights are normalized before selection.
- `hash`/`autohash` selection uses the legacy quantized spatial hash: quantize
  each coordinate as `round(v * 100000)` (cell size `1e-5`), then bucket with
  `abs(73856093*qx + 19349663*qy + 83492791*qz) % 256`. `autohash` increments the
  lookup counter; `hash` does not.
- A zero total weight is `EVAL-E004` (no silent fallback or `NaN`).
- v1 evaluates at `t = 0` only; `t` is accepted but time-dependent behavior is
  deferred with `ANIM` (`spec/0070-animation.md`).
- Params are an opaque map in v1; no metadata, defaults, or presets are applied
  by the evaluator (deferred with `PRE`).

## IR Mapping

Produces the `CommandStream` defined by `spec/0030-ir.md`.

## Errors and Edge Cases

- Missing `startshape` → `EVAL-E001`.
- Unknown selector → `EVAL-E002`.
- Depth/stack overflow → `EVAL-E003`.
- Zero total weight → `EVAL-E004`.

## Acceptance Criteria

```gherkin
Given the same seed and t
When evaluate runs twice
Then both CommandStreams are byte-identical

Given a rule exceeding the depth limit
When evaluate runs
Then it raises EVAL-E003 with the rule name

Given alternatives whose weights sum to zero
When evaluate runs
Then it raises EVAL-E004

Given the same scene and seed
When evaluate runs at t=0 twice
Then both CommandStreams are identical
```

## Test Plan

| Requirement | Test |
| --- | --- |
| EVAL-R001 | `test/conformance/evaluator/determinism.test.ts` — `[EVAL-R001] ...` |
| EVAL-R002 | `test/conformance/evaluator/selectors.test.ts` — `[EVAL-R002] ...` |
| EVAL-R003 | `test/conformance/evaluator/traversal.test.ts` — `[EVAL-R003] ...` |
| EVAL-R004 | `test/conformance/evaluator/rng.test.ts` — `[EVAL-R004] ...` |
| EVAL-R005 | `test/conformance/evaluator/limits.test.ts` — `[EVAL-R005] ...` |
| EVAL-R006 | `test/conformance/evaluator/static-v1.test.ts` — `[EVAL-R006] ...` |
| EVAL-R007 | `test/conformance/evaluator/hash.test.ts` — `[EVAL-R007] ...` |
| EVAL-R008 | `test/conformance/evaluator/params.test.ts` — `[EVAL-R008] ...` |

## Parity Notes

Legacy RNG is a global `$alea` instance; the new evaluator injects it, which is
an intentional architectural divergence.

## Open Questions

- Default depth/stack limits for v1.
- Whether hash lookup counters reset between separate evaluations.
- Rule-cache semantics across repeated evaluations with the same scene.

## Changelog

- 2026-11-15 — Encoded ADR-0005: static `t=0` v1, legacy hash constants,
  `EVAL-E004` for zero weight, params-as-opaque-map.
- 2026-11-15 — Created.
