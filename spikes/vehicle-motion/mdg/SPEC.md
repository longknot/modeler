# Dustline MDG edition

Verified · 2026-12-31. Spike-local requirements and checks under
spikes/vehicle-motion/mdg. Preserve the reference edition and its checks.

## Scope and interface

Produce an additional offline outputs/dustline-mdg.html. Use the existing
library, CPU displacement (SPEC-1390), anchors (SPEC-1320), indexed
projection (SPEC-1420), queryable models (SPEC-1440), quaternion vehicle
and custom renderer. Keep the terrain generator, road data, input, physics,
HUD, camera, shaders, collision indexing, lighting and tile packing in JS.
Allow serialization of numeric road and gate poses. Author the car and
scenery as editable MDG. Accept a new deterministic layout and silhouette
details. No production changes,
external services, new music or legacy parity requirement.

## Requirements, plan and acceptance

- PORT-S001. The edition MUST compile one scenery grammar against the same
  Course height map as the rendered ground. Sample the scene and query
  surface('LAND') on the same compiled model (SPEC-1440). Render its copied
  positions without a second terrain compilation, including when a valid
  edited gate layout never calls project. Dispose of the model on success
  and on failure after binding. Use one LAND target for posts,
  checkpoint and finish flags, vegetation, stones and near formations.
  Check 150 post anchors, 14 ordered gate centers with left, right, waypoint
  and recovery roles, and each projected base against ground within 0.0001 m.
  For gate centers and road posts check XZ offsets from the original course
  within 0.01 m using the corresponding road sample. Validate missing roles
  and compilation failures before driving.
  Compare the shipped layout's terrain positions, anchors, gates, tile
  bounds and packed vertices with the SPEC-1430 capture path in mdg/check.mjs.
  Also test an unprojected layout with all 14 gates and reject missing LAND.
- PORT-S002. MDG MUST provide seeded roadside scattering, shape variation,
  layered outcrops and a distant skyline. Use at least 100 cacti, 300 grass
  tufts, 300 pebbles, 12 near formations and 48 distant mesas. Author
  shadows as MDG geometry following the terrain. Test repeated builds for
  identical poses and packed triangles and verify projected shadow vertices
  stay above the ground within 0.2 m.
- PORT-S003. The collision index MUST use rendered faces selected by MDG
  metadata for cactus trunks and substantial rocks, excluding distant and
  decorative objects. Verify a known trunk and outcrop, the clear road
  centerline (at least 3 m horizontal clearance from solid triangles), and
  that the launch and recovery paths remain playable.
- PORT-S004. The edition MUST use editable vehicle MDG with no runtime JS
  body generator. Keep the existing live pose, suspension, steering and spin
  patch and nose label. Test against the reference car at rest and in a
  steered and rotated state, including bounds within 0.01 m on each axis,
  exact triangle count and nose position within 0.0001 m.
- PORT-S005. The new offline build MUST preserve desktop and touch controls,
  all three cameras, checkpoint progression, jump, pause and restart. Run
  the existing browser checks against both editions with distinct output
  names. Show a loading message while compiling the MDG edition. Review
  opening and driving views. Preserve existing reference tests and
  outputs. No frame rate or exact pixel match required.

Use tagged Node checks in mdg/check.mjs for PORT-S001–004 and the shared
browser.mjs harness for PORT-S005. Keep HTML generation reproducible and
standalone. Document the division of responsibilities and remaining
limitations. JS may fit triangles to the renderer but cannot select new
scenery poses or generate the decorative meshes.

## Changelog

- 2026-12-30 · Proposed a second, MDG-authored Dustline edition.
- 2026-12-30 · Approved under ADR-0009 after independent and self-review.
  The separate build supports direct comparison while preserving reference
  checks. Test road clearance against triangle interiors and segments.
- 2026-12-30 · Implemented the shared driving loop and both editable models.
  Added startup feedback to PORT-S005 after measuring initial compilation.
- 2026-12-30 · Verified PORT-S001–005 after independent conformance review.
  Four MDG and 21 reference CPU checks passed. Native Chrome passed both
  editions including touch emulation. Reviewed start, drive and jump views.
  npm run check passed with 1,548 tests passed and 21 skipped. A fresh
  build reproduced the tested MDG HTML byte for byte.
- 2026-12-30 · Approved PORT-S001 amendment to reuse SPEC-1430 terrain
  positions after the paired profiling experiment confirmed buffer parity.
- 2026-12-30 · Verified PORT-S001 against all 89,888 displaced triangles.
  Static geometry and anchors match c19614b. Both editions passed CPU
  and browser checks. The final eight alternating Chrome pairs reduced
  median startup from 5.36 s to 4.28 s with substantial run-to-run variation.
- 2026-12-31 · Proposed using named LAND queries in PORT-S001 to decouple
  terrain rendering from placement while retaining one displaced mesh.
- 2026-12-31 · Approved under ADR-0009 after independent and self-review.
  Preserve gate validation before LAND lookup and use the captured layout
  as the comparison for the shipped course.
- 2026-12-31 · Implemented PORT-S001 with one compiled course. Added
  unprojected and missing LAND cases plus a comparison against capture.
- 2026-12-31 · Verified after independent review. Six MDG and 21 reference
  CPU checks passed. Terrain positions, gate poses, bounds and packed
  vertices matched capture. Both editions passed desktop and touch checks
  in Chromium with WebGL2 on SwiftShader and software compositing. A second
  build reproduced the offline MDG HTML byte for byte.
