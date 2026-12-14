---
id: SPEC-0770
title: Fantasy Scene Collection
status: Superseded
owners: [core]
created: 2026-12-05
updated: 2026-12-14
---

# SPEC-0770 — Fantasy Scene Collection

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Six original static fantasy scenes under webapp/public/samples/fantasy using existing DSL rules.

## Motivation

Owner requests five fancy fantasy scenes, then added a Chinese dragon with DRY models.

## Goals and Non-goals

Distinct composed silhouettes, readable ornament, locally reusable motifs. No new engine syntax, imported assets, animation or material renderer changes.

## Terminology

DRY means repeated motifs live in named rules and repeated arrangements use native loops rather than expanded copies. Each source is independently editable and portable; small primitives may recur between standalone files.

## Requirements

- **GEO-R070** (MUST) Six sources, 01-floating-citadel, 02-moonlit-portal, 03-crystal-sanctuary, 04-fey-mushroom-grove, 05-arcane-observatory and 06-jade-dragon, MUST compile deterministically at seed1 into finite nonempty geometry of 100..60000 triangles each, largest AABB span below30 units, with authored cameras and lights. Visual review MUST confirm distinct fantasy compositions with visible ornament and uncropped subjects.
- **GEO-R071** (MUST) Every source MUST define at least three reused helper rules (calls inside bounded repeats count as reuse) and use bounded native repeats for repeated ornament; sources MUST remain below160 physical lines each and use no external dependencies or expanded per-instance triangle lists.
- **RND-R172** (MUST) All six scenes MUST be selectable and appear in the searchable gallery with fantasy metadata and real rendered192px thumbnails with current source provenance.

## Grammar and Interface

Existing .mdg and version1 scene manifests. No API additions.

## Semantics

Y-up compositions, uniform-scale motifs, seed1; sources use explicit RGB and existing lights. Loops are finite; no stochastic generation required. Floating citadel has towers and suspended rock; portal has decorated concentric rings; sanctuary has faceted crystal clusters; grove has oversized spotted mushroom homes; observatory has an armillary sphere and spired pavilion. The Chinese dragon uses tendrils-inspired tapering curved LINETO growth for body and whiskers, plus head, horns, mane and legs/claws. legacy/tendrils.mdg in the webapp is a read-only behavioral reference; dragon composition is original.

## IR Mapping

Existing profile extrusion, triangle and BALL output. No new IR records.

## Errors and Edge Cases

Compile failures, nonfinite output, excessive triangles, stale gallery provenance or clipped/unreadable compositions block acceptance.

## Acceptance Criteria

Given each source, compiling twice with seed1 yields equal buffers and finite geometry within bounds. Given source inspection, repeated components call named helpers and bounded loops. Given gallery generation, six native rendered thumbnails are nonempty and visual review confirms the six named compositions.

## Test Plan

GEO-R070 and GEO-R071: ../webapp/test/conformance/geometry/fantasy-scenes.test.ts, six deterministic compilation cases and source AST reuse checks. RND-R172: same gallery registration/metadata checks plus existing gallery provenance suite. Native thumbnail generator and screenshot review verify camera/framing and visible detail. Full npm run check and wrapper build required.

## Parity Notes

Original scenes; no legacy edits or corpus migration.

## Open Questions

None.

## Changelog

- 2026-12-05 — Drafted owner-requested fantasy collection; bounded geometry, reuse and native preview acceptance explicit.

- 2026-12-05 — Approved under ADR0009 after independent spec review and authoring self-review; clarified AABB extent and repeated helper invocation. Tests/plan precede scene authoring.

- 2026-12-05 — Owner added sixth Chinese dragon; amended count/requirements/tests before implementation after independent approval. Same deterministic geometry/DRY bounds; tendrils is read-only inspiration, no legacy edits.

- 2026-12-05 — Implemented six standalone scenes, named helpers/finite repeats, gallery metadata and native previews. Visual review refined palette use, coil placement and visible dragon anatomy; deterministic tests check all geometry arrays and authored camera directives.

- 2026-12-05 — Verified after independent conformance PASS: all six visual/framing reviews accepted; full check exit0 with1195pass/33optional skips,268filespass9skip, builds green. Native gallery/export passes with32020triangle dragon;121gallery manifests/previews/provenance validated,17sharedfiles match final build. All three new requirements covered; six preexisting approved-spec gaps unchanged.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
