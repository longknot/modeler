# Implementation Status

> Durable handover for fresh sessions. Treat this as a map, not ground truth:
> verify specs, source, tests and git before acting.

## Handover

### Current objective and status

- Completed the owner-requested spike controls sidebar (2026-11-20). A desktop
  grid places existing controls left of the scene; tablet/mobile viewports stack
  controls above it. Scene info/completion measurements remain with the canvas.
  Only HTML/CSS changed, with control IDs/events, camera and backing-resolution
  behavior retained. SPEC-0190 records experimental layout scope before code;
  it remains Draft, with no production/legacy/webapp changes.

- Completed the owner-requested early-exit shadow baseline in the tracing spike
  (2026-11-20). One shared intersectScene handles closest-hit primary/diffuse
  rays and any-hit visibility, in both BVH and brute-force modes. The any-hit
  path returns immediately inside the triangle loop after the first accepted
  blocker. Original two-sided predicates, EPSILON/strict endpoint handling,
  offsets, sampling and nearest-triangle tie semantics are preserved.
- Shadow traversal defaults to Any hit; the Closest hit reference selector/API
  setting shadowTraversal permits matched image/timing comparisons. Switching
  modes resets accumulation without rebuilding/uploading geometry. Uniform
  options.w now packs bit0=BVH, bit1=any-hit shadows; all other fields unchanged.
  shadow-check.ts is test-only: its injected triangle counter never enters the
  renderer shader. No src/, legacy, raytracer or webapp sources changed; Draft
  SPEC-0190 records the throwaway acceptance scope before implementation.

- Completed the owner-requested completion-only measurement reporting in the
  tracing spike (2026-11-20). Active renders clear stale measurements once and
  show a static Rendering message. No progress/timing text writes or sorted
  summaries occur on intermediate previews/readbacks. The final report is
  generated once after refinement elapsed time is recorded; timestamp collection
  and adaptive canvas previews continue. The adaptation mean no longer sorts.
  Explicit stats() snapshots still summarize current observations on request.

- Completed the owner-requested adaptive work/preview update in the isolated
  WebGPU tracing spike (2026-11-20). First sample is presented alone; subsequent
  submissions hold 1..8 consecutive dispatches targeting ~50 ms using GPU trace
  timings or completion wall time, with at most twofold growth and no crossing
  a 32-sample query boundary. One batch stays in flight; completion wait/yield
  occurs once per batch. Reset/replacement discards obsolete completion data.
- Intermediate canvas previews refresh around every 50 ms; first/final previews
  always refresh. DOM measurement reports appear only on completion. Display
  conversion happens only in the fragment
  shader, directly from linear accumulation. No per-sample display texture.
  Separate aligned uniform slots preserve each queued sample index; geometry/
  size-dependent bindings are reused. The Batch samples checkbox provides a
  one-sample/one-refresh reference. GPU profiling remains independently optional.
- Stats expose completedBatches/maxBatchSamples/presentations/presentedSamples/
  firstPresentedSamples. Timing statistics explicitly separate trace per sample,
  presentation per refresh, GPU span/CPU work per work batch. Readback still uses
  one query set and two 1 KiB buffers per 32 samples/final partial batch, ignoring
  unused presentation query slots. timing.readbackBatchSize names that interval.
- Current spike features retained: BVH/brute-force reference; boxes and studio
  tendrils preview/full (18,388/455,048 triangles); spherical soft shadows;
  samples through 1024; default resolution 512x384, selectable through 1024x768;
  safe scene/size replacement retaining camera/BVH for size-only changes.
- SPEC-0190 records experiment scope/acceptance before implementation and remains
  Draft, as does SPEC-0200. The production one-sample callback design remains a
  proposal. No production library, legacy, raytracer or webapp sources changed.

### Current verification / next task / repo state

- Sidebar verification: full npm run check PASS (733 tests, three explicit
  browser-suite skips). Focused real Chromium/WebGPU visual/interaction smoke
  PASS at 1440x1100, 768x1024 and 390x844: sidebar/stacking, no horizontal overflow,
  resolution/shadow controls, radius slider, mouse orbit/reset, geometry reuse
  and backing-size retention across CSS viewport changes. Desktop/mobile
  screenshots inspected: /tmp/modeler-spike-sidebar-desktop.png and
  /tmp/modeler-spike-sidebar-mobile.png. Logs: /tmp/modeler-sidebar-smoke.log,
  /tmp/pathtracer-sidebar-check.log. Owned browser/server closed. No new persistent
  tests for this low-impact CSS change; the full traversal suite was not rerun.
  Preserve earlier 30-group/native evidence below as historical. The requested
  layout work is complete; later shader optimizations remain separately scoped.

