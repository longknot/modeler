---
id: SPEC-0710
title: Webapp Actions Menu and Scene Parameter Overlay
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-14
---

# SPEC-0710 — Webapp Actions Menu and Scene Parameter Overlay

## Summary

Move Compile and exports into a top-right Codicon menu, and put presets and stacked
parameter sliders in a scene overlay shown on hover, with keyboard/touch access.

## Motivation

The owner requested a compact action menu and parameter controls that appear over
the scene instead of permanently consuming preview space.

## Goals and Non-goals

Goals: accessible menu, hover overlay, continuous sliders, preset synchronization,
responsive placement and existing rendering/export workflows. Non-goals: new engine
APIs, parameter types/ranges, authentication, saved settings or renderer changes.

## Terminology

Scene window means #view (canvas container). Menu means the top-right Actions button
and its popup. Overlay means the parameter region positioned inside the scene window.

## Requirements

- **RND-R151** (MUST) The rightmost top toolbar action MUST be a locally bundled Codicon menu button opening Compile, Export STL and Export PNG actions with descriptive names, retained disabled states and compile shortcut; menu actions MUST support keyboard navigation and dismissal. The menu MUST also include a Documentation anchor to https://longknot.github.io/modeler-docs/, opening a new tab with noopener noreferrer, participating in the same keyboard navigation, Enter/Space activation and selection dismissal, and remaining available during scene loading or compile errors.
- **RND-R152** (MUST) Presets and parameters MUST live inside a scene overlay shown on mouse/pen hover over the scene window, also operable by a Parameters toggle through keyboard/touch; absent metadata MUST hide the empty overlay and toggle.
- **RND-R153** (MUST) The overlay MUST place presets before vertically stacked parameters, using bounded numeric sliders with current value readouts while retaining boolean/enum controls; numeric edits and preset applications MUST update the scene and controls without replacing the active slider or losing its focus/drag.
- **RND-R154** (MUST) Opening/closing the menu or overlay MUST preserve source, parameters, canvas and geometry, leave camera interaction outside the overlay usable, and keep overlays out of PNG/STL exports.
- **RND-R155** (MUST) Menu and overlay MUST fit desktop, phone and short landscape viewports with scrollable content when needed, usable focus and touch targets, hidden controls excluded from keyboard/AT traversal, and text fallback if the icon font fails.

## Grammar and Interface

No public API changes. Preserve #compile/#stl/#png and #presets/#params, native
buttons/inputs and existing application actions. New #action-menu-button controls
#action-menu (role=menu), with native action buttons and the Documentation anchor role=menuitem. New
#scene-parameters-button controls #parameter-panel (named region), both inside
#scene-parameter-controls within #view. Locally map Codicon menu U+EB94 and
settings U+EB52 alongside the existing font/glyphs/notices.

## Semantics

The Actions trigger has aria-haspopup=menu, aria-expanded, aria-controls and title;
it visually shows the menu symbol after font readiness, with visible Menu fallback.
Items have icons plus full Compile/Export STL/Export PNG labels, preserving the
primary compile styling and existing IDs/events/shortcut. Popup starts closed. Enter/Space/click opening focuses the first enabled item;
Documentation remains enabled while model actions are disabled; a menu with no enabled items retains trigger focus.
Trigger Enter/Space/click toggles; ArrowDown/Up opens first/last enabled item.
Inside popup ArrowUp/Down wrap enabled items; Home/End reach first/last; Escape
closes and restores trigger focus. Selection closes/restores focus. Outside pointer
dismisses without stealing focus. Tab closes then continues normal tab order.

The parameter overlay is absolutely positioned at the upper right inside #view,
without consuming preview layout space. Preset select precedes parameter rows.
Numeric rows show name/value above full-width range; int uses step1, float uses
existing any step. Authored min/max stay fixed. Missing bounds use UI-only finite
fallbacks (0..100 int, 0..1 float), extended to include accepted default/current
values. Preset updates extend these soft bounds as needed; they do not shrink while
metadata is unchanged, so dragging does not move its own range. These UI bounds do
not add engine constraints. Boolean checkbox and
enum select remain native. Every control has a stable accessible parameter name.
Numeric/preset updates reuse existing metadata controls when compiling unchanged
source, synchronize readouts/values, keep focus/node/drag identity and preserve
selected presets until a manual parameter edit clears selection. Source/backend
changes may rebuild metadata controls and reset preset selection to the placeholder. The existing setParams/compile operation
continues producing the scene; no parameter semantics or library API changes.

Hover opens the region. Leaving the scene hides it unless pinned by its Parameters
button or focus remains inside the panel. Button activation toggles pinning (touch
needs no hover); Escape closes and restores button focus, suppressing immediate
hover reopening until re-entry or explicit activation. Outside pointer clears pin
and dismisses until scene re-entry or explicit activation, even if the pointer
remains on the canvas inside #view. Tabbing to Parameters then Enter/Space opens it; hidden inputs have
no tab stops/AT presence. The toggle reports visible expanded state and has an
accessible name/title; settings icon has text fallback and is decorative. Empty
metadata hides the wrapper and resets state. Parameter/preset values survive mere
visibility changes. Existing disabled metadata while backend starts is retained.

Popup and panel sit above canvas/UI content, fit available width/height and scroll
internally. Button hit areas remain at least40px desktop/44px at820px breakpoint.
Overlay input/pointer/wheel events do not reach camera controls attached to canvas;
canvas gestures outside its footprint continue working. Overlay is DOM only and
must not enter canvas capture or STL output. Opening either UI never compiles,
uploads geometry, changes source or recreates renderer/canvas. Existing font
loading/fallback and Gallery-first Editor/Gallery/none transitions are preserved.

