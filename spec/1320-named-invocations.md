---
id: SPEC-1320
title: Named invocations and spatial anchors
status: Verified
owners: [core]
created: 2026-12-29
updated: 2026-12-29
---

# SPEC-1320 — Named invocations and spatial anchors

## Summary

Expose world poses from annotated MDG invocations and standalone spatial anchors.

## Motivation

Games need placement data without repeating geometry transformations in host code.

## Goals and Non-goals

Preserve drawing, traversal and animation. No persistent IDs, hierarchy, physics,
resource lookup by label, anchor references from MDG or new exported geometry.

## Terminology

An occurrence is a named placement in the main geometry traversal. Its frame
is the accumulated MDG pose in model world coordinates before camera projection.

## Requirements

- **LANG-R047** (MUST) The parser MUST accept the single optional label suffix defined below, including repeat targets, and diagnose malformed labels.
- **IR-R048** (MUST) Lowering and SceneDef v1 JSON MUST preserve the optional literal anchor field and validate its type and length.
- **EVAL-R033** (MUST) Main geometry evaluation MUST record each named placement in execution order at its entry pose without altering the ordinary invocation.
- **EVAL-R034** (MUST) Standalone anchors MUST emit only metadata and leave the drawing frame, continuation, geometry, paths and RNG untouched.
- **ANIM-R086** (MUST) Anchors MUST follow the accepted pose on seek and live updates with no extra geometry uploads or bone slots for retained animation.
- **API-R066** (MUST) ModelerView MUST provide detached ordered snapshots and indexed lookup as defined below.

## Grammar and Interface

Extends SPEC-0010, SPEC-0030, SPEC-0040 and SPEC-0100.

    label = "[", string, "]" ;
    standalone = "ANCHOR", label, [shape] ;

Accept a label after a rule reference (including sample(...)), isosurface
or solid name, BALL, VERTEX, FRAME, MOVETO, AMOVETO, SLINETO, BLENDTO,
LINETO, ALINETO or MESH. Place it after any arguments or profile selector
and before the optional transform body. Uppercase ANCHOR with a label is
a contextual standalone command. Preserve unannotated user rules named
ANCHOR. Standard transform-only body semantics apply. A label contains
1–256 decoded UTF-16 code units. Match exactly, including case and dots.
Module import aliases do not prefix label strings.

~~~ts
interface Anchor {
  readonly name: string
  readonly index: number
  readonly position: Vec3
  readonly rotation: readonly [number, number, number, number]
  readonly scale: number
  readonly matrix: Float32Array
}
// ModelerView
getAnchors(name?: string): readonly Anchor[]
getAnchor(name: string, index?: number): Anchor | null
~~~

## Semantics

Capture a selected rule after invocation transforms, before iterator expansion
or rule contents. Skip pruned and unselected calls. Use existing DFS or BFS
execution order including repeats and recursion. A named iterator invocation
has one entry, while annotations inside its body occur per expansion.
For commands use the transformed input target (before additive endpoint
adjustment). Ignore auxiliary profile, track, camera, light and isolated
solid source construction. No mesh deformation is applied to anchors.

Indices start at zero per exact name for the current evaluation. No filter
returns all occurrences in evaluation order. Singular lookup defaults to index
zero and returns null for missing or invalid indices. Missing names yield
empty lists. Return detached tuples, XYZW unit quaternions, signed uniform
scale and column-major 4x4 matrices with translation at offsets 12–14.
Resolve pending pose edits as getGeometry does. Queries require an active,
compiled view. Recompile replaces occurrences.

## IR Mapping

Optional anchor:string on command AST and CommandInvocation. Standalone uses
name ANCHOR with anchor set and no sample. Capture in private evaluation
recordings. Leave public command stream and geometry formats unchanged.
Replay retained frame programs. Dynamic evaluations replace anchors with
their current recording.

## Errors and Edge Cases

Malformed label syntax uses existing language diagnostics (LANG-E009 for
invalid label values), malformed IR labels IR-E002. Ordinary evaluation
limits and diagnostics remain. No compiled scene uses API-E004 and disposed
views follow the existing lifecycle error. Matrix entries use normal IEEE
Float32 rounding, including overflow to signed infinity. Labels need not be unique.

## Acceptance Criteria

- Given a repeated annotated call, when lowered and round-tripped, then the string remains unchanged.
- Given a translated door with an offset panel, when queried, then its entry excludes the panel offset.
- Given a standalone marker between segments, when compiled, then the original geometry is unchanged.
- Given tracked and live transforms, when changing pose, then queries follow without geometry uploads.
- Given repeated names, when a returned matrix is modified, then later lookups remain unchanged.

## Test Plan

Library-owned test/conformance/api/anchors.test.ts

| Requirement | Test |
| --- | --- |
| LANG-R047 | [LANG-R047] parses labels after arguments and rejects malformed suffixes |
| IR-R048 | [IR-R048] preserves and validates literal labels in SceneDef |
| EVAL-R033 | [EVAL-R033] captures entry transforms in traversal order |
| EVAL-R034 | [EVAL-R034] standalone anchors preserve geometry and continuation |
| ANIM-R086 | [ANIM-R086] follows retained and dynamic animation |
| API-R066 | [API-R066] returns detached occurrences and handles lifecycle |

## Parity Notes

New metadata extension. Unannotated models keep existing behavior.

## Open Questions

None.

## Changelog

- 2026-12-29 — Verified with npm run check and the README house example using dist/modeler.js in Chromium 148 SwiftShader. All four poses matched.

- 2026-12-29 — Implemented all six requirements with tagged API tests. Independent conformance review passed after preserving live camera and capped sweep recognition.
- 2026-12-29 — Approved under ADR-0009 after independent and self-review. Recording poses separately preserves public draw commands and existing retained geometry.

- 2026-12-29 — Proposed named invocations for interactive placement queries.