- Early-exit verification: full npm run check PASS (733 tests, three explicit
  browser-suite skips); dedicated spike tsc/Biome/spec lint PASS. Actual
  Chromium/SwiftShader PASS: 30 groups. Directed GPU checks cover 13 segments
  in BVH/brute-force modes (endpoints, epsilon/self hits, degenerates, both
  triangle sides, parallel/edge rays and misses). Early-return witnesses: any-hit
  two triangle tests vs closest-hit four (BVH) / 33 (brute force). New seeded
  comparisons pass for point/sphere lights, diffuse paths and boxes/preview/full
  tendrils, along with selector resets, upload/BVH reuse and validation atomicity.
  Logs: /tmp/pathtracer-any-hit-browser.log, /tmp/pathtracer-any-hit-check.log.
- Native Windows Chrome 157/NVIDIA Pascal checks pass with the confirmed
  high-performance flag, including the same directed witnesses and exact
  reference/any-hit radiance (max delta 0) on all scenes. At 512x384/128 samples,
  three interactions/radius .5, boxes GPU trace took 349.70–370.21 ms closest
  vs 332.40–332.66 ms any-hit. Tendrils timings varied substantially, so do not
  infer reliable speedups or average those trials into a percentage claim.
  Headless diagnostic only; owned browser/profile/server closed. Evidence:
  /tmp/modeler-host-chrome-any-hit-result.json (ephemeral). Next useful work:
  controlled foreground measurements, then ray-box/BVH improvements or a
  separately scoped conservative cone-culling experiment. Early-exit is complete.

- Completion-only reporting verification: full npm run check PASS (733 tests,
  three explicit browser-suite skips), spike tsc/Biome and CPU timing checks
  PASS. Real Chromium/SwiftShader PASS: 27 groups. MutationObserver verifies no
  measurement writes during refinement, one final write per output, and stale
  text cleared at restart. Logs: /tmp/pathtracer-final-report-check.log and
  /tmp/pathtracer-final-report-browser.log. The cheap-scene cadence comparison
  now uses an explicit foreground warmup with its original assertions intact;
  an initial timing-sensitive run used only single-sample batches,
  while isolated foreground runs used 8–10 batches for 35 samples. No scheduling
  budget was relaxed. No new native hardware benchmark was needed/made for this
  reporting change. Preserve prior batching/native evidence below as historical.

- Full npm run check PASS: 733 tests / 189 files, three explicit browser-suite
  skips, spec lint/traceability, typecheck/lint, builds/declarations. Log:
  /tmp/pathtracer-batching-check.log. Dedicated spike tsc/Biome and CPU timing/
  scheduling checks PASS (bounds/growth, query boundaries, first/final refresh,
  bigint deltas, quantization, invalid/unused slots, later readback windows).
- Real Chromium/SwiftShader PASS: 26 browser groups. New checks cover displayed
  compositor pixels versus CPU exposure/sRGB mapping, adaptive/reference radiance
  and display equivalence, fewer submissions/previews, partial/final budgets,
  replacement during active batching, geometry reuse and disposal rejection.
  The cheap 35-sample fixture used eight batches/four previews; camera replacement
  completed exactly 17 samples in its own revision. Log:
  /tmp/pathtracer-batching-browser.log. Screenshot inspected:
  /tmp/modeler-pathtracer-spike.png. Direct WebGPU -> 2D drawImage returned empty
  pixels here despite a correct composited preview, so tests decode screenshots
  at backing resolution. Disposal tests explicitly await the render rejection;
  discarding that promise previously caused a test-side uncaught rejection.
- Native Windows Chrome 157 with --force-high-performance-gpu selected NVIDIA
  Pascal (GTX 1050 Ti Max-Q). At 512x384/128 samples/three interactions/radius .5,
  two adaptive runs each used boxes 22 batches/seven previews, preview tendrils
  65/33, full tendrils 128/128; reference uses 128/128. Radiance delta was exactly
  zero for every scene and GPU timestamp groups were valid. Boxes elapsed
  678–764 ms reference vs 396–398 ms adaptive. Tendrils GPU times varied heavily;
  do not infer a reliable speedup there. Full-detail adaptive cost exceeded the
  50 ms target, correctly keeping one sample per submission. Headless diagnostic
  only; owned Chrome/temp profile/server closed. Ephemeral evidence:
  /tmp/modeler-host-chrome-batching-result.json. Old /tmp files may disappear.
