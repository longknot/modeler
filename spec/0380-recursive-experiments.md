---
id: SPEC-0380
title: Recursive and Nested Rule Experiments
status: Superseded
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0380 — Recursive and Nested Rule Experiments

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten standalone experimental models exploring different applications of recursive
and nested rules in webapp/public/samples/experimental.

## Motivation

Provide editable creative starting points that reveal how small rules produce
complex forms, rather than introducing new engine features.

## Goals and Non-goals

Ten original models, useful default framing, inline explanations and a gallery
index. No engine changes, legacy migration, physical simulation, collision,
watertightness or manufacturing guarantees.

## Terminology

Recursive: a rule directly or indirectly calls itself. Nested: a scene calls
assembly rules which call reusable component rules. Scale cutoff: minsize.

## Requirements

- **GEO-R031** (MUST) The experimental directory MUST contain the ten .mdg files
  in the table below. Each default MUST compile through createModeler without
  external resources to nonempty finite positions, normals and colors, with
  fewer than 300000 triangles. Recompiling and seek0 after seek1 MUST reproduce
  the initial position buffer exactly.
- **GEO-R032** (MUST) Each model MUST implement the corresponding construction
  in the table through named rules and document that construction and its
  termination or repetition bound in source comments. All ten default position
  buffers MUST differ. Recursive calls MUST terminate through shrinking scale
  and a positive minsize; nested-only constructions MUST use finite repeats.
- **RND-R105** (MUST) The webapp selector and direct sample URLs MUST expose all
  ten models. Each source MUST define a camera, look-at target and lights, with
  default geometry inside the camera frustum at square and 16:9 aspect ratios
  (verified by projecting the geometry bounds with the resolved camera). A local
  README MUST map filenames to construction ideas and explain opening/editing.

| File | Construction |
| --- | --- |
| 01-branching-coral.mdg | Three-way recursive tube branching |
| 02-recursive-fern.mdg | Recursive main stem with paired recursive leaflets |
| 03-romanesco-spires.mdg | Fivefold recursive crowns of tapered spires |
| 04-sierpinski-crystal.mdg | Four-way tetrahedral recursive placement |
| 05-infinite-pagoda.mdg | Shrinking recursive floors with nested eaves |
| 06-chambered-nautilus.mdg | Rotating shrinking recursion with nested chamber ribs |
| 07-orbital-relays.mdg | Recursive satellite hierarchy with nested orbital rings |
| 08-woven-vortex.mdg | Finite nested strands, turns and cross rings |
| 09-terraced-city.mdg | Four-way recursive districts with nested building tiers |
| 10-frost-dendrites.mdg | Sixfold symmetry around recursively forked arms |

## Grammar and Interface

Existing .mdg syntax only; standalone files, no imports or external assets.

## Semantics

Static geometry at every time. Repetition and scale cutoffs bound evaluation.
Distinctness means different complete position-buffer hashes, not pixel parity.
Camera placement may include generous margins so all experiments open usefully.

## IR Mapping

Existing rule calls, repeats, segments, profiles, triangle vertices, camera and
light passes. No new IR, API or renderer behavior.

## Errors and Edge Cases

Defaults are the acceptance scope; arbitrary source edits may hit existing
engine diagnostics. Self-intersections and disconnected components are allowed.
No implied time-driven growth or physically accurate structures.

## Acceptance Criteria

Given each named file, when compiled and sought through 0,1,0, then it emits
finite bounded geometry and exactly repeats the initial positions.

Given the ten files, when inspecting their rule call graphs and complete output
hashes, then the named constructions exist and every output is distinct.

Given each sample entry, when resolving its source and camera, then the file
exists and geometry fits square and widescreen default views.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R031 | ../webapp/test/conformance/geometry/recursive-experiments.test.ts — compile, finite buffers, budgets, repeatability |
| GEO-R032 | same file — rule structure, bounds, distinct full-buffer hashes; independent source review |
| RND-R105 | same file — selector entries, README entries, camera-frustum projections |

## Parity Notes

Original v2 models. No legacy model files read, copied or modified.

## Open Questions

None. Owner explicitly authorized unconstrained experimental subject matter.

## Changelog

- 2026-12-02 — Drafted for the owner-requested ten experimental models.

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review: bounded observable defaults, explicit constructions and mapped tests. Independent spec_review verdict approve, no blockers.

- 2026-12-02 — Implemented and Verified after independent conformance_review
  verdict pass. Full npm run check passes: 886 tests, 19 existing optional skips,
  225 passing files, all library builds/declarations; 381 IDs/375 covered with
  six prior Draft gaps. All eleven new tests pass, including finite buffers,
  exact repeatability, distinct output and both camera aspects. Webapp build
  passes. Headless Chromium/SwiftShader loaded every direct sample URL without
  page errors; all ten canvas screenshots and contact sheet visually inspected.
  Visual review corrected crystal edges, ring centers and framing before final
  verification. Evidence: /tmp/experiments-check.log,
  /tmp/experiments-web-build.log, /tmp/experiments-preview.log and
  /tmp/experiments-contact.png. No engine, API or legacy changes.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
