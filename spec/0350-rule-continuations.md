---
id: SPEC-0350
title: Explicit Rule Continuations
status: Verified
owners: [core]
created: 2026-11-30
updated: 2026-12-14
---

# SPEC-0350 — Explicit Rule Continuations

## Summary

Restore explicit backslash prefixes for sequential turtle construction.

## Motivation

Modular track pieces need the exit pose of the previously executed piece.

## Goals and Non-goals

Commands and repeats, nested helpers, profile/camera tracks and deterministic BFS
chains. No implicit leakage for unmarked calls, recursive track cycles, new timing
syntax or full legacy corpus compatibility.

## Terminology

Last frame: the most recently executed local turtle state in the current pass.
Chain: a shape body with at least one directly marked item.

## Requirements

- **LANG-R027** (MUST) Backslash MUST prefix a command/rule invocation or repeat
  inside a shape, including repeat targets. Newlines/comments around it MUST be
  insignificant. It MUST NOT prefix transforms, MATERIAL, declarations or bare
  blocks; dangling/doubled markers MUST produce LANG-E009. AST nodes MUST retain
  continuation:true and source spans including the marker.
- **IR-R037** (MUST) Lowering and JSON serialization MUST preserve optional
  continuation:boolean on commands and repeats. Missing/false MUST preserve old
  behavior. Validation MUST reject nonboolean values and flags on other shape
  items or MATERIAL commands as IR-E002. No irVersion change or new public function is required.
- **EVAL-R026** (MUST) Each shape entry MUST initialize last frame to its input.
  Before a marked item, evaluation MUST copy the last frame into the body's local
  frame, then apply the item's normal transforms/semantics. Transform/drawable
  completion MUST publish its resulting local frame; calls MUST leave the last
  executed descendant frame available, including an empty call's input. Unmarked
  calls MUST still isolate their local turtle changes from their caller's local
  frame. Repeats MUST inherit once when marked, then retain existing iteration
  semantics. If the repeat body begins with a marked item, subsequent iterations
  MUST adopt the preceding iteration exit before applying repeat transforms;
  the first iteration uses its normal input. Sequential transfer MUST
  include position, quaternion/scale, color, weights and material. NEWLINE does
  not clear the turtle state; PUSH/POP/RESET retain existing semantics. Geometry,
  light and FRAME-track passes MUST support the same continuation rule. Named
  track collection and contour/warp collection MUST NOT leak context into their
  enclosing pass. Camera/target sampling MUST remain deterministic under seek.
- **EVAL-R027** (MUST) A body containing a directly marked item MUST execute its
  complete subtree synchronously depth-first even in BFS mode. Unmarked bodies
  outside such subtrees MUST keep existing scheduling. Existing seeded selection,
  repeat/frontier/depth limits and pruning MUST remain effective. Pruned calls
  MUST leave their incoming frame as last frame. Continuation MUST use CPU
  reference execution when encountered during animation recording.
The historical RND-R095 sample contract is retired in SPEC-0840; see SPEC-0830.

## Grammar and Interface

```ebnf
continued_item = "\\", (command | repeat) ;
```

Command/Repeat AST and IR gain continuation?:boolean.

## Semantics

SPEC-0830 supersedes public sample inventory/design obligations in this document.
Named artwork is an illustration or a frozen test fixture; active engine and UI
behavior requirements remain unchanged. Historical test paths may have moved
to isolated library fixtures as mapped in SPEC-0830.

First marked item uses the shape input. A marked command adopts its predecessor's
exit as the caller's new local base; its child still runs in an isolated copy.
Subsequent marked items can adopt that child's final descendant frame. An
unmarked sibling uses the caller's local base, preserving ordinary isolation.
A repeat body is a shape and initializes its context from the iteration input.
Inert track drawables neither apply their body transforms nor publish a last
frame; this is an exception to normal drawable publication. Track cycles remain errors.

## IR Mapping

Metadata exists on SceneDef only; evaluated output remains world-space frames.

## Errors and Edge Cases

Invalid placement LANG-E009; malformed IR IR-E002. Limits retain existing codes.
No implicit path closure or additive-position behavior is introduced.

## Acceptance Criteria

Given MOVE translates z1 and a body calls MOVE then backslash MOVE then backslash MOVE
When evaluated
Then the three vertex positions are z1,z2,z3, in both DFS and BFS.

Given the same calls without markers
When evaluated
Then all three vertex positions are z1.

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R027 | test/conformance/evaluator/continuations.test.ts and ../modeler-playground/test/conformance/evaluator/continuations.test.ts — syntax and placement |
| IR-R037 | continuations.test.ts — metadata roundtrip and invalid flags |
| EVAL-R026 | continuations.test.ts — frame chaining, tracks, isolation and seek |
| EVAL-R027 | continuations.test.ts — BFS, recursion/repeat limits and seeded replay |
| RND-R095 | continuations.test.ts — sample geometry; webapp browser sample witness |

## Parity Notes

Legacy CFDGParser.pas ParseRecursion sets Continuation and EvaluateEntry skips
saved-frame restoration. V2 retains spelling and explicit turtle transfer, but
scopes initialization and forces BFS chains locally to DFS for predictable order.
Legacy source remains read-only. Ordinary v2 rule isolation is preserved.

## Open Questions

None for this bounded delivery. Broader rollercoaster construction follows later.

## Changelog

- 2026-11-30 — Approved under ADR-0009 after self-review against authoring and
  evaluator checklists; explicit scope/order/isolation/compatibility defined.
  Independent review requested before implementation.

- 2026-11-30 — Independent continuation_review blockers resolved: explicitly
  exempt inert track drawables from publication and reject MATERIAL flags in IR.

- 2026-11-30 — Clarified explicit marked repeat targets: iteration exits carry
  forward before the next repeat transform; unmarked targets remain isolated.

- 2026-11-30 — Implemented and Verified after independent continuation_review
  conformance approval. Full npm run check passes863 tests/16 optional skips,
  221 passing files and all builds. Focused suite now16 passing tagged tests
  including added actual compile/seek camera replay and seeded BFS regression.
  Final typecheck/lint/spec-lint/traceability pass after those additions. Wrapper
  build and native Chrome158 NVIDIA/Pascal fallback=false selector/direct URL
  witness pass; fully framed sample screenshot visually inspected. Evidence:
  /tmp/continuation-check.log, /tmp/continuation-tests.log,
  /tmp/continuation-web-build.log, /tmp/continuation-browser.log,
  /tmp/continuation-track-native.png. Legacy and control-plane files unchanged.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: relocate the historical sample-only requirement to Superseded SPEC-0840 without changing its ID/text; preserve active engine semantics and fixture regression assertions.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
