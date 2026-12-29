---
id: SPEC-1290
title: Playable showcase games
status: Verified
owners: [webapp]
created: 2026-12-28
updated: 2026-12-29
---

# SPEC-1290 — Playable showcase games

## Summary

Extend SPEC-1100 with independently loaded games alongside the walkthroughs and animation players.

## Motivation

Visitors can play a game, then inspect its primary scene in the editor.

## Goals and Non-goals

Preserve the supplied games, sound controls and progression using the shared Modeler build. No new library API, external service, save system or automatic deployment.

## Terminology

A launch option selects a starting area or a rendering setting. The primary scene is the editable lagoon or arena. The game host owns the simulation and additional areas.

## Requirements

- **RND-R232** (MUST) Game entries MUST implement the showcase navigation and launch option contract below.
- **RND-R233** (MUST) The swimming game MUST start in the selected area with a fresh quest and allow travel and collection as defined below.
- **RND-R234** (MUST) The arena game MUST apply the selected deck option and preserve the playable session across successful reflection toggles.

- **RND-R241** (MUST) Lilytide MUST derive its lagoon pickup, gate, castle and bounds coordinates and cavern entrance and pearl coordinates from named scene anchors using the contract below, rejecting missing, duplicate or nonfinite placements before gameplay.

## Grammar and Interface

Extend Experience.kind with 'game'. Each registered viewpoint supplies a named launch option through the existing view query and static preview. Use the first option for absent or unknown values. Keep all registered entries reachable by keyboard and on phones without document overflow. A horizontally scrolling list of links is allowed. Keep the primary scene's gallery link, and offer links to the showcase and primary editor sample from each game menu and on startup errors.

## Semantics

Use document-relative local assets, load the primary manifest with the shared scene loader, and import the same Modeler alias as the editor. No inline runtime or editor UI in either game. Launch without audio until user interaction. Retain the supplied keyboard and pointer or touch controls, mute, pause, restart and resize behavior. Pause active gameplay on page hide and release renderer resources on final exit. Retain a paused game on cached navigation.

The swimming options select lagoon, coral or moonstone in that order. Both cavern starts are at the entrance and allow immediate surfacing. Start with zero of six butterflies and zero of two pearls. Restart returns to an empty lagoon quest. The arena offers reflective and standard decks, in that order. Enter from the menu, pause to toggle reflections and resume without resetting objectives.

### Lilytide placement contract

After compilation, read getAnchors(name) from SPEC-1320. Require exactly one of each label: lagoon `lily.0` through `lily.5`, `gate.1`, `gate.2`, `castle`, `bounds.min`, `bounds.max`; cavern `entrance`, `pearl`. Convert world positions to game metres with x = -10 * world.x and z = 10 * world.z. Require finite world and converted components. bounds.min/max are the minimum/maximum game coordinates after conversion, with ordered west/east and south/north bounds. Snapshot placements at compile defaults before live animation; animated butterflies and pearl hiding must not move collection targets. Reload cavern placements on each area compilation. Load lagoon placements before any selected cavern starts so surfacing has valid destinations. Keep JSON only for collision grid, cell size and area names; keep progression, collision, launch options and pickup radii unchanged. All placement consumers (quest, chart, navigation and effects) use the resolved coordinates. Startup/area placement errors follow the existing visible failure path.

## IR Mapping

Existing WebGL2 scene compilation, live parameters, surface shader and planar reflection options. Game state stays in the host.

## Errors and Edge Cases

Never use query strings as asset paths. A failed reflective initialization retries the standard deck and indicates the fallback. Other scene, shader or renderer startup failures show visible text and navigation. Failed area compilation stops play with a visible error.

## Acceptance Criteria

- Given a static build at either mount, when a game is selected and refreshed, then its chosen option is applied and the editor opens the primary scene.
- Given a fresh cavern launch, when the visitor surfaces, then the lagoon loads with no pickups awarded.
- Given a paused arena, when the visitor changes the deck successfully, then resume returns to the same session.

- Given isolated annotated scenes, when transformed placements change, then game coordinates, collection, travel and navigation follow the resolved poses.
- Given absent, duplicate or nonfinite placements, when loading an area, then loading fails before play.

## Test Plan

Add tests in playground test/conformance/deployment/games.test.ts, then implement the registry, hosts and static assets. Extend scripts/check-pages.mjs to exercise registered games under both mounts. Keep fixed gameplay tests independent of gallery artwork per SPEC-0830.

| Requirement | Tagged case in games.test.ts |
| --- | --- |
| RND-R232 | [RND-R232] resolves game launch options, fallback and primary editor links |
| RND-R233 | [RND-R233] starts a fresh quest at each entrance and surfaces without pickups |
| RND-R234 | [RND-R234] switches deck configuration without changing session state |

RND-R241 maps to playground `test/conformance/deployment/lilytide-anchors.test.ts`: tagged cases for transformed scene placements, stable targets after live updates, invalid placements and quest collection/travel. Plan: write these tests first, implement a typed placement reader, annotate shipped scenes, wire compile lifecycle and remove duplicate JSON coordinates. Live gallery acceptance in playground `test/conformance/scene/gallery.test.ts` checks annotations independently of fixed regression fixtures.

## Parity Notes

New webapp-only hosts for user-supplied games. No Pascal behavior changes.

## Open Questions

None.

## Changelog

- 2026-12-28 — Drafted the shared game launch contract and two game adaptations.
- 2026-12-28 — Approved under ADR-0009 after independent and self-review. The static launch contract, gameplay defaults, fallback, navigation and test ownership are explicit.
- 2026-12-28 — Implemented the two game hosts and tagged tests. Independent conformance review passed after restoring Foundry pointer targeting and preserving pause during Lilytide travel. Lilytide shares its scene GLSL with the game and supplies a WGSL editor variant.
- 2026-12-28 — Verified RND-R232 through RND-R234 with tagged tests, independent review, both project checks and Chromium Pages checks at / and /modeler-playground/. Verified the editor shader on WebGL2 and WebGPU with SwiftShader.

- 2026-12-29 — Proposed RND-R241 for owner-requested anchor-based Lilytide refactoring. Engine API and collision grid semantics remain unchanged.
- 2026-12-29 — RND-R241 approved under ADR-0009 after authoring self-review and independent spec review. Resolved mirrored bounds ordering and converted-coordinate overflow validation; assigned playground test ownership. Existing requirements retain their verified evidence.
- 2026-12-29 — Implemented RND-R241 with a typed anchor placement reader, scene annotations and compile-time snapshots shared by quests, charts, navigation and effects. Four isolated regression tests plus live gallery annotation acceptance pass; independent conformance review passed. Browser checks passed all three launch areas, cavern surface/return, charts and missing-anchor failure navigation.
- 2026-12-29 — Verified RND-R241 after both repository check suites and workspace traceability passed. Chromium 148 SwiftShader passed lagoon/coral/moonstone startup, cavern surfacing and return, chart opening and missing-anchor failure/navigation. Regenerated the lagoon gallery preview; image bytes were unchanged and source provenance was refreshed.