- Host testing uses Windows PowerShell/.NET CDP and unique temporary profiles.
  Chrome executable: C:\Program Files (x86)\Google\Chrome\Application\chrome.exe.
  Windows interop needs authorized elevated tools here; Windows Node was absent.
  The default/hint-only native probes selected Intel UHD 630; the confirmed Chrome
  flag selects NVIDIA. Existing check.mjs explicitly uses SwiftShader even with
  CHROME_PATH, so changing the executable alone is not a hardware test.
- Next useful work: controlled repeated foreground NVIDIA measurements, then
  investigate traversal/shader improvements (timestamps cannot split traversal
  from shading) and tune batch/refresh budgets based on interaction latency.
  One uninterruptible dispatch can exceed the work budget; this is a target,
  not a hard latency guarantee. No further optimization is required by this task.
- Preserve pre-existing dirty/untracked core work. Only this spike, SPEC-0190
  experiment notes and handover belong to this checkpoint. Do not stage or edit
  unrelated core files. Earlier implementation decisions/evidence follow below.

### Earlier BVH and scene presets (preserve)

- Completed owner-requested BVH and multiple scenes in spikes/webgpu-pathtracer/.
  Scene selector: Boxes 28 triangles, Tendrils preview 18,388 and full 455,048,
  including four added floor/back-wall triangles for each tendrils preset.
  BVH is default; brute force remains a reference below 20,000 triangles.
- scenes.ts imports the existing webapp tendrils.mdg source directly. Full detail
  preserves its growth/settings; preview appends the supported minsize 0.3 override
  and can change seeded branch selection, not just remove a subset of branches.
  Shared registry generates the selector; no duplicate model grammar was added.
- prepareStudio uniformly scales tendrils to longest extent 4, centers X/Z and
  places its minimum Y just above a floor. A back wall and fixed studio light
  replace the model's distant-headlight presentation. Camera inverse matrices
  receive the same scale/offset. Original model normal directions/triangle order
  survive; studio geometry is appended only inside the experimental adapter.
- bvh.ts builds a deterministic median-split object hierarchy on the CPU, leaf
  cap 4. 32-byte GPU nodes have preorder escape links for stackless traversal;
  separate original-triangle indices preserve deterministic equal-distance ties.
  CPU/GPU bounds tests include parallel rays and conservative f32 bounds.
- upload builds/owns triangle, node and index buffers once. Camera/traversal/
  lighting changes reuse them. Scene replacement suspends refinement, waits for
  in-flight GPU completion, then replaces resources and resets camera/sampling.
  Superseded queued scene requests are ignored. Full scene uses 262,143 nodes.
- Status adds traversal mode; scene info shows triangle/node counts and CPU BVH
  build time. Median sorting/full compile is synchronous and can block the main
  thread for a few seconds. No SAH, GPU construction, near-first traversal,
  retained-bone refit, shader materials, production capture or physical-GPU
  performance claim. Everything remains an isolated spike; specs 0190/0200 Draft.

### BVH/scene checkpoint context

- Strict dedicated spike tsc and Biome PASS. CPU bvh-check.ts PASS: deterministic
  construction/coverage/escape progress and 1,000 rays through 2,000 triangles
  versus brute force, including degenerate triangles and parallel/finite rays.
- Real Chromium/SwiftShader browser check PASS: 17 groups, retaining every earlier
  image/shadow/sampling check, plus BVH/brute pixel agreement on boxes and the
  preview mesh, full-detail rendering, scene transitions under refinement,
  latest-request selection, camera reset/reuse and safe disposal. Log:
  /tmp/pathtracer-bvh-scenes-browser.log. A final focused browser smoke also
  verified the registry-generated selector and preview after HTML deduplication.
- Full npm run check PASS: 733 tests / 189 files, three explicit real-browser
  suite skips, typecheck/lint/specs/traceability/build/declarations. Log:
  /tmp/pathtracer-bvh-scenes-check.log. Dedicated spike browser tests above are
  additional evidence, not production renderer conformance or approval.
