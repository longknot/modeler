---
id: SPEC-1290
title: Playable showcase games
status: Verified
owners: [webapp]
created: 2026-12-28
updated: 2026-12-30
---

# SPEC-1290 — Playable showcase games

## Summary

Extend SPEC-1100 with independently loaded games alongside the walkthroughs and animation players.

## Motivation

Visitors can play a game, then inspect its primary scene in the editor.

## Goals and Non-goals

Preserve the supplied games, sound controls and progression using the shared Modeler build. No new library API, external service, save system or automatic deployment.

## Terminology

A launch option selects a starting area or a rendering setting. The primary scene is the editable lagoon, arena or rally car. The game host owns the simulation and additional areas.

## Requirements

- **RND-R232** (MUST) Game entries MUST implement the showcase navigation and launch option contract below.
- **RND-R233** (MUST) The swimming game MUST start in the selected area with a fresh quest and allow travel and collection as defined below.
- **RND-R234** (MUST) The arena game MUST apply the selected deck option and preserve the playable session across successful reflection toggles.

- **RND-R241** (MUST) Lilytide MUST derive its lagoon pickup, gate, castle and bounds coordinates and cavern entrance and pearl coordinates from named scene anchors using the contract below, rejecting missing, duplicate or nonfinite placements before gameplay.

- **RND-R242** (MUST) The Last Foundry MUST derive arena bounds, obstacle rectangles, core targets, player/sentinel spawns, menu placements and exit targets from scene anchors using the contract below, validating them before accepting a replacement renderer.

- **RND-R257** (MUST) Dustline MUST follow RND-R232 with the three cameras, shared rally car and race controls defined below.

## Grammar and Interface

Extend Experience.kind with 'game'. Each registered viewpoint supplies a named launch option through the existing view query and static preview. Use the first option for absent or unknown values. Keep all registered entries reachable by keyboard and on phones without document overflow. A horizontally scrolling list of links is allowed. Keep the primary scene's gallery link, and offer links to the showcase and primary editor sample from each game menu and on startup errors.

## Semantics

Use document-relative local assets, load the primary manifest with the shared scene loader, and import the same Modeler alias as the editor. No inline runtime or editor UI in either game. Launch without audio until user interaction. Retain the supplied keyboard and pointer or touch controls, mute, pause, restart and resize behavior. Pause active gameplay on page hide and release renderer resources on final exit. Retain a paused game on cached navigation.

The swimming options select lagoon, coral or moonstone in that order. Both cavern starts are at the entrance and allow immediate surfacing. Start with zero of six butterflies and zero of two pearls. Restart returns to an empty lagoon quest. The arena offers reflective and standard decks, in that order. Enter from the menu, pause to toggle reflections and resume without resetting objectives.

### Lilytide placement contract

After compilation, read getAnchors(name) from SPEC-1320. Require exactly one of each label: lagoon `lily.0` through `lily.5`, `gate.1`, `gate.2`, `castle`, `bounds.min`, `bounds.max`; cavern `entrance`, `pearl`. Convert world positions to game metres with x = -10 * world.x and z = 10 * world.z. Require finite world and converted components. bounds.min/max are the minimum/maximum game coordinates after conversion, with ordered west/east and south/north bounds. Snapshot placements at compile defaults before live animation; animated butterflies and pearl hiding must not move collection targets. Reload cavern placements on each area compilation. Load lagoon placements before any selected cavern starts so surfacing has valid destinations. Keep JSON only for collision grid, cell size and area names; keep progression, collision, launch options and pickup radii unchanged. All placement consumers (quest, chart, navigation and effects) use the resolved coordinates. Startup/area placement errors follow the existing visible failure path.

### Foundry placement contract

