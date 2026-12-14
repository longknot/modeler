---
id: SPEC-0700
title: Webapp Codicon Toolbar
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-14
---

# SPEC-0700 — Webapp Codicon Toolbar

## Summary

Use locally bundled Codicons for common webapp actions, retaining accessible names,
stateful behavior and visible export formats. Text is the fallback until icons load.

## Motivation

The owner accepted the Codicon proposal to reduce toolbar label width while keeping
file formats distinguishable and the editor interface coherent with the extension.

## Goals and Non-goals

Goals: local assets/attribution, meaningful action symbols, accessible native controls,
responsive hit areas and working fallback. Non-goals: renderer/engine/API changes,
iconifying disclosures/parameter labels, dependencies on the VS Code package at build
or runtime, remote font/CDN requests, new settings or a broad toolbar redesign.

## Terminology

Icon-only is visual presentation; a descriptive accessible name is always present.
Ready means the local font successfully loaded through the browser font-loading API.

## Requirements

- **RND-R147** (MUST) The wrapper MUST bundle a pinned Codicon font and attribution locally, show symbols only after successful font loading, and retain visible text labels if loading fails or the font-loading API is unavailable.
- **RND-R148** (MUST) Icon actions MUST retain native accessible names/tooltips, disabled/pressed states and existing actions; STL/PNG format labels MUST remain visible. A toolbar GitHub link MUST use codicon-github (U+EA84), accessible name/title GitHub and visible GitHub text fallback, and open https://github.com/longknot/modeler in a new tab with noopener noreferrer. It MUST precede the rightmost Actions trigger and retain the same responsive hit areas and focus styling.
- **RND-R149** (MUST) The playback control MUST synchronize its play/pause glyph, accessible name, tooltip and fallback label through playback, pause, completion and source/timeline resets without replacing its button/icon nodes.
- **RND-R150** (MUST) The icon toolbar MUST retain keyboard focus/activation, usable desktop/mobile/short-screen layouts and at least40px desktop/44px narrow-screen hit areas, without horizontal page overflow or changing scene/editor state merely when the font becomes ready.

## Grammar and Interface

No library/public API changes. Preserve existing wrapper DOM action IDs and native
button/file-input types. Local public/icons/codicon.ttf is copied verbatim from the
existing VS Code extension asset; add LICENSE.txt, LICENSE-CODE.txt and provenance
README with upstream link/version and SHA256. CSS maps only the glyphs used here. SPEC0710 adds menu/settings glyphs and moves
Compile/exports into a popup with full visible labels; compact icon-only sizing
applies to the menu/Parameters triggers and remaining icon-only actions.

| Action | Codicon | Visible text after readiness | Accessible name |
| --- | --- | --- | --- |
| Open .mdg | folder-opened | none | Open .mdg on native input |
| Editor | code | none | Editor |
| Gallery | library | none | Gallery |
| Compile | tools | Compile (menu, SPEC0710) | Compile |
| Export STL | export | Export STL (menu, SPEC0710) | Export STL |
| Export PNG | export | Export PNG (menu, SPEC0710) | Export PNG |
| Reset view | debug-restart | none | Reset view |
| Play/Pause | play/debug-pause | none | Play/Pause |
| Actions menu (SPEC0710) | menu | none | Actions |
| GitHub | github | none | GitHub |
| Scene parameters (SPEC0710) | settings | none | Parameters |

## Semantics

Icon spans are decorative aria-hidden=true. Buttons have explicit aria-label and
nonempty native title tooltips; the native file input has its own accessible name
and tooltip. Editor/Gallery retain their existing title and aria-controls/pressed
state and Editor/Gallery/none transitions; Gallery remains the startup selection.
Compile retains its Ctrl/Meta+Enter shortcut and tooltip. Export types remain visible
even when icons are ready; their fallback labels are Export STL/Export PNG.

Startup markup contains usable textual labels and no visible private-use glyphs.
A source CSS @font-face points to the local public font; request it explicitly via
document.fonts.load. Only if at least one requested FontFace reports loaded, add a
root readiness class showing icons and hiding icon-only labels. SPEC0710 menu
actions retain their full visible labels. If the API is absent, rejects or never resolves, retain the text layout.
No external font endpoints, new timers or renderer/backend recreation. Font readiness
may resize the toolbar/preview through existing ResizeObserver rules; ordinary resize
redraw or tracing refinement reset is allowed, source compilation/upload is not.

Use20px glyphs. Once ready, icon-only actions use compact40px desktop/44px at the
existing820px breakpoint; export actions remain wide enough for their format text.
Fallback buttons retain the existing text layout and hit area. Native focus rings,
primary Compile styling, disabled opacity and active-pane styling remain visible.

