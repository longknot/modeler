---
id: SPEC-1420
title: Indexed surface projection
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-31
---

# SPEC-1420 — Indexed surface projection

## Summary

SPEC-1430 extends both headless compilers with optional
`captureProjectionTargets` names and a success-only `projectionTargets`
map of isolated time-zero geometry. Ordinary visible calls stay independent.

Place an indexed rule body at a point on a named rule's static triangle surface.

## Motivation

Dustline needs to distribute upright vegetation along a road while following
the displaced surface. Walls, shelves and overhangs require full 3D queries.

## Goals and Non-goals

Reuse SPEC-1410 on CPU geometry. SPEC-1450 adds opt-in normal alignment.
Exclude maximum ranges, shader deformation, live target updates,
public cache handles and collision response.

## Terminology

A target is an isolated root definition. A site is a composed indexed frame.
A miss is a valid query with no hit.

## Requirements

- **LANG-R048** (MUST) The parser MUST recognize the optional terminal projection suffix below, preserve ordinary identifiers and diagnose malformed clauses.
- **IR-R050** (MUST) Lowering MUST qualify module targets and preserve the optional projection through SceneDef v1 validation and serialization.
- **EVAL-R035** (MUST) A reached placement MUST use an isolated time-zero target and reuse one SPEC-1410 index per target name per compilation across iterations and seeks.
- **EVAL-R036** (MUST) Directional placements MUST use the first two-sided forward hit in world space, including distance zero.
- **EVAL-R037** (MUST) Undirected placements MUST use the unsigned nearest triangle point, including inside closed surfaces.
- **EVAL-R038** (MUST) A plain target hit MUST change only site position before executing the body. Wrapped targets follow SPEC-1450. A miss MUST skip that body and continue in source track order.
- **EVAL-R039** (MUST) Evaluation MUST report the context, dependency and target failures below without exposing partial output.
- **EVAL-R040** (MUST) Target geometry MUST use the compilation's mesh, displacement and solid kernel resources, including cold kernel handling under SPEC-1270.

## Grammar and Interface

```ebnf
placement = "rule" identifier "*" indexedInput projection ruleTail ;
projection = ":" "project" "(" target [ "," number "," number "," number ] ")" ;
target = identifier | "surface" "(" identifier ")" ;
```

Here indexedInput is one existing star operand, including its optional
modifiers and connect chain. ruleTail is the existing rule suffix and body.
Use ordinary identifiers (including qualified names) and signed numeric
literals. A bare project remains an ordinary rule name. No other iterator,
second projection, attachment-only form or expression binding is added.
SPEC-1430 adds optional headless capture of reached targets.

## Semantics

Resolve the target when entering the selected geometry iterator, even for
an empty candidate track. Unreached rules incur no target work. Run the
named rule or solid definition as an identity startshape with the same
lowered settings, compile-time inputs, fonts, limits and seed. Use independent
Mulberry32 state and fresh selectors, no camera or light rules, and no
caller recording. Use the ordinary buildGeometry triangle positions at
t = 0 with live defaults. The snapshot stays fixed even if the corresponding
visible rule later moves. Its local transforms belong inside the named
definition. Separate invocations in the scene neither transform it nor
share selector history with it. The target emits no visible geometry,
lights or anchors of its own. Explicit invocation still renders normally.

Share the index across consumers of that name in one compile, including
dynamic reevaluation. Never share it across compilations or independent
evaluate calls. A retained static plan may release it when no further queries
are needed. A cold Manifold target can interrupt evaluation before the
placement loop. Async compilation initializes once then resumes by replaying
the outer pass from the same lowered inputs with reset selectors and seed.
Keep already prepared targets. Never reparse or resolve imports again.
Synchronous calls do not load a kernel. SPEC-1270 revision protection applies.