Snapshot getAnchors at compile defaults before live sync. Convert all world
position components to game metres by dividing by .27 (no x mirroring).
Require exactly one `bounds.min`, `bounds.max`, `player.spawn`, `menu.player`,
`menu.sentinel`, `exit.target`, `exit.min`, `exit.max`, `core.0`–`core.2`, and
`sentinel.0`–`sentinel.4`. Bounds and exit min/max are ordered game x/z
corners. Four repeated labels `block.0`–`block.3` mark the four horizontal
corners of each solid obstacle, emitted inside its prop rule. Require equal,
nonzero counts; pair the same occurrence index across labels. The min/max
x/z over each four-corner group defines its world-axis-aligned collision and
shot-occlusion rectangle, including rotated/scaled props. Reject zero-area
rectangles. Require three finite position components and finite converted
values for every anchor and derived rectangle. Missing targets, unequal
corner counts and invalid bounds/rectangles fail through the existing visible
startup/replacement failure path; never use hardcoded placement fallbacks.

Collision, shot occlusion, routing, core/exit proximity, objective markers and
radar consume this snapshot. Collision bounds retain strict edges with entity
radius; core proximity remains distance <2.65. Exit interaction is strictly
inside its anchored rectangle, whose shipped extent preserves the prior
reachable area (x=-2.9..2.9, z=10.9..14.22). New sessions spawn player and five
sentinels at their anchors; initial sentinel y adds index*.1, and live hovering
uses anchored y + .18*sin(time*2.3+phase). Menu overrides only player and first
sentinel placement using menu anchors; retain existing menu angles and gameplay
headings. Snapshot targets do not follow live sentinel motion or hidden core
indicators. Reflection toggles and fallback validate a fresh snapshot and
publish it only with a successfully created renderer. They preserve player,
sentinel, objective, timer and paused session state, as RND-R234 requires.
Remove the host map JSON. Combat, scoring, effects, speeds, timers and media
remain host-owned; no change to music or audio assets.

### Dustline

Place Dustline immediately after Vingslag. Retire the Prismwake and Sunshift
routes and samples (SPEC-1330/1340). The game and editor share
games/dustline.scene.json and its editable dustline.mdg rally car. Present
Chase (default), High and Side in that order with local previews. C or the
camera button cycles them. Restart restores the selected starting camera.

Port the Dustline MDG edition to the playground using its custom WebGL2
renderer and fixed 120 Hz simulation. Keep terrain generation in JavaScript,
MDG scenery projected onto LAND and 14 ordered gates from sampled anchors.
Apply live position, quaternion, steering, wheel spin and suspension in one
batched update with the camera. Preserve obstacle contacts and gravity.
WASD, arrows or touch steer and drive. Space brakes, F recovers, R restarts,
P or Escape pauses, M toggles sound. Provide resume, recover, restart and
showcase/editor links in the pause menu. Retain the navigation on failure.
Do not require the spike checkout or generated standalone HTML at runtime.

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

- Given transformed anchor fixtures, when starting or interacting, then spawns,
  collision, occlusion and objectives use the resolved coordinates.
- Given a paused session, when reflection toggles or falls back, then validated
  placements update with its renderer and session state remains intact.

- Given a fresh Dustline launch at either mount, when selecting Side, driving,
  changing camera and restarting, then the speed increases, the camera cycles
  and restart restores Side at rest. The menu opens the editable vehicle.

## Test Plan

Add tests in playground test/conformance/deployment/games.test.ts, then implement the registry, hosts and static assets. Extend scripts/check-pages.mjs to exercise registered games under both mounts. Keep fixed gameplay tests independent of gallery artwork per SPEC-0830.

| Requirement | Tagged case in games.test.ts |
| --- | --- |
| RND-R232 | [RND-R232] resolves game launch options, fallback and primary editor links |
| RND-R233 | [RND-R233] starts a fresh quest at each entrance and surfaces without pickups |
| RND-R234 | [RND-R234] switches deck configuration without changing session state |

RND-R241 maps to playground `test/conformance/deployment/lilytide-anchors.test.ts`: tagged cases for transformed scene placements, stable targets after live updates, invalid placements and quest collection/travel. Plan: write these tests first, implement a typed placement reader, annotate shipped scenes, wire compile lifecycle and remove duplicate JSON coordinates. Live gallery acceptance in playground `test/conformance/scene/gallery.test.ts` checks annotations independently of fixed regression fixtures.

