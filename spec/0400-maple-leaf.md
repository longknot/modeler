---
id: SPEC-0400
title: Rule-Built Maple Leaf
status: Superseded
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0400 — Rule-Built Maple Leaf

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

An experimental maple-leaf.mdg using nested boundary rules, capped line-profile
extrusion and recursive veins, approximately inspired by red-maple-leaf.webp.

## Motivation

Demonstrate converting a branched silhouette into a filled leaf with existing caps.

## Goals and Non-goals

Standalone sample only; approximate five-lobed bilateral silhouette. No image
texture, exact tracing, botanical fidelity, curved lamina or engine changes.

## Terminology

Lamina: thin filled leaf body. Tooth: small pointed boundary subdivision.

## Requirements

- **GEO-R034** (MUST) experimental/maple-leaf.mdg MUST construct a closed planar
  leaf profile using five nested lobe calls: center at0degrees/scale1, paired
  lobes at+/-47degrees/scale.88 and+/-94degrees/scale.64 about the stem root.
  Lobes MUST reuse tooth rules to emit perimeter VERTEX positions in boundary
  order. CLOSE and CAP with a nonzero .018 extrusion MUST fill the lamina.
  Geometry MUST be finite/nonempty, symmetric across x0 within1e-5, have equal
  opposite cap areas matching the profile polygon area within1e-4, and reproduce
  exactly on recompile and seek0 after seek1. Separate raised vein tubes MUST
  follow the five lobe directions and include shrinking recursive side branches
  bounded by minsize.05. A separate stem MUST extend below the leaf root.
- **RND-R107** (MUST) The wrapper MUST expose experimental/maple-leaf.mdg via
  selector and direct URL. Comments and experimental README MUST explain nested
  boundary ordering, caps, separate recursive veins and editable lobe/tooth
  dimensions. A browser screenshot MUST show a red/orange filled maple-like
  silhouette with visible veins, teeth and stem, framed by authored camera/lights.

## Grammar and Interface

Existing named LINETO profiles, calls, repeats, VERTEX, CLOSE and CAP only.

## Semantics

Boundary generation is finite nested rule expansion; vein recursion shrinks .55.
The profile remains XY planar and is extruded along Z. No image assets loaded.
Both sides are capped, with narrow side walls. Veins sit above the upper cap.

## IR Mapping

Existing profiles, segments, cameras, lights and geometry buffers.

## Errors and Edge Cases

Defaults are acceptance scope. Arbitrary edited tooth positions may cross the
boundary and produce existing GEO-E005 diagnostics. No welded/printability claim.

## Acceptance Criteria

Given defaults, when compiled, then the five-lobed lamina is capped symmetrically
and generated deterministically. Given the direct URL, when opened, then the
leaf with veins and stem is visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R034 | ../webapp/test/conformance/geometry/maple-leaf.test.ts — isolated lamina symmetry, cap areas, finite/determinism; vein/stem geometry and recursive source review |
| RND-R107 | same file — selector/docs; actual browser screenshot witness |

## Parity Notes

Original geometric approximation of supplied reference; no legacy migration.

## Open Questions

None.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit construction, measurable cap coverage/symmetry and bounded recursion.
  Independent review requested before implementation.

- 2026-12-02 — Independent spec_review approved without blockers before sample
  implementation. Implemented and Verified after independent conformance review.
  First outline crossed between lobes; narrowed tooth margins without relaxing
  cap assertions. Visual/conformance review caught isolated repeated vein calls;
  replaced with advancing direct LINETO repeats plus tapered secondary forks,
  and added exact contiguous primary-segment regression. Final review passes.
  Full npm run check exits0:888 tests/19 existing optional skips,227 passing
  files, builds/declarations. Focused corrected test, final typecheck/lint and
  webapp build pass. Headless Chromium/SwiftShader actual direct URL passes with
  no page errors; /tmp/maple-leaf.mdg.png visually inspected after vein correction.
  Evidence /tmp/maple-check.log, /tmp/maple-focused.log,
  /tmp/maple-web-build.log, /tmp/maple-preview.log. No engine/API/legacy edits.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
