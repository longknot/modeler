# Bevel offset events — isolated 2D experiment

Open [index.html](index.html) directly in a browser. It is self-contained and
requires no server, runtime dependencies or network. Choose a fixture, drag the
offset slider, probe winding with the pointer, or step across the first event.

This throwaway spike uses the repository's explicit spike allowance. No library
source, DSL, renderer or production sample behavior changes. Promotion needs an
approved implementation spec and event-aware 3D stitching.

The later engine MVP is specified in [SPEC0470](../../spec/0470-edge-collapse-bevels.md)
and uses `BEVEL { width .02 depth .02 segments 4 edgecollapse true }`. Its
production solver/mesh is separate from this historical viewer and adds compound
collision checks, point-only termination, critical 3D patches, rebuilt caps and
exact Float32 shell admission. The library never imports this spike.

## Findings at the default fixture distances

| Fixture | Raw result | Local edge events |
| --- | --- | --- |
| Acute triangular opening, d=.02 | Long miter; no collapse | No removal expected; clipping is a separate treatment |
| Shrinking triangle, d=.12 | Spurious nonzero-winding triangle | Empty after analytical collapse at .0904987562112 |
| Flat-bottomed V-notch opening, d=.04 | 8 vertices, 1 proper crossing | 7 vertices, 0 proper crossings; one event at .0161080688293 |
| Actual MODEL M opening, d=.02 | 22 vertices, 3 proper crossings | 15 vertices, 0 proper crossings after 7 events |

The M needs more than one tiny-ledge removal. Events through .02 occur at
.001603606650, .001960576605, .001982050228, .007660000483,
.008192617646, .016289442588 and .017680751907. The previously diagnosed
.003515625-unit flat ledge disappears at the second event, not the earliest one.
This supports .001 as the earlier conservative strict sample width.

The source M is extracted from the bundled Open Sans Bold MODEL outlines at
scale .8 and tolerance .002, matching the plaque. No tracing, smoothing, font
editing or arbitrary point removal is used. See [results.json](results.json).

## Algorithm

Each active source edge retains its outward material normal, tangent and support
line n·x=c−d. Neighboring support-line intersections are affine vertex
trajectories. An edge's signed length is linear in d; its first zero determines
a collapse. Remove that support edge, intersect the surviving neighbors and
recompute future events. Simultaneous events are grouped. A front with fewer
than three edges is terminally empty, so it cannot resurrect from winding fill.

The result retains active source edge IDs and adjacent edge-pair vertex keys.
Each event records before/after edge IDs and its critical polygon. These give
candidate correspondence for future 3D transition fans. This experiment handles
unclipped moving support lines; the clipped-join panel is an independent
comparison, not a combination of clipping and event cleanup.

Before a local collapse, nonincident vertex/edge contact is checked analytically,
including collinear endpoint coincidence. Nonlocal contacts, including ties with a local collapse, stop the experiment
as unsupported split/merge. Dumbbell-neck, simultaneous pinch/chamfer-collapse, and sub-EPS thin-neck tests exercise this branch. Contacts are treated as local only when adjacent zero-length edges prove the touching vertices belong to the same collapse cluster.

Winding determines filled regions for drawing/probing. It does not decide when
a front disappears. The shrinking triangle demonstrates this distinction.

## Limits

Only local events on one contour are handled. There is no general straight
skeleton, inter-contour collision handling, split/merge construction, exact
arithmetic, full topology proof, cap triangulation or 3D mesh implementation.
Proper-crossing counts are diagnostics, not proof of global geometric validity.
Near-simultaneous/degenerate events use absolute tolerances and need more work
before production. The scanner can stop conservatively on parallel survivors.

## Reproduce

Run in modeler-v2:

```sh
node --import tsx spikes/bevel-offset-events/make-fixtures.mjs
node spikes/bevel-offset-events/build.mjs
node spikes/bevel-offset-events/check.mjs
npm run check
```

The numerical checks cover analytic triangle collapse/no resurrection, exact M
and notch event counts, deterministic/immutable inputs, translation and scaling,
surviving-line offset residuals, 404 sampled distances, and unsupported neck split.
A browser check exercises all fixtures, sliders, event buttons, winding probes,
mobile layout and absence of runtime network requests.

## Next implementation experiment

Insert additional bevel rings at collapse distances, connect surviving edges by
their source IDs, and close each disappearing strip at its event vertex. Then
triangulate the resulting cap contours with the existing nonzero-fill semantics.
Continue rejecting split/merge events until their topology is implemented.

## Verification record

2026-12-03: numerical checks pass, including the two counterexamples found in
independent review and the advertised fixture results. Browser checks pass all
four fixtures, controls, winding probe, mobile width and offline operation.
Full repository check passes918 tests with19 existing optional skips; final
prototype checker/browser were rerun after the review corrections. No new spec
requirements or production behavior were introduced.