- Full-detail screenshot inspected directly: /tmp/modeler-pathtracer-tendrils.png;
  model, floor, wall and soft shadows visible at 8 samples. Boxes screenshot:
  /tmp/modeler-pathtracer-spike.png. Software-adapter timing is wall time only;
  sample log CPU build 3494 ms is not a physical-GPU benchmark or FPS prediction.
- Run unchanged from modeler-v2: npm run dev -- --host 127.0.0.1 --port 5175
  --strictPort; open http://127.0.0.1:5175/spikes/webgpu-pathtracer/. Select a model
  from Scene. Checks close their own servers; no persistent server was started.
- Objective complete. Next: owner evaluates the presets and BVH; further work
  may measure physical GPUs, improve builder/traversal, add bone refit or settle
  the production spec decisions. Do not promote this experiment into src/.
- Task checkpoint contains edited/new spike files, related0190 experiment
  evidence and this handover only. Preserve earlier interleaved uncommitted core
  work. No src/, package dependencies, webapp samples, modeler/, raytracer/ or
  loop control-plane changes; no push or history rewrite.

### Earlier spherical soft shadows and sample budgets (preserve)

- Latest owner adjustment: the spike Samples selector now includes 256, 512
  and 1024 alongside 8, 32 and 128. configure validates integer budgets 1..1024;
  default 32 and sampling/reset behavior are unchanged. Dedicated spike strict
  typecheck/Biome and git diff checks pass. Full-check evidence is recorded in
  /tmp/pathtracer-sample-options-check.log. No new requirement IDs or runtime
  library changes.

- Completed owner-requested spherical-light soft shadows in the existing
  spikes/webgpu-pathtracer/ experiment. Radius slider 0..1 defaults to 0.5 world
  units; zero preserves the point-light branch. This remains throwaway code;
  production source/API/light DSL and Draft SPEC-0190/0200 are unchanged in scope.
- sampleLight uniformly samples the visible solid angle of an outward-emitting
  sphere. Shadow segments end at the sampled sphere surface. Independent seeded
  dimensions 4/5 separate light samples from pixel jitter and diffuse bounces.
  Sphere receiver points on/inside its radius receive no direct illumination.
  The emitter is sampled illumination, not visible/intersectable scene geometry.
- Fixed-total-power policy: point intensity I means power 4*pi*I, sphere radiance
  I/(pi*r^2). Combined Le/pdf uses 2*I/(d^2*(1+cosThetaMax)), avoiding tiny-radius
  division and converging to point intensity/d^2. Uniform packing reuses the
  previously unused lightPosition.w; no production ABI change.
- Radius input is validated before state mutation; changing it resets revision/
  sample count and retains the one geometry upload. All prior camera/reset,
  sampling, shadow toggle and disposal behavior remains exercised.

### Soft-shadow checkpoint context

- Dedicated spike strict typecheck and Biome PASS. Full npm run check PASS:
  733 tests / 189 files, three explicit real-browser suite skips, specs,
  traceability, builds/declarations. Log: /tmp/pathtracer-soft-shadows-check.log.
- Actual WebGPU browser spike PASS: 13 groups on Chromium google/swiftshader,
  including broader penumbra, fixed-seed sphere repeatability, tiny-radius
  convergence, invalid-radius atomicity, native range input and one upload.
  Log: /tmp/pathtracer-soft-shadows-browser.log. Software correctness evidence
  does not measure physical GPU performance or production renderer conformance.
- Fixed 128x96 diagnostic: lower-half pixels with 10–90% direct-light visibility
  increased 62 -> 271 between point and radius 0.8. Full repeated captures are
  deterministic within 1e-6. Existing point fixture energies remain unchanged
  within ordinary Float32 rounding. Screenshot inspected directly:
  /tmp/modeler-pathtracer-spike.png; shows visible broader penumbra and slider.
- Run from modeler-v2: npm run dev -- --host 127.0.0.1 --port 5175 --strictPort;
  open http://127.0.0.1:5175/spikes/webgpu-pathtracer/. No persistent server was
  left running by checks. README documents the power convention and limits.
- Next: owner reviews the slider/appearance. No remaining work for this request.
  Production spherical-light fields, emitter visibility, other light types,
  full material transport and acceleration still require approved specification
  changes; do not promote this experiment into src/ as though conforming.
- Task checkpoint contains only edited spike files, related0190 experiment
  evidence and this handover. Preserve the earlier large dirty/untracked core
  baseline. Legacy modeler/ and raytracer/ and control-plane files untouched.

