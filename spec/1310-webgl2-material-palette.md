---
id: SPEC-1310
title: Packed WebGL2 studio material palette
status: Verified
owners: [core]
created: 2026-12-29
updated: 2026-12-29
---

# SPEC-1310 — Packed WebGL2 studio material palette

## Summary

Reduce WebGL2 material submissions after frustum culling using a packed bone and material attribute.

## Motivation

Many short runs in the Foundry spike cost CPU time even with retained geometry.
A pair saves an attribute versus a separate index and avoids full repacking.

## Goals and Non-goals

Keep the five geometry streams, public ABI and existing surface semantics.
No change to WebGPU, DSL, host options or public buffer types.

## Terminology

A run is an admitted preview textureDrawRuns range before visibility filtering.
A slot is a part-local compact index into a 16-entry table.

## Requirements

- **RND-R237** (MUST) WebGL2 MUST select the palette exactly for eligible parts as defined below when the optional program is available.
- **RND-R238** (MUST) A palette upload MUST preserve the four float streams and supply one integer Uint16 bone/slot pair per vertex and the specified uniform table without adding an attribute or geometry buffer.
- **RND-R239** (MUST) Each palette draw pass MUST merge maximal adjacent visible ranges in order within one part and preserve studio shading, reflection and capture output.
- **RND-R240** (MUST) Palette resources MUST follow the existing retained geometry lifecycle including rejection, replacement, recovery and release.

## Grammar and Interface

Unchanged WebGL2BackendOptions, upload(GeometryBuffers), uploadParts(readonly GeometryBuffers[]), render(RenderFrame) and capturePixels(width, height).
The private variant uses a uvec2 bone input and 48 vec4 vertex uniforms.

## Semantics

SPEC-1310 supersedes SPEC-0060 scalar bone binding and one draw per run
and SPEC-1120 RND-R221 within-run-only coalescing solely for eligible
WebGL2 palette submission. Bind a two-component unsigned short attribute
with stride four and offset zero. Preserve the visibility hierarchy,
within-run coalescing and split budget before final adjacent range merging.

After normal validation and SPEC-0930 run admission, select per single upload
or multipart child. Require built-in studio preview (including planar reflection),
no image table, HDR environment, shadow pass, raw shader, surface or post
hook or auxiliary images. Require at least 64 runs and 2–16 distinct
referenced material IDs, all explicit and untextured. Count IDs in first
triangle occurrence order. Unused table entries do not count.
The 64-run threshold is a conservative policy pending broader measurements.
Other geometry uses the ordinary program and scalar bone stream.

## IR Mapping

Repeat each triangle slot for its three vertices. Each slot contains base RGB
and zero, emission RGB and metallicity, then glossiness, transmission, IOR
and reflectivity. Fetch at the vertex and pass flat values to studio shading.
Merge only when the previous range ends exactly at the next first vertex.
Never cross culled gaps or part or camera pass boundaries.

## Errors and Edge Cases

Keep existing validation codes, limits and prior accepted geometry on rejection.
Empty, legacy, mixed and overflow cases use ordinary draws. If optional program
creation or binding lookup fails, release partial resources and use ordinary
draws. Retained frame updates and captures reuse accepted GPU data without
geometry or table uploads. Recreate it from accepted snapshots on restoration.
Release owned optional handles on disposal and context loss.

## Acceptance Criteria

- Given 63 and 64 alternating runs, when uploaded, then only the latter uses pairs.
- Given sparse IDs and moving bones, when packed, then indices and all surface fields survive.
- Given gaps and multiple parts, when rendered or captured, then only adjacent visible runs merge per pass.
- Given replacement, rejection and context restoration, when drawing again, then the current accepted layout and material values remain effective.

## Test Plan

Library-owned test/conformance/render/material-palette.test.ts

| Requirement | Test |
| --- | --- |
| RND-R237 | [RND-R237] selects eligible studio runs and falls back safely |
| RND-R238 | [RND-R238] packs full bone indices and compact surface fields |
| RND-R239 | [RND-R239] merges adjacent ranges within passes and parts |
| RND-R240 | [RND-R240] retains and restores accepted palette data |

Supplement with browser pixel comparisons for ordinary and reflected draws.

## Parity Notes

Internal WebGL2 optimization with no legacy syntax or semantic change.

## Open Questions

None.

## Changelog

- 2026-12-29 — Implemented and verified RND-R237–240. Independent conformance review passed after isolating optional program allocation errors. npm run check and native and software browser capture, context recovery and Foundry comparisons passed.

- 2026-12-29 — Approved under ADR-0009 after independent and self-review. Narrow submission exceptions preserve existing admission and visibility.

- 2026-12-29 — Proposed after comparing three layouts on hardware and software.
