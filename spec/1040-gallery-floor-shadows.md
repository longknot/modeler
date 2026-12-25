---
id: SPEC-1040
title: Gallery floor shadows
status: Superseded
owners: [core]
created: 2026-12-24
updated: 2026-12-25
---

# SPEC-1040 — Gallery floor shadows

## Summary

SPEC-1050 replaces RND-R200 and RND-R201. Both raster profiles now support shadows, eliminating the gallery backend exception. Selection, pose and moving-only checks continue under RND-R202, RND-R204 and RND-R205.

Allow trusted playground artwork to opt into a WebGL2 floor pass.

## Motivation

Layered decals show steps under HDR lighting. A second pass can use animated geometry while keeping the standard texture and environment program.

## Goals and Non-goals

Support one studio layout. No library API, portable scene format, shader assignment, WebGPU or tracing changes.

## Terminology

A studio is a bundled entry designated by the playground with a horizontal floor at y=0, scale .08, centre x=1.52 in drawing units. Bone zero is scenery.

## Requirements

- **RND-R200** (MUST) Automatic raster MUST select WebGL2 for a designated bundled studio and restore ordinary automatic selection on leaving it. Explicit raster choices remain authoritative. Local files cannot opt in by name.
- **RND-R201** (MUST) The studio WebGL2 preview and PNG capture MUST depth-test a soft floor shadow derived from nonzero-bone triangles at the current pose, preserving the underlying HDR and texture program.

## Grammar and Interface

Playground code selects by accepted registry path only. Wrap RenderBackend for the mapped WebGL2 studio. No manifest field or document-supplied executable code.

## Semantics

Project the lowest moving surface onto a fixed floor map. Blur four height falloffs with increasing widths, multiply the visible floor and preserve opaque foreground. Recompute from each frame without temporal state. Ordinary samples, WebGPU and edited sources compiled outside the studio selection use the standard backend.

## IR Mapping

GeometryBuffers supply positions and bone IDs. RenderFrame supplies pose matrices and view projection. Preview and capture use the same pass.

## Errors and Edge Cases

Use the existing renderer failure path on WebGL errors. Limit the studio to 48 matrices including identity. Empty caster sets leave the floor unchanged. Release resources on disposal.

## Acceptance Criteria

Given a designated studio in automatic mode, when opened then WebGL2 is selected. Given an explicit WebGPU choice, when opened then WebGPU remains selected.
Given moving triangles and static scenery, when sampled then only moving triangles contribute to the mask. Moving the assembly changes the floor footprint in preview and export.

## Test Plan

| Requirement | Playground test |
| --- | --- |
| RND-R200 | studio.test.ts — synthetic selection and exit cases |
| RND-R201 | studio.test.ts — isolated caster geometry and pose packing, plus browser preview and PNG inspection |

## Parity Notes

Playground-only extension. No Pascal counterpart required.

## Open Questions

None.

## Changelog

- 2026-12-24 — Approved under ADR-0009 after checklist review. A host-owned pass isolates the studio assumptions and preserves the mapped shader contract and ordinary backend policy.
- 2026-12-25 — Implemented the playground selection policy and WebGL2 floor pass with tagged selection, geometry and pose tests.
- 2026-12-25 — Verified RND-R200 and RND-R201 against tagged tests and a native browser run. Confirmed automatic WebGL2 selection, shadowed preview and animated PNG output, and WebGPU restoration on leaving the studio.
- 2026-12-25 — SPEC-1050 replaces RND-R200 and RND-R201. Both raster profiles now support shadows, eliminating the gallery backend exception. Selection, pose and moving-only checks continue under RND-R202, RND-R204 and RND-R205.
