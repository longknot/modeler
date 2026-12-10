# SPEC0710 plan

1. Independent spec review and ADR0009 approval before implementation; amend0700
   presentation notes for menu actions and new local glyphs.
2. RND-R151: native failing menu actions/keyboard/focus/states/export tests; then
   top-right trigger, popup and accessible navigation. Adapt existing actions tests
   through real user menu clicks, retaining action IDs/assertions.
3. RND-R152/R155: failing hover/leave/pin/keyboard/touch/empty/responsive tests; then
   positioned scene controls and visibility state with accessible toggle/dismissal.
4. RND-R153: tests for stacked bounded sliders/readouts, presets and preserved nodes/
   focus/continuous drag; then reuse/sync unchanged-source controls on param compile.
5. RND-R154: verify overlay DOM/source/canvas/upload/camera/output isolation, affected
   icon/editor/pane/action regressions, production build and full npm run check.
6. Independent conformance, responsive screenshot/public-share inspection, settle
   specs/traceability/handover. Preserve unrelated work and repository boundaries.

## External navigation amendment — 2026-12-09

- RND-R151: Add native Documentation menu anchor; extend enabled-item discovery, click dismissal and Space activation while preserving native Enter. Extend production smoke and existing native menu test for pointer/Enter/Space, wrap/Escape focus, Save scene invalid-source behavior and Documentation availability during loading.
- Verify full webapp check, identical-artifact Pages smoke at both mounts, targeted native toolbar/menu/fallback tests, library full check and combined owner audit. No external website fetch or remote publication is required.
