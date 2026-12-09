# SPEC-0640 implementation plan

- Independently review spec and approve under ADR0009 after checklist self-review.
- RND-R132/R133: write failing tagged native wrapper test and gated library witness.
- Wrap existing font and ray control bodies in open details/summary disclosures;
  preserve trace-controls id/backend visibility and existing field DOM ids.
- Style summaries/flex containers in the existing dark UI; use native behavior
  for focus/keyboard/open state and existing ResizeObserver for available space.
- Verify fonts, source/history, settings, backend/editor transitions, phone/short
  landscape layouts and no renderer/resource recreation from visibility alone.
- Run wrapper build, focused native regressions and full core check; independent
  conformance review, screenshots, spec/trace/handover update and public share check.

## Ray defaults amendment — 2026-12-05

RND-R133/R088: review defaults; tagged native red case for HTML+runtime128samples,
Canvas1× at DPR1/2, collapsed startup/reload, background progress and state retention.
Change selected options and remove ray details open; update docs and existing
browser actions to expand controls explicitly before interacting. Preserve existing
state/resize assertions and use low-cost explicit quality settings for unrelated
GPU tests. Verify build, native defaults/disclosure/resolution/environment cases,
full core check with two workers, review and handover/spec settlement.
