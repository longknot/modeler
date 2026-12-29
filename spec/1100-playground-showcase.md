---
id: SPEC-1100
title: Playground showcase and standalone walkthroughs
status: Verified
owners: [webapp]
created: 2026-12-25
updated: 2026-12-29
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
- **RND-R214** (MUST) The gallery MUST link to a responsive showcase, which MUST present each registered experience with preview imagery, a description, launch and editable sample links and keyboard-accessible viewpoint selection. The showcase header MUST use the docs wordmark cube geometry in showcase amber and mark the current entry with a moving underline as defined below.
- **RND-R215** (MUST) The walkthrough MUST load the same bundled manifest, source and images as its editable sample, apply a selected viewpoint and run the native first-person controls and effects with the lifecycle below.

- **RND-R243** (MUST) Halcyon MUST derive collision footprints, walkable/map bounds and area-label regions from validated scene anchors, sharing the compile-default snapshot with movement, HUD and contact-mask generation.

## Grammar and Interface

The editor stays at ./ with existing ?sample= links. Add ./showcase/ and ./showcase/<slug>/ with real index.html files. The playground owns a typed registry containing unique lowercase kebab-case slugs, titles, descriptions, gallery sample names and nonempty lists of labeled viewpoints with unique preset names and preview URLs. The landing page launches the selected preset through ?view=<preset>. Missing or unknown views use the first. Opening the sample in the editor selects the shared sample via its normal ?sample= link, starting at its authored defaults.

## Semantics

The showcase wordmark uses the 28-unit cube and 1.5-unit stroke from the docs
header and links to https://modelerjs.org. Keep the separate Playground link
pointing to the editor at the current mount. Mark the entry at the vertical
midpoint of the visible content below the header with `aria-current="location"`.
On anchor navigation and scrolling,
move a single 3 CSS pixel underline to fit the selected label in its text color,
without shifting other labels or moving focus. Animate position and width unless
reduced motion is requested. Keep the underline aligned after resizing and
horizontal navigation scrolling. Reveal offscreen selections without disrupting
keyboard navigation.

Use document-relative links for local navigation. A gallery header link opens the showcase and a selected showcase sample exposes a direct launch link. Both pages link back to the editor. The landing page loads static previews without starting the renderer or loading scene resources. A walkthrough loads the library from the same source alias as the editor, without the editor UI or a duplicate embedded library. Viewpoint selection updates the preview and launch URL. Keep controls accessible at desktop and phone widths.

Use the scene loader and named material image decoder relative to the fetched manifest. The orbital walkthrough uses a live camera, WebGL2 surface and post hooks, a planar deck reflection and a local contact mask. Support arrows/WASD, Q/E strafe, Shift, drag-look, collision sliding, on-screen movement buttons, a map and compass, R or Reset to restore the launch pose and H to toggle the HUD. Keep explicit navigation to the showcase and the sample. Resize the canvas on viewport changes. Clear movement on blur, release controls and renderer on final page exit and retain or resume on back-forward cache restore. Provide visible loading and error feedback with a route back on failure. Preserve default gallery provenance and the isolation rules of SPEC-0830.

### Halcyon anchor contract

Read SPEC-1320 getAnchors at compile defaults before applying the launch pose.
Convert all position components to authored metres by dividing by .24. Require
exactly one `walk.min`, `walk.max`, `map.min`, `map.max` and
`zone.observatory.min/max`, `zone.docking.min/max`, `zone.transit.min/max`.
Bounds are ordered horizontal x/z corners. Four repeated `collision.0` through
`collision.3` labels describe each solid footprint; pair equal occurrence
indices, require equal nonzero counts, and take horizontal min/max over all
four corners to form a world-axis-aligned rectangle after transforms.
Reject missing/duplicate singleton labels, unequal corner counts, nonfinite
world/converted values, nonfinite rectangle widths/heights or zero/inverted
extents. Reject before attaching controls and show existing failure/navigation.
Snapshot arrays must be detached from subsequent live poses. Remove host
collision JSON. Footprints should be authored within their prop wrappers so
moving/scaling/rotating an invocation also moves its collision region.

Movement uses anchored walk bounds inclusively, retaining radius .25 obstacle
clearance, separate-axis sliding and caller eye height. Area labels use strict
interior tests in Observatory, Docking bay, Transit priority, then Promenade.
The HUD fits the anchored map bounds into its existing frame and uses the same
footprints. Mask generation uses anchored map bounds for pixel/UV conversion
and wall strips, with .3 metres inner wall inset and 1 metre outer reach;
retain mask dimensions, blur, reflection and post-processing settings. Existing
camera presets, input, reset and navigation remain unchanged. A temporary
headless view may compile and read placements before renderer construction,
since auxiliary images are constructor inputs; dispose it on success or error.
This introduces no new library API or renderer behavior.

## IR Mapping

Existing version 1 scene, MDG live parameters, presets and material images. Controls, collision data and effects belong to the separate host.

## Errors and Edge Cases

HTTP failures, scene diagnostics, image failures, missing configured presets, rendering setup and compilation errors produce visible text. Invalid requested view names fall back without fetching unregistered resources. The deployment smoke server resolves directory URLs only to real nested index documents.

