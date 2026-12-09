# SPEC-0660 implementation plan

1. Independent spec review and ADR0009 approval; companion scene/API amendments.
2. API-R032 tagged metadata/reference/data-resource tests fail before adding fields.
3. RND-R139/R140/R143 tagged catalog/helper tests fail before host metadata loader,
   filtering and asset catalog generation; centralize existing sample IDs, preserve
   historical trace IDs while resolving their real pathtracer source locations.
4. RND-R141/R142/R143 native host tests fail before exclusive Editor/Gallery UI,
   resilient lazy metadata/images, active selection/load integration and lifecycle.
5. Generate all thumbnails offline using actual model renders; embed PNGs in each
   bundled manifest and record source hashes/render settings. Validate catalog coverage,
   byte signatures and provenance deterministically without browser in core tests.
6. Native browser test search/filter/activation/races/failures/pane-state/keyboard/
   responsive workflows plus relevant existing editor/environment/font regressions;
   inspect screenshots. Full core check and wrapper build/tests as applicable.
7. Independent conformance review, fixes/retests, Verified/spec traceability/handover
   settlement, rebuilt static share verification. Preserve broad dirty baseline.

## Gallery startup amendment — 2026-12-05

RND-R141: amend/review startup semantics; assert fresh HTML plus native fresh/reload/
direct-link Gallery default and editor access, including metadata failure. Update
existing editor-focused browser setup to explicitly select Editor and install gallery
request/URL instrumentation before startup. Align initial HTML/ARIA, startup state
and first-use metadata initialization. Verify wrapper build, targeted native gallery/
editor/environment regressions, full core check, review and handover.

## Deselectable pane buttons — 2026-12-05

RND-R128/R141: amend/review three-state semantics; update native visibility/gallery/
startup tests and add an Editor/Gallery/none transition matrix across desktop/mobile
with keyboard/ARIA/focus/state checks. Remove the dedicated button and duplicate
hidden state, retain one nullable active-pane state and Gallery default. Update docs,
run wrapper build, targeted native regressions and full core check with two workers,
then independent conformance review and handover/spec settlement.
