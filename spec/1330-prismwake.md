---
id: SPEC-1330
title: Prismwake light-routing puzzle
status: Superseded
owners: [webapp]
created: 2026-12-29
updated: 2026-12-30
---

# SPEC-1330 — Prismwake light-routing puzzle

## Summary

Add a playable six-room isometric mirror puzzle to the showcase and an editable observatory scene to the gallery, using spatial anchors and existing Modeler rendering.

## Motivation

Complement exploration and combat with deliberate spatial reasoning, while demonstrating editable procedural architecture and anchor-driven interaction.

## Goals and Non-goals

Six compact solvable rooms, rotating mirrors, undo/reset and explicit progression. No timer, physics engine, prisms, colored beams, audio, saved progress, backend changes or publication.

## Terminology

A room is an authored MDG preset. A turn rotates one double-sided mirror 45 degrees clockwise around world +Y; four turns restore the same reflecting plane. A receiver is a horizontal disk target in the beam's plane.

## Requirements

- **RND-R244** (MUST) Prismwake MUST trace a deterministic single beam using validated scene anchors and the intersection/reflection rules below.
- **RND-R245** (MUST) Prismwake MUST provide six initially unsolved, solvable rooms with mirror turns, undo, reset and explicit room progression as below.
- **RND-R246** (MUST) Prismwake MUST provide accessible pointer/keyboard play, responsive rendering, startup errors/navigation and lifecycle cleanup under the existing showcase/static build contract.

## Grammar and Interface

Reuse SPEC-1100/1290 and SPEC-1320. Register game `prismwake` with primary sample `games/prismwake.scene.json` and one launch option `First light`. The shared MDG exposes six named room presets, integer Count in [1,4], live A0..A3 rotations, and semantic position parameters. The host chooses only its six trusted preset names via setParams; query strings never select arbitrary assets or parameters.

After applying each room preset, require unique `bounds.min`, `bounds.max`, `emitter`, `receiver`, and `mirror.0`..`mirror.(Count-1)` anchors. Positions are world metres. Read emitter local +X direction and mirror local +Z normals from normalized quaternion rotations. Bounds x/z must be finite and ordered; direction/normal horizontal projections must be nonzero. All active anchors lie in bounds and in the same horizontal beam plane (tolerance 1e-5). Reject duplicates, invalid counts, nonfinite positions/rotations, zero quaternions and invalid geometry before enabling play. Snapshot base poses before user turns; the source can park inactive mirrors below the room.

## Semantics

Trace in horizontal x/z coordinates from the emitter along its normalized direction. For each ray, find the nearest positive intersection beyond epsilon 1e-6 with an active mirror segment of half-width .72, the receiver disk radius .34, or the bounds. A mirror hit must lie within the segment (including its endpoints); parallel rays do not hit. Reflect with d' = d - 2*dot(d,n)*n, normalizing the result. Mirror normals rotate with their base pose plus turn count*45 degrees, matching the MDG live rotation. Receiver wins an exact distance tie, then mirror index order, then boundary. Receiver illumination is the win condition. Stop at receiver/bounds or after 64 reflections, marking a capped path as a loop; repeated configurations must not hang. Geometry outside these defined optical objects is decorative.

The six rooms contain 1,2,2,3,3,4 active mirrors. Each room starts from its authored angles, with zero relative turns/moves and empty undo history. Move count equals current undo-history length, so undo decrements it. Host normal rotation uses the same signed +Y quaternion rotation as MDG A0..A3. A valid action snapshots turns before changing one mirror modulo four. Undo restores one snapshot and recomputes illumination, including after winning. Reset restores the current room's authored state. Selection alone does not count as a move. Enable Next only while the current receiver is illuminated. Next loads the next room fresh; after room six show a completion state and a Play again action returning to room one. Do not advance automatically or lock undo on a win.

Render the room with the library WebGL2 view and a fixed isometric perspective camera. Draw the beam and optical target feedback projected from world positions using view.project; mirror geometry uses live parameters, not reconstructed mesh transforms. Provide visibly labeled mirror buttons and selected state; pointer/touch activation turns a mirror. Keyboard 1–4 selects an active mirror, left/right turns the selection backwards/forwards, Z undoes and R resets. Do not intercept modified keys or shortcuts in links/editable form controls. Provide native Undo, Reset and Next/Play again buttons, move/room status, concise instructions, live outcome feedback, keyboard focus and 44px touch targets. Controls stay usable at 390px width without horizontal overflow.

