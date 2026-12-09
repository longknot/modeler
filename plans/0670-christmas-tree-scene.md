# Happy Christmas tree implementation plan

SPEC-0670 is Approved before implementation.

| Requirement | Implementation | Test |
| --- | --- | --- |
| GEO-R063 | webapp/public/samples/christmas-tree.mdg | christmas-tree.test.ts finite anatomy plus visual review |
| GEO-R064 | same source, SWAY and WAVE tracks | deterministic reference world geometry at 0/2/4/8 seconds |
| RND-R144 | sample-library.ts, gallery.json, scene manifest | registration/PNG test and native browser activation |

Order: failing tagged tests; authored DSL; registration and metadata; actual rendered
thumbnail; full core check, wrapper build and native browser visual/playback review;
independent conformance review; update spec/handover. Existing tracks only, no API or
engine changes. Preserve unrelated work. Done when all three IDs covered, check passes,
scene readable and motion observed. No blocking questions.