Compose the ordinary indexed pose with its parent first. Query from its
world position with SPEC-1410 direction normalization, winding, ties and
degenerate handling. The direction is independent of candidate rotation and
scale. The default closestPoint query has no direction or distance bound.
Keep scale, color, weights and materials. Keep rotation for plain targets.
For surface-wrapped targets apply SPEC-1450 before body expansion. Local offsets and
named anchors in the body see the hit origin. A miss, including an empty
surface, consumes no body commands, labels or body selector draws.
Ordinary animated children remain allowed. A retained animated or live
parent cannot move a projected site via replay. Reject such a parent if
its placement input has a frame program, unless the placement is explicitly
or transitively dynamic and therefore reevaluated.

## IR Mapping

RuleIterator in AST and IR gains optional
`projection: { target: string, direction?: Vec3, alignNormal?: true }` on the sole iterate
clause. No addition to the command stream. Missing fields on old documents
keep their existing meaning. Only runtime storage holds the index.

## Errors and Edge Cases

Use LANG-E014 for malformed punctuation, placement or arity, LANG-E013
for a zero vector, and existing lexical, numeric and directive diagnostics.
IR-E002 rejects a non-object projection, empty target, invalid triple,
zero direction or wrong iterator count or mode. Nonfinite numeric
components give IR-E003 under existing vector validation. A missing target gives
EVAL-E001 on demand. Preserve target evaluation and geometry diagnostics,
including mesh and height errors. Use EVAL-E013 if a selected projected rule
is used during target evaluation (including cycles), track collection,
light or profile evaluation. Use ANIM-E005 for the unsupported retained
parent above and API-E004 for out-of-range query origins. Respect earlier
validation errors. Failure follows the normal compile or seek contract.

## Acceptance Criteria

```gherkin
Given a namespaced projected rule
When serialized and parsed
Then its target and signed direction survive and malformed variants fail

Given stacked triangles and a gap
When candidates project down and up
Then hits use the first surface and gaps consume no body draws

Given two placements on one displaced target
When the view seeks and later recompiles
Then the surface is reused on seek and rebuilt on compile

Given an invalid dependency or cold solid target
When compilation runs
Then diagnostics or asynchronous initialization follow the selected kernel
```

## Test Plan

Library-owned test/conformance/evaluator/surface-projection.test.ts

| Requirement | Test |
| --- | --- |
| LANG-R048 | [LANG-R048] parses terminal forms and diagnoses invalid headers |
| IR-R050 | [IR-R050] qualifies targets and validates v1 round trips |
| EVAL-R035 | [EVAL-R035] isolates targets and counts index builds through seek and recompilation |
| EVAL-R036 | [EVAL-R036] rays hit stacked, rotated and zero-distance faces |
| EVAL-R037 | [EVAL-R037] nearest points on a finite face and inside a sphere |
| EVAL-R038 | [EVAL-R038] preserves pose and skips gaps without drawing |
| EVAL-R039 | [EVAL-R039] rejects invalid dependencies and retained parents |
| EVAL-R040 | [EVAL-R040] imported, displaced and solid targets use scene resources |

## Parity Notes

New MDG capability. Legacy path attachment has no triangle query equivalent.

## Open Questions

None for static snapshots. Refits remain deferred.

## Changelog

- 2026-12-31 — Approved the SPEC-1450 extension after independent review.
  EVAL-R038 keeps the existing position-only behavior for plain targets.

- 2026-12-30 — Specify opt-in reuse of reached projection geometry under SPEC-1430.

- 2026-12-30 — Proposed static indexed placement after the surface-projection spike.
- 2026-12-30 — Approved under ADR-0009 after independent and self-review.
  The index lifetime, nonfinite diagnostics and bounded cold-kernel replay
  are specified and testable without a new public API.
- 2026-12-30 — Implemented the typed suffix, isolated target evaluation
  and compilation-scoped index. Independent conformance review confirmed
  coverage of all eight requirements.
- 2026-12-30 — Verified with 14 targeted tests, npm run check, the
  built ESM Dustline and layered fixtures, and native Chrome using the
  browser bundle, README example and GLB export.