### Earlier diffuse proof of concept (preserve)

- Completed owner-suggested minimal proof of concept as an isolated experiment
  in spikes/webgpu-pathtracer/. No production src/, public API, package settings,
  webapp integration or legacy code changed. SPEC-0190/0200 remain Draft;
  the spike uses the existing explicit exception for throwaway experiments.
- The existing modeler compiles a local 28-triangle .mdg fixture through an
  injected experimental adapter. WebGPU compute traces triangles directly,
  shades one authored point light with hard shadows, samples up to 3 diffuse
  surface interactions and progressively accumulates seeded linear radiance.
  Output uses exponential exposure plus piecewise sRGB. Raw RGB is deliberately
  albedo for the spike; no proposed MATERIAL syntax or metallic profile exists.
- Existing quaternion orbit/wheel controls drive canonical camera matrices;
  near/far points come from inverse viewProjection. Fixed view/settings reproduce
  results. One sample is in flight; replacement revisions reset sample indices
  and obsolete completions cannot increment the new count. Camera movement and
  sampling/light settings reuse the one geometry upload.
- sampleDiffuse returns direction, contribution weight, PDF and event type;
  original geometric normal/front-facing state survives shading-normal orientation.
  This is an extension boundary, not reflection/refraction implementation.
- Deliberate limits: brute-force tiny static bone-zero mesh; one light; fixed
  dimensions; no BVH/refit, live topology, production capture, recovery, material
  DSL or renderer conformance claim. Sequential readback hook is experimental.

### Diffuse proof-of-concept checkpoint context

- Strict dedicated typecheck: tsc -p spikes/webgpu-pathtracer/tsconfig.json PASS.
  Spike Biome checks PASS. Full npm run check PASS: 733 tests / 189 files, three
  explicit browser-suite skips, build/declarations and specs/traceability.
  Log: /tmp/pathtracer-spike-full-check.log. No library requirements added.
- Real-device-code browser experiment PASS on Chromium google/swiftshader:
  DSL triangle count, finite compute/readback output, shadows, diffuse bounce
  contribution, deterministic restart, orbit/reset, one upload, obsolete revision
  replacement and disposal. Log: /tmp/pathtracer-spike-browser-final.log.
  The software adapter exercises WebGPU, not physical-GPU performance.
- Fixed 16-sample, seed 7 summed linear RGB: direct shadowed 6053.37,
  unshadowed 6189.72, three-interaction 7186.17. These diagnostics are not approved
  image oracles. Final screenshot directly inspected:
  /tmp/modeler-pathtracer-spike.png. Elapsed time is scheduling/submission/fence
  wall time; do not present it as isolated GPU cost or an FPS guarantee.
- Run from modeler-v2: npm run dev -- --host 127.0.0.1 --port 5175 --strictPort. Open
  http://127.0.0.1:5175/spikes/webgpu-pathtracer/. The browser check starts/stops
  its own Vite server; no persistent preview server was left running.
- Next: review the experiment; add a BVH and physical-GPU measurements if needed
  within spike scope, or settle/approve production spec decisions before src/
  implementation. Do not copy the experimental adapter into the library.
- Task checkpoint contains only new spike files, related0190 evidence and this
  handover. Preserve earlier interleaved dirty/untracked work; no push/history
  rewrite. Generated matrix remains alongside earlier uncommitted changes.

### Earlier surface-material draft (preserve)

- Completed owner-requested separate related material specification. New
  SPEC-0200 Backend-Independent Surface Materials remains Draft; new MAT area
  is registered in conventions. Related SPEC-0190 remains Draft and links to
  SPEC-0200 without changing its diffuse-only integrator or claiming adoption.
- Initial material semantics: baseColor, roughness, metallic and HDR emission;
  dielectric IOR fixed at1.5/F0.04. Transmission/configurable IOR, volume/glass,
  texture/normal maps and extra coating models are deferred. Existing RGBA and
  u/v/H/L remain unchanged; explicit materials are an opt-in surface model.
- Draft proposes named inline MATERIAL properties with absolute assignment,
  inherited sparse frame patches, live RGB fallback when baseColor is not
  assigned, default roughness.5/metallic0/emission0, independent snapshots,
  explicit unsupported-backend rejection, and material-only shading invalidation.
  Syntax is illustrative/proposed until reservation/context policies are fixed.
