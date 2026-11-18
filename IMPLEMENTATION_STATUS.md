# Implementation Status

> Durable handover for fresh sessions. Treat this as a map, not ground truth:
> verify specs, source, tests and git before acting.

## Handover

### Current objective and status

- Completed owner-requested webapp mouse rotation and subsequent vertical-axis
  correction. SPEC-0170 is Verified (CAM-R026–R033); companion SPEC-0110/0120/
  0100 amendments Verified. Independent spec and conformance reviews PASS.
- Webapp attaches one existing orbit-controls helper to each ready canvas,
  enables invertY:true for the requested vertical drag direction, and detaches
  before backend replacement/dispose/unload. Horizontal mapping is unchanged.
  Reset view restores the authored frame at current animation time; it remains
  available while edited source shows the last compiled preview.
- Scene camera composition is shared in src/camera/math.ts: local offset
  Ry(host.yaw)*Rx(host.pitch), world offset q*local*conjugate(q), pivot
  CameraPose.target ?? host.target, relative zoom host.distance/DEFAULT_DISTANCE.
  Neutral input calls the original cameraPoseFrame directly for exact frames.
  This preserves authored roll and follows current animated camera/target.
- Host CameraView/getCamera/direct orbit/default controls keep their contracts.
  Only the optional OrbitControlsOptions.invertY field was added to controls.ts/
  types.ts and both public spec declarations. True alone negates pointer dy;
  omitted/false/non-boolean keep the default. No duplicate pointer handlers,
  geometry updates, IR changes or backend-specific camera logic were added.
- Authored poses/tracks, lights, bones, STL and geometry buffers are unchanged
  by interaction. PNG uses the effective camera with requested aspect and keeps
  capture snapshots isolated from later input. Compile/seek/playback/resize
  preserve offsets; reset neither rewinds nor pauses playback.

### Current verification evidence

- Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1
  MODELER_ANIMATION_BROWSER=1 npm run check PASS: 725 tests / 191 files,
  types/lint/specs/traceability/build/declarations and all three actual browser
  integration suites. Log: /tmp/scene-orbit-full-check.log.
- REQUIRE_WEBGPU=1 webapp npm test PASS: all 15 browser cases, zero skips.
  Log: /tmp/scene-orbit-web-full-final.log. Actual mouse drag, wheel, reset,
  edited-source reset, PNG/STL invariance, playback-time reset and old/new canvas
  teardown are checked on WebGL2 and WebGPU. Screenshot inspected directly:
  /tmp/modeler-orbit-webgpu.png. Layout, tendrils, solar and deformation tests pass.
- 13 new interaction tests plus strengthened CAM-R016 cover pivots (including
  nonzero), roll, host-equivalent signs, free poses, animation persistence,
  zoom/clamps, no mesh work, capture isolation, invalid poses and invertY.
  Conformance reviewer independently passed 19 focused/controls tests and found
  no remaining blockers. Initial feature/axis tests failed before implementation.
- Traceability: 259 IDs / 253 covered, six superseded; no uncovered active IDs
  or orphan tags. Final metadata/spec lint/traceability rerun green.
- shapes.mdg disappeared from the wrapper sample list/files during this run.
  Preserve that removal. The pre-existing loading test was adapted to sphere.mdg
  with the same source/file/repeated-upload/aborted-load/recovery assertions.
  Initial full wrapper run caught that stale fixture; final run passes all 15.

### Repo state / next task

- Objective complete. All runtime/spec/wrapper changes remain in the working
  tree alongside earlier interleaved uncommitted work. Do not stage whole dirty
  camera/API/spec files merely for a new checkpoint. A handover-only checkpoint
  records this verified result; no code/history rewrite or push was performed.
- Wrapper files and root knowledge skills are outside the nested git repo.
  Legacy modeler/ and loop control-plane files remain untouched/read-only.
- Retained animation behavior and remaining conservative fallback scope below
  still apply. No further work is required for this request; future pan/inertia,
  touch pinch or fov features require separate approved scope.