RND-R242 maps to playground `test/conformance/deployment/foundry-anchors.test.ts`
for transformed collision/spawn/objective fixtures, malformed placements,
snapshot stability and replacement preservation. Shipped scene annotation
acceptance belongs in `test/conformance/scene/gallery.test.ts`. Plan: tagged
failing tests first, reader and pure placement consumers, MDG annotations,
startup/reset/replacement wiring, remove map JSON, then both full check suites,
workspace traceability, browser launch/toggle/error checks and gallery provenance.

RND-R257 — playground test/conformance/deployment/dustline.test.ts checks
the registry, controls and lap progression. scripts/check-pages.mjs checks
launch, refresh, drive, camera, restart and navigation in the built game.
The live gallery check compiles the shared vehicle.

## Parity Notes

New webapp-only hosts for user-supplied games. No Pascal behavior changes.

## Open Questions

None.

## Changelog

- 2026-12-30 — Approved RND-R257 under ADR-0009 after independent and
  self-review. Existing live controls, projection and camera APIs cover
  the race. Only the playground owns the new tests and presentation.

- 2026-12-30 — Proposed RND-R257 for the owner's Dustline replacement.
  Keep the course in the game and expose the same live vehicle in the editor.

- 2026-12-28 — Drafted the shared game launch contract and two game adaptations.
- 2026-12-28 — Approved under ADR-0009 after independent and self-review. The static launch contract, gameplay defaults, fallback, navigation and test ownership are explicit.
- 2026-12-28 — Implemented the two game hosts and tagged tests. Independent conformance review passed after restoring Foundry pointer targeting and preserving pause during Lilytide travel. Lilytide shares its scene GLSL with the game and supplies a WGSL editor variant.
- 2026-12-28 — Verified RND-R232 through RND-R234 with tagged tests, independent review, both project checks and Chromium Pages checks at / and /modeler-playground/. Verified the editor shader on WebGL2 and WebGPU with SwiftShader.

- 2026-12-29 — Proposed RND-R241 for owner-requested anchor-based Lilytide refactoring. Engine API and collision grid semantics remain unchanged.
- 2026-12-29 — RND-R241 approved under ADR-0009 after authoring self-review and independent spec review. Resolved mirrored bounds ordering and converted-coordinate overflow validation; assigned playground test ownership. Existing requirements retain their verified evidence.
- 2026-12-29 — Implemented RND-R241 with a typed anchor placement reader, scene annotations and compile-time snapshots shared by quests, charts, navigation and effects. Four isolated regression tests plus live gallery annotation acceptance pass; independent conformance review passed. Browser checks passed all three launch areas, cavern surface/return, charts and missing-anchor failure navigation.
- 2026-12-29 — Verified RND-R241 after both repository check suites and workspace traceability passed. Chromium 148 SwiftShader passed lagoon/coral/moonstone startup, cavern surfacing and return, chart opening and missing-anchor failure/navigation. Regenerated the lagoon gallery preview; image bytes were unchanged and source provenance was refreshed.

- 2026-12-29 — Proposed RND-R242 for owner-requested Foundry anchor refactoring. Preserve gameplay and renderer replacement state; derive collision footprints from authored prop corners.
- 2026-12-29 — RND-R242 approved under ADR-0009 after authoring self-review and independent spec review. Explicit corner pairing, unit conversion, validation, lifecycle and test ownership preserve existing gameplay without a new engine API.
- 2026-12-29 — Implemented RND-R242: authored prop corners, named objective/spawn/bounds/menu anchors, typed snapshot validation and pure placement consumers. Removed the duplicated host JSON, preserved reflection replacement state and refreshed gallery provenance with unchanged image bytes. Four isolated tagged regressions plus live scene acceptance pass; independent conformance review passed.
- 2026-12-29 — Verified RND-R242 after both full project checks and workspace traceability passed. Chromium 148 SwiftShader host checks passed Standard/Reflective launches, anchored session/menu spawns, three-core activation, exit and exact paused simulation-state preservation on reflection toggles. Missing-core startup showed the visible error/navigation and kept play disabled. Additional 45-degree obstacle coverage passed.
