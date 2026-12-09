---
id: SPEC-0280
title: CodeMirror Webapp Editor
status: Implemented
owners: [core]
created: 2026-11-29
updated: 2026-12-05
---

# SPEC-0280 — CodeMirror Webapp Editor

## Summary

Replace the separate wrapper textarea with CodeMirror6; no library editor dependency.

## Motivation

Provide readable DSL code and normal source editing tools.

## Goals and Non-goals

Highlighting, line numbers, history, indentation, search and brackets. Inline
compiler diagnostics, completion and a second authoritative grammar are deferred.

## Terminology

Source editor: wrapper-owned CodeMirror instance in #editor.

## Requirements

- **RND-R079** (MUST) The wrapper MUST provide CodeMirror6 with line numbers,
  DSL comments/keywords/numbers/strings/parameter highlighting, two-space brace
  indentation, matching brackets, search/replace and undo/redo. Tab MUST retain
  normal focus navigation; Ctrl-] / Ctrl-[ indent/outdent selected code.
- **RND-R080** (MUST) User edits MUST preserve existing edited/compiled/export
  state and Ctrl/Meta-Enter compilation. Loading a sample/file MUST replace source,
  reset history and selection, and disable editing while loading without firing a
  user-edit event. Existing renderer switching, diagnostics and parameter behavior
  MUST remain unchanged. Empty/malformed source MUST remain editable.
- **RND-R081** (MUST) The editor MUST have accessible name Model source, visible
  keyboard focus, fit the existing responsive pane and scroll internally. Editor
  packages MUST be wrapper-only local bundled dependencies. The DOM host exposes
  a read-only value getter for exact source inspection by host integration/tests;
  no hidden textarea remains the editable source of truth.
- **RND-R128** (MUST) The wrapper MUST use its accessible Editor toggle button to
  show/hide the complete source pane, with aria-pressed reflecting visibility,
  while preserving live editor/compiled scene state without recompilation or backend
  recreation. When neither Editor nor Gallery is selected, Preview MUST fill the
  main layout on desktop and narrow/short screens; no separate hide/show button remains.


## Grammar and Interface

Wrapper source-editor.ts owns value getter/setter, disabled setter, onChange and
CodeMirror destruction. Programmatic replacement creates fresh editor state.
Replacement puts selection at0 and scroll at the top. DSL keyword matching is
case-insensitive (rule/startshape/MATERIAL/LINETO), numeric literals, $parameters,
quoted strings, // and /* */ comments are highlighted. A streaming tokenizer colors tokens without changing compiler grammar. Host.value
returns complete document even when CodeMirror virtualizes rendered lines.

## Semantics

SPEC0700 permits icon-only visual labels for these native actions while retaining
Editor/Gallery accessible names, descriptive tooltips and pressed/hidden semantics.
Text remains the fallback if the local font cannot load.

SPEC0660 defines Editor/Gallery as mutually exclusive native toggle buttons, with
neither selected allowed. Gallery starts selected on every fresh load/reload.
Clicking an unselected button shows its pane; clicking it again hides it. Labels
remain Editor/Gallery, aria-pressed tracks each pane's visibility and aria-controls
references source-pane/gallery-pane respectively. Native Space/Enter activation
keeps focus on the activated button. There is no separate hide/show control. When Editor is deselected, the
entire source pane (including font controls and diagnostics) is hidden from layout
and keyboard navigation. When neither pane is selected, Preview uses a single
full-width/full-height main grid cell, including below the existing responsive breakpoints. Restoring shows
the same editor instance/document, selection, history and diagnostics; changing
visibility alone changes neither edited/compiled/export state nor playback state.
Existing resize handling fits the canvas in the newly available preview area.
Visibility is page-local; no persistence, new shortcut or browser fullscreen API.

Document changes notify the wrapper; selection/search changes do not mark edited.
Brace indentation uses two spaces and ignores braces in comments/strings. Search
and history use standard CodeMirror bindings; existing global compile binding stays.

## IR Mapping

Unchanged source string enters existing parse/compile APIs.

## Errors and Edge Cases

Incomplete comments/strings and unbalanced braces remain editable. No rendering
work is initiated automatically on editor changes. Preserve focus when typing.

## Acceptance Criteria

Given a loaded model, editing disables stale exports; compiling and undoing recover
correct state. Given source with braces/comments, highlighting and indentation
work without modifying semantics. Given a resized viewport, the editor stays in
its pane. Sample/file replacement resets undo history.

Given edited source and a compiled preview, when Editor is toggled off then on, the exact source, selection/history, source status and export state
remain; the same canvas/backend/scene remain. Given desktop, phone or short
landscape dimensions, when hidden, only the preview occupies the main grid and
the pane buttons stay visible, focusable and accurately announce pressed state.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R079 | browser-harness/editor.test.ts — `[RND-R079] colors DSL tokens and counts only structural braces`; wrapper browser.test.mjs — `[RND-R079] [RND-R080] [RND-R081] CodeMirror tools preserve source workflow` |
| RND-R080 | `browser-harness/editor-browser.test.ts` — `[RND-R079] [RND-R080] [RND-R081] CodeMirror tools preserve source workflow in the browser` plus existing edit/file/switch/compile regressions |
| RND-R081 | `browser-harness/editor-browser.test.ts` — `[RND-R079] [RND-R080] [RND-R081] CodeMirror tools preserve source workflow in the browser` plus existing layout/focus regressions |
| RND-R128 | `browser-harness/editor-browser.test.ts` — gated native integration invokes wrapper browser test `[RND-R128] editor visibility preserves workflow and expands preview across layouts` |

Tagged CPU tokenizer/indentation witness under test/conformance/browser-harness;
tagged wrapper editor browser test covers tools, source replacement, history,
focus and compile. Full existing wrapper suite and npm run check must pass.

## Parity Notes

Existing textarea semantics retained; editor DOM and browser tests intentionally change.

## Open Questions

None.

## Changelog

- 2026-12-05 — SPEC0700 companion: visual Codicon labels retain existing action
  names/semantics and text fallback; no pane/editor behavior changes.

- 2026-12-05 — RND-R128 toggle amendment Approved under ADR0009 after owner request,
  checklist self-review and independent review with SPEC0660; Implemented then
  Verified after independent conformance PASS,12 native cases and full core check
  (1145pass/27optional skips; all builds pass). Deep source/selection/history/Tab/
  diagnostics/export/playback/object-identity/zero-upload assertions retained.

- 2026-12-05 — Proposed owner-requested RND-R128 amendment: replace separate
  hide/show control with deselectable Editor/Gallery buttons (SPEC0660); preserve
  editor state, native keyboard/focus behavior and full-preview responsive layout.

- 2026-12-05 — RND-R128 companion amendment for owner-requested SPEC0660 Gallery
  startup default. Existing Editor hide/show behavior applies after selecting Editor.

- 2026-12-05 — SPEC0660 adds exclusive gallery pane and extends RND-R128 hide/show
  labels/aria-controls to the selected pane; original Editor behavior is retained.

- 2026-12-05 — RND-R128 Implemented after independent conformance PASS. New
  tests-first native case initially fails on absent control
  (/tmp/editor-visibility-red.log). Final native focused run:4 pass/0 fail,
  including new visibility/state/layout checks plus existing CodeMirror, edit and
  responsive workspace tests (/tmp/editor-visibility-focused.log). Compact button
  style fixes an observed mobile header-wrap regression without changing tests.
  Source/selection/undo, diagnostics, exports, playback, keyboard focus/tab order,
  page-local defaults and unchanged editor/canvas/backend are covered. Screenshots
  /tmp/editor-visible.png and /tmp/editor-hidden.png inspected. Full core npm run
  check exits0:1122 pass/22 optional skips, builds/typecheck/lint/spec/trace pass
  (/tmp/editor-visibility-core-check.log). All465 requirements accounted for,
  459 covered; six prior Draft gaps remain. Wrapper build passes and existing
  public share serves the toggle. Full wrapper npm test is blocked before browser
  execution by a pre-existing adapter fixture path: public/samples/
  trace-metallic-tendrils.mdg now exists under public/samples/pathtracer/.
  /tmp/editor-visibility-wrapper-check.log records3 adapter passes/1 ENOENT failure.
  No sample routes or assertions changed. Full wrapper verification remains
  pending, so this amendment stays Implemented rather than claiming Verified.

- 2026-12-05 — RND-R128 amendment Approved under ADR0009 after authoring/review
  checklist self-review and independent environment_review approval. Responsive
  layout, accessible state/focus and editor/scene preservation are testable; no
  existing editor requirement or acceptance criterion is weakened.

- 2026-12-05 — Proposed owner-requested editor visibility toggle as RND-R128,
  scoped to wrapper presentation and existing resize behavior. Earlier editor
  requirements remain unchanged; amendment in review before implementation.

- 2026-11-29 — Proposed owner-authorized CodeMirror phase1 before implementation.

- 2026-11-29 — Approved under ADR0009 after author self-review and independent
  editor_review; resolved concrete test mappings and reset/token semantics.

- 2026-11-29 — Implemented; tokenizer and browser tools pass. Review corrections
  cover both string quotes and compile capture before editor key bindings.

- 2026-11-29 — Verified after independent editor_review conformance approval,
  full npm run check805passed/10optional skips, all27native wrapper cases passing
  without skips (228.4s), explicit tagged editor integration passing7.2s and final
  focused editor tools passing. Wrapper build passes. Inspected dark theme/focus/
  gutters/bracket highlighting in /tmp/codemirror-editor.png. Exact source remains
  available through host.value despite viewport virtualization; no hidden editor
  textarea. Evidence /tmp/cm-final-check.log, cm-browser.log,
  cm-integration-final.log, cm-focused-final.log, cm-build-final.log.

- 2026-12-05 — SPEC0730 adds exclusive Assets/Editor/Gallery/none selection, relocates font disclosure controls into Assets and adds Save scene to the action menu. Gallery-first and existing action IDs retained.
