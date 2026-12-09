# SPEC0580 plan

- ANIM-R038: tagged red tests for direct/ancestor/noncommuting rotations,
  translated pivots, repeated instances, helpers/indexed placements, axial
  caps/bevels, mixed leaves and static identity. Rename/extend one group compiler
  rather than add a second implementation. Group bones use scale1 rigid poses.
- ANIM-R039: extend numeric conditioning for generated extents/rotated normals;
  preserve all existing fallback/31slot guards. Amend SPEC0560 rotation exclusion
  and replace its rotation-fallback assertions with stronger retained witnesses;
  keep scale/attribute cases unchanged.
- ANIM-R040: poisoned-mesh/no-evaluator playback checks, deterministic current-pose
  STL/PNG and recompilation lifecycle; registered public rigid-motion sample and
  actual both-raster browser upload/export checks. Preserve breathing-ring.
- Approve after independent spec review, implement TDD, independent conformance
  review, full check, webapp build/browser, update Verified spec and handover.