Resize with viewport/DPR changes and reproject overlays; cap DPR to 2. Suspend decorative animation while hidden, avoid a time-based simulation, cancel frames and dispose on final page exit, preserve state across cached navigation. Startup/room failures show visible text and showcase/editor navigation, disable game actions and release the renderer. The primary scene is editable, and all registered previews exist as local images. No unsolicited audio.

## IR Mapping

Existing MDG presets, live pose parameters, materials, geometry, getAnchors, project and view lifecycle. Puzzle state, optics and projected beam overlay belong to the host. No library API changes.

## Errors and Edge Cases

Reject invalid optical metadata through the host error UI; invalid mirror selections and empty undo are no-ops. A missed receiver stops at bounds; a boundary emitter pointing outward terminates immediately at that finite boundary position. If no boundary intersection exceeds epsilon (e.g. a sub-epsilon room), terminate at the current finite point. Loops cap safely. Reset/undo recompute win feedback without changing room. Use finite extent and bounded rays to prevent unbounded work. Loading another room must not inherit previous live angles or move history.

## Acceptance Criteria

- Given isolated optical fixtures, when tracing direct, reflected, missed, parallel or cyclic paths, then nearest intersections and receiver state follow the defined deterministic rules.
- Given each shipped room, when a valid solution is applied, then the receiver illuminates; initial state remains unsolved.
- Given turns and a win, when undo/reset/next is used, then the specified state/history and room progression are preserved.
- Given desktop or phone layouts, when playing via buttons or keyboard, then controls and projected geometry remain aligned; malformed anchors show error/navigation.

## Test Plan

First write tagged pure optics/state tests in playground `test/conformance/deployment/prismwake.test.ts`, then implement validated anchors, trace/state, scene/presets, host and registry. Map RND-R244 to reflection/nearest/bounds/loop/invalid tests; RND-R245 to undo/reset/progression tests; RND-R246 to input mapping/registry tests and browser evidence. Add shipped-room solvability and scene validation to `test/conformance/scene/gallery.test.ts` (isolated fixtures stay independent of artwork). Extend Pages smoke for Prismwake and both static mounts. Verify both full checks and workspace traceability, browser six-room playthrough, keyboard/undo/reset, phone layout, missing anchors, previews and editor links. Refresh gallery artifacts with the generator.

## Parity Notes

Original host-owned game, unrelated to Pascal behavior. No protected music or external assets.

## Open Questions

None.

## Changelog

- 2026-12-30 — Superseded by owner request to retire this game and its
  gallery sample in favor of Dustline (SPEC-1290). Retain the requirements
  and prior verification as history. Only this title's dedicated code,
  assets and acceptance cases retire. Shared game checks remain active.

- 2026-12-29 — Drafted the owner-requested Prismwake first playable scope and explicit optics/state/lifecycle contract.
- 2026-12-29 — Approved under ADR-0009 after authoring self-review and independent spec review. Recorded move-count and signed rotation conventions; optics, bounded work, state transitions, ownership and accessible lifecycle are explicit.
- 2026-12-29 — Clarified that shortcut exclusions cover editable form controls; native button Enter/Space activation remains available while mirror buttons retain arrow shortcuts.
- 2026-12-29 — Conformance review found an outward boundary-emitter edge case and incomplete modified/editable keyboard guards. Clarified immediate boundary exit semantics; added regressions and corrected both within the approved optics/input contract.
- 2026-12-29 — Implemented the six-room game, semantic scene presets, anchor-driven optical solver, undo/reset/progression, accessible projected controls, responsive observatory, gallery entry and previews. Four isolated tagged tests and six-room solvability acceptance pass. Independent conformance review passed after boundary-exit and keyboard guard fixes. Chromium played every room via actual buttons and verified replay, undo/reset, modifiers/editable fields, phone controls and startup error/navigation.
- 2026-12-29 — Verified RND-R244–246 with both full check suites (library 1477 passed/21 skipped; playground 267 passed/17 skipped), workspace traceability, independent review and Chromium 148 SwiftShader six-room/phone/error playthrough. Production Pages smoke passed at / and /modeler-playground/, auditing 165 manifests and 574 built URLs at each mount. No publication or library runtime changes.