- Independent spec-reviewer: suitable as Draft, no remaining draft-publication
  blockers, no implementation approval. Corrected MAT-R013 after review: exact
  buffers/STL only within same execution plan; material-animation fallback uses
  SPEC-0160 posed-surface tolerances. Named roughness mapping and emission-sidedness
  among renderer-profile decisions. All14 IDs MAT-R001–R014 have planned tests.
- Approval decisions: final syntax/reservations; optional geometry layout and
  model capability/preflight; model boundaries/profile/cap/track composition;
  first renderer BRDF/profile, image oracles and numerical behavior. Current
  approved grammar/API/render contracts have not been silently expanded.

### Surface-material draft checkpoint context

- npm run check PASS: typecheck/lint, 27-spec lint, traceability, 733 passing
  tests / 189 passing files, three explicitly skipped real-browser suites, and
  builds/declarations. Log: /tmp/material-spec-check.log. Docs-only work; no new
  material rendering or raytracer implementation/conformance is claimed.
- Traceability: 295 IDs / 257 covered, six superseded and32 Draft requirements
  with expected no-test warnings. No active Implemented/Verified coverage gaps
  or orphan tags. Final spec-lint/traceability/diff checks pass after review.
- Next: owner review of SPEC-0200 and remaining related SPEC-0190 decisions;
  resolve first-delivery scope, amend dependencies and independently review/
  approve before implementation. User requested this specification, not runtime
  material support or promotion to Approved.
- Preserve the large earlier dirty/untracked baseline and prior checkpoints.
  Task checkpoint contains the new spec, its related0190 links, handover and
  only the new MAT-area conventions changes. README link and generated matrix
  remain alongside previous working-tree changes; do not stage them wholesale.
- Legacy modeler/, added raytracer/ and loop control-plane files are untouched.

### Earlier path-tracer draft (preserve)

- Completed the owner's request to draft the WebGPU raytracer specification and
  recommend its backend boundary. New SPEC-0190 is Draft; ADR-0017 is Proposed.
  No implementation or implementation approval was requested or performed.
- Recommendation: separate createWebGPUPathTracerBackend implementation behind
  the existing RenderBackend interface, technology webgpu / mode path-traced.
  Reuse validation/device/readback utilities where semantics match; keep raster
  factories/defaults and the CPU scene/retained-animation pipeline intact.
- Draft profile: portable WGSL compute BVH traversal, bounded diffuse paths,
  optional direct-light shadows/progressive preview, immutable quality settings,
  deterministic fixed-budget capture, reused camera-independent acceleration
  and GPU bone refit without unchanged vertex transfer. Glossy/refraction
  materials and an additional artificial AO multiplier are outside this profile.
- Independent spec-reviewer supports this architecture and Draft maturity.
  Eighteen stable IDs RND-R034–R051 each map to planned tagged tests. They are
  unimplemented Draft requirements, not claimed coverage or runtime evidence.
- Approval decisions remain explicit: initial glossy/material scope; point-light
  attenuation/display profile; affine/projection domain and mixed zero-slot
  primitive policy; sampler constants/image oracles; whether exportPNG may reset
  preview through its preparatory aspect render; conservative f32 numeric bounds.
  capturePixels isolation must not be confused with exportPNG preserving samples.
- Public/common contract amendments are prerequisites before implementation;
  SPEC-0100/0130 have not been changed to claim these proposals are approved.

### Path-tracer draft checkpoint context

- npm run check PASS: typecheck, lint, 26-spec lint, traceability, 733 passing
  tests / 189 passing files, three explicit browser integration skips, and
  builds/declarations. Log: /tmp/pathtracer-draft-check.log. This was a docs-only
  run and does not establish any new tracer rendering conformance.
- Traceability: 281 IDs / 257 covered, six superseded plus 18 new Draft IDs
  with expected no-test warnings; no new uncovered Implemented/Verified IDs
  and no orphan tags. git diff --check passes.
- Next: owner review of SPEC-0190's scope and recorded decisions; then amend
  dependencies, freeze sampler/oracles, independently review and approve before
  TDD implementation. No runtime work remains authorized by this draft task.
- Preserve all earlier interleaved runtime/spec/wrapper changes below. Only
  the new spec/ADR and this handover are checkpointed for this task. README
  gains a draft link; generated TRACEABILITY remains with earlier working-tree
  changes. Legacy modeler/ and loop control-plane files remain untouched.

