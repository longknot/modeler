# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Session: interactive implementation; background loop remains stopped at 12.
- Objective completed: adapt the existing WebGL2 renderer to SPEC-0130.
- SPEC-0130 is Verified for the WebGL2 raster profile (`RND-R011`–`RND-R026`);
  SPEC-0060 remains Verified (`RND-R001`–`RND-R010`). ADR-0014 is Accepted.
  Independent specification and conformance reviews both returned PASS.
- Existing iteration/animation/light/camera/profile work remains Verified in
  SPEC-0010/0030/0035/0040/0070/0100/0115/0120/0125/0126. No new language,
  evaluator, geometry, or webapp implementation was needed for this task.

### Completed work and evidence

- Shared exports through `./render`: BackendOptions/BackendCapabilities,
  RenderTechnology/RenderMode/RenderFeature, DescribedRenderBackend, and optional
  RenderBackend.getCapabilities (six-method injected backends stay compatible).
- WebGL2 factory returns a ready described raster backend. Explicit unsupported
  modes/features/languages reject RND-E006 before acquiring a context;
  malformed options reject RND-E008. GLSL overrides and the fixed ABI remain.
- Geometry/frame validation and owned value snapshots preserve accepted state
  through caller reuse/mutation, rejected submissions, capture, and recovery.
  Sparse vectors/light slots are rejected. Unchanged geometry values reuse GPU
  buffers, while changed values in the same object are detected.
- DPR sizing validates rounding, overflow, safe integer and device limits;
  failure restores accepted backing size/viewport. Initial canvas size is kept.
- Capture validates sizes before allocation, reads isolated offscreen straight
  RGBA8/top-down snapshots, restores viewport/target, checks GL/loss failures,
  and cleans partial resources. Zero normals avoid normalize(0).
- Actual Chromium exposed INVALID_OPERATION during recovery because old handles
  were deleted against the new context. Loss now releases/forgets handles while
  retaining CPU snapshots, and recovery creates only new-generation handles.
  A tagged stale-handle regression reproduces the original failure.
- Added 16 mapped contract files (65 cases, including one browser integration),
  plus a reusable browser fixture and shared Chromium harness. The browser
  runner waits for real asynchronous context events and closes Chromium
  gracefully before deleting its temporary profile.
- Final `MODELER_RENDER_BROWSER=1 npm run check` passed: all 650 tests / 184
  files, including the real browser integration. Default CPU-only checks pass
  649 tests and explicitly skip that integration. Typecheck, lint, spec lint, traceability, ESM/UMD
  build and declaration generation pass. 224 requirements, 218 covered; six
  superseded requirements, no uncovered active requirements or orphan tags.
- `npm run test:render-contract` PASS on ANGLE Vulkan SwiftShader (Subzero):
  orientation, occlusion, front winding, normals, lights, weights, channel/row
  layout, opaque and fractional alpha, matrix/bone translation, capture resize
  isolation, no-frame/empty geometry black, loss and restoration. Pixel probes:
  top green [0,13,0,255], bottom blue [0,0,13,255]; recovered capture identical.
- Existing `test:browser` shape/sphere canvas+PNG smoke passes. Webapp `npm test`
  passes all nine browser tests after the final renderer change.
- Commands: `npm run build`, `npm run test:render-contract`; or set
  `MODELER_RENDER_BROWSER=1` for the tagged Vitest integration (requires built
  dist and Chromium). Standalone runner explicitly SKIPs if unavailable; never
  claim visual conformance from such a skip. This is real WebGL2 API evidence
  on a software GPU, not physical GPU performance evidence.

### Earlier completed work to preserve

- Webapp `public/samples/primitives.mdg` places pyramid, cylinder, sphere, cube,
  and ring on a silvery disc using a closed/capped circular line profile for
  cylinder/disc. It includes a 12-second/24-fps camera orbit (289 keyframes),
  duration/fps/maxiter, camerarule and cameratarget so Play is enabled.
- Wrapper shader alpha uses clamp(1 + color.a), avoiding transparent interiors.
- API-R022 reuses static geometry per successful compile during camera/light-only
  seek/playback. The complete geometry key preserves signed zero; all compiles
  rebuild geometry and camera/lights always refresh. Reuse was measured around
  7–62 ms per seek versus roughly 1 s rebuilds before this renderer validation.
  Current owned-value validation adds scans; no new physical GPU benchmark.
- Named profiles use LINETO(PROFILE)/ALINETO(PROFILE); global linerule remains
  the default. Profiles are independent per-t templates, selected for geometry
  only. Caps require closed profiles and one effective profile per path.
- Scene cameras are free poses with local +Z forward/+Y up; optional look-at
  target uses pose up to preserve roll. Scene camera overrides host orbit for
  rendering/PNG. Fov and mouse precedence need a future amendment.
- Rule-defined lights/cameras have independent pass-local selector/RNG state.
  Auxiliary geometry drawables/HASH/isosurfaces are inert including frame
  effects. Shared rules may still emit geometry in the geometry pass.

### Next task

- This adaptation is complete. Choose a separate approved effect/backend spec
  for shadows/ambient occlusion, WebGPU, or progressive/ray-traced rendering.
  Do not advertise these features in the current WebGL2 capability arrays.
- Other possible work: physical GPU playback/lighting measurements, camera fov
  and host-orbit interaction, independent track sampling (ADR-0010), or P3
  parity harness (scripts/parity.ts is still a stub).

### Decisions and open questions

- No implicit DSL t; time remains an evaluator/API input. fps is a scene/track
  rate, not an accumulating transform. Preserve repeat rounding, [] zero pass,
  iterator-index sampling, track recursion/depth/maxiter guards and deterministic
  seek tests. Non-FRAME track drawables remain inert.
- Keep the existing WebGL2 Phong/hue image, 32 zero-filled bone slots, non-indexed
  tuples, GLSL override ABI and synchronous createModeler. Factories for future
  async technologies finish preparation before injection. Metadata is fixed per
  instance; no runtime mode switch or fallback.
- Progressive checks are conditional on enabling that feature. The raster
  profile rejects progressive requests; it does not implement accumulation.
- WebGPU bindings/recovery and progressive materials/sampling/capture quality
  require their own approved specifications. There are no blocking questions
  for this adaptation.

### Repo state and cautions

- Branch main. Before this task HEAD was 7892a02 (Draft shared contract/ADR);
  implementation baseline was 98f3e63. A local renderer adoption checkpoint is
  made after verification; never push, reset, or rewrite history.
- Large verified iteration/animation/light/camera/profile/API changes were
  already dirty/untracked at task start. Keep them; do not fold them into the
  renderer checkpoint. Root webapp and .opencode skill updates are outside the
  nested modeler-v2 git repository. Root /projects/modeler.js is not a git repo.
- Preserve template profile evaluation, reachable path ids, independent named
  passes, cap self-intersection/mixed-profile suppression, cap direction and
  side winding aligned with normals. Preserve API-R022 geometry key coverage.
- modeler/ is read-only. Control-plane files remain untouched. Verify claims
  against the working tree and update this handover before TASK_PROGRESS.
