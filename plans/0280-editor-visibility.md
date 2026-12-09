# SPEC-0280 editor visibility amendment

- RND-R128: approve amendment after independent spec review/self-review.
- Add failing native wrapper test for accessible toggle state, hidden source pane,
  responsive preview expansion, preserved exact document/selection/undo,
  diagnostics/source/export state and canvas identity without recompilation.
  Add gated tagged library integration witness in existing editor-browser.test.ts.
- Add Preview header button, source-pane section id, visibility event handler
  and single-cell hidden-editor layout override. Reuse existing ResizeObserver.
- Build wrapper, run focused editor/layout/native browser checks and full library
  npm run check; obtain independent conformance review.
- Mark amendment Verified, update README/handover, rebuild served static assets,
  and verify the existing public share serves the toggle.