### Earlier retained-animation implementation (preserve)

- Owner authorized implementing SPEC-0160 and requested DRY code. Complete in
  the working tree: SPEC-0160 and amended SPEC-0100 are Verified after independent
  spec/conformance review. SPEC-0070 sampling/timing semantics remain unchanged.
  ANIM-R010–R027 (18 requirements) all have passing tagged evidence.
- The implementation is shared above the unchanged WebGL2/WebGPU backends.
  Current tendrils needs no authoring changes. New webapp solar-system.mdg
  demonstrates two planets with independently spinning, orbiting satellites.
- Keep earlier verified, interleaved core work. This workspace began with large
  dirty/untracked language, animation, camera, light, profile and scaled-growth
  changes. Do not stage whole evaluator/API/spec files merely to checkpoint this
  task. Runtime integration remains in the working tree rather than committing
  the owner's unrelated baseline wholesale. Last standalone spec checkpoint:
  11505c0. A handover-only checkpoint records this verified working-tree result.

### Implementation and decisions

- src/evaluator/index.ts evaluates through the existing traversal/selection
  machinery. Its private evaluateForAnimation entry optionally records immutable
  frame operations, contextual track references, auxiliary outputs and hazards.
  Public evaluate remains the unrecorded world-space reference. No new public
  exports, DSL syntax, serialized IR fields or backend changes were introduced.
- src/evaluator/frame.ts owns shared applyTransform/applyTrackFrame, body,
  repeat and frame replacement operations. Private program metadata is omitted
  from frozen public Frames. tracks.ts shares the existing raw component-wise
  interpolation and sampling. camera.ts/errors.ts share reference camera
  resolution and diagnostics. There is no second grammar evaluator.
- src/animation/program.ts replays only reachable frame-operation DAG nodes and
  creates absolute leaf matrices. Geometry-boundary quaternion normalization is
  preserved; raw ancestor interpolation/composition is not normalized or replaced
  by naive parent-matrix multiplication. Logical scope count differs from actual
  render bindings: forty controller scopes may use one nonidentity palette slot.
- plan.ts/analysis.ts/camera-proof.ts certify uniform or independent isosurface
  bone execution. Retained ticks do not expand grammar/generate tracks, build
  meshes, serialize keys, scan vertices or call backend.upload. Both renderers
  consume the same existing single-index/32-matrix ABI (identity bone zero).
- Conservative whole-scene CPU fallback preserves animated profiles/caps,
  vertex/segment meshes, attribute changes, moving hash selection, time-dependent
  track generation, uncertain minsize pruning, singular frames, reflected leaf
  winding, over-31 nonidentity palettes and unsafe numeric precision.
  Pose precision admission bounds absolute Float32 rounding terms; large or
  cancelling coordinates can fall back even when geometrically affine. No
  capability or FPS promise is made for those cases. Mixed-scene partitioning,
  more rigid leaf types and larger palettes are future work.
- Camera proofs cover piecewise intervals, nonfinite/huge key times, finite
  subdivision midpoints and absolute-coordinate roundoff. Only relevant target
  position is checked; unused target orientation cannot force mesh work.
  Retained sampling failures preserve API-E004; backend failures stay RenderError.
- api/modeler.ts owns plan/current pose/upload revision per view. First render
  after unavailable compile uploads the new mesh once; normal retained playback,
  camera rerender and capture reuse it. Explicit host upload mutation validation
  and backend accepted-snapshot recovery remain intact and independently tested.
- animation/bake.ts creates temporary posed positions for STL and leaves bind
  arrays unchanged; existing STL encoding recomputes facet normals. PNG retains
  current pose/time and snapshot/aspect semantics, without repeated mesh upload.
