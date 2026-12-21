---
id: SPEC-0640
title: Collapsible Webapp Control Panels
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-21
---

# SPEC-0640 — Collapsible Webapp Control Panels

## Summary

Independent, accessible disclosures hide/show the font and ray-tracing controls
without losing settings or rebuilding the editor/renderer.

## Motivation

The editor can already be hidden; font and ray-tracing controls also need to
collapse to free workspace, especially on smaller screens.

## Goals and Non-goals

Goals: native keyboard-accessible disclosures, settings preservation, responsive
space recovery and predictable renderer/editor visibility interaction.
Non-goals: new rendering/font features, persisted preferences, general toolbar
redesign, repair of unrelated sample paths or library API changes.

## Terminology

Font panel is the existing font selector/file picker/status group. Ray panel is
the existing environment/quality/lighting/progress control group. Disclosure is
an HTML details/summary pair with native expanded/collapsed accessibility state.

## Requirements

- **RND-R132** (MUST) The webapp MUST provide Font controls in the Assets pane under SPEC0730, retaining loaded bindings and editor state when the pane is hidden/restored.
- **RND-R133** (MUST) The webapp MUST provide a Ray-tracing controls disclosure while ray tracing is selected, retaining its settings/environment and renderer when collapsed/restored and preserving its disclosure state across backend/editor visibility changes.

## Grammar and Interface

SPEC0730 supersedes the font-disclosure layout below: fonts now live in Assets.
Historical font disclosure/open-attribute references do not apply to the current UI.
Ray disclosure behavior remains unchanged.

Font disclosure: details#font-panel with summary text Font controls; the existing
font group remains inside it as #font-controls. Ray disclosure: details#trace-controls
with summary text Ray-tracing controls; existing fields live in #trace-control-fields.
Only the Font disclosure starts with the open attribute; the Ray disclosure
starts collapsed, including its mapped-WebGPU Environment controls reuse. Summary aria-controls references its body id;
native details/summary semantics supply accessibility expanded/collapsed state.
No manual duplicate aria-expanded state or application visibility preference.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

On fresh loads and reloads, Font controls default expanded and Ray-tracing
controls default collapsed. The webapp ray defaults are128 samples and Canvas1×
resolution (one backing pixel per CSS preview pixel, independent of DPR). Library
factory defaults remain unchanged. Ray progress/rendering continues while collapsed. Summaries remain present and operable
with mouse, Space and Enter while their containing pane/backend is available.
Collapsing removes all panel body controls/status/help from layout and sequential
keyboard focus, retaining DOM nodes, values, active font resources, source/history,
environment/quality/refinement settings, exports and compiled scene. Keyboard
activation keeps focus on its summary. Restoring shows the same controls.

Visibility alone does not compile source, load resources, recreate backend/editor
or change control values. Existing ResizeObserver may resize/redraw/reset refinement
when available canvas dimensions change, as already specified for resize. With a
fixed ray-tracer resolution, accepted pixel dimensions/sample target remain fixed.
Raster backends hide the entire ray disclosure, including its summary, without
changing its open state, except for mapped WebGPU and WebGL2 (SPEC-0650 and SPEC-1000), where the same disclosure
shows Environment controls and shared environment fields, hiding tracer-only
fields. Switching back restores that state even when collapsed.
The font disclosure follows the source pane's visibility; Editor/Gallery/none
selection preserves its open state. Ray disclosure stays usable when the editor is hidden.
Changing a setting or loading a scene continues to use existing behavior and does
not forcibly expand either panel. Reload resets Font controls to expanded and Ray controls to collapsed, with
128 samples and Canvas1× resolution.

Disclosures use the existing dark theme and visible focus styling, fit the main
layout on desktop/phone/short landscape, and expose more source/preview space
when collapsed. No dependencies or source/library export changes.

## IR Mapping

No IR changes. Native wrapper HTML owns disclosure state; existing DOM values
and resize/backend logic continue to own rendering and font binding.

## Errors and Edge Cases

Existing font/backend/resource failures keep their current UI and accepted state.
Collapsing a panel does not cancel in-flight work. Raster surface-v1 failures
remain unchanged; switching back to ray tracing restores the collapsed state.
Existing unrelated sample-path failures are reported separately.

## Acceptance Criteria