### Earlier quaternion-orbit completion (preserve)

- Completed owner-requested current-view mouse rotation with unlimited turns.
  SPEC-0180 is Verified (CAM-R034–R037), as are companion SPEC-0110/0120/0170/
  0100 amendments. ADR-0016 is Accepted. Independent spec and conformance reviews
  PASS; approval preceded runtime changes.
- CameraView.rotation is an optional canonical quaternion (x,y,z,w). Each drag
  post-multiplies current local yaw then pitch, normalized after composition.
  Legacy yaw/pitch initialize the first interaction and remain wrapped input
  counters thereafter. Rotation takes precedence over these counters. Default
  and reset omit the tuple, preserving their exact prior shape and frames.
- src/camera/math.ts shares host/scene pose composition. The world offset is
  qBase*local*conjugate(qBase), pivot is CameraPose.target ?? host.target and zoom
  remains host.distance/DEFAULT_DISTANCE. Orientation-derived up passes through
  poles without fixed-world-up flips. No pitch clamp remains; the exported old
  PITCH_LIMIT value is retained only as a deprecated compatibility constant.
- Snapshot/zoom helpers deep-copy rotation. Validation rejects nonfinite,
  zero-norm, malformed and sparse tuples with CAM-E002. Max-component scaling
  before normalization handles subnormal and huge finite tuples without overflow
  or radius distortion. Nonfinite delta pairs are ignored atomically; finite
  full turns are reduced before trig. DSL quaternion interpolation is unchanged.
- Preserve prior SPEC-0170 wrapper integration: one attached orbit helper per
  ready canvas, invertY:true, teardown on backend replacement/dispose/unload,
  and Reset view available while edited source shows the last compiled preview.
  Reset restores the authored/default pose at current animation time. Compile,
  seek, playback, resize and capture preserve the accumulated orientation.
- Authored tracks, lights, bones, STL, geometry and backends are unaffected by
  mouse input. PNG uses the effective camera and independent capture snapshots.
  Shared quaternion helpers/composition keep this behavior above both backends.

### Quaternion-orbit verification evidence

- Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1
  MODELER_ANIMATION_BROWSER=1 npm run check PASS: 736 tests / 192 files,
  typecheck/lint/specs/traceability/build/declarations and all three actual
  browser integration suites. Log: /tmp/quaternion-full-check.log.
- REQUIRE_WEBGPU=1 webapp npm test PASS: all 15 cases, zero skips. Log:
  /tmp/quaternion-web-full-final.log. Mixed vertical/horizontal drag order and
  repeated turns beyond the poles are checked for authored and host-only
  cameras on both WebGL2 and WebGPU, alongside wheel/reset/PNG/STL/time/teardown.
- Eleven new quaternion tests plus strengthened former pole-clamp tests cover
  current local axes, repeated full turns, pole continuity, 5000 mixed drags,
  unit/radius stability, independent snapshots, zoom/reset, legacy fallback,
  quaternion precedence, invalid/sparse tuples and extreme finite inputs.
  Initial tests failed before implementation. Independent conformance reviewer
  passed all 77 camera/camera-rule tests in 21 files and returned final PASS.
- Traceability: 263 IDs / 257 covered, six superseded; no uncovered active IDs
  or orphan tags. Final metadata/spec lint/traceability rerun green.
- Owner changed startup sample order to primitives.mdg first and sphere.mdg
  second, and sphere duration to 60. Preserve these edits. Initial wrapper run
  caught two tests implicitly assuming startup sphere; both now explicitly
  select sphere for their circularity assertions, retaining every assertion.
- Earlier shapes.mdg removal is also preserved; the prior loading regression
  uses sphere.mdg and retains repeated-upload/abort/recovery assertions.

### Quaternion-orbit checkpoint context

- Objective complete. Runtime/spec/wrapper changes remain in the working tree
  alongside earlier interleaved uncommitted work. Do not stage whole dirty
  camera/API/spec files merely for a checkpoint. A handover-only checkpoint
  records this verified result; no history rewrite or push was performed.
- Wrapper files and root knowledge skills are outside the nested git repo.
  Legacy modeler/ and loop control-plane files remain untouched/read-only.
- Retained-animation behavior and conservative fallback scope below still
  apply. No further work is required for this request. Future pan/inertia,
  pinch, shadows/AO or larger bone palettes require separate approved scope.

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