Playback keeps dedicated icon and label spans within the existing button, updates
only glyph class/label/name/title, and retains plain Play/Pause textContent for
integration inspection. End/seek/compile transitions use the existing setPlayLabel
logic; no changes to timing, models, scene loading or exports. Hidden fallback text
is not the accessible name source once the icon-only label is hidden.

## IR Mapping

Wrapper-only markup/CSS/font-loading/play-label presentation. The same existing
IDs invoke all engine operations; no IR, geometry or shader changes.

## Errors and Edge Cases

Missing/malformed/blocked fonts or unavailable font API use text, without unhandled
rejections or blocking compilation/gallery loading. Slow font loads may leave text
visible indefinitely. Font success never re-enables disabled controls or changes
pressed state. No private-use glyph exposed as accessible text. Missing glyphs are
prevented by pinned asset/codepoint checks and native render inspection.

## Acceptance Criteria

Given startup and a valid local font, when loading completes, then action symbols
appear, icon-only labels disappear visually, formats remain visible and names/state
stay correct. Given font failure or missing API, then original text remains usable.
Given Editor/Gallery/none, edits, compile shortcut, file open and exports, then icon
controls perform the existing actions and accurately report state.
Given playback/pause/end/seek/source reset, then glyph/name/title/label agree and
button/icon nodes remain the same. Given desktop/phone/short landscape, then hit
areas and focus remain usable with no horizontal overflow.

## Test Plan

External-link amendment: `../modeler-playground/scripts/check-pages.mjs` verifies the built toolbar/menu at both deployment mounts, exact native link attributes and popup activation, keyboard/dismissal, responsive targets and blocked-font mobile fallback. Existing tagged owner tests remain in the table below.

| Requirement | Test |
| --- | --- |
| RND-R147 | ../modeler-playground/test/conformance/browser-harness/icon-toolbar.test.ts — pinned asset/licenses/codepoints and gated native font-success/failure/no-API witness |
| RND-R148 | native modeler-playground/test/browser.test.mjs icon toolbar case — names/labels/pressed/disabled/file/compile/export/reset plus existing workflows |
| RND-R149 | same — playback glyph/name/title/node identity, pause/end/seek/compile behavior |
| RND-R150 | same — keyboard focus, responsive sizes/overflow/state; existing pane/editor/layout/camera regressions |

Tests first, wrapper build, full core check with two workers, native success/fallback/
playback/action/layout tests, independent conformance review and screenshot inspection
precede Verified. Inspect the existing public share's locally served font and toolbar.

## Parity Notes

No legacy changes. Visual labels change only in the separate webapp; engine behavior
and existing native controls remain. The extension's asset is reused with notices,
without adding that project as a dependency.

## Open Questions

None for this trial. Further icon choices can be adjusted after owner feedback.

## Changelog

- 2026-12-05 — Proposed owner-approved Codicon trial for common actions, visible
  export formats, explicit accessibility, local font loading and usable text fallback.

- 2026-12-05 — Approved under ADR-0009 after independent spec-reviewer approval and self-review against authoring/review checklists; all four requirements have concrete acceptance tests, scope preserves existing controls and text fallback. Include empty font-load results in fallback coverage.

- 2026-12-05 — Implemented pinned local Codicons, success-only readiness, accessible
  native actions, visible export formats, stable playback spans and responsive CSS.
  Added tagged asset/glyph tests and six native success/playback/fallback/readiness cases.
- 2026-12-05 — Verified: wrapper production build, full npm run check (two workers),
  gated native witness and nine existing action/layout/editor/pane regressions pass.
  Inspected desktop/phone/short-landscape screenshots; public font hash and notices
  match local assets. Independent conformance review found no source blockers;
  natural-completion and delayed-readiness evidence gaps were closed. Test-only
  selector/static-scene fixture assumptions were corrected without weakening checks.

- 2026-12-05 — Owner-requested SPEC0710 relocates Compile/exports into an Actions menu with full labels, adds local menu/settings glyphs and a scene Parameters toggle. Font fallback/accessibility/playback contracts remain; affected native tests open the real menu before actions.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-09 — Owner-requested external navigation amendment approved under ADR0009 after authoring self-review: RND-R148 specifies a local GitHub glyph/link with fallback, accessible name, exact destination and new-tab behavior. Existing responsiveness/state requirements remain. Verify local font outline plus real built toolbar at both deployment mounts.

- 2026-12-09 — External navigation amendment Implemented then Verified after
  independent spec/code/final-layout conformance review PASS. Full library and
  webapp checks pass; same production artifact passes both deployment mounts with
  exact URLs/new-tab activation, keyboard/menu, responsive and blocked-font checks.
  Native toolbar/menu/fallback tests pass5/0skip; final compact-layout native
  toolbar rerun passes1/0skip. Stable IDs/ownership and all active geometry/export
  assertions retained. Evidence in IMPLEMENTATION_STATUS.md; no remote writes.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