- ADR-0015 and API-R014 resolve an old specification contradiction in favor of
  established CPU-first behavior: CPU success commits new model/plan/time zero
  before optional GPU submission; RenderError preserves that new CPU result.
  Invalid arguments retain previous state; CPU-stage diagnostics clear it.
  Independent spec review approved this rationale. Existing first-failed-render
  export test is unchanged; a new recompile/error/recovery regression strengthens
  it. The obsolete PNG re-upload test now checks the approved zero-upload behavior.

### Verification evidence

- Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1
  MODELER_ANIMATION_BROWSER=1 npm run check PASS: 712 tests / 190 files,
  typecheck, lint, spec lint, traceability, ESM/UMD builds and declarations.
  All three real browser suites passed (WebGL2 contract, WebGPU contract and
  dual-backend solar landmarks). Log: /tmp/retained-full-check.log.
- Traceability: 251 total IDs, 245 covered, six superseded; no uncovered active
  requirements or orphan tags. Final metadata/spec-lint/traceability rerun green.
- Independent conformance review PASS, no remaining blockers. It independently
  exercised focused tests and found/followed regressions for reflected winding,
  coordinate cancellation, extreme key times, target-only orientation and
  auxiliary roundoff. All are covered and closed. CPU-first clarification also
  independently approved by spec-reviewer before recording its decision.
- Retained tests and independent matrix/reference helpers are in
  test/conformance/animation/retained.test.ts and retained-helpers.ts. Fixtures:
  anim-solar-hierarchy.mdg and anim-profile-breathing.mdg. Tests cover fractional
  poses/normals/attributes, source ordering, independent spins, palette boundary,
  iteration-indexed attachments, profile/cap deformation, pass/RNG context,
  seek/playback/export bytes, lifecycle and errors. ANIM-R025 uses explicit
  same-object renderer mutation plus context-loss recovery; ANIM-R026 projects
  actual body landmarks and checks changed axial silhouettes on both backends.
- REQUIRE_WEBGPU=1 webapp npm test PASS: all 14 cases, no skips. Full log:
  /tmp/retained-webapp-browser.log. Final solar framing tweak (root scale .9)
  rebuilt and passed a targeted required-WebGPU rerun, no skips:
  /tmp/retained-webapp-solar-final.log. Latest WebGPU solar screenshot inspected:
  /tmp/modeler-solar-webgpu.png. Webapp build/typecheck also passes.
- Full legacy-faithful tendrils dummy-backend probe: compile 1602 ms, exactly one
  upload over 40 seeks, median seek .028 ms/max .227 ms. Previous local seek
  diagnostic was 261–277 ms. These measure local CPU work, not hardware GPU FPS.
  Geometry remains 27,829 segments / 455,044 triangles for the current seed.

### Earlier behavior to preserve

- SPEC-0150: local offsets scale before quaternion rotation, sampled track
  offsets use incoming caller scale, and positive minsize prunes known ordinary
  calls at abs(scale)<=cutoff before RNG/depth/frontier effects. Profiles/tracks
  are exempt; invalid minsize is EVAL-E008. Existing tests remain intact.
- Preserve per-pass RNG/selector isolation, deterministic seek, repeat/divisor
  behavior, iteration-indexed attachment semantics and resource guards.
- Preserve named profile independence, path IDs, caps, mixed-profile rules,
  scene-camera target/roll semantics and explicit WebGPU factory injection.
- Legacy modeler/ and loop control-plane files remain read-only and untouched.
  Wrapper files and root knowledge skills are outside the nested git repo.

### Retained-animation followups / cautions

- Requested implementation is complete. Owner can run webapp npm run dev, choose
  solar-system.mdg and Play, or replay tendrils with either backend.
- Optional future work: physical-GPU playback measurements, wider rigid leaf
  support, more precise numeric admission, mixed deformation/bone partitioning,
  larger palettes/batching, shadows/AO or progressive tracing. These require
  their own appropriate spec scope; do not silently expand this implementation.
- Shared renderer ABI remains 32 bones/non-indexed/single bone per vertex.
  Generic four-component weights are not skeletal blend weights. No global
  pointer-identity shortcut was added to explicit renderer uploads.
