---
id: SPEC-1100
title: Playground showcase and standalone walkthroughs
status: Verified
owners: [webapp]
created: 2026-12-25
updated: 2026-12-28
---

# SPEC-1100 — Playground showcase and standalone walkthroughs

## Summary

Publish a showcase landing page and independent interactive experiences in the existing static playground build. Halcyon is the initial walkthrough.

## Motivation

A standalone experience can demonstrate custom controls, reflections and post-processing while the editor exposes the same model for modification.

## Goals and Non-goals

Reuse the playground repository, Modeler source aliases, gallery assets, verification and Pages deployment. Keep code for the editor and each experience independently loaded. No new library API, remote services, history router or automatic publication. SPEC-1110 extends the registry to animation players. SPEC-1290 extends it to games, where viewpoints select starting areas or rendering options.

## Terminology

A showcase entry describes an independently built document, an editable sample and a list of launch viewpoints. A mount is the public site root or project subdirectory from SPEC-0800.

## Requirements

- **GOV-R013** (MUST) The Vite build MUST include the unchanged editor route, showcase and each registered experience in one dist, supporting direct nested navigation and refresh under both mounts without a fallback server.
- **RND-R214** (MUST) The gallery MUST link to a responsive showcase, which MUST present each registered experience with preview imagery, a description, launch and editable sample links and keyboard-accessible viewpoint selection.
- **RND-R215** (MUST) The walkthrough MUST load the same bundled manifest, source and images as its editable sample, apply a selected viewpoint and run the native first-person controls and effects with the lifecycle below.

## Grammar and Interface

The editor stays at ./ with existing ?sample= links. Add ./showcase/ and ./showcase/<slug>/ with real index.html files. The playground owns a typed registry containing unique lowercase kebab-case slugs, titles, descriptions, gallery sample names and nonempty lists of labeled viewpoints with unique preset names and preview URLs. The landing page launches the selected preset through ?view=<preset>. Missing or unknown views use the first. Opening the sample in the editor selects the shared sample via its normal ?sample= link, starting at its authored defaults.

## Semantics

Use document-relative links. A gallery header link opens the showcase and a selected showcase sample exposes a direct launch link. Both pages link back to the editor. The landing page loads static previews without starting the renderer or loading scene resources. A walkthrough loads the library from the same source alias as the editor, without the editor UI or a duplicate embedded library. Viewpoint selection updates the preview and launch URL. Keep controls accessible at desktop and phone widths.

Use the scene loader and named material image decoder relative to the fetched manifest. The orbital walkthrough uses a live camera, WebGL2 surface and post hooks, a planar deck reflection and a local contact mask. Support arrows/WASD, Q/E strafe, Shift, drag-look, collision sliding, on-screen movement buttons, a map and compass, R or Reset to restore the launch pose and H to toggle the HUD. Keep explicit navigation to the showcase and the sample. Resize the canvas on viewport changes. Clear movement on blur, release controls and renderer on final page exit and retain or resume on back-forward cache restore. Provide visible loading and error feedback with a route back on failure. Preserve default gallery provenance and the isolation rules of SPEC-0830.

## IR Mapping

Existing version 1 scene, MDG live parameters, presets and material images. Controls, collision data and effects belong to the separate host.

## Errors and Edge Cases

HTTP failures, scene diagnostics, image failures, missing configured presets, rendering setup and compilation errors produce visible text. Invalid requested view names fall back without fetching unregistered resources. The deployment smoke server resolves directory URLs only to real nested index documents.

## Acceptance Criteria

- Given one build at either mount, when the visitor opens the showcase, launches an experience and refreshes, then the nested document and all assets resolve within that mount.
- Given a keyboard or phone visitor, when selecting a preview and launching, then the matching camera starts and reset restores that pose.
- Given the launched walkthrough, when the visitor opens the sample, then the editor loads the same source and textures. Failed startup leaves visible feedback and navigation.

## Test Plan

Implement registry and build entries, shared scene loading, landing page, navigation and walkthrough, then deployment checks. Use test/conformance/deployment/showcase.test.ts in the playground. Extend scripts/check-pages.mjs to smoke the live registry under both supported mounts. Keep live artwork out of fixed assertions.

| Requirement | Tagged case |
| --- | --- |
| GOV-R013 | multi-page build and nested mount resolution |
| RND-R214 | registry, launch and gallery links |
| RND-R215 | selection, movement and shared manifest loading with isolated inputs |

## Parity Notes

New webapp-only pages. Existing root editor and query semantics remain unchanged.

## Open Questions

None.

## Changelog

- 2026-12-25 — Drafted the shared static site and independent experience contracts.
- 2026-12-25 — Approved under ADR-0009 after independent and self-review. The deployment paths, navigation, shared scene handling, controls, error behavior and isolated tests are defined.
- 2026-12-25 — Implemented the registered pages, shared scenes, gallery navigation and walkthrough controls with tagged tests and a two-mount browser check.
- 2026-12-25 — Verified after independent conformance review, both project checks, and Pages smoke tests at / and /modeler-playground/ with 160 gallery entries. Native WebGL2 checks covered desktop and simulated phone input, reset, invalid viewpoints and startup error feedback.
- 2026-12-25 — Added SPEC-1110 animation entries alongside the original walkthrough.
- 2026-12-28 — Approved the game launch extension under ADR-0009 after reviewing SPEC-1290. Game options use the same accessible selection and link behavior.
