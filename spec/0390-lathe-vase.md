---
id: SPEC-0390
title: Lathe Vase on a Disc
status: Superseded
owners: [core]
created: 2026-12-02
updated: 2026-12-14
---

# SPEC-0390 — Lathe Vase on a Disc

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

A standalone experimental lathe-vase.mdg sample with hollow vase on a disc.

## Motivation

Demonstrate revolving an authored radial/height line profile about an axis.

## Goals and Non-goals

Sample only, existing DSL. No new lathe command, engine changes or printability
claim. Polygonal approximation rather than a mathematically smooth surface.

## Terminology

Meridian: closed radius/height polyline through outer wall, rim, inner wall and
bottom. Station: one angular copy of the meridian around world Y.

## Requirements

- **GEO-R033** (MUST) experimental/lathe-vase.mdg MUST revolve a named closed
  meridian profile through 96 equal angular segments about world Y. The vase
  MUST have an open mouth, inner and outer walls, a bottom at y0, height2.1 and
  maximum radius.86. A separate capped disc MUST have radius1.2, thickness.12,
  bottom y-.12 and top y0. Defaults MUST compile to finite nonempty geometry,
  reproduce positions on recompile and seek0 after seek1, and have a closed
  angular seam within1e-5. Tests MUST check every vase station against the
  authored meridian and verify disc bounds separately.
- **RND-R106** (MUST) The wrapper MUST expose experimental/lathe-vase.mdg through
  the sample selector and direct URL. Source comments and the experimental
  README MUST explain radius/height editing, the offset radial coordinate,
  96-step angular sweep and separate disc. Camera and lights MUST frame a useful
  default view, verified in a browser screenshot.

## Grammar and Interface

Existing named LINETO profiles and finite repeat syntax. No public API change.

## Semantics

Use a unit-radius circular frame path and meridian x=radius-1, y=height. A
symmetric half-turn/forward/half-turn step of 3.75 degrees follows that circle;
this avoids zero-length rotation-only segments, which existing geometry omits.
No CAP on the meridian: the complete revolution closes its own angular seam.
The meridian includes the axis at the bottom, so axis-edge triangles may be
degenerate; there is no manufacturing or welded-topology guarantee.

## IR Mapping

Existing named profiles, segments, vertex buffers, camera and lights.

## Errors and Edge Cases

Acceptance covers defaults. Arbitrary edited profiles may intersect or become
degenerate. Existing diagnostics apply.

## Acceptance Criteria

Given defaults, when compiled, then every station is a rotated copy of the
meridian and disc top meets vase bottom at y0. Given the direct URL, when opened,
then a lit hollow vase and supporting disc are visible.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R033 | ../webapp/test/conformance/geometry/lathe-vase.test.ts — stations, seam, dimensions, finite and repeatability |
| RND-R106 | same file — selector/documentation; browser screenshot witness |

## Parity Notes

Original v2 sample; legacy unchanged.

## Open Questions

None.

## Changelog

- 2026-12-02 — Approved under ADR-0009 after spec-authoring checklist self-review:
  concrete construction, numerical dimensions, edge cases and mapped evidence.
  Independent review requested before implementation.

- 2026-12-02 — Independent spec_review approved without blockers before sample
  implementation; conformance_review passed, including independent inward and
  outward normal probes. Implemented and Verified: full npm run check exits0,
  887 passing tests/19 existing optional skips,226 passing files and all builds.
  Webapp build passes; headless Chromium/SwiftShader direct URL compiles without
  page errors and /tmp/lathe-vase.mdg.png visually confirms hollow lip, vase and
  supporting disc. Evidence /tmp/lathe-check.log, /tmp/lathe-focused.log,
  /tmp/lathe-web-build.log and /tmp/lathe-preview.log. No engine changes.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