## Acceptance Criteria

- Given the showcase at desktop and phone widths, when following an entry link,
  scrolling to another panel or resizing, then one underline tracks the current
  label and reduced motion gives immediate placement.
- Given either deployment mount, when inspecting the header links, then the
  modeler.js wordmark targets the product website and Playground targets the local editor.

- Given one build at either mount, when the visitor opens the showcase, launches an experience and refreshes, then the nested document and all assets resolve within that mount.
- Given a keyboard or phone visitor, when selecting a preview and launching, then the matching camera starts and reset restores that pose.
- Given the launched walkthrough, when the visitor opens the sample, then the editor loads the same source and textures. Failed startup leaves visible feedback and navigation.

- Given transformed isolated footprint and region anchors, when moving or
  updating the HUD/mask, then collision, bounds and labels follow the snapshot.
- Given missing or malformed placement data, when launching, then visible
  startup failure retains navigation and no controls are attached.

## Test Plan

Implement registry and build entries, shared scene loading, landing page, navigation and walkthrough, then deployment checks. Use test/conformance/deployment/showcase.test.ts in the playground. Extend scripts/check-pages.mjs to smoke the live registry under both supported mounts. Keep live artwork out of fixed assertions.

| Requirement | Tagged case |
| --- | --- |
| GOV-R013 | multi-page build and nested mount resolution |
| RND-R214 | registry, launch and gallery links, wordmark and current-entry indicator in showcase.test.ts and scripts/check-pages.mjs |
| RND-R215 | selection, movement and shared manifest loading with isolated inputs |

RND-R243 plan: first add tagged isolated tests in playground
`test/conformance/deployment/halcyon-anchors.test.ts`, then implement a typed
snapshot reader and region/mapping helpers, annotate prop wrappers and bounds,
wire movement/HUD/mask startup and remove collision JSON. Test transformed
corners, sliding/bounds, region priority, mask coordinate conversion, invalid
inputs and live snapshot stability. Add shipped annotation acceptance to
`test/conformance/scene/gallery.test.ts`. Run both project checks, workspace
traceability and browser launch/reset/labels/error checks; refresh source
provenance via gallery generation.

## Parity Notes

New webapp-only pages. Existing root editor and query semantics remain unchanged.

## Open Questions

None.

## Changelog

- 2026-12-29 — Implemented and verified RND-R214 header changes. Independent
  conformance review and Chromium checks passed for both mounts, including
  anchor jumps, scrolling, responsive overflow, motion preferences and
  homepage and editor destinations.

- 2026-12-29 — Approved the requested product homepage link after independent and self-review.
  Keep the separate editor destination under RND-R214.

- 2026-12-29 — Approved the requested RND-R214 refinement under ADR-0009
  after self-review and independent review. Identify the current experience
  without shifting labels, including when the header scrolls out of view.

- 2026-12-25 — Drafted the shared static site and independent experience contracts.
- 2026-12-25 — Approved under ADR-0009 after independent and self-review. The deployment paths, navigation, shared scene handling, controls, error behavior and isolated tests are defined.
- 2026-12-25 — Implemented the registered pages, shared scenes, gallery navigation and walkthrough controls with tagged tests and a two-mount browser check.
- 2026-12-25 — Verified after independent conformance review, both project checks, and Pages smoke tests at / and /modeler-playground/ with 160 gallery entries. Native WebGL2 checks covered desktop and simulated phone input, reset, invalid viewpoints and startup error feedback.
- 2026-12-25 — Added SPEC-1110 animation entries alongside the original walkthrough.
- 2026-12-28 — Approved the game launch extension under ADR-0009 after reviewing SPEC-1290. Game options use the same accessible selection and link behavior.

- 2026-12-29 — Proposed RND-R243 for owner-approved next showcase refactoring, Halcyon. Anchor placements replace duplicated host data while retaining presets, controls and rendering settings.
- 2026-12-29 — RND-R243 approved under ADR-0009 after spec-authoring and spec-reviewer checklist self-review: labels, units, validation, transformed footprints, ownership, lifecycle and tagged acceptance are explicit. Independent review is in progress and any findings will be resolved before verification.
- 2026-12-29 — Independent spec review approved RND-R243 without blockers, confirming units, label/cardinality rules, lifecycle, mappings and testability. CPU preflight uses an explicitly unavailable backend and identical loaded source/images/default parameters.
- 2026-12-29 — Implemented RND-R243 with validated prop footprint/bounds/zone anchors, unavailable-backend CPU preflight, shared movement/HUD/mask data and three isolated tagged tests plus shipped-scene acceptance. Independent conformance review passed. Geometry arrays and STL are byte-identical; all 31 previous footprints match within 1.8e-15 metres. Browser launches, movement/reset, labels and missing-anchor failure/navigation passed for all three views.
- 2026-12-29 — Verified RND-R243 after both full check suites passed (library 1477 passed/21 skipped; playground 261 passed/17 skipped), workspace traceability and Chromium 148 SwiftShader checks. Regenerated the preview and source provenance; CPU geometry and STL remain byte-identical despite changed rerendered thumbnail bytes. No library runtime changes.
