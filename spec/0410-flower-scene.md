---
id: SPEC-0410
title: Flower Scene
status: Superseded
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0410 — Flower Scene

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

An experimental flower.mdg using nested petal rings, capped profiles and a curved stem.

## Motivation

Extend the rule-built plant experiments into a recognizable flower scene.

## Goals and Non-goals

Standalone stylized flower, no engine changes, external assets, simulation or
botanical/printability guarantees. Petals are thin planar shapes tilted in 3D.

## Terminology

Bloom: two staggered rings of petals plus a golden center, at the stem endpoint.

## Requirements

- **GEO-R035** (MUST) experimental/flower.mdg MUST generate twelve outer petals
  at30degree intervals and twelve inner petals offset15degrees with scale.76.
  Each petal MUST reuse a closed capped named profile with thickness.018 before
  instance scaling. The flower MUST include a golden center with a ring of20
  pollen details, a curved stem of20 contiguous segments, and two capped leaves
  on opposite sides. The bloom root MUST coincide with the final stem endpoint.
  Defaults MUST compile to nonempty finite geometry with fewer than100000
  triangles and reproduce exactly on recompile and seek0 after seek1.
- **RND-R108** (MUST) The wrapper MUST expose experimental/flower.mdg through
  selector and direct URL. Comments and experimental README MUST explain nested
  petal rings, editable counts/angles/scales, caps and stem attachment. A browser
  screenshot MUST show the pink petals, golden center, stem and two leaves with
  useful authored camera and lights.

## Grammar and Interface

Existing rules, repeats, named LINETO profiles, BALL, CLOSE and CAP only.

## Semantics

Static geometry. The stem advances through direct repeated LINETO commands;
leaf helpers are isolated. Bloom is called from the final turtle frame.
Thin capped petals are tilted as whole shapes rather than curved surfaces.

## IR Mapping

Existing profiles, segments, primitives, camera and lighting passes.

## Errors and Edge Cases

Defaults are acceptance scope. Edited counts/angles may overlap petals. No welded
mesh guarantee; existing diagnostics apply to malformed edits.

## Acceptance Criteria

Given defaults, when compiled, then24 capped petals,20 pollen details,20 joined
stem segments and two leaves surround a bloom attached to the stem endpoint.
Given its direct URL, when opened, then the complete lit flower is visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R035 | ../webapp/test/conformance/geometry/flower.test.ts — petal profiles/counts, stem continuity, leaf counts, attachment, finite/budget/determinism |
| RND-R108 | same file — selector/docs; actual browser screenshot witness |

## Parity Notes

Original v2 sample; legacy unchanged.

## Open Questions

None.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review:
  concrete assembly, numerical counts, frame semantics and mapped witnesses.
  Independent review requested before implementation.

- 2026-12-02 — Independent spec_review approved before implementation;
  independent conformance_review passed, numerically confirming ring angles,
  scales, stem joins and bloom attachment. Implemented and Verified: full
  npm run check exits0,889 tests/19 existing optional skips,228 passing files,
  all builds/declarations. Final focused test passes after lengthening stem
  and lowering leaf placements to make both visible. Webapp build passes.
  Headless Chromium/SwiftShader direct URL compiles without page errors;
  /tmp/flower.mdg.png visually inspected, showing pink petals/gold center,
  stem and both leaves. A capture during asset rebuilding was incomplete;
  final capture after build completion is correct. Evidence
  /tmp/flower-check.log, /tmp/flower-focused.log, /tmp/flower-web-build.log,
  /tmp/flower-preview.log. No engine/API/legacy edits.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
