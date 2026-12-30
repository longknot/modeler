# Static surface queries

SPEC-1410 is Approved. Limit work to CPU snapshots. Use the existing pure
BVH builder and leave GPU traversal, Dustline physics and the DSL unchanged.

First add the following failing tests to
`test/conformance/api/surface-queries.test.ts`, then implement each contract.

| Requirement and test | Implementation |
| --- | --- |
| [API-R071] isolates camera and headless snapshots | src/index.ts and src/api/surface.ts export the factory, snapshot and build once |
| [API-R072] casts bounded two-sided rays in world units | src/geometry/surface.ts intersects box intervals and triangle interiors |
| [API-R073] finds nearest face, edge and corner | src/geometry/surface.ts minimizes point distance over boxes and faces |
| [API-R074] preserves winding and original IDs across BVH leaves | Shared traversal and hit assembly in src/geometry/surface.ts |
| [API-R075] rejects invalid buffers and queries even on empty surfaces | src/api/surface.ts validates posed streams, vectors and options |

Cross-check pruning with a direct scan. Exercise edge ties, degenerate
geometry, extreme direction magnitudes and displaced surfaces. Document
snapshot lifetime and example calls. Finish with full checks, tagged
coverage, independent conformance review and built-package validation.