Given a selected loaded font and edited source, when the font panel is collapsed
and restored using pointer/keyboard, then selected font/status/source/history
remain unchanged and hidden font fields cannot receive Tab focus.
Given a ray-traced environment demo with chosen quality/intensity/rotation, when
its controls collapse, then fields disappear, the preview gains space, the summary
stays available and settings/canvas/renderer remain. Given renderer or editor
visibility switches, collapsed panels retain state. Given reload, Font reopens
and Ray collapses, resetting ray defaults to128 samples/Canvas1×.
Given phone/short-landscape dimensions, both summaries remain reachable without
horizontal overflow and collapsed ray controls leave a visible usable preview.

## Test Plan

| Requirement | Test evidence |
| --- | --- |
| RND-R132 | ../modeler-playground/test/conformance/browser-harness/control-panels-browser.test.ts — gated native integration invokes tagged wrapper disclosure case; font state/resource requests/source/history/focus checks |
| RND-R133 | same — real environment demo, quality/control retention, zero new environment textures/pipelines, backend/editor transitions, mobile layouts and reload |

Tests first, wrapper build, focused native panel/editor/environment/layout tests,
full core npm run check and independent conformance review are required. Inspect
native screenshots and verify the existing public share serves the rebuilt panels.

## Parity Notes

Wrapper presentation only; existing library and legacy implementation unchanged.

## Open Questions

None. Page-local native disclosure state is intentional.

## Changelog

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-05 — Ray-default amendment Verified after independent conformance PASS,
  native5/5 with zero skips, DPR1/2 screenshot inspection and full npm run check
  (1145pass/27optional skips;258 files/eight skipped; static/spec/trace and ESM/UMD/
  declarations pass). Two workers retain existing assertions/timeouts. Wrapper
  production build and public share defaults verification pass.
- 2026-12-05 — Implemented128samples/Canvas1×/closed ray controls in HTML only.
  Existing tests open disclosures through native summary before changing fields;
  fixed384/resize/export/retention checks remain. New tagged defaults case failed
  on old64sample default and proves actual128/128progress while collapsed, fresh/
  reload defaults and retained explicit settings across modes/panes.

- 2026-12-05 — Ray-default amendment Approved under ADR0009 after checklist
  self-review and independent environment_review approval; resolved the companion
  RND-R088 default to Canvas1× while retaining384 as a fixed-size option.

- 2026-12-05 — Proposed owner-requested RND-R133 startup defaults:128 samples,
  Canvas1× resolution, collapsed ray disclosure; font disclosure remains expanded.
  Existing runtime setting/disclosure retention and library defaults remain unchanged.

- 2026-12-05 — SPEC0650 reuses the native disclosure for mapped WebGPU environment
  controls while retaining state and hiding tracer-only fields; ordinary raster
  and WebGL2 still hide the complete disclosure.

- 2026-12-05 — Implemented, then Verified after independent environment_review
  conformance PASS. Native details/summary wrap retained field bodies; only the
  traceControls DOM type changes in application code. Tests-first missing-panel
  failure /tmp/control-panels-red.log. Wrapper build exits0
  (/tmp/control-panels-build.log). Full core npm run check exits0
  (/tmp/control-panels-core-check.log):1126 tests pass/24 optional skips,
  253 passing files/eight skipped; typecheck/lint/spec/trace/ESM/UMD/declarations
  pass. Both new requirements covered (470 total/464 covered; six prior Draft
  gaps unchanged). Native Chrome158 NVIDIA/Pascal /tmp/control-panels-browser.log:
  6/6 pass, zero skips, including delayed font completion while collapsed,
  focus/keyboard/undo/font retention, ray settings and fixed resolution, zero new
  pipelines/map textures, renderer/editor transitions, phone/short-landscape space
  and reload defaults. Existing environment/editor/layout regressions pass.
  Inspected /tmp/control-panels-collapsed.png; public share returns200 and includes
  both disclosures. Existing unrelated full-wrapper sample-path limitations are
  preserved separately; no test assertions or sample routing changed.

- 2026-12-05 — Approved under ADR0009 after authoring/review checklist self-review
  and independent environment_review approval. Native disclosures, state/focus,
  backend/editor transitions and resize exception have concrete test evidence
  planned; body flex styling and HTMLDetailsElement typing are explicit choices.

- 2026-12-05 — Proposed owner-requested independent font/ray panel visibility,
  using native details/summary and existing resize semantics before implementation.

- 2026-12-05 — SPEC0730 adds exclusive Assets/Editor/Gallery/none selection, relocates font disclosure controls into Assets and adds Save scene to the action menu. Gallery-first and existing action IDs retained.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