## IR Mapping

Wrapper-only markup, CSS, menu/overlay event handling and control synchronization.
No IR, shaders, rendering backend or public library API changes.

## Errors and Edge Cases

An all-disabled menu can open and be dismissed without activating anything.
Failed or pending compilations retain accurate action/metadata disabled states.
No parameters/presets means no empty overlay. An overflowing panel remains contained
and scrollable on short scenes. Font failure keeps Menu/Parameters text and full
menu item names. Escape inside panel does not trigger a camera gesture.

## Acceptance Criteria

Given startup, then Gallery remains selected and the rightmost toolbar button opens
the three named actions. Given keys/outside pointer/selection, then navigation,
dismissal and focus work; downloads and Ctrl/Meta+Enter still work.
Given parameterized source, hovering #view shows preset-first stacked controls;
leaving without focus/pin hides them. Given keyboard/touch activation, then the same
panel is operable and dismissible. Given empty metadata, then no empty UI remains.
Given slider keyboard/continuous pointer edits or presets, then values/readouts and
scene agree, focus/node identity remains, and hiding/reopening retains values.
Given overlays and gestures/exports, then canvas/source identity, correct camera
behavior and overlay-free output are preserved. Given narrow/short layouts or
font failure, then content and controls remain usable without page overflow.

## Test Plan

External-link amendment: `../modeler-playground/scripts/check-pages.mjs` verifies the built toolbar/menu at both deployment mounts, exact native link attributes and popup activation, keyboard/dismissal, responsive targets and blocked-font mobile fallback. Existing tagged owner tests remain in the table below.

| Requirement | Test |
| --- | --- |
| RND-R151 | browser-harness/actions-overlay.test.ts tagged native witness: menu pointer/keys/focus/states/compile/exports/shortcut |
| RND-R152 | same: hover/leave/pin/Escape/outside/keyboard/touch/empty metadata |
| RND-R153 | same: numeric authored/soft bounds including out-of-fallback defaults/presets, readouts/vertical order, continuous drag/node/focus, preset synchronization and boolean/enum |
| RND-R154 | same: show/hide zero uploads/source/canvas invariance, camera gestures and PNG/STL; existing action/camera regressions |
| RND-R155 | same: desktop/phone/short containment/scroll/focus/touch/fallback; local glyph asset test in SPEC0700 |

Tests first, wrapper build, targeted native acceptance plus affected existing action,
icon/pane/editor/camera regressions, full npm run check and independent conformance
review precede Verified. Adapt tests to open the real menu/overlay before interacting,
never bypass new UI with forced clicks. Inspect responsive screenshots/public build.

## Parity Notes

No legacy changes. Wrapper presentation changes only. Native discrete parameter
controls remain; numeric controls keep existing engine bounds and update behavior.

## Open Questions

None. Keyboard/touch Parameters toggle complements the requested hover behavior.

## Changelog

- 2026-12-05 — Proposed owner-requested actions menu and hover parameter overlay,
  including accessible alternatives, continuous sliders and unchanged engine behavior.

- 2026-12-05 — Independent review revisions: defined expanding UI-only soft bounds for unbounded values, latched outside dismissal, first-enabled menu focus and preset reset on source/backend replacement.

- 2026-12-05 — Approved under ADR0009 after independent re-review and authoring/self-review: finite expanding soft bounds, explicit dismissal/focus semantics, tagged tests and no library changes.

- 2026-12-05 — Implemented the top-right menu and scene-contained hover/pinned
  overlay, expanding soft slider bounds/readouts and control reuse for parameter
  edits, presets and same-source Compile. Source/backend replacements rebuild controls.
- 2026-12-05 — Verification evidence: full npm run check exit0 (1146pass/29optional
  skips), wrapper production build, all four new native acceptance cases and final
  Knots preset/canonical URL regression pass. Existing editor/export/camera/pane/
  backend and icon regressions pass. Tests caught/fixed PNG selection dismissal
  during synchronous disabling and same-source preset/bounds resets. Inspected
  desktop/phone/landscape popup/overlay screenshots and public production assets.

- 2026-12-05 — Verified after independent conformance PASS across all five requirements; no remaining blockers or weakened assertions. Final static/spec/trace settlement and durable handover updated.

- 2026-12-05 — SPEC0730 adds exclusive Assets/Editor/Gallery/none selection, relocates font disclosure controls into Assets and adds Save scene to the action menu. Gallery-first and existing action IDs retained.

- 2026-12-09 — Owner-requested Documentation menu link amendment approved under ADR0009 after authoring self-review. RND-R151 adds an exact external destination/new-tab policy and preserves keyboard wrapping/dismissal for both anchors and buttons. Documentation remains available while scene actions load/fail. Native menu acceptance is updated for the added enabled item; existing compile/export checks remain. Real production smoke checks cover keyboard and pointer navigation, fallback and responsive targets without fetching external sites.

- 2026-12-09 — External navigation amendment Implemented then Verified after
  independent spec/code/final-layout conformance review PASS. Full library and
  webapp checks pass; same production artifact passes both deployment mounts with
  exact URLs/new-tab activation, keyboard/menu, responsive and blocked-font checks.
  Native toolbar/menu/fallback tests pass5/0skip; final compact-layout native
  toolbar rerun passes1/0skip. Stable IDs/ownership and all active geometry/export
  assertions retained. Evidence in IMPLEMENTATION_STATUS.md; no remote writes.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
