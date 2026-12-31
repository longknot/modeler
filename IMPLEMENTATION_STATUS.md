# Implementation Status

> Durable handover for fresh sessions. Treat this as a map, not ground truth:
> verify specs, source, tests and git before acting.

## Handover

### npm release 0.7.0 — 2026-12-31

- The owner selected 0.7.0 for SPEC-1440 queryable compiled models and
  SPEC-1450 surface-normal alignment. Synchronized the manifest, both
  lockfile roots and runtime VERSION. Added release highlights and the
  pinned install command to README.md. Dependencies and exports unchanged.
- Independent spec and conformance reviews passed for API-R001 and
  API-R034 through API-R036. Node 24.24.0 and npm 11.21.3 passed npm run
  check (1,579 tests passed, 21 skipped). In a clean checkout npm ci and
  npm run test:package verified five imports, NodeNext and Bundler types,
  and both UMD aliases in Chromium with SwiftShader.
- The installed ESM and UMD builds reproduced all five README marker
  offsets and aligned 298 Lumen crystals while preserving six tower anchors.
  The checkout build reproduced the clean tarball byte for byte.
- Verified longknot-modeler-0.7.0.tgz SHA256
  `c39e74235029f2eaedaa718620c79002a950b12612c7f771ba1620cb2722e491`.
- Published 0.7.0 to npm as latest. The public registry reported the
  expected SHA512 integrity and SHA1 sum. The downloaded archive matched
  byte for byte. A fresh public npm install reported VERSION 0.7.0 and
  evaluated an aligned placement. Local Git only, no push or release tag.
- Next consider a track query application. Embedded clients such as Lumen
  still need a runtime refresh to use the new placement syntax.

## Historical handovers

### Surface-normal alignment — 2026-12-31

- SPEC-1450 is Verified. Use project(surface(LAND)) or
  project(surface(LAND),0,-1,0) on a star iterator. The optional
  alignNormal flag in SceneDef v1 tilts local +Y onto the winning
  triangle's geometric normal after parent and candidate composition.
  The shortest turn transports heading. Opposite up turns about local
  +Z. Respect winding even on back faces. Shading normals stay independent.
  Plain project(LAND) retains its original position-only behavior.
- Independent specification and conformance reviews passed. All four IDs
  have library-owned tests in test/conformance/evaluator/surface-alignment.test.ts.
  Seven new cases and 27 focused cases in total passed. npm run check
  passed (1,579 passed and 21 skipped).
- Verified both built bundles with the README example and a temporary
  in-memory change to Lumen's FOREST projection. All 298 root orientations
  matched queried normals within 1e-14. Root positions, scales and all six
  lighthouse anchors stayed unchanged. No game files or bundles changed
  outside the library.
- Local library changes only. No package release, version bump or push.
  No blocking questions. Next consider a track query application or
  release preparation. Existing games must refresh their embedded runtime
  before using the new syntax.

### Game integrations for queryable models — 2026-12-31

- The offline Dustline MDG edition and the playground showcase bind one
  course with compileModel, sample its scenery and gate anchors, copy LAND
  positions and dispose of the course before packing tiles. The reference
  edition and live car view are unchanged. Keep the separate index of
  collidable scenery. The projection index represents the ground only.
- Lumen in ../third-party/chatgpt/games/Lumen uses the UMD from 83290a2.
  Its GLOBE handle stays live for feet and beam visibility. The renderer
  identifies CRUST by the Relief displacement in the sampled materials.
  The game releases the planet and walker on permanent page exit. The
  offline HTML and source directory are outside both repositories.
- Independent review passed for PORT-S001, RND-R257 and SPEC-1440.
  All six MDG and 21 reference CPU checks passed. The two queryable-model
  game probes still compare against capture. Dustline matched all 89,888
  terrain triangles, 14 gates and 17,597,184 packed bytes. In Chromium,
  Lumen matched 187,614 uploaded static vertices, anchors and ground hits
  with the original. Tested movement, orbit, restart, both relays and exit.
- npm run check passed in both repositories (library 1,572 passed and
  21 skipped, playground 271 passed and 17 skipped plus 3 adapter tests).
  npm run traceability:workspace passed and includes all 16 SPEC-1440 IDs.
- The showcase passed Side, driving, camera and restart checks under /
  and /modeler-playground/. Both offline HTML builds reproduced byte for
  byte. Chromium screenshot capture timed out with Vulkan compositing.
  Software compositing with WebGL2 on SwiftShader worked.
- Local playground commit 02036a5 needs library commit 83290a2. No changes
  to the library API, grammar or published package. No blocking questions.
  Next decide release timing and refresh Lumen's bundled runtime when
  publishing. Separate cache release helpers and surface alignment remain
  deferred.

### Queryable compiled models — 2026-12-31

- SPEC-1440 is Verified. The root compileModel factory binds a program once
  for isolated named surface and track queries, detached scene samples and
  independent attached views. See ADR-0020, SPEC-0100 and the README examples.
  The existing factories, MDG and serialized IR remain compatible.
- Surface queries and projections share a lazy index within a model.
  Each sample reports only the requested projection targets it reaches.
  Use anchors for scene placements. Close views before disposing the model.
  Model disposal invalidates borrowed handles and releases cached definitions.
- Independent conformance review covered resource lifetimes, failed renders,
  cancellation during backend acquisition and finite track poses. All 16
  requirements (API-R080 through API-R095) have tagged coverage. Added 20
  cases. npm run check passed (1,572 passed, 21 skipped). npm run test:package
  passed with strict TypeScript consumers and independent WebGL2 views
  in Chromium. The phase-two spike build follows the extracted binding
  function and its six Node checks passed.
- Compared built outputs with the existing Lumen and Dustline fixtures.
  Globe geometry and 304 raycasts matched in Lumen. Terrain geometry,
  packed vertices and 14 gates matched in Dustline. Neither game changed.
- Local implementation commit only. Version remains 0.6.0, unpublished
  changes. Next decide release timing. Game refactoring, occurrence queries,
  cache release helpers and surface alignment remain deferred. No blocking
  open questions.

### Compiled-model API design — 2026-12-31

- SPEC-1440 is Approved for implementation under ADR-0009 after independent
  review. ADR-0020 records the ownership decision. SPEC-0100 cross-references
  the future API. No runtime, package exports, MDG or IR changes. Design
  only, based on the two experiments through 5820540. Local commits only.
- An independent design conformance pass checked all 16 test mappings.
  Proposed declarations, the host example and positive and negative consumer
  cases type-checked in memory against the current root types. npm run
  check passed (1,552 tests passed, 21 skipped). The traceability warnings
  for API-R080 through API-R095 are expected until tagged tests are written.
  The spike is evidence for design decisions only.
- Next follow plans/1440-compiled-model.md. Start with failing tests for
  binding once and snapshot isolation, then extract typed compiler boundaries.
  Keep scene sampling equivalent to compileGeometry and scope capture
  reachability to each sample. Do not reuse host track lookups in scene
  evaluation. Verify failed initial renders and disposal during async
  acquisition before publishing attached views. No blocking open questions.
  Cache release helpers and occurrence queries remain separate decisions.

### Track queries and attached views experiment — 2026-12-31

- Tested step four of Alternative E in spikes/queryable-model/phase-two
  on 0.6.0 (base dcc1e1f). Read README.md there for the offline demo,
  verification commands and limitations. A guarded local build exposes
  private lowering, track and view operations only in the probe bundle.
  No production API, MDG, serialized scene or package changes.
- The model retains definitions and static surfaces until disposal.
  Views own animation plans, camera, live values, backend admission and
  GPU uploads. Close views first. The Dustline CPU memory cost is acceptable
  for this experiment. Defer separate memory release helpers.
- Independent spike spec and conformance reviews passed. Six Node and two
  Chromium checks passed. Across 201 seeks the unit rod length error
  stayed below 4e-16. A peer redraw was pixel-identical. An unused alias
  was queryable without reloading the module or changing scene selectors.
  Seven earlier checks, Lumen and Dustline comparisons and npm run check
  passed (1,552 passed, 21 skipped).
- Next decision is whether to specify a typed compiled-model boundary.
  Keep isolated track collection separate from each evaluation pass.
  Preserve captureProjectionTargets reachability. If occurrence-specific
  queries are needed, investigate which uses already have anchors.
  Keep bundle instrumentation confined to spikes. Local commits only.

### Queryable compiled model experiment — 2026-12-31

- Tested Alternative E in spikes/queryable-model on 0.6.0 (base 34a4558).
  A static definition and MDG projection share one isolated mesh and one
  lazily built index in either order. The definition remains queryable
  without an occurrence or projection. Scene samples get fresh selector
  state. Independent spike spec and conformance reviews passed.
- Seven focused checks, both game comparisons and the existing 25 Dustline
  CPU checks passed. npm run check passed (1,552 passed, 21 skipped). See
  spikes/queryable-model/README.md for commands, costs and limitations.
  Dustline's packing function is shared by the two experimental paths.
  Lumen is an optional workspace fixture. No production API or MDG changes.
- Next decision is mesh lifetime. Dustline can discard its terrain buffers
  once packed. Should a long-lived model keep the mesh for later copies?
  Determine a memory policy before proposing a production spec. Preserve
  captureProjectionTargets reachability semantics. Do not feed isolated
  track lookups into scene selectors. Track queries and attached views
  remain untested. Local spike only, no release or push.

### npm release 0.6.0 — 2026-12-30

- Synchronized the manifest, both root lockfile entries and exported
  VERSION under API-R001 and SPEC-0810. No dependency or spike changes.
- Independent spec and conformance reviews passed. On Node 24, npm run
  check passed (1,552 passed, 21 skipped). npm run test:package verified
  the installed archive, five ESM imports, both strict consumer type
  checks, and both browser scripts in Chromium with SwiftShader. A
  displaced surface returned the same position for a projected anchor,
  raycast and closestPoint in the installed 0.6.0 package.
- Verified archive SHA256
  `ffda8f577c167a728722914077f573622942953a7066b7831693aaa55095a037`.
- Published 0.6.0 to npm as latest. The registry integrity and downloaded
  archive matched. Local release commit only. Next work is the Dustline
  showcase and shared playground model.
- Keep geometry buffer emission and generalized anchor capture deferred.
  Consumers handling scalar live parameters should narrow quaternion values.


### Static scene startup — 2026-12-30

- SPEC-1430 adds headless captureProjectionTargets and optional success
  projectionTargets for reached, isolated time-zero meshes. See README.md.
  The Dustline MDG spike now draws the LAND placement mesh. Explicit rule
  calls stay independent. No version bump or publication.
- Median partitioning preserves BVH layout and face order. Frame snapshots
  for continuation are omitted when no body uses continuation. Unit
  quaternions remain checked at transform boundaries.
- Independent reviews passed. npm run check passed (1,552 passed, 21
  skipped). npm run test:package passed including both browser scripts
  and strict consumer types. All 25 Dustline CPU checks and native Chrome
  desktop and touch checks passed. Packed data, anchors, solid triangles,
  tile bounds, gates and shadows matched c19614b. Both indices matched
  byte for byte. Local report in ../outputs/dustline-startup/startup.md.
- Eight final alternating startup pairs showed a 5.36 s to 4.28 s median
  reduction. Absolute load times varied substantially. If optimizing
  further, profile geometry emission and allocations on a quiet machine.
  No open verification issues. Keep unrelated surface-displacement and
  transform-preparation spikes intact. Local commit only.

### Dustline MDG edition — 2026-12-30

- Ported the vehicle and scenery to editable MDG in spikes/vehicle-motion/mdg.
  Run node spikes/vehicle-motion/build.mjs --mdg to generate the separate
  offline ../outputs/dustline-mdg.html. The reference build stays available.
  See mdg/README.md for the course inputs, anchor roles and weight tags.
- Terrain and road generation, driving, custom shading and tile packing stay
  in JS. One grammar projects the scenery onto LAND. The visible terrain
  evaluates separately. The new scatter is deterministic and deliberately
  differs from the original. Recheck clearance after layout or scale edits.
- Independent spike review passed. All four MDG and 21 reference CPU checks
  passed, plus both native Chrome desktop and emulated touch runs. Full
  npm run check passed (1,548 passed, 21 skipped). The rebuilt HTML matched
  the browser-tested file byte for byte.
- No outstanding verification issues. If pursuing faster startup, profile
  separate LAND compilation and scenery placement first. No production API
  or package changes. Commit locally only. Leave unrelated surface-displacement
  and transform-preparation spikes untouched.

### Indexed surface projection — 2026-12-30

- SPEC-1420 adds terminal project(TARGET) and project(TARGET, dx, dy, dz)
  to indexed MDG geometry placement. See README.md for a working example.
  Position changes only on a hit. Misses skip the body. Targets use
  isolated time-zero triangle snapshots with one index per target name
  per compilation. Reuse across dynamic seeks is covered. A moving parent
  requires dynamic placement. No nested target projections.
- SPEC-0100 and SPEC-1270 cover demand for an isolated solid target.
  Cold asynchronous compilation may replay an interrupted outer evaluation
  once after initialization, without re-resolving modules.
- Independent reviews, 14 focused tests and npm run check passed
  (1,548 passed, 21 skipped). Built ESM matched all 202 Dustline base
  heights within 1e-10 m. Native Chrome verified the browser bundle,
  five README markers, layered counts 7/6/11 and GLB export.
- No open verification issues. Consider using the production feature for
  Dustline next. The index is internal to placement. Explicitly rendered
  targets and host gameplay queries still build separately. No version
  bump or publication. Preserve unrelated surface-displacement and
  transform-preparation spikes. Commit locally only.

### Static surface projection spike — 2026-12-30

- Investigated project(TARGET) and project(TARGET, dx, dy, dz) in
  spikes/surface-projection. The in-memory hook runs after composing
  each indexed candidate. One isolated target snapshot and SPEC-1410
  index per rule per run. Only position changes. A miss skips the body.
- Verified PROJ-S001–006 with independent reviews, 10 CPU checks, native
  Chrome and npm run check (1,534 passed, 21 skipped). The offline preview
  is generated at ../outputs/surface-projection.html. See the spike README.
- All 202 Dustline cactus bases hit displaced LAND. Nearest points from
  Y = 30 m shifted laterally by a median 7.46 m. Prefer downward rays.
  Median compile, index and 202-ray times were 752, 343 and 6 ms.
- Next decision is reuse of static target snapshots across rendering,
  placement and gameplay. Specify coordinate space, seed isolation,
  dependency cycles and invalidation before promoting any behavior.
  The production parser, API, package and Dustline are unchanged.
  Preserve the unrelated surface-displacement and transform-preparation
  directories. This work is local only.

### Headless anchors — 2026-12-30

- SPEC-0920 API-R076–077 and SPEC-0100 add detached anchors to both
  headless geometry helpers. The existing sampler takes both snapshots
  after seeking. Success includes an array even without labels. Failure
  returns null for both snapshots. GLB and GeometryBuffers are unchanged.
- Dustline CAR-S017 reads all 70 gate poses from compileGeometry. The
  no-op backend is gone. CPU checks (21), native Chrome driving and
  touch checks passed. The final ../outputs/dustline.html rebuild
  matched the tested file and the previous opening views were preserved.
- Independent reviews, npm run check (1,534 passed, 21 skipped), package
  installation tests for ESM, TypeScript and both browser scripts, and
  final spec lint and traceability passed. No open issues. Consumers
  constructing CompileGeometryResult literals must supply anchors.
  Include this change in the next release. No version bump or publication.
  Preserve unrelated surface-displacement and transform-preparation spikes.

### Dustline gameplay anchors — 2026-12-30

- CAR-S017–019 in spikes/vehicle-motion use one static MDG layout for
  14 named checkpoints and 56 child anchors. The road supplies gate frames.
  Detection, minimap, HUD, flags and recovery use detached poses from
  course.mjs. Only the waypoint uses full XYZ. Flags and recovery take
  XZ and yaw from their upright poses and sample the terrain independently.
- Independent reviews, npm run check (1,533 passed, 21 skipped), 21 CPU
  checks, native Chrome driving and touch checks passed. The packed world
  and both opening views matched 8446faf. In-memory edits demonstrated
  separate waypoint and spawn changes. Rebuilt ../outputs/dustline.html
  byte for byte and exported ../outputs/dustline-course.mdg for inspection.
- No open issues for this experiment. A possible follow-up is headless
  anchor access. Currently getAnchors requires a temporary view with a
  no-op backend. No library or playground changes. Preserve unrelated
  untracked surface-displacement and transform-preparation spikes.

### Dustline static scenery complete — 2026-12-30

- CAR-S013–016 in spikes/vehicle-motion move posts, flags, grass and both
  ground shadows to reusable MDG. The landscape compiles terrain and
  nine scenery models once each. Keep local marker dimensions in integer
  millimetres until placement. JavaScript still owns seeded variation,
  terrain fitting, packing, gameplay and the custom renderer.
- Independent reviews, npm run check (1,533 passed, 21 skipped), 18 CPU
  checks and native Chrome driving and touch checks passed. Packed geometry,
  collision positions and desktop and emulated phone opening screenshots
  matched f37cad5 byte for byte. The final offline build in
  ../outputs/dustline.html matched the browser-tested file.
- No open questions for this migration. Gameplay anchors remain a
  separate possible experiment. No changes to the library API, package
  or playground. Preserve unrelated untracked surface-displacement and
  transform-preparation spikes.

### Dustline scenery migration — 2026-12-30

- CAR-S010–012 in spikes/vehicle-motion move cacti, stones and mesas
  into three reusable MDG models. Compile each once per landscape.
  Keep the custom renderer, seeded placement, rock variation and contact
  policy. The rock adapter expects distinct, ascending profile heights
  and paired side triangles. See the spike README for the U/V conventions.
- Independent reviews, npm run check (1,533 passed, 21 skipped), 15 CPU
  checks and native Chrome desktop and touch checks passed. All 230,074
  rendered and 40,808 collision faces matched within tolerance. The impact
  replay reproduced all sampled speeds. Rebuilt ../outputs/dustline.html
  byte for byte after the library check and refreshed the preview.
- Flags and posts are candidates for the next increment. Grass and
  shadows still use JavaScript. No open questions for this stage. No
  changes to library APIs or package versions. Preserve the unrelated
  untracked surface-displacement and transform-preparation spikes.

### Dustline terrain and obstacle response — 2026-12-30

- CAR-S007–009 in spikes/vehicle-motion use native displacement and
  static surface queries. Kept the custom shaders, wheel sampling and
  one retained vehicle. The new landscape and all 296 tile bounds
  matched the original packed data exactly. Rebuilt ../outputs/dustline.html.
- Independent reviews and npm run check passed (1,533 tests passed,
  21 skipped). All 12 CPU checks passed, including
  rock and cactus impacts and the 61.69 s no-recovery lap. Native NVIDIA
  Chrome passed controls, three cameras and touch. Desktop and phone
  start captures matched the originals byte for byte. Identical driving
  inputs reproduced the new obstacle response in the standalone file.
- Center rays plus endpoint overlaps can miss grazing impacts. Sphere
  casting and migrating procedural scenery to MDG remain deferred.
  Allow for extra startup time to build the terrain and index once.
  No open questions for these stages. No changes to the library API,
  version or npm. Preserve unrelated untracked surface-displacement
  and transform-preparation spikes.

### Static ray and closest-point queries — 2026-12-30

- SPEC-1410 adds createSurfaceIndex(snapshot) for two-sided raycast and
  unsigned closestPoint queries. Both reuse the path tracer's CPU BVH
  builder. The index owns its static positions. Rebuild for a new pose.
  Sphere casting is deferred. No changes to the game, renderer or DSL.
- Independent specification and conformance reviews passed. Seven new
  tests cover API-R071–075. npm run check passed (1,533 tests passed,
  21 skipped). Chromium checked the UMD bundle with camera
  and headless geometry after view disposal. The ESM build matched
  direct Three.js triangle scans on 6,000 queries within 2.2e-14 units.
  Both queries matched the terrain at all 44,944 Dustline cell centers.
- A horizontal ray through the separate Dustline scenery found a back
  face at 4.245 m. The closest point confirmed the same triangle. For
  future obstacle response, select actual obstacle faces and account
  for winding. Keep suspension normals separate from face normals.
- No open questions for the static API. Changes are local to the library.
  No version or npm change. Preserve unrelated untracked surface-displacement
  and transform-preparation spikes.

### Scene height maps — 2026-12-30

- SPEC-1400 verified. The scene entry point decodes heightmap assets
  as scalar bytes, preserving separate lazy color images. The playground
  passes the active dictionary even when empty to diagnose missing names.
  Assets supports preview, replacement, usage checks and portable saves.
  Caldera Sound and Selene demonstrate displacement in Nature.
- Independent review and library checks passed (1,526 passed, 21 skipped).
  Playground checks passed (280 passed, 17 skipped and three adapter
  checks) with one Vitest worker after two parallel timeouts. All 168
  gallery entries compiled. SwiftShader verified the Assets workflow.
  Native Chrome rendered thumbnails. Built package tests matched external
  and embedded positions and normals for both examples.
- Require DecompressionStream and opaque, noninterlaced 8-bit grayscale
  PNG. Consider 16-bit support if precision requires it. Collision queries
  and smooth LINETO displacement remain open. No version or npm change.
  Changes are local to library and playground. Preserve unrelated untracked
  surface-displacement and transform-preparation spikes.

### CPU displacement on existing surfaces — 2026-12-30

- SPEC-1390 is verified. The optional heightMaps record activates CPU
  displacement on explicit VERTEX triples and BALL. The owner deferred
  GRID. No new MDG syntax, renderer changes or release. Supplying no
  heightMaps preserves the original metadata behavior.
- All six new requirements passed independent review. npm run check
  passed (1,523 passed, 21 skipped). scripts/displacement-browser.mjs
  compared flat and displaced renders and checked headless positions for
  both drawables on WebGPU and WebGL2 with NVIDIA and SwiftShader. ESM
  and UMD matched for README geometry and GLB exports.
- Use winding for triangle displacement and radial refinement for BALL.
  Keep shared positions separate from face-specific weights. Enforce
  200,000 displaced faces per build. Separate charts may split, and high
  relief may fold. Scene asset loading and collision queries remain open.
  Consider testing smooth LINETO charts next before extending support.
- Local library changes only. Preserve unrelated untracked
  surface-displacement and transform-preparation spikes.

### WebGPU studio per-triangle materials — 2026-12-30

- SPEC-1380 is verified. Eligible studio parts use original Uint32 triangle
  IDs and a Float32 material table in the vertex shader. Preserve the
  expanded pipeline for small or sparse parts without savings, limited
  devices, failed optional pipeline setup and user surface hooks. Legacy
  studio geometry retains its five vertex streams.
- Independent reviews and npm run check passed (1,514 passed, 21 skipped).
  scripts/triangle-materials-browser.mjs matched 12 captures per device on
  NVIDIA and SwiftShader. Native shadow, effect, hook and HDR checks passed.
  The production renderer allocated 7,814,016 geometry bytes for Foundry
  and 17,618,240 for the Dustline grid, saving 41.7% in each case.
- No API or package version change. HDR and image-only mapped raster still
  use expanded material vertices. Evaluate that profile separately before
  changing SPEC-0650. The historical benchmark predates the shared row
  writer, so measure again before using its CPU numbers for new comparisons.
  Preserve unrelated untracked surface-displacement and transform-preparation
  spikes.

### WebGPU material layout experiment — 2026-12-30

- Verified WGM-S001–003 in spikes/webgpu-materials. Compared the existing
  112 B mapped layout with two packed 64 B layouts and per-triangle
  indexing on Foundry and a studio-shaded Dustline grid. Production
  code and the demo are unchanged.
- Both vertex-stage alternatives matched all nine poses on two NVIDIA
  runs and one SwiftShader run. Fragment lookup changed up to twelve
  pixels per frame by one channel level. Triangle lookup saved 41.7%
  of geometry bytes on both workloads and packed fastest. Frame-time
  rankings varied. See README.md and results.json for details.
- Both CPU tests and independent reviews passed. npm run check passed
  with 1,509 tests and 21 skips. No new library requirements or release.
- Next candidate is per-triangle vertex lookup for the studio path.
  Resolve binding and storage limits, sparse tables and fallback policy
  before amending production specs. Check textured, multipart and HDR
  integration separately. Preserve unrelated untracked surface-displacement
  and transform-preparation spikes.

### Dustline camera migration — 2026-12-30

- CAR-S006 in spikes/vehicle-motion is verified. Dustline batches its
  look-at camera and live pose with resize and lens changes when needed.
  The HUD uses view.project and a forward distance cutoff in metres.
  The custom WebGL2 backend uses the Modeler frame for the terrain, sky,
  vehicle and particles. Keep projection at or below 179° on collapsed panes.
- Independent reviews and npm run check passed (1,509 passed, 21 skipped).
  All six CPU tests and the native NVIDIA Chrome desktop and touch test
  passed. The original projection agreed within 0.0014 CSS px across
  11,720 sampled points. Rebuilding after the library check reproduced
  the browser-tested ../outputs/dustline.html byte for byte.
- Source changes are local to the spike and handover. The standalone
  demo and refreshed PNG live outside the library checkout. No release
  or open camera decisions. For future changes rebuild the library before
  the spike and follow its README. Preserve the unrelated untracked
  surface-displacement and transform-preparation spikes.

### Perspective projection — 2026-12-30

- SPEC-1370 adds setProjection and ProjectionOptions on both views.
  Patch fov in vertical degrees and near/far in world units after compiling.
  Omitted fields retain their current behavior. A successful compile and
  resetCamera clear projection overrides. clearCamera preserves them.
- Independent reviews passed. npm run check passed (1,509 passed, 21 skipped)
  and both traceability audits passed. Verified native WebGL2 and WebGPU
  clipping in scripts/interactive-browser.mjs and a separate path-traced
  PNG test. Packaged UMD and TypeScript consumer checks passed.
- Dustline still uses its own renderer. For a future migration use near
  0.17/2.0003 and far 0.17/0.0003 with fov in degrees derived from
  2*atan(max(0.48,0.44/aspect)). A comparison across 600 desktop and
  phone camera poses matched the existing formula within 0.0014 CSS pixels.
  Keep the HUD's camera-space depth distinct from normalized window depth.
- No outstanding lens decisions or package release. Preserve the unrelated
  surface-displacement and transform-preparation spikes.

### Programmatic camera — 2026-12-30

- SPEC-1360 and SPEC-0100 add setCamera, clearCamera and getCameraPose
  on both view factories. Use a world position with target and optional
  up, or with an XYZW orientation (+Z forward, +Y up). The package root
  exports CameraInput and CameraPose. See the JavaScript camera section
  in README.md for a batched chase camera.
- The absolute override persists across compile and suspends orbit, pan
  and zoom. Clear restores the current underlying pose and saved offsets.
  Reset also clears offsets and FOV. getCamera still reports controls and
  lens. All main frame paths, queries and PNG use the same camera.
- Independent reviews passed. npm run check (1,504 passed, 21 skipped)
  and workspace traceability passed. Native Chrome verified synchronous
  and async WebGL2 and WebGPU raster via scripts/interactive-browser.mjs.
  Separate smoke checks verified path-traced PNG, TypeScript consumers,
  2,048 look-at round trips and 700 batched Dustline updates with a single
  mesh upload. The demo itself still owns its custom camera and renderer.
- No package release, shader ABI or MDG changes. No open API decisions.
  Consider the projection settings separately before migrating Dustline.
  Preserve the two unrelated untracked spikes.

### Dustline roadside reflectors — 2026-12-30

- CAR-S005 fixes z-fighting in the vehicle spike. The shaft and reflector
  share an edge at 0.56 m, with both pieces 0.16 m wide. Keep them adjacent
  when changing the markers. No renderer or library changes.
- Independent reviews passed. All five CPU checks passed, including the
  Float32 seam check for 150 posts. Native Chrome passed and 25 comparison
  views on NVIDIA WebGL2 confirmed the improvement on the finish approach.
  npm run check passed (1,497 passed, 21 skipped).
- Rebuild with `node spikes/vehicle-motion/build.mjs` after the library
  build. The local demo and comparison captures are in `../outputs`.
  No further post changes pending. The two unrelated untracked spikes
  remain untouched.

### World-space rigid motion — 2026-12-30

- SPEC-0580 ANIM-R092 supersedes absolute-only position admission in
  SPEC-0560 and SPEC-0820. At compile time, take the tighter of the
  absolute and per-component error bounds for each rigid group or
  independent leaf. Keep topology, double roundoff, sweep conditioning,
  scale and capacity guards. No API, palette, render loop or package change.
- Dustline now uses metres for the host, MDG poses, anchors and WebGL2.
  Rectangular profiles use outward corner normals for stable wall winding.
  Rebuild with `node spikes/vehicle-motion/build.mjs` after the library
  build. The local demo is `../outputs/dustline.html`.
- Independent specification and conformance reviews passed. npm run check
  passed (1,497 passed, 21 skipped) and workspace traceability passed.
  Five ANIM-R092 cases cover full-range live poses in both modes, timed
  groups and leaves, cancellation, exports and the absolute boundary.
  The four CPU checks and native NVIDIA Chrome test passed. The full
  vehicle retained one upload and six poses agreed with static builds to
  within 0.031 mm per coordinate. An additional compact triangle check
  covered 2,000 rotations with one axis near zero and long travel on others.
- Float32 resolution still limits detail far from zero. The full car uses
  relaxed face checks. Strict checks still reject some thin trim at the
  declared range. Investigate tighter face error bounds if strict support
  for those details becomes a goal. No unresolved API decisions.
  Changes are local to the library checkout. Keep the two unrelated,
  untracked surface-displacement and transform-preparation spikes intact.

### Dustline vehicle motion experiment — 2026-12-30

- `spikes/vehicle-motion` is an isolated SPA using the existing SPEC-1060
  API. Build with `node spikes/vehicle-motion/build.mjs` after the library
  build. The standalone file is `../outputs/dustline.html`.
- Four wheel contacts sample the rendered height grid at 120 Hz. The
  simulator feeds a live quaternion and scalar pose patch to one retained
  MDG vehicle. The host WebGL2 backend renders the car and landscape.
  Use the 0.01 root scale for the course extent and convert anchor positions
  and GPU positions back to metres. Metre-sized bounds fail strict retention.
- Four CPU checks and native Chrome passed. A straight launch gave 1.98 s
  of continuous flight, a driven lap hit all 14 gates and the anchor matched
  through landing with one upload. A separate offline Chromium check loaded
  only the local file. Independent spec and conformance reviews passed.
  npm run check passed (1,492 passed, 21 skipped). The rebuilt HTML
  matched the tested standalone file byte for byte.
- No production API or package changes. Scenery is passable and grip is
  approximate. No open binding decisions. Evaluate camera occlusion and
  obstacle collisions before considering a gallery or showcase version.
  Leave the two previously untracked spikes alone.

### Live quaternion poses — 2026-12-30

- SPEC-1060 adds programmatic rigid rotations. Declare
  `param live quaternion Orientation`, apply `q $Orientation` in local
  source order and use `setLiveParams` with an XYZW array. The default is
  identity. No scalar conversion, Euler decomposition or new UI controls.
- Live values now include readonly four-number tuples. Narrow unknown
  values before numeric operations. Host inputs are validated, copied and
  normalized. Invalid mixed patches leave the old pose in place. Keep
  scene manifest module overrides and preset literals scalar.
- Independent reviews, npm run check (1,492 passed, 21 skipped), workspace
  traceability, a TypeScript consumer check and the two relevant playground
  Chromium tests passed. Built ESM and UMD each kept one geometry upload
  across 1,000 updates with matching anchor positions and GLB round trips.
- Companion playground changes preserve hidden rotations during scalar
  edits. Plugin guidance and viewer changes share files with uncommitted
  owner work. Leave the plugin index and the two untracked library spikes
  alone. No version bump or publication.
- No open decisions on the binding. A possible next experiment is to
  feed a vehicle simulation's position and orientation into one live patch
  and compare grounded, airborne and landing poses against its anchors.

### Prepared animation replay — 2026-12-30

- SPEC-0160 ANIM-R087–089 move retained program traversal and ownership
  decisions to plan construction. Each sample has private working frames.
  Preserve the extra orientation normalization at each reuse. A parent
  referenced by any output cannot be handed to its child.
- Against 1e25ce7, 384 live vehicle poses and 96 Kustvind seeks matched
  exactly in forward and reverse order. Ten paired Node rounds after two
  warm-ups reduced median paired CPU sample time by 40.0% and 3.5%
  respectively. These measurements exclude rendering and plan construction.
- Independent reviews and npm run check passed (1,487 passed, 21 skipped).
  Built ESM and UMD matched previous anchors and GLB exports over six
  batched vehicle updates with one geometry upload on a test backend.
- No changes to the public API, serialized IR, shaders or package version.
  The two local spikes remain untracked. The earlier transform experiment
  uses private source hooks tied to 1e25ce7. No open replay decisions.
- A possible next task is to specify direct live quaternion input for
  physics-driven poses. Keep operation order intact when preparing rotations.
  Regrouping rotations in the earlier experiment changed triangle winding.

### CPU displacement metadata — 2026-12-30

- SPEC-1350 adds scoped displacement fields to MATERIAL and exposes the
  optional descriptor through CPU geometry snapshots. The README includes
  a complete example. No height assets are read or vertices displaced.
- MAT-R023–027 have library tests. Both independent reviews and npm run check
  passed (1,482 passed, 21 skipped). Built ESM and UMD returned identical
  settings, with the original BALL streams and a matching GLB.
- GPU field layouts stay unchanged. Distinct descriptors can increase
  material ID counts. Keep texture and height resources independent.
- Next work would specify CPU height resources and geometry preparation.
  Track topology before expansion. Inward relief can fold triangles even
  with additional subdivision. Automatic repair remains deferred.
- Local library changes only. The separate surface-displacement spike is
  untracked. No publication or version bump. No open metadata decisions.

### Sunshift — 2026-12-29

- Built First Light, the first playable Sunshift timing puzzle (SPEC-1340,
  RND-R247–249). The editable scene, game, controls, previews and tagged
  tests live in modeler-playground. The library runtime is unchanged.
- The game uses an eight-second cycle with catches at two and six seconds.
  Modeler samples eight pendulum phase offsets and applies the selected
  rotation to the retained joint. The host checks real socket distances at
  both beats. Rebuilding geometry on every dial change took about a second.
- Both npm run check suites passed (library 1,477 passed, 21 skipped,
  playground 275 passed, 17 skipped plus three tracer tests). All 166 gallery
  samples compiled. Both independent reviews and workspace traceability passed.
  Chromium verified all controls, mobile play, inspection, rewind, victory,
  cached navigation, startup error handling and editor navigation. All 64
  timing pairs are covered, with one winning pair. Pages passed both mounts
  with 166 manifests and 577 built URLs each. The standalone HTML
  export in the parent outputs folder also passed offline play and MDG download.
- Local changes only. No release, publication or open spec questions.
  Next decision is whether to expand beyond First Light after playtesting.
  If the local editor reports outdated optimized dependencies, start Vite
  with --force to refresh the dependency cache.

### Showcase header — 2026-12-29

- RND-R214 covers the docs cube in showcase amber, the modelerjs.org
  wordmark link and a moving underline for the current experience. The
  separate Playground link still opens the editor at the current mount.
  The implementation and browser checks live in modeler-playground.
- The library check passed (1,477 passed, 21 skipped), as did workspace
  traceability and independent reviews. Chromium verified the header at
  both mounts with reduced motion, resizing, scrolling and link activation.
- Playground build, test typecheck, traceability, all nine showcase tests,
  all 165 gallery entries and the tracer adapter passed. Overlapping checks
  hit timeouts on GOV-R010 and RND-R139. Both passed on reruns with original
  limits. Keep gallery checks separate from other expensive work.
- Local changes only. The next playground build includes the header. No
  library runtime change, release or open design questions.

### @longknot/modeler 0.5.0 — 2026-12-29

- Synchronized the manifest, both root lockfile versions and runtime VERSION.
  Independent reviews, npm run check (1,477 passed, 21 skipped),
  npm run traceability:workspace and npm run test:package passed.
- All five installed ESM imports, both strict TypeScript modes and both
  UMD filenames passed. The archive matches the clean release rehearsal.
  SHA256 `aae1dd9a26489b5c689938d06749250913fb1a3edc2ff1c0bafcbfb01bf2f994`.
- Check npm for 0.5.0 and compare registry integrity against the verified
  archive before considering any retry. Publication is separate from this
  local commit. No git push or tag. Preserve the untracked spikes.
- Both new sites serve HTTPS. The owner is arranging redirects for
  modeler.longknot.com through Redirect.pizza.

### Public documentation and playground links — 2026-12-29

- Updated RND-R151 and API-R034 for the owner’s domain migration. The
  Documentation menu and npm homepage use https://docs.modelerjs.org/.
  The playground and standalone UMD documentation use
  https://playground.modelerjs.org/. No engine or API behavior changed.
- Independent specification and conformance reviews passed. Library
  npm run check passed (1,477 tests passed, 21 skipped). Combined workspace
  traceability and playground npm run check passed. The playground Pages
  browser suite verified 165 manifests and 574 URLs at both / and
  /modeler-playground/. Keep MODELER_BROWSER=swiftshader scoped to the browser
  checks because session tests exercise the default launcher.
- Check custom domains, HTTPS and redirects before releasing the links.
  Keep the old playground hostname on a separate redirect service to preserve
  bookmarks. See ../notes/modelerjs-web-strategy.md for the redirect checks.
  No npm release, remote settings change or push by the agent.
- Preserve the existing untracked library spikes and the separate working
  changes in sibling repositories.

### Prismwake first playable — 2026-12-29

- Completed the owner-requested new game, Prismwake. SPEC-1330 is Verified;
  RND-R244–246 are playground-owned. Independent spec and conformance reviews
  passed; approval preceded code. No library runtime/API changes or deployment.
- Play at http://localhost:5174/showcase/prismwake/. Six authored MDG room
  presets contain 1,2,2,3,3,4 mirrors. Each starts unsolved and has an exhaustively
  verified solution. Rotate by 45 degrees with buttons or left/right, select
  with 1–4, Z undo, R reset. Next is explicit after a win; room six offers replay.
- World anchors supply emitter direction, mirror normals/positions, receiver
  and bounds. Deterministic horizontal intersections choose nearest hits;
  double-sided reflection caps loops at 64 bounces. Boundary and sub-epsilon
  cases return finite paths. State snapshots support undo even after a win.
- The original brass-and-porcelain observatory renders through Modeler with
  live mirror poses and contact shading. Projected beam, optical feedback and
  mirror buttons share the same world data. Phone layout, visible startup
  errors/navigation, editable scene/gallery entry and local previews are present.
  There is no timer, audio, saved progress, prism/color mechanic or physics engine.
- Verification: npm run check passed in both repositories: library 1477 passed/
  21 skipped; playground 267 passed/17 skipped. Four isolated tagged cases and
  live six-room solvability acceptance pass. Workspace traceability/spec lint
  pass. Logs: /tmp/prismwake-library-check.log,
  /tmp/prismwake-playground-final.log, /tmp/prismwake-focused-final.log and
  /tmp/prismwake-traceability.log.
- Chromium 148 SwiftShader played every room through actual mirror buttons,
  verified keyboard, undo/reset, replay, modified/editable key exclusions,
  phone play and malformed-anchor failure/navigation. Log:
  /tmp/prismwake-browser-final.log. Screenshots: /tmp/prismwake-desktop.png
  and /tmp/prismwake-phone.png. The phone view was subsequently enlarged with
  a 78-degree FOV and verified through production smoke.
- Production Pages smoke passed / and /modeler-playground/, covering 165
  manifests and 574 built URLs each, all seven showcases and Prismwake controls.
  Log: /tmp/prismwake-pages.log. Include dist/lib UMD and map when reproducing
  these checks, as documented in the Pages workflow; ordinary Vite build clears
  that copied directory. Gallery generation/provenance and preview assets are
  committed with the source. Local task commits record both repos; no push.
- No remaining work for the agreed first playable. Future prisms, colored beams,
  more rooms, audio or saved progress require separate scope/spec decisions.
  Unrelated untracked library spikes, legacy Pascal and parent control-plane
  files remain untouched. Existing showcases retain their behavior.

### Halcyon anchor refactoring — 2026-12-29

- Completed the owner-authorized next showcase refactoring, Halcyon.
  SPEC-1100 RND-R243 is Verified and playground-owned. ADR-0009 self-approval
  preceded code; independent spec and conformance reviews passed without
  blockers. No library runtime or public API changes.
- Halcyon reads four-corner collision footprints attached to prop wrappers,
  walk/map bounds and priority area regions from named MDG anchors. World
  coordinates divide by .24. Removed the host collision JSON. Movement,
  HUD/minimap, mask rasterization and shader mask UVs share one detached
  compile-default snapshot; presets and controls remain unchanged.
- The auxiliary mask is a renderer constructor input. Startup compiles the
  identical source/images in a temporary view with an explicitly unavailable
  backend, reads metadata and disposes it in finally before renderer creation.
  Missing/duplicate/nonfinite/degenerate placements fail before controls attach.
- Evidence: both npm run check suites passed: library 1477 passed/21 skipped;
  playground 261 passed/17 skipped. Three new isolated tagged tests and live
  scene acceptance pass. Workspace traceability and final spec lint pass.
  Logs: /tmp/halcyon-library-check.log, /tmp/halcyon-playground-check.log,
  /tmp/halcyon-focused-final.log and /tmp/halcyon-traceability.log.
- Chromium 148 SwiftShader passed Promenade, Observatory and Transit launch,
  movement/reset and all four HUD region labels. Missing walk metadata showed
  visible startup error and editor navigation. Log: /tmp/halcyon-browser.log.
- Geometry positions/normals/colors/weights/bones/material IDs and STL are
  byte-identical to the previous source. All 31 collision rectangles match
  within 1.7763568394002505e-15 metres. Log: /tmp/halcyon-parity.log.
- Gallery generation refreshed source provenance, thumbnail and manifest.
  Thumbnail bytes changed on rerender; geometry parity was independently
  checked before accepting the generated artifacts. README documents anchors.
- No remaining work for Halcyon. Yggdrasil remains the next suggested candidate;
  its traversal/tour trail is still reconstructed in TypeScript. It was not
  changed in this task. Local task commits record verified changes in both
  repositories; no push or history rewrite. Unrelated untracked library spikes,
  legacy Pascal code and parent control-plane files remain untouched.

### Foundry anchor refactoring — 2026-12-29

- Completed the owner-requested Foundry anchor refactoring. SPEC-1290 RND-R242
  is Verified and playground-owned. Independent spec and conformance reviews
  passed; approval preceded code. No library runtime API changes.
- Foundry snapshots named arena/exit bounds, cores, player/sentinel spawns and
  menu positions at compile defaults. World positions divide by .27. Each
  obstacle prop authors four repeated corner labels; transformed horizontal
  AABBs drive collision, shot occlusion, routing and radar. The duplicated
  host map JSON is removed. Objectives and HUD use resolved placements.
- Renderer replacement validates the new snapshot before publishing it with
  its renderer; reflection toggles preserve the simulation and paused state.
  Combat, timings, progression and existing audio assets remain unchanged.
- Evidence: both npm run check suites passed (library 1477 passed/21 skipped;
  playground 257 passed/17 skipped). Four tagged isolated cases plus live
  scene acceptance pass; the additional 45-degree obstacle assertion passed
  in the final focused rerun. Workspace traceability and final spec lint pass.
  Logs: /tmp/foundry-library-check.log, /tmp/foundry-playground-check.log,
  /tmp/foundry-focused-final.log and /tmp/foundry-traceability.log.
- Chromium 148 SwiftShader checks passed Standard/Reflective launch, anchored
  session/menu spawns, all core activations, exit and exact paused simulation
  preservation across reflection toggles. These host-state checks used a
  temporary browser instrumentation hook with pointer lock disabled. Missing
  core metadata showed visible failure/navigation and kept play disabled.
  Logs: /tmp/foundry-browser-verified.log and /tmp/foundry-errors.log.
- Gallery regeneration produced identical image bytes; only source provenance
  changed. README documents placement authoring. Local task commits record
  verified playground and spec/handover changes; no push or history rewrite.
- No remaining work for Foundry. Owner also asked which other showcases would
  benefit. Inspected candidates: Halcyon duplicates collision JSON, bounds and
  zone labels; Yggdrasil rebuilds bridge/stair trail geometry in TypeScript;
  Vingslag extracts LOOK tracks for focus; Vesper uses the shared player and
  has less placement duplication. Recommended Halcyon, then Yggdrasil. No
  refactoring of these other demos is authorized by that question.
- Unrelated untracked library spikes are preserved. Legacy modeler and parent
  loop control-plane files remain untouched.

### Lilytide anchor refactoring — 2026-12-29

- Completed the owner-requested anchor-based game refactoring. SPEC-1290
  RND-R241 is Verified and playground-owned. Independent spec and conformance
  reviews passed; approval preceded implementation.
- The playground resolves lagoon lilies, gates, castle and bounds plus cavern
  entrance/pearl positions from named MDG anchors via getAnchors. It snapshots
  compile defaults before live animation and rejects missing, duplicate,
  nonfinite or unordered placements. Game coordinates are [-10*world.x,
  10*world.z]. JSON retains collision grids, cell size and area names.
- Quests, map charts, tap navigation and effects share resolved placements.
  Lagoon placement data loads before cavern starts; area transitions refresh
  targets before play. Existing progression and pickup radii are preserved.
- Evidence: both npm run check suites passed; library 1477 passed/21 skipped.
  Four isolated tagged regressions plus live gallery anchor acceptance pass.
  Workspace traceability and spec lint pass. Logs are
  /tmp/lilytide-library-check.log and /tmp/lilytide-playground-final.log.
- Chromium 148 SwiftShader passed all three launch areas, zero initial pickups,
  cavern surface/return, charts and visible missing-anchor failure/navigation.
  Gallery preview regeneration produced identical image bytes; only source
  provenance changed. README describes the anchor contract.
- No remaining work for this request. Collision grids and water shader artwork
  remain separately authored; anchors are placement metadata, not collision.
  No engine API, publication or deployment changes. Unrelated untracked library
  spikes remain untouched. Local task commits record the verified changes in
  the library and playground repositories; no push or history rewrite.

### Named MDG invocations and spatial anchors — 2026-12-29

- SPEC-1320 verified. Attach ["label"] to spatial invocations or use
  ANCHOR["label"] for standalone poses. ModelerView.getAnchor and
  getAnchors expose detached world poses in evaluation order. Retained
  poses use frame programs without additional bones or geometry uploads.
- Six new requirements have 11 tagged tests. Independent spec and
  conformance reviews passed after preserving capped sweep adjacency
  and live camera recognition. npm run check passed with 1,477 tests
  passed and 21 skipped. The README house example returned all four
  expected poses from dist/modeler.js in Chromium 148 SwiftShader.
- Occurrence indices are local to the current evaluation. No persistent
  IDs, hierarchy or collision semantics. Next consider an interactive
  example projecting named placements into a game overlay. No publication,
  version change or edits to sibling repositories. Unrelated untracked
  spike directories remain local.

### Automatic WebGL2 material batching — 2026-12-29

- SPEC-1310 verified. Eligible studio parts with at least 64 runs and
  2–16 explicit untextured materials use a packed Uint16 bone/slot pair.
  Culling and public geometry remain unchanged. The lazy optional program
  falls back to ordinary draws on creation failure.
- Five new tagged tests cover RND-R237–240. Independent spec and
  conformance reviews passed. npm run check passed with 1,466 tests
  passed and 21 skipped. Surface and effects browser checks passed on
  native Chrome. Native and SwiftShader passed scripts/palette-browser.mjs
  and all 12 Foundry comparisons each. See spikes/game-materials/README.md.
- Median reflected CPU submission fell from 2.9 to 1.4 ms on GTX 1050 Ti
  at 720p. Both paths sustained about 60 fps. Next evaluate the conservative
  64-run threshold on mobile or integrated graphics. No new public option,
  version change or release. Unrelated untracked spikes remain local.

### Foundry vertex layout benchmark — 2026-12-29

- Added [layout trials](spikes/game-materials/layouts.md) to the WebGL2
  palette spike. Run benchmark.mjs with LAYOUTS=1. The native GTX 1050 Ti
  and SwiftShader matched reference RGBA and triangle order for all three
  layouts at all six poses with reflection off and on. Both browsers
  passed check.mjs including full-width index and offset checks.
- npm run check passed with 1,461 tests passed and 21 skipped.
- No consistent frame time winner. The hybrid Uint16 pair saved one
  attribute and buffer with 0.9 ms median native packing versus 0.7 ms
  for a separate byte and 6.4 ms for interleaving. The pair is attractive
  when vertex attributes are scarce. Avoid full interleaving for now.
- Research only. Packed variants require eligible single-part geometry.
  Next evaluate integrated or mobile hardware and low-draw scenes before
  proposing library behavior. No release or production changes.
  Unrelated untracked spike directories remain local.

### WebGL2 material palette experiment — 2026-12-28

- [Foundry at game resolution](spikes/game-materials/palette.md) compares
  a dedicated unsigned byte per vertex and a vertex uniform table with
  the current renderer. Adjacent draws join separately after each pass
  culls. Research only, with no production, API, package or game changes.
- On NVIDIA at 1280 × 720, the 16-slot variant cut median reflected
  submissions from 1,477.5 to 80.5 draws and from 3.5 to 1.6 ms CPU.
  Both sustained about 60 fps. A 64-slot variant performed similarly.
  Software at 832 × 468 showed lower median CPU time but noisy throughput.
- Native and SwiftShader passed benchmark.mjs and check.mjs. The six
  poses with reflection off and on matched local RGBA bytes and ordered
  triangles per pass. The separate checks cover captures, switching
  materials, missing and excessive IDs, texture and surface hook fallback.
- npm run check passed with 1,461 tests passed and 21 skipped.
- Next test an integrated or mobile GPU and scenes with few draws before
  proposing automatic eligibility. A library spec would also need to
  address multipart retention, recovery and allocation failures.
  Unrelated untracked spike directories remain local.

### Game rendering, camera queries and shader inputs — 2026-12-28

- SPEC-1300 verified. Views now expose project, screenRay,
  unprojectToPlane and setUniforms. Supply uniforms at creation and call
  app_NAME() in surface and post hooks. Both raster backends pass the
  same values via ordinary frame snapshots. See README for examples.
- npm run check passed (1,461 tests passed, 21 skipped). Independent
  spec and conformance reviews passed. All seven IDs covered. Native
  NVIDIA and SwiftShader passed scripts/interactive-browser.mjs. Native
  surface-browser and effects-browser passed. Stopped the extra software
  surface run after nearly six minutes. Local built UMD smoke passed.
- Compared 726 projections to host formulas from Bellwick, Foundry and
  Lilytide. Maximum error below 0.00007 CSS pixels. Six native WebGL2
  Lilytide readbacks matched byte for byte with the two light carriers
  replaced in memory by uniform accessors. No game assets changed.
- [Foundry benchmark](spikes/game-materials/README.md) shows that sorting
  changes pixels. A vertex palette and post-cull merging preserved sampled
  RGB and triangle counts while reducing reflected draws from 1,477.5 to
  80.5 median. Readback times varied. Research only. Next evaluate game
  resolution without synchronized readback and a dedicated attribute.
- No release, version change, playground migration or new dependency.
  Unrelated untracked spikes remain local. Decide whether to pursue a
  renderer spec after broader device and material tests.

### Native solid classification experiment — 2026-12-28

- Investigated sharing parity across connected fragments in
  [spikes/solid-regions](spikes/solid-regions/README.md) against 14ddb90.
  Research only. No library, API, specification or package changes.
- The region audit and two streaming comparisons matched all 400 native
  operations each, including 49 rejections. Flange full parity calls fell
  from 6,532 to 1,182 with diagonal links, or 1,588 with streaming.
  npm run check passed with 1,452 passing, 21 skipped and no traceability
  changes. Preserve unrelated untracked spike directories.
- Keep the 64-obstacle test in ambiguity.mjs. Unconditional sharing loses
  GEO-E010 on a valid input. Guarded streaming preserves that case but
  still checks the ray index. SPEC-1250 GEO-R120 requires the diagnostic.
- Ten rounds per variant gave median Flange reductions of 12.6% for
  stars and 4.3% for guarded streaming. All 150 timed GLBs matched.
  Keep the production kernel unchanged. If continuing, compare cached
  first-ray edge equations alone under the existing diagnostic contract.
  No decision to relax that contract or to promote a variant.

### Browser package entry — 2026-12-28

- SPEC-0810 now ships dist/modeler.js for classic scripts and points
  jsdelivr and unpkg to it. Keep dist/modeler.umd.js for existing plugin
  links and dist/modeler.umd.cjs plus its map for Pages. No ESM changes.
- Independent review, npm run check (1,452 passed, 21 skipped), workspace
  traceability and npm run test:package passed. Both installed .js files
  rendered 63 colored pixels in isolated software Chromium pages. All
  three names match byte for byte. The docs example also ran offline.
- The local 0.4.0 test artifact is in ../outputs/browser-entry/ and has
  SHA256 95589c576038a6d80e347057ad8434ab32be209c03f9c8d039425f63f9feedba.
  The older archive in ../outputs/ remains untouched. No release, version
  bump or CDN change has been deployed. Select a release version and
  verify a fresh tarball before publishing. Retain the old plugin URL
  until the new browser filename is available on the CDN.
- No open API decisions. Preserve unrelated untracked spike directories.

### Gallery category consolidation — 2026-12-28

- Playground 642065b moves Knots and Tendrils from Legacy into Experimental
  under SPEC-0830. The gallery retains all 164 models and original previews.
  Test fixtures remain independent. Old playground query links resolve to
  the new paths. Direct static asset URLs now use samples/experimental/.
- Chromium verified both old links and both cards under Experimental
  (13 entries). Both project checks passed with 1,452 library tests, 247
  playground tests and three tracer checks. Workspace traceability passed.
  Run playground checks separately on busy machines to avoid timing out
  the gallery metadata check.
- Local only. No library runtime changes, outstanding decisions or further
  category changes planned. Preserve the unrelated untracked spike folders.

### Showcase walkthrough and games — 2026-12-28

- Playground bbc563b integrates the existing Yggdrasil walkthrough and adds
  Lilytide and The Last Foundry. Six experiences now link to editable
  scenes. SPEC-1290 covers the game hosts and RND-R232 through RND-R234.
- Lilytide shares its lagoon GLSL fragment between the WebGL2 game and
  editor. The game adds one inherited material at startup to enable the
  surface hook. The editor uses standalone GLSL or WGSL with procedural
  water. Keep map positions and shader constants in sync.
- Both project checks passed (1,452 library tests, 247 playground tests
  and three tracer checks). Workspace traceability passed. Chromium
  with SwiftShader verified both static mounts, all six experiences,
  164 manifests and 571 built URLs per mount. Run software browser
  checks separately from the gallery suite to avoid CPU contention.
- Local commits only. No library runtime changes or open decisions.
  Physical GPU and touch-device checks remain optional before release.
  Leave unrelated untracked spike directories alone.

### Mandala gallery cleanup — 2026-12-28

- Playground 8196ba8 retains The Rose Engine unchanged as the sole
  Mandala entry under SPEC-0830. Removed ten other cards and retired
  sample assets, including three extra Astral Relief variants.
- Verified the filter and deep link in Chromium. Playground check
  passed (236 passed, 17 skipped and three tracer checks passed).
  Workspace traceability passed. No library behavior changed.
- Local only. Keep the pending Yggdrasil, tree-walk and spike work
  separate. No further gallery cleanup scheduled.

### Boolean gallery examples — 2026-12-28

- Playground 51954ed updates The Shadow Sculptor to eight steps per
  BEZIERTO segment and refreshes the gallery assets. The isolated
  solid-shadows.mdg fixture still uses the original polygons. Chromium
  WebGL2 checks with both kernels confirmed the heart, intermediate
  view and spade at 0, 4 and 8 seconds and an identical return at 16.
  Both check suites and workspace traceability passed on rerun.
- Playground 83d7d58 adds Boolean Basics, Machined Flange, Pipe
  Junction and The Shadow Sculptor under SPEC-0830. No engine changes.
  Camera splines have matching start and end poses. A cyclic camera
  with a target failed the retention check, so these use ordinary splines.
- Verified both solid kernels and the four cards in Chromium WebGL2
  with SwiftShader. The heart becomes a spade at eight seconds.
  Both check suites passed (library 1,452 passed, 21 skipped,
  playground 246 passed, 17 skipped and three tracer checks passed).
  Workspace traceability passed and now includes GEO-R138.
- Local only. Keep the existing tree-walk, gallery and spike edits
  separate. Further examples such as a Steinmetz solid are optional.

### Solid wall shading — 2026-12-28

- Independent reviews and npm run check passed (1,452 passed,
  21 skipped), including four new GEO-R138 tests.
- GEO-R138 checks each placed shading normal against both face
  directions in the successful Float32 audit. Native uses 1e-12.
  Decoded Manifold uses 2^-20 because WASM has already rounded its
  positions and properties. Neither threshold affects topology.
- Compared both kernels with the previous build. The flange lost all
  352 native and one Manifold axial wall artifacts. The explicit radial
  variant matched byte for byte. All other attribute streams matched
  on the flange, pipe and shadow fixtures. Chromium WebGL2 comparison
  is in ../outputs/flange-normals/engine-fix.png.
- The fallback gives faceted walls. Use radial VERTEX normals for
  smooth shading. Consider a separate sample update if desired.
  The tolerances cannot bound arbitrary ill-conditioned fragments.
- Local library work only. Keep the existing workspace traceability,
  playground edits and untracked spikes separate. No release or push.

### Playground solid kernels — 2026-12-28

- Integrated SPEC-1270 in the playground under SPEC-1280. Preview →
  Solids offers Native by default and Manifold via ?solidKernel=manifold.
  The playground serves pinned 3.4.1 assets from the sibling library
  installation. Publish library changes first or pin a compatible revision.
- Both npm run check suites passed (library 1,448 passed and 21 skipped,
  playground 242 passed and 17 skipped plus 3 tracer checks). Nine selected
  native Chrome tests and both Pages mounts passed. The first software
  Pages run was interrupted. The Vite dev server compiled the flange.
- Changed the library README recess radius to .47 because .5 can trigger
  native GEO-E011. The comparison test checks that error remains visible.
  Evaluate precision and performance before reconsidering the default.
- Local changes only. Leave unrelated gallery, tree-walk, README,
  traceability and untracked spike work intact. No deployment.

### Selectable solidKernel and on-demand compilation — 2026-12-28

- Implemented SPEC-1270 in the library. Default native, explicit manifold
  via a host loadManifold function shared by identity. Both view factories,
  compileAsync and compileGeometryAsync use evaluated demand. Cold sync
  and stale work return API-E008 and API-E009 preserving the prior view.
- Manifold 3.4.1 is a development-only dependency. Checked placement,
  orientation, material mapping, mirroring, empty chains and cleanup are
  covered. Warm local medians improved by 4.0–5.3× on the three fixtures.
  See spikes/manifold-wasm/README.md for the integrated comparison.
- Independent specification and conformance reviews passed. Ten new tests
  cover six library requirements. npm run check (1,448 passed, 21 skipped)
  and packed consumer verification passed.
  Chromium WebGL2 UMD smoke loaded each external asset once for the
  flange, emitted 984 triangles and exported a 53,900 byte GLB.
- Next consider a playground selector, host asset deployment and explicit
  loading diagnostics before reconsidering the default. Approximate
  topology can differ. The prior 400-case sweep used the 3.4.0 spike.
  Actual embedded clients remain untested. No playground change, version
  bump or publication. Existing workspace traceability edit and unrelated
  untracked spikes left untouched.

### On-demand Manifold browser experiment — 2026-12-28

- Tested Manifold as the default in an isolated async compileGeometry
  wrapper. See spikes/manifold-wasm/demand.md. Chromium 148 fetched
  zero optional assets for ordinary or unused solids, shared one load
  across concurrent requests, and recovered from JS and WASM failures.
  Native worked under a WASM-blocking CSP.
- Flange medians 111.7 ms local first use, 402.1 ms simulated 10 Mbps,
  1,417.8 ms at 1.5 Mbps, 36.3 ms resident. Optional gzip 208,099 bytes.
- Next specify a per-build provider and asynchronous preparation before
  proposing a preview default. Resolve approximate semantics, placements,
  materials, browser hosting and embedded restrictions. Do not reuse
  the spike's first-pass replay or assume parity with exact geometry.
- npm run check (1,438 passed, 21 skipped), spike lint and browser
  runner passed. Local spike only. No package or public API changes.
  Existing workspace traceability edit and unrelated spikes untouched.

### Manifold placement sweep — 2026-12-28

- Compared native and Manifold 3.4.0 across 400 operations. See
  spikes/manifold-wasm/placements.md for methodology and reproduction.
  Native emitted 351, WASM passed export checks on 371, both passed 348.
- All 13 shell differences occurred at 1e-8 offsets, overlaps or gaps.
  Eight positive native intermediate volumes became empty. Keep native
  as reference and avoid automatic fallback. Input precision vs kernel
  behavior remains open. Next consider native connected region classification.
- npm run check and spike Biome checks passed. Repeated ball-ball/tiny
  reproduced the same JSON. Local spike only, no dependency changes.
  Existing workspace traceability edit and unrelated spikes untouched.

### Manifold WASM comparison — 2026-12-28

- Compared native solids at ff4a64a with manifold-3d 3.4.0 via an
  isolated compileGeometry adapter. See spikes/manifold-wasm/README.md
  for reproduction and limits. No production or dependency changes.
- Warm MDG compilation medians improved by 23–44× across three scenes.
  Local startup median 51.7 ms. Both emitted meshes passed independent
  boundary checks on each fixture. Exact intermediate guarantees and
  validation costs differ. The native pipe rejected conversion only
  in the separate early-Float32 control. See note on corner normals.
- npm run check passed (1,438 passed, 21 skipped). The npm tarball
  stayed in temporary storage. Browser and embedded loading untested.
- Next consider native connected-region classification. An optional
  preview backend would require broader placement and fidelity checks,
  a specification and an explicit initialization and packaging decision.
- Local library only. Pre-existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Boundary validation and subtree cutoffs — 2026-12-28

- Profiled boundary work outside contact tests (17.13% of instrumented
  flange compilation). Verified SPEC-1250 GEO-R135. Skip nodes whose
  least input face index already reaches the query cutoff.
- Independent reviews and npm run check passed (1,438 passed, 21 skipped).
  All ordered XYZ candidates, 400 placement operations, 280 available
  volume checks and three GLBs matched.
- See spikes/solid-profile/boundary-40c1ceb.md. Use matched loaders
  and exclude runs affected by the reported background process. Index
  replay medians fell 7–11%. Whole-build changes were inconclusive.
- Next consider profiling diagonal projection and interval filtering
  separately. Keep spatial sorting for shuffled inputs.
- Local library only. Pre-existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Adaptive diagonal rejection — 2026-12-28

- Investigated candidate rejection and verified SPEC-1250 GEO-R134
  and revised GEO-R128. Prioritize the last rejection reason within
  one face. Required constraints retain their original checks.
- Independent reviews and npm run check passed (1,437 passed, 21 skipped).
  Ordered subdivisions, 400 operations, 280 available volume checks
  and three GLBs matched. See spikes/solid-acceleration/diagonal-rejection.md.
- Replay medians fell 47.9% for the two largest flange faces and
  23.7% for flange subdivision. Complete flange builds varied widely
  and the median rose 2%. Overall speedup remains uncertain.
- Next consider measuring boundary validation outside pair tests
  before adding more subdivision heuristics.
- Local library only. Pre-existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Face-local turn reuse — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R133. Store all six point
  orders on a turn miss, reusing the existing table. Independent
  review and seven focused tests passed.
- npm run check passed (1,436 passed, 21 skipped). Ordered triangles,
  all 400 placement operations, 280 available volume checks and three
  GLBs matched. See spikes/solid-acceleration/turns.md.
- Subdivision replay medians fell 22–25%. Complete builds varied
  from −1.6% to +2.9%. No consistent overall speedup established.
- Next consider measuring candidate rejection costs on the two
  largest flange faces. They still account for 46.6% of fresh tests.
- Local library only. Pre-existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Solid CPU profile after predicate changes — 2026-12-28

- Profiled 93459a0 across 39 timed builds. Source and GLB hashes,
  triangles and all recorded structural counts matched a863c48.
  See spikes/solid-profile/profile-93459a0.md and the ignored local
  archive of the same name with extension .tgz. No engine changes.
- Plain flange median 1.68 s, validation 34.2% and subdivision 19.5%
  in the separate stage measurements. Sessions differ in load.
  npm run check passed (1,435 passed, 21 skipped).
- Next experiment to consider is reusing turn signs across permutations
  in each subdivision. The flange repeated 42.9% of unordered triples.
  Measure additional table writes before adopting this approach.
- Local library only. Pre-existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Spatial queries and exact plane distances — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R131 and GEO-R132. Scan
  bounds once and omit zero-normal terms while preserving full
  signed integers. Independent review and 14 focused tests passed.
- npm run check passed (1,435 passed, 21 skipped). All 400 placement
  operations, 280 available volume checks and three GLBs matched.
- See spikes/solid-acceleration/predicates.md. Flange replay medians
  fell 32% for queries and 29.5% for distances. Complete builds varied
  with load, including a warmed repeat with little change on flange.
- Next consider refreshing the CPU profile under steadier load before
  committing to additional BVH work. No new cache or public interface.
- Local library only. Existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Conversion-local barycentric factors — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R130. Reuse factors for
  identical source corner triples and local exact vertex references
  within one conversion. Keep all attribute and normal handling per
  occurrence. Ten focused tests and independent review passed.
- npm run check passed (1,433 tests passed, 21 skipped). All 400
  placement operations, 280 available volume checks and three GLBs
  matched. See spikes/solid-acceleration/weights.md for timings.
- Cached conversion medians fell 20–27% on the three cut models.
  An uncut sphere had no clear change. Complete build measurements
  varied with warmup. No fixed whole-build speedup established.
- Next consider profiling spatial queries and exact plane distances.
  No further changes selected. WebGPU stays deferred.
- Local library only. Existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Updated solid CPU profile — 2026-12-28

- Profiled a863c48 across 39 timed builds. No engine or spec changes.
  See spikes/solid-profile/profile-a863c48.md and the ignored local
  profile-a863c48.tgz with nine CPU captures and counter scripts.
- Median elapsed times were 1,912 ms for flange, 702 ms for manifold
  and 143 ms for sculpture. Source and GLB hashes and structural
  counts matched the earlier profile. npm run check passed with
  1,431 tests passed and 21 skipped.
- Boundary validation led the flange at 34.9%. Fragment classification
  took 16.8%, subdivision 15.9% and split planning 1.6%. Sampled time
  in barycentric interpolation was 7.32% inclusive.
- Suggested next experiment is reuse of barycentric weights within
  one conversion. Key on source corners and exact output vertex
  together to preserve seams. Repeat rates of 47–49% do not establish
  a speedup. Test overhead and identical outputs before adopting.
- WebGPU remains deferred. Local measurements only. Existing unrelated
  untracked spikes and workspace traceability edit left untouched.

### Indexed face coordinates — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R129. Cache Cartesian XYZ
  per index within each face build only, after validating normals.
  Exact diagonal projection and corner references remain unchanged.
- npm run check passed (1,431 tests passed, 21 skipped). All 400
  placement operations, 280 available volume checks and three GLBs
  matched. See spikes/solid-acceleration/xyz.md for the replay.
- Flange face construction averaged 134.2 ms before and 56.6 ms
  after. Complete build timings varied. Initial slowdowns on the
  smaller fixtures did not repeat after warmup.
- Next consider a fresh profile before choosing another optimization.
  WebGPU remains deferred. No further changes selected.
- Local library only. Existing workspace traceability edit and
  unrelated untracked spikes left untouched.

### Subdivision rank filters and crossing order — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R127 and GEO-R128. Use the
  stable secondary rank as well as XYZ, test existing lines newest
  first and retain the original graph order and audits. Deferring
  point checks made collinear fans more expensive and was discarded.
- npm run check passed (1,429 tests passed, 21 skipped). Against
  58ed6a3 all 1,279 nontrivial subdivisions, 400 placement operations,
  repair decisions and three fixture GLBs matched. All 280 available
  volume identities held.
- See spikes/solid-acceleration/ranks.md. The two largest faces went
  from 205,396 to 57,907 fresh turns. Flange subdivision averaged
  470.05 ms before and 342.93 ms after. Complete build timing ranges
  overlapped. Replays require local revision 58ed6a3.
- Next consider measuring reuse of exact-to-binary64 coordinates
  at face construction within each indexed boundary. Keep closed
  interval ties, exact diagonal projection and output order.
  No further implementation selected. WebGPU stays deferred.
- Library only. Existing workspace traceability edit and unrelated
  untracked spikes left untouched.

### Exact point ordering and split reuse — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R125 and GEO-R126. Share the
  exact XYZ comparator, stop at the first difference and reuse typed
  canonical cut events. Preserve the three-argument planner for
  independent callers and validate both paths.
- npm run check passed (1,426 tests passed, 21 skipped). All 400
  placement operations and 280 available volume checks matched, as
  did 15,792 flange intersections, four split plans and three GLBs.
  Comparison requires local revision 2ec133e.
- See spikes/solid-acceleration/order.md. On the flange, isolated
  intersection replay took 21% less time and edge split planning
  took 69% less. Whole-build timings varied substantially.
- Suggested next experiment is subdivision on the two flange faces
  with over 100 points. Keep exact turn tests, ordering, and the final
  triangulation audit. WebGPU stays deferred.
- Local library changes only. Leave existing unrelated untracked
  spikes and workspace traceability edit untouched.

### Fresh solid CPU profile — 2026-12-28

- Profiled compileGeometry at 836ed12 after GEO-R124. No implementation
  or spec changes. See spikes/solid-profile/profile-836ed12.md and the
  local ignored profile-836ed12.tgz in the same folder for nine V8
  captures, counters and reports.
- Across 39 timed builds, GLB digests matched within each fixture.
  Plain medians were 2,288 ms for the flange, 728 ms for the manifold
  and 168 ms for the sculpture. npm run check passed (1,423 tests
  passed, 21 skipped).
- Boundary validation took 33.0% on the flange, including 15.7% in
  pair checks and 2.6% in horizontal coplanar pairs. Subdivision took
  19.6% and fragment classification 14.2%.
- Suggested next experiment is to share the early-exit comparator
  from edge-splits.ts with exact.ts. X decided 43,798 of 47,626 flange
  comparisons. Actual savings are unknown. Verify exact ties and
  rejection behavior against the placement sweep. WebGPU stays deferred.
- Local report only. Existing workspace traceability edit and unrelated
  untracked spikes left untouched.

### Triangle-plane endpoint reuse — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R124. Each section computes
  three signed exact values once and reuses them on both incident
  edges. No new cache. Kept edge order, raw crossing weights, tuple
  identity on ties and early exits.
- npm run check passed (1,423 passed, 21 skipped). The --compare-section
  sweep matched 400 operations including 351 outputs and 49 rejections.
  All 280 available volume identities, 79 repair decisions and three
  fixture GLBs matched. The comparison needs local commit 43042cf.
- See spikes/solid-acceleration/sections.md. The flange avoided 71,949
  plane evaluations. Replaying all 15,792 triangle pairs averaged
  269.5 ms before and 230.1 ms after. Whole-build changes were small
  relative to timing variation.
- Next obtain a fresh stage and CPU profile before choosing another
  optimization. Preserve exact interpolation, ordering and diagnostics.
  WebGPU remains postponed.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Plane signs and shared contacts — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R121–123. Shared contacts
  reuse signed plane evaluations for one query face, project coplanar
  exterior tests and use the four existing signs to prove opposite rays.
  Kept the general check for all unresolved pairs.
- npm run check passed (1,421 passed, 21 skipped). The --compare-signs
  sweep matched 400 operations including 351 outputs, 49 rejections and
  79 repair attempts. All 280 available volume identities passed. All
  three GLBs matched. The incident fan retained all 1,068 rejections.
- See spikes/solid-acceleration/signs.md. The flange reused 25,141 signs
  with at most 63 entries in the map. Incident checks averaged 220 ms
  before and 97 ms after. Median flange builds fell from 3.10 to 2.49 s
  with variable load. Comparison requires local commit 6ef2df2.
- Next consider measuring duplicate endpoint evaluations in section()
  in exact.ts. Both edges incident on a triangle vertex currently call
  distance() with the same arguments. Preserve full exact magnitudes
  for interpolation, input order and fallback diagnostics.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched. WebGPU remains postponed.

### Exact projected ray parity — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R120. Fragment classification
  and shell nesting use exact homogeneous projection along the ray.
  Kept the shared patch checks, strict forward test, existing spatial
  queries and deterministic retry sequence. No persistent cache.
- npm run check passed (1,417 passed, 21 skipped). The --compare-parity
  sweep matched all 400 operations, including 351 outputs, 49 rejections
  and 79 repair attempts. All 280 available volume checks passed.
  All three GLBs and all 6,604 captured flange queries matched.
- See spikes/solid-acceleration/parity.md. Isolated parity averaged
  646 ms before and 228 ms after. Median flange compile time dropped
  from 3.06 to 2.57 s over four runs per method with variable host load.
  The replay harness needs commit d126122 in local Git history.
- Next consider profiling repeated plane evaluations in shared-vertex
  validation. The final exact flange boundary still has 22,935 pairs
  in this category. Preserve first diagnostics and exact sign handling.
  WebGPU remains postponed.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Exact subdivision on projected faces — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R119. Used the same cyclic
  projection as GEO-R118, cached directed lines per face and filtered
  strict incidence and crossing tests with exact XYZ ranks. Kept the
  3D diagonal order, 128-point limit, original audits and source data.
- npm run check passed (1,414 passed, 21 skipped). The subdivision
  comparison matched all 400 operations, including 351 outputs and
  49 rejections. All 280 available volume checks passed. Three GLBs
  and all 920 ordered flange subdivisions matched.
- See spikes/solid-acceleration/subdivision.md for timings and replay.
  Fresh flange orientations fell from 998,110 to 378,630. Isolated
  subdivision averaged 3.41 s before and 0.80 s after. Whole-build
  timings varied. The spike needs Git history including 2cb893d.
- Next investigate fragment classification and exact point location.
  In two instrumented flange builds winding took 1.06 and 1.46 s.
  Keep exact shared-patch handling. WebGPU remains postponed.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Exact projected separation for coplanar triangles — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R118. After exact coplanarity
  is established for faces without shared indices, test both sets of
  directed edges with the planar clipping predicates. Only strict
  separation bypasses containment and crossing. No persistent cache,
  GPU code, public API changes or changes to cross-operand intersection.
- npm run check passed (1,411 passed, 21 skipped). The grid test matched
  the original checker on 22,982 pairs. The --compare-coplanar sweep
  matched all 400 operations including 351 outputs and 49 rejections.
  All 280 available volume identities passed. The three GLBs matched.
- See spikes/solid-acceleration/bounds.md for replay and timing caveats.
  The 2,953 exact coplanar flange pairs averaged 755 ms before and 49 ms
  after. Four complete builds per mode averaged 7.04 s and 5.23 s.
  Timings for the other two scenes varied substantially.
- Next profile subdivision, which took 2.53 s across the flange cuts
  in one instrumented build. Keep the CPU implementation and preserve
  exact contact, source and first-error behavior. WebGPU is postponed.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Exact contact validation for adjacent triangles — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R117. Boundary checks now
  prove legal shared-edge and shared-vertex contacts using exact signs
  and use the general checker for all inconclusive pairs. Applied to
  prepared, intermediate, rounded and retried boundaries. Cross-operand
  intersection, spatial bounds, topology checks and APIs are unchanged.
- See spikes/solid-acceleration/bounds.md for replay. Across two runs
  per mode the mean compile time fell from 7.73 to 5.50 seconds for
  the flange, 2.25 to 1.49 for the manifold and 0.345 to 0.237 for
  the sculpture. All three GLBs matched byte for byte.
- npm run check passed (1,407 passed, 21 skipped). The placement
  runner's --compare-contacts mode matched all 400 operations, including
  351 outputs and 49 failures. All 280 available volume checks passed.
  The incident-pair experiment checked 6,972 cases with 1,068 rejections.
- Next investigate exact coplanar checks for pairs without shared
  vertices. The 2,950 horizontal pairs in the final exact flange audit
  consumed about 0.75 seconds of its 1.03 seconds of pair checks.
  Preserve strict endpoint handling and first diagnostics.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Solid triangle bounds and adjacency study — 2026-12-28

- Implemented and verified SPEC-1250 GEO-R116. FaceIndex.pairs refines
  ordered box candidates with six cached exact numerator projections
  rounded once per direction. Applied to cross-operand and all boundary
  triangle scans. Left raw queries, point tests and ray tests unchanged.
- See spikes/solid-acceleration/bounds.md. Mean local flange compilation
  over two runs fell from 9.36 s to 7.60 s. Boundary filtering accounts
  for most of the savings. All three fixture GLBs were byte-identical.
  The UMD grew by 539 bytes. No new dependency or public API.
- npm run check passed (1,403 passed, 21 skipped). The full comparison
  sweep matched on 400 operations, including 351 checked buffers and
  49 rejections. Compare values directly with the placement runner's
  --compare option. Serialized V8 arrays can differ for equal values.
- Next assess exact shared-edge and shared-vertex shortcuts across whole
  builds and invalid inputs. The isolated adjacency spike reduced the
  flange's final exact pair-check time by 56% on precomputed candidates.
  No topology shortcuts in production. Keep contact and orientation
  validation, including rounded conversion and retries.
- Local library work only. Unrelated spikes and the existing workspace
  traceability edit remain untouched.

### Checked Earcut for single-loop caps — 2026-12-28

- Implemented and verified SPEC-0125 GEO-R115 and aligned SPEC-0300.
  Single loops with at least five vertices, strict convexity and uniform
  color and weight use checked Earcut. Other loops and failed candidates
  keep the original first-ear layout. No new dependency or public API.
- See spikes/solid-acceleration/README.md for the comparison at cd1588e.
  Flange mean compilation fell from 13.46 to 8.87 seconds across two
  local runs per layout. Exact finished candidate pairs fell from 90,926
  to 46,285. The output has 2,414 triangles. Triangle order and GLB
  digests can change. Updated the validation spike reference and verified
  its CPU mode against a fully validated build.
- Exact volumes, oriented material outlines and shell topology matched on
  flange, manifold and shadows. Both affected placement families retained
  all 141 prior successes and gained one union. 113 available volume
  identities passed. All 18 continuing rejections kept their diagnostics.
  The flush bore covers both checked contractions and contraction-free
  output. npm run check passed (1,400 passed, 21 skipped).
- Next evaluate conservative diagonal bounds on ties, near contacts and
  rotated or rejected meshes. Keep the existing source seams and validation.
  Further merging across faces with varying attributes remains open.
  Local library changes only. Leave unrelated spikes and the existing
  workspace traceability edit untouched.

### Solid acceleration and triangulation study — 2026-12-28

- Tested the ideas in the workspace acceleration note in a library-only
  spike. See spikes/solid-acceleration/README.md for timings and replay.
  No production, dependency or specification changes.
- Retriangulating the 188-face blank changed peak incidence from 49
  to 12 and reduced final AABB candidates from 90,926 to 46,836.
  Rebuilding the drilled flange as 600 faces before the second cut
  reduced the final exact candidates to 23,969. The two-cut benchmark
  from prepared operands through checked Float32 output went from
  15.15 s to 5.47 s median with both merging and diagonal bounds.
- Flat-attribute experiments checked exact oriented region outlines,
  materials, volumes, shell topology and Float32 conversion. Diagonal
  filtering alone kept identical GLBs on three fixtures. npm run
  check passed (1,397 passed, 21 skipped).
- Next test alternative cap layout on eligible constant-attribute
  convex solids against the placement sweep. Preserve source seams.
  Arbitrary interpolation and full late triangulation remain open.
  Local research only. Leave existing untracked spikes and the
  workspace traceability edit untouched.

### Flange validation cost experiment — 2026-12-27

- Measured the counterbored flange at d280551 with four interleaved
  trials per configuration. See spikes/solid-profile/validation.md
  and validation.mjs. The loader only changes in-memory modules in
  the spike process. SPEC-1250 and SPEC-1260 and all production
  validators remain unchanged.
- Median compile times were 14.68 s full, 7.69 s skipping coplanar
  overlap checks, 5.51 s scanning only the rounded boundary for pair
  contacts, 3.85 s without pair scans and 3.62 s with minimal checks.
  All 20 measured exports matched the validated 2,978-triangle GLB.
  npm run check passed (1,397 passed, 21 skipped).
- The separate minimal-mode V8 capture attributed about 62% of
  sampled time to subdivision and fragment classification combined.
  Skipping all six pair scans accounted for 98% of the observed savings.
- Next prioritize faster exact pair validation, including a projected
  coplanar predicate, with the full placement sweep as a regression
  check. Savings on other models remain unknown. Do not infer safety
  from identical exports on this one fixture.
- Local measurement only. Leave unrelated workspace traceability
  edits and untracked spikes alone.

### Counterbored flange CPU profile — 2026-12-27

- Profiled compileGeometry on solid-flange.mdg at 6ebd102. See
  spikes/solid-profile/README.md and results.md for the replay and data.
  This is a measurement spike under SPEC-1250 and SPEC-1260. No production,
  API, dependency, validation or specification changes.
- Three plain compiles had a 15.51 s median. Six instrumented runs
  including one slow outlier and two V8 profiles produced identical
  GLBs across all 11 runs. All three modes also matched on solid-shadows.
  npm run check passed (1,397 passed, 21 skipped).
- The second subtraction used 61.6% of compilation. Across all stages
  checkPair took 70.8% by median timing and 68.9% in V8 samples. Horizontal
  coplanar pairs alone consumed 48.4%. GCD took 1.83% sampled self time.
- Next investigate an exact projected orientation test for coplanar
  pairs in a spike. Keep both boundary audits. Compare output bytes
  and rejection diagnostics on the placement sweep. Applicability to
  models with fewer coplanar faces remains open.
- Local changes only. Leave unrelated workspace traceability edits
  and the other untracked spikes alone.

### Static solid rule expressions — 2026-12-27

- SPEC-1260 exposes static solid(RULE), binary union, intersect and
  difference in MDG. Accept named and nested results, imports, parameters,
  startshape and placement frames. Preserve exact intermediate boundaries.
  Evaluate each demanded source once per evaluation and combine once per
  build. SPEC-1250 budgets and Float32 checks still apply.
- Independent specification and conformance reviews passed. npm run
  check passed (1,397 passed, 21 skipped). LANG-R046, IR-R047, EVAL-R032
  and GEO-R114 are traced. The UMD file grew from 414,419 to 440,443 bytes.
- The solid-flange, solid-manifold and solid-shadows fixtures under
  test/fixtures/models produced 2,978, 1,008 and 186 triangles. All GLBs
  passed Khronos validation without warnings. Checked through-holes and
  counterbore depths and both silhouettes in the exported meshes.
- Next assess compile time for multiple cuts before using the flange
  interactively. Keep the prior sweep's remaining Float32 failures as
  diagnostics. Time-dependent operands and persistent caches are open.
- Local library change only. No package release or playground changes.
  Leave unrelated workspace traceability edits and untracked spikes alone.

### Deterministic Float32 edge contractions — 2026-12-27

- SPEC-1250 GEO-R113 defers blocked pairs and visits equal-position
  edges in surviving face order. Keep the link test, exact attributes,
  diagonal retry and complete boundary audit. No public API change.
- Independent reviews and npm run check passed (1,386 passed, 21
  skipped). All 245 box placements and the unchanged counterbore GLB
  passed. The full placement sweep preserved all 337 successful buffers
  from 3bb8717 and recovered 13 more. All 13 passed GLB validation.
  All 280 available volume checks passed. See the replay instructions
  and results in spikes/solid-placements/contractions.md.
- Nine operations still stall during contraction. The blocked.mjs
  diagnostic found four faces per rounded edge in all nine, ruling out
  reordering alone. Twenty other operations fail later in conversion.
  Next investigate orientation failures such as ball-box/unit union
  with fixed positions and source boundaries. Solid syntax remains open.
- Local commit only. Leave unrelated workspace traceability edits
  and untracked spikes alone.

### Static solid placement sweep — 2026-12-27

- Measured the unmodified library at 72812a9 with 100 deterministic
  placements and four operations per pair. See spikes/solid-placements/
  for replay commands, results, diagnostics and timing distributions.
  No changes to production code, syntax, limits or checks.
- 379 exact constructions and 337 checked expansions succeeded. All
  280 available volume equations held. 20 depended on rejected results.
  Of 78 repair calls, 61 produced valid buffers. Independent review
  passed and all 24 sampled operations matched without instrumentation.
  Full npm run check passed (1,380 tests passed, 21 skipped).
- Next investigate whether a legal order of edge contractions exists
  for vertices rounding together in ball-ball/unit and ball-box/half.
  Of 42 conversion rejections, 25 were at the contraction stage. Keep
  fork-box/gap as a disconnected negative control. Do not assume every
  rejection should succeed. Retain the link tests and full boundary audit.
- This remains a spike. No public solid DSL decision yet. Local commit
  only. Leave unrelated workspace traceability edits and spikes alone.

### Float32 conversion of solid cuts — 2026-12-27

- SPEC-1250 GEO-R111 and GEO-R112 address GEO-E011 for translated
  and rotated BALL differences and intersections. After a successful
  contraction pass and failed audit, try one pass of diagonal flips
  inside original source triangles. Preserve the exact solid and
  surviving slots. Rerun contractions and every boundary check.
- The factor-of-two criterion only selects candidates for repair.
  Forward slivers can cross other faces when rounding either amplifies
  or shrinks projected area. Keep rejecting unsafe results. GEO-R103
  interpolation now uses one homogeneous anchor for all three subareas.
- Independent reviews and npm run check passed (1,380 tests passed,
  21 skipped). All eight exports for the two placements
  (intersection, union and both orders of difference) passed Khronos
  validation and outward unit normal checks. Reproduce the 245 box
  placements and unchanged counterbore with spikes/coplanar/library-check.mjs.
  The volume-check.mjs benchmark checks exact values and requires
  successful Float32 conversion. See spikes/coplanar/README.md.
- Next consider a broader placement sweep to quantify remaining
  conversion failures before exposing solid operations through MDG.
  The library path remains internal. No new public API or syntax.
  Local commit only. Leave unrelated workspace traceability edits
  and untracked spikes alone.

### Indexed solid queries and deferred normalization — 2026-12-27

- SPEC-1250 GEO-R109 uses a CPU hierarchy over closed binary64 face
  boxes for ordered pair, point and parity queries. GEO-R110 compares
  positive-weight crossings without reduction, canonicalizing retained
  endpoints before recording keys. No renderer or public API changes.
- Full npm run check passed (1,374 passed, 21 skipped). Independent
  reviews and 20 targeted tests passed. Compared complete
  results of 49 operations against 295236c, including both ball cases.
  The 245 box placements and byte-identical stepped bore GLB passed.
- See spikes/coplanar/README.md for the CPU profile and reproduce timings
  with node --import tsx spikes/coplanar/volume-check.mjs. Construction
  medians fell from 858 to 422 ms and 946 to 475 ms for two ball cuts.
  Boundary validation and fragment classification are now the leading
  stages. Dense overlap can still produce all pairs.
- Next investigate GEO-E011 during Float32 conversion on both ball cuts.
  Keep exact contact and checked output guarantees. Public syntax,
  adaptive predicates and larger budgets remain open. Local commit only.
  Leave unrelated workspace report edits and untracked spikes alone.

### Hybrid GCD for solid volume and cost profile — 2026-12-27

- SPEC-1250 GEO-R108 lets one adder reduce partial sums against the
  shared denominator factor. Raw face terms still need full reduction,
  including when one leaf meets a reduced pair. No change to FP64 sign
  certification, exact coordinates, public API or MDG.
- Full npm run check passed (1,370 passed, 21 skipped). Independent
  spec and conformance reviews passed. All thirteen focused
  tests passed. Rechecked 245 box placements, the byte-identical GLB
  and independent global-origin sums for both ball cuts and the bore.
- Run node --import tsx spikes/coplanar/volume-check.mjs from here.
  See spikes/coplanar/README.md for timings and the separate CPU profile.
  Median first exact reads fell from 119 to 54 ms and 416 to 119 ms on
  BALL differences. Building the solids still takes about 0.9 seconds.
- Next address unsafe Float32 expansion (GEO-E011) on the ball cuts.
  For speed, compare deterministic spatial pair enumeration against
  the existing contact and cross-operand loops. Preserve touching pairs.
  Exact intersection coordinate reduction is still significant on the
  overlapping candidates. No decision yet on adaptive predicates.
  Local commit only. Keep the unrelated workspace report and spikes.

### Certified solid volume signs and lazy exact measurement — 2026-12-27

- SPEC-1250 GEO-R106 and GEO-R107 remove eager rational summation.
  In src/geometry/solids/volume.ts, translate tetrahedra to one shell
  vertex, round each exact term once, compensate the sum and certify
  the sign with an absolute error bound. Ambiguous signs and the first
  volume read use balanced rational addition. Reuse the reduced fraction
  per solid. No new public API or MDG syntax.
- Full npm run check passed (1,368 tests passed, 21 skipped). Independent
  spec and conformance reviews passed. Eleven tagged tests
  include tiny and huge tetrahedra, nested shells with almost zero total,
  repair, translation, deferral and caching. The 245 box placements,
  contact cases and GLB checks passed. The stepped bore export stayed
  byte-identical. Run node --import tsx spikes/coplanar/volume-check.mjs
  for three exact comparisons against a sequential global-origin sum.
- Both prepared BALL subtractions now take about one second before the
  optional exact read. The new translated-ball profile shows about 30%
  in fragment classification and 29% in boundary face-pair checks.
  Next investigate GEO-E011 on both BALL cuts before public exposure.
  Preserve the checked Float32 contract. Spatial acceleration remains
  open. Keep the unrelated workspace report edit and untracked spikes.
  Local commit only.

### Static solid Booleans in the library — 2026-12-27

- SPEC-1250 adds private prepareSolid, combineSolids and solidBuffers in
  src/geometry/solids. Chain exact indexed intersection, union and ordered
  difference on closed static operands. No parser, public package or
  playground changes. See spikes/coplanar/library.mjs for usage.
- The four-way roof seam yields valid intersection and union surfaces.
  Subtraction leaves a pinch. Check vertex links and edge incidence on
  the selected surface. The library uses exact constrained subdivision
  with original corners and source-face provenance. A owns shared patches.
- Float32 conversion contracts only coincident edge endpoints with
  checked neighbours, then revalidates the rounded boundary. Open
  spikes/coplanar/index.html#counterbore. The stepped bore retains its
  through-hole and all three materials, going from 380 exact to 376
  emitted triangles. Regeneration reproduced the checked GLB byte for byte.
- Independent spec and conformance reviews passed after correcting
  smooth normal reversal on repaired faces. Nine tagged tests cover
  GEO-R098 through GEO-R105. Spike regressions, 245 library box
  placements, fork and contact examples, GLB validation and offline
  Chromium passed (33 selections, 24 downloads). Full library check
  passed with 1,366 tests passing and 21 skipped.
- Next profile the quadratic face tests and local cubic triangulation
  before raising limits (4,096 triangles, 128 local points). Public
  exposure and MDG syntax remain open. No XOR outside the experiment.
  Keep unrelated RND-R215 workspace report edit and untracked spikes.
  Local commit only.

### Point and edge contacts in the Boolean experiment — 2026-12-27

- Open spikes/coplanar/index.html#mixed offline. The wedge cuts one fork
  arm and touches the other. The intersection has volume 10/3. Subtraction
  leaves 158/3. Union would create four faces along the highlighted edge.
  The viewer also has point and edge examples with no volume overlap.
- The contact spike classifies exact triangle intervals and separates
  positive-area patches, crossing segments, tangencies and isolated points.
  Check the selected boundary per operation. Reject four transitions
  around an edge or two surviving surfaces at an isolated touch. Use an
  exact alternative interior sample when contact obstructs a centroid.
  Keep the original transverse experiment's segment-only contract.
  No production, grammar or public API changes.
- Verified 52 edge and eight corner placements in both orders, re-entrant
  corners, internal contacts, both sides of a cavity wall, centroid hits,
  mixed cuts and GLB validation. Prior subdivision, fork, sweep, nesting
  and coplanar checks passed. Offline Chromium exercised 30 selections
  and 21 GLB downloads. Full library check passed with 1,357 tests
  passing and 21 skipped.
- Next assess junctions of multiple cuts and shared patches where seam
  loops may branch on a valid solid. Keep Float32 work deferred, including
  the known counterbore case. Preserve unrelated RND-R215 workspace report
  edit and untracked spikes. Local commit only.

### Coplanar faces in the Boolean experiment — 2026-12-27

- Open spikes/coplanar/index.html offline. Seven examples show the input
  plane and the selected GLB side by side. The README gives reproduction
  steps, the two-sided occupancy table and the limits of the approach.
- The spike overlays source edges and cuts on shared planes, propagates
  edge splits, checks coverage and evaluates both sides of each cell.
  A wins shared attribute ties. Only surviving seams need to form loops.
  The original transverse spike keeps its full seam check and rejects
  coplanar candidates. Production code, API and MDG syntax are unchanged.
- Verified 64 occupancy decisions, 115 box placements, seven examples
  under three operations, oblique shears, operand reversal, GLB validation,
  replay of the same cutter and a chained octagonal counterbore. Subdivision,
  fork, sweep and nested checks passed. Offline Chromium checked 21 selections
  and 17 downloads. Full library check passed with 1,357 passed and 21 skipped.
- Next address isolated point and edge contacts and non-manifold results.
  Overlapping-box XOR still fails the seam audit. A 24-sided counterbore
  exposes nearly coincident vertices and fails triangulation. Keep Float32
  work deferred. Preserve the unrelated RND-R215 workspace report edit
  and untracked spikes. Local commit only.

### Nested shells in the Boolean experiment — 2026-12-27

- Open spikes/nonconvex-intersection/nested.html offline. Three stages
  show an enclosed cavity, an island and a hollow island. The four
  boundaries contribute 216 − 64 + 8 − 1 = 159. The two solids have
  volumes 152 and 7. Both full and half GLBs can be downloaded.
- The spike establishes shell separation with exact triangle axes,
  determines parent and depth by parity, audits winding against depth,
  and groups cavity volumes with their immediate outer boundary.
  asOperand retains exact indexed positions when chaining selections.
  The shared tetra-section audit checks cavity orientation separately.
  Production geometry, MDG syntax and the public API are unchanged.
- Verified all fork cases including subtraction of the enclosed box.
  Nested tests cover two successive transverse section cuts, siblings
  in overlapping bounds, a genus-two cavity, rejected contacts, empty
  results and exact volumes. Sweep and tetra-section checks, Khronos
  validation, offline Chromium and full library checks passed (1,357 passed, 21 skipped).
- Next address coplanar surface cases separately. Point and edge contacts
  between operands, self-intersections within one shell and general
  input validation remain open. Keep Float32 research deferred.
  Preserve unrelated RND-R215 workspace report edit and untracked spikes.
  No push.

### Shared solid edges and Boolean selection — 2026-12-27

- SPEC-1240 adds private src/geometry/solids helpers for exact indexed
  edge splits and fragment winding. The full pipeline is experimental.
  No public API, grammar, dependency, renderer or playground changes.
- In spikes/nonconvex-intersection open vase.html#difference or #union
  and index.html#aligned offline. One partition of the vase and cylinder
  gives two plugs, a drilled vase (genus 2) and a union (genus 1).
  Propagating split points to adjacent faces resolves the four aligned
  fork T-junctions. That intersection has genus 2 and volume 16.
- Verified all 12 fork scenarios, exact volume identities, exhaustively
  checked small cases, face subdivision, sweep and MDG adapter suites.
  The eight vase GLBs regenerated byte-identically including the six
  previous examples. GLB validation, offline Chromium controls and
  download checks passed. Node 24 npm run check passed with 1,357 tests passed and 21 skipped.
- Next investigate nested cavity shells. A minus an enclosed B currently
  rejects the inverted inner shell. Coplanar overlaps, self-intersection
  detection and general contact remain separate. Defer Float32 research.
  Preserve unrelated RND-R215 workspace report edit and untracked spikes.
  No push.

### Compound cap boundaries — 2026-12-27

- SPEC-1230 protects grouped caps for authored and Boolean profiles.
  Check triangle orientation, wall edges, opposite interior uses and
  area. Preserve valid Earcut output, then try a unit shear and exact
  subdivision before GEO-E005. Keep prepared cap reuse. Six tagged
  tests and independent review cover GEO-R091 through GEO-R094.
- Node 24 npm run check passed (1,354 passed, 21 skipped). The aligned
  window cutter now gives 52 triangles, 78 paired edges and genus 2.
  All 500 grid trials repeated deterministically (240 direct, 179 shear,
  81 subdivision). Forty matching gallery sources compiled with font
  resources as needed. Non-convex check and sweep-check passed.
- A local interleaved comparison against cf824c1 measured median mesh
  times in microseconds of 347 to 351 for the ordinary cutter, 317 to 370
  for the formerly open aligned cutter, 3424 to 3570 for a 128-point
  ring and 5435 to 5390 for 32 spans. These are indicative only.
- Next investigate the aligned double placement in the non-convex spike.
  Its output edge audit fails with either BVH setting. The aligned mixed
  and frames placements work. See the spike README. Within one cap group
  holes sharing a corner may be untriangulable. Keep exact orientation
  for tiny triangles. Consider retriangulation for target precision
  loss on dense rails before solid export. No fixed area cutoff.
- Library only, no API or dependency changes. Preserve unrelated RND-R215
  workspace report edit and untracked spikes. No push.

### Automatic genus per connected shell — 2026-12-27

- Open spikes/nonconvex-intersection/index.html#mixed or #double offline.
  The two-window cutter gives [0,1], [1,1] and [2] in three placements.
  Both offline viewers display genus recomputed from the exported GLBs.
  No production, spec, dependency, grammar or gallery changes.
- The non-convex spike infers genus on each input and separately on each
  output shell after checking opposite edge use, vertex links, connectivity
  and Euler characteristic. Reject shared vertices between components.
  Confirm genus after Float32 conversion. Earlier experiments retain
  their explicit expected-topology checks. No genus option on intersect.
- Eleven fork cases, the cup, negative controls, previous section suites,
  validator and offline Chromium checks passed. All six full vase cuts
  regenerated with identical GLB hashes. Node 24 npm run check passed
  with 1,348 tests passed and 21 skipped.
- Next consider a spec-backed compound cap fix before production integration.
  In windows.mdg, removing the ±1/8 Y offsets leaves eight open input
  edges. Both triangulations give area 16 but only the shear retry retained
  every boundary edge in an isolated test. See the spike README. Coplanar
  overlap, branching seams and general contact remain open. Preserve the
  RND-R215 workspace report edit and unrelated untracked spikes. No push.

### Non-convex cuts with holes — 2026-12-27

- Open spikes/nonconvex-intersection/vase.html#horizontal offline. Six
  selectable GLBs include both horizontal halves, an oblique neck cut,
  two wall plugs and the intersection of two transformed gallery vases.
  See README.md in that folder for reproduction commands and limits.
  No library source, grammar, spec, dependency or gallery changes.
- The horizontal annulus has 384 edges in two loops. Exact seams match
  and the two volumes sum exactly to the vase volume. The upper half is
  genus one, checked explicitly with vertex links before and after rounding.
  A second 16-step cup covers analytic volumes, operand swaps, an incomplete
  sweep and a pinched mesh. Closed lathe identities apply to static
  centered Y-axis sweeps with two poles, before rigid placement.
- Indexed planar checks use exact coordinate ranks. Filtering each cutter
  triangle against the other leaf avoids expanding every box pair on the
  oblique slab. Local diagonal flips preserve orientation in Float32 on
  curved cuts. All six matched exhaustive planar checks including GLB bytes.
  Full exhaustive triangle traversal was compared on the small fixtures.
  Offline Chromium, GLB validation, previous section and subdivision checks
  and Node 24 npm run check passed (1,348 passed and 21 skipped).
- Next consider inferring genus per connected component with manifold
  checks. Current callers specify zero or one for the entire result.
  Coplanar overlap, touch and branching seams remain open. Preserve the
  pre-existing RND-R215 workspace report edit and unrelated untracked
  spikes. No push or publication.

### Indexed vase intersection experiment — 2026-12-27

- Open spikes/nonconvex-intersection/vase.html offline for the cutaway,
  front section, mesh overlay and matching GLB. The README gives commands.
  No production, spec, dependency, gallery or public API changes.
- Reuse the path tracer's BVH partition, refit exact bounds and traverse
  pairs and parity rays. Compare all eight fork cases against exhaustive
  traversal. The full 96-step gallery lathe uses model-specific ring and
  pole identities, without the display disc. Cut slightly off axis to
  avoid poles. The slab leaves one closed shell of volume 0.38196409 with
  13,018 triangles and a 536-edge loop. Of 22,529,088 potential ray and
  triangle pairs, the indexed traversal tests 29,373. With sign-only
  ray tests, --verify matched exact geometry, classifications, provenance
  and GLB bytes. Intersection took 13.1 s indexed and 178 s exhaustive.
  Stopped the superseded run with per-hit GCDs after the comparison passed.
- Retry failed Earcut cases by deferring nearly straight corners. Restore
  their exact identities and audit area and edge use. Accelerate exact sums
  by reducing against the incoming denominator. The standalone regression
  restores two distinct corners lost in binary64.
- Earlier geometry checks, the fork suite, GLB validation, offline Chromium
  controls and responsive layout passed. Node 24 npm run check passed
  with 1,348 tests passed and 21 skipped after formatting the viewer CSS.
- Next consider representing closed sweep and pole identities in the
  intermediate mesh so a lathe can be used without model-specific repair.
  Only static genus-zero shells and transverse cuts are targeted. General
  coplanar contact and branching seams remain open. Preserve the existing
  RND-R215 workspace report edit and unrelated untracked spikes. No push.

### Non-convex intersection experiment — 2026-12-27

- Open spikes/nonconvex-intersection/index.html offline. Its README covers
  the two inputs, selectable cuts and optional read-only lathe diagnostic.
  Reused the earlier spike's attribute interpolation helper. No production,
  grammar, dependency, playground or spec changes.
- Section triangle pairs with exact rational predicates, subdivide both
  faces and classify centroids by ray parity. Check every source transition
  against a seam and every shell independently. The U and bar give four
  closed loops and two watertight solids, volume 8 each. Two offset U
  shapes give one shell of volume 36. Eight standalone cases, GLB validation,
  prior compiled-MDG checks and offline Chromium desktop/mobile tests passed.
  The first full run was interrupted. Node 24 npm run check passed on
  rerun with 1,348 tests passed and 21 skipped.
- lathe.mjs with the gallery's lathe-vase.mdg prepares the vase alone in
  memory. Identifying the 96-step ring closure and the two axial poles
  gives 20,544 triangles, one closed shell and successful Float32 checks.
  This assumes that specific construction. No vase cut yet.
- Next consider spatial indexing for ray queries and triangle pairs, then
  a transverse cut on a small lathe. The spike requires genus-zero shells.
  Coplanar pairs, branching seams and general contact remain open.
  Preserve the pre-existing RND-R215 workspace report edit and unrelated
  untracked spikes. No push or publication.

### Exact supporting planes for profile meshes — 2026-12-27

- SPEC-1220 adds internal prepareConvexProfile in src/geometry/convex.ts
  for a single closed convex SPEC-1210 profile shell in slot zero. Evaluate
  stored rotations, scale and anchors as exact rationals. Preserve position
  and face IDs, verify incidence and require exact supporting planes.
  The exhaustive test allows up to four million vertex–triangle pairs.
- Open spikes/mdg-intersection/index.html#tilted. The previously rejected
  rx 27 ry 31 block has six exact planes. The intersection with the banded
  block gives volume 108.4064202214 and 36 compact or 116 attributed
  triangles. Independent plane triples and reversed cuts agree. The GLB
  and offline Chromium checks passed. The older polyhedra and box checks
  passed, including 720 orders and 50 seeded pairs.
- Node 24 npm run check passed with 1,348 tests passed and 21 skipped.
  GEO-R088 through GEO-R090 have tagged coverage and independent review.
- Next investigate the thin-fragment cases in the standalone check.mjs
  --angles run. rz 90 fails triangulation, rx 90 fails Float32 conversion
  on the mesh with material seams, and very small rotations stress both.
  Keep strict rejection. Clipping remains in the spike. No public API,
  grammar or package version change.
- Preserve the existing RND-R215 workspace report edit and unrelated
  untracked spikes. No push or publication.

### Internal indexed geometry — 2026-12-27

- SPEC-1210 adds buildIntermediateGeometry for evaluated command streams
  and expandGeometry for buffer comparison. See src/geometry/README.md.
  Ordinary builds skip the index, incidence and placement capture. No
  public API, package version, MDG grammar or renderer changes.
- Use exact numeric XYZ and bone slot for position identity. Keep corner
  sources, local profile points, normalized frames, material associations
  and signed-zero information. Reject incomplete triangle streams on the
  opt-in path only, preserving earlier diagnostics.
- The standalone spikes/mdg-intersection/check.mjs comparison gives
  4.31e-16 versus 4.27e-7 model units of maximum deviation on the tilted
  block before and after rounding. Four of twelve triangle planes still
  straddle positions. Viewer and GLB regeneration matched byte for byte.
- Node 24 npm run check passed with 1,345 tests passed and 21 skipped.
  GEO-R083 through GEO-R087 have six tagged tests and passed independent
  conformance review.
- Next investigate deriving supporting planes from local profile points
  and their placements. Keep the existing strict shell checks. Solid
  intersection and MDG solid expressions remain outside SPEC-1210.
- Preserve the existing RND-R215 workspace report edit and unrelated
  untracked spikes. No push or publication.

### Compiled MDG intersection experiment — 2026-12-27

- Open spikes/mdg-intersection/index.html offline. The README covers
  reproduction, the static GLB and the limits of compiled Float32 input.
  Only experiment files and this handover changed.
- Index equal XYZ corners independently of material and shading data.
  Clip source triangles, match seam vertices and interpolate per-corner
  attributes. The left input owns coincident faces. The banded block and
  diamond give volume 112 with 28 compact or 100 attributed triangles.
  Five independently compiled times give 112, 104, 84, 104 and 112.
- Standalone assertions, GLB validation (three groups, no warnings or
  errors), offline Chromium desktop/mobile and download checks passed.
  Node 24 npm run check passed with 1,339 tests passed and 21 skipped.
- The tilted block retains eight positions but four triangle planes
  straddle its vertices. The BALL fallback fails on 448 of 960 triangles.
  Keep strict rejection. Next test applying transforms before rounding
  to Float32 and compare the final shell with the local convex model.
  Concave solids and attribute-aware simplification remain open.
- Preserve the existing RND-R215 workspace report edit and unrelated
  untracked spikes. No push or publication.

### Indexed convex polyhedron intersection — 2026-12-27

- Open spikes/convex-intersection/index.html offline. The README shows
  indexed mesh input and the original box adapter. No production, spec
  or dependency edits.
- Derive exact outward supporting planes from convex polygon loops,
  combine coplanar constraints and validate closed shells. Each cut
  passes through untouched triangles. Convexity checks run once per
  oriented plane. Swapping the prism and pyramid changes five cuts
  to eight and preserves the same ordered 36-triangle result.
- All 120 pyramid orders, 24 generated sheared pairs, reindexing and
  invalid mesh checks passed. The 34-plane prism returned 64 corners
  and 124 triangles. The viewer's 16-sided prism went from 554 triangles
  to 60 with merging. The earlier 720 box orders and section regressions
  passed. All four offline Chromium viewers passed desktop/mobile checks.
  The first full run was terminated. Node 24 npm run check passed on
  rerun with 1,339 tests passed and 21 skipped.
- Next consider testing real Modeler geometry as input. The experiment
  requires shared indices and exact planarity. Unindexed meshes, nearly
  planar faces, attribute seams and nonconvex solids remain open.
  Preserve unrelated untracked spikes and the existing RND-R215
  workspace report change. No push or publication.

### Convex intersection of oriented boxes — 2026-12-27

- Open spikes/convex-intersection/index.html offline. The README covers
  clipping against six successive half-spaces, reversing the sequence,
  swapping operands and comparing retained edges with merged patches.
  Shared the exact stage and shell helpers from the prior two spikes.
  No production, spec or dependency edits.
- Keep only active exact vertices after each cut. Rebuild all coplanar
  patches together, anchor each polygon at its least XYZ corner and sort
  the final vertices and triangles. The tilted cubes fall from 88 to 20
  triangles in the default order. All 720 permutations agreed on ordered
  geometry, signed volume 99144/575 and Float32 audit results.
- Verified corners independently from triples of supporting planes.
  Nine examples and 50 seeded pairs passed swap and reverse checks.
  Pure contact yields no solid. The large-coordinate example requires
  a local origin for Float32. Earlier section checks and all three
  offline Chromium viewers passed. Node 24 npm run check passed with
  1,339 tests passed and 21 skipped.
- Next consider convex inputs with varying face counts. This experiment
  assumes known supporting planes and a single patch per plane. General
  meshes and attribute seams remain open. Preserve unrelated untracked
  spikes and the existing RND-R215 workspace report edit. No push or
  publication.

### Triangulated box section experiment — 2026-12-27

- Open spikes/box-section/index.html offline. Flip the source diagonals
  in the hexagon example to change the rim from twelve vertices to six.
  The tetrahedron spike shares the convex section code and the viewer.
  No production code, spec or dependency edits.
- Select a noncollinear triple for projection and give the planar helper
  a counterclockwise ring to restore each collinear boundary chain.
  A corners-only cap in the centre cut preserved volume but left twelve
  unpaired edges on one half. Both restored caps closed correctly.
- All 320 diagonal trials, 1,552 slider positions and 250 paired seeded
  boxes passed independent volume and diagonal checks. Six translated
  Float32 outputs collapsed vertices. Local coordinates recovered both
  volumes. All 500 seeded outputs preserved total volume after rounding,
  though 471 changed individual volumes. Maximum relative piece error
  was about 3.73e-8.
- Tetrahedron regressions and both desktop/mobile Chromium checks
  passed. Node 24 npm run check passed with 1,339 tests and 21 skipped.
- Next consider successive convex half-space clips. Carry only active
  IDs and exact positions forward, then compare plane orders. General
  mesh intersection and multiple loops remain open. Preserve unrelated
  untracked spikes and the existing RND-R215 workspace report edit.
  No push or publication.

### Closed tetrahedron section experiment — 2026-12-27

- Open spikes/tetra-section/index.html offline. The README documents
  splitting a tetrahedron with a plane. Reused the folded-seam and
  face-subdivision spikes. No production, spec or dependency edits.
- Follow unmatched edges of both halves to recover opposite section
  loops. Triangulate once and reverse the cap on the second half.
  Check paired edges, outward faces, Euler characteristic, positive
  signed volumes and exact agreement with the source determinant.
- All 78 nonconstant sign assignments, 679 slider positions and 500
  seeded cuts passed exact checks. Three Float32 results failed in
  the translated example. An entire half can flatten despite valid
  face normals. Subtracting a shared origin before conversion preserved
  total volume at all 97 offsets of that example.
- The previous two geometry spikes and all three offline Chromium
  desktop/mobile checks passed. Node 24 npm run check passed with
  1,339 tests passed and 21 skipped.
- Next consider sectioning a triangulated box, keeping collinear rim
  vertices introduced by face diagonals. Repeated plane clipping and
  general mesh Booleans remain open. Preserve unrelated untracked
  spikes and the existing RND-R215 workspace report change. No push
  or publication.

### Folded triangle seam experiment — 2026-12-27

- Open spikes/folded-seam/index.html offline. The README documents
  cutting two adjacent non-coplanar triangles with one plane. The planar
  spike now accepts rational inputs for local subdivision and auditing.
  No production, spec or dependency edits.
- Compute each crossing once per source edge in 3D. Check exact lifts,
  opposite edge chains and bit identity in non-indexed Float32 streams.
  Across 500 seeded folds, rounding each projection before lifting gave
  217 disagreements at k/31 and zero at k/32. Shared positions agreed
  throughout. Both windings passed.
- All 679 slider cases passed exact checks. Float32 checks rejected
  12 vertex collisions and 10 zero-area or reversed triangles at large
  coordinates. Planar regression checks and both offline Chromium viewers
  passed. Node 24 npm run check passed with 1,339 tests and 21 skipped.
- Next experiment could section a tetrahedron, cap both halves and
  check closed edge incidence and volume conservation. This open fold
  leaves solid classification and coplanar overlap unresolved. Keep
  unrelated untracked spikes and the existing RND-R215 workspace report
  change untouched. No push or publication.

### Planar face subdivision experiment — 2026-12-27

- Investigated preserving arbitrary separating cuts in one triangle.
  Open spikes/face-subdivision/index.html offline. All experiment code
  stays under spikes/face-subdivision. No production or dependency edits.
- The spike uses the native contour index and exact intersection math,
  walks both sides of each cut, triangulates the cells with Earcut and
  restores mandatory collinear edge chains. Two aligned holes lost
  corners in Earcut. A single shear retry passed the exact audit.
- All 11 examples, 352 slider variants, 200 seeded line sets and the
  shared-edge checks passed. Browser checks passed offline in Chromium
  at desktop and mobile widths. Node 24 npm run check passed with
  1,339 tests passed and 21 skipped.
- Next experiment could project two adjacent non-coplanar triangles
  into different local planes and verify a single shared 3D seam ID
  through lifting and Float32 conversion. Interior slits and touching
  walks remain unsupported. No solid classification or watertight 3D
  claim. Preserve unrelated untracked spikes and the existing RND-R215
  workspace report change. No push or publication.

### Native planar clipping — 2026-12-27

- Replaced polygon-clipping and removed its two transitive packages.
  SPEC-1190 and SPEC-0810 verified. Native clipping uses a filtered
  path and an exact rational arrangement for difficult cases. Each
  operation retains the existing point limit and permits 250,000
  interior splits. There is no user precision setting or API change.
- Compared production with the exact spike and the old adapter from
  c674740. All 5,232 generated operations matched area and grouping.
  Nine of 16 MDG meshes matched exactly. At the three-circle XOR
  junction the result has four pieces instead of three, with the
  same area and 608 triangles. All 16 installed browser examples
  retained triangle counts. The UMD is 412,366 bytes, down 18,384
  (5,153 saved with gzip).
- Independent review confirmed the fix for an aliased input ring in
  repeated operands. Node 24 npm run check passed (1,339 passed,
  21 skipped). npm run test:package passed including ESM, types,
  notices, source maps and Chromium 148 with software rendering.
- Next, capture concrete failures as fixtures before further tuning.
  Dense crossings and coincident edges can cost more than before.
  No open blockers. Version unchanged, no push or publication.
  Preserve unrelated untracked spikes and the RND-R215 change in
  spec/TRACEABILITY-WORKSPACE.md.

### Native clipping experiment — 2026-12-27

- Investigated replacing polygon-clipping per Boolean operation. See
  spikes/native-clipping/README.md and the offline index.html. Private
  UMD builds with rational and filtered algorithms both excluded all
  three clipping packages. Production, specs and dependencies unchanged.
- Both native paths passed all 156 existing geometry tests, agreed on
  5,232 comparisons and compiled all 16 MDG examples in Chromium 148.
  The current engine matched area and ring counts per piece on the
  generated corpus. Nine MDG meshes matched exactly. At the near-coincident
  XOR junction the native version returns four pieces vs three today.
  Node 24 npm run check passed (1,332 passed, 21 skipped).
- The filtered build saved 17,446 bytes (4,673 gzip) and evaluated ten
  MDG examples faster in both orders. Identical disks and dense cuts
  trigger costly exact retries. No recommendation to switch yet.
- Next options include component-local retries, identical operand
  shortcuts, a near-contact policy and validation after rounding. Keep
  the two prototypes in spikes. Preserve unrelated untracked spikes and
  the existing RND-R215 workspace report hunk. No push or publication.

### Boolean expression sweep experiment — 2026-12-27

- Compare per-node clipping, APC-style band subdivision and one Martínez
  sweep over a complete expression. See spikes/boolean-sweep/README.md
  and offline index.html. No production, dependency or spec changes.
- The standalone check matched filled area, CAP and sampled membership
  across 16 MDG examples, 400 integer cases and 120 seeded radial cases.
  The fused sweep matched 14/16 meshes byte for byte and bands 9/16.
  Extra vertices, near-coincident contacts and intermediate overflow
  prohibit assuming full equivalence. The sweep relies on in-memory
  instrumentation specific to polygon-clipping 0.15.7.
- Chromium 148 tested all 48 method views and narrow layout. A 12-cut
  plate took 8.0–8.4 ms for nested differences vs 1.22–1.25 ms for one
  existing variadic call with identical geometry. Timings cover Boolean
  evaluation only. Node 24 npm run check passed (1,332 passed, 21 skipped).
- Keep production unchanged. Possible next study is selective batching
  of independent cuts while preserving shared branches, intermediate
  limits and CAP. Preserve unrelated untracked spikes and the existing
  RND-R215 workspace report hunk. Local work only.

### Indexed compound contour validation — 2026-12-27

- SPEC-1200 verified. Geometry uses direct validation below 32 edges,
  adaptive XY bands otherwise and sweep and prune above 8n references.
  Diagonal slats can still take quadratic time. Multiple faults may
  change the first diagnostic message. Error codes remain unchanged.
- Geometry reuses prepared caps per normalized profile within a build.
  Reordered and reversed inputs can require one extra preparation.
  Generated Boolean groups retain their explicit polygon boundaries.
- Independent spec and conformance reviews passed. Node 24 npm run check
  passed (1,332 tests passed, 21 skipped). The spike compares production
  with the pre-index geometry files from local Git revision 43602e2.
  All 1,229 profiles, 1,200 candidate checks, five complete meshes and
  two GEO-E005 codes agreed. Keep that revision available for reruns.
- Chromium 148 comparison against 43602e2, medians of nine alternating
  samples after warm-up. Lens 2048 compiled in 18.5 ms vs 41.9 ms,
  12-span tube in 27.1 ms vs 67.8 ms. Circle 8192 classification took
  3.3 ms vs 657 ms. Timings are illustrative.
- No outstanding blockers. If further profiling is warranted, measure
  containment and grouping for many disconnected components. No public
  API, version or release change. Preserve unrelated untracked spikes
  and the RND-R215 workspace report hunk.

### Contour validation experiment — 2026-12-27

- Compared APC-style bands and the sweep-and-prune algorithm with the
  compound profile classifier at e6aea16. See spikes/contour-validation
  for the standalone index.html, README, reproducible checks and timings.
  This work leaves production code and specifications unchanged.
- All five alternatives matched on 673 accepted and 556 rejected profiles,
  1,200 candidate sets, five full meshes and two GEO-E005 diagnostics.
  The offline report passed Chromium desktop and narrow viewport checks.
  Node 24 npm run check passed (1,329 tests passed, 21 skipped).
- Adaptive bands reduced classification time on an 8,192-edge circle
  by 356–370×. Full compilation of the 2,048-edge lens improved 2.38–2.65×.
  A sweep was close on full compiles. Diagonal slats still cause heavy
  overlap. The 8n reference guard bounds storage only.
- Before any production work, compare reuse across repeated spans,
  decide the small-input threshold and diagnostic ordering, then review
  the relevant spec and add tagged tests. The probe depends on the
  current source layout. Preserve unrelated untracked spikes and the
  existing RND-R215 workspace report hunk. Local work only.

### Planar Boolean profiles — 2026-12-27

- SPEC-1190 adds union, intersect, difference and xor for at least two
  profile operands. Use profile(RULE) for procedural sources. Bare
  operands name bindings. Compound sources retain strict nonzero fill.
- SceneDef v1 has optional profileOperations. Evaluate on demand with
  sample-local reuse. Preserve point-touching pieces with polygonStarts.
  CAP on any operand caps a nonempty result. Empty regions lose CAP.
  Generated points have new outward normals, zero additive attributes
  and no bevel. The clipping dependency is pinned to 0.15.7. Include
  bundled notices for polygon-clipping, splaytree and robust-predicates.
- Both independent reviews passed. All seven requirements are covered.
  Node 24 npm run check passed (1,329 tests passed, 21 skipped). The
  npm package check passed including strict consumer types and SwiftShader
  rendering. ESM and UMD matched for all four operations on the README
  flange. Difference rendered 1,240 triangles in Chromium WebGL2. A
  separate deterministic grid comparison matched 320 cap areas.
- No open correctness questions for this phase. Possible next work
  includes deciding whether profile-derived attributes or bevel controls
  should be exposed. Keep surface contact queries separate from area
  operations. Floating-point clipping has ordinary precision limits.
- Local library work only. No version bump, publication or push. Preserve
  unrelated untracked spikes and the existing RND-R215 report hunk.

### Named sweep profiles — 2026-12-27

- SPEC-1180 adds `rule SECTION = profile(OUTLINE)`, bare profile aliases
  and inline profile selectors. LINETO, ALINETO and linerule accept named
  profiles. Bare aliases of procedural rules still designate tracks.
- Resolve qualified dependencies together in rule-expressions.ts and
  lower profile aliases to the original rule before shared validation.
  This preserves SceneDef v1, seeded profile evaluation, open ribbons,
  holes and end caps. No renderer changes.
- Independent specification and conformance reviews passed. All four
  requirements have library coverage. Node 24 npm run check passed
  (1,320 tests passed, 21 skipped). ESM and UMD geometry matched direct
  selectors for the README pipe, the projected pendulum at five seeks
  and the lathe vase at three parameter settings.
- No open Phase 3 issues. Before implementing planar Booleans, specify
  filled-region inputs, including how to handle open, degenerate and
  nonplanar contours. Keep ordinary sweep profiles permissive.
- Local library work only. Gallery sources are unchanged. No version
  bump, publication or push. Preserve unrelated untracked spikes and
  the pre-existing RND-R215 workspace report hunk.

### Nested and connected track expressions — 2026-12-27

- SPEC-1170 extends named track expressions with nested calls and
  connect(driver, guide[, radius]). Projection omits the radius. Preserve
  explicit zero and solve between keys. Each connection starts a fresh
  resample, component and inverse stage. Limit connected paths to 64.
  Named bindings can also supply guides in procedural suffixes.
- A generated forwarding rule and sequential selector per connection
  preserve live timing and random choices. Keep all indexed guide keys,
  including the closing edge. Guide modifiers are optional in SceneDef v1.
  Use an explicit stack for named dependencies on either input.
- Independent specification and conformance reviews passed. All five
  requirements have library coverage. Node 24 npm run check passed
  (1,311 tests passed, 21 skipped). ESM and UMD comparisons matched
  three README examples and the original versus rewritten projected
  pendulum, robotic arm and Infinite Clockwork at five seeks each.
- No open Phase 2 questions. The next design step is profile-valued
  expressions for LINETO. Specify open versus filled profile behavior
  before considering Boolean operations.
- Local library work only. Gallery sources are unchanged. No version
  bump, publication or push. Preserve unrelated untracked spikes and
  the pre-existing RND-R215 workspace report hunk.

### Named track expressions — 2026-12-27

- SPEC-1160 adds one-line `rule NAME = expression` declarations. The language
  AST exposes TrackExpression. After module qualification and parameter
  binding, names resolve iteratively to existing * and : operands. No new
  SceneDef fields or runtime cache. Ordinary rules still collect tracks.
- Allow aliases, resampling, one component and inversion in inline order.
  Keep one operation per declaration. Check invalid references and cycles
  before evaluation. Resolve interval parameters in the declaring module.
  Keep the original track timing, seam handling and inverse-after-sampling
  behavior. Use procedural rules for new timing, cameras and guides.
- Independent specification and conformance reviews passed. Nine tests
  cover four new requirements, including long alias chains, module-local
  counts, invalid use, closed loops and retained playback.
- Node 24 npm run check passed (1,300 tests passed, 21 skipped). The
  README example matched inline geometry in the ESM and UMD builds
  at eight and sixteen intervals, including the return to the start.
- No open Phase 1 questions. Next design step is nested expressions and
  connect. Decide how to represent operations beyond the existing iterator
  order before extending it. Geometry queries remain separate.
- Library changes only. No release, push or version bump. Preserve untracked
  spikes and the existing RND-R215 workspace report change.

### Optional MDG namespaces — 2026-12-27

- SPEC-1150 introduces `import "small" as Young`. Qualified names apply to
  rules, tracks, profiles, materials, parameters, selectors and presets.
  Flat imports inherit the enclosing scope. The root controls the start
  shape, lighting, camera and timeline. Preserve local linerule defaults.
- Use distinct resource keys with one URI for independent configurations.
  Resource params use local names. Runtime overrides use qualified names.
  Keep one import per key across the graph, including nested dependencies.
  The playground groups controls by scope and saves applied overrides on
  the declaring resource. Keep legacy dotted names intact.
- Independent specification and conformance reviews passed. Chromium
  verified keyboard controls, independent static and live edits, save and
  reopen, and flat dotted names. The grove example produced identical
  geometry from external ESM and embedded UMD inputs (540 triangles).
- Both Node 24 checks passed. Library 1,291 passed and 21 skipped.
  Playground 238 passed and 17 skipped, plus three adapter tests passed.
  Specification lint and workspace traceability passed. All six new
  requirements have designated tests.
- No open correctness questions. If a future scene needs to duplicate a
  whole import tree, revisit module identity for transitive dependencies.
  Explicit exports and sharing geometry across namespaces remain separate.
- Local changes only. No version bump, publication or push. Preserve the
  unrelated spikes, pending Yggdrasil work and RND-R215 report changes.

### Scene MDG modules and parameter defaults — 2026-12-26

- SPEC-1140 adds version 1 mdg resources with optional params. loadScene
  prepares UTF-8 module snapshots alongside fonts and meshes. Pass its
  resolver to compilation. Explicit import keys preserve SPEC-0025 source
  identities, directive handling and the flat namespace. Parameter names
  must be unique. Check each map against its declaring unit before applying
  caller overrides. One resource configures all placements of that module.
- Playground Assets supports adding and replacing MDG files, copying import
  references, inspecting source and discovering transitive resources.
  Portable saves retain applied imported control values. Uncompiled edits
  preserve manifest settings. Standalone MDG opens clear the resolver.
- Independent specification and conformance reviews passed. Both Node 24
  checks passed (library 1,285 passed, 21 skipped, playground 235 passed,
  17 skipped and 3 adapter tests passed). All eight new requirements have
  designated evidence. Spec lint and workspace traceability passed.
- Native Chromium verified initial and edited controls, nested imports,
  portable download and reopen, bare document isolation and Assets add/remove.
  ESM and UMD matched for README and garden examples. Separate and portable
  garden files produced identical geometry with 8,688 triangles.
- No open correctness questions. Consider per-placement parameters or
  namespaces only if independent copies are needed. Keep scene-wide settings
  in the root. Custom presentation pages remain separate integrations.
- No version bump, publication or push. Preserve unrelated untracked spikes,
  the pending Yggdrasil playground work and the RND-R215 coverage changes.

### Shared local geometry — 2026-12-26

- SPEC-1130 implements the contextual shared rule modifier. It implies rigid
  retention and validates local construction across helpers and profiles.
  Evaluation preserves seeded choices and rejects partial size pruning.
  Fully retained simple sweeps reuse per-definition CPU layouts and matching
  adjoining rings. Renderer buffers and exports remain expanded.
- Independent specification and conformance reviews passed. All four new
  requirements have library coverage. Node 24 library check passed (1,278
  passed, 21 skipped), as did workspace traceability, ESM and UMD checks
  comparing geometry, GLB and STL. Playground check passed separately
  (231 passed, 17 skipped, 3 adapter tests passed). The frozen catalog test
  timed out under concurrent load, then passed in 8.6 s with unchanged limits.
- Playground Yggdrasil marks BLADE shared. One definition served 46,992
  placements. All buffers matched the ordinary scene at 460,458 triangles.
  Chromium confirmed one post pass per frame for 50 guided and 50 manual
  frames with no WebGL error. Both geometry builds took about 6.3 seconds
  in one comparison. No performance gain established.
- No open correctness questions. Measure upload and draw costs before choosing
  a compact GPU instance format. GPU draws, multipart optimization and
  cross-file sharing are outside this change.
- Library version remains 0.4.0. No publication or push. Preserve unrelated
  untracked spikes, pending playground work and the RND-R215 workspace row.

### View update batching — 2026-12-26

- SPEC-0100 API-R054 through API-R056 add beginUpdate, endUpdate and
  synchronous batch to both view factories. Scopes nest and flush once.
  A live patch can share its retained pose sample with a following seek.
  Each seek still validates track constraints before advancing progress.
- Independent specification and conformance reviews passed. The ANIM-R063
  regression checks misses inside a batch, recovery and pending live edits.
  Node 24 library check passed (1,267 passed, 21 skipped), as did ESM and
  UMD smoke checks, playground checks (231 passed, 17 skipped, 3 adapter
  tests passed) and workspace traceability.
- Yggdrasil in the separate playground checkout uses one update loop for
  first-person input, guided movement and animation. Chromium measured one
  post pass per frame for 50 guided and 50 manual frames. At the entrance
  draw calls fell from 6,612 to 3,306 with unchanged shaders and geometry.
- No open correctness questions. Measure material submission overhead before
  considering further renderer changes. The callback closes synchronously,
  including when returning a promise. Explicit PNG capture still renders.
- Library version remains 0.4.0. No publication or push. Preserve untracked
  spikes and the separate pending playground scene and its coverage entry.

### Raster frustum culling — 2026-12-26

- SPEC-1120 adds automatic conservative bounds for built-in WebGL2 and
  WebGPU camera draws, including capture and reflections. Raw vertex
  overrides and shadow caster selection keep their existing behavior.
- Ordered groups preserve material order and exploit spatial locality of
  depth-first MDG expansion. The command stream has no explicit invocation
  hierarchy. Interleaved geometry or mixed bones can reduce the savings.
- All ten optional HALCYON and Field Oak comparisons matched full draws
  byte for byte. The inside-tree view drew 239,616 of 408,870 triangles
  in 29 calls after adaptive grouping. Native shadow, surface and effects
  runners passed. See the spec for the complete table and benchmark command.
- Independent review passed. Node 24 npm run check passed with 1,257 tests
  passing and 21 skipped. RND-R219 through RND-R222 have library coverage.
- No open correctness questions. Measure end-to-end frame time before tuning
  thresholds or adding compiler hints. Occlusion and LOD remain separate.
- Local library change only. Version stays at 0.4.0. No push or publication.
  Preserve the pre-existing untracked spike directories.

### Modeler 0.4.0 — 2026-12-25

- Prepared @longknot/modeler 0.4.0 on local main under SPEC-0810. The manifest,
  both root lockfile entries and runtime agree. Dependencies are unchanged.
- Includes contact and PCSS shadows, live pose parameters, first-person camera
  controls, custom surface shaders, planar reflections, auxiliary images and
  post-processing (SPEC-1050 through SPEC-1090). The playground owns the
  showcase pages and tests for SPEC-1100 and SPEC-1110 in its separate checkout.
- Independent specification and conformance reviews passed. Node 24 library
  checks passed with 1246 tests passing and 21 skipped. Workspace traceability
  passed. The installed package passed all five ESM imports, strict TypeScript
  in NodeNext and Bundler modes, GLB export, classic UMD rendering and HDR on
  WebGL2 and WebGPU. Both live README examples restored their initial pose in
  the installed ESM and UMD builds with one mesh upload.
- Verified tarball retained at
  /tmp/modeler-npm-release-8yZkOn/artifacts/longknot-modeler-0.4.0.tgz
  with SHA256 de7764d0d0d891260a61e22f4a8bebbdb4bdfd0d4948088529598bb837533adf.
- No open preparation questions. Publication is a separate owner decision.
  No tag, push or registry write. Four experimental spike directories remain
  untracked. Coordinate the playground revision separately for deployment.

### Modeler 0.3.1 — 2026-12-23

- Synchronized the manifest, both root lockfile versions and runtime VERSION
  for @longknot/modeler 0.3.1 under SPEC-0810. Dependencies are unchanged.
- Independent specification and conformance reviews passed. Node 24 library
  checks passed with 1217 tests passing and 18 skipped. The isolated install
  verified ESM imports, strict TypeScript in both resolution modes, UMD
  rendering and WebGL2 and WebGPU HDR. The installed ESM and UMD builds
  compiled the README examples for local sampling and resampling.
- Verified tarball retained at
  /tmp/modeler-npm-release-aBzygV/artifacts/longknot-modeler-0.3.1.tgz
  with SHA256 e9aff61bc8fa7cb477e1e1c5043562bd2fd737be540213077232e5f993b5279e.
- Local main only. Publication remains a separate owner decision. No tag,
  push or registry write. Three pre-existing spike directories remain
  untracked. No open questions for package preparation.

### Uniform arc-length resampling — 2026-12-23

- SPEC-1030 adds resample(PATH, intervals) inside star and colon iterators.
  It accepts numeric parameter references, component selection, inversion
  and connection suffixes. Keys are cached per source and count in a pass.
  Closed paths omit the repeated site during iteration and retain the closing
  key for playback. The original source and scene clocks remain unchanged.
- ANIM-R075 through ANIM-R079 have 14 focused library tests. Independent
  specification and conformance reviews passed. npm run check completed
  with 1217 tests passing and 18 skipped. Both built formats agreed on
  README geometry at four counts and seven times. An independent check
  over 500 polylines had a maximum coordinate difference below 2e-14.
- Resampling a connected source bakes its resolved keys. Place connect
  after the resampling to enforce links between keys. Changing count can
  change traversal duration. Distance spacing and tangent or transported
  orientation modes remain possible follow-ups. No blocking questions.
- Library-only change on main. Keep version 0.3.0 unchanged until release.
  No publication or push. Three pre-existing spike directories remain
  untracked. Playground gallery edits are separate.


### Local frame sampling and cyclic tracks — 2026-12-23

- SPEC-1020 implements sample(RULE, offset) and sample(RULE, reverse offset)
  with fractional scene-frame offsets. Named cyclic tracks wrap over N − 1
  intervals. Timed reads share keys and keep independent clock bindings.
  Existing index pairing and global playback duration stay unchanged.
- ANIM-R071 through ANIM-R074 have 13 library tests. Independent spec and
  conformance reviews passed. npm run check passed with 1203 tests passing
  and 18 skipped. Both built formats agreed on the README geometry at
  six times. The 72*[rz 5] repeat includes the starting key.
- Compared 86 bone slots at 1153 half-frame positions over 16 seconds in
  Kustvind. A shared cyclic linkage and motor matched the six original
  drives within 1.4e-15. The gallery source was unchanged.
- Keep cyclic tracks out of retained camera/target pairs until a safety
  proof covers repeated intervals. No blocking questions. A future gallery
  edit can adopt the shared linkage. Library-only change on main, version
  0.3.0 unchanged. No publication or push. Three pre-existing intersection
  and sectioning spike directories remain untracked.


### Cubic Bézier profile segments — 2026-12-22

- SPEC-1010 adds BEZIERTO for planar profiles. The command starts at the
  previous point and takes two controls and an endpoint in the current
  frame. It accepts numeric parameters and an optional subdivision count
  of 1 through 256, default 16. The profile budget is 8192 generated samples.
- LANG-R034, IR-R040, EVAL-R028, EVAL-R029 and GEO-R073 have library
  coverage. Independent spec and conformance reviews passed. The full
  library check passed with 1190 tests passing and 18 skipped. Both
  traceability reports were refreshed. The eleven focused cases include
  one-segment seam closure and winding under large translations.
- Rendered the README petal in software WebGL2 using the local UMD build.
  Browser and CPU GLB exports matched byte for byte for all 124 triangles.
- Library-only change on main. Keep version 0.3.0 unchanged until release.
  No publication or push. Sibling work remains separate. No blocking
  questions. A future silhouette intersection experiment can consume
  sampled profiles. Profile union and intersection remain outside SPEC-1010.


### HDR environment lighting and 0.3.0 — 2026-12-21

- SPEC-1000 covers API-R047 and RND-R196 through RND-R199. Independent
  specification and conformance reviews passed. Both raster backends and
  library-created views accept environmentMap with optional images.
  Omit materialPreview for HDR. Automatic fallback keeps both resources.
- Mapped WebGL2 shares the SH and GGX preparation with WebGPU and uses
  texture units 2 and 3. Shared lighting survives context restoration.
  The playground retains the selected renderer and environment controls.
  Both plugin templates provide createEnvironmentMap alongside
  createTextureImages. Only untextured models can switch to tracing.
- Library check passed with 1,179 tests passing and 18 skipped. All 39
  WebGPU suite cases passed with the two native gates enabled. The installed
  package passed strict consumer checks and UMD panorama pixel tests on
  WebGL2 and WebGPU. The runtime, manifest and both lockfile values match
  0.3.0. The package check retained the tarball under
  /tmp/modeler-npm-release-UnYl8H/artifacts/longknot-modeler-0.3.0.tgz
  with SHA256 01bcf002deeb92ceb661cf9ec2b6fc859284dc73ab460ecbe08edd88acd19f02.
- The full playground check passed with 211 tests passing, 17 skipped
  and three adapter tests passing. Running Vitest with two forks avoided
  gallery timeouts during simultaneous checks. Workspace audit passed.
- Eight playground browser cases passed across runs. The demo light probe
  begins after the unrelated starter scene finishes tracing. WebGL2 and
  WebGPU Studio Metals screenshots had normalized mean absolute error
  below 0.00003 on this device.
- Ten plugin package checks and all 17 browser tests passed with the local
  0.3.0 build, including the documented HDR recipe with textures on both
  raster APIs and a successful untextured HDR switch to ray tracing.
- Local library changes only for the commit. Preserve staged and unstaged
  sibling work. No push, publication, CDN or live ChatGPT verification.
  Next coordinate npm publication and deployment of the updated viewers.
  No open implementation questions.


### Studio textures — 2026-12-21

- Verified SPEC-0990 after independent specification and conformance
  reviews. API-R046 and RND-R193–195 bring named base-color images to
  the studio previews. Async creation snapshots images before WebGPU
  acquisition and retains them on WebGL2 fallback. Direct raster options
  use materialPreview with images. Existing image-only profiles remain.
- The playground uses the same raster light intensity with or without
  images. Applying tracer power to WebGPU studio textures washed out
  the quadrant fixture. The original PNG assertions pass on both APIs.
  WebGPU parts now share immutable images and own their individual draws.
- Library check passed with 1,176 tests passing and 18 skipped. Playground
  check passed with 211 passing and 17 skipped plus three adapter cases.
  Six targeted playground browser tests passed. All 38 WebGPU cases
  passed with both native browser gates. The final package and native
  pixel checks also covered the installed async UMD API and textured
  metal under both studio and panorama lighting.
- Both plugin templates accept a local createTextureImages recipe. The
  documented checkerboard rendered on WebGPU and WebGL2. Use white
  basecolor to preserve the image. Tracing is disabled with images.
  Ten plugin package tests and 17 browser cases passed in separate runs.
- Local library commit only. Leave existing staged and unstaged playground
  and plugin work intact. No release, live ChatGPT test or CDN change.
  Next coordinate a library release before deploying the updated viewers.
  Ray-traced image sampling and WebGL2 HDR remain separate. No open
  implementation questions.


### Automatic raster preview — 2026-12-21

- Verified SPEC-0980 covers API-R045 and RND-R190–192. The async factory and
  playground prefer WebGPU raster and support WebGL2 at startup. The
  synchronous createModeler API keeps its WebGL2 contract. Inspect
  view.technology on async views. Production callers keep ownership of
  their canvas, so failures after WebGPU context acquisition are terminal.
- Named, inherited and inline untextured surfaces work without HDR files
  in built-in WebGPU and opt-in WebGL2 studio previews. Lighting is
  approximate. Scene reflections require ray tracing. Custom shader
  inputs, image profiles and legacy geometry keep their prior behavior.
- Independent specification and conformance reviews passed. All 36 WebGPU
  cases passed with the native browser gates, including mixed WebGL2 and
  WebGPU pixels and HDR regressions. Local npm package tests passed for
  ESM, strict types and classic UMD including async material compilation.
- Full checks passed. The library had 1,173 passing tests and 18 skipped.
  The playground had 211 passing tests and 17 skipped plus three passing
  tracer adapter tests. Its catalog passed with a single worker.
- The playground browser tests cover successful startup, mapped scenes,
  missing and stalled adapters, explicit selection and material compilation.
  Both plugin templates show the active renderer in the menu and canvas
  data-backend. Ten package and 17 browser tests passed with local builds.
- Local library changes only for the commit. Preserve existing staged and
  unstaged work in the playground and plugin. No version bump, publication
  or live ChatGPT test. Next release the library and verify matching CDN
  UMD and renderer builds before distributing the templates. No open
  implementation questions. Shader IDs and WebGL2 HDR remain separate.

### Named material composition — 2026-12-21

- Verified SPEC-0970 MAT-R019–022 after independent specification and
  conformance reviews. Material declarations share a program-wide namespace.
  One parent per declaration, chained inheritance and scoped overrides
  lower to existing MATERIAL commands. Names carry no shader identity.
- Both checks passed. Library 1,168 passed and 18 skipped. Playground
  211 passed and 17 skipped plus three passing adapter tests. Six new
  material tests include a 5,000-link chain and imported error locations.
- Compared Studio Metals before and after the palette refactor. The 2,882
  triangles and four material records matched exactly. Native Chrome
  exported identical 1024-pixel WebGPU PNGs. ESM and UMD geometry agreed.
- Local library work only for the commit. The playground sample and its
  provenance hash remain unstaged alongside existing gallery and audio
  work. Preserve the staged Coral Cathedral changes. The sample needs
  this language update when deployed. No outstanding implementation
  questions. Shader-visible IDs and numeric attributes remain future work.

### WebGPU raster antialiasing — 2026-12-21

- Verified SPEC-0140 RND-R189 after independent specification and
  conformance reviews. WebGPU preview and capture now default to 4× MSAA.
  All parts share a depth attachment and resolve once. Set sampleCount to 1
  to reduce GPU memory use. WebGL2 and path tracing are unchanged.
- Library check passed with 1,162 passing and 18 skipped. All 32 WebGPU
  tests passed with native browser tests enabled, including environment
  rendering. Three playground Chrome tests passed for exports, animation,
  textures and scene shaders. Both traceability audits cover RND-R189.
- Native Chrome on NVIDIA showed 4× color and depth at 821 × 621 for
  Cathedral of Light. Compare ../outputs/cathedral-webgpu-1x.png and
  ../outputs/cathedral-webgpu-4x.png. The fixture checks equal interior
  colors, partial edge coverage and identical multipart output.
- Local library change only. No outstanding questions. Include in the next
  release when requested. Preserve the untracked Field Oak spike and the
  playground's staged Coral Cathedral and unstaged Atlantis and Cathedral
  of Light work.

### Synchronized scene audio — 2026-12-21

- Verified SPEC-0960 after independent specification and conformance
  reviews. Version 1 accepts audio resources and root audio tracks in the
  scene entry. The playground owns Web Audio, opt-in playback, track
  editing and portable files. MDG and the root renderer are unchanged.
- Both check suites passed. Library 1,157 passed and 18 skipped.
  Playground 210 passed and 17 skipped plus three passing adapter tests.
  Seven targeted native Chrome cases passed. All four new requirements
  have owner tests and workspace traceability passed.
- Measured stereo playback from the original Atlantis recording in Chrome,
  including a seek to 9.25 seconds and reopening the portable scene without
  another audio request. Verified matching audio bytes and the mobile layout.
  The local portable example is ../outputs/atlantis-audio.scene.json.
- Local changes only. Keep the Atlantis MP3, manifest, sample documentation
  and provenance with the existing uncommitted Atlantis gallery work.
  Preserve the earlier Coral Cathedral stage and untracked Field Oak spike.
  No outstanding implementation questions. Future gallery deployment needs
  the updated scene parser. Spatial audio, synthesis and analysis remain
  deferred for later discussion.

### Parameter editing and playback — 2026-12-21

- Verified SPEC-0710 RND-R153 and SPEC-0070 ANIM-R005 after independent
  specification and conformance reviews. Manual parameter edits preserve
  other overrides. Sliders update immediately and share a 100 ms delay
  before the synchronous preview rebuild. Presets replace the override map.
- Parameter edits hold the last precise playback sample and restore the
  previous play state. Explicit Compile still starts at zero. The library
  ignores stale scheduled ticks while allowing backward seeks and replay.
- Native Chrome passed 12 targeted tests. In Knots, three edits produced one
  rebuild with preset Z and steps retained. The first changed frame after
  resume advanced from 12.55 to 12.56 seconds. Before the timeline fix it
  jumped from 12.55 back to 12.42 seconds.
- Library checks passed with 1,155 tests and 18 skips. Playground checks
  passed with 206 tests, 17 skips and three adapter tests. The initial gallery
  timeout passed in isolation with unchanged limits. Workspace traceability
  and spec lint passed. No open questions or pending implementation work.
- Local changes only. Leave the existing Coral Cathedral stage, unstaged
  Atlantis gallery changes and untracked Field Oak spike separate. A future
  library release can include the scheduler fix.

### Scene shader defaults — 2026-12-21

- Revised SPEC-0950 and SPEC-0320 for the owner-requested preview default.
  The playground now enables assigned scene shaders on open or first
  assignment. The inline checkbox preserves an explicit choice through edits
  and renderer switches. Removing the last binding hides and resets it.
  Library hosts still control shader loading and compilation.
- Native Chrome verified error recovery, removal and placement at 320,
  390 and 1440 pixels. Verified Atlantis from the gallery and portable
  file on both raster backends. Regenerated the Atlantis thumbnail.
- Library checks passed with 1,154 tests and 18 skipped.
  Playground checks passed with 206 tests, 17 skipped and three adapter
  tests. Both independent reviews and workspace traceability passed.
- Keep the existing Coral Cathedral stage and unstaged Atlantis gallery
  changes separate from the UI commit. The Field Oak spike remains untracked.
  Local changes only. No pending implementation questions. Future Atlantis
  features remain deferred for discussion.

### Portable raster shaders — 2026-12-21

- Implemented and verified SPEC-0950 across the library and playground.
  RenderFrame.time follows playback in seconds. WebGL2 supplies optional
  uTime and WGSL exposes state.time in the existing 224-byte layout.
  The scene entry loads shader text explicitly with loadSceneShaders.
- The playground imports, previews, binds, removes and saves shader files.
  Opening a document resets shader consent. The preview uses root bindings.
  Preset shader groups are selectable by library hosts. Ray tracing and
  mapped profiles keep their built-in rendering paths.
- Node 24 passed both full checks and workspace traceability. Library
  tests passed 1,154 with 18 skipped. Playground tests passed 205 with
  17 skipped plus three adapter tests. Real Chrome on NVIDIA verified
  both shader paths, deterministic seeks, capture and error recovery.
- Local proof files live at `../outputs/atlantis.scene.json` and
  `../outputs/atlantis.png`. Open the scene and enable Use scene shaders.
  The original files and gallery remain unchanged by this work.
- Separate local commits only. No package bump, publication or deployment.
  Preserve the pre-existing staged Coral Cathedral changes in the playground
  and untracked Field Oak spike here. No open shader blockers. The remaining
  Atlantis topics are deferred for discussion.

### Modeler 0.2.3 — 2026-12-20

- Prepared the local patch release with attached camera replay (a8451ff),
  WebGL2 base-color images and spherical BALL UVs (ec3a23a). API-R001 and
  API-R034 cover the package name and synchronized version. Dependencies
  are unchanged. Independent specification and conformance reviews passed.
- Node 24 passed npm run check with 1,147 tests passing and 18 skipped.
  Workspace traceability passed. The separate playground last passed 203
  tests and three adapter tests, including the updated Earth and Moon scene.
- npm run test:package verified an isolated install, five ESM entry points,
  GLB export, strict NodeNext and Bundler types, and UMD rendering under
  Chromium with SwiftShader. The verified archive is
  `/tmp/modeler-npm-release-VKGOwj/artifacts/longknot-modeler-0.2.3.tgz`.
  The workspace copy at `../outputs/longknot-modeler-0.2.3.tgz` has the same
  SHA-256 `1746213458b4a1b59965b4904b17f581e00c601834ddf568c97f078bd412875c`.
- Local commits only. No tag, push or npm publication. The playground
  changes remain separate and the Field Oak spike remains untracked.
  Publication awaits the owner's decision. No open implementation issues.

### Gallery additions — 2026-12-20

- Moved Earth and Moon and its two maps into Nature. Added The Harmonic
  Garden to Nature and The Mechanical Weaver to Mechanical. All three have
  rendered thumbnails and open through the category filters in native Chrome.
- Both check suites passed with 1,147 library and 203 playground tests passing,
  plus three adapter tests. Workspace traceability and independent review
  passed. The gallery now has 150 entries. The earlier texture changes remain
  local. No outstanding gallery work or release actions.

### WebGL2 base-color textures and spherical UVs — 2026-12-20

- SPEC-0930 and SPEC-0940 add opt-in WebGL2 Phong image mapping, generated
  spherical coordinates on textured BALL meshes for both raster backends,
  and a separate Earth and Moon gallery demonstration. Existing untextured
  weights, custom shaders and the original From Atom to Galaxy source are intact.
- The playground forwards mixed uploads, caches the initial preview rig and
  preserves raster selection for ordinary texture scenes. The thumbnail
  generator uses a pixel-aligned viewport to avoid fractional cropping.
- Both npm run check suites passed. The library had 1,147 passing and 18
  skipped. The playground had 201 passing and 17 skipped plus three passing
  tracer adapter tests. Run the suites separately to avoid contention on
  timed gallery checks. Workspace traceability covered all seven new IDs.
- Independent review passed after two regression fixes for partial triangles
  and Buffer snapshots. Four targeted native Chrome texture tests passed.
  Verified portable save, reopening and PNG capture of the rotating globe on
  both backends. Its embedded maps match the shipped bytes.
- The npm release remains 0.2.2. Choose a new version before distribution.
  No release, commit or push. Prior camera changes and unrelated untracked
  files remain in place. No open decisions for this slice. Ray-traced
  textures and more advanced optical properties remain separate work.

### Attached camera replay for VS Code — 2026-12-19

- The extension's VSC-R017 regression showed that a one-frame camera riding
  an animated driver held its initial pose with the published 0.2.2 library.
  SPEC-0160 now covers replaying the frame program after sampling the driver.
  The correction is scoped to a single FRAME without a look-at target.
- The new ANIM-R011/027 and EVAL-R026 test reproduced the problem and now
  matches the direct evaluator at and between keys. Full npm run check
  passed with 1,142 passing and 18 skipped. Independent reviews passed.
  The extension's historical rollercoaster smoke test also passed.
- The VS Code snapshot uses the corrected local 0.2.2 build with SHA-256
  `9d6df802fba481aa82e5b26129a39191c813a6af8335050dfb93fb795a180679`.
  This differs from npm. Use a fresh version for a future npm release.
  No publication or push. Existing untracked Field Oak spike left intact.
  No open decisions for the extension update.

### Modeler 0.2.2 — 2026-12-19

- Synchronized the manifest, both root lockfile versions and exported VERSION under SPEC-0100 API-R001. Independent review passed. Dependencies are unchanged. This version includes the native GLB and headless geometry APIs.
- npm run check passed with 1,141 tests passing and 18 skipped. npm run test:package verified an isolated Node installation, ESM and UMD GLB export, strict NodeNext and Bundler types, and software Chromium rendering.
- Verified local tarball `/tmp/modeler-npm-release-qJl0y5/artifacts/longknot-modeler-0.2.2.tgz` with SHA256 `58b0b6feb60feac51181c079394c4adf8873818fcb520a94828155e807a3362f`. Local commit only. Publication, tagging and pushing remain separate. No open questions for the version bump.

### Native GLB and headless geometry — 2026-12-19

- SPEC-0920 is verified. Root compileGeometry(source, options) and view.getGeometry() expose detached world-space triangle snapshots. Root exportGLB(geometry) and view.exportGLB() serialize one pose to a self-contained indexed GLB. The native writer adds 2,342 bytes gzip to the UMD build (75,640 to 77,982 bytes). The Khronos validator is a dev dependency only.
- npm run check passed with 1,141 tests passing and 18 skipped. Both traceability audits passed with all eight new IDs covered. npm run test:package verified an isolated npm installation in Node, strict NodeNext and Bundler types, and equivalent live and headless GLBs in software Chromium. Independent spec and conformance reviews passed.
- The 18,064,088-byte Field Oak file contains 408,870 triangles. Every decoded position matched the third-party capture. Khronos validation reported zero warnings or errors for this file and for robotic-arm poses at 0 and 2.25 seconds. Resampling time zero reproduced the original bytes.
- The library retains version 0.2.1 locally. No publication, push or playground changes. A future release needs a fresh version and rebuilt package. No open questions for static export. It approximates basic PBR materials and excludes textures, UVs and animation tracks. Explicit surface assignments drive grouping, with a single default material for legacy triangles.

### Full-container playground preview and North Pole Toy Factory — 2026-12-19

- Playground 7bebd27 adds the supplied north-pole-factory.mdg unchanged after Happy Christmas Tree. The updated catalog has 143 entries. Playground 1328e4a fills the preview pane in both raster backends and automatic tracing modes under SPEC-0190 RND-R088. Commit the camera aspect only after backend resize succeeds. Explicit fixed tracing presets, raster PNG exports and gallery art retain square framing. Expanded tracing controls scroll to keep the scene visible.
- Chromium with SwiftShader verified the Christmas search, animation playback and the factory at eight seconds through desktop, portrait and phone resizes. Four raster browser tests passed, including circular projection, failed compilation recovery and PNG export. The full-size tracing resize test needed a longer software-rendering wait for download. It passed with a 1140 × 449 capture, DPR change, expanded controls, rejected resize recovery and backend switching.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 194 passed and 17 skipped plus three passing adapter tests. Verified 128-sample startup at DPR 1 and 2 in separate runs with extra time for software rendering. The optional browser tests retain the usual 30-second waits, which can time out on SwiftShader. No library runtime changes. Local commits only. Deployment remains separate.

### Modeler 0.2.1 — 2026-12-18

- Bumped @longknot/modeler to 0.2.1 under SPEC-0100 API-R001. The package manifest, both root lockfile versions and exported VERSION agree. Dependencies are unchanged.
- Node 24 npm run check passed with 1,131 tests passing and 18 skipped. npm run test:package verified all five ESM entrypoints, strict NodeNext and Bundler types, and UMD rendering in Chromium with SwiftShader. The fresh installation also played Vanguard through 289 seeks with one geometry upload and exact loop closure on a mock backend.
- Published the verified tarball to npm with public access. The registry reported 0.2.1 as latest and its SHA-512 integrity matched. After propagation the public download matched the local tarball byte for byte (SHA256 0ab52a40c4ebf3972fdfe03f243dd0023b44e25935c50e53c46b9614979c228a). No Git tag or push.

### Vanguard radial engine — 2026-12-18

- Playground 34e2e8c replaces the 14 motion tables in mechanical/vanguard.mdg with bore intersections and radial projection for rod orientation under SPEC-0830 and SPEC-0890 through SPEC-0910. The source shrank from 38,433 to 13,222 bytes. Throw ranges from .25 to .48 with the original .45 default. The 96 Hz mechanism drives three turns in 12 seconds.
- At 2,305 times per throw for the default and both extremes, the maximum rod joint mismatch was below 0.000001 engine units. Loops closed exactly with one geometry upload per compile. Default positions, normals, colors and bone indices matched the original buffers byte for byte. Original 24 fps pose positions matched within 0.00000031 engine units. Between those frames the finer sampling changed positions by up to 0.000327 units.
- Chromium with SwiftShader loaded the Mechanical card, exercised Throw and resumed playback. Verified ../vanguard.mp4 outside both repositories at 1080×1080, 120 frames at 30 fps. Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 192 passed and 17 skipped plus three passing adapter tests. No open decisions or outstanding implementation tasks. Local commits only.

### Gallery curation and Text category — 2026-12-18

- Playground e547eaf removes 14 samples and their unused previews under SPEC-0830. The gallery now has 142 entries. The Experimental Branching Coral was removed and the Biology version remains. Frozen fixtures are unchanged.
- The three font samples now live under `text/`. Chromium with SwiftShader confirmed all three opened from the Text filter and their previous flat `?sample=` links. The Pages smoke test verified 142 manifests and 439 built URLs at each mount.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 192 passed and 17 skipped plus three passing adapter tests. No open decisions or further implementation tasks. Local commits only. Deployment remains separate.

### Procedural Ribbon — 2026-12-18

- Playground 01fa068 adds experimental/procedural-ribbon.mdg and gallery assets under SPEC-0830. This static trefoil combines all five SPEC-0910 selectors at 721 indices. A one-key delay converts positions to ALINETO displacements. The winding projection controls taper and tilt. Generic weights carry UV plus native H/L tints without an external texture.
- Checked all three presets and three parameter extremes against the analytic path and expected widths. Each mesh had 28,800 nondegenerate triangles. The seam closed within 5e-15, with V wrapping from 1 to 0. No transverse triangle intersections were detected. Chromium with SwiftShader loaded the Experimental entry, switched presets and orbited the scene. The 2160 × 2160 preview is ../procedural-ribbon.png outside the repositories.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 206 passed and 17 skipped plus three passing adapter tests. No open decisions. Requires library cf885e3 or later. Local commits only.

### Robotic Arm — 2026-12-18

- Playground aa7b9c1 adds motion/robotic-arm.mdg under SPEC-0830. Two distance connections scan opposing arcs with exchanged radii. One locates the elbow and the other gives the forearm direction. The wrist follows a prescribed transfer and release cycle. The cell follows the transfer path independently while the jaws open and retract.
- At 1,921 times each for the three presets and two additional length extremes, the elbow stayed on one branch, all loops closed, the wrist paths matched and each compile used one geometry upload. The sampled guides gave a maximum joint mismatch below 0.000011 model units. Keep the target inside the two-link workspace and within the authored guide arcs when editing.
- Chromium with SwiftShader switched all presets in Motion and resumed playback. Verified ../robotic-arm.mp4 at 1080×1080, 240 frames at 30 fps. This preview stays outside the repositories.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 205 passed and 17 skipped plus three passing adapter tests. No open decisions. Requires library cf885e3 or later. Local commits only.

### Lissajous Drawing Machine — 2026-12-18

- Playground 5118923 adds motion/lissajous-drawing-machine.mdg and its gallery assets under SPEC-0830. Two projected slides drive the ink by index and the pen by time. The default 2:3 loop lasts six seconds. FigureEight, ThreeByFour and Circle demonstrate other frequency and phase settings.
- All four presets and a 5:4 stress case matched the ink centers at 1,441 keys, closed the loop to within 1e-6 and used one upload each. Chromium with SwiftShader opened the Motion entry, switched presets and resumed playback. Verified ../lissajous-drawing-machine.mp4 at 1248×864, 180 frames at 30 fps. This local preview stays outside the repositories.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 204 passed and 17 skipped plus three passing adapter tests.
- No open decisions. Deploy with library cf885e3 or later for SPEC-0910. No publication or engine changes.

### The Infinite Clockwork in the gallery — 2026-12-18

- Playground 25d1164 uses position(PIN) for the crank and rotation(SWING) for the projected pendulum. The existing mechanical/infinite-clockwork.mdg is eight lines shorter. Regenerating the preview changed only the source hash in gallery provenance.
- Compared with playground 7034a80 at 2,049 times over 32 seconds, crank matrices matched exactly. Only the pendulum matrix changed, by at most 5.23e-7 per element. Both versions used one geometry upload. Chromium with SwiftShader loaded the Mechanical entry, rendered at 12, 18.5 and 19.5 seconds and resumed playback.
- Both npm run check suites and workspace traceability passed. Library results were 1,131 passed and 18 skipped. Playground results were 203 passed and 17 skipped plus three passing adapter tests.
- No open decisions. Deploy the gallery with library cf885e3 or later for SPEC-0910 support. Local commits only, no publication.

### Track component selectors — 2026-12-18

- SPEC-0910 verified after independent reviews. MDG iterators accept rotation, position, scale, color and weight on a named track. Resolve the track first, select the component, invert if requested and then apply suffix links. Rotation preserves quaternion orientation. Varying color or weight on geometry still requires dynamic.
- Ten new tests cover ANIM-R067 through ANIM-R070. Both npm run check suites passed. Library results were 1,131 passed and 18 skipped. Playground results were 203 passed and 17 skipped plus three passing adapter tests. Workspace traceability passed.
- Playground 7034a80 uses position(SWING) for the cursor and rotation(SWING) for the pendulum. Compared with the original ../projected-pendulum.mdg, all four bone matrices matched exactly at 513 times over four seconds with one geometry upload per version. Chromium with SwiftShader matched three previous screenshots byte for byte and resumed playback.
- No open questions. Deploy the library with SPEC-0910 alongside the updated gallery. npm 0.2.0 predates these selectors and closest-point projection. Local commits only, no version bump or publication.

### Projected Pendulum in the gallery — 2026-12-18

- Playground 330c706 adds motion/projected-pendulum.mdg next to Pendulum under Motion. The source matches ../projected-pendulum.mdg byte for byte. The original Pendulum and Infinite Clockwork are unchanged. Existing SPEC-0660 and SPEC-0830 registry checks cover this addition.
- Chromium with SwiftShader decoded the new 192 px thumbnail, opened the sample via Motion search, rendered at 0, 0.5 and 1.5 seconds and resumed playback on its four-second timeline. Both repositories passed npm run check and workspace traceability passed.
- No open decisions. For deployment use a library revision with SPEC-0900 one-argument connect support (b5d6b02 or later on main). Local commits only, no publication.

### Closest-point guide projection — 2026-12-18

- SPEC-0900 verified after independent reviews. Omit the radius in connect(GUIDE) to project onto the nearest point of the open sampled guide. Earliest traversal wins ties. A supplied zero still requires coincidence. The README includes a pendulum with a fixed pivot.
- Seven new tests cover ANIM-R064 through ANIM-R066, including crossed guides, distant drivers and out-of-order retained seeks. npm run check passed with 1,121 tests passing and 18 skipped. Workspace traceability passed.
- Standalone ../infinite-clockwork-projection.mdg keeps the pivot stationary with maximum angular error below 1.4e-13 degrees at 513 keys. The driver follows chords between keys. Compared to the gallery quaternion version, only the pendulum matrix changed above 1e-12 across 2,049 times. Both used one upload. Rendered ../projected-pendulum.mdg to ../projected-pendulum.mp4 with SwiftShader.
- No open decisions. Gallery files unchanged. The new operator requires a build after npm 0.2.0. No version bump, push or publication.

### Modeler 0.2.0 — 2026-12-18

- Updated @longknot/modeler from 0.1.3 to 0.2.0 under existing SPEC-0100 API-R001, synchronizing package.json, both root lockfile versions and the exported VERSION. Dependency versions are unchanged.
- Node 24 npm run check and npm run test:package passed. SPEC-0810 verification installed the tarball in a fresh project, checked all five ESM entrypoints and strict NodeNext and Bundler types, and rendered the UMD bundle in software Chromium. The installed package also ran the gallery's Infinite Clockwork through 961 seeks with one upload in a mock backend.
- Verified tarball SHA256 67c77ecb65edc26e3dd101b76a9480d695ec05bff1c92d69eb5c9db9054fd36e. Published the verified tarball to the public npm registry. The registry confirmed 0.2.0 as latest with matching SHA-512 integrity. Public tarball requests still returned HTTP 404 when the owner ended monitoring. Check download availability if needed. Do not republish this version. No Git tag or push.

### Infinite Clockwork gallery update — 2026-12-18

- Playground 4da9ada updates the existing Mechanical entry in place, as requested. The source matches ../infinite-clockwork-connect-pendulum.mdg (55,823 bytes) and includes the pending camera spline. The preceding working source matches ../infinite-clockwork-spline-24.mdg. The related preview and catalog edits are included. No new library behavior or requirements.
- Regenerated the gallery preview and provenance under SPEC-0660 and SPEC-0830. Chromium with SwiftShader found one matching card, decoded its 192 px thumbnail, compiled the 32-second tour, sought to 20.44 seconds and resumed playback. Both repository checks and workspace traceability passed.
- No open decisions. When deploying, the playground Pages workflow needs a library revision with native connect support (a87ebd2 or later on main). Local commits only. No push or deployment.

### Quaternion regulator in the Clockwork experiment — 2026-12-17

- Standalone ../infinite-clockwork-connect-pendulum.mdg preserves the prior connected scene except for SWING and TICK. The two tracks shrank from 19,452 to 833 bytes. Full source is 55,823 bytes. The escape wheel repeats its 16-pose beat. The pendulum starts at center, using symmetric inverse rotations composed 64 times per phase to limit drift.
- Compared 513 poses per track. Maximum pendulum orientation difference from the table was below 0.000005 degrees. Escape wheel difference was below 1e-12 degrees. At 2,049 full-scene times all 27 bone matrices matched within 8e-8 per entry. Each scene used one upload.
- Exported ../clockwork-regulator.mp4 as a four-second close-up using Chromium with SwiftShader. In four 480×480 camera tour comparisons at 18.25, 19.625, 20.4375 and 21.875 seconds, at most one channel of one pixel changed by one level per frame. Library npm run check passed. Existing verified animation and inverse semantics suffice. No new requirements or runtime changes.
- No open decisions. Leave the working gallery original and its pending changes intact. The combined experiment and preview are standalone workspace files available for comparison. No publishing.

### Infinite Clockwork linkage with connect — 2026-12-17

- Playground d377215 adds Clockwork Linkage to Motion under existing SPEC-0660 and SPEC-0830 registry checks. Uses SPEC-0890 with no engine changes. The first constraint locates the piston. In crank coordinates a second connection to a radial arc supplies the third vertex of an equilateral triangle. Undo 60 degrees to orient the rod. Inverse tracks mirror the other linkage.
- At crank radii .30, .56 and .64 over 2,881 times per cycle, maximum sampled joint gap was below 7e-6 local units and each run used one geometry upload. Chromium with SwiftShader verified slider changes and playback. The three-second preview is ../clockwork-linkage.mp4.
- The separate ../infinite-clockwork-connect.mdg copy reduces the working gallery source from 134,449 to 74,442 bytes. Over all 513 original key times the largest absolute bone matrix entry difference was below 5e-7. The full copy also ran for 961 seeks with one upload. Sampling is approximate between keys.
- Both npm run check suites and workspace traceability passed. Library reported 1114 passed and 18 skipped. Playground reported 202 passed and 17 skipped plus three passing adapter cases.
- No open decisions. If requested, consider adopting the linkage in the gallery original. Preserve the existing uncommitted Infinite Clockwork work. The full copy and MP4 are workspace artifacts. Local commits only, no publication.

### Native distance-constrained tracks — 2026-12-17

- SPEC-0890 adds contextual `: connect(GUIDE, length)` to named drivers. Independent specification and conformance reviews passed. All five requirements have coverage in 12 new tests. The README crank example also ran against the built ES library for 361 seeks with one upload.
- A single linked star and empty FRAME forward driver timing. Solve after sampling the driver, including retained seeks. The first intersection on the open sampled guide supplies the pose. Branches may jump. A missed link reports ANIM-E008 before submission and a later valid seek can recover. Rod alignment remains separate.
- Playground b86bf9d adds Connect Two Paths in Motion. At Reach 1.05, 1.2 and 1.4, maximum distance error over 193 times per setting was 4.45e-16 or less. Each 481-render mock run used one upload. Verified playback and parameter changes in Chromium with SwiftShader. Exported a four-second preview at ../connect.mp4.
- Both npm run check suites and workspace traceability passed. Library reported 1114 passed and 18 skipped. Playground reported 201 passed and 17 skipped plus three passing adapter cases.
- No open decisions. Use a library build containing SPEC-0890 for the next playground deployment. Preserve unrelated uncommitted Infinite Clockwork work. Local commits only, no publication.

### Distance-constrained track sampling spike — 2026-12-17

- Isolated experiment in `spikes/connect` only. A prototype adapter accepts one final `rule OUT * A : connect(B, radius) { FRAME {} }`. No production grammar or runtime changes. The guide supplies its first intersection in path order and the destination orientation.
- Built the standalone `../connect-demo.html` and tested all five examples, reversal, error recovery and playback in Chromium. Spike checks, strict TypeScript checks and library `npm run check` passed. See the spike README for reproduction.
- Over 193 crank samples the live maximum distance error was 8.88e-16 versus 0.00030646 when interpolating solved keys. The driver still follows chords. Applying an offset after rotation sampling gave a maximum analytical height error of 1.33e-15.
- Before promotion decide how to represent a live origin, handle missing hits and branch changes, and integrate with retained playback. A production change needs an approved specification. Local work only. Preserve existing playground edits.

### Crank-slider closure — 2026-12-17

- Playground 224cc80 adds Crank Slider to Motion using SPEC-0880 and existing SPEC-0660 and SPEC-0830 gallery coverage (RND-R139 and RND-R176). No engine changes. The crank and rod share a pivot. The piston and rod orientation use coefficients fitted offline for radius .56 and length 2.18.
- Over a three-second cycle at 960 Hz, the crank gap was zero and maximum sampled piston gap was 1.232e-7 or less. Checked half-cycle shift, loop closure and one upload over 721 mock renders. Chromium verified playback. Parent workspace files mdg-quaternion-motion.md, linkage-closure.html and crank-slider.mp4 contain measurements, a comparison and the SwiftShader preview.
- Both checks and workspace traceability passed. Library reported 1102 passed and 18 skipped. Playground reported 200 passed and 17 skipped plus three passing adapter cases.
- No open decisions. A possible next experiment is varying the ratio and testing coefficient sensitivity. Preserve the existing uncommitted Infinite Clockwork work. Local commits only.

### Fourier heart — 2026-12-17

- Playground fbf97ec adds Fourier Heart under existing SPEC-0660 and SPEC-0830 gallery coverage (RND-R139 and RND-R176). The sample uses relative turns and fixed Fourier coefficients computed offline. No engine changes.
- Against 4096 samples of the mirrored cubic path documented in the MDG, maximum deviations for one, four and eight arms were 23.75%, 5.37% and 0.71% of width. Verified 361 guide points per preset against the Fourier sum and sampled tip alignment and joint continuity. Each mock playback uploaded once over 721 renders.
- Chromium verified all presets and playback. The parent workspace contains fourier-heart.mp4 and fourier-heart-comparison.mp4 rendered with SwiftShader. Library and playground checks passed (1102 and 199 tests respectively, plus three adapter cases). Workspace traceability passed.
- No open questions. An asymmetric outline with complex coefficients would test generalization. Existing Infinite Clockwork work is uncommitted. Local commits only.

### Fourier epicycles — 2026-12-17

- Playground 43ffdb4 adds Fourier Epicycles with three rotating arms, a shared indexed guide and timed playback under SPEC-0880 and existing SPEC-0660 and SPEC-0830 coverage (RND-R139 and RND-R176). No engine changes.
- For six configurations, checked 361 guide points against the Fourier sum and sampled tip and marker positions against the close-key interpolation formula within 6e-15. Each mock playback uploaded once over 721 renders. Chromium verified all three presets and playback. The parent workspace contains epicycles.mp4 and epicycles-comparison.mp4 rendered with SwiftShader.
- Both checks and workspace traceability passed. Playground reported 198 tests passed and 17 skipped plus three passing adapter cases.
- No open questions. An optional next experiment is fitting Fourier coefficients to a specific outline. Existing Infinite Clockwork work is uncommitted. Local commits only. Use a library build with inverse tracks for deployment.

### Trochoids — 2026-12-17

- Playground d8be336 adds the Motion sample Trochoids. Three presets share the same timed and indexed rotation tracks under SPEC-0880 and existing SPEC-0660 and SPEC-0830 gallery coverage (RND-R139 and RND-R176). No engine changes.
- Checked all 361 guide points and sampled the moving tip and upright marker for all 17 integer speeds. Maximum coordinate error was below 5e-15. Each mock playback uploaded once over 721 renders. Chromium verified all presets and playback. The parent workspace has trochoids.mp4 and trochoids-comparison.mp4 rendered with SwiftShader.
- Library and playground checks and workspace traceability passed. Playground reported 197 tests passed and 17 skipped plus three passing adapter cases.
- No open questions. An optional next experiment is adding a third rotating arm. Existing Infinite Clockwork work is uncommitted. Local commits only. Use a library build with inverse tracks for deployment.

### Elliptical orbit — 2026-12-17

- Playground 139db5c adds Elliptical Orbit with an adjustable second arm and indexed guide. It uses SPEC-0880 under existing SPEC-0660 and SPEC-0830 gallery coverage (RND-R139 and RND-R176). No engine changes.
- Verified all 64 guide points and 241 tip and marker positions for four lengths including equal arms. Maximum coordinate error was below 3e-15. The mock backend uploaded once for 241 renders. Chromium verified the parameter and playback. The parent workspace contains elliptical-orbit.mp4 rendered with SwiftShader.
- Library check passed with 1102 tests and 18 skips. Playground check passed with 196 tests and 17 skips plus three adapter cases. Workspace traceability passed.
- No open questions. An optional next experiment is unequal angular speeds. Existing Infinite Clockwork work is uncommitted. Local commits only. Use a library build with inverse tracks for deployment.

### Cosine slider motion study — 2026-12-17

- Playground 2cc3fa7 adds a Motion gallery sample showing how two counter-rotating offsets produce horizontal translation with a fixed orientation. It uses SPEC-0880 inverse tracks and existing gallery coverage under SPEC-0660 and SPEC-0830 (RND-R139 and RND-R176). No engine changes.
- Across 241 timestamps the slider and its upright marker matched the analytic positions within 2e-15 world units. The mock backend recorded one geometry upload. Chromium verified gallery navigation and playback. The two-second SwiftShader preview is in the parent workspace as cosine-slider.mp4.
- Library check passed with 1102 tests and 18 skips. Playground check passed with 195 tests and 17 skips plus three adapter cases. Workspace traceability passed.
- No open decisions. A possible next experiment is elliptical motion using unequal offsets. Existing Infinite Clockwork changes remain uncommitted. Local commits only. Deploy with a library build that supports inverse tracks.

### Inverse track clauses — 2026-12-17

- SPEC-0880 verified with independent reviews. Both `* ~T` and `: ~T` invert transforms in forward order. Timed attachments invert after sampling. Indexed uses only check consumed keys. Singular scales report ANIM-E007. Existing renderer limits apply.
- Six new tests. Library check passed with 1102 tests and 18 skips. Playground check passed with 194 tests and 17 skips plus three adapter cases. Chromium verified playback and the Motion filter. All 33 pendulum orientations matched within 8e-16 up to sign.
- Playground 5ab8e87 includes only the rewritten pendulum and its checksum. Existing Infinite Clockwork work is still uncommitted. No open decisions, no pushes or npm publication. When releasing, deploy the updated library with the new sample.

### Motion gallery pendulum — 2026-12-17

- Playground commit 3d3170f introduces Motion with a two-second pendulum composed from four uniform rotations. Editorial addition under SPEC-0830 and SPEC-0660. No engine or fixture changes.
- Chromium with SwiftShader verified the Motion filter, preview, URL and playback. All 33 generated poses were checked against a cosine swing with maximum orientation deviation below 0.013°. Playground check passed with 194 tests, 17 skips and three adapter tests. Library check passed with 1096 tests and 18 skips after unsetting the browser override for the default launcher tests. Workspace traceability passed.
- The owner's existing Infinite Clockwork MDG edit remains untouched. Its regenerated gallery metadata and thumbnail are separate uncommitted changes alongside that edit. Pendulum commit independently matches the tracked sources. No push or deployment. No open questions. Next optional example is the cosine slider.

### Timed spline tracks — 2026-12-17

- Implemented and verified SPEC-0870 (ANIM-R051–054). The requested timed FRAME syntax supports both camera motion and geometry iteration. Cubic Hermite positions and aligned normalized quaternion interpolation bake into ordinary fixed-rate tracks. Iteration is uniform in time. Keep key times on sample boundaries for exact hits.
- Independent specification and conformance reviews passed. Seven new focused tests passed. Library check passed with 1096 tests and 18 skips. Chromium with SwiftShader rendered the README camera and compared six frames of the original and trial Clockwork scenes. All 513 trial poses were checked numerically. A mock backend recorded one upload during the seek sweep.
- Library changes only. A separate trial file infinite-clockwork-spline.mdg was left in the parent workspace, outside the repositories. Gallery remains unchanged. No publication or deployment. Next step is owner review of camera feel before adopting a reduced route. No open implementation questions.

### Two animated gallery additions — 2026-12-17

- Playground commit 5eac47a adds The Infinite Clockwork under Mechanical and The Temple of the Seven Rays under Sacred Geometry. Both use the supplied sources and generated previews. SPEC-0830 covers editorial additions. No runtime or fixture changes.
- Independent review passed for RND-R139 and RND-R176. Both scenes compiled and each search matched one card in its category. Library and playground checks passed (1089 and 193 tests respectively, plus three adapter tests). Workspace traceability passed. Pages verified 143 manifests and 442 URLs at both mounts with SwiftShader.
- Local commits only. No open questions. Next step is owner review before deployment. Preview checks cover the opening frames only.

### Horizontal gallery category chips — 2026-12-16

- Replaced the gallery category dropdown in playground 977f879. The chip row retains single selection, catalog order and the search query. All resets the category. The header keeps the existing overall count. Short mobile pages can scroll to keep both the gallery and preview usable.
- Independent SPEC-0660 review and conformance passed for RND-R140 and RND-R143. All seven gallery and pane browser cases passed. Chromium with simulated touch showed 208 CSS pixels of card space at 320×568, 375×667, 390×844, 740×390 and 800×540. Physical devices were not tested.
- Library check passed with 1089 tests and 18 skips. Playground check passed with 191 tests, 17 skips and three adapter tests. Workspace traceability passed. No library runtime changes or open decisions. Local commits only. Next step is owner review of the interaction before deployment.

### Indexed gallery previews — 2026-12-16

- The owner requested faster cold gallery browsing. Playground commit 66e089e includes Sunbreak and Highmere, the indexed catalog, 141 hashed WebPs and incremental generation. The gallery loads cards from metadata and starts previews within 200 CSS pixels of the grid. Legacy catalogs and portable scene PNGs remain supported.
- Independent SPEC-0660 review and conformance passed for RND-R139 and RND-R143. Library check passed with 1089 tests and 18 skips. Playground check passed with 191 tests, 17 skips and three adapter tests. Six separate gallery browser cases, Pages at both mounts and workspace traceability passed. The focused gallery rerun includes the final blank-tag regression.
- Cold local Chromium at 1440×900 fetched 11 catalog, manifest and preview responses totaling 134330 decoded bytes, down from 143 and 4751905 bytes including the initial model manifest. All WebPs decoded at 192×192. A second index run produced identical output. These measurements exclude the rest of the application and do not predict network timing.
- The library contains only the spec and handover change. No push or deployment. No open issues. For future metadata changes run npm run gallery:index in the playground. Model changes still need rendered preview generation. Ship the thumbnails directory with the index.

### Binary MP4 frame delivery — 2026-12-15

- The owner requested faster local video exports. SPEC-0860 adds EXP-R012 and EXP-R013. The skill sends PNG blobs from the browser over a private IPv4 loopback connection and captures at most one frame ahead of the encoder. No CLI, rendering engine, dependency or output setting changes.
- Independent spec and conformance reviews passed. Node 24 `npm run check` passed with 1,089 tests passing and 18 skipped. All ten video tests passed in both native Chrome on NVIDIA and Chromium with SwiftShader. An early encoder exit preserved the diagnostic and left no partial output.
- A four-second Sakura clip at 960×960 and 24 fps matched the previous MP4 byte for byte. Elapsed time dropped from 22.87 s to 14.03 s in one native run. Performance depends on the system and scene.
- Local library commit only. No pending task or open question. The browser must reach the ephemeral loopback port, including across Windows and WSL for native mode.

### Relaxed sweep checks by default — 2026-12-15

- The owner chose relaxed per-triangle checks for retained LINETO sweeps when the scene setting is absent, including older serialized scenes. Use `rigidchecks strict` to enforce the former margins. Thin faces can flicker or shade differently. Other validation remains active.
- Updated IR-R039 and ANIM-R050 semantics. Independent reviews and Node 24 `npm run check` passed with 1,083 tests passing and 18 skipped. Tests cover both relaxed paths, strict rejection, mode reset, mixed partitions and preserved guards.
- In headless Chromium WebGL2 with SwiftShader, the unchanged Rainforest Pool produced identical PNGs to the previous explicit relaxed captures at 0, 5, 12 and 5 seconds. The rigid-groups and solar-hierarchy fixtures matched strict PNGs at three poses each.
- Local library commit only. No pending task or open decision. External models unchanged.

### Opt-in rigid sweep checks — 2026-12-15

- Added `rigidchecks relaxed` to admit nearly collapsed LINETO faces under rigid animation. Omitted or explicit `strict` keeps all checks. Group precision, sweep, dependency and capacity guards remain active. Thin faces can flicker or shade differently.
- LANG-R033, IR-R039 and ANIM-R050 passed independent review and library traceability. Node 24 `npm run check` passed with 1,080 tests passing and 18 skipped.
- Headless Chromium WebGL2 with SwiftShader rejected the original Rainforest Pool under strict checks and rendered the in-memory relaxed version at 0, 5 and 12 seconds. Seeking back to 5 produced byte-identical PNG output. The external model is unchanged.
- Local library commit only. No pending implementation tasks. Keep strict as the default pending owner review of visual quality and compatibility.


### Video export skill — 2026-12-14

- Added `modeler-video` for self-contained MDG animations and camera turntables under SPEC-0860. The CLI samples the local WebGL2 renderer by frame index, streams PNGs to FFmpeg and verifies the H.264 MP4 with ffprobe before publishing to a new path.
- The independent conformance review passed. OpenCode discovered the skill in the library, the workspace and an isolated export. The Node 24 library check passed 1,075 tests with 18 optional cases skipped. Both traceability audits cover EXP-R009 through EXP-R011 and GOV-R011.
- Ran the opt-in export tests with native Chrome on NVIDIA and with SwiftShader. Decoded a moving model and an orbit and tested compilation failure. Visually checked the first, middle and last frames of a six-second Industrial Harbor clip at 960×672 and 24 fps.
- Local library commit only. The npm dry run matched the previous package. No open questions or pending video work. For future verification build the bundle and follow SPEC-0860 with FFmpeg and ffprobe installed. Keep the optional integration independent of playground samples.


### Repository-owned development guidance — 2026-12-14

- Moved the agent contract, 13 development skills, seven commands and three reviewers into this repository under SPEC-0850. The workspace uses relative links documented in `AGENTS.md`. The plugin and loop controls remain separate.
- Audited instructions against the current specs, including verified modules, backend bone limits, strict retention, export behavior, test ownership and autonomous approval. Independent spec and conformance reviews passed.
- OpenCode discovered all entries and retained reviewer permissions from the library, the parent and an isolated Git archive. The rebuilt npm dry run matched the previous package checksum and file list.
- Both Node 24 checks passed. The library passed 1,072 tests and the playground passed 181 plus three adapter cases. Each skipped 17 optional cases. Workspace traceability passed including GOV-R011 and GOV-R012.
- Local library commit only. No pending migration tasks or open questions. Keep future changes in the library checkout. Parent links are local and require the target revision to contain the guidance. Preserve any existing parent configuration when setting up a new workspace.

### Playground checkout rename — 2026-12-14

- Renamed the sibling checkout to modeler-playground. SPEC-0790 and SPEC-0800 retain webapp ownership and require the new path for CLI audits and Pages builds. A stale webapp checkout cannot supply evidence.
- Both Node 24 checks passed. Library passed 1,070 tests and playground passed 178 plus three adapter cases. Each skipped 17 optional tests. Combined evidence matches the prior matrix after path substitution and sorting. SwiftShader verified both Pages mounts with 129 manifests and 271 URLs each.
- Local changes span both repositories. No push or deployment. Next, make the library revision available before the playground workflow uses it and check any MODELER_REF pin. No open questions.

### Editable gallery and stable regression fixtures — 2026-12-14

- Objective: allow gallery artwork edits/removals without freezing names, category counts or design details in conformance tests; retain traceability and engine/UI behavior coverage.
- Completed: SPEC0830 Verified after independent spec/conformance review. Retired17pure artwork specs plus sample-only declarations in historical0840;0630 loading/race/control requirements remain active. Unique geometry/font/dynamic/rigid/material witnesses moved to library fixtures. Browser features use a frozen34-entry fixture catalog and unique temporary builds with TAP output; native gates remain. Live acceptance audits all129registry entries/resources/compilation plus exact catalog/provenance, hashes and PNGs. Generator prunes unregistered provenance. Removed unused artistic baselines.
- Corrective finding: new live compile smoke exposed train-on-track ANIM-E005. Explicit SCENE dynamic ownership fixes actual wrapper compilation; authored design retained, thumbnail/provenance regenerated and visually inspected. Removed stale unregistered animation/glyph-profile provenance. File-upload-only animation fixture also has explicit dynamic ownership. No engine/API runtime changes.
- Evidence: /tmp/modeler-sample-library-check.log full Node24 gate1070pass17existing optional skips, builds/declarations; /tmp/modeler-sample-webapp-check.log178pass17existing optional skips plus3adapter cases. /tmp/modeler-sample-browser.log6native Chromium159 NVIDIA/Pascal fallback=false feature cases pass0skip; /tmp/modeler-sample-native-gate.log both actual gated editor wrappers pass. /tmp/modeler-sample-metallic-focused.log strict migrated witness passes. /tmp/modeler-sample-pages.log identical production artifact passes / and /modeler-playground/,129manifests271URLs each, UMD render/fonts/icons/links. All487active IDs have designated-owner evidence;67Superseded IDs remain historical. Default optional skips are not claimed as execution.
- Decisions: named gallery art is editorial content; preserve active engine/UI thresholds on versioned test fixtures. Image bytes/resources are loaded in CPU acceptance; native tests retain actual texture decode/render coverage. Production builds/Pages remain live; fixtures are never refreshed from live art during checks. See plans/0830-gallery-test-isolation.md for the migration map and evidence.
- Next/open questions: no open questions. Future gallery edits should regenerate metadata/thumbnail/provenance; removals must update registry/catalog/provenance. App-specific default-model dependencies (for example the pathtracer startup default) can still reveal real runtime bugs and are outside this test-isolation change. Full optional browser suite was not run; selected native witnesses were.
- Repo state/cautions: significant verified library/webapp changes committed locally; no push, release, legacy or loop-control edits. Preserve pre-existing owner City/rollercoaster historical handover and SPEC0660 asset-maintenance notes outside the library commit. Shared root conformance skill documents0830. Both repositories retain strict traceability; current library check is self-contained.

### Strict retained geometry — 2026-12-14

- Objective: enforce the owner's rule that geometry rebuilds only under explicit dynamic ownership, while retaining articulated rigid meshes and mixed-scene siblings.
- Completed: strict compiler admission with ANIM-E005 instead of implicit rigid fallback; common-root static taper/twist/profile/BALL baking; separate absolute bindings for hierarchical moving pieces; mixed ordered rigid/dynamic partitions; optional RenderBackend.uploadParts on WebGL2 and WebGPU raster; transactional resource adoption and coherent pose/time/progress on update failures. Only dynamic meshes rebuild or replace GPU resources. STL bakes current parts; capture shares ordered depth. WebGL recovery preserves parent dimensions; WebGPU uses one parent device-loss subscription.
- Governance: SPEC0820 ANIM-R046–049, RND-R175 and API-R037 approved under ADR0009 after independent spec review, then Implemented and Verified after independent conformance review. Companion fallback contracts explicitly superseded before code. Existing reference tests now explicitly mark CPU-rebuilding fixtures dynamic; output/numeric tolerances remain. Root animation-timeline guidance also reflects the strict rule.
- Evidence: /tmp/modeler-strict-check.log exit0: 1051 tests pass, 17 existing optional skips; types/lint/spec/traceability, ESM/UMD/declarations pass. Aster fixture has 500,352 triangles / 1,501,056 vertices, one moving binding and zero evaluator/build/vertex uploads across post-compile seeks. /tmp/modeler-strict-browser-final.log exit0: native Chromium159 NVIDIA/Pascal fallback=false, WebGL2 + WebGPU mixed captures across shuffled seeks, shared depth, equal-depth draw order and deterministic STL. Final spec/local-coverage checks pass in /tmp/modeler-strict-final-metadata.log. Its additional workspace-wide audit fails for pre-existing externally owned webapp RND-R096/R097 (SPEC0360); the overall workspace audit is not green and those sample-contract gaps remain outside this engine task. Independent reviewer corrected and rechecked pruning/selector provenance, empty path boundaries, extent precision, additive endpoints, collector annotations and device lifecycle.
- Decisions/limits: dynamic permits rebuilding but does not force it. Mixed evaluation may traverse the reference grammar, but never builds/scans retained meshes. Mixed graphs with unproven shared selection state (multiple rule alternatives, hash/autohash/HASH) or rigid resets nested under dynamic owners diagnose conservatively. Cross-root connected sweeps/triangles and smooth blended skinning remain unsupported; physically meeting separate articulated meshes are supported. Path tracer/custom backends without uploadParts reject mixed scenes with ANIM-E006, including empty dynamic boundaries. Source-stage animation failures now preserve original coded errors instead of the former API-E004 wrapper.
- Next: owner can review/release the library changes; the plugin's @latest CDN URL receives them only after a new npm publication. No version bump, publication, push or release tag performed. No open questions block the implementation.
- Repo state/cautions: preserve pre-existing owner gallery edits in SPEC0660 and this file; they remain outside the engine commit. The pre-existing owner gallery handover remains intact in the working tree outside this commit. No legacy, webapp, plugin or loop-control files were edited for this change; no claim that unrelated owner webapp/sample acceptance failures are resolved.

### City and rollercoaster gallery assets — 2026-12-13

- Objective: generate companion scene manifests with thumbnails for the owner's three city sources and regenerate the rollercoaster manifest for its current source.
- Completed: registered city/bus-on-road.mdg, city/skyscraper-city.mdg and city/train-on-track.mdg in the webapp sample library/catalog; generated their metadata and embedded 192x192 PNG thumbnails through scripts/generate-gallery.mjs. Refreshed rollercoaster's embedded thumbnail/source provenance and replaced its outdated modular-course description with the current Skyline Express description. All four source hashes match; all four rendered images were visually inspected.
- Governance: existing Verified SPEC0660 RND-R139 covers selectable sample manifests, PNGs and source/dependency provenance. Updated its maintenance changelog; no new requirements, engine behavior, test changes or acceptance changes.
- Evidence: /tmp/modeler-scene-library-check.log passes the full library check, including 1033 tests with 17 existing optional skips, types/lint/spec/traceability and builds. Full webapp check in /tmp/modeler-scene-webapp-check.log passes build/test types/traceability and 188 tests with 17 existing optional skips, but reports five failures from pre-existing owner files. Four rollercoaster geometry-contract failures arise because the replacement source lacks STRAIGHT/CAR rules, differs from the old POV rule bodies and no longer animates the final vertex slice expected by those tests. The Bones inventory test also rejects the owner's extra untracked 11-railway.mdg. Preserve these findings; do not weaken tests to accommodate an asset refresh. /tmp/modeler-scene-final-assets.log passes the final asset build, gallery tests (3 pass/1 existing browser skip, all129 entries audited) and all4 tracer-adapter tests.
- Next: owner can review the generated gallery assets. Separately reconcile the new rollercoaster design with SPEC0360 and its modular-course/POV acceptance tests if that design is to replace the specified sample. No open questions block the requested manifest generation.
- Repo state/cautions: library started clean; webapp already contained modified rollercoaster.mdg plus untracked city sources and bones/11-railway.mdg. All owner MDG bytes are preserved. Changes are generated manifests/catalog/provenance, three registry entries, SPEC0660 maintenance notes and this handover. No legacy, engine, loop-control or remote changes. Rendering used explicit software Chromium148; this establishes actual engine-rendered thumbnails, not native-GPU conformance. The generator needs a rebuild after scaffolding previously absent manifests before preview can select them.

### npm release package preparation — 2026-12-10

- Objective: owner requested remaining preparation for @longknot/modeler0.1.1 npm publication. Actual publication remains the subsequent owner release action.
- Completed: removed private:true; added repository/homepage/bugs and explicit public registry/access metadata; jsdelivr/unpkg select dist/modeler.umd.js. Build retains original .cjs/map, adds byte-identical .js companion with original map reference and generated full earcut/Typr license notices. prepack builds fresh files. README documents packaging, browser/consumer prerequisites and publishing the exact verified tarball; .tgz outputs ignored. No runtime source, public export, version or dependency changes.
- Verification tooling: npm run test:package creates and audits a tarball, copies it through npm install --ignore-scripts into a fresh temporary consumer, checks package metadata, all5ESM imports and valid/malformed parsing, then compiles strict consumer types in NodeNext/Bundler (types:[], skipLibCheck:false). It serves the installed UMD as JavaScript to explicit software Chromium and asserts visible colored geometry, GL_NO_ERROR and disposal. Browser/server cleanup uses finally; artifact/hash and consumer are retained. TypeScript/Playwright tooling comes from the library, while consumer dependency/type resolution stays isolated.
- Governance: SPEC0810 API-R034–036 approved under ADR0009 after self-review and independent spec review, then Verified after independent conformance PASS. Plan0810 maps requirements to tagged metadata/helper tests and actual consumer assertions. No declaration fixes or dependency graph changes were necessary. Initial sandbox subprocess restriction was resolved with authorized verification access.
- Evidence: /tmp/modeler-npm-red.log records initial failing metadata/command tests and sandbox subprocess EPERM; /tmp/modeler-npm-focused.log passes3tests. /tmp/modeler-npm-check.log exit0 on Node24.24.0:1033pass17existing optional skips, types/lint/spec/trace/ES+UMD/declarations green. /tmp/modeler-npm-consumer-final.log exit0: final archive/map/licenses/copy-install/imports/stricttypes and63coloredpixels GL_NO_ERROR on software Chromium148. Independent reviewer recomputed matching artifact SHA256. Local/workspace coverage refreshed after final metadata.
- Verified artifact: /tmp/modeler-npm-release-GzIi4a/artifacts/longknot-modeler-0.1.1.tgz; SHA256 e6c4422b963b9fd85b4fb8a2a8e29236bceaf2742c8df240d8d2668f2c45ae51. Temporary files can be removed by the OS; retain/copy this exact artifact for publication or rerun verification to regenerate and review a new hash.
- Next: owner confirms npm scope/package permissions, 2FA and version availability, logs into https://registry.npmjs.org/ and publishes the exact verified tarball. Then verify registry/CDN availability and update the plugin to the exact npm-version CDN URL. npm trusted publishing/CI release automation can follow separately. No open questions block preparation; actual npm/CDN/ChatGPT behavior is not established by local software evidence.
- Repo state: library clean at start; changes scoped to packaging/docs/spec/plan/tests/generated coverage/handover. Preserve existing .cjs consumers. No webapp/plugin/legacy/loop-control edits, release tags, authentication changes, pushes or registry mutations. Local verified commit only.

### Library version0.1.1 — 2026-12-10

- Objective: owner requested @longknot/modeler version0.1.1.
- Completed: package.json.version, package-lock.json.version, package-lock.json.packages[""].version and src/index.ts VERSION now agree on0.1.1. Parsed manifest/lockfile comparison confirms only version fields changed; dependency versions, private:true, scoped identity, public exports and bundle filenames are preserved. Other projects retain their independent versions.
- Governance: SPEC0100 API-R001 amended/approved under ADR0009 after self-review and independent spec review; independent conformance review found no gaps. Plan in plans/0100-release-version.md. Extended the existing tagged smoke test to enforce runtime/manifest/lockfile synchronization, preserving its semantic-version assertion.
- Evidence: /tmp/modeler-version-red.log catches a deliberately partial manifest-only bump; /tmp/modeler-version-focused.log passes1test after all four values are updated. /tmp/modeler-version-check.log exit0 on Node24.24.0:1030pass17existing optional skips, types/lint/spec/trace/ES+UMD/declarations green. Actual built ESM import and isolated UMD evaluation both assert VERSION0.1.1. Final spec metadata/traceability refreshed after Verified.
- Next: owner can review the local version-bump commit. npm release preparation and publication remain separate; this package is still private. No open questions. Working tree was clean at start; changes confined to library version fields, smoke assertion, spec/plan/handover. No webapp/plugin/legacy/loop-control edits, release tags, pushes or registry mutations. Local verified commit only.

### Scoped npm package identity — 2026-12-10

- Objective: owner registered the longknot npm scope and requested package identity @longknot/modeler. Narrow rename only; npm release preparation/publication remains separate.
- Completed: package.json and both root-name fields of package-lock.json now use @longknot/modeler. README local-checkout installation guidance and root/render/fonts/scene references use the scoped identity. Folder name, browser global, version0.1.0, private:true, exports and all dependencies are unchanged; parsed before/after manifests confirm identity-only changes.
- Governance: SPEC0100 API-R033 approved under ADR0009 after authoring self-review and independent spec review; independent conformance review found no gaps. Requirement/test plan in plans/0100-scoped-package-identity.md. Tagged regression failed old name before implementation, then focused2pass (/tmp/modeler-scope-red.log and /tmp/modeler-scope-focused.log).
- Evidence: /tmp/modeler-scope-check.log exit0 on Node24.24.0:1030pass17existing optional skips; types/lint/spec/trace/ES+UMD/declarations green. Actual Node imports succeed for @longknot/modeler and /language, /render, /scene, /fonts. npm pack --dry-run JSON (/tmp/modeler-scope-pack.json) reports @longknot/modeler0.1.0 and longknot-modeler-0.1.0.tgz with245files. No tarball publication occurred. Final lint and local/workspace coverage refreshed after Verified metadata.
- Next: owner can review the local rename commit. For npm publishing, separately prepare release metadata, privacy/publish configuration, browser-friendly artifact and tarball consumer verification; publishing requires an explicit release action. Plugin CDN selection remains a separate task.
- Repository state/decisions: library was clean at start; changes scoped to library manifest/lockfile/docs/spec/plan/test/handover/generated coverage. No runtime source, wrapper, plugin, legacy or loop-control edits. No open questions; local verified commit only, no pushes or registry mutations.

### Standalone UMD in Pages artifact — 2026-12-10

- Objective: owner requested the reviewed standalone Modeler bundle publication update to the webapp. SPEC0800 GOV-R009 was approved under ADR0009 after authoring self-review and independent spec-reviewer approval; registered as webapp-owned and mapped in plan0800. Independent conformance review found no implementation gaps.
- Completed: Pages workflow copies the checked library dist/modeler.umd.cjs unchanged to webapp/dist/lib/modeler.umd.js and its map to lib/modeler.umd.cjs.map after the site build and before smoke/upload. No library runtime/API changes. README documents custom-domain/project endpoints, classic-script Modeler.createModeler, mutable MODELER_REF revision semantics and equivalent local build/copy commands.
- Verification: two new tagged tests failed before code; all13 deployment tests then passed, also independently rerun. Missing-copy smoke fails404. Strict smoke now verifies exact bundle/map bytes and JavaScript MIME, then loads only the classic script into a blank page, compiles isolated geometry, requires visible orange pixels distinct from clear color and GL_NO_ERROR, and disposes in finally. Existing asset/UI checks remain intact.
- Evidence: /tmp/modeler-umd-red.log, /tmp/modeler-umd-focused.log, /tmp/modeler-umd-smoke-red.log. Node24.24.0 full /tmp/modeler-umd-library-check.log exit0:1029pass17existing optional skips, types/lint/spec/trace/ES+UMD/declarations green. /tmp/modeler-umd-webapp-check.log exit0:193pass17existing optional skips plus4tracer-adapter passes, build/test-types/trace green. /tmp/modeler-umd-pages-smoke.log exit0: same artifact at / and /modeler-playground/,126manifests265URLs each, standalone UMD compile/render and existing gallery/query/font/icon/link checks pass using explicit swiftshader Chromium148. Combined traceability533active of542IDs; nineSuperseded exemptions, no missing owner evidence or orphan tags.
- Next: publish coordinated library spec/ownership/tooling changes first (advance MODELER_REF if pinned), then webapp workflow/tests/docs, and start a fresh main Pages workflow run. After deployment, verify https://modeler.longknot.com/lib/modeler.umd.js from the actual consuming application. Local software evidence does not establish that application's CSP/CORS policy, live publication or native GPU conformance.
- Decisions/open questions: retain existing UMD generation/name/global and source-map reference; separate deployment copy rather than changing playground imports or ordinary build. No open questions. Sandbox blocked localhost/tsx IPC; authorized verification reran with local IPC/browser access. No remote writes, dependency changes, legacy edits or loop-control edits. Preserve pre-existing library handover/SPEC0700/SPEC0710/plan changes; webapp was clean at start. Agent performed no commits/pushes. During verification the webapp advanced to owner commit25cbc1b containing the implementation; final Verified traceability regeneration remains unstaged there. Library specification/ownership/plan/evidence changes remain uncommitted alongside the preserved baseline documentation work.

### Playground GitHub and Documentation links — 2026-12-09

- Objective: owner requested a codicon-github toolbar button and documentation menu link. SPEC0700 RND148 and SPEC0710 RND151 amended/approved under ADR0009 before implementation; independent runner_review spec and conformance reviews PASS. No new requirement IDs or engine/API changes.
- Completed: native GitHub toolbar anchor to https://github.com/longknot/modeler with bundled Codicon EA84, aria-label/title, text fallback and button focus/target styling. Existing Assets and GitHub share Resources group; narrow layout uses the left of the second toolbar row while pane controls stay right. Actions remains rightmost. Documentation native menu anchor goes to https://longknot.github.io/modeler-docs/. Both open new tabs with noopener noreferrer. Menu discovery, arrow/Home/End wrapping, Enter/Space activation, click dismissal and Escape focus work with buttons and links. Documentation remains available while model actions load/fail.
- Evidence: missing-control production smoke failed before implementation (/tmp/webapp-links-red.log). /tmp/webapp-links-check.log passes191conformance tests/17existing optional skips plus4adapter tests; types/build/test-types/trace pass. Added EA84 actual-outline assertion to pinned-font test. Native browser /tmp/webapp-links-native.log passes5tests/0skip covering responsive toolbar, blocked/missing/empty font fallbacks and menu compile/export/Save behavior. Independent reviewer additionally ran font suite1pass1existingnativegatedskip.
- Production smoke: /tmp/webapp-links-pages.log passes identical artifact at root and /modeler-playground/,126manifests/263builtURLs each. Exact link URLs/target/rel/glyph, pointer and Enter/Space new-tab activation, menu focus/wrapping/Escape,1440/390/667 targets/no-overflow and real blocked-font390px fallback all pass. External destinations fulfilled locally; embedded assets still strictly audited. Screenshots inspected; final compact Resources grouping build and both-mount smoke pass (/tmp/webapp-links-build-final.log and /tmp/webapp-links-pages-final.log). Final native toolbar-layout rerun passes1test/0skip (/tmp/webapp-links-native-layout-final.log). Independent final layout review PASS.
- Final library verification: /tmp/webapp-links-engine-check.log exits0,1029pass17existingoptional skips; types/lint/spec/trace/ES+UMD/declarations pass. Combined owner audit /tmp/webapp-links-workspace-trace.log exits0,532active covered of541IDs with nineSuperseded exemptions; no missing owner evidence or orphan tags. SPEC0700/0710 amendments Implemented then Verified. No remaining checks or blockers.
- Next: owner commits matching library spec/plan/handover changes and webapp UI/tests, pushes and starts new main workflow run. No commits, pushes, publication, DNS writes or dependency changes performed by this task. Existing native gates and geometry/export assertions preserved. No open scope question; legacy and loop controls untouched.

### Portable relative deployment and Human Dancer retirement — 2026-12-09

- Objective: fix custom-domain script404s after dropping /modeler-playground/. Owner follow-up chose relative paths; a separate explicit async answer authorized complete Human Dancer removal after owner deletion commit7e52ccd left stale references. SPEC0800 relative-assets amendment and SPEC0660/0680/0690 retirement amendments approved under ADR0009 after independent spec review; independent conformance review PASS.
- Completed portability: webapp/vite.config.ts uses base ./ for all builds; existing bundledURL fetches therefore stay document-relative. CSS-managed icon paths become ../icons from the built stylesheet. Removed the CI GITHUB_PAGES build flag. check-pages.mjs retains its strict server/resource/browser assertions and now defaults to both / and /modeler-playground/ using the identical dist directory, with optional positional mounts. README documents custom-domain/root and project hosting using one build, preview and fresh main workflow runs. No DNS/remote changes, new deployment variable or hostname required. Node24, runner pin and deployment permissions/gates preserved.
- Completed retirement: removed Human Dancer selector/catalog/provenance entry, authoring generator and its four dedicated tests; public source/manifest were already deleted by owner. SPEC0680 is Superseded, retaining stable IDs and ownership; active gallery/Skirt requirements remain. SPEC0690 comparison now reads an immutable small fixture, captured from actual git object68932234218119d894afe64be22d81db44d30312, sourceSHA78e80e0b4cb064b3fd6214b3b69ed8f4fef8b94a194c3a01abdb6c4fd7bc17a1:29688emittedvertices at0,.5,2,4,6,8. All existing skirt anatomy, finite buffer,6000vertex/40percent, motion/sole/closure checks remain. No public model restored; no active thresholds or native gates weakened.
- Evidence: /tmp/modeler-relative-baseline-gallery.log records preexisting missing Human Dancer manifest; /tmp/modeler-relative-red.log catches old fixed deployment base/workflow/docs; /tmp/modeler-relative-retirement-red.log catches stale membership/missing witness. /tmp/modeler-relative-focused.log19pass1existinggatedskip, independently repeated by reviewer on Node24. Actual historical six-pose witness capture completed and reviewer verified sourceSHA against git object. /tmp/modeler-relative-pages-smoke.log exit0: same artifact passes126manifests/263builtURLs plus query mesh/gallery/font import/icons at both mounts on explicit software Chromium148. Built HTML references ./assets; before/after dist file SHA maps match exactly. Retired public files absent from dist.
- Final validation: /tmp/modeler-relative-modeler-v2-check.log exit0,1029pass17optional skips, types/lint/spec/trace/ES+UMD/declarations green. Initial concurrent /tmp/modeler-relative-webapp-check.log hit five5second timeouts across deployment/gallery/environment; /tmp/modeler-relative-webapp-check-alone.log exit0 with unchanged source/assertions/timeouts,191conformance pass17optional skips plus4tracer-adapter pass0skip, build/test-types/trace green. Existing native gates preserved. SPEC0660/0690/0800 Verified and0680Superseded; final lint/matrices cover532active of541IDs, nineSuperseded exemptions, no missing owner evidence or orphan tags. No new IDs.
- Next: owner commits/pushes matching library spec changes first (and advances MODELER_REF if pinned), then playground code/data/tests/fixture; starts a new main workflow run and reloads custom domain after deployment. Old library spec refs still requiring retired sample tests will fail strict traceability. No commits/pushes/deployment or DNS writes by this task.
- Repo state/cautions: existing dirty library runner handover/plan/SPEC0800 baseline preserved; libraryHEADef3c5a9, playgroundHEAD7e52ccd at start. Current amendments are cumulative. Preserve unrelated owner work and retained sphere/ring/breathing-ring previews. No open questions; legacy/loop controls untouched. Software smoke is functional evidence, not native hardware conformance or live-domain verification.


### Playwright-compatible GitHub runner — 2026-12-09

- Objective: fix owner-reported Playwright1.60 Chromium dependency installation failure after ubuntu-latest advanced to26.04. SPEC0800 GOV-R005 amended and approved under ADR0009 after independent spec review; independent conformance review PASS and eight focused Node24 regressions pass.
- Completed: pinned only webapp/.github/workflows/pages.yml jobs.build.runs-on to ubuntu-24.04. Added assertions for that runner and absence of PLAYWRIGHT_HOST_PLATFORM_OVERRIDE in the existing GOV-R005 test. Node24, action majors, Playwright/browser lockfiles, install/smoke commands, failure gates and unrelated runner choices remain unchanged. README explains runner compatibility and starting a new main workflow run after workflow edits (an old run retains its commit).
- Evidence: official GitHub runner-images lists ubuntu-latest as26.04 and explicit ubuntu-24.04 as available; tagged Playwrightv1.60 nativeDeps and installed1.60 tables support24.04. Local host is Ubuntu24.04.3 x64. /tmp/modeler-runner-red.log catches floating runner; /tmp/modeler-runner-focused.log eightpass. Independent reviewer independently reran eightpass. /tmp/modeler-runner-playwright-dryrun.log exit0 accepts host and resolves Chromium URLs; dry-run reports dependency packages it would install but performs no apt changes. /tmp/modeler-runner-pages-build.log exit0 on Node24.23.0. Final evidence: /tmp/modeler-runner-modeler-v2-check.log exit0,1029pass17optional skips; /tmp/modeler-runner-webapp-check.log exit0,191conformance pass17optional skips plus4tracer-adapter pass0skip; types/lint/specs/trace/builds/declarations green. /tmp/modeler-runner-pages-smoke.log exit0 on Node24.23.0/software Chromium:127manifests/265builtURLs, query mesh/gallery/font import/icons pass under /modeler-playground/.
- Next: owner commits/pushes library spec/plan/handover updates and playground workflow/test/docs updates, then starts a new main workflow run to use the changed YAML. SPEC0800 restored Verified; final spec lint and owner/workspace matrices regenerated,535active of541IDs covered, sixsuperseded exempt, no missing owner evidence or orphan tags. No remote writes, commits, pushes or hosted CI execution by this task.
- Repo state/cautions: owner committed prior Node24 preparation; baseline clean at start, libraryHEADef3c5a9/playgroundHEADfa85991. Preserve owner changes. Do not mask host detection or disable browser checks to pass CI. No open questions; legacy and loop controls untouched. Software smoke is functional evidence, not native hardware conformance or a claim that a fresh GitHub VM has already run.

### Node24 toolchain and Actions migration — 2026-12-09

- Objective: resolve Node20 Action-runtime deprecation and run development/CI on Node24 in library and playground. SPEC0800 GOV-R005 amendment approved under ADR0009 after independent spec review; independent conformance review PASS, including eight focused tests on Node24.23.0.
- Completed: both CI workflows use checkout@v6/setup-node@v6 and node-version24. Playground also uses configure-pages@v6/deploy-pages@v5/upload-pages-artifact@v5. Official tagged manifests confirm native Node24 execution; uploader v5 delegates to upload-artifact v7.0.0, whose exact pinned SHA also declares Node24. No forced/insecure runtime overrides. Existing deployment gates, permissions, artifact scope and library-ref configuration remain intact.
- Both repositories have .nvmrc selecting24; @types/node now^24.19.4 and both lockfiles update its undici-types dependency. READMEs recommend Node24. Library engines.node>=20 is intentionally unchanged; no engine/API behavior changes or broad Vite/Vitest upgrades. Isolated Node24.23.0 executable installed at /tmp/modeler-node24/node_modules/.bin/node for validation; the user's active shell/version-manager selection was not changed.
- TDD evidence: /tmp/modeler-node24-red.log catches Node22/old Actions; /tmp/modeler-node24-focused.log eightpass. Full test typecheck caught an unchecked split-action name in the new regression; fixed with an explicit malformed-version guard. Reviewer independently reran eightpass on Node24 and approved conformance.
- Evidence: /tmp/modeler-node24-modeler-v2-check.log exit0, Node24.23.0:1029pass17optional skips, types/lint/specs/trace/ES+UMD/declarations green. /tmp/modeler-node24-root-smoke.log exit0 verifies127manifests/265builtURLs and query mesh/gallery/font import/icons on software Chromium at /. Final evidence: /tmp/modeler-node24-webapp-check.log exit0, Node24.23.0:191conformance pass17optional skips plus4tracer-adapter pass0skip, build/test-types/trace green. /tmp/modeler-node24-pages-build.log and /tmp/modeler-node24-pages-smoke.log exit0; prefixed software smoke verifies the same127manifests/265URLs and interactions. Both full gates, both hosting smoke checks, independent conformance and eight focused regressions pass.
- Next: owner commits/pushes coordinated library updates first and playground updates second (and updates MODELER_REF if pinned), then reruns the main workflow. SPEC0800 restored Verified; final spec lint and owner/workspace matrices regenerated,535active of541IDs covered with sixsuperseded exempt and no orphan tags. No remote writes, commits, pushes or publication by this task.
- Repo state/cautions: existing uncommitted library SPEC0800/plan/ownership/matrices/handover from Pages preparation remain; preserve them alongside the Node24 amendment. Playground HEAD observed13fcd12; library HEAD5dfd1de. Keep both .nvmrc files when staging. No open questions; legacy and loop controls untouched. Software smoke is not native GPU conformance; actual hosted Actions runtime upgrade is verified by upstream metadata and local YAML tests, not by running remote jobs.

### Playground GitHub CI/Pages preparation — 2026-12-09

- Objective: prepare longknot/modeler-playground for GitHub validation and Pages at /modeler-playground/, preserving root development. SPEC0800 RND-R174 and GOV-R005–008 approved under ADR0009 after independent spec review; independent conformance review PASS and seven focused regressions pass.
- Completed: webapp/.github/workflows/pages.yml checks out webapp and modeler-v2 siblings, installs both lockfiles with Node22, runs both full checks and combined traceability, rebuilds with GITHUB_PAGES=true, runs explicit software browser smoke and uploads only dist. Separate dependent deployment job permits main pushes/manual runs only and alone receives Pages write permissions. MODELER_REF selects a pinned library ref, default main. PR/non-main manual builds cannot deploy.
- Base-aware helper covers runtime gallery, sample and bundled-font fetches. Vite adjusts the icon font URL in built CSS. Strict smoke exposed three scene manifests with root font URIs; changed only those references to relative paths. Font bytes, source geometry, thumbnails and provenance remain unchanged. The smoke audits every catalog manifest/resource against a strict static server and exercises real query-selected mesh loading, gallery, font import and icons. Local blob thumbnail URLs are distinguished from HTTP asset requests.
- README documents sibling clones, Node/install/checks, library-first publication, ref pinning, owner Pages activation, manual reruns after library updates and local prefixed preview. Added yaml2.8.2 only as a dev dependency for parsed workflow contract tests. Registered all five new requirements as webapp-owned; no engine/runtime API changes or native gate changes.
- Evidence: /tmp/modeler-pages-red.log six expected initial failures; /tmp/modeler-pages-manifest-red.log catches escaped bundled font URI. /tmp/modeler-pages-focused.log seven pass; independent reviewer independently reran seven pass and approved implementation. /tmp/modeler-pages-library-check.log exit0:1029pass17optional skips, types/lint/87specs/trace/ES+UMD/declarations green. /tmp/modeler-pages-smoke.log and /tmp/modeler-pages-root-smoke.log exit0 on explicitly selected software Chromium148: each verifies127manifests,265builtURLs and query mesh/gallery/font import/icon loading at its base. This is software asset-loading evidence, not native hardware conformance.
- Final evidence: /tmp/modeler-pages-webapp-check.log exit0:190conformance pass17optional skips plus4tracer-adapter pass0skip; build/test-types/109of109owned traceability green. Both full gates pass. SPEC0800 Verified; combined matrix covers535active of541total IDs, sixsuperseded exempt, no missing owner evidence or orphan tags. Default build remains root-hosted; the Pages workflow rebuilds its own prefixed artifact.
- Next: owner commits/pushes coordinated library specs/ownership first, then playground; optionally pins MODELER_REF to that matching library commit; enables Settings > Pages > GitHub Actions and runs main workflow. Repository settings, remote CI and live publication have not been changed or tested.
- Decisions/open questions: retain existing sibling source/tooling dependency and original package names; public library is the default CI assumption. No open questions. Library HEAD observed5dfd1de (owner's initial release) with SSH origin configured during this task; playground has no initial commit. Preserve owner changes. No staging, commits, pushes, legacy edits or loop-control edits by this task.

### Test ownership migration — 2026-12-06

- Objective: migrate wrapper/sample tests to webapp and preserve strict requirement traceability. SPEC0790 GOV-R001–004 approved under ADR0009 after independent spec review, then Verified after independent conformance review and full checks.
- Completed migration across51files:34entire suites moved and17mixed suites split. Library keeps engine assertions and isolated fixtures; webapp/test/conformance owns UI, gallery/provenance, bundled-resource and actual sample acceptance. Compact-sample baselines and environment-demo generator moved to webapp. AST preservation audit retained every original title, matcher assertion and native gate. One additional GPU gate preserves three actual demo-fixture checks after separating them from backend probes.
- Ownership registry spec/test-ownership.json explicitly assigns104IDs to webapp; remaining432belong to library (426active, sixsuperseded). Each owner requires its own Implemented/Verified evidence; supplemental tags cannot replace it. Local library audit performs no sibling I/O and labels external declarations as not audited. Webapp and workspace audits fail missing roots, ownership/schema errors, orphan tags and missing owner tests. Static tags are evidence locations, not executed coverage.
- Commands: library npm run check and npm run traceability; webapp npm run check (build, test-typecheck, traceability, CPU conformance and tracer-adapter); webapp npm test additionally retains native browser suite. Library npm run traceability:workspace requires both roots. Reports: library spec/TRACEABILITY.md, webapp test/TRACEABILITY.md, combined spec/TRACEABILITY-WORKSPACE.md. Exact generated reports excluded from spec lint; fake fixture tags assembled dynamically to prevent false production evidence. Ten tagged governance regressions pass.
- Library owns its Playwright dev dependency; browser-session imports no sibling node_modules. Shared WebGPU environment probes accept supplied demo data; wrapper script loads its own three public sources/HDRs. No library src or wrapper runtime changes. Updated affected spec test paths, READMEs and root conformance skill.
- Evidence: /tmp/test-ownership-library-check.log exit0,1029pass17optional skips; types/lint86specs/trace/libraryES+UMD/declarations green. /tmp/test-ownership-standalone-check.log exit0 repeats full gate in /tmp/modeler-standalone-dlw8l8uf/modeler-v2 with no sibling webapp; node_modules links to library's own installed dependencies. /tmp/test-ownership-webapp-check.log exit0 records wrapper build/test-typecheck/104of104trace/183conformance pass17gated skips plus4tracer-adapter pass0skip. /tmp/test-ownership-native.log4pass0skip verifies three moved editor/canvas native cases plus one CPU sizing case. /tmp/test-ownership-environment-native.log2pass0skip verifies both environment entry points and three supplied fixtures on native hardware. Independent reviewer ran focused10of10and audited assertions/gates; no remaining blockers.
- Matrices cover530active of536total IDs; sixsuperseded exempt, no missing owner evidence or orphan tags. Default17library/17wrapper skips are retained opt-in integrations; only five selected native cases were rerun, not the entire native suite.
- Repo state: large earlier dirty/untracked baseline remains in both nested repositories; webapp still has no initial commit. No staging, commit, push, history rewrite, legacy or loop control-plane edits. Migration touches baseline files, so do not stage whole files without considering their prior content. Root knowledge skill lives outside either nested repo.
- Next: owner review and commit-scope decision. Library checks now reproduce without webapp; wrapper checks intentionally depend on sibling library/specs. No remaining migration work or open questions.

### Bone animation explorations — 2026-12-05

- Objective: six additional Bones scenes exploring different ideas. SPEC0780
  ANIM-R044/045 and RND-R173 approved under ADR0009 after independent spec review;
  final independent conformance PASS and status Verified.
- Completed six standalone public/samples/bones sources/manifests:05-orbital-orrery,
  06-clockwork-manta,07-mechanical-lotus,08-robotic-gripper,09-concertina and
  10-pendulum-mobile. Subjects: nested orbital joints, segmented swimming fins/tail,
  three-link hinged petals, articulated arm/wrist/fingers, translating bellows and
  nested balance bars/pendulums. Eight-second closed absolute key tracks, constant
  scales/appearance, local reusable profiles/rods/rings/pins/panels;35..49lines each,
  239total. Original four sources unchanged. No engine/API/legacy changes.
- Moving bindings exclude identity:10/11/25/8/9/9. Triangles2448/728/1480/1988/4692/
  1856. All retained, depth>=2, under20ktri and128moving limit. Fin root/profile
  normals explicitly outward to preserve rigid-sweep admission; no weakened guards.
  Manta fins widened and gripper armored for readable silhouettes. Artistic authored
  mechanisms, no claim of physical constraints or IK/skin deformation.
- SPEC0600 companion amendment precedes additions: its original-four rig criteria
  remain unchanged, folder no longer exhausted by that collection. Old membership
  assertion checks original-four subset; new test asserts exact full-ten list,
  preserving complete folder coverage. Bones category now10, full gallery127.
  New titles/descriptions/tags and native192px previews/current hashes supplied.
  Folder README documents hierarchies, moving counts and edit tracks.
- Evidence: /tmp/bones-explore-red.log missing-file/membership red. Early test
  WeakMap.values misuse fixed to inspect recorded stream command frames; early
  fallback findings fixed in ring/body/fin profile normals. Final all-rig reference
  tests match posed positions/normals at1.35/3.2, repeat exact STL and0/8 closure,
  verify static track attributes and one geometry upload. Independent CPU7/7pass.
- /tmp/bones-explore-full.log/.status exit0:1202tests pass33optional skips,
  269files pass9skip, types/lint/specs/trace/libraryES+UMD/declarations green.
  Original-four nested-scenes regression6/6pass.85specs532IDs526covered; three new
  requirements covered, six preexisting approved-spec gaps unchanged.
- /tmp/bones-explore-browser-final.log6pass0fail0skip on native Chrome158/NVIDIA
  fallback=false. All six on WebGL2+WebGPU: actual public files/direct URLs,
  visible changed fractional poses, portrait/landscape uncropped frames, PNG/STL,
  exact loop STL and invariant geometry-upload counters across seek/play/capture.
  Native gallery assertion verifies10Bones entries. All six start/fractional visual
  reviews accepted. Screenshots /tmp/bones-{name}-{backend}-{start,1440,1100}.png.
- Preview logs /tmp/bones-explore-gallery2.log, gallery3.log and gallery-final.log;
  temporary screenshot generator removed. Final wrapper build succeeds in
  /tmp/bones-explore-web-build-final.log, JS index-DrpqTQm2.js, existing CSS
  index-DyEmNCzk.css. Public17exact-file comparison /tmp/bones-explore-public.json
  at https://7vygumr6o72y.shares.zrok.io/. Reload for new samples/category entries.
- Repo state: large preexisting uncommitted/interleaved tree (518statusentries),
  webapp outside nested Git. No broad staging/commit/push, history rewrite, legacy
  or control-plane edits. Core additions: spec/plan/tagged tests, companion0600
  membership amendment and generated traceability/handover. Model/metadata/gallery/
  selector/native tests are outside nested Git; coherent isolated commit cannot
  include unversioned webapp content.
- Next: owner feedback. No remaining task work or open questions.

### Fantasy collection — 2026-12-05

- Objective: five fancy fantasy scenes, then owner added sixth Chinese dragon
  inspired by tendrils. SPEC0770 GEO-R070/071 and RND-R172 approved under ADR0009
  after independent spec review (including sixth-scene amendment before dragon
  authoring); final independent conformance PASS; status Verified.
- Completed six original standalone sources/manifests in webapp/public/samples/
  fantasy: Skyglass Citadel, Moonweaver Gate, Amethyst Reliquary, Lanterncap Hamlet,
  Astral Cartographer and Jade Cloud Dragon. Sources36..59physical lines,266total.
  Local named motifs/profiles and bounded native repeats keep geometry DRY without
  external modules or asset dependencies. Unused kit helpers removed. No engine/
  API changes or legacy edits. Read-only tendrils supplies the curved/tapered tube
  construction idea; dragon body/whiskers and composed anatomy are original/static.
- Native review corrected initially dark palette shortcuts, floating spire finials,
  repeated body-local coordinates, excessive bead spheres and obscured dragon limbs.
  Dragon now has a tapering coil, large horned head, mane, whiskers, four legs and
  visible foot/claw tips;32020triangles in native STL. Approved limit60k retained.
  All six independent visual/framing reviews accepted. Low-poly repeated beads
  keep ornament light; each scene uses existing RGB/lights/raster paths.
- Gallery now121selectable samples, Fantasy category6entries, original titles/tags/
  descriptions, native192px previews and current source provenance. First startup
  sample remains primitives. README documents source kit reuse and tendrils origin.
- Evidence: /tmp/fantasy-red.log missing-file red. Initial failed budget and import
  test iterations superseded by final green tests. /tmp/fantasy-focused-final.log
  9pass1gatedskip; all5geometryarrays compared byte-exact across compiles, explicit
  seed1 evaluated geometry matches API output; AST asserts authored camera directive.
  /tmp/fantasy-full.log/.status exit0:1195tests pass33optional skips,268files pass9skip,
  types/lint/specs/trace/libraryES+UMD/declarations green.84specs529IDs523covered;
  three new requirements covered, six preexisting approved-spec gaps unchanged.
- Native NVIDIA Chrome158 fallback=false preview logs /tmp/fantasy-gallery2.log,
  gallery3.log and gallery-final.log; screenshots /tmp/fantasy-*.mdg.png. Temporary
  screenshot variant of gallery generator removed. /tmp/fantasy-browser-final.log
  1pass0skip verifies6Fantasycards/titles and dragon activation/STL export; gallery
  UI screenshot /tmp/fantasy-gallery-ui.png. Existing gallery provenance tests pass.
- Wrapper /tmp/fantasy-web-build-final.log succeeds, JS index-BMald6Kj.js and existing
  CSS index-DyEmNCzk.css. Public17file exact comparison /tmp/fantasy-public.json at
  https://7vygumr6o72y.shares.zrok.io/. Reload for new category/samples.
- Repo state: large preexisting uncommitted/interleaved tree (516statusentries);
  webapp outside nested Git. No broad staging/commit/push, history rewrite, legacy
  edits or control-plane edits. Core additions are approved spec/plan/tagged tests
  and generated traceability/handover; content/selector/gallery/native test outside
  nested Git. Coherent isolated commit cannot include unversioned webapp content.
- Next: owner feedback. No remaining task work or open questions.


### OBJ/STL mesh assets — 2026-12-05

- Objective: implement owner-approved OBJ and ASCII/binary STL mesh resources in
  library and webapp. SPEC0760 MSH-R001–007 approved before code under ADR0009 after
  independent review; final independent conformance PASS; status Verified.
- Completed: bounded parseMesh and snapshotMeshResources root APIs; MeshData/types/
  MeshError; OBJ planar polygon triangulation, independent/negative indices,
  preserved supplied normals/complete UVs, generated missing normals; strict ASCII
  and exact-length-priority binary STL with derived face normals. No MTL, imported
  materials/colors/animation or source units/axes/origin conversion.
- MESH("name") placements flow through parser/AST/serializable IR/reference evaluator
  and ordinary triangle geometry. Inherited transform/color/material/UVoffset/bone,
  reflected winding/normals, zero-scale behavior and expanded bounds verified.
  Mesh scenes conservatively disable retained plans; static reference seeks reuse
  geometry identity. Compile snapshots copied mesh pools and seek uses the snapshot.
- Scene kind mesh requires explicit obj/stl format. loadScene eagerly loads meshes,
  optional LoadedScene.meshes preserves old unmeshed result shapes. Webapp mutable
  host pool updates on accepted scene/assets and clears on plain MDG. Portable Save
  keeps original bytes/formats and prototype-sensitive names. No network in parser.
- Assets adds staged named Meshes Add/Replace/Cancel, bounded on-demand CPU wireframe
  previews with dimensions/count/UV/format/size, Copy reference and usage-protected
  removal. No source rewrite or backend switch solely for meshes. Source file max
  16MiB/100ktri; pool16names/200ktri; expanded MESH200ktri/build. Mesh geometry stays
  on existing backend paths; textured OBJ uses existing WebGPU material image path,
  STL without UVs rejects textures. Ordinary colored meshes work on all3 backends.
- Original public/samples/meshes fixtures/demo show OBJ pyramid, ASCII STL tetrahedron
  and repeated placement; UV panel exercises textures. Gallery now115 selectable
  samples with a real192px WebGL2 PNG and source/OBJ/STL dependency hashes. Existing
  owner-removed animation.mdg/glyph-profile.mdg remain absent from selector.
- Evidence: missing-module/parser red logs /tmp/mesh-assets-red.log and
  /tmp/mesh-assets-placement-red.log. Final focused /tmp/mesh-assets-core-final.log
  17/17; full /tmp/mesh-assets-full.log/.status exit0:1189tests pass/33optional skips,
  267files pass/9skip, types/lint/specs/trace/libraryES+UMD/declarations green.
  83specs526IDs520covered; six preexisting approved-spec gaps unchanged.
- Final native /tmp/mesh-assets-browser-final.log10pass0fail0skip on Chrome158/native
  NVIDIA fallback=false covers all3 backends, identical16triangle STL/nonempty PNG,
  staged assets/preview/usage/copy/replace/invalid/race/mobile/portable reopen, OBJ
  texture pixels and no-UV STL recovery, plus font/image/HDR/stale-edit regressions.
  Earlier broad /tmp/mesh-assets-browser-regression.log11pass2fail is superseded:
  gallery recovery fixture now uses supported primitives instead of owner-removed
  animation; same assertions remain. Real missing-image lifecycle bug fixed by moving
  accepted-document refreshAssets before compile/switchBackend in openSource; its
  form resets no longer invalidate its own async texture operation. Independent
  amendment approval in0760/0750 preceded fix; subsequent edits still cancel stale
  work. Both original failure and direct new missing-image case pass final suite.
- Wrapper /tmp/mesh-assets-web-build-final.log succeeds, JS index-Dohhh4qb.js and CSS
  index-DyEmNCzk.css. /tmp/mesh-assets-tracer-adapter.log4/4. Desktop/mobile/renderer/
  texture screenshots /tmp/mesh-assets-*.png inspected. Final public9file exact-match
  evidence /tmp/mesh-assets-public.json at https://7vygumr6o72y.shares.zrok.io/.
- Repo state: large preexisting uncommitted/interleaved tree (513 status entries),
  webapp outside nested Git. No broad staging/commit/push, history rewrite, legacy
  edits or control-plane edits. Mesh changes depend on prior uncommitted library
  work; isolated coherent commit cannot be made without sweeping that work.
- Next: owner feedback. No remaining task work or open questions. Future GLB,
  imported materials, procedural assets and retained instancing require new specs.


### Reset view availability — 2026-12-05

- Objective: disable Reset view when the host camera is already at its reset pose.
  SPEC0170 CAM-R041 approved before code under ADR0009 after independent spec
  review; final independent conformance PASS. No library/control/API changes.
- Completed: private webapp/reset-view helper compares getCamera against existing
  defaults with1e-10 tolerance, canonical quaternion precedence/sign equivalence,
  periodic legacy angles and zero optional pan. updateExports, render finally and
  reset finally refresh disabled state. Compiled changed views remain resettable
  while source is edited; initialization/no compiled active view stays disabled.
  Authored animation, resizing and unrelated content changes do not mark a user
  offset. Manual inverse actions return to disabled within floating-point residue.
- Evidence: /tmp/reset-view-red.log missing-helper red; tagged CPU2/2 pass.
  /tmp/reset-view-native-final.log1pass0fail0skip on native NVIDIA exercises WebGL2
  and WebGPU: initial/no-op, authored seek/playback, orbit/pan/zoom, inverse zoom,
  edited-source/compile retention, keyboard reset and failed-draw state refresh.
  It asserts the exact singleton deliberately injected frame error; initial []
  assertion failure is superseded, with no unexpected errors allowed.
- Existing orbit/reset/PNG/STL and right-pan regressions2pass in
  /tmp/reset-view-native.log; only redundant neutral setup click changed to an
  explicit disabled assertion. Full /tmp/reset-view-core.log/.status exit0:
  1172tests pass/33 optional skips;264files pass/9 skip, all checks/library builds
  green.82specs519IDs513covered: new CAM041 covered, six preexisting gaps unchanged.
- Wrapper /tmp/reset-view-build.log succeeds (JS DUsIy4k1, existing CSS). Public
  https://7vygumr6o72y.shares.zrok.io/ exact HTML/JS/CSS comparison is recorded in
  /tmp/reset-view-public.json. Reload the existing webapp to load the new bundle.
- Repo state: preexisting large uncommitted/interleaved tree; webapp outside nested
  Git. No broad staging/commit/push, history rewrite, legacy edits or control-plane
  edits. Only camera availability wrapper/helper, tagged tests, spec/docs/handover
  changed for this task. Source formatting after build is whitespace-only.
- Next: owner feedback. No open questions or remaining task work.

### Scene Assets usability — 2026-12-05

- Objective: implement owner-approved usability review: discoverable multiple fonts,
  explicit Add/Replace, grouped lists/previews/usage, named HDR, copied references
  and visible Save. SPEC0750 approved before code under ADR0009 after independent
  review; final independent conformance PASS.0730/0740 UI amendments precede code.
- Completed: Fonts/Images/Environments each have counts, named lists and staged
  file/style selection. Add rejects collisions; row Replace locks name/kind with
  Cancel and no silent overwrite. Named HDR additions activate default settings;
  active replacement keeps intensity/rotation, inactive replacement leaves active
  selection unchanged. Default next names are unused; bindings remain independent.
- Lazy Preview & file details shows FontFace specimen, bounded opaque image thumbnail/
  dimensions/bytes, HDR dimensions/bytes. Generated font families and transient
  canvases are cleaned up; stale preview never installs an old face. Per-resource
  filename provenance handles identical bytes/different names, prunes replaced/
  removed resources and clears per accepted document/dispose.
- Parsed root-AST font/texture usage plus manifest thumbnail/active environment/
  preset thumbnail/environment usage blocks known-used removal with visible reasons.
  Invalid MDG marks usage unknown; module discovery remains outside scope.
  Copy reference uses lexer-compatible quoting (only slash/quote escaped), reveals
  readonly selectable snippets and handles denied clipboard without source edits.
- Assets header Save delegates existing portable snapshot/cancellation path. Visible
  in-memory/download note; Scene details collapses metadata; compact rows reveal
  reference on Copy. Existing pane exclusivity and Gallery/primitives startup stay.
  Separate accepted assetDocumentVersion prevents canceled scene-load attempts from
  resetting a newer explicit import. Portable dictionary now null-prototype so
  legal __proto__/constructor resources survive export/reopen.
- Evidence: /tmp/assets-usability-red.log missing-helper red; focused new4CPU pass,
  /tmp/assets-usability-portable-final.log9pass/2 optional skips with four font names
  including prototype keys. Full /tmp/assets-usability-core-final.log/.status exit0:
  1170tests pass/33 optional skips;263 files pass/9 skip; all checks/builds green.
  82specs518IDs512covered: all four new covered, six preexisting gaps unchanged.
- Native NVIDIA fallback=false: /tmp/assets-usability-native5.log4/4 green covers
  local-font glyph pixels/error retention, default gallery and existing Assets
  metadata/save/reopen/cancellation. Native4 usability and bundled-font race cases
  pass on final afF2sQRn bundle; local fixture failure there is superseded by native5
  after adding explicit fixture RGB, preserving >1000 rendered-pixel assertion.
  Native3 texture replacement/PNG/unsupported-mode recovery, circle text and
  disclosure cases pass. Native2 UV/filter/mip/JPEG/stale decode cases pass; its
  obsolete generic status assertion is superseded by native3 specific Replaced
  Quadrants message and byte equality. Do not treat intermediate logs as final.
- New native usability case additionally covers keyboard Add/Cancel, delayed
  FontFace completion, independent filenames for identical bytes, unused removal,
  preset-only thumbnail protection, manual copy fallback,2fonts/2HDR portable
  reopen and390/667px layouts. Preview/copy do not mutate source or main scene.
- Inspected /tmp/assets-usability-desktop.png, -390.png, -667.png. Final wrapper
  /tmp/assets-usability-build5.log succeeds (JS afF2sQRn, CSS DyEmNCzk). Existing
  https://7vygumr6o72y.shares.zrok.io/ verified byte-for-byte through
  /tmp/assets-usability-public.json (HTML, JS/CSS and gallery catalog).
- Repo state: large preexisting interleaved/uncommitted core tree; webapp outside
  nested Git. No broad staging/commit/push or history rewrite. Legacy modeler and
  loop control-plane files untouched. Do not infer a clean commit from handover.
- Decisions/limits: no source rewrite/rename, bulk import, storage/backend or
  schema/library API expansion. Import picks stage until explicit commit; known
  used UI removal now requires detaching/editing references (library helper remains
  unchanged). Generic unpreviewable resources show local preview error without
  invalidating accepted assets. Metadata editing stays immediate and saveable.
- Next: owner review. No remaining scope questions; later candidates remain BALL UVs
  and other texture backends, not started. Older font tests now use explicit import
  helpers; deleted gallery glyph sample is replaced only by an isolated test model.

### Material-bound base-color textures — 2026-12-05

- Objective: promote the UV spike to production material-attached images, starting
  with WebGPU raster and webapp Assets/portable scenes. SPEC0740 approved before
  code under ADR0009 after independent spec review; final independent conformance
  PASS. Companion grammar/material/API/WebGPU/environment/Assets specs amended.
- Completed: MATERIAL texture/uvscale/uvoffset/wrap/filter literal/numeric fields,
  scoped inheritance/clearing/dedup and copied canonical material records. Named
  bounded RGBA8 snapshots and full odd-size area-weighted linear-light sRGB mips.
  WebGPU images profile uses the mapped surface shader with real/black environment,
  per-image sRGB textures/samplers, ordered bounded per-material runs and white
  fallback. Atomic binding/vertex allocation, capture reuse, loss/dispose cleanup.
  WebGL2/rays reject used textures; missing names/BALL/custom shaders report typed
  errors. Untextured/no-images backend behavior preserved.
- Assets accepts named opaque PNG/JPEG, validates headers before browser decode,
  conservative parsed root-AST references and generation/request ownership. Manual
  Compile prepares newly referenced images; Save scene embeds/revalidates images.
  Plain MDG clears image cache; manifest kind checked before cached reuse. Stale
  decode cannot replace newer edits; picker cleanup and prototype-name collisions
  fixed. Error display includes typed renderer codes. No source rewriting.
- Demos: textures/material-quads.scene.json (two images and sampling modes) and
  textures/uv-ribbon.scene.json (explicit-UV sweep), original local64px PNGs,
  actual192px rendered thumbnails and source/image SHA provenance.114 samples;
  primitives remains first/default and Gallery remains selected at startup.
  Gallery generator supports selected samples without rewriting other previews.
- Evidence: red /tmp/material-textures-red.log; focused/mock independent27/27.
  Full /tmp/material-textures-core.log/.status exits0,1166pass/32 optional skips,
  262pass files/9skip; typecheck/lint/specs/traceability/tests/library build green.
  81specs514IDs508covered: all six new IDs covered, six preexisting gaps unchanged.
  Wrapper /tmp/material-textures-build-final.log succeeds (JS C_g46vDS).
- Native NVIDIA fallback=false: /tmp/material-textures-native-final.log4pass0fail
  (default Gallery, pixels/UV/orientation/offset/wrap/filter/mips/PNG, portable
  reopen, backend errors/recovery, alpha/JPEG/stale decode/new Compile binding).
  /tmp/material-textures-native4.log5pass0fail covers old WebGPU sphere/ring/
  primitives PNG/STL/orbit, gallery/font/HDR, existing Assets and image races.
  /tmp/material-textures-names-final.log1pass0fail additionally verifies legal
  constructor resource name and green-only replacement JPEG pixels.
- Inspected /tmp/material-texture-quads.png and /tmp/material-texture-ribbon.png.
  Public share remains https://7vygumr6o72y.shares.zrok.io/ ; final byte comparison
  report /tmp/material-textures-public.json covers HTML, JS/CSS, gallery, both
  manifests and both original image assets. Existing local server serves dist.
- Decisions/limits: explicit UV only, no BALL UV generation; no alpha/cutouts,
  normal/roughness maps, WebGL/ray texture rendering or module asset discovery.
  Images1..4096axis,16 names/16M base pixels,256 bindings/4096 runs. Browser
  decoder opaque only; core alpha ignored. Active texture profile uses calibrated
  physical preview lighting. Invalid source stays editable/savable as before.
- Repo state: large preexisting uncommitted/interleaved tree (507 status entries,
  including previously untracked material/renderer infrastructure); webapp outside
  nested modeler-v2 Git repo. No broad staging/commit/push or history rewrite.
  Legacy modeler and loop control-plane files untouched. Do not treat this handover
  as evidence of a clean commit. Earlier logs include resolved red/test-fixture
  failures and should not be substituted for final logs above.
- Next: owner reassessment; possible follow-up generated spherical UVs/BALL or
  texture support in other backends. Neither started. No open scope questions.

### Assets package icon and editable scene metadata — 2026-12-05

- Objective: recommend/use Codicon package for Assets and allow editing title and
  description there. Amended SPEC0730 RND-R160 before code; ADR0009 approval and
  independent spec/conformance review. No schema/API/renderer changes.
- Completed: package U+EB29 uses existing local font, decorative glyph, explicit
  Assets name/title/pressed state and text fallback; glyph test now covers11glyphs.
  Title input and multiline description at top of Assets hydrate from manifest.
  Input updates exact working metadata/readonly JSON only; no compile or geometry
  upload, including empty strings and Unicode. Metadata edits invalidate pending
  resource preparation/saves. Save status now starts with Preparing to clear old
  cancellation status. Fields persist through portable Save scene/reopen.
- Evidence: missing-field red /tmp/asset-metadata-red.log. Final native
  /tmp/asset-metadata-browser-final.log2pass0fail0skip covers empty/café/multiline,
  zero uploads, roundtrip, metadata edit canceling pending save and existing asset
  races. Earlier run /tmp/asset-metadata-browser.log hit a navigation failure during
  rebuilding dist; final run after build supersedes it. Inspected updated phone
  /tmp/scene-assets-390.png: readable fields, package icon and retained scene.
- Verification: /tmp/asset-metadata-core-final.log/.status full check exit0, wrapper
  /tmp/asset-metadata-build.log passes. All existing test assertions preserved;
  spec/trace settlement repeated. Initial run had one stale catalog entry for the
  owner-removed glyph-profile selection; only the index entry was removed, preserving
  the source/manifest/provenance and RND-R139 checks. Final full rerun passes.
  Prior6Draft gaps remain, no new gaps/orphans.
  /tmp/asset-metadata-public.log confirms200 and matching final JS/CSS/fields/icon.
- Next: owner feedback. Same portable-download persistence as previous handover;
  no repository writes/autosave. Webapp outside core Git; publication/boundary/
  checkpoint cleanup remains separate. Working-tree changes only, no broad staging,
  legacy edits, pushes/history rewriting. Prior unrelated wrapper limitations remain.


### Scene Assets and portable Save scene — 2026-12-05

- Objective: owner accepted Assets panel replacing misplaced font controls, named
  fonts/environment management and Save scene in the menu. SPEC0730 RND-R160–163
  independently reviewed/revised and ADR0009 approved before implementation;
  companion0280/0640/0660/0710 pane/font/menu contracts amended. No engine/schema/API
  changes or backend/repository writes. SPEC0730 Verified after conformance PASS.
- Completed UI: Assets/Editor/Gallery/none exclusive toggles; Gallery-first retained.
  Existing bundled/local font pickers now in Assets with target binding name,
  inventory/removal, HDR upload/existing-resource selection, detach/rotation/intensity,
  visible errors and readonly manifest. Selected Assets styled; inactive environment
  fields disabled. Editor no longer contains font disclosure. Save scene menuitem
  works for edited/uncompiled source; folder picker accepts .mdg and .scene.json.
- Document model: scene-document.ts uses existing scene parser/loaders to prepare
  source/fonts/active HDR before commit; images/inactive maps remain lazy opaque
  bytes. All bundled samples use companion manifests, replacing font-name special
  cases. Four font demo manifests declare local-font. Each new document replaces
  font ownership; plain MDG starts minimal assets. Metadata/presets/thumbnail preserved.
- Asset edits: same-kind names replace, cross-kind collisions reject; binding-name
  field targets next operation rather than renaming. Resource delete clears direct
  thumbnail/active env references; preset dangling references reject. Detach keeps
  environment resource. Successful preparation commits editable asset state even
  when MDG/backend compilation subsequently fails, with normal preview/diagnostics.
- Portable save: current UTF8 source and every declared resource embedded in one
  compact model.scene.json; validates final font/active HDR snapshot. Decoded source/
  resources16MiB limit; exact UTF8 serialized JSON64MiB limit before download/import
  parse. No ZIP, external-file export, thumbnail editing or filesystem persistence.
  Source/settings/asset/document generations cancel stale acceptance; only newest
  Save downloads. Manifest preview refreshes after source acceptance, not before.
- Evidence: missing helper red /tmp/scene-assets-red.log. CPU5pass1optional native
  skip /tmp/scene-assets-unit.log covers Unicode/font roundtrip/isolation, invalid
  HDR/font/changed external bytes, dangling presets, source and exact byte limits.
  Native /tmp/scene-assets-final-browser.log3pass0skip: gallery fonts/env loading;
  resource edits, invalid retention, HDR/settings/portable edited-source save/reopen,
  bad JSON retention, responsive layouts; delayed font/new scene cancellation,
  committed font removal causing compile failure, edited-source save cancellation,
  reverse-order Saves yielding only newest download. No assertions/timeouts weakened.
- Regression/build: /tmp/scene-assets-regressions.log menu/gallery cases pass; its
  visibility failure exposed zero-height preview with no pane in short landscape.
  Specified/fixed minimum240px row; /tmp/scene-assets-layout-final.log final1pass
  retains loaded font/undo/Tab, ray settings and zero GPU pipeline/map recreation
  checks. Inspected /tmp/scene-assets-390.png and667.png. Final wrapper build
  /tmp/scene-assets-build-final.log succeeds; final TS /tmp/scene-assets-types-final.log
  and Biome pass. Shared lighting and renderer APIs unchanged.
- Full check: /tmp/scene-assets-core.log/.status exit0;261filespass/9optional skipped,
  1157testspass/31optional skipped. Includes final6 asset tests; final static checks
  repeated after settlement. Trace80specs/508IDs/502covered, six prior Draft gaps,
  no new gaps/orphans. Independent final conformance PASS across all four IDs.
- Hosting: https://7vygumr6o72y.shares.zrok.io/ serves rebuilt Assets/Save scene app.
  /tmp/scene-assets-public.log confirms200, matching JS/CSS and manifest-owned font.
  Existing static server/tunnel retained. Historical thumbnails unchanged; source/
  asset dependency hashes unchanged, no thumbnail regeneration required here.
- Next: owner feedback; optional thumbnail authoring, metadata forms or external-file
  bundle export remain future work. Local JSON with unresolved relative paths reports
  failure; use exported portable JSON to reopen without companion files. Webapp is
  still outside core Git; publication/repository-boundary/checkpoint cleanup remains
  separate. Working-tree changes only, no broad staging, legacy edits, pushes/history
  rewriting. Full-wrapper historical unrelated fixtures are not claimed passing.


### Shared preview lighting rig — 2026-12-05

- Objective: owner selected one bounds-relative preview rig for scenes without
  declared lighting/environment. SPEC0720 RND-R156–159 independently reviewed,
  revised and ADR0009 approved before code; companion0115/0190 notes preserve
  engine model-light and authored ray compatibility semantics. No shader/engine/
  library API changes, custom shader override, source injection or new UI settings.
- Completed: webapp/src/preview-lighting.ts creates key/fill/rim RenderFrame lights
  for WebGL2, WebGPU raster and ray tracing. Empty lightrule, any frame lights, or
  an environment (including intensity0) suppress fallback. World-fixed offsets/RGB
  are shared; ray powers multiply by PI*reference-distance-squared once. Existing
  authored-light legacy normalization/Scene intensities opt-out remains separate;
  Scene intensities does not remove a generated rig in an otherwise unlit scene.
- Bounds/cache: first rendered pose after accepted geometry upload, mesh plus
  affine analytic-ball bounds; missing/zero supplied palette entries excluded.
  Center clamped±999000 and scale[0.0001,100] keep generated positions/powers
  within ray1e6 limits. Extreme fits are approximate; empty/degenerate defaults
  deterministic. Retained pose/camera changes reuse bounds until upload. Host compile
  rollback preserves accepted rig/pending geometry, legacy reference, declaration
  policy and last source/display frame on failure. Source, geometry and STL untouched.
- Tests first/evidence: missing helper red /tmp/preview-lighting-red.log. Tagged
  CPU6pass1optional native skip /tmp/preview-lighting-unit.log, independently rerun.
  Native /tmp/preview-lighting-verified-browser.log4pass0fail0skip covers all3backends:
  sphere shaped lighting, deliberate empty-light suppression, same STL/source,
  ray Scene intensities and failed-edit redraw retaining darkness. Actual canvas
  readback excludes DOM diagnostics, with lit readback guard preventing blank-canvas
  false positives. Screenshots /tmp/shared-preview-lighting-{webgl2,webgpu,pathtracer}.png
  inspected: directional shading; backend shading differences remain intentional.
- Regressions: existing export, camera/reset and both environment-mode suites pass
  /tmp/preview-lighting-browser.log. Corrected playback passes in
  /tmp/preview-lighting-final-browser.log; that run's DOM-overlay screenshot assertion
  is superseded by final direct-canvas checks. Animation fixture uses real native file
  input because it still exists but was removed from SAMPLES before this task; no
  selector restoration or assertion weakening. Tracer adapter now only converts
  authored lights; all4 adapter tests pass /tmp/preview-lighting-tracer-adapter.log
  after canonical pathtracer fixture path correction. Wrapper build passes
  /tmp/preview-lighting-build-final.log. Initial cross-project type-only alias errors
  resolved by relative type imports without runtime dependency changes.
- Full check: /tmp/preview-lighting-core-verified.log/.status exit0; all static/spec/
  trace/test/build checks pass with two workers. Earlier full run found one existing
  RND-R139 mismatch (113SAMPLES versus114gallery entries). Removed only stale
  animation index entry; source/manifest/provenance retained. Targeted gallery passes
  /tmp/preview-lighting-gallery.log; full check rerun preserves assertions/timeouts.
  Trace79specs/504IDs/498covered; six prior Draft gaps, no new gaps/orphans.
  Final result1152pass/30optional skips,260filespass/9skip; independent conformance
  PASS across RND-R156–159 and SPEC0720 Verified. No remaining source blockers.
- Hosting: https://7vygumr6o72y.shares.zrok.io/?sample=sphere.mdg serves the rebuilt
  app; /tmp/preview-lighting-public.log confirms200, matching JS/CSS and113entry
  catalog. Detached static server/tunnel retained. Existing gallery thumbnails are
  historical renders and are not regenerated by this scope; new live views use rig.
- Next: owner feedback or next selected task. No open design questions. The rig fits
  initial uploaded pose rather than full animation swept bounds. Webapp remains outside
  core Git; repository-boundary/publication cleanup and reviewed checkpoint commits
  remain separate pending work. Working-tree changes only; no broad staging, legacy
  edits, pushes or history rewriting. Other historical full-wrapper native limitations
  remain separate and are not claimed passing.


### Actions menu and scene parameter overlay — 2026-12-05

- Objective: owner-requested rightmost Codicon menu for Compile/Export STL/PNG and
  hover scene overlay containing preset selector followed by stacked parameter sliders.
  SPEC0710 RND-R151–155 independently reviewed/revised and ADR0009 approved before
  implementation; SPEC0700 presentation amended first. No library/API/renderer changes.
- Completed menu: #action-menu-button with local menu glyph opens named native
  menuitem buttons retaining #compile/#stl/#png, full labels and disabled states.
  Enter/Space/click and ArrowUp/Down/Home/End work, disabled actions are skipped;
  selection/Escape/Tab/outside pointer dismiss with appropriate focus. Ctrl/Meta+Enter
  still compiles without opening the menu. PNG selection closes correctly even when
  export synchronously disables the selected button. All-disabled menu retains trigger
  focus and dismisses by Tab. Settings/menu glyphs bring pinned local font CSS to10.
- Completed overlay: #scene-parameter-controls inside #view consumes no layout space.
  Hover reveals preset-first region; leaving hides unless pinned or focus is inside.
  Parameters toggle supplies touch/keyboard access. Escape restores toggle focus;
  outside pointer clears pin and latches dismissal until re-entry/explicit activation.
  Empty metadata hides/reset wrapper. Panel scrolls internally on narrow/short scenes;
  events stay off canvas camera controls. Text fallback remains if font fails.
- Parameters: stacked named numeric ranges/readouts, native boolean/enum controls.
  Authored bounds retained; missing finite UI bounds include accepted defaults/values
  and expand for presets without shrinking during reuse or adding engine constraints.
  Parameter edits/presets/same-source Compile reuse nodes and sync values, preserving
  drag/focus, selected preset and expanded bounds. Manual parameter edits clear preset;
  source/backend replacements may rebuild/reset. Existing compile/engine behavior used.
- Evidence: missing-menu native red before implementation /tmp/actions-overlay-red.log.
  Wrapper production build /tmp/actions-overlay-build.log passes. All four new native
  cases pass in /tmp/actions-overlay-final-native.log (that run also exposed an old
  Knots URL, corrected separately); /tmp/actions-overlay-knots.log final1pass0fail0skip
  verifies actual Knots controls/preset/render and canonical legacy/knots.mdg URL.
  New cases exercise keyboard/all-disabled/menu actions, hover/touch/dismissal/empty,
  continuous drag/focus/node identity, unbounded5/-4/12 values, preset and same-source
  compile retention, actual changed PNG/STL, overlay-free identical exports and camera
  pan/reset outside panel. Explicit-camera/color fixture keeps image checks meaningful.
- Existing regressions: /tmp/actions-overlay-browser.log records16 existing editor/
  shortcut/export/file/focus/playback/backend/camera/pane/icon cases passing, plus3new
  cases. Its two test-fixture failures (obsolete Knots path and black camera fixture)
  are resolved by the final evidence above; no assertions/timeouts weakened. Helpers
  open the actual menu/overlay before moved actions, including affected preset tests.
- Full verification: /tmp/actions-overlay-core.log/.status exit0; typecheck/lint/specs/
  trace/test/build all pass with two workers. 259files pass/9optional skipped;
  1146tests pass/29optional skipped. Trace78specs/500IDs/494covered, six prior Draft
  gaps, no new gaps/orphans. Independent source review has no remaining blockers;
  same-source control/preset/bounds preservation was fixed and covered after review.
  Final independent conformance PASS across all five IDs; SPEC0710 is Verified.
- Visual/hosting: inspected updated /tmp/actions-overlay-{1440,390,667}.png and
  /tmp/actions-menu-{1440,390}.png; menu/readouts/scrolling fit, scene remains active.
  https://7vygumr6o72y.shares.zrok.io/ serves rebuilt menu/overlay/assets (200).
  Existing detached static server/tunnel retained; metadata /tmp/modeler-webapp-server.json
  and /tmp/modeler-zrok-share.json. Gallery-first, Editor/Gallery/none, font/ray
  disclosures and128samples/Canvas1x/collapsed defaults retained.
- Next: owner UX feedback or selected publication work; no open design questions.
  Webapp remains outside core Git; repository-boundary/publication cleanup and reviewed
  checkpoint commits remain separate pending work. Working-tree changes only, no broad
  staging/legacy edits/push/history rewriting. Prior full-wrapper adapter fixture-path
  and historical native limitations remain separate; not claimed passing.


### Codicon toolbar trial — 2026-12-05

- Objective: owner accepted the Codicon trial for common webapp actions. SPEC0700
  RND-R147–150 reviewed independently and approved under ADR0009 before code;
  companion0280/0660 notes permit icon presentation with unchanged pane semantics.
- Completed: bundled pinned @vscode/codicons0.0.46-24 TTF (149508 bytes), CC-BY4
  font/MIT code notices and provenance under webapp/public/icons. No extension/CDN
  dependency. Scoped eight-glyph CSS uses20px symbols,40px desktop/44px narrow targets.
  Font readiness switches from visible text only after FontFace loading succeeds;
  absent API, rejected or empty results retain text without exposing private-use glyphs.
- Actions: Open, Editor/Gallery, Compile, Reset and Play/Pause use icons with explicit
  native accessible names/tooltips; STL/PNG formats stay visible. Native IDs, types,
  pressed/disabled/focus and actions retained. setPlayLabel updates existing spans,
  aria-label/title only. Gallery-first and deselectable panes preserved; ray defaults
  remain128samples/Canvas1x/collapsed. No renderer/engine/API changes.
- Tests first: pinned asset test failed before implementation (missing asset,
  /tmp/icon-toolbar-red.log), then passed including real outlines for all eight glyphs.
  Native tests cover names/targets/overflow/keyboard, Play/Pause/seek/natural end/
  compile/static reset with node identity, blocked/no-API/empty font fallback, and
  delayed readiness retaining edited source, focus, canvas/editor nodes and zero
  geometry buffer uploads. Corrected test-only ambiguous file selector and animated
  sphere fixture assumption by using scoped Open control and static ring fixture.
- Evidence: wrapper build /tmp/icon-toolbar-build.log passes. Final tagged asset+
  native witness /tmp/icon-toolbar-verified-browser.log passes both tests and invokes
  all six native acceptance cases with zero skips. Earlier /tmp/icon-toolbar-browser.log
  records all nine existing layout/edit/shortcut/export/file/focus/playback/editor/
  camera/pane regressions passing; that initial run's new selector failure is fixed
  in the final witness. /tmp/icon-toolbar-final-native.log additionally proves natural
  completion and delayed-readiness checks (its static-fixture assertion was corrected).
- Full verification: /tmp/icon-toolbar-core-final.log and .status record npm run
  check exit0 with two workers and unchanged tests/timeouts. All static/spec/trace/
  tests and ESM/UMD/declarations pass. Prior run terminated with SIGTERM before
  completion; detached supervisor completed the replacement. Trace77specs/495IDs/
  489covered; six existing Draft gaps, no new gaps/orphans. Independent source review
  found no blockers; identified evidence gaps closed. SPEC0700 is Verified.
- Visual/hosting: inspected /tmp/icon-toolbar-1440.png,390.png,667.png: actual glyphs,
  readable exports, preserved focus/layout. https://7vygumr6o72y.shares.zrok.io/ serves
  rebuilt toolbar, localfont and notice (all200); font SHA256matches pinned source.
  Existing detached static server/tunnel retained; metadata /tmp/modeler-webapp-server.json
  and /tmp/modeler-zrok-share.json. No credentials in docs/source.
- Next: owner feedback on icon choices or next selected UX/publication work. No open
  decisions for this trial. Existing webapp remains outside core Git; publication/
  repository-boundary cleanup and reviewed checkpoint commits remain separate pending
  work. Changes are working-tree only, no broad staging/legacy edits/push/history
  rewriting. Full-wrapper adapter fixture-path and historical native limitations
  remain separate and are not claimed passing.


### Ray-tracing defaults and collapsed startup — 2026-12-05

- Objective: owner-requested webapp defaults128samples, Canvas1× resolution and
  collapsed ray controls. Amended SPEC0640 RND-R133 and companion0190 RND-R088
  before code, retaining384 as a fixed-size option. ADR0009 approval after checklist/
  self-review and independent environment_review; plan0640 includes this amendment.
- Completed implementation: three HTML default changes only: select128samples,
  select canvas mode and remove open from details#trace-controls. Native disclosure
  also starts closed when reused for mapped-WebGPU Environment controls. Font panel
  remains open. Existing main/engine/library factory logic unchanged; host passes
  selected values to the tracer. Canvas1× uses CSS side independent of DPR.
- Runtime/reload: controls continue rendering/progress while closed. User-chosen
  quality and open/closed state survive backend/source/pane switches. Fresh/reload
  defaults reset128/Canvas1×/closed; font disclosure returns open. Editor/Gallery/none
  behavior and Gallery-first startup remain unchanged.
- Tests/docs: new native RND-R133/R088 case checks JS-disabled HTML plus runtime,
  DPR1/2 Canvas backing,128/128ready progress while collapsed, explicit8/fixed128
  retention across modes/panes, and reset after reload. Existing quality-action
  helpers expand the actual native summary before interacting (no direct .open
  mutations); disclosure and resolution assertions updated without weakening deep
  resize/capture/state checks. Fixed384 now explicitly selected/tested. Gated control
  panel witness includes the new defaults test; README describes new defaults.
- Evidence: /tmp/ray-defaults-red.log fails on old64sample default before code.
  Wrapper production build passes (/tmp/ray-defaults-build.log). Native Chrome158
  NVIDIA/Pascal fallback=false /tmp/ray-defaults-browser.log passes5/5, zero skips:
  new defaults, DPR/capture/failed resize, disclosure preservation and both environment
  modes. Inspected /tmp/ray-defaults-collapsed-dpr1.png anddpr2.png: active preview
  and collapsed summary visible. Independent source/test review has no blockers.
- Final verification: npm run check exits0 (/tmp/ray-defaults-core-check.log),
  with two Vitest workers and unchanged assertions/timeouts:1145pass/27existing
  optional skips;258 passing files/eight skipped. All static/spec/trace and ESM/UMD/
  declarations pass. Independent conformance PASS; SPEC0640/RND-R088 amendments
  Verified. Trace491IDs/485covered, six prior Draft gaps; no new IDs/gaps.
- Next: owner-selected UX/publication work; this ray-default scope is complete
  with no open decisions. Defaults128/Canvas1×/collapsed apply on fresh/reload;
  runtime user choices remain retained across scene/renderer/pane transitions.
- Hosting: https://7vygumr6o72y.shares.zrok.io/ serves rebuilt defaults; verified200,
  samples128, resolutioncanvas and no ray open attribute. Existing detached static
  server/tunnel retained; metadata in /tmp/modeler-webapp-server.json and
  /tmp/modeler-zrok-share.json. No credentials in docs/source.
- Repo caution: webapp remains outside core Git and changes remain working-tree
  changes. Publication/repository-boundary cleanup and reviewed checkpoint commits
  remain separate pending work. No broad staging, legacy edits, pushes or history
  rewriting. Prior unrelated full-wrapper adapter fixture-path/historical native
  fixture limitations remain separate; not claimed passing.


### Deselectable Editor/Gallery pane buttons — 2026-12-05

- Objective: owner-requested removal of separate Hide editor/gallery control;
  clicking the selected Editor/Gallery button hides it, permitting no selection.
  Amended SPEC0660 RND-R141 and companion0280 RND-R128 before implementation;
  ADR0009 approval after checklist/self-review and independent environment_review.
  Plan0660 includes transition-matrix and verification tasks.
- Completed implementation: a single nullable workspacePane tracks editor/gallery/
  none. Each button toggles its own selected state off or selects its pane; hidden
  flags, aria-pressed and full-preview layout derive from that state. Removed old
  toggleEditorEl, separate paneHidden state, header button/handler and obsolete CSS
  selector. Editor/Gallery retain native keyboard behavior, aria-controls and stable
  labels, with Show or hide tooltips. Gallery remains the fresh/reload default.
- Preservation: source/history/selection/diagnostics/export state, editor/canvas/
  renderer, metadata/filter/disclosure state and playback survive visibility changes.
  Both hidden panes leave layout and Tab order; Preview fills the main grid at
  desktop/phone/short landscape. No model/source/image/API/engine changes.
- Tests/docs: migrated existing hide/show assertions to the active Editor or Gallery
  button and pressed state, retaining deep undo/tab/focus/playback/zero-upload checks.
  Added native Editor/Gallery/none transition matrix with pointer/Space/Enter, both
  flags, focus, hidden Tab exclusion, full-layout bounds, filters/source/object identity
  and responsive screenshots. Gallery Vitest native witness now includes the matrix.
  README and environment-demo instructions describe deselection instead of old button.
- Evidence: /tmp/pane-toggles-red.log fails because old separate button still exists.
  Wrapper production build passes (/tmp/pane-toggles-build.log). Native Chrome158
  NVIDIA/Pascal fallback=false passes12/12 with zero skips (/tmp/pane-toggles-browser.log):
  toggle matrix plus startup, gallery loading/filter/races/failure, editor/undo/layout,
  disclosures and both environment modes. Inspected /tmp/pane-toggles-none-1440.png
  and390.png; both show Preview occupying the full main layout with no selected pane.
  Changed conditional-witness file passes Biome after broadening native pattern.
- Final verification: npm run check exits0 (/tmp/pane-toggles-core-check.log), using
  two Vitest workers and unchanged assertions/timeouts:1145pass/27existing optional
  skips;258 passing files/eight skipped. All static/spec/trace and ESM/UMD/declaration
  builds pass. Independent conformance PASS; SPEC0660/RND-R128 amendments Verified.
  Trace491IDs/485covered with six prior Draft gaps; no new requirement IDs or gaps.
- Next: owner-selected UX/publication work. This pane-toggle scope is complete with
  no open decisions. Gallery remains the default; clicking its selected button
  clears both selections and gives Preview the whole main layout.
- Hosting: https://7vygumr6o72y.shares.zrok.io/ serves rebuilt controls; verified200,
  no separate toggle-editor element and both toolbar tooltips present. Existing
  detached static server/tunnel retained; metadata in /tmp/modeler-webapp-server.json
  and /tmp/modeler-zrok-share.json. No credentials in docs/source.
- Repo caution: webapp remains outside core Git and working-tree changes remain
  uncommitted. Owner-requested publication/repository-boundary cleanup and reviewed
  checkpoint commits are separate pending work. No broad staging, legacy edits,
  pushes or history rewriting. Prior unrelated full-wrapper adapter fixture-path
  and historical native fixture limitations remain separate; not claimed passing.

### Gallery-first webapp startup — 2026-12-05

- Objective: owner-requested Gallery default instead of Editor. Amended SPEC0660
  RND-R141 and companion0280 before code; ADR0009 approval after checklist/self-review
  and independent environment_review. Existing plan0660 has startup amendment.
- Completed implementation: initial HTML shows Gallery/hides Source with matching
  pressed state and Hide gallery aria-controls; main.ts initializes Gallery and
  starts metadata loading once. Initial preview compilation is independent, including
  metadata failure. Editor remains available through the existing toolbar switch;
  pane visibility preserves source/history/canvas/playback/settings as before.
- Catalog repair: current sample-library.ts already had canonical pathtracer/* IDs,
  while gallery.json/provenance retained11 flat IDs. Aligned only catalog IDs and
  provenance keys (no model/image changes); all114 cards now load without warnings.
  Startup normalizes historical flat trace query IDs with sampleSourcePath and uses
  canonical pathtracer/trace-shadows fallback, preserving selector/current-card state.
- Tests/docs: editor-focused openPage explicitly selects Editor; URL instrumentation
  and metadata-failure routes install before automatic startup requests. Custom
  unavailable-WebGPU and post-reload font tests explicitly enter Editor before input.
  New RND141 case covers JS-disabled HTML, fresh/reload, legacy/direct/backend links,
  canonical selection, decoded thumbs, metadata failure/Editor recovery and phone
  layout. Red /tmp/gallery-default-red.log fails before change. README updated.
- Evidence: initial targeted native8/8 pass (/tmp/gallery-default-browser.log), extra
  unavailable-WebGPU/font2/2 pass (/tmp/gallery-default-extra-browser.log); final
  strengthened startup case1/1 pass (/tmp/gallery-default-startup-verified.log).
  Wrapper production build passes (/tmp/gallery-default-build-final.log). Inspected
  /tmp/gallery-default-desktop.png (114/114 readable cards) and mobile.png (intentional
  metadata503 recovery with live preview). Independent focused gallery CPU3pass1native
  skip. First full check caught catalog mismatch; next was interrupted after asset
  check timed out under heavy concurrent load. No assertions/timeouts weakened.
- Final verification: full npm run check with VITEST_MAX_THREADS/FORKS=2 and
  MIN_THREADS/FORKS=1 exits0 (/tmp/gallery-default-check-verified.log):1145pass,
  27 pre-existing optional skips;258 passing files/eight skipped. All static/spec/
  trace/ESM/UMD/declaration checks pass, unchanged assertions/timeouts. Independent
  final conformance PASS; SPEC0660 amendment Verified.491 requirement IDs/485covered;
  six pre-existing Draft gaps remain. Prior full-wrapper adapter fixture-path and
  historical native fixture limitations remain separate and are not claimed passing.
- Next: owner-selected UX/publication work; this startup scope has no open questions.
- Hosting: prior zrok tunnel had stopped (old URL502) while local server still200.
  Restored authorized detached share via existing account, now
  https://7vygumr6o72y.shares.zrok.io/ (verified200/Gallery-first HTML). Existing static
  server remains127.0.0.1:5174 serving webapp/dist. Runtime metadata remains in
  /tmp/modeler-webapp-server.json and /tmp/modeler-zrok-share.json; no credentials
  in source/docs. Old ypjlkwkud2bi URL is obsolete.
- Repo caution: owner identified accumulated commit backlog during publication
  discussion. Webapp remains outside core Git; changes are still working-tree
  changes. Publication/repository-boundary cleanup and reviewed checkpoint commits
  remain pending. No broad staging, legacy edits, pushes or history rewriting.

### Compact skirt dancer — 2026-12-05

- Objective: new dancing girl with pink skirt, orange trousers, yellow T-shirt,
  purple hair/tassel and fewer vertices, borrowing AURORA's construction ideas.
  SPEC0690 approved before implementation under ADR0009 after author checklist
  self-review and independent skirt_review approval. Plan: plans/0690-skirt-dancer.md.
- Completed: standalone editable webapp/public/samples/skirt-dancer.mdg (491lines,
  approximately16KB), reusable capped six/eight-sided limb/body profiles, small
  beveled head/clothing profiles, five separate digits per hand and a tied purple
  ponytail with five separated tassel strands. No dense loft generator or BALL
  tessellation. Mesh helpers scope pen changes away from child joint pivots.
- Reduction: actual emitted non-indexed vertices3468 vs29688 for human-dancer:
  88.3185percent fewer. Tagged tests enforce <=6000 and <=40percent of previous
  human at0/.5/2/4/6/8 seconds, not source-token counts. Human dancer and AURORA
  retained unchanged. /tmp/skirt-vertex-counts.json records measured counts.
- Motion: closed eight-second absolute tracks; torso/head, paired arm/leg chains
  and independent ponytail/fringe motion. Quarter-second offline two-bone leg keys
  preserve actual sole contact within .005m; no runtime IK extension. Existing
  dynamic/reference mode keeps full profile surfaces submitted during seeks.
- Integration: skirt-dancer.mdg selector/direct URL, searchable Skirt Dancer card,
  actual192px rendered thumbnail and source-matching provenance. Wrapper build
  passes /tmp/skirt-web-build-final.log. Final thumbnail/provenance synced into
  dist after rendering; source assets and built counterparts match.
- Evidence: initial red5/5 in /tmp/skirt-red.log, five tagged tests cover
  GEO-R067/GEO-R068/GEO-R069/RND-R146. Independent focused5/5 passes. Native
  Chrome158 NVIDIA/Pascal fallback=false confirms direct load, multiple seeks,
  playback, camera orbit/oblique capture, gallery search/image decode/activation
  (/tmp/skirt-browser-final.log). Final /tmp/skirt-dancer-{start,wave,0.5,1,4,6,
  oblique}.png visually show requested outfit, tassel and connected anatomy with
  skirt front clear. Independent final conformance PASS and5/5 focused pass. Full npm check exits0 (/tmp/skirt-core-check-final.log):1145pass/27existing optional skips,258files/eight skips; typecheck/lint/spec/trace/ESM/UMD/types pass. Trace491IDs/485covered, six pre-existing Draft gaps. SPEC0690 Verified.
- Decisions: stylized profile geometry prioritizes the requested reduction; no
  cloth/hair simulation or photorealism. Tassel is a tied purple ponytail ending
  in separated strands. Native initial seek captures omitted some retained profile
  surfaces; existing dynamic mode chosen, no renderer/engine/API changes.
- Next: owner feedback on appearance or dance. No open design question.
- Repo caution: extensive pre-existing uncommitted changes retained. Webapp outside
  nested core git means no isolated reproducible feature commit includes this
  delivery without unrelated baseline work; no broad staging/partial feature
  commit. No legacy/loop-control edits, pushes or history rewriting.

### Procedural human dancer — 2026-12-05

- Objective: owner-requested fairly realistic human able to dance. SPEC0680
  approved before implementation under ADR0009 after author checklist self-review
  and independent dancer_review spec approval. Plan: plans/0680-human-dancer.md.
- Completed: human-dancer.mdg and deterministic Python3 authoring script
  webapp/scripts/generate-human-dancer.py. Smooth-shaded elliptical lofts provide
  adult head/face/ears/hair, neck, torso/pelvis, paired limbs, five digits per hand,
  teal shirt, dark trousers and sneakers. This is a procedural articulated figure,
  not a scan or photorealistic skin/deformation model.
- Motion: eight-second closed groove,33 absolute quarter-second keys. Body weight
  shifts, articulated spine/chest/head, shoulders/elbows/wrists and hips/knees/
  ankles. Offline two-bone solutions plant shoes at z0; no runtime IK extension.
  Existing dynamic/reference mode selected for dense explicit triangle surfaces.
- Integration: human-dancer.mdg selector/direct URL and searchable Human Dancer
  Gallery card, actual192px rendered thumbnail and matching source provenance.
  Wrapper production build passes /tmp/dancer-web-build-final.log; final static
  thumbnail/provenance synced into dist after rendering, source/dist mdg match.
- Evidence: four tagged tests cover GEO-R065/GEO-R066/RND-R145: finite/bounded
  anatomy, closed/repeated samples and isolated joint motion, actual transformed
  shoe soles at all33 keys, registration/metadata/PNG. Initial red evidence in
  /tmp/dancer-red.log; independent focused4/4 pass. Native Chrome158 NVIDIA/Pascal
  fallback=false verifies direct load, multiple seeks, playback and gallery search/
  image decode/activation (/tmp/dancer-browser-final.log). Final screenshots in
  /tmp/human-dancer-{start,wave,0.5,1,4,6}.png show front-facing connected limbs,
  visible hands, readable face and corrected shirt hem. Independent final conformance PASS.
- Decisions/cautions: no visible platform; floor denotes mathematical z0. Native
  render/capture intermittently omitted an optional platform despite identical CPU
  geometry/API submission, independently diagnosed; no engine fix claimed. Rigid
  joint surfaces approximate clothed anatomy; between-key foot interpolation is
  approximate, while authored quarter-second keys meet .005m sole tolerance.
- Earlier full suite had1139passes and one stale gallery-provenance assertion
  because source was revised during the run; final rerun uses frozen source and
  regenerated thumbnail/hash. No assertion weakened. Final npm run check exits0:1140pass/27existing optional skips,257files/eight skips; typecheck/lint/spec/trace/ESM/UMD/types pass (/tmp/dancer-core-check-final.log). Trace487IDs/481covered, six pre-existing Draft gaps. SPEC0680 Verified.
- Next: owner feedback on appearance or dance choreography. No open design question.
- Repo caution: extensive pre-existing uncommitted changes retained. Webapp outside
  nested core git means no isolated reproducible feature commit can include this
  delivery without unrelated baseline work; no broad staging or partial feature
  commit. No legacy/loop-control edits, pushes or history rewriting.


### Happy animated Christmas tree — 2026-12-05

- Objective: owner-requested new animated webapp model: happy Christmas tree with
  arms, hands, eyes and mouth. SPEC0670 approved before implementation under
  ADR0009 after author checklist self-review and independent spec review.
- Completed: webapp/public/samples/christmas-tree.mdg, three green conical tiers,
  trunk, gold star, red/gold baubles, white eyes/dark pupils, upturned smile and
  two jointed arms with five separated glove digits per hand. Eight-second body
  sway and waving arm use existing closed absolute keyframe tracks. Fixed camera
  and lights. No engine/API/legacy edits. Existing default document retained.
- Integration: selector/direct URL christmas-tree.mdg; searchable Gallery title
  Happy Christmas Tree; metadata manifest, actual 192px engine-rendered PNG and
  source-hash provenance. Wrapper production assets rebuilt, including new sample.
- Evidence: three new tagged tests cover GEO-R063/GEO-R064/RND-R144; red before
  implementation in /tmp/christmas-red.log. Independent focused run 3/3 pass and
  independent conformance review PASS. Native Chrome158 NVIDIA/Pascal fallback=false
  verifies direct load, seek/playback, gallery search, image decode and activation
  (/tmp/christmas-browser-final.log). Start/wave screenshots visually inspected:
  /tmp/christmas-tree-start.png and /tmp/christmas-tree-wave.png. Initial profile
  extrusion and cumulative pen issues corrected before final visual approval.
- Full npm run check exits0:1136pass,27existing optional skips,256files/eight skips;
  typecheck/lint/spec/trace and ESM/UMD/types builds pass. Trace484IDs/478covered,
  six pre-existing Draft gaps/no new gaps. /tmp/christmas-core-check.log. Wrapper
  build passes /tmp/christmas-web-build-final.log. SPEC0670 Verified.
- Next: owner feedback or another model. No open decisions. Existing static share
  server configuration was preserved; refreshed dist contains the new model.
- Repo caution: extensive pre-existing uncommitted changes retained. Webapp is
  outside nested core git, so no isolated reproducible feature commit can include
  this delivery without unrelated baseline work; no broad staging or partial
  implementation commit made. No pushes/history rewriting/loop-control edits.


### Searchable thumbnail scene gallery — 2026-12-05

- Objective: owner-requested searchable library with thumbnail previews and exclusive
  Editor/Gallery panes in the webapp. SPEC0660 API-R032/RND-R139–R143 approved before
  implementation under ADR0009 after author checklist and independent spec review.
  Resolved pending/accepted selection states, metadata fallbacks and image lifetime;
  companion0610/0100/0280 contracts updated. Plan: plans/0660-webapp-scene-gallery.md.
- Completed: additive SceneManifest title/description/tags/thumbnail (image reference)
  metadata with strict validation and no implicit I/O. All111 bundled samples have
  metadata sidecars and actual192×192 engine PNGs embedded in named image resources.
  Gallery catalog is samples/gallery.json; generator webapp/scripts/generate-gallery.mjs
  and gallery-provenance.json record source/dependency hashes and render settings.
  Offline generation rendered all111 at t=0; traced images use128pixels/8samples/3
  interactions. External PNG/JPEG/WebP/GIF thumbnails also supported through bounded
  resource loading, signature checks and object URL cleanup.
- Host: first Gallery opening lazily loads metadata/images only, with six workers,
  stable order, search across title/description/tags/category/ID, category filtering,
  count/empty state and Retry/fallbacks. Opening cards uses existing versioned sample
  load/compile action; plain/font/environment examples and selector/direct URLs remain
  supported. Centralized sample IDs in src/sample-library.ts; historical flat trace-*
  IDs now resolve to existing pathtracer files. Existing registration-test reads moved
  to the centralized module; original query-flow/source/geometry assertions retained.
- Visibility: Editor starts selected. Native Editor/Gallery buttons show only one
  pane; existing hide/show follows that selected pane for preview-only layout. Source,
  editor identity/undo, canvas/backend, playback and disclosure/filter state survive
  pane changes. Cards stay visible after activation. Accepted ID controls current
  card/URL; failure restores selector and stale loads cannot replace current source.
  Edited/custom sources clear current marking; edited URL retains sample provenance.
- Evidence: /tmp/gallery-red.log records3 expected CPU failures before schema/helpers/
  assets existed. /tmp/gallery-generation.log completes111/111 native actual renders.
  Final npm run check exits0 (/tmp/gallery-core-check-final.log):1133pass,27 optional
  native skips,255 files/eight skipped; all static/spec/trace and ESM/UMD/types builds
  pass. Wrapper production build passes (/tmp/gallery-build-final.log). Native Chrome158
  NVIDIA/Pascal fallback=false /tmp/gallery-browser-regressions.log passes12/12 with
  zero skips: gallery browsing/filter/pane/keyboard/mobile,111URL release, font/env
  activation, failure/race/retry/safe metadata and existing editor/env/font/layout
  regressions. Inspected /tmp/scene-gallery-desktop.png and mobile.png after fixing
  image shrinking; dimension assertions prevent recurrence. Independent conformance PASS.
- SPEC0660 Verified;481 requirements/475 covered, all six new requirements covered;
  six pre-existing Draft gaps remain. Prior full-wrapper tracer-adapter.test.mjs
  missing trace-metallic-tendrils fixture path and historical native WebGPU fixture
  assertions remain unchanged; no claim that those separate suites now pass.
- Live share https://ypjlkwkud2bi.shares.zrok.io/ serves rebuilt Gallery UI and all111
  manifests with embedded PNGs, verified HTTP200. Choose Gallery in the toolbar;
  reload defaults to Editor. Existing detached static server/tunnel retained; metadata
  in /tmp/modeler-webapp-server.json and /tmp/modeler-zrok-share.json. No credentials
  in docs/source. Refresh an existing browser tab to load rebuilt assets.
- Next: owner-selected user-library/import/save workflows, preset cards or gallery
  preferences. Current gallery scope complete with no open decisions. Thumbnail
  regeneration is explicit via npm run gallery:generate after model/dependency changes.
- Repo caution: extensive pre-existing uncommitted prerequisites/sample reorganization
  retained. Wrapper sits outside nested core git; no isolated reproducible feature
  commit can include this delivery without unrelated baseline work. No broad staging,
  legacy/loop-control edits, push or history rewriting.


### WebGPU raster environment lighting — 2026-12-05

- Objective: start raster environment support with WebGPU. SPEC0650 RND-R134–R138
  approved before implementation under ADR0009 after authoring checklist/self-review
  and independent environment_review; companion API/profile/material/demo/control
  specs amended first. Plan: plans/0650-webgpu-raster-environments.md.
- Completed: optional snapshotted EnvironmentMap profile, deterministic SH9 diffuse
  and six bounded GGX prefilter levels, mapped background, surface-v1 and legacy
  shading, metal/rough reflection/emission and single-interface glass with TIR.
  Raw float bits use integer textures/manual filtering without optional GPU features.
  Shared projection inverse is extracted unchanged; mapped numeric bounds and
  incompatible custom shaders reject before GPU mutation/platform acquisition.
  Capture/update/resize remain atomic; owned textures release once on failure/loss/
  dispose. Default/custom no-map WebGPU ABI/capabilities and WebGL2 are unchanged.
- Host: current/explicit WebGPU is honored for all three existing environment demos.
  Environment controls reuse the disclosure, hide tracer-only fields and show raster
  limits; map/settings/disclosure state survive backend switches. Rotation/intensity
  work without injected preview lights. Plain source clears the map. Raster glass
  approximates a single interface; no scene shadows, object reflections, thickness,
  absorption or caustics. Docs and direct-link instructions updated.
- Evidence: CPU/host tagged red cases precede code (/tmp/webgpu-ibl-red.log and
  /tmp/webgpu-ibl-host-red.log). Final core npm run check passes1130 tests/26 optional
  skips,254 passing files/eight skipped; static/spec/trace and ESM/UMD/types builds
  pass (/tmp/webgpu-ibl-core-check.log). Native library image/background/material/
  roughness/TIR/legacy tint/snapshot/capture/loss/init/disposal checks pass with14
  environment textures freed once (/tmp/webgpu-ibl-browser-final.log). Native host
  regression run passes8/8 with zero skips, including existing WebGPU, demos, panels,
  editor, CodeMirror, edit and layout cases (/tmp/webgpu-ibl-host-final.log).
  Wrapper production build passes (/tmp/webgpu-ibl-host-build.log). Inspected three
  /tmp/webgpu-ibl-*.png screenshots. Independent conformance review PASS.
- SPEC0650 Verified;475 requirements/469 covered, all five new requirements covered;
  six prior Draft gaps remain. Existing full-wrapper missing sample path in
  tracer-adapter.test.mjs remains outside scope. Historical WebGPU browser-fixture.ts
  has stale ambient/tint assertions; unchanged, not claimed passing. The new native
  script checks current no-map ambient38/normal/depth/alpha and custom WGSL directly.
- Live share https://ypjlkwkud2bi.shares.zrok.io/ serves final built assets (JS contains
  Environment controls) and all three manifests, verified HTTP200. Direct links use
  ?backend=webgpu&sample=environments/01-studio-metals.scene.json (also02/03).
  Existing detached static server/tunnel retained; metadata in /tmp/modeler-webapp-
  server.json and /tmp/modeler-zrok-share.json. No credentials in docs/source.
- Next: owner-selected WebGL2 environment support or raster quality/performance
  work; WebGPU scope complete with no open decisions. Larger-map CPU prefiltering,
  BRDF LUT and visibility remain possible follow-ups, not delivered guarantees.
- Repo caution: extensive pre-existing uncommitted prerequisites/sample reorganization
  retained. Wrapper is outside nested core git; no isolated reproducible feature
  commit can include this delivery without unrelated baseline work. No broad staging,
  legacy/loop-control edits, push or history rewriting.

### Collapsible font and ray-tracing controls — 2026-12-05

- Objective: owner-requested visibility toggles for font/ray controls. SPEC0640
  RND-R132/R133 approved before code under ADR0009 after authoring/review checklist
  self-review and independent environment_review. Plan in plans/0640.
- Completed: native open details/summary wrappers labelled Font controls and
  Ray-tracing controls, with body IDs font-controls/trace-control-fields and
  aria-controls. No custom toggle JS or state duplication; existing font fields
  and ray-control fields/values stay in the DOM. trace-controls remains the
  backend-gated outer ID, now typed HTMLDetailsElement. Summary styling follows
  the dark UI/focus rules with mobile touch height; flex layout stays on bodies.
- Semantics: expanded on reload, independently collapsible with pointer/Space/
  Enter; hidden fields leave layout/Tab order. Font loading continues while hidden.
  State survives source/editor and raster/tracer transitions; no resource reload,
  editor/backend recreation or settings changes from visibility. Existing resize
  observer still fits preview; fixed ray resolution remains unchanged.
- Evidence: /tmp/control-panels-red.log fails on missing disclosure before code.
  Final native /tmp/control-panels-browser.log, Chrome158 NVIDIA/Pascal,
  fallback=false:6/6 pass, zero skips. Panel test covers pending font completion,
  selection/status/source/undo, focus/Tab exclusion, environment/quality retention,
  fixed128pixel output, zero new compute pipelines/map textures, identical canvas/
  editor, desktop/phone/short landscape, backend/editor transitions and reload.
  Existing environment demos, editor visibility, CodeMirror, edit and layout cases
  also pass. Inspected /tmp/control-panels-collapsed.png. Independent conformance PASS.
- Full core npm run check exits0 (/tmp/control-panels-core-check.log):1126 pass,
  24 optional skips;253 passing files/eight skipped; all static and ESM/UMD/types
  checks pass. Wrapper build passes (/tmp/control-panels-build.log). SPEC0640
  Verified;470 requirements/464 covered, both new covered and six prior Draft
  gaps unchanged. Full wrapper npm test still has the prior sample-path blocker;
  no unrelated sample files/routes/assertions changed and no claim it now passes.
- Live share https://ypjlkwkud2bi.shares.zrok.io/ serves rebuilt panels; verified200
  with both summaries/body references. Refresh to see the update. Existing
  background server/tunnel retained; state in /tmp/modeler-webapp-server.json and
  /tmp/modeler-zrok-share.json. No credentials in docs or source.
- Next: owner-selected UX or environment work. Existing sample-path/full-wrapper
  repairs remain separate. No open decision for the completed visibility scope.
- Repo caution: retain extensive pre-existing uncommitted prerequisites and sample
  reorganization. Wrapper is outside nested core git; no isolated reproducible
  feature commit can include this delivery without unrelated baseline work. No
  broad staging, legacy/loop-control edits, push or history rewriting.

### Webapp environment mapping demos — 2026-12-05

- Objective: owner-requested visual environment demos in the webapp. SPEC0630
  RND-R129–R131 approved before code under ADR0009 after authoring checklist /
  self-review and independent environment_review. Plan in plans/0630.
- Completed: three selectable/direct-link manifests under
  webapp/public/samples/environments/:01-studio-metals,02-daylight-diffuse,
  03-glass-gallery (all .scene.json), with separate current-DSL .mdg sources.
  Three analytic balls plus two ground triangles each; explicit cameras/materials,
  no authored LIGHTs or emission. Two original 128x64 synthetic HDR panoramas:
  studio warm/cool softboxes and daylight sky/ground/broad sun. Reproducible
  generator scripts/generate-environment-demos.ts and origin/usage README added
  as workspace files; no external assets, dependencies, randomness or library API.
- Wrapper src/scene-samples.ts explicitly prepares manifest/source/HDR through
  ./scene APIs; main accepts both together only after loadVersion guard. Failures
  and stale resolutions/rejections preserve accepted source/map. Demo chooses
  tracer even from raster/direct URL. TypeScript/Vite aliases admit @modeler/scene.
- Active map is host-owned across source editing, compilation, quality and
  backend switches. Environment name/intensity[0,10]/rotation[0,360]degree controls
  recreate immutable tracer backend; invalid values restore UI without replacing
  accepted renderer. Plain sample/file clears map; existing preview lighting returns.
  No preview-light injection with map, including the separate Lighting change path.
  Raster surface-v1 selection retains existing unsupported-material failure and
  tracer recovery restores settings; raster IBL remains out of scope.
- Tests-first: /tmp/environment-demos-red.log missing files;
  /tmp/environment-demos-browser-red.log absent selector. Four CPU asset tests
  pass (manifest-relative resolution, HDR radiance variation, material/camera/
  bounded geometry/determinism). Review found secondary Lighting handler bug;
  /tmp/environment-demos-lighting-red.log proves live LIGHT count3!=0 before fix.
  PNG capture can rerender and mask this preview-only issue, so regression checks
  live uniform LIGHT count0 before confirming black intensity0 PNG.
- Final native evidence /tmp/environment-demos-browser-final.log:Chrome158,
  NVIDIA/Pascal, fallback=false;5/5 pass, no skips. Three selector/direct-link
  demos, real environment textures, zero injected lights, repeated PNGs, rotation,
  zero/off-step/invalid intensity, edited source/quality/backend retention,
  HTTP/malformed HDR rejection, delayed success/failure races, plain sample/file
  clearing; existing CodeMirror/editor-toggle/edit/responsive layout tests pass.
  Screenshots /tmp/environment-demo-01-studio-metals.png,
  /tmp/environment-demo-02-daylight-diffuse.png and
  /tmp/environment-demo-03-glass-gallery.png inspected. Independent conformance PASS.
- Full core npm run check exits0 (/tmp/environment-demos-core-check.log):1126
  tests pass/23 optional skips;253 passing files/seven skipped, all static and
  ESM/UMD/declaration checks pass. Wrapper build exits0
  (/tmp/environment-demos-build.log). SPEC0630 Verified;468 requirements/462 covered,
  all three new covered, six pre-existing Draft gaps unchanged. Final spec/trace
  lint regenerated after status settlement. No claim that unrelated full wrapper
  npm test passes: old trace-metallic-tendrils path issue from prior handover remains.
- Live share https://ypjlkwkud2bi.shares.zrok.io/ serves rebuilt static assets.
  Append ?sample=environments/01-studio-metals.scene.json (or02-daylight-diffuse /
  03-glass-gallery) to open demos. All manifest/source/HDR dependencies verified200
  over share. Background server/tunnel state remains in /tmp/modeler-webapp-server.json
  and /tmp/modeler-zrok-share.json; URL lifetime depends on these processes.
- Next task: owner-selected HDR import/manifest UI, faster environment importance
  sampling or raster IBL. Existing unrelated sample-path repairs/full wrapper
  rerun remain separate. Quality remains user-selected; glass benefits from6–8
  interactions and128+samples. No open decision for the completed demo scope.
- Repo caution: preserve extensive uncommitted prerequisites and reorganized sample
  folders. Wrapper sits outside nested core git; no isolated reproducible feature
  commit can include this delivery without pre-existing uncommitted work. No
  legacy/loop-control edits, broad staging/push/history rewriting or credential
  recording. Existing zrok environment/share retained; no tokens in source/docs.

### Webapp editor visibility — 2026-12-05

- Objective: owner-requested hide/show editor in the separate webapp. Amended
  SPEC0280 before implementation with RND-R128; independent spec approval and
  authoring checklist/self-review under ADR0009. Plan: plans/0280-editor-visibility.
- Completed: Preview-header Hide editor/Show editor button with aria-controls /
  aria-expanded, complete source-pane hiding and one-cell responsive preview
  layout. Same editor and renderer remain alive; source/selection/history,
  diagnostics, exports and playback are preserved. Existing ResizeObserver fits
  the canvas. Visibility is page-local and defaults to shown on reload. Matched
  existing compact Reset view styling to avoid narrowing the phone preview.
- Tests/evidence: tests-first missing-control failure /tmp/editor-visibility-red.log.
  Final native Chrome158 NVIDIA/Pascal focused run4/4 pass, no skips:
  /tmp/editor-visibility-focused.log covers R128 and existing workspace, edited
  state and CodeMirror workflows. Witness proves zero program/geometry uploads
  and identical editor/canvas. Desktop/phone/short landscape, keyboard/tab/focus,
  undo/selection, diagnostics/playback and reload covered. Inspected screenshots
  /tmp/editor-visible.png and /tmp/editor-hidden.png. Independent conformance PASS.
- Full core npm run check exits0 (/tmp/editor-visibility-core-check.log):1122 tests
  pass/22 optional skips;252 passing files/seven skipped, all builds and static
  checks pass. Trace465 requirements/459 covered;new R128 covered, six prior Draft
  gaps unchanged. Wrapper build passes (/tmp/editor-visibility-build.log).
- Verification limit: full wrapper npm test exits1 before browser suite because
  an existing adapter test reads public/samples/trace-metallic-tendrils.mdg while
  file resides at public/samples/pathtracer/trace-metallic-tendrils.mdg. Three
  adapter tests pass, one ENOENT failure; evidence
  /tmp/editor-visibility-wrapper-check.log. No assertions/sample routes changed.
  SPEC0280 amendment is Implemented; do not claim full-wrapper Verified yet.
- Next: repair the pre-existing sample-path mismatch under the relevant sample
  specs, rerun full wrapper npm test, then settle SPEC0280 Verified. Owner may
  choose further editor UI; no open design question for the implemented toggle.
- Live app: static build served in background on127.0.0.1:5174, existing zrok
  public URL https://ypjlkwkud2bi.shares.zrok.io/ verified200 with toggle markup.
  Runtime state/log paths /tmp/modeler-webapp-server.json and
  /tmp/modeler-zrok-share.json; background processes own the URL lifetime.
  Account credentials remain in zrok's home configuration; never put tokens here.
- Repo caution: extensive pre-existing uncommitted core/wrapper work; wrapper is
  outside nested core git. Only toggle, tests/docs/spec/trace/handover changed in
  this task. Preserve baseline sample reorganization. No legacy/loop-control edits,
  broad staging, push or history changes; no isolated reproducible feature commit
  is possible without the pre-existing uncommitted wrapper/prerequisites.

### HDR environment mapping — 2026-12-05

- Objective: continue scene manifests with actual environment-map transport.
  SPEC0620 API-R030/R031 and RND-R125–R127 approved under ADR0009 before code,
  after authoring checklist/self-review and independent environment_review.
  Companion SPEC0100/0190/0610 amended first; implementation plan in plans/0620.
- Completed: CPU Radiance RGBE decoder (flat, legacy repeat, modern RLE), signed
  Y/X normalization and header exposure/colour correction. Strict encoded/dimension/
  pixel/radiance bounds and API-E007 decode errors. Shared EnvironmentImage/Map
  types and immutable map snapshots; no new dependencies or root exports.
- ./scene adds decodeRadianceHDR and explicit loadSceneEnvironment: selected
  preset override/scene fallback, success(null) when absent, snapshotted async
  preparation through existing URI/data loaders. SPEC0610 base loadScene remains
  source/fonts-only and keeps images/environments lazy until explicitly requested.
- ./render path-tracer options accept environmentMap. Optional shader variant
  uses an owned rgba32uint float-bit texture and manual bilinear filtering, wraps
  longitude/clamps poles, applies intensity/rotation to all ray escapes, including
  background, diffuse, glossy/mirror and glass. Constant-only variant remains
  available without map GPU resources. Mapped transport bypasses the indirect
  normal-map-cache shortcut; photon emission still comes from authored lights.
- Evidence: /tmp/environment-red.log and /tmp/environment-browser-red.log record
  tests-first missing-function failures. Focused scene/path-tracer suite:55 pass,
  13 gated skips. Independent environment_review conformance PASS, including
  decoder bounds, snapshots, shader compatibility and lifecycle.
- Native GPU evidence: /tmp/environment-browser.log, Chrome158 NVIDIA/Pascal,
  fallback=false. Direction/seam/pole/intensity/rotation probes, uniform-map vs
  constant diffuse/mirror/gloss/glass images, directional mirror/glass captures,
  backgrounds, finite secondary diffuse cache-bypass fixture, caller mutation,
  repeat/concurrent captures; all16 textures released once, including init failure,
  device loss and repeated disposal. Browser harness uses an isolated blank page
  to avoid unrelated spike-page sample imports.
- Full npm run check exits0 (/tmp/environment-full-check.log):1122 tests pass,
  21 optional skips;252 passing files/seven skipped. Typecheck/lint/spec/trace and
  ESM/UMD/declarations pass. Built scene/render imports prepare embedded HDR from
  a manifest in Node with no root exports. SPEC0620 Verified;464 total requirements,
  458 covered;all five new requirements covered, six pre-existing Draft gaps remain.
- Next task: owner-selected wrapper manifest/environment controls, raster IBL,
  or HDR importance sampling/MIS for faster bright-source convergence. No editor
  UI or raster IBL is included in this library pass. README documents integration.
- Decisions/limits: explicit immutable map per backend; recreate backend to change
  map. Linear top-to-bottom RGB, <=4096 per axis/4194304 pixels, radiance<=1e6,
  intensity<=1000. At least two interactions for diffuse/environment escape;
  existing stochastic sampling can converge slowly around small bright sources.
  EXR/LDR decoders, X-major HDR and environment photon emission remain future work.
- Repo state/cautions: extensive pre-existing tracked/untracked work, including
  prerequisite fonts, manifest API, tracer and sibling wrapper. This pass only
  edits modeler-v2; no legacy/loop-control edits, broad staging, push or history
  changes. No isolated reproducible commit can include this feature without its
  pre-existing uncommitted prerequisites; retain all changes for owner review.

### AURORA humanoid sample — 2026-12-05

- Objective: owner-requested fancy humanoid with many joints, added alongside
  the prior three bones samples. SPEC0600 amended before implementation to four
  samples under existing ANIM-R042/R043/RND-R124. Independent spec review asked
  for explicit anatomy/gesture witnesses and accurate lifecycle status; resolved
  and amendment Approved under ADR0009 after re-review and self-review. Original
  three-scene verification history preserved. No engine/API/grammar changes.
- Added webapp/public/samples/bones/04-aurora-humanoid.mdg, registered in sample
  selector and URL loader, documented in folder README. AURORA has pearl/navy
  beveled armor, cyan visor/chest core, gold joints, backpack radiator, antennae
  and marked display plinth. Eight-second greeting with raised waving hand,
  finger curling, torso/head/eye/jaw/antenna and leg/toe motion.
- Exact measured rig:80 moving bindings,14 nested track levels,3856 triangles,
  1546 emitted commands.14 axial/head bindings +24per arm +9per leg. Each hand
  has five digits with three animated joints each; both feet have three animated
  toes. Independent doubling of maxiter10000->20000 leaves the entire stream
  identical (/tmp/robot-independent-probe.log). No skinning/IK/dynamic tags,
  external assets, capacity exceptions or eligibility changes.
- Shell mesh helpers scope MOVETO/LINETO frame advancement away from anatomical
  child pivots. Colors are additive in the DSL; bevel endpoints preserve the
  start attributes. Shallow armor chamfers fit their sweep depth. All scales
  and attributes stay constant; isolated POSE_KEY helpers close absolute keys
  exactly at0/8. No implementation guard was relaxed for authoring.
- Extended generic public-file tests to fourth scene and exact80 count. Added
  executable joint-tree test using isolated component root-track signatures:
  two palms, each five three-joint digit chains; two feet each three moving toes;
  local head/chest/digit tracks vary, and right palm rises above shoulder at2s.
  Existing reference position/normal, one-upload, deterministic repeated seek,
  exact loop STL/poses and frustum checks apply; robot adds peak2s framing.
- Independent specification/conformance approval; focused humanoid generic and
  anatomy cases2/2 pass (/tmp/robot-focused3.log, /tmp/robot-independent.log).
  Actual /tmp/robot-browser.log:1pass0skip with REQUIRE_WEBGPU=1, BOTH raster
  backends and both window layouts. Public file/URL, changed poses, STL/PNG,
  closed loop and zero extra vertex uploads through seek/play/resize/capture.
  Added raised-hand peak preview/framing. All six captures visually inspected;
  GL/GPU views match, complete hands/head/feet and greeting. Contact sheet
  /tmp/robot-contact.png; individual /tmp/bones-04-aurora-humanoid-*.png.
  No native hardware/performance claim.
- Wrapper build /tmp/robot-final-web-build.log passes (existing bundle advisory).
  First full run /tmp/robot-check.log passed all1,104 tests/20 optional skips
  before process SIGTERM143 ahead of build. Standalone core build passes
  /tmp/robot-core-build.log. Complete rerun /tmp/robot-final-check.log exits0
  with VITEST_MAX_THREADS/MAX_FORKS=4 and MIN_THREADS/MIN_FORKS=1 (no test or
  coverage changes):1,104 tests pass/20 optional skips,249 passing files/seven
  skipped. All six nested-scene cases pass; typecheck/lint/spec/trace and
  ESM/UMD/declarations pass. SPEC0600 Verified including the humanoid amendment;
  67 specs/454 requirements/448 covered, six prior Draft gaps unchanged/no new
  orphans. Earlier three source models remain unchanged.
- Next task owner-selected; no blocking design questions. Preserve the extensive
  pre-existing dirty/untracked core and unrelated wrapper work. No legacy or
  loop-control edits, broad staging/commit, pushes or history changes. An isolated
  commit is not formed from mixed prior untracked engine and sibling wrapper data.

### Nested joint animation samples — 2026-12-04

- Objective: owner-requested three animated scenes in webapp/public/samples/bones.
  SPEC0600 ANIM-R042/R043/RND-R124 approved under ADR0009 after independent spec
  approval and authoring/animation/conformance self-review, before sample code.
  No engine, API, grammar, eligibility or capacity changes.
- Public standalone files registered in selector and URL loading:
  01-mechanical-centipede.mdg:86 moving bindings,15 joint levels,3780 triangles;
  02-kinetic-canopy.mdg:64 bindings,7 levels,4684 triangles;
  03-clockwork-aviary.mdg:80 bindings,9 levels,3068 triangles. Counts exclude
  static identity0. README explains rigs, edit points, retention and playback.
- Centipede has twelve nested spine roots,24 hip/knee/toe chains and neck/jaw.
  Canopy has an animated trunk and six binary crown tiers. Aviary instances four
  hover roots, each with two eight-joint wings and three tail hinges. Finite
  named levels terminate all rigs. Independent doubling of maxiter leaves each
  complete command stream unchanged (/tmp/nested-independent-probe.log).
- All animation uses existing attached rigid rotation/translation tracks,
  constant scales/attributes and isolated absolute POSE_KEY helpers. Exact first/
  last keys close an8-second cycle. Capped struts, pins, armor/panels keep all
  meshes small. No blended skinning/IK/dynamic tags or external assets.
- Tagged tests in test/conformance/animation/nested-scenes.test.ts read actual
  public files, measure executable varying-track depth, verify exact binding
  counts/finite meshes, constant key scales/attributes, reference positions and
  normals at1.35/3.2, repeated seeks, one geometry upload and exact0/8 STL/poses.
  Added vertex frustum checks at square/wide aspects over four poses. Depth-plane
  checks use abs(NDCz)<1; the .99 silhouette margin applies to x/y only. Initial
  test incorrectly applied the edge margin to nonlinear depth; corrected without
  changing sample cameras or weakening the actual visibility contract.
- Independent specification and conformance reviews approve; independent initial
  conformance suite4/4 pass (/tmp/nested-independent.log). All twelve browser
  captures visually inspected; GL/GPU views match, complete silhouettes and clear
  nested assemblies. Contact sheet /tmp/bones-contact.png.
- Actual Chromium SwiftShader final /tmp/nested-browser-final.log:3pass0skips
  with REQUIRE_WEBGPU=1. Each PUBLIC scene on BOTH raster backends at1440x900
  and1100x1200 layouts; visible changed pose, STL/PNG, exact loop, play/seek/
  resize/capture zero extra vertex uploads and sample URL load pass. Explicit
  colored-silhouette inset>5px passes. Independent PNG landscape margins68/103/
  26px respectively, identical GL/GPU. Wrapper always uses a square canvas in
  both window orientations; arbitrary tall library canvases are outside this
  sample task. No native hardware/performance claim.
- Wrapper build /tmp/nested-web-build.log passes (existing bundle advisory).
  Final full core check /tmp/nested-final-check.log exits0:1,102 tests pass/
  20 optional skips,249 passing files/seven skipped. Corrected nested-scenes
  file4/4 pass in the full run. Typecheck/lint/spec/trace, ESM/UMD/types pass.
  SPEC0600 Verified;67 specs/454 requirements/448 covered; six pre-existing
  Draft gaps unchanged, no new orphans. Initial full run had only the depth
  margin test bug; all settled checks pass.
- No blocking design questions. Next task is owner-selected; these samples are
  complete and Verified. Preserve extensive pre-existing
  dirty/untracked core and unrelated wrapper work. No legacy or loop-control
  edits, broad staging/commit, pushes or history changes. An isolated commit is
  not formed from mixed prior untracked engine sources and sibling wrapper data.

### Scalable bone tables — 2026-12-04

- Objective: owner-authorized next step after retained rigid groups: SPEC0590,
  GEO-R062/RND-R121/R122/R123/ANIM-R041. Uint16 representation ceiling is65,536
  entries (indices0..65,535); actual backend maxBones includes identity0.
  Optional custom capability defaults32; malformed host metadata throws API-E004
  after clearing compile state. Capacity overflow uses whole-scene CPU fallback
  above maxBones-1 moving bindings. Every rigidity/numeric guard is retained.
- Shared geometry constant, capacity/packing helpers and backend-aware snapshots
  replace fixed32 validation. Valid vertex and analytic primitive indices beyond
  actual capacity reject RND-E004; malformed primitive representation remains
  RND-E008. BALL fixtures explicitly accept32 and65535 and reject65536.
- WebGL2 uses a nearest/clamped RGBA32F texture at reserved unit0, four texels per
  column-major matrix; width<=1024 and capacity derive from MAX_TEXTURE_SIZE.
  Active/required/attempted-high-water rows clear missing slots. Context recovery,
  capture, partial initialization and disposal own their texture resources.
- WebGPU raster uses read-only matrix storage at group0 binding1, compact224-byte
  uniform State at binding0. Capacity=min65536/device buffer byte limits divided
  by64. Both raster backends retain GPU geometry and update only pose data.
- Tracer preserves its eight-storage-binding budget: append a matrix tail after
  immutable CPU scene attributes at binding6. State is288bytes, with base/count
  in boneInfo. Reserve half the device binding budget for the palette (max4MiB),
  validate combined buffer limits. Shared attributeBoneTable packs upload,
  capture and photon-job transport; saved captures/jobs own attributes AND poses
  across asynchronous photon preparation and later live scene replacements.
  Tracer default missing/empty palette remains identity0; explicit zero stays
  zero, missing nonzero slots are zero on CPU/shader. Existing CPU BVH refits,
  cache rebuilds and native BALL restrictions remain; no GPU-refit claim.
- Independent conformance review caught/fixed pre-validation tracer tail writes
  and photon jobs missing the new tail. All CPU refit/cache validation and
  candidate allocations now precede tail writes; synchronous failed pose writes
  mark unavailable rather than allow mixed accepted/attempted preview state.
  Same-key frames still restore the requested palette. Primitive metadata
  capacity is checked before snapshot reuse. Review approves32 distinct focused
  tests (/tmp/tables-independent-focused.log, /tmp/tables-independent-final.log).
- Public sample webapp/public/samples/bone-table-256.mdg equals isolated fixture
  test/fixtures/models/anim-bone-table-256.mdg; selector/URL registered.16x16
  beveled tiles use256 distinct bindings,257 matrices including identity. Tests
  compare positions/normals against evaluator geometry and prove no evaluator/
  mesher work during retained seek. Unknown/constrained custom fallback and
  malformed capability after a successful compile are covered.
- Actual Chromium SwiftShader /tmp/tables-webapp-browser.log:3pass0skip for
  translation/rigid/256 scenes on BOTH raster backends with REQUIRE_WEBGPU=1.
  Seek/play/capture perform zero extra vertex uploads; current-pose STL/PNG,
  backend-independent STL and exact closed-loop export restoration pass.
  /tmp/modeler-256-groups-{webgl2,webgpu}.png visually inspected; matching16x16
  arrays. No native hardware/performance claim.
- Actual /tmp/tables-tracer-browser3.log PASS: high-index tracing/shrink/default
  palettes, invalid CPU pose performs zero tail writes, saved captures across
  live geometry AND pose replacements, real2048-deposit high-index triangle
  caustics across pending photon work. /tmp/tables-photon-regression2.log passes
  all existing photon lifecycle, point/finite energy, gather,1..4 mirror chains,
  cutoff/Fresnel, covered/later-diffuse/mirror-prefix and index/flat oracles.
  /tmp/tables-tints-regression.log passes native colors across raster/tracer;
  /tmp/tables-direct-oracles.log passes reflection and mixed glass/target paths,
  registry, deterministic/zero captures and atomic rejection. Direct GPU fixture
  uniforms/attribute/shading transports were migrated to the new ABI; public
  unsupported glass now checks the pre-existing SPEC0370 RND-R101 rejection.
  Independent review approved those fixture migrations without weakening.
  Wrapper settled build passes /tmp/tables-settled-webapp-build.log (existing
  bundle-size advisory).
- Verification complete: /tmp/tables-final-check.log exits0,1,098 tests pass/
  20 optional skips (including the new browser opt-in case separately exercised),
  248 passing files/seven skipped. Typecheck/lint/spec/trace and ESM/UMD/types
  builds pass; settled lint /tmp/tables-settled-lint.log also passes after direct
  oracle migrations. SPEC0590 Verified;66 specs/451 requirement IDs/445 covered,
  six pre-existing Draft gaps unchanged/no new orphans. Independent32 focused
  tests plus six BALL tests pass. Prior full check exposed two obsolete BALL
  fixed32 assertions; SPEC0210 amended before strengthening Uint16 boundaries.
- Companion specs0030/0050/0060/0100/0130/0140/0160/0190/0210/0560/0580,
  ADR0006/0019, README and renderer/geometry skills document the new capacity and
  explicit WIP shader override ABI. No legacy uniform shim; hosts update GLSL
  uBoneTexture and WGSL matrix storage overrides according to SPEC0590.
- Next candidate: guarded constant uniform-scale groups, broader fixed sweeps,
  pose dirty ranges, or hybrid meshes (separate specs). No blocking design open
  questions. Preserve the extensive pre-existing dirty/untracked core and
  unrelated wrapper changes. No broad staging/commit, pushes/history rewrite,
  legacy or loop-control edits. An isolated commit is not formed from mixed
  prior untracked retained-animation/tracer sources.

### Retained rigid rotation groups — 2026-12-04

- Objective: owner-requested GPU retention after unit-quaternion semantics.
  SPEC0580 ANIM-R038/R039/R040 implemented. Fixed triangle/helper assemblies
  and eligible axial XY profiles/caps/ordinary or compound bevels share one
  binding per animated root under rotation and translation, with independent
  nested and repeated instances. Static geometry retains identity bone zero.
- Renamed private animation/translation-groups.ts to rigid-groups.ts and extended
  the same compiler, rather than adding a second path. Latest time-track node
  occurrence identifies a root. Local suffix replay starts at position0 and
  identity orientation while baking the fixed root scale once. Group matrix is
  poseMatrix(sampled world root with scale1), so child matrices are absolute and
  parent motion is not applied twice. Existing BALL/isosurface leaves retain
  separate full-pose bindings; both kinds share the existing 31 usable slots.
- Preserved all-ancestor constant scale/attribute proof and existing dynamic,
  pruning/selection, positive/bounded command scale, contiguous triangle,
  same-root endpoints/paths, axial XY sweep, near-degenerate/tangent conditioning,
  Float32/cancellation and edge-collapse-quantization fallbacks. Varying group
  scale, unsupported sweeps and mixed dynamic geometry stay whole-scene CPU.
  Unit quaternions/SLERP and source/API/IR/shader layouts remain unchanged.
- Strengthened numeric admission for quaternion reassociation: raw vertices and
  sweep endpoints include depth-dependent double position and transported-normal
  budgets. Generated-mesh conditioning includes actual bevel/miter extents and
  rotated-normal uncertainty, in addition to existing Float32 inspection margins.
  Cheap active budget regression: parent x19.9 with .07151 offsets retains;
  .07152 falls back although the prior Float32-only budget still passes.
- Public sample webapp/public/samples/rigid-motion.mdg equals isolated fixture
  test/fixtures/models/anim-rigid-groups.mdg and is registered in the selector
  plus ?sample=rigid-motion.mdg. It combines static context, helper triangles,
  beveled shells and noncommuting parent/child motion. Independent review caught
  RESET being ignored during track collection; fixed sample authoring with
  isolated absolute POSE_KEY helpers, preserving track semantics. Exact t4/t0
  bone poses and STL now match in a regression test.
- Independent specification and conformance reviews approve current source.
  New rigid-groups.test.ts has 21 passing tests (/tmp/rotation-final-focused.log),
  including reference fractional poses/normals/materials, root-scale baking,
  sibling isolation, indexed placement, palette, poisoned-mesh/no-evaluator
  playback, deterministic STL/PNG, recompile/failure lifecycle, quantized/
  tangent/pruning/cross-scope fallbacks and path-tracer refit containment with
  immutable packed geometry/BVH topology. Two obsolete unconditional rotation
  fallback cases in groups.test.ts were replaced by stronger positive R038
  witnesses after amending SPEC0560 R033; scale/attribute negatives remain.
- Independent 21-test run passes. /tmp/rotation-independent-probe.log checks
  30 randomized nested models at 300 poses, one upload per model, max position
  error1.18e-7 and normal error6.81e-8. Initial fullcheck /tmp/rotation-check.log
  passes1081 tests/19prior optional skips. Final /tmp/rotation-final-check.log
  exits0 after loop/budget additions:1083pass/19prior optional skips,245passing
  files/7skipped; typecheck/lint/spec/trace/ESM/UMD/declarations all pass.
  SPEC0580 Verified; traceability65specs446requirements440covered, six prior
  Draft gaps unchanged/no new orphans. Independent final21tests pass in
  /tmp/rotation-independent-final.log.
- /tmp/rotation-final-web-build.log passes. Browser harness now shares upload/
  seek/capture assertions for translation and rigid fixtures, selecting the
  public rigid sample and asserting its exact closed cycle. Final actual
  Chromium SwiftShader browser /tmp/rotation-browser.log exits0 with4pass/0skip,
  REQUIRE_WEBGPU=1 for breathing-ring, solar, translation and rigid groups on
  BOTH raster backends. Rigid sample zero additional vertex uploads and exact
  t4/t0 exports pass. /tmp/modeler-rigid-groups-{webgl2,webgpu}.png previews both
  visually inspected. No native GPU/performance claim. Path tracer mechanism remains shader poses
  plus CPU BVH refit/cache updates when bones change; no GPU-refit claim.
- Companion specs0100/0160/0560/0570 and README updated before implementation;
  wrapper changes are one selector entry, the new sample and shared browser test.
  Preserve extensive pre-existing dirty/untracked core and unrelated wrapper work.
  No broad staging/commit, pushes/history rewrite, legacy/control-plane edits or
  unrelated fixes. An isolated commit is not formed from mixed prior untracked
  retained-animation sources. Next candidate: guarded uniform-scale groups,
  broader fixed sweeps or larger bone tables; hybrid meshes remain separate.

### Unit quaternion animation — 2026-12-04

- Objective: owner explicitly authorizes corrected WIP semantics without a
  compatibility mode. SPEC0570 implements unit Hamilton orientation, independent
  scalar scale, shortest-path SLERP and shared normalization. No schema/API
  signatures, shader ABI or palette changes. Legacy is untouched/read-only.
- src/math/quaternions.ts now owns robust normalization (finite components,
  norm >1e-12, max-component scaling for huge finite tuples, copy-on-use,
  already-unit fast path within2*Number.EPSILON). One shared cutoff and no
  per-call epsilon overrides. SLERP normalizes endpoints, aligns signs for
  negative dot, keeps supplied sign on exact zero-dot ties, and uses NLERP
  above dot0.9995. rotationSpeedBound uses aligned chord/sum, with numerical
  headroom, avoiding acos rounding tiny rotations to zero.
- animation/tracks.ts normalizes exact/single/clamped samples, reuses shared
  vector/scalar lerp helpers and exposes original-key angular-speed bounds.
  evaluator/frame.ts normalizes frame inputs/composition/local translations;
  retained DAG replay reuses these operations. Geometry normalizes command
  frames once in readQuat/readFrame, removing repeated per-point normalization
  from BALL/isosurface/profile/cap/vertex/ribbon operations. Vector normal
  normalization remains. Camera orbit uses the shared normalizer.
- Invalid orientation uses ANIM-E004 inside evaluator boundaries, GEO-E003 in
  geometry (tuple shape remains GEO-E001), CAM-E002 at camera boundaries.
  Host orbit subnormal tuples are intentionally rejected now. Structural IR
  validation/serialization retains caller input; normalization is on use and
  does not mutate data. Quaternion magnitude carries no implicit scale.
- Retained analysis replaces normMin/normMax/rotation amplification with
  orientationValid across keys and constants. Spatial segmentNormMin remains
  for eye/target separation. Camera up/view safety uses the stable angular
  bound from ORIGINAL key intervals during subdivision, with position/error
  margins. All other scale/pruning/attribute/numeric/topology/palette guards
  remain. SPEC0560 groups remain translation-only; rotating/scaling BALL and
  isosurface leaves remain retained. General polygon rotation proof is NEXT.
- Independent specification review approved after catching tiny-angle camera
  bound rounding. Independent conformance review passed all4requirements:
  ANIM-R035/R036/R037 and GEO-R061.11new tagged unit tests cover angles, ties,
  shortest paths, antipodal/clamped keys, full-turn authoring, nested distance,
  explicit scale, replay, huge/invalid/near-cutoff inputs, immutable geometry
  and all-time camera hazards. New retained antipodal+seek/STL test replaces
  obsolete360degree norm-collapse expectation. Prior raw-LERP component and
  subnormal camera tests intentionally amended with stronger new-contract
  assertions; no assertions removed simply to hide failures.
- Numerical review found a valid norm just above1e-12 rejected by a redundant
  second cutoff comparison; red/green regression now locks the fix. Independent
  /tmp/units-independent-focused.log11pass and /tmp/units-independent-math.log
  100k normalization probes: zero above-cutoff rejections, max norm error
  3.34e-16; sampled derivatives below angular bounds. Focused broader run
  /tmp/units-focused.log177pass/1prior optional skip. Initial fullcheck
  /tmp/units-check.log exits0,1063pass/19prior optional skips; final cutoff
  regression/code simplification /tmp/units-final-check.log exits0 with1064pass/
  19prior optional skips,244passing files/7skipped. Typecheck/lint/spec/trace,
  ESM/UMD/declarations all pass. SPEC0570 is Verified after independent approval.
- Initial wrapper build/browser pass: /tmp/units-web-build.log,
  /tmp/units-browser.log3pass/0skip, REQUIRE_WEBGPU=1, actual Chromium SwiftShader
  on BOTH WebGL2 and WebGPU: nested solar motion, dynamic breathing-ring1728
  triangles with deterministic full cycle, retained groups zero extra vertex
  uploads, current-pose PNG/STL, backend-independent posed STL and exact seeks.
  Final /tmp/units-final-web-build.log passes; /tmp/units-final-browser.log exits0
  with3pass/0skips, REQUIRE_WEBGPU=1, on final rebuilt code. All three scenes and
  both raster backends preserve the same guarantees. No native GPU/performance
  claim; path-tracer CPU BVH refit remains unchanged.
- Companion specs0030/0040/0050/0070/0100/0160/0180/0550/0560, ADR0015,
  README and .opencode evaluator/animation/geometry domain skills updated.
  Current traceability64specs443requirements437covered; six prior Draft gaps
  unchanged. Full turns need intermediate keys; q/-q represent one rotation.
  Existing raw key-component variation tests for profile/group eligibility
  remain deliberately conservative about antipodal signs.
- Next task: extend retained rigid groups to rotations using the coherent unit
  reference, with complete geometry/numeric/topology proof; uniform-scale group
  admission can be separately guarded. Bigger palettes and hybrid meshes stay
  separate. Preserve extensive pre-existing dirty/untracked core/wrapper work.
  No broad staging/commit, pushes/history rewrite, legacy/control-plane edits or
  unrelated fixes. An isolated commit is not formed from mixed prior untracked
  retained-animation sources. Skills outside core changed only to match specs.


### Retained translation groups — 2026-12-04

- Objective: extend GPU retention beyond BALL/isosurface leaves while preserving
  rigid-default/dynamic-owner semantics, existing interpolation and32slots.
  Implemented SPEC0560 ANIM-R032/R033/R034. Fixed VERTEX helpers and eligible
  axial XY profile LINETO assemblies share one binding per latest animated
  FrameProgram occurrence; nested translating children have independent groups.
  Caps, ordinary/compound bevels, static orientation/scale, indexed placements,
  colors/weights and material tables survive localization. Fixture:
  test/fixtures/models/anim-translation-groups.mdg (lit scene, static triangle,
  twelve helper triangles, beveled shell and independent moving child).
- New private src/animation/translation-groups.ts proves all ancestor track keys
  have constant raw quaternion/scale/attributes, replays constant suffix at root
  position0 and binds one pure translation matrix to root position(t). plan.ts
  retains separate full-pose leaf bindings and shares31nonidentity-slot budget.
  The old uniform/leaf subset bypasses extension checks; a red/green regression
  preserves static interleaved drawables. No public API/IR/shader/renderer ABI
  changes. Public reference evaluate/buildGeometry remain world-space.
- Eligibility is deliberately conservative: varying group rotation/scale,
  cross-root triples/endpoints/cap paths, interleaved animated triples, dynamic
  geometry, unsupported animated segments, edge-collapse quantization, unsafe
  extents/precision, selectors/pruning or palette overflow use whole-scene CPU.
  Existing rotating/scaling BALL/isosurface retention remains. Breathing-ring
  stays dynamic. General polygon rotation needs a compatibility/proof decision
  because raw quaternion lerp/translation differs from normalized mesh offsets.
- Independent reviews identified cap-sign and face-winding flips caused by
  translated-double cancellation. Final proof admits axial positive sweeps with
  XY profiles, matching endpoint q/scale, safe length/depth margins and robust
  emitted-triangle area/stored-normal alignment. Compile-only scratch meshes
  bound actual generated bevel/miter extents and Float32 inspection error.
  Prefix absolute sums/depth bound cancellation; ambiguous faces keep CPU.
- Independent spec review approved and conformance review passed.25new tagged
  group tests pass independently (/tmp/groups-independent-verified.log) and in
  /tmp/groups-final-focused.log. They cover between-key reference positions/
  normals/attributes, helper/group identity, nested/ancestor motion, indexed
  placements, plain/compound caps/bevels, distinct leaf matrix semantics,
  materials, precision/tangent fallbacks, shared palette, no mesh reads/work
  during playback, deterministic STL and current-pose PNG.
- SPEC0560 Verified: final check /tmp/groups-final-check.log exits0 with1052
  tests passing/19existing optional skips,243passing files/7skipped; typecheck,
  lint/spec/trace/ESM/UMD/declarations pass.63specs439requirements,433covered/
  six prior Draft gaps unchanged; no new uncovered/orphan requirements.
  Independent specification and conformance reviews approve final code/scope.
- /tmp/groups-final-web-build.log passes. Initial actual Chromium SwiftShader
  browser /tmp/groups-browser.log2pass/0skip covers BOTH WebGL2 and WebGPU:
  retained group seek/play/capture make no additional gl.bufferData or WebGPU
  vertex writeBuffer calls; posed STL backend-independent and seek restores
  exact initial STL. Breathing-ring1728triangle deformation remains correct.
  Final /tmp/groups-final-browser.log exits0,2pass/0skip, REQUIRE_WEBGPU=1,
  against the final bundle and lit fixture; upload counters, backend-independent
  STL, current-pose PNG and exact seek restoration all pass. Screenshots
  /tmp/modeler-translation-groups-{webgl2,webgpu}.png (WebGL2 visually inspected).
  No native GPU/performance claim. Path tracer mechanism unchanged:
  shader-posed triangles plus CPU BVH refit/cache updates when bones change.
- Next useful increment: prove positive uniform-scale groups with constant raw
  quaternion and topology/epsilon guards, or decide rotation semantics before
  general polygon rotation retention. Larger bone tables and hybrid meshes
  remain separate future work. No new public sample/catalog entry; load fixture
  source in the wrapper to inspect this scene.
- Preserve extensive pre-existing dirty/untracked core and unrelated wrapper work.
  No broad staging/commit, pushes/history rewrite, legacy/control-plane edits or
  unrelated fixes. An isolated commit is not formed from mixed prior untracked
  retained-animation source. README and companion specs0100/0160 document scope.


### Rigid/dynamic rule-mode foundation — 2026-12-04

- Objective: initial adjustments for owner-approved rigid default and explicitly
  tagged deformation. Implemented optional rule-header rigid/dynamic after
  iterator/weight/fps clauses, e.g. rule DOOR : SWING rigid or rule SCENE dynamic.
  Omitted mode inherits enclosing construction mode; root defaults rigid.
  Explicit rigid resets dynamic inheritance; helper/sibling scopes stay isolated.
- SPEC0550 Verified after independent specification/conformance review. New
  LANG-R032/IR-R038/ANIM-R029/R030/R031 covered by9tagged tests. AST/IR optional
  animationMode preserved/lowered/validated without version change; old omitted
  AST shapes remain unchanged. Formal grammar/IR/error lists and companions
  0010/0030/0040/0070/0100/0160 amended before implementation. README documents
  mode syntax, migration, scope and initial enforcement limits.
- Reached dynamic geometry rule disables retained execution for whole scene.
  Track/auxiliary collection does not force fallback just because a track has a
  dynamic tag. Mode remains lexical across RESET, POP and continuation; it is
  cloned into invocation state but not copied by geometric frame replacement.
- Shared per-evaluation contracts observer checks default/named profile consumers
  in both reference evaluate and recorded compile. Every LINETO/ALINETO/SLINETO/
  BLENDTO/AMOVETO under effective rigid mode registers profile ownership; known
  varying time-attached profile tracks cause ANIM-E003 naming profile and asking
  for dynamic owner. Profile-only tagging cannot exempt rigid consumers.
  trackVaries uses Object.is on raw resolved frame fields including quaternions;
  indexed attachments under an iterate clause remain static placements.
- Migrated webapp breathing-ring and test fixture anim-profile-breathing SCENE
  owners to dynamic; API geometry-reuse changing-profile source likewise. All
  pre-existing deformation/reference/seek/export assertions retained. Both
  default/named retained deformation tests pass. No legacy edits or renderer/
  palette changes. New tests cover header diagnostics, IR validation/roundtrip,
  scope reset/isolation DFS/BFS, all five consumers, auxiliary-track retention,
  indexed placement and dynamic CPU routing plus actual sample deformation.
- IMPORTANT SCOPE: this is foundation only. It checks known varying profile
  attachments, not a complete all-time rigidity proof for every dependency.
  Existing fallback for attributes/pruning/selectors/unsupported rigid leaves
  remains. Broader retained triangle/extrusion groups, mixed dynamic/rigid mesh
  partitioning, bigger bone tables and blended skinning are NOT implemented.
  Next task: extend retained rigid groups with checked dependency boundaries.
- Verification: /tmp/modes-verified-check.log exits0,1027tests pass/19prior optional
  skips,242passing files/7skipped; typecheck/lint/spec/trace/build/declarations
  pass.62specs/436IDs/430covered, six prior Draft gaps unchanged/no new orphans.
  /tmp/modes-final-focused.log9pass, /tmp/modes-migration.log17pass (modes+API),
  earlier modes+retained31pass; independent modes9pass. Initial review caught
  and resolved missing non-LINETO consumers, auxiliary-track fallback, lexical
  turtle-mode leaks and exact parser code mismatch. Invalid recognized mode
  headers now LANG-E009; malformed numeric fps slot retains LANG-E014.
- /tmp/modes-web-build-verified.log passes. /tmp/modes-browser-verified.log1pass/
  0skip in actual Chromium SwiftShader on BOTH WebGL2 and WebGPU: breathing
  thickness changes at t2 with constant1728triangles, STL/geometry returns exactly
  at t4, playback/seek/capture work. /tmp/modes-breathing-contact.png inspected.
  No native GPU claim. Core includes final parser guard and mode-scope fixes.
- Preserve extensive pre-existing dirty/untracked core and unrelated wrapper work.
  No broad staging/commit, pushes/history rewrite, legacy/control-plane edits or
  unrelated fixes. Mixed prior core changes are not staged as an isolated commit.


### Ten creative architecture scenes — 2026-12-04

- Objective complete: exactly10 original standalone .mdg scenes in
  webapp/public/samples/architecture, registered in selector and direct
  ?sample=architecture/<file>.mdg URLs. README lists constructions, edit/open
  guidance and conceptual scope. Subjects: spiral terrace tower, courtyard riad,
  cliff dwellings, lotus pavilion, suspension footbridge, brutalist library,
  bamboo canopy market, tidal observatory, hanging gardens and hyperboloid atrium.
  Native profiles/triangles/BALL/RGB/LIGHT only; no MATERIAL, runtime resources,
  engine/API/legacy or control-plane edits. Geometry authored as reusable units.
- SPEC0540 Verified after independent spec_review approval and conformance_review
  pass. GEO-R059/R060/RND-R120 map to21tagged tests: ten compile/budget/guard/
  repeatability/camera cases, distinct collection outputs and ten emitted
  architectural construction cases. Every default finite/nonempty/<150000tris,
  exact seek0 after1/recompile; explicit guard6000->12000 is non-vacuous and all5
  buffers agree. Square and16:9 full-AABB frusta tested. No old assertions changed.
- Distinct component witnesses:9floors/72posts;16arches/onefountain;6pods/6balconies/
  3cliff tiers;8four-triangle petals/8columns;2contiguous24segment cables/18vertical
  hangers;3book stacks/36fins/7steps;12branching columns/48canopytriangles;1dome/
  24drumfins/12pierposts;5scaled garden tiers/60trees;48crossed generators in two
  opposite110degree24rod families/6floor rings/1oculus. All counted profile
  components have unique centers; roof triangle centroids are distinct.
- Independent probes validate all80raw roof triangles nondegenerate with matching
  normals; hanger ends lie inside cable radius; riad roofs at centered four-side
  positions; gardens have exact five .82-scaled cumulative-rise tiers; atrium
  glazing profiles uncapped and floor/oculus contours have correct outer/hole
  winding. Fixed initial riad repeat cursor drift via isolated ARCH_BAYS.
  Final bridge beam lowered .10 so cable ends meet supports;21focused tests
  rerun and pass after that isolated final placement change. No further issues.
- /tmp/architecture-full-check.log exits0:1018tests pass/19existing optional skips,
  241passing files/7skipped; typecheck/lint/spec-lint/trace/ESM/UMD/declarations
  pass.61specs/431IDs/425covered; six prior Draft gaps unchanged, no new gaps/
  orphans. /tmp/architecture-focused-final.log21pass after final beam polish;
  independent architecture-only21pass at /tmp/architecture-independent-focused.log.
- /tmp/architecture-web-build-final.log passes. All11 source/dist architecture
  files identical; final minor beam/comment changes mirrored as static assets.
  /tmp/architecture-browser-final.log1pass/0skips: actual Chromium SwiftShader,
  all10 selector/direct URLs, visible/export enabled, WebGL2 and no page errors.
  Root and independent reviewer inspected all10 final /tmp/architecture-<name>.png
  captures and /tmp/architecture-contact.png, including corrected riad and bridge.
  No native GPU claim. Scene assemblies are conceptual; opaque colored glazing,
  static water/landscaping, no engineering/boolean-union claim.
- Next optional task: owner explores scenes or requests variants/animation.
  No outstanding blockers. Preserve extensive pre-existing dirty/untracked core
  and unrelated wrapper work. Older samples reorganized into legacy/pathtracer
  still have stale catalog entries outside this task. No broad staging/commit,
  pushes, history rewrite or unrelated fixes. Mixed prior core history and
  separate wrapper are not staged as an isolated commit.

### Five more compact sample rewrites — 2026-12-04

- Objective complete: exactly five additional, disjoint models rewritten in
  webapp/public/samples. Physical lines include comments/blanks: chemistry06
  diamond138->94, chemistry09 SiC141->97, sacred04 Metatron135->94, sci-fi10
  holographic star map130->82, sacred10 yantra158->142. Total702->509,
  193saved/27.5%. Nonblank noncomment675->474,201saved. Detailed report:
  webapp/public/samples/COMPACTION-SECOND.md; first report/collection READMEs link
  to it. SPEC0520 first-batch assets/counts remain unchanged.
- SPEC0530 Verified after independent spec_review approval and conformance_review
  pass. GEO-R057/R058/RND-R119 mapped to5 new parity/count/report tests and
  actual before/after five-model browser gallery. Existing chemistry19/sacred17/
  sci-fi11 tests unchanged;52 focused tests pass. No engine/API/legacy or
  control-plane changes; all five rewritten files remain standalone native DSL.
- Diamond/3C-SiC each use16 bond seeds and seven Cartesian cell-track products
  for86 links (56+8+8+2+8+2+2). Atom continuation assembly unchanged. Products
  preserve orientations/finite boundaries, avoiding out-of-fragment neighbors.
  Metatron uses10 sixfold connector seeds,2 diameter seeds,4 opposite-pair seeds
  and4 fixed phase exceptions:60+6+8+4=78. Each repeat group isolated to prevent
  accumulated rotation affecting siblings. Posed cross-sections preserve actual
  hexagonal geometry and radial normals when reversing connector direction.
- Holographic map reuses one zero-phase eight-sample unit OCTAGON across five
  offset/scaled profiles; existing paths/constellation untouched. Yantra reuses
  one20step PETAL_HALF with2*{} backslash continuation, preserving40segments
  and ordered shared paths. Every original profile sample and triangle count
  remains:63160/63160/12696/20288/15588 in the listed model order.
- Original source SHA/counts/emitted primitives including path IDs, profiles and
  geometry bounds/counts captured BEFORE editing in test/fixtures/
  compact-samples-second/*.json. Independent reviewer authenticated fixtures
  against saved original DSL. Throwaway spikes/compact-samples-second/before
  copies removed after authentication, leaving no duplicate application sources.
  Tests consume primitive multiplicity and complete ordered path groups; compare
  endpoint attributes, posed section positions/normals, fixed BALL frames,
  ordered raw triangle vertices/normals, contour points/caps, native bounds and
  counts. Seek0 after1/recompile repeat positions; doubled guards preserve all5
  buffers exactly. No existing test assertion weakened or changed.
- /tmp/compact2-focused.log52pass. Final /tmp/compact2-full-check.log exits0:
  997tests pass/19existing optional skips,240passing files/7skipped;
  typecheck/lint/spec-lint/trace/ESM/UMD/declarations pass.60specs/428IDs/
  422covered; six prior Draft gaps unchanged, no orphans/new gaps.
- /tmp/compact2-{before,after}-build.log pass; final selected source/build copies
  identical. /tmp/compact2-{before,after}-browser.log each1pass/0skips: actual
  Chromium SwiftShader, all5 selector/direct URLs, visible/export enabled,
  WebGL2 and no page errors. Both root and independent reviewer inspected all10
  before/after images and /tmp/compact2-comparison.png. No native GPU claim.
- Next optional task: owner explores compact rules or requests more candidates.
  No remaining blockers. Preserve extensive pre-existing dirty/untracked core
  and unrelated wrapper work. Older samples reorganized into legacy/pathtracer
  still have stale catalog entries outside this task. No broad staging/commit,
  pushes, history rewrite or unrelated fixes. Mixed prior core history and
  separate wrapper are not staged as an isolated commit.

### Five compact sample rewrites — 2026-12-04

- Objective complete: inspected webapp samples and rewrote exactly five models
  in place. Physical lines, including comments/blanks: mandala06 Silken Orbits
  1177->135; mandala07 Moonwater Lotus1372->192; chemistry03 benzene60->45;
  chemistry07 graphene74->50; chemistry08 NaCl192->59. Total2875->481,
  2394saved/83.3%. Nonblank noncomment2832->418,2414saved. Detailed report:
  webapp/public/samples/COMPACTION.md; adjacent collection READMEs updated.
- SPEC0520 Verified after independent spec_review approval and conformance_review
  pass. GEO-R055/R056/RND-R118 mapped to5 new parity/count/report tests and actual
  five-model browser gallery. Existing chemistry19tests remain, with only the
  named-child source check following BENZENE->CARBON_RING instead of CARBON.
  All behavioral assertions preserved, SPEC0510 changelog records extraction.
- Mandala ellipses use indexed iterate/attach headers: offseta=(A+B)/2 rotated
  theta, attach-2theta, offsetb=(A-B)/2. Keeps96samples/contour and clockwise
  holes; lens uses two32sample elliptical arcs at30..150degrees. The old tables
  were anisotropically scaled, so elliptical corrects old circular wording.
  No new syntax or time-driven geometry. All curve samples/normals preserved
  within1e-6; independent maximum errors4.98e-8/8.34e-8 and winding verified.
- Benzene uses6site atom tracks with orientation counterrotation,6bond sectors
  and3Kekule rails; native sphere frames/bounds retained. Graphene uses isolated
  directional grids16+12+9links, avoiding caller drift and boundary wrapping.
  NaCl repeats an isolated capped BOND_UNIT into3links then4x4 arrays, rotated
  onto3axes, preserving all144links AND per-bond caps. Original atom continuation
  assembly retained. Profile/primitive multiplicity, endpoint/color/weight/scale,
  contour count/order/caps, extrusion orientation and sixfold roll symmetry,
  native triangle counts and bounds are compared against original witnesses.
  Triangles unchanged:64332/106700/11820/31460/64320 in the five-model order above.
- Captured original SHA256/counts/emitted profiles/primitives/views/bounds in
  test/fixtures/compact-samples/*.json BEFORE rewrites, plus fixture README.
  Independent /tmp/compact-independent-review.mts authenticated each fixture
  against saved original DSL. Throwaway spikes/compact-samples/before source
  copies removed after authentication; no duplicate old application sources.
  Only five .mdg files changed; no engine/API/legacy/control-plane changes.
- /tmp/compact-focused.log24pass (five new + nineteen chemistry). Final
  /tmp/compact-full-check.log exits0:992tests pass/19existing optional skips,
  239passing files/7skipped; typecheck/lint/spec-lint/trace/build/declarations pass.
  59specs/425IDs/419covered; six prior Draft gaps unchanged, no orphans/new gaps.
  Initial full-check stopped on an inferred typed-array buffer type in newtest;
  fixed explicit Float32Array annotation, final full suite passes.
- /tmp/compact-{before,after}-build.log pass; final selected source/build assets
  identical (last change only circular->elliptical comment mirrored to dist).
  /tmp/compact-{before,after}-browser.log each1pass/0skips: actual Chromium
  SwiftShader, all5 selector/direct URLs, visible/export enabled, WebGL2 and no
  page errors. Both root and independent reviewer inspected before/after images
  and /tmp/compact-comparison.png or /tmp/compact-before-after-contact.png.
  No native GPU claim. Maxiter doubling preserves all5 buffers exactly;
  seek0 after1 and recompilation exactly reproduce positions.
- Next optional task: owner explores compact rules or requests more candidates.
  No remaining blockers. Preserve extensive pre-existing dirty/untracked core
  and unrelated wrapper work. Older samples reorganized into legacy/pathtracer
  still have stale catalog entries outside this task. No broad staging/commit,
  pushes, history rewrite or unrelated fixes. Mixed prior core history and
  separate wrapper are not staged as an isolated commit.

### Ten chemistry models — 2026-12-04

- Objective complete: exactly10 standalone .mdg models in
  webapp/public/samples/chemistry, registered in selector and direct
  ?sample=chemistry/<file>.mdg URLs. README lists constructions, element colors,
  editing/opening instructions, idealization/finite-boundary scope and primary
  structural references. Subjects: water hydrogen bonds, methane, benzene,
  ethanol, C60, diamond, graphene, NaCl, 3C-SiC and hexaamminecobalt(III).
  Native BALL/capped profiles/R/G/B/LIGHT only; no MATERIAL, runtime resources,
  engine/API, legacy implementation or control-plane edits.
- SPEC0510 Verified after independent spec_review approval and conformance_review
  pass. GEO-R053/R054/RND-R117 covered by19 tagged conformance tests and actual
  wrapper browser gallery. Every default finite/nonempty/<150000triangles,
  exact seek/recompile repeatability, distinct position hashes; raising explicit
  maxiter6000->12000 preserves all5 attribute buffers. Square and16:9 camera
  frusta contain full geometry bounding boxes. No test assertions weakened.
- Emitted atom/connector witnesses verify formulas, molecular angles and degrees,
  tetrahedral/octahedral directions, C60 degree3/90edges/12pentagons/20hexagons,
  nearest-neighbor lattice graphs and NaCl coordination histogram. Independent
  probe additionally confirms C60 nearest lengths/radii, ethanol60-degree
  staggered azimuths and benzene's three parallel inward-offset rails.
  Graphene/NaCl/SiC marker-deletion tests demonstrate actual continuation:
  unique atom placement breaks when continued CELL/ROW/LAYER calls are isolated.
- Crystal assemblies publish explicit FRAME exits and continued resets per axis;
  atoms and fixed nearest-bond lists are separate isolated assemblies. Diamond
  and SiC have2x2x2 eight-site cells; graphene4x4 two-site cells; salt4x4x4 sites.
  Legacy modeler/models/sic.mdg inspected read-only; reference checksum unchanged
  (419b47f4bdc1b8b0db8428b00ff5ba243c8283c4d78a01a0c60d9e7840bf2b55).
  Legacy ABCB4H inspires assembly, while new SiC is cubic3C zincblende. Models
  are static idealized illustrations, without optimized conformers or measured
  atom radii; NaCl sticks mark ionic neighbors, Co cation omits counterions.
- /tmp/chemistry-full-check-final.log exits0:987 tests pass/19 existing optional
  skips,238passing files/7skipped; typecheck/lint/spec-lint/trace/ESM/UMD/
  declarations pass.58specs/422IDs/416covered, six prior Draft gaps unchanged,
  no orphans/new gaps. /tmp/chemistry-first.log19focusedpass and independent
  /tmp/chemistry-independent-focused.log19pass on final assets.
- /tmp/chemistry-web-build-final.log passes; all11 source/build chemistry files
  identical. /tmp/chemistry-browser-final.log1pass/0skips in actual Chromium
  SwiftShader: all ten selector/direct URLs, visible models, export enabled,
  no page errors, explicitly WebGL2. All /tmp/chemistry-<name>.png captures
  and /tmp/chemistry-contact.png inspected by root and independent reviewer.
  Final ethanol camera separates atom silhouettes and exposes the C-C-O backbone.
  No native GPU claim.
- Next optional task: owner explores scenes or requests variants/animation.
  No outstanding collection blockers. Preserve extensive pre-existing dirty/
  untracked core and unrelated wrapper work. Older samples reorganized by owner
  into legacy/pathtracer still have stale root catalog entries outside this task.
  No unrelated staging/commit, pushes or history rewrite. Mixed existing source
  history not staged as an isolated commit; new assets remain reviewable in place.

### Ten sacred-geometry scenes — 2026-12-04

- Objective complete: exactly10 standalone .mdg scenes in
  webapp/public/samples/sacred-geometry, all registered in selector and direct
  ?sample=sacred-geometry/<file>.mdg URLs. README maps constructions/formulas,
  editing and opening instructions. Subjects: Seed/Flower of Life, vesica piscis,
  Metatron's Cube, Merkaba, five Platonic solids, golden spiral, toroidal weave,
  Sierpinski tetrahedron and yantra-inspired relief. Existing DSL/native R/G/B/
  LIGHT only; no MATERIAL, fonts/textures/imports, engine/API or legacy edits.
- SPEC0500 Verified after independent spec_review approval and conformance_review
  pass. GEO-R051/R052/RND-R116 mapped to17 tagged conformance tests and actual
  wrapper browser gallery. Every default finite/nonempty/<150000triangles,
  exact seek/recompile repeatability, distinct full position hashes and5buffer
  equality when maxiter6000->12000. Doubling guard is asserted non-vacuous.
  Both square and16:9 resolved-camera full bounding-box frusta are tested.
- Durable emitted-coordinate math witnesses:7/19circle center lattices; vesica
  boundaries on both unit-circle arcs, exact intersection points and area within
  .005; all78 unique center pairs among13points; V/E/F/face-plane/degree/unit-
  radius checks on all5regularsolids; phi radius per quarter turn and phi frame;
  64distinct tetrahedral leaf centers;9closed triangles with4up/5down apexes.
  Independent review also proves opposite Merkaba tetrahedra and supporting
  convex face planes, full192step analytic spiral and all24closed96step torus
  paths. Maximum analytic/closure residuals below1e-12.
- Construction choices: circle wires are true96step paths with6sided sections;
  relative turtle translations/rotations sample analytic spiral/torus curves;
  complete graph reuses7link lengths at constant thickness. Polyhedra use exact
  normalized algebraic coordinates, filled triangulated faces and edge cages.
  Gasket has3explicit4way half-scale levels and only leaf solids; yantra clearly
  labeled inspired, without canonical proportions or43-subdivision claim. Static
  geometric art only; no spiritual/physical effects or watertight-export claim.
- /tmp/sacred-full-check.log exits0:968 tests pass/19 existing optional skips,
  237passing files/7skipped; typecheck/lint/spec-lint/trace/ESM/UMD/declarations
  pass.57specs/419IDs/413covered, six prior Draft gaps unchanged, no orphans/new
  gaps. /tmp/sacred-first.log17focusedpass. No test assertions weakened.
- /tmp/sacred-web-build.log passes; built copies match final .mdg sources.
  /tmp/sacred-browser.log1pass/0skips in actual Chromium SwiftShader: all ten
  selector and direct-URL loads, visible models, export enabled, no page errors,
  explicitly WebGL2. All /tmp/sacred-geometry-<name>.png captures and
  /tmp/sacred-geometry-contact.png visually inspected independently and by root.
  No native GPU claim. Optional presentation note: gallery rear tetra partly
  overlaps front dodecahedron in authored view; all5visible and orbit inspectable.
- Next optional task: owner explores scenes or requests variants/animation.
  No outstanding blockers for this collection. Preserve extensive pre-existing
  dirty/untracked core and unrelated wrapper work. Existing owner reorganization
  of older samples into legacy/pathtracer still has stale root catalog entries;
  that integration remains outside this task (prior handover records details).
  No unrelated staging/commit, legacy/control-plane edits or pushes/history
  rewrite. Mixed existing source history not staged as an isolated commit.

### Ten futuristic/sci-fi scenes — 2026-12-03

- Objective complete: exactly10 standalone .mdg scenes in
  webapp/public/samples/sci-fi with selector/direct ?sample=sci-fi/<file>.mdg
  registration and local README opening/editing guide. Subjects: orbital ring
  station, deep-space explorer, warp gate, neon megacity, fusion reactor, survey
  mech, lunar outpost, Dyson swarm, quantum computer and holographic star map.
  Existing DSL only; no engine/API or modeler/legacy implementation changes.
- SPEC0490 Verified after independent spec_review approval and conformance_review
  pass. GEO-R049/R050/RND-R115 traced to11 new conformance tests and the wrapper
  browser gallery. Tests cover compile/finite buffers/budgets, seek/recompile,
  distinct complete position hashes, named constructions, all5 buffers equal
  when maxiter6000->12000, catalog/README and square/widescreen camera frusta.
- Important design correction: real WebGL2 advertises no surface-v1 MATERIAL
  support. Removed all MATERIAL blocks and use native R/G/B and LIGHT rules;
  the test backend does not advertise material support and source asserts no
  MATERIAL. Browser explicitly asserts WebGL2 for every new sample. Native
  bright accents suggest light without requiring emission/bloom/path tracing.
- Corrected city street-repeat frame drift, station/gate front-offset transform
  order, holo meridian/marker color scope, mech limb/shoulder joins and explorer
  framing. Two recursive assemblies shrink (city.84; constellation.56/.49);
  other repeats finite. Counts:3304,1856,3564,9156,12864,2644,8872,12816,4752,
  20288triangles, all below150000. Independent stream witnesses confirm all
  named constructions (/tmp/sci-fi-review.log). Scenes static, no simulation.
- /tmp/sci-fi-verified-check.log exits0:951 tests pass/19 existing optional skips,
  236passing files/7skipped; typecheck/lint/spec-lint/trace/ESM/UMD/declarations
  pass.56specs/416IDs/410covered, six prior Draft gaps unchanged, no orphans/new
  gaps. /tmp/sci-fi-raster-focused.log11pass; final full run includes latest
  offsets, holo scope and three stale fixture-path corrections below.
- /tmp/sci-fi-native-web-build.log passes. /tmp/sci-fi-browser.log1pass/0skips
  in actual Chromium SwiftShader, all ten selector/direct URLs, visible models,
  export enabled, no page errors, explicitly WebGL2. Individual
  /tmp/sci-fi-<name>.png captures and /tmp/sci-fi-contact.png visually inspected
  independently and by root. No native GPU claim. All requested files reviewable.
- Existing workspace reorganization moved knots.mdg to samples/legacy and tracing
  models to samples/pathtracer during this task. First full check failed3ENOENT;
  updated ONLY fixture reader paths in geometry/knots-sample, pathtracer/refraction
  and pathtracer/tendrils-mirrors-sample tests, plus existing spec verification
  notes. All assertions retained, including exact glass-fixture equality. No
  moved files restored/copied or model data changed. Independent path review pass.
- Integration caution outside delivered sci-fi scope: main.ts still has older
  root catalog entries such as knots.mdg/trace-glass.mdg while owner moved files
  to subfolders. Old selector/direct links may need reconciliation. Preserve the
  owner's ongoing reorganization; new sci-fi entries load correctly. Next
  optional task: owner explores scenes or requests catalog integration/variants.
  No blockers for this collection. Preserve extensive dirty/untracked core and
  other wrapper work. No unrelated staging/commit, legacy/control-plane edits,
  pushes/history rewrite. Mixed existing source history not staged as a commit.


### Ten biology scenes — 2026-12-03

- Objective complete: exactly10 standalone .mdg scenes in
  webapp/public/samples/biology, all registered in the sample selector and direct
  ?sample=biology/<file>.mdg URLs. README lists subjects, construction/edit ideas
  and opening instructions. Subjects: DNA double helix, pyramidal neuron, fern,
  branching coral, mushroom colony, sunflower phyllotaxis, diatom shell, virus
  capsid, mycelium network and jellyfish medusa. No engine/API or legacy changes.
- SPEC0480 Verified after independent spec_review approval and final
  conformance_review pass. GEO-R047/R048/RND-R114 mapped to11 new tests in
  test/conformance/geometry/biology-scenes.test.ts and a wrapper gallery browser
  regression. Exact finite positions/normals/colors/weights, triangle budgets,
  repeatable seek/recompile, distinct hashes, catalog/README and both square/
  widescreen full camera-frustum bounds are tested.
- Models use existing named rules, filled/revolved profiles, radial repeats and
  shrinking recursion. Neuron, fern, coral and mycelium terminate by positive
  minsize; other constructions use bounded repeats. Independent probe doubles
  maxiter6000->12000: all10 positions/normals/colors/weights/bones remain exactly
  equal (/tmp/biology-bounds-review.log). Counts:4592,10080,15996,41644,8312,4112,
  10208,5696,21896,8736triangles, all below120000 budget. Precomputed literal
  coordinates supplement sunflower golden-angle seeds and capsid orientations;
  all files remain independently loadable without fonts/textures/imports.
- Visual refinements verified: axon sheaths isolated from terminal frame;
  cameras widened for mushrooms/jellyfish; fern joints continuous; coral denser
  with .68/.65/.44 shrinking forks; sunflower backing hides stem through seeds;
  mycelium tubes thickened; jelly canals follow outer meridian+.015 and ribbon
  corner normals use45degree bisectors. Diatom's49 pores visibly open; mushroom
  caps revolve closed meridians, jelly bell has an open underside.
- /tmp/biology-verified-check.log exits0:940 tests pass,19 existing optional
  skips;235 passing files/7skipped. Typecheck/lint/spec-lint/trace/build/ESM/UMD/
  declarations pass.55specs/413IDs/407covered, six prior Draft gaps unchanged,
  no orphan tags/new gaps. /tmp/biology-focused-final.log records11 focused
  passes; final full run includes the latest ribbon-normal correction.
- /tmp/biology-web-build-final.log passes; built copies match all final sources.
  /tmp/biology-browser-final.log1pass/0skips in Chromium SwiftShader: all ten
  selector and direct-URL loads, visible rendered specimens, exports enabled,
  no page errors. Individual /tmp/biology-<name>.png captures and final contact
  /tmp/biology-review-contact-final.png visually inspected independently and by
  root. No native GPU claim. All requested files are concrete and reviewable.
- Decisions/scope: static stylized biological studies, no simulation or exact
  anatomical claim, no new DSL features or library code. Next optional task:
  owner explores the collection or requests further variants/animation. No
  outstanding blockers. Preserve extensive pre-existing dirty/untracked core
  and unrelated mandala/wrapper work; no unrelated staging/commit, legacy or
  control-plane edits, pushes/history rewrite. Mixed existing source history
  was not staged as an isolated commit. Historical handovers below are archival.


### Engine edge-collapse bevel MVP — 2026-12-03

- Objective complete: opt-in engine bevels handle local boundary edge collapses
  and point termination. SPEC0470 Verified after independent spec_review approval
  and conformance_review pass. Syntax:
  BEVEL { width .02 depth .02 segments 4 edgecollapse true }.
  Actual text-cutout-circle.mdg now uses this, unchanged font/outline/scale/.28
  extrusion thickness. M loses7 edges:22->15 at width.02. General growing/
  shrinking controls are deferred; the offset-front solver is reusable core.
- Production modules: geometry/offset-front.ts (affine supports, stable edge IDs,
  chronological local events and nonlocal rejection), edge-collapse-bevel.ts
  (union critical/ordinary rings, event-free patches, rebuilt compound caps),
  quantized-cap.ts (long-diagonal flips preserve collinear boundary vertices),
  bevel-shell.ts (exact final Float32 closure/directed-incidence admission).
  No production spike imports. Compound moving-contour validator has cross-only
  option for inter-contour separation across valid local collapse intervals;
  its default and old strict/permissive/miter paths retain existing witnesses.
- Review fixes: critical cluster positions canonicalized by stable adjacent-edge
  pairs across incident stages (approximate welding hid tiny cracks); event
  degeneracy checked after Float32 conversion. Actual-font collinear cap ears
  repaired by diagonal flips retaining boundary vertices. Remaining quantized
  ambiguity near event widths rejects GEO-E005 instead of emitting holes. Point
  termination requires all edge-collapse times in the same documented1e-9 group;
  a near-square's short nonpoint terminal segment rejects, rather than snapping.
- Admission: one positive-local-Z segment/path, fixed positive scale/orientation/
  frame attributes, thickness>2depth, uniform per-contour point color/weight,
  max512points/contour and2048total. Reject split/merge, inter-contour collision,
  nonpoint terminal fronts, ambiguous parallel/cascading/numeric cases. True
  cannot combine with permissive true or any miterlimit; omitted/false unchanged.
- Evidence:11 tagged tests in geometry/edge-collapse-bevel.test.ts cover
  LANG-R031/GEO-R045/R046/RND-R113, plus retained old mode tests. Analytic triangle
  ends at .0904987562112 with no resurrection. Nested cap area19.8 preserves hole
  boundaries after island termination. Triangle/notch/actual plaque have exact
  Float32 shell incidence (two opposite directions), no zero-area faces and
  positive volume. Independent actual-font probe:15580triangles,0 inward faces,
  0 bad edges/degenerates. Near-critical +/-1e-6..1e-16 widths close or reject.
- /tmp/edge-collapse-verified-check.log exits0:929 tests pass/19 existing optional
  skips,234passing files/7skipped; typecheck/lint/spec-lint/trace/build/declarations
  pass.410 IDs/404covered; six pre-existing Draft gaps unchanged, no orphan/new
  gaps. Independent front solver20k deterministic radial probes also passed all
  17627accepted nonterminal orientation/containment checks (evidence, not proof).
- /tmp/edge-collapse-verified-browser.log passes1/0skips in actual Chromium
  SwiftShader, testing selector/direct font loading, exact repeated PNG, and
  event-aware/raw permissive/clipped M comparison. /tmp/edge-collapse-M.png,
  /tmp/raw-permissive-M.png and /tmp/miter-limited-M.png visually inspected;
  /tmp/edge-collapse-bevel-web.png shows overview. Web build passes; no native
  GPU claim. README/sample/spike docs point to bounded MVP and earlier modes.
- Next optional task: owner evaluates result; future split/merge topology,
  clipped event-aware joins, varying contour attributes, nonpoint terminations,
  or explicit growth/shrink tracks require new/amended approved specs. No
  remaining blockers for delivered MVP. Preserve the extensive pre-existing
  dirty/untracked core. No unrelated staging/commit, legacy/control-plane edits,
  push/history rewrite or extension refresh. Mixed source changes were not
  staged as an isolated commit. Historical handovers below are archival.


### 2D bevel offset event experiment — 2026-12-03

- Latest owner request (experiment autonomously) complete as an isolated spike:
  spikes/bevel-offset-events/index.html is a self-contained offline interactive
  viewer with acute-opening, shrinking-triangle, V-notch and actual MODEL M.
  Compare raw offsets, clipped miters and local-collapse fronts; sliders,
  before/after buttons, event history and synchronized winding probe included.
  No production src/DSL/sample behavior changed. Explicit AGENTS spike allowance
  used; no unapproved code promoted into src and no new requirement IDs.
- Numeric findings: shrinking triangle becomes empty at d=.0904987562112, while
  raw offset resurrects a nonzero-winding triangle. Notch at d.04 loses one edge
  (8->7 vertices,1->0 proper crossings). Actual M at d.02 loses7edges (22->15,
  3->0 proper crossings). Exact bundled MODEL M at scale.8/tolerance.002 retained.
  Earliest event .001603606650; previously observed .001960576605 ledge is second.
- Algorithm retains supporting lines n*x=c-d, solves signed-length zero events,
  removes support edges and recomputes neighboring intersections. Captures edge
  IDs/adjacent-edge vertex keys and before/after event IDs for future 3D mapping.
  No general split/merge construction, compound-front collisions, exact arithmetic,
  3D stitching or cap generation. Clipped panel is separate from local cleanup.
  Proper-crossing counts are diagnostics, not a global-validity proof.
- Independent conformance_review initially found false successes for simultaneous
  local collapse/nonlocal pinch and sub-EPS thin-neck contact. Fixed blind interval
  and tie handling; only adjacent zero-edge collapse clusters exempt local contact.
  Both regressions now stop unsupported at actual contact, initial metrics retained.
  Final independent review passes bounded floating-point spike.
- check.mjs passes analytic collapse/no resurrection, exact fixture metrics,
  404 sampled distances, translation/scaling, support-line residuals, deterministic
  immutable inputs and unsupported neck/tie/thin contacts. results.json records
  results; README documents findings/repro/limits. make-fixtures.mjs regenerates
  from bundled font; build.mjs embeds JS/data in offline HTML.
- Full npm run check /tmp/offset-events-full-check.log exits0:918pass/19existing
  optional skips,233passing files, builds/declarations. Final prototype checker
  and browser rerun after review fixes: /tmp/offset-events-check-reviewed.json,
  /tmp/offset-events-browser-reviewed.log. Browser checks all fixtures/controls/
  winding/mobile/no runtime network; /tmp/offset-events-M.png and
  /tmp/offset-events-triangle.png visually inspected. Final targeted lint passes.
- Next task: promote event-aware bevel ring stitching through a new approved
  spec: insert critical rings, close disappearing strips, then triangulate valid
  cap contours; keep nonlocal events unsupported until implemented. No blockers
  for the delivered experiment. Existing library remains on SPEC0460 behavior.
  Preserve prior extensive dirty/untracked core. Only new spike folder, generated
  trace (unchanged coverage) and this handover touched. No unrelated staging/
  commit, legacy/control-plane edits, pushes/history rewrite or extension refresh.


### Experimental clipped miter joins — 2026-12-03

- Latest objective complete: optional BEVEL miterlimit>=1 in permissive mode.
  text-cutout-circle.mdg now uses .02width/.02depth/4bands/permissive true/
  miterlimit1.1. Remove limit to compare unlimited. To restore strict, remove
  miterlimit and permissive (or set false), use width.001. No font/outline edits.
- SPEC0460 Verified after independent spec_review and conformance_review pass.
  LANG-R030/GEO-R043/R044/RND-R112 traced to miter-limit.test.ts and browser.
  True clipped joins: excessive miter becomes two incoming/outgoing offset points
  on bisector clip line. Expanded ring correspondence, original cap triangles
  transported to incoming points plus one clip wedge per split corner. Omitted
  limit preserves previous paths. Strict requires absent limit. No edge cleanup,
  remeshing or topology guarantees; M inner fold intentionally remains visible.
- Independent outer/hole probe equations error1.33e-15, split order and wedge
  counts correct. Full npm run check /tmp/miter-check.log exits0:917pass/
  19existingoptional skips,233passing files, builds/declarations. Extra hole test
  added afterward: /tmp/miter-focused-final.log5miter tests pass; final typecheck/
  lint pass. Earlier20focused regressions pass. Trace406IDs/400covered, six prior
  Draft gaps unchanged. No assertions/checks weakened.
- /tmp/miter-web-build-final.log passes after strict-restoration comment fix.
  Actual Chromium SwiftShader /tmp/miter-browser.log1pass0skips: PNG repeats and
  limited/unlimited M views differ. /tmp/miter-limited-M.png and
  /tmp/miter-unlimited-M.png inspected: visible clip joins, residual small fold.
  No native GPU claim. Source/core/experimental README explain experiment.
- Next task: owner compares sample with/without miterlimit, decides whether edge
  removal/remeshing is next. No blockers. Preserve extensive prior dirty/untracked
  core; no stage/commit of mixed engine history. Task changes: parser/AST/IR/types/
  validation, geometry/index/compound-bevel, miter test/strict fixture, SPEC0460/
  plan/companions/trace/README/handover; wrapper sample/docs/browser comparison.
  No legacy/control-plane edits, pushes/history rewrite or extension refresh.


### Permissive bevel experiments — 2026-12-03

- Latest objective complete: BEVEL now supports optional `permissive true` /
  `permissive false`. Omitted/false remain strict; absence preserves metadata
  shape. Explicit true renders folded/colliding/concave/overlapping-depth results
  without repairing or clamping. Numeric1/other boolean spellings reject; optional
  boolean metadata survives AST/IR/LineProfile validation and serialization.
- SPEC0450 Verified after independent spec_review approval and conformance_review
  pass. LANG-R029/GEO-R041/R042/RND-R111 tagged in new permissive-bevel.test.ts.
  Plan0450 maps work. Existing0010/0030/0430/0440 companion contracts amended.
- Original source contours still classified/validated. Permissive skips derived
  continuous topology/inset validation and allows overlapping end bevels. Caps
  transport original triangulation through vertex identity mapping; existing
  emitted winding correction retained. Bands/normals use existing formulas.
  Original valid planar contours, finite arithmetic/Float32 output and existing
  straight positive-Z/constant-positive-frame sweep guards remain. No remeshing.
- text-cutout-circle.mdg now uses width.02/depth.02/segments4/permissive true.
  Original font, MODEL outline/scale and thickness unchanged. Source/README say
  artifacts expected; use width.001 and omit flag or set false for strict result.
  Strict .001 acceptance/.02 rejection and O/D island/open-stroke/cap witnesses
  remain on an explicit strict copy of same source. The actual permissive scene
  is independently tested for finite exact compile/seek/recompile output.
- /tmp/permissive-bevel-focused.log17pass (fournew+thirteenprior). Full npm run
  check /tmp/permissive-bevel-check.log exits0:913pass/19existingoptional skips,
  232passing files and builds/declarations. Trace402IDs/396covered, six prior
  Draft gaps unchanged. No strict assertions or tooling weakened.
- /tmp/permissive-bevel-web-build.log passes. Actual Chromium SwiftShader
  /tmp/permissive-bevel-browser.log1pass0skips: font/sample/directURL, repeat PNG.
  /tmp/permissive-bevel-web.png overview and /tmp/permissive-bevel-cavity.png M
  closeup inspected: visibly wider rims and folded cavity artifact as requested.
  No native GPU claim. Scene preview and PNG use the same permissive geometry.
- Next task: owner reloads text-cutout-circle or adds permissive true to BEVEL.
  No blocking questions. Intended invalid output may overlap/invert/fill holes;
  use strict mode for topology admission. Core extensive prior dirty/untracked
  state preserved; no staging/commit of mixed engine history. Task changes:
  parser/AST/IR/types/validate, geometry/index/compound-bevel, newtest and strict
  font fixture adjustment, SPEC0450/plan/companions/trace/README/handover; wrapper
  sample/README/browser captures. No legacy/control-plane edits, push/history
  rewriting, font changes or extension bundle refresh.


### Compound profile bevels / text plaque — 2026-12-02

- Latest objective complete: BEVEL supports closed compound CONTOUR/GLYPHS
  profiles with concave boundaries, holes and material islands. Existing syntax,
  metadata and single positive-local-Z/constant-frame sweep restrictions remain;
  bare profiles retain the existing convex path/output. No remeshing or clamping.
- SPEC0440 Verified after independent spec_review and conformance_review passes.
  GEO-R038/R039/R040 and RND-R110 covered by new compound-bevel.test.ts. Existing
  exact sharp font area/volume assertions remain on an explicit BEVEL-removed
  sample copy; new tests exercise the actual updated sample, including O/D cap
  coverage, open stroke interiors, rejection and byte-exact compile/seek.
- geometry/compound-bevel.ts classifies active material boundaries, offsets
  right-side normals with negative distance, validates all affine offsets with
  continuous quadratic vertex-edge incidence roots (including collinear cases)
  and positive edge direction checks. Rejects collapse/contact/crossing GEO-E005.
  Stitch only corresponding contour vertices and compound-triangulate inset caps.
  Colors/weights preserved, normals face holes/exteriors correctly; input unchanged.
- Important decision: unchanged Open Sans Bold MODEL has a .003515625-unit M
  ledge collapsing at width about.00196. Proposed .02 and also .002 correctly
  reject. Approved authored sample width is .001, depth.02, segments4. No glyph
  contours, font tolerance, scale or outline changed to hide failure. Larger rims
  require future remeshing; other profiles may admit wider values. Bevel is subtle.
- Full npm run check /tmp/compound-bevel-complete-check.log exits0:909pass/
  19existingoptional skips,231passing files and builds/declarations. Five new
  tests+sevenconvex+oneoldsharp test13focused pass. Trace398IDs/392covered with
  six prior Draft gaps. First full attempt passed909 tests then ended143 before
  build; complete rerun passes. No check limits/tests weakened.
- /tmp/compound-bevel-web-build.log passes. Actual Chromium SwiftShader browser
  /tmp/compound-bevel-browser-closeup.log1pass0skips verifies font load, selector/
  direct URL and repeat PNG. /tmp/compound-bevel-web.png overview and
  /tmp/compound-bevel-closeup.png inspected: narrow rims, open strokes, O/D islands.
  No native GPU claim. Source sample and README explain width restriction.
- Next task: owner opens text-cutout-circle.mdg. No blocking questions. Future
  work: remesh disappearing edges for larger bevel widths, not silent clamping.
  Core extensive prior mixed dirty/untracked changes preserved; no staging/commit
  of mixed source. Task files: new compound-bevel.ts/test/SPEC0440/plan; geometry
  index/evaluator, old font test, companion specs/trace/README/handover; wrapper
  sample/README/browser test. No legacy/control-plane edits, push/history changes
  or extension bundle refresh.


### Convex profile bevels — 2026-12-02

- Latest objective complete: BEVEL {width .14 depth .14 segments8} profile marker
  (actual syntax requires whitespace: segments 8). Width required; depth defaults
  to width; segments defaults1/range1..32. Single strictly convex XY closed/CAP
  outline, one positive-local-Z straight LINETO/ALINETO per path, constant positive
  scale/orientation/bone/material/color/weight. Unsupported/collapsed/too-deep
  cases GEO-E005; malformed syntax LANG-E009, IR metadata IR-E002/E003.
- SPEC0430 Verified after independent spec_review approval and conformance_review
  pass; companion0010/0030/0050/0125/0300 crossrefs approved before implementation.
  Optional bevel metadata preserved AST -> lowered command -> evaluated profile
  -> IR serialization/validation. Outside profile passes marker inert; exact rule
  names retain precedence. No public method or shader changes.
- geometry/bevel.ts computes real edge-offset intersections and rounded rings;
  index.ts admits supported sweeps, stitches bands/wall, caps inset rings, computes
  normals, preserves color/weight. Chamfer1band; rounded2..32. Independent review
  caught raw quaternion admission; now normalize endpoints and reject differing
  orientations with regression. Nonfinite/collapsed offsets reject.
- Seven tagged tests in geometry/bevel.test.ts cover syntax/defaults/IR, offsets/
  cap area, CW/rotated/independent paths, intermediate numeric ring/normals,
  preserved attributes, deterministic output and scope/size/quaternion rejection.
  /tmp/bevel-focused-verified.log7pass. Final full npm run check
  /tmp/bevel-verified-check.log exits0:904pass/19existingoptional skips,
  230passing files, typecheck/lint/spec/trace/builds/declarations all pass.
- ../webapp/public/samples/experimental/beveled-disc.mdg available via selector/
  direct URL: left sharp, middle chamfer, right rounded. Source, experimental
  README and core README explain controls/scaling/restrictions.
  /tmp/bevel-web-build.log passes. Actual headless Chromium SwiftShader
  /tmp/bevel-preview-final.log passes with no page errors; wider-framed
  /tmp/beveled-disc.mdg.png visually inspected, three distinct edge highlights.
- Next task: owner tries beveled-disc and profile BEVEL blocks. Concave outlines,
  holes, varying frames/multisegment paths remain future extensions, not silently
  clamped. No open questions for delivered scope. Preserve prior mixed dirty/
  untracked core; no staging/commit of mixed engine history. No legacy/control-
  plane edits, pushes/history rewriting or extension bundle refresh.


### Right-drag camera pan — 2026-12-02

- Latest objective complete: library ModelerView.pan(dx,dy), optional finite
  CameraView.pan world offset, shared attachOrbitControls right-button routing.
  Webapp automatically uses the shared controls; canvas tooltip documents left
  orbit/right pan/wheel zoom. README documents API and reset/persistence.
- SPEC0420 Verified; SPEC0100/0110/0170 amended before implementation. Independent
  spec_review and conformance_review pass. Plan0420 maps CAM-R038/R039/R040 to
  eight new tagged tests and actual browser witness. Prior right-ignore fixture
  now tests middle button; right pan has positive regression coverage.
- Screen pan sensitivity uses current FOV/aspect/zoomed eye-pivot distance and
  effective quaternion screen axes, including authored roll and post-pole orbit.
  Offset added after orbit/zoom, persists compile/seek/playback/resize/capture;
  reset omits pan. Snapshots deep-copy. No evaluation/upload for accepted meshes,
  geometry/STL/lights/bones unchanged. Invalid deltas/overflow ignored; invalid
  stored tuples CAM-E002, disposed pan API-E001. Capture/contextmenu/listener/
  nonfinite-pointer lifecycle covered. No new DSL or shader behavior.
- Independent review caught intermediate overflow in prospective-eye guard for
  huge finite offsets; subtraction reordered before addition and regression added.
  /tmp/pan-focused-final.log8pass; earlier full camera suite84pass before extra
  numeric regression. Final full npm run check /tmp/pan-final-check.log exits0:
  897pass/19existingoptional skips,229passing files, typecheck/lint/spec/trace/
  builds/declarations pass. Trace390IDs/384covered; six prior Draft gaps unchanged.
- /tmp/pan-web-build.log passes. Final actual headless Chromium SwiftShader
  /tmp/pan-web-browser-final.log1pass0skips: right drag changes preview/PNG,
  reset restores both exactly, left orbit still works, no page errors.
  /tmp/pan-web.png visually inspected. No native GPU claim or renderer changes.
- Next task: owner right-drags webapp preview, Reset view clears offset.
  No open questions. Extension bundle refresh intentionally outside this scope.
  Core had extensive prior mixed dirty/untracked changes; preserve them, no
  staging/commit of mixed camera/API/spec history. Task changes: camera/math/
  controls/types/index,api/modeler/types,new pan test and middle-pointer fixture,
  SPEC0420/plan and companion specs,README/trace/handover; wrapper tooltip/test.
  No legacy/control-plane edits, pushes or history rewriting.


### Flower scene — 2026-12-02

- Latest objective complete: ../webapp/public/samples/experimental/flower.mdg,
  selector/direct URL and experimental README. Two nested rings of12 capped
  pink petals, inner scale.76/offset15degrees, outer/inner tilts -13/+14degrees.
  Golden BALL center and20 pollen details,20 joined .18 stem segments and two
  capped leaves with midribs. Bloom called at final stem frame; yaw/pitch undone
  for an upright head. No engine/API changes, external assets or animation.
- SPEC0410 Verified after independent spec_review approval and conformance_review
  pass. GEO-R035/RND-R108 tagged test covers emitted counts/scales/thickness,
  stem continuity/attachment, finite budget and exact seek/recompile identity.
  Independent numeric probe confirms30degree outer/15degree staggered inner
  angles. Plan0410 maps requirements. Petals are tilted planar capped shapes,
  not curved surfaces; overlapping components and no welded/printability claim.
- /tmp/flower-check.log full check exits0:889pass/19existingoptional skips,
  228passing files and builds/declarations. Final focused test passes after
  changing stem step length and leaf placements to improve visibility.
  /tmp/flower-web-build.log passes. Browser actual direct URL
  /tmp/flower-preview.log passes with no page errors; final
  /tmp/flower.mdg.png visually inspected: pink flower/gold center/two leaves.
  Capture during rebuilding incomplete; final stable-assets capture correct.
- Next task: owner explores flower sample and petal profiles, counts/spread/
  tilt. No open questions. Preserve extensive prior dirty/untracked core. No
  unrelated staging/commit, no legacy/control-plane edits, pushes/history edits.
  Core task files SPEC0410/plan/test, trace/handover; wrapper sample/selector/
  README outside nested core git.


### Rule-built maple leaf — 2026-12-02

- Latest objective complete: ../webapp/public/samples/experimental/maple-leaf.mdg,
  selector/direct URL and experimental README. Five lobes, reusable ordered tooth
  rules, closed planar profile capped by .018 LINETO extrusion; separate raised
  recursive veins and curved stem. Approximation of root red-maple-leaf.webp;
  no texture, image alteration, exact trace or curved lamina. Existing DSL only.
- SPEC0400 Verified after independent spec_review approval and conformance_review
  pass. GEO-R034/RND-R107 tagged test proves symmetry, signed opposite cap areas
  against shoelace polygon area, finite buffers, exact recompile/seek, separate
  stem/veins and six contiguous primary segments. Plan0400 maps requirements.
- First cap rejected crossed lobe margins; fixed outline. Visual/independent
  review caught isolated helper repeats shortening veins; replaced with direct
  LINETO repeats and explicit tapered fork placement. Regression covers starts/
  ends. Boundary is finite nested generation; side veins shrink.55/minsize.05.
- /tmp/maple-check.log full check exits0:888pass/19existingoptional skips,
  227passing files and builds/declarations. Corrected focused test passes;
  final typecheck/lint and /tmp/maple-web-build.log pass. Browser actual direct
  URL /tmp/maple-preview.log passes, no page errors. Corrected screenshot
  /tmp/maple-leaf.mdg.png visually inspected: red-orange lamina/veins/stem.
- Next task: owner explores maple sample, edits lobe/tooth/vein proportions.
  Keep boundary noncrossing and ordered. Cap triangulation does not follow vein
  edges and veins are a separate layer. No open questions. Preserve extensive
  prior dirty/untracked core. No unrelated staging/commit, no legacy/control-
  plane edits, pushes or history rewriting. New core files SPEC0400/plan/test;
  trace/handover updated; wrapper sample/selector/README outside nested core git.


### Lathe vase on a disc — 2026-12-02

- Latest objective complete: ../webapp/public/samples/experimental/lathe-vase.mdg
  revolves a closed radial/height meridian around Y in96steps. Hollow inner/outer
  walls, open lip and .16 bottom; radius.86/height2.1. Separate radius1.2 disc,
  thickness.12, top0 meets vase bottom0. Named LINETO profiles only, no engine/API
  changes. Unit-radius frame circle plus profile x=radius-1; symmetric half-angle
  chord steps avoid zero-length rotation-only segments. Axis triangles may be
  degenerate; no welded/manufacturing claim.
- SPEC0390 Verified after independent spec_review approval and conformance_review
  pass. Tagged test checks every meridian station including seam, separate disc
  bounds, finite output and exact seek/recompile repeatability. Independent probes
  confirm inward/outer normals. Source comments/experimental README explain edits;
  selector/direct URL experimental/lathe-vase.mdg work.
- Full npm run check /tmp/lathe-check.log exits0:887pass/19existingoptional skips,
  226passing files and builds/declarations. /tmp/lathe-web-build.log passes.
  /tmp/lathe-preview.log headlessChromium/SwiftShader direct URL/no page errors
  passes; /tmp/lathe-vase.mdg.png visually inspected, useful framing/open mouth.
- Next task: owner explores sample/profile edits. No open questions. Preserve
  extensive prior dirty/untracked core. No unrelated staging/commit, no legacy
  or loop-control edits, no push/history changes. Task files: SPEC0390, plan0390,
  lathe-vase.test.ts, trace/handover; wrapper sample/selector/README.


### Recursive and nested rule experiments — 2026-12-02

- Objective complete: ten original standalone .mdg models in
  ../webapp/public/samples/experimental: coral, fern, romanesco, tetrahedral
  crystal cages, pagoda, nautilus, orbital relays, woven vortex, terraced city,
  frost dendrites. Nine shrinking recursive systems and one finite nested weave.
- SPEC0380 Verified after independent spec_review approval and
  conformance_review pass. Plan in plans/0380-recursive-experiments.md;
  eleven tagged tests in test/conformance/geometry/recursive-experiments.test.ts.
  Requirements GEO-R031/R032 and RND-R105 all covered.
- Selector includes all ten experimental paths; direct sample URLs work.
  Local README explains each construction and suggests concrete edits.
  Static studies: Play does not grow them. minsize bounds recursion; reducing
  it can increase cost exponentially. No printability/physics guarantees.
- Full npm run check /tmp/experiments-check.log exits0: 886pass/19existing
  optional skips,225passing files; typecheck/lint/specs/trace/build/declarations
  pass. Trace381IDs/375covered; six prior Draft gaps unchanged. All11new tests
  pass finite/budget/exact seek and recompile identity/distinct buffers/frustum
  at square and16:9. Webapp build /tmp/experiments-web-build.log passes.
- Headless Chromium/SwiftShader loaded all10 actual direct URLs with no page
  errors; /tmp/experiments-preview.log exits0. Canvas captures and assembled
  /tmp/experiments-contact.png visually inspected. Native GPU not required for
  sample-only changes; no new renderer transport behavior.
- Next task: owner explores experimental entries and chooses forms to develop.
  No open questions. Geometry/camera/rule behavior uses existing engine features.
- Repo had extensive mixed tracked/untracked prior work. Only new spec/plan/test,
  generated trace and this handover changed inside core; wrapper selector and
  experimental directory outside nested git. No staging/commit of mixed prior
  changes; no legacy/control-plane edits, pushes or history rewriting.

### Earlier handover history — retained context


- Latest objective: targeted opaque mirror replacement alongside ordinary glass.
  Complete in engine SPEC0370 RND-R103, independently spec/conformance reviewed.

### Mixed glass and targeted mirrors — 2026-12-01

- Allow smooth glass in targeted mode; retain glass rejection for photon mapping
  and BVH normal maps (including targets+maps). Check map mode before target mode
  to prevent validation bypass. Glass remains excluded from target registry and
  opaque to connection visibility; no refractive solver or photon transport added.
- Any glass Fresnel/TIR/transmission specular event disables targeted suppression
  for the segment until next sampled diffuse continuation; later opaque mirrors
  preserve exemption. Diffuse resets eligibility. Partial glass diffuse weight can
  still be an opaque mirror connection receiver. No DSL/API additions.
- TDD CPU red: /tmp/glass-targets-red.log; GPU red caught vanished glass reflection:
  /tmp/glass-targets-gpu-red.log. Final focused9pass/2optional skips; full check via
  approved extension sync /tmp/glass-targets-sync.log:873pass/18optional skips,
  223passing files. Specs44/377IDs and trace377/371covered pass (6prior Draft gaps).
- Native Chrome158/NVIDIA/Pascal fallbackfalse /tmp/glass-targets-gpu.log passes
  actual production trace glass transmission before/after mirror, Fresnel, TIR and
  reflected glass before/after mirror: ordinary/registered/broad radiance matches
  22.10485. Opaque DM/DMM suppression0; DTDM leaves legitimate direct .0948717 while
  removing emitter endpoint. Registry/admission/K0/repeat captures/atomic rejection
  of rough/photon/maps/targets+maps pass. Explicit GPU suites were run despite skips.
- /tmp/glass-targets-refraction-gpu.log BALL/BOX opaque0/glass252 and ordinary/target
  camera-prefix, material emission and backdrop-free center environment comparisons
  pass. /tmp/glass-targets-mirror-gpu.log existing target planar123/sphere31/prefix230
  and cache/visibility/suppression regressions pass. Independent conformance passes.
- /tmp/glass-targets-webapp-build.log and /tmp/glass-targets-webapp-browser.log pass
  actual sample targeted/stochastic/both suppression switches128px8samples8interactions.
  /tmp/glass-targets-web.png visually inspected: two glass spheres, refracted colored
  props/striped backdrop, lit gridded floor. Low sample noise expected.
- Extension pinned archive refreshed only through sync-engine after full check;
  installed offline using writable /tmp npm cache and verified archive/lock SHA512.
  Package and preview/host evidence in ../modeler-vscode/HANDOVER.md. Advanced target
  controls remain webapp-only; no new VSCode controls requested/added.
- Changed task files: spec0370/0250 and0100/0200/0220/0290 crossrefs; plans/0370-glass-
  targets.md; dielectric.ts/backend.ts/shaders.ts; refraction.test.ts; new scripts/
  glass-targets-browser.mjs and glass-targets-probe-client.mjs; refraction-browser.mjs;
  README/this handover/TRACEABILITY; ../webapp/test/browser.test.mjs focused R103 case.
- Next action: select Targeted replacement + stochastic indirect in webapp; use6–8
  interactions for glass. Photon/maps, nested media, rough glass, absorption and a
  dedicated refractive caustic estimator remain unsupported; shadow rays stay opaque.
- Core extensively dirty/untracked before task; preserve unrelated changes, do not
  stage/commit mixed prior renderer work. No legacy/control-plane edits or pushes.

### Earlier handover history — retained context

- Latest objective: brighten/enrich glass scene. Completed2026-12-01; sample-only
  RND-R102 amendment independently approved. No engine transport or extension change.

### Bright glass studio — 2026-12-01

- Updated ../webapp/public/samples/trace-glass.mdg and synchronized fixture
  test/fixtures/models/glass.mdg with2separated clear spheres,3colored opaque props,
  diffuse gridded floor, striped mildly emissive backdrop and2strong area lights.
  Repeat transforms isolated in helper rules so props remain in front of camera.
- Added RND-R102 geometry/material/light checks plus explicit glass position/nonoverlap
  assertions in refraction.test.ts. New scripts/glass-studio-browser.mjs captures actual
  sample, asserts brightness/color contrast and writes /tmp/glass-studio.png.
- /tmp/glass-studio-gpu.log PASS nativeChrome158/NVIDIA/Pascal fallbackfalse:
  mean213.6/255,7298colored pixels. Visually inspected actual image showing refracted
  props/stripes/highlights and gridded floor. Initial GPU attempt caught repeat-context
  displacement and failed color threshold; fixed scene, kept threshold intact.
- /tmp/glass-studio-check.log full872pass/17optional skips; final focused geometry/
  positions3pass/1optionalGPUskip and typecheck pass after layout correction
  (/tmp/glass-studio-tests.log, /tmp/glass-studio-typecheck.log). Final webapp build
  /tmp/glass-studio-webapp-build.log. Only files changed: sample, synchronizedfixture,
  refraction.test.ts, new studio GPU script, SPEC0370 and this handover/traceability.
- Next action: reload trace-glass sample/page, ordinary ray sampling,6interactions,
  64+samples. Opaque shadows/no caustics/nested/rough glass limits unchanged. No
  VSIX reinstall/engine resync needed for source-only scene update.
- Core extensively dirty/untracked from earlier work; no unrelated staging/commit,
  no legacy/control-plane edits or pushes. Preserve prior source changes.

### Earlier handover history — retained context


- Latest objective: smooth clear dielectric refraction. Complete; SPEC0370 Verified
  after independent spec/conformance review. No remaining blocking questions.

### Smooth refraction — 2026-12-01

- Existing transmission/ior now reach GPU lanes9/10, opaque records unchanged.
  Exact IOR Fresnel, Snell/TIR, eta² radiance weights, distinct transmission event;
  geometric normals/offsets handle closed objects in air, analytic BALL and meshes.
- Requires glossiness1/metallicity0/IOR1..4; glass ignores reflectivity, uses IOR.
  Rough/metallic/high-IOR glass and photon/target/normal-map mode combinations reject
  RND-E006 atomically. Shadow rays remain opaque. Nested/overlapping media, absorption,
  rough glass and refractive caustics deferred. Closed outward topology is an authoring
  precondition, not automatically validated. Entry and exit each consume an interaction.
- New sample ../webapp/public/samples/trace-glass.mdg listed in selector, matching core
  fixture test/fixtures/models/glass.mdg; README documents ordinary mode/6 interactions.
- /tmp/refraction-check.log and /tmp/refraction-sync.log:871pass/17optional skips,
  223passing files, full specs/trace/build pass. /tmp/refraction-gpu.log native Chrome158
  NVIDIA/Pascal fallbackfalse verifies Fresnel/Snell/inside/critical/IOR1/eta² probes,
  BALL/BOX opaque0 vs glass252, repeated captures and atomic rejection. Webapp build
  passes (/tmp/refraction-webapp-build.log). /tmp/refraction-extension-*.log: package
  24unit/25requirements, native glass-preview browser and isolated VSCode host pass.
  /tmp/refraction-sample.log proves actual sample compile and archive/lock integrity.
- Exact core task files: src/render/pathtracer/dielectric.ts(new),scene.ts,backend.ts,
  shaders.ts,gloss-shaders.ts; scripts/refraction-browser.mjs(new);
  test/conformance/pathtracer/refraction.test.ts(new),test/fixtures/models/glass.mdg(new);
  spec/0370-smooth-refraction.md(new),0100,0200,0220,0290 cross-references; README.md,
  this handover and generated spec/TRACEABILITY.md. Also wrapper SAMPLES entry and
  trace-glass sample. No legacy/control-plane edits.
- Core had extensive prior changes including untracked pathtracer directory. Leave
  core uncommitted rather than stage prior work. Separate extension repo commits
  verified bundle/lock/test/handover only. Next action: install rebuilt VSIX/reload,
  choose ray tracing/6 interactions, open trace-glass. Medium stacks/roughness/caustics
  are future milestones.

### Earlier handover history — retained as historical context


- Latest owner request: build the modular rollercoaster. Complete;
  SPEC0360 Verified after independent spec/conformance review.

### Latest continuation — modular rollercoaster (2026-11-30)

- Added rollercoaster.mdg observer/moving car and rollercoaster-pov.mdg ride view,
  both in webapp selector/direct URLs. Identical rule bodies guarded by tests;
  only startshape/camera/target directives differ. No engine or legacy changes.
-48 procedural pieces form an open course: departure, lift, crest/drop, wide left,
  hills, banked right, four combined turn types, helix, slalom, brakes. Each piece
  has16 half-unit steps, two12-sided radius.085 rails at x±.8, and4 capped
  rectangular bars touching undersides after steps4/8/12/16 (192 total bars).
  All9 primary piece types plus2 banking pieces are reusable continuation rules.
- Shared FRAME course starts y4 at time0, then768 steps at24fps =>32seconds.
  Geometry helpers undo/reapply symmetric half-turn steps; parent z0 restores
  continuation context after isolated rail/bar helpers. POV samples same COURSE
  with local y.8/z-.4 eye offset and no target. Moving car follows COURSE in
  observer; hidden in POV. Open endpoints, uniform speed, no physics/closure or
  collision/printability guarantees. Host orbit offsets can alter the ride view.
- Evidence: /tmp/coaster-check.log full check869 tests/16optional skips,
  222 passing files/all builds. Final focused4 tests /tmp/coaster-tests.log and
  typecheck /tmp/coaster-types.log pass after added angle/tie placement/frustum
  assertions. Independent joint errors<=2.85e-14 position /5.99e-16 quaternion;
  endpoint clamping checked. No new orphan/untested requirement IDs.
- Native Chrome158 NVIDIA/Pascal fallback=false /tmp/coaster-browser.log passes
  both views, timeline seek and direct POV URL. Final observer camera frames full
  course; native observer/start/8second screenshots in /tmp/rollercoaster-*-native.png
  visually inspected. Wrapper build /tmp/coaster-web-build.log passes. README
  explains construction, playback, editing and duration/maxiter adjustments.
- Next action: select rollercoaster-pov.mdg and Play/scrub0..32seconds. No remaining
  task questions. Future work: closed-circuit design, supports/station scenery,
  collision analysis or timing curves. Keep shared rules identical in view files.
- Repo state: extensive pre-existing modified/untracked work retained. No commit
  or push (tracked files include unrelated prior work; wrapper outside core git
  root). No legacy/control-plane edits. Avoid staging unrelated prior changes.

### Latest continuation — explicit backslash rule chaining (2026-11-30)

- Added backslash prefix on commands/rule calls/repeats, including repeat targets,
  with optional continuation:boolean AST/IR metadata and structural validation.
  Rejects dangling/doubled/declaration/transform/MATERIAL/block prefixes. Spans
  include marker. JSON roundtrip and false/missing compatibility verified.
- Added private lastFrame/adoptContinuation context. Each shape initializes from
  input; marked items adopt prior executed exit; unmarked rule calls retain local
  isolation. Carries position/orientation/scale/color/weights/material. Marked
  repeat targets carry iteration exits before next repeat transform. Named-track,
  contour and warp collectors isolate state. Inert track drawables do not publish.
- BFS bodies with directly marked items execute whole subtrees synchronously DFS;
  unrelated siblings keep FIFO. Limits/pruning/seed behavior retained. Explicit
  animation CPU fallback; camera FRAME tracks and seek work. ALINETO endpoint
  state is separate and unchanged. No implicit closure or new timing syntax.
- Added continuation-track.mdg sample/selector/direct URL and README. Prototype
  shows connected straight/left/right/up/down single-tube pieces (22.5deg bends).
  Full two-rail rollercoaster/crossbars/POV assembly remains a future task.
- Evidence: /tmp/continuation-check.log full check863 passed/16optional skips,
  221 passing files/all builds. /tmp/continuation-tests.log final16 focused tests
  (two added camera/seed regressions after full run); subsequent typecheck, lint,
  spec-lint and traceability pass369 requirements/363covered (6old Draft gaps).
  Wrapper build /tmp/continuation-web-build.log. Native Chrome158 NVIDIA/Pascal
  fallback=false /tmp/continuation-browser.log passes selector/direct URL;
  /tmp/continuation-track-native.png visually inspected after framing correction.
- Next action: use PIECE then backslash PIECE, or3*{} backslash PIECE for chaining
  repeated pieces. No open questions for this delivery. Legacy BFS global-context
  ordering intentionally replaced by documented local DFS chain ordering.
- Repo state: substantial pre-existing modified/untracked work retained. No commit
  or push; wrapper outside core git root. No legacy/control-plane edits. Avoid
  staging unrelated prior changes. Earlier handovers follow.

### Latest continuation — knots sample and additive endpoints (2026-11-30)

- Added webapp/public/samples/knots.mdg, selector/direct URL and README. Semantic
  X/Y/Z/radius/step_size/steps/color controls and ten exact legacy frequency/steps
  presets use identifier-safe names. Pentagonal profile has radial normals/CLOSE;
  no caps, fonts or external assets. Explicit lights/camera and .08 uniform scale
  frame the default model. All ten preset geometries are finite and distinct.
- Critical finding: the earlier CPU-only feasibility probe missed ALINETO aliasing
  LINETO. Native image was an overlapping ball. Approved SPEC0340 EVAL-R025 before
  fixing evaluator: accumulated emitted endpoints across calls/iterator samples,
  preserve local turtle advancement; reset NEWLINE/RESET, anchor MOVETO, retain
  CPU execution. Renderer/geometry builder unchanged. New additive tests cover
  crosscalls/local advancement/reset/anchor/actual iterator traversal. Existing
  GEO-R020 fixture changes ALINETO z1 to z2 after MOVETO z-1 to keep its intended
  nonzero segment; exact profile-count assertions retained under new semantics.
- Independent knots_review approved spec and conformance. Focused suites pass4
  tests, including all ten exact preset tuples/counts/full-geometry hashes and
  seek1->0. Native Chrome158 NVIDIA/Pascal fallback=false passes selector, seven
  controls, preset switching, direct URL; corrected /tmp/knots-native.png visually
  inspected (looping tubular rosette with open center). Wrapper build passes.
- Evidence: /tmp/knots-tests.log, /tmp/knots-browser.log,
  /tmp/knots-web-build.log; final core check /tmp/knots-check.log.
- Next action: select knots.mdg and choose Parameter preset; no open questions.
  Self-intersections/open seam are intentional; no watertightness or exact legacy
  image equivalence claimed. Duration does not progressively draw the model.
- Repo state: substantial prior uncommitted/untracked work remains. No commit or
  push; wrapper is outside core git root. No legacy/control-plane edits. Do not
  bulk-stage pre-existing changes. Earlier handovers follow.

### Latest continuation — two rail profiles (2026-11-30)

- Added case-insensitive RAILWARP(lower,upper) {body} and UVRECT(x0,y0,x1,y1),
  exact rule shadowing, AST/IR metadata, lowering and adversarial IR validation.
- Added src/geometry/rail-warp.ts and same-pass isolated profile collectors.
  Rails are open XY VERTEX sequences with strictly increasing existing u markers
  from0 to1. Collect lower/upper/body in order with shared pass RNG/limits and DFS
  helpers even in BFS. UVRECT precedes source emission; maps XY to u,v without
  changing stored attributes. Parent transforms/attributes apply once afterward.
- Mapping interpolates rails by u and source edges at rail knots/global k/128.
  Preserves holes, interpolates attributes, regenerates outward normals (including
  negative parent scale). Rejects folded/singular/nonplanar/intersecting output,
  nested warps, CAP inside, missing bounds and u outside0..1. v may extrapolate.
  Output uses existing compound profiles/caps/CPU seek; no renderer changes.
- Added webapp two-rail-text.mdg sample, opt-in Bold loading/selector/direct URL,
  README and spec/API cross-references. Native screenshot visually inspected.
- Evidence: full npm run check /tmp/rail-check.log passes844 tests/16optional
  skips and all builds. Focused final suite /tmp/rail-tests.log passes10 tagged
  tests including one added seeded/attribute regression after full run. Native
  /tmp/rail-browser.log Chrome158 NVIDIA/Pascal fallback=false passes selector/URL;
  screenshot /tmp/two-rail-text-native.png. Wrapper build /tmp/rail-web-build.log.
  Final spec lint/traceability pass362 requirements/356 covered (6old Draft gaps).
- Next action: select two-rail-text.mdg; edit UVRECT and guide radii/points.
  No open questions for planar delivery.3D rails, adaptive curvature tolerance,
  automatic text metrics and explicit use of source u/v coordinates are future work.
- Repo state: extensive prior modified/untracked work remains; wrapper outside core
  git root. No commit made because existing tracked files contain unrelated prior
  changes; do not bulk-stage them. No pushes or legacy/control-plane edits.

### Latest continuation — circular text cutout (2026-11-30)

- Added webapp/public/samples/text-cutout-circle.mdg and sample selector entry;
  explicit selection/direct URL automatically loads Open Sans Bold with existing
  stale-source/font protections. README documents construction and constraints.
- MODEL cuts through a capped teal plaque. A clockwise128-point circle cancels
  positive glyph outlines under nonzero fill; O/D counters remain solid islands.
  Negative glyph scale with rz180 preserves readable XY placement and reverses
  rotation-based glyph normals toward cavities. Geometry uses existing semantics;
  touching/intersecting contours remain unsupported. No Boolean engine added.
- SPEC0310 RND-R087 amended/approved before implementation under ADR0009 and
  verified. New tagged CPU witness checks cap area, signed volume (including cavity
  walls), finite/exterior normals and deterministic seek. Full npm run check:
  835 passed,16 optional skips; wrapper strict typecheck/build passes. Native
  Chrome158 NVIDIA/Pascal fallback=false passes selector and fresh-context direct
  URL. Screenshot /tmp/text-cutout-circle-native.png visually inspected.
- Evidence: /tmp/circle-cutout-check.log, /tmp/circle-cutout-web-build.log and
  /tmp/circle-cutout-browser.log. Spec test map and traceability include new test.
- Next action: select text-cutout-circle.mdg and orbit to see through openings.
  No open questions for sample. General polygon subtraction and recessed engraving
  remain future features. Font changes/longer text must keep contours disjoint and
  strictly inside circle; text placement is authored for bundled Bold.
- Repo state: core has extensive pre-existing modified/untracked work; wrapper
  is outside its git root. No commits/pushes or legacy edits in this task. Retained
  prior work; do not stage unrelated changes. Existing mandala handovers follow.

### Latest continuation — stochastic canopy studies (2026-11-29)

- Owner requested more complex stochastic procedural branching. Added complete
  10-wild-canopy.mdg (ten roots) and11-feral-rosette.mdg (sixteen; recommended),
  with1024-square native raster PNGs in webapp/public/samples/mandala.
- Weighted seeded choices vary growth length/turn/lift, twigs, terminal topology,
  curl geometry and palette. Three branching levels plus offset inner seedlings;
  exactly ONE VERTEX statement per scene, rotated into the round tube profile.
  No coordinate tables/new engine or DSL features. Continuations live inside each
  selected growth rule so forks inherit grown endpoints (helper frame restoration
  was caught visually and corrected before final captures).
- Native Chrome158 NVIDIA/Pascal fallbackfalse; visually inspected both final
  captures. Seek0 repeats exact STL bytes. Triangles10=174368;11=281576. Source/PNG
  hashes and current preview source copies pass. check-stochastic.ts independently
  verifies seed0 repeat and different command geometry for seeds1and7 on BOTH
  scenes (/tmp/mandala-stochastic-seeds.log). Webapp geometry seed remains0; no
  seed UI added. README explains variations, weights, seed scope and reproduction.
- Webapp strict typecheck/build passes (/tmp/mandala-stochastic-build.log); extended
  native selector smoke /tmp/mandala-stochastic-ui.log covers new entries. Existing
  core source unchanged; earlier full-check evidence below. No legacy edits,
  commits or pushes. Existing unrelated changes retained. Next owner action:
  select mandala/11-feral-rosette.mdg and orbit, compare10for sparser layout.

### Previous continuation — procedural branching mandalas (2026-11-29)

- Owner corrected direction: avoid hardcoded vertex tables; generate geometry by
  rules, rotations and nesting, with center-rooted branching. Complete artwork:
  webapp/public/samples/mandala/08-rooted-spirals.mdg and09-branching-arabesque.mdg
  with scene-only1024-square PNGs. Prefer09 (65lines). Both contain exactly ONE
  VERTEX statement, rotated into round profiles; all branches use repeated LINETO
  with turns/taper. No baked trajectory coordinates or new engine/spec/API feature.
-08 retains same-handed darker scrolls;09 uses mirrored scrolls, paired branches,
  eight radial roots and an offset inner seedling ring, subtle3Dbranch turns.
  Source rule tree root/bough/branch/bud/scroll documents the construction. These
  are overlapping capped tubes, not welded branching joints. Samples registered
  in webapp selector; README explains editable angles, thickness, shrink factors.
- Native Chrome158 NVIDIA/Pascal captures fallbackfalse, visual review of both
  images and adjusted09 lighting completed. Exact STL bytes repeat after seek0;
  triangles08=135648,09=132352. Source/PNG SHA hashes and current built preview
  source copies verified. Webapp strict typecheck/build passes, log
  /tmp/mandala-branching-build.log. Extended sample smoke log
  /tmp/mandala-branching-ui.log. Core source unchanged; previous full check below.
- No commit/push/legacy edits. Existing unrelated changes retained. Next owner
  action: select mandala/09-branching-arabesque.mdg and orbit/view source.

### Previous continuation — curved mandalas (2026-11-29)

- Owner requested a second, smoother/curvier artistic series. Added complete
  06-silken-orbits.mdg and 07-moonwater-lotus.mdg with 1024-square PNG captures
  under webapp/public/samples/mandala. Recommended Moonwater Lotus: curved lens
  petals, scalloped loops and raised center; Orbits emphasizes open oval loops.
- Existing nested motif rules and angular track products only; no engine/spec/API
  change. DSL uniform scaling necessitates locally sampled oval/lens contours.
  Circular arcs have 32 steps per arc, ovals 96. Removed duplicate arc endpoints
  after cap validator correctly rejected them. Deterministic STL after seek passes
  for both captures; native Chrome158 NVIDIA/Pascal, fallback=false. Visually
  inspected both PNGs. README and hash manifest updated; samples listed in app.
- Webapp build passes (/tmp/mandala-curved-build.log); extended sample-selector
  smoke covers both curved studies (/tmp/mandala-curved-ui.log). Prior core full
  check evidence below; not rerun for this sample-only continuation. No commits,
  publication or legacy edits. Existing unrelated working-tree changes retained.

### Current work — mandala art studies (2026-11-29)

- Original source inspired by owner mandala.webp's radial/angular organization,
  not a replica or imported mesh. Eight complete .mdg programs and scene-only PNGs
  in webapp/public/samples/mandala, with README, source/image hash manifest and
  reproducible render/check utilities. Existing approved DSL only, no engine change.
- 01-angular-seed: spare8/12-fold study;02-counterpoint adds12jade petals over
  24plum blades/48teeth;03-astral-filigree denser/bright intermediate. Preferred
  raster04-astral-relief adds scoped colors, raised petals tilted6degrees and dark
  backing. Final material trace05 has gold/enamel-like palettes, corrected finite
  fill light, front and angled views. Trace04 is retained as a rejected light study
  (visible emitter) to show iteration. No source reference image redistributed.
- Track products use rule PETALS * TWELVE and nested motifs/contours/CAP.12main
  sectors,24offset counter-rotating blades,48rim scales,96beads,8fold heart. Includes
  half-sector7.5degree offsets, opposing±42degree scales and angular six-point leaves.
  Final geometry132748triangles (many BALL fallback triangles),6,637,484byte STL.
  Capped individual overlapping solids, not a boolean-unioned print-ready promise.
- First4native raster captures1024square. Trace04 original1024/128samples without
  direct-shadow flag; final trace05 previews512/32samples,5interactions,seed0,
  shadows, ordinary stochastic transport, photon/maps/targets off. Actual native
  Chrome158 NVIDIA/Pascal, fallbackfalse. All8programs compile and exact STL bytes
  repeat after seek0. Eight source/PNG hashes checked. Reviewed the rendered images
  visually; final image removes the initial clipped softbox. Captures remain local.
- Webapp catalog includes4raster studies plus materialtrace05. Trace auto-selection
  now checks basename, preserving top-level behavior and enabling nested scenes.
  Build /tmp/mandala-web-build.log passes; native smoke /tmp/mandala-ui-final.log
  passes raster deep link, nested material auto backend switch and8sample convergence.
  Renderer logs /tmp/mandala-render1.log, -raster-final.log, -final-path.log.
- Core npm run check passes834tests/16optional skips (/tmp/mandala-core-check.log).
  No new requirements/API/DSL/runtime feature or dependencies. Rendering utilities
  and provenance describe current working-tree engine source, not a published build.
- Owner next: choose mandala/04-astral-relief.mdg for quick orbiting, or
  mandala/trace-05-astral-relief.mdg for materials. README explains angle/color handles.
  Existing unrelated edits retained; no broad commit, push, legacy or engine source
  edit. Samples/wrapper lie outside nested core Git; no new repository initialized.

### Previous work — native H/L tints and shared shaders (2026-11-29)

- SPEC0320 reviewed/approved under ADR0009 before source changes, now Verified;
  plans/0320-native-color-tints.md. Owner confirmed H hue turns (H1 full cycle)
  and L signed toward black/white (-1black,0identity,1white). u/v no longer tint;
  neutral H/L preserves clamped RGB. All3native renderers evaluate linear-working
  HSL after interpolation. Explicit material baseColor/emission unchanged.
  No DSL/API/IR/GeometryBuffers shape or custom shader ABI change.
- Shared CPU/GLSL/WGSL color-tints.ts uses stable delta+2*min(low,1-high) saturation,
  bounded denominator and stable chroma for dark/bright float precision. Whole-turn
  zero-L identity skips HSL work. Tracer binding7 has an owned H/L tail with144byte
  physical min padding, no new binding/triangle stride/normal flag changes. Native
  BALL weights, barycentric tinting and tinted centroid BVH summaries are covered.
- Wrapper uses native shaders/unmodified geometry. Old shader modules are deprecated
  forwarding aliases; CPU hue adapter and H>0.5 shading switch removed. Existing
  tracer lighting adapter retained, no studio/global-light DSL redesign. Self-lit
  color-tints.mdg demonstrates RGB hue turns and signed lightness. Old scene
  appearances intentionally change; u values remain generic, no broad migration.
- MODELER_TINT_BROWSER=1 npm run check passes836tests/14optional skips, including
  both actual native GPU/wrapper witnesses: /tmp/native-tints-verified-check.log.
  Numeric vectors, nonuniform interpolation, nearblack/white, analytic BALL,
  material bypass, accepted capture snapshots and weight-only map/photon rebuilds
  pass. Unchanged positions reuse the same packScene BVH object.
- Broad native wrapper coverage validated across split runs: original sweep passed
  most cases; ambiguous model/font file-button locator corrected without reducing
  its focus assertion (/tmp/native-tints-focus-regression.log). Dense BVH tendrils
  timeout prompted identity/cache-allocation optimization; original timeout then
  passes (/tmp/native-tints-fast-browser.log, wall18.8s/prep2.37s). Combined long
  commands exited without complete results; no claim of a single green sweep.
  Fresh-browser stress runs all pass: -spheres64.log, -photon64.log,
  -photon-metallic.log, -photon-green.log under /tmp/native-tints prefix. GUI batch
  passes5/5: /tmp/native-tints-gui-final.log (editor/glossiness/font/local/bundled/
  canvas sizing). All32browser case behaviors covered across those runs and the
  core native tint witness. Final bundle /tmp/native-tints-web-final-build.log.
- Actual native Chrome158 NVIDIA/Pascal, fallbackfalse. Screenshots inspected:
  /tmp/native-hl-final-webgl2.png and -pathtracer.png; new sample uses front point
  lights so tint semantics are clear. Texture custom-shader spike CPU/build/native
  regression passes (/tmp/native-tints-texture-browser.log); its explicit optional
  texture palette remains isolated from native u/v semantics.
- Docs native guide and four raster tutorial reference images refreshed; final
  explicit-material path-traced reference PNG byte-identical. Final docs checks
  pass8tests/10DOCrequirements,19HTML/971links/57canonical entries and actual native
  static-browser suite with no missing/external requests/page errors. Logs:
  /tmp/native-tints-docs-renders-final.log, -docs-final-check.log,
  -docs-final-browser.log. Download anchors fixed manifest/spec page-prefetch404.
  Docs-only local commit0f367b8, repo clean, no publication/push.
- Independent docs_spec_review approved spec/source/numerical/identity/algebra and
  confirmed final conformance after core/native/docs evidence. No open question or
  implementation blocker. Owner next: select color-tints.mdg and evaluate H/L;
  studio/global lighting and raster surface materials remain separate next scopes.
- Core has broad preexisting/untracked implementation work, including tracer;
  avoid broad staging or partial core commits. Wrapper outside nested core Git.
  Changes retained locally, no core history rewrite/push or legacy edit. Separate
  modeler-vscode owns a pinned older engine bundle and was not rebuilt in this task.

### Previous work — canvas-sized ray tracing (2026-11-29)

- SPEC0190 additive RND088 reviewed/approved under ADR0009; plan
  plans/0190-canvas-resolution.md. Wrapper-only options Canvas1x and Canvasnative
  alongside fixed sizes,384default retained. Pure previewPixels helper and tagged
  CPU/native witnesses. No engine API/DSL changes.
- Accepted backing dimensions shown next to selector; PNG reads accepted canvas
  width, including rejected resize recovery. Square framing retained. Auto path
  tracing resize uses trailing200ms debounce; explicit selection/backend switching
  cancels pending work. Equal dimensions skip renderer resize and accumulation reset.
- DPR observation re-arms resolution media queries and supplements with250ms
  value check (actual Chrome158 transition updated DPR/media matches without
  effective callback). Detection feeds same debounce; teardown removes listeners,
  interval, timeout and RAF. Raster RAF/export behavior retained.
- Full corecheck830pass/14optional skips: /tmp/canvas-resolution-core.log.
  Final wrapper build /tmp/canvas-resolution-build-final.log; native verification
  /tmp/canvas-resolution-native-complete.log passes1/1 actual Chrome158 NVIDIA/
  Pascal, fallbackfalse. Covers1x/native at DPR2/1, DPR-only resize, actual container
  debounce, unchanged revision, PNG accepted dimensions, rejected size/export and
  switching shared-support BALL scene between raster/tracer. Source/fallback
  conformance review by docs_spec_review approved. Screenshot
  /tmp/canvas-sized-ray-tracing.png inspected. First DPR callback failure motivated
  fallback; tests wait for progress polling after resize and use shared-support
  scene for raster switching, respecting explicit-material admission.
- Next owner action: ray-tracing Resolution selector → Canvas1x/native. Native
  density may greatly increase samples/pixels/memory. Fixed384 remains default.
  No broad staging/commit or push; wrapper lies outside nested core Git repository,
  existing unrelated work retained, legacy unchanged.

### Previous work — bundled Open Sans and extruded text (2026-11-29)

- SPEC0310 additive RND087/RND086 amendment reviewed/approved under ADR0009;
  plan0310-bundled-fonts.md. Four original static TTFs in
  webapp/public/fonts/open-sans: Regular, Italic, Bold, Condensed Regular.
  Original OFL1.1 and attribution retained; verified byte-identical to downloaded
  /mnt/c/Users/matti/Downloads/Open_Sans/static assets and parent OFL.txt.
- Wrapper Bundled font selector binds local-font, lazy same-origin loading only
  on explicit selection; ordinary startup still loads no font. Existing Open font
  remains available and clears selector on successful local binding. Failed loads
  keep accepted font. Generation guards cover newer font/source selection and
  page disposal, including delayed sample-source request before auto font load.
- New extruded-text.mdg renders capped "Open Sans" text with .4depth and explicit
  lights, automatically binding Bold on selection or direct sample URL. Font
  selector changes style on current document. No engine/GLYPHS API changes.
- Core fullcheck829pass/13optional skips (/tmp/bundled-fonts-core-check.log).
  New tagged CPU test loads all four real assets, checks license, distinct finite
  geometry, extrusion and deterministic seek. Final sample CPU pass:
  /tmp/bundled-fonts-cpu-verified.log. Wrapper build:
  /tmp/bundled-fonts-web-verified.log. Native evidence:
  /tmp/bundled-fonts-native-verified.log; final deterministic request-gated run
  /tmp/bundled-fonts-native-gated.log passes2/2 (no short-status timing dependency).
  Independent docs_spec_review approved conformance after fixing stale intent.
- Owner next: run webapp, choose extruded-text.mdg and switch bundled styles.
  Assets are modeling inputs, not UI fonts; no shaping/variable-axis changes.
  Existing unrelated core edits retained; no broad staging/commit, push or legacy
  edit. Wrapper is outside nested core Git repository.

### Previous work — texture mapping spike (2026-11-29)

- spikes/texture-mapping contains independently reviewed/approved then Verified
  spike-local SPEC/PLAN, real WebGL2 custom-shader adapter and standalone UI.
  No production source/API/DSL changes. Run npm run dev there: localhost:5177.
- Local PNG/JPEG (16MiB encoded,4096px/16M decoded), original 2x2 reference,
  quad and swept-profile models use actual engine u/v weights. Texture default
  disables hue; optional hue combines both; texture-off matches unmodified raster
  pixels exactly. Repeat/clamp, nearest/linear, scale/offset, orbit and scene PNG.
- Per-fragment sampling, sRGB decode/linear lighting/encode, explicit image row
  flip. Latest async selection wins; invalid load retains accepted image. CPU byte
  ownership, replacement cleanup, context restore and disposal covered.
- Four CPU tests, actual Chrome158 NVIDIA/Pascal pixel/file/PNG/context-loss/mobile
  suite pass. Core fullcheck828pass/12optional skips; spike build/lint pass.
  Independent docs_spec_review conformance approved. Evidence /tmp/texture-unit-final.log,
  /tmp/texture-browser-final.log, /tmp/texture-core-check.log. Reference PNG and
  results.json included; screenshots /tmp/texture-mapping-spike.png inspected.
- Next: owner evaluates spike, then approve production resource/material design
  and implement renderer-specific support. One scene-wide texture, no mipmaps/
  alpha/generated mapping yet. BALL needs spherical UVs. WebGPU/path-tracer/BVH/
  photon texture behavior remains future work, not claimed by this spike.
  Adapter draws twice using public backend interface; no performance claims.
  Existing unrelated core work preserved; no push/publication or legacy edits.

### Previous work — documentation site and tutorials (2026-11-29)

- New /projects/modeler.js/modeler-docs static Fumadocs/Next application; its own
  SPEC-DOC-0001 Verified, DOC-R001..010 exact coverage. Guides, quickstart, API
  overview, local search and 38-spec/18-ADR catalogue with exact source downloads.
- Five orbital-badge chapters: shape, swept profile, local font, animation and
  render/export. Complete downloadable mdg sources, original synthetic B/Q/space
  font and actual-engine reference PNGs with source/font/image/engine hashes.
  Final WebGPU path tracer image: 768x768,256samples,4interactions,t=.3,seed0,
  photon off; native Chrome158 NVIDIA/Pascal capture ~9.56s. Builds need no GPU.
- Eight docs tests and all10requirements pass; types/lint/static export pass:
  19HTMLpages,967local links/assets,56exact catalogue source snapshots. Actual
  static-only browser passes desktop/mobile, themes, keyboard/search and all five
  tutorial navigation/image/source/font downloads; no errors/missing/external
  requests. Independent docs_spec_review approved spec/amendment/conformance.
  Evidence /tmp/modeler-docs-check-download-fix.log, -browser-final2.log,
  -tutorial-render-final.log. Core fullcheck828pass/12optional skips:
  /tmp/modeler-docs-engine-check.log.
- Next owner action: npm run dev in modeler-docs, open localhost:3000/docs/tutorials/,
  assess content and teaching pace. README/HANDOVER there document setup/settings.
  No live GPU embeds, full generated API docs, deployment, remote or push. Local
  initial docs commit only. Engine README documentation pointer and stale renderer
  scope corrected; no runtime/API or legacy edits. Existing core changes retained.

### Previous work — separate VS Code extension (2026-11-29)

- New repository /projects/modeler.js/modeler-vscode (main), own Approved then
  Verified SPEC-VSC-0001 and VSC requirement area/traceability. No engine source/API
  change. Native .mdg editing, coded diagnostics, outline/definitions/completion,
  worker-isolated side preview (WebGL2 +explicit WebGPU raster), animation, params,
  fonts, STL/scene PNG. See its README/HANDOVER for usage/limits/evidence.
- Bundles a pinned engine npm tarball from the current verified working tree;
  sourceHEADalone does not identify prior uncommitted features. All runtime code
  bundles into a standalone local modeler-vscode-0.1.0.vsix (~127KB),20entries.
  No source checkout, npm, external CLI, Chrome or server needed after install.
-15tagged extension unit/worker tests pass;10/10requirements covered. Independent
  spec/conformance review approved after fixing renderer readiness, async stale
  capture and font/current-source races. Node/browser workers bound CPU work;
  trusted-workspace guards, CSP, versioned IPC and host-owned export save dialogs.
- Actual VSCode1.123 under Xvfb/SwiftShader passes activation/language/preview;
  isolated VSIX copy with no sibling source/node_modules passes too. Separate
  Chrome158 NVIDIA/Pascal suite passes both backends/export/font/controls/errors/
  deadline/restart/stale-capture tests. Logs /tmp/modeler-vscode-package-final2.log,
  -packaged-host-final.log, -browser-final.log. Core fullcheck828/12optional skips
  remains green (/tmp/modeler-vscode-engine-check.log). Screenshots inspected.
- Owner next: install/evaluate the VSIX. Ray tracing and relative module resolution
  explicitly deferred in this first release; font bindings are session-only.
  VSCode selects its own GPU adapter. New repo has initial local commit; no remote,
  push or publication. Core/legacy/Mantra source unchanged; unrelated work retained.

### Previous work — local font resources and GLYPHS (2026-11-29)

- Owner approval recorded in SPEC0300. SPEC0310 independently reviewed and approved
  under ADR0009 before implementation; now Verified. Plan0310-font-resources.md.
  Added GLYPHS("resource", "text" [, tolerance]) literal syntax, default.002em,
  metadata lowering/IR validation, profile-only emission into compound contours.
  Existing syntax and exact user rules named GLYPHS remain valid. Empty glyph
  output with CAP emits zero geometry. Scoped GLYPHS/bare-vertex mixing fails;
  non-profile glyph commands are inert. XY compound boundaries remain required.
- Optional ModelerOptions/EvalOptions.fonts map accepts deterministic FontResource
  outline callbacks. Compile snapshots names for seek; direct evaluate snapshots
  at call entry. Unknown fonts/throwing callbacks/invalid output return GEO-E005.
  Positions, normals, colors and weights use current profile frame. Normals average
  outward XY edge normals after nonzero boundary classification. Maps are copied;
  hosts must not mutate bound resource methods after loading.
- Separate ./fonts entry exports loadFont(ArrayBuffer) result value. Typr0.3.7
  pinned; no parser import in core entry. Input bytes copied,16MiB max, SFNT table
  bounds checked, single-face TTF/OTF only. NFC +scalar mapping +pair kerning,
  adaptive Q/C subdivision depth12,128scalar/8192point bounds. Spaces advance;
  C0/DEL rejected. No shaping/bidi/variableaxes/colorfonts/WOFF/WOFF2/collections.
  Parsing is synchronous on host; worker/timeouts remain future work.
- Wrapper Open font binds local-font, shows filename/status, recompiles on success,
  retains prior valid binding on failure. Opt-in glyph-profile.mdg sample; no
  automatic font fetch/system enumeration/persistence/uploads. New controls live
  in source pane to preserve mobile preview size. Runtime loader chunk48.7kB
  min/15.5kB gzip, lazy loaded on picker use. Production ./fonts17.7kB gzip.
- Twelve new CPU tests pass (synthetic original CFF fixture included): grammar/
  shadowing, metadata, errors/snapshots, NFC/frames/attrs/normals, Q/C subdivision,
  input limits/copy, B two-hole cap52triangles +signedvolume.55. Independent final
  font_dsl_review conformance approved. Full npm run check828pass/12optional skips,
  type/lint/spec/trace/build pass (/tmp/font-dsl-verified-check.log). Optional native
  tagged RND086 passes (/tmp/font-dsl-browser-final.log). Final native NVIDIA3/3
  layout/editor/picker checks pass12.5s (/tmp/font-wrapper-regression-final.log).
  Wrapper build passes (/tmp/font-web-build-final2.log). Real NotoTTF/LomaCFF load
  checks pass; inspected /tmp/glyph-profile-native.png (synthetic B with two holes).
- Next: owner evaluates Open font +glyph-profile.mdg. No implementation blocker.
  Future separate scope: async isolated parsing, shaping, richer font formats and
  expression-based text. Font bindings need selecting again after reload.
  Existing unrelated changes retained; no commits/pushes or legacy edits.

### Previous work — compound contour DSL foundation (2026-11-29)

- SPEC0300 approved under ADR0009 after independent contour_spec_review; now
  Verified. Plan0300-compound-profiles.md. Added scoped CONTOUR { ... } blocks
  to profile rules, independent VERTEX/CLOSE collection and profile-wide CAP.
  Existing linerule/LINETO(NAME)/ALINETO(NAME) and bare single-loop rules retain
  their old behavior. Existing exact custom rule names CONTOUR remain usable,
  including forward references. Contour bodies are inert outside profile passes.
- Optional LineProfile.contours stores points/closed per contour (legacy points
  empty, closed=false). Validation and geometry reject malformed/mixed inputs.
  Blocks isolate frame and PUSH/POP state, complete helpers DFS even in BFS,
  preserve pass RNG and limits. Closed XY loops use nonzero winding; internal
  non-boundaries emit no walls. Earcut3.0.2 supplies compound caps with holes and
  islands; old profiles keep old triangulation. Attributes/materials/bones reuse
  existing builders. No font parser production dependency added.
- Nine tagged tests cover syntax/shadowing, BFS scopes, invalid scopes, limits,
  IR tuples, open polylines, nonzero boundaries, touching/crossing/mixed errors,
  hollow cap volume/counts, disconnected sections and additive attributes/bones.
  Independent conformance review approved. Full npm run check: 816 pass/11 optional
  skips; type/lint/spec/trace/build pass (/tmp/contour-check.log). Wrapper build
  passes (/tmp/contour-web-build.log). Native Chrome158 NVIDIA/pascal regression
  passes tendrils on both backends, 28.4s (/tmp/contour-native.log).
- Usage documented in README and test/fixtures/models/compound-hollow.mdg.
  Specs0010/0030/0100/0125/0126 link approved additive contract. IDs LANG024,
  EVAL022, IR034, GEO027/028 covered. Initial IR allocation collision corrected
  to034 in spec changelog; no behavior change. Legacy sources untouched.
- Remaining at that handover (now completed above): production font binding and
  GLYPHS. Not implemented or claimed by SPEC0300; currently font input remains
  in the spike. Next create/review an approved spec for host-bound local bytes,
  deterministic resource identity, parser/format limits, curve tolerance and
  error behavior, then integrate the same compound representation. No URLs or
  system font enumeration; complex shaping remains separate. Core whole-app
  synchronous compilation must be considered when choosing font resource API.
- Existing unrelated working-tree changes retained. No commits/pushes made;
  nested modeler-v2 git is usable, but broad preexisting edits were not staged.

### Previous work — compound line-profile spike

- Extended spikes/font-outlines/ with compound-profile.mjs and profile/sweep UI.
  Local glyphs or authored hollow square/two islands/legacy diamond can use
  straight, twist, taper or bend frames; original extrusion remains available.
  No production source, API, DSL or dependencies changed. Run npm run dev in the
  spike package for localhost:5176. Downloaded fonts stay local.
- Reuses production buildGeometry for contour walls and vertex attributes;
  compound caps use the spike's nonzero contour classification and Earcut.
  Preserves holes/disconnected components, endpoint caps, colors/weights,
  materials and bones. Single-contour adapter delegates the complete legacy
  profile to production and matches all buffers exactly. Generic cap triangle
  ordering can differ. Fixed planar XY contours, positive uniform scales and
  2..64 frames only; no bevels, topology changes, closed paths or global collision
  solving. Production profiles remain single-contour.
- Four compound CPU tests plus eight original font tests pass. O/B/i pass all
  four sweep modes with independent closure/winding/volume checks; legacy buffer
  equivalence and compound attributes pass. Native Chrome/NVIDIA checks pass
  authored sources, 12 glyph/mode combinations, GPU hole pixels and JSON export;
  original font browser regression passes too. No uploads. Independent
  compound_review conformance approved; inspected /tmp/compound-profile-spike.png.
- Full npm run check passes: 807 tests, 11 optional skips, with type/lint/specs/
  traceability/build. Evidence: /tmp/compound-final-check.log,
  /tmp/compound-all-tests.log, /tmp/compound-browser-final.log and
  /tmp/compound-font-regression.log. Results/limits in spike README and
  compound-results.json. Broad geometry-builder import grows shared worker to
  48.0kB minified/16.9kB gzip; parser chunks unchanged. Production promotion should
  extract shared profile/cap primitives and first approve a compound-profile spec.
- Next: owner evaluates compound profiles and glyph sweeps. No implementation
  blocker within spike scope. OS font fixtures are not bundled. Existing unrelated
  working-tree changes retained; no commits or pushes made for this extension.

### Previous work — local font outlines spike

- Added spikes/font-outlines/, separate pinned npm package/lock: Typr0.3.7,
  opentype.js1.3.4, Earcut3.0.2. No production dependency/API/spec/DSL/webapp change.
  npm install +npm run dev there serves localhost5176. Local file picker reads
  TTF/OTF/WOFF bytes; no upload or installed-font enumeration. Typr only TTF/OTF;
  WOFF uses opentype; WOFF2/collections explicitly reject. Font/parser/geometry
  work in disposable15s worker,16MiB file,128scalar/100kpoint/200ktriangle caps.
- Adaptive quadratic/cubic flattening, nonzero nested contour classification,
  Earcut caps +closed outward extrusion. Reject touching/overlapping/self-crossing
  contours instead of guessing fills.2Doutline +WebGPU flat/extruded mesh/rotation,
  tolerance/depth/text/parser controls, scenePNG and rawtriangleJSON exports.
  NFC scalar mapping +pairkerning only; shaping/bidi/variableaxes/colorfonts/bevels
  remain outside spike. PNG redraws before export to survive idle presentation.
- Eight CPU cases pass, including actual OS NotoSansMonoTTF/LomaCFF and generated
  WOFF, hole/island areas, curve convergence, closure/winding, intersections and
  malformed formats. Native NVIDIA browsercheck passes both parsers/fonts, rendered
  O-hole pixels, extrusion, idle-PNG pixels, JSON, empty/error/recovery and zero
  network writes. Independent font_spike_review conformance approved. Inspected
  /tmp/font-outlines-spike.png. Build/source lint and full rootcheck807/11optional
  skips pass (/tmp/font-final-check.log); native /tmp/font-verified-browser.log.
- Results in spikes/font-outlines/results.json/README: Typr46.2kB min/14.45kB gzip,
  opentype173.5kB/50.27kB gzip, sharedworker/Earcut~5.4kB gzip, UI/GPU~3.2kB gzip.
  Fonts extra. Both yield2944triangles/9holes for12scalar Noto sample; Loma2428.
  Parse5.5..22.7ms, mesh14..24.3ms exploratory CPU wall, not benchmark guarantee.
- Next: owner evaluates local fonts. Typr is smaller for tested TTF/OTF; production
  promotion requires approved spec, portablefixtures, broaderfontcoverage and
  shaping/overlap/WOFF2 decisions. Test fixtures use existing OS paths, not bundled
  fonts. Existing unrelated working-tree changes retained; no commits/pushes here.

### Previous work — GGX glossiness (2026-11-29)

- SPEC0290/RND082..085 approved under ADR0009 after independent gloss_review,
  now Verified. Plan0290-glossiness.md. Existing0..1 material glossiness is honored:
  exact1 ideal branch, lower uses isotropic GGX with alpha=max(.001,(1-g)^2),
  NDF normal sampling, Schlick(V.H), correlated SmithG2 and PDF-correct throughput.
  Rough-q nonzero support includes F0zero dielectric reflection. Pure rough metals
  receive direct LIGHT specular NEE; non-delta immediate emitter exclusion avoids
  double counting. Rejected directions return zero without retry/clamp.
-3vec4 GPU material packing carries glossiness. Photon/targeted caches and terminal
  explicit-material normal maps require gloss1; rough chains disable broad ideal
  suppression. Rough surfaces retain ordinary scattering. Default material.5
  unchanged (now rough); existing intended ideal samples/fixtures explicitly1.
  New trace-glossiness.mdg gold comparison; green tendrils has glossiness parameter
  default1 plus metallicity. Existing raster/transmission behavior unchanged.
- Independent raw GPU direction/PDF/throughput/D/G/F0zero/rejection and image tests
  pass. All7native GPU suites pass153.8s,3focused wrapper cases pass plus final
  comparison/tendrils control rerun23.4s. Full npm run check807passed/11optional
  skips, specs/trace/type/lint/build pass; wrapper builds pass. All trace sample
  syntax validated. /tmp/gloss-verified-check.log, -all-gpu-final.log, -gpu-final.log,
  -web.log/-web-final.log. Inspected /tmp/glossiness-comparison.png and glossy green
  capture. Rough images remain noisy at16samples. Independent conformance approved.
- Next: owner evaluates glossiness/sample quality. No open implementation blocker.
  Future refinements: VNDF sampling, MIS, multiscattering energy compensation.
  Current view-Fresnel diffuse mixture approximation is documented; transmission
  remains opaque. No legacy edits. .git empty/read-only; no commit possible.

### Previous work — CodeMirror source editor

- SPEC0280/RND079..081 independently reviewed/self-approved under ADR0009 before
  code; now Verified. Plan0280-codemirror-editor.md. Added wrapper-only CodeMirror
  packages/lockfile, source-editor.ts adapter and dsl-tokens.ts streaming tokenizer.
  Div host/read-only value getter exposes full source for automation; CodeMirror
  document is authoritative. No hidden textarea or library/editor API dependency.
- Line numbers, dark syntax colors, comments/both quote types/parameters/numbers,
  two-space brace indentation, history, brackets and search/replace. Tab navigates
  focus; Ctrl/MetaEnter compiles in capture phase without CodeMirror inserting a
  newline. Programmatic file/sample loads reset history/selection/scroll; loading
  disables editing. pagehide retains editor for BFcache restoration.
- Migrated wrapper browser interactions to actual contenteditable; full27native
  NVIDIA UI cases pass, no skips228.4s (/tmp/cm-browser.log), including all previous
  scenes/exports/animation/layout and editor tools. Tagged editor integration also
  passes with strict unchanged-source compile witness (-integration-final.log).
  Full check805passed/10optional skips (-final-check.log), type/lint/specs/trace/build
  pass. Wrapper build passes; new source lint passes; dark theme screenshot inspected
  /tmp/codemirror-editor.png. Independent editor_review conformance approved.
- Next: owner may evaluate inline diagnostic markers/DSL completions separately;
  both deferred. Existing compiler diagnostics panel stays. No open blocker.
  Wrapper JS now~208KB gzip versus~78KB before editor (build-size tradeoff).
  Legacy untouched; .git remains empty/read-only, no commit possible.

### Previous work — green tendrils and planar mirrors

- Added webapp/public/samples/trace-tendrils-mirrors.mdg, selector and README.
  Green/gold procedural branches at preview density, diffuse floor/wall, finite
  floor/rear mirrors (4triangles), spike studio LIGHT[-3,7,-4]/[60,56,50]/radius.5,
  static authored camera. Branch metallicity parameter0..1/default0 retains palette
  and geometry. Fixed normalization/seeded shape/camera differ from spike exactly;
  this is documented. Existing original/metallic samples and quality defaults intact.
- SPEC0260 RND070/073 amendment independently reviewed/approved under ADR0009
  before implementation; plan0260-tendrils-mirrors-sample.md. CPU tagged witness
  verifies materials/palette/geometry at0/.5/1, bounds/light/determinism. Native
  NVIDIA wrapper passes normal maps/eight interactions/photons with1763deposits,
  4targets atdefault; PNG/orbit/reset and metallicity1/>1000targets work.
  Inspected scene-only /tmp/spike-green-tendrils-photons.png.8sample noise remains.
- Full npm run check804passed/9optional skips, all new IDs existing/covered;
  wrapper build and focused native case pass28.5s/no skips. Independent source
  conformance approved. Evidence /tmp/green-check.log and-green-tendrils-browser.log.
- Next: owner evaluates the new scene and metallicity; no open blocker. No legacy
  edits or engine changes. .git empty/read-only; no commit possible.

### Previous work — native NVIDIA browser default (2026-11-29)

- Implemented SPEC0270/RND-R074..078 after independent spec review and ADR0009
  approval; plan plans/0270-native-browser-harness.md. Shared scripts/browser-session
  (.mjs/.d.mts) and native-chrome-launch.ps1 replace software launch duplication.
- Default MODELER_BROWSER=native requires Windows Chrome/WSL PowerShell interop,
  launches isolated headless Chrome with --force-high-performance-gpu, creates a
  real default-adapter device and verifies nvidia/fallback=false. Logs browser
  version and GPU identity. MODELER_BROWSER=swiftshader explicitly retains the
  old software flags/CHROME_PATH. Native absence or wrong GPU fails, never silently
  falls back. WINDOWS_CHROME_PATH and MODELER_POWERSHELL_PATH are documented.
- Migrated webapp UI/export tests, sphere assessment, shared pathtracer spike
  harness (and six production GPU suites), four library CLI browser fixtures.
  Owned Windows download directory + GUID resolver preserve real STL/PNG byte
  assertions. Keep Browser CDP download-override sessions alive until teardown:
  detaching immediately cancels Windows downloads. Windows classic scrollbar
  occupancy is included in layout viewport equality; overflow still fails.
- Ownership: predetermined UUID profile enables premetadata failure cleanup;
  exact Windows TEMP-parent/leaf guards, only owned process trees, bounded launch/
  connect/probe/close, idempotent close and primary+cleanup error aggregation.
  taskkill tolerates exited-child races; failed profile removal still errors.
  Live injected probe failure propagated and removed its actual profile; explicit
  software export smoke passes. Ten requirement-tagged harness unit tests pass.
- Two early GPU runs hit intermittent instance-loss/no-adapter failures in
  different suites, each of which passed separately. Final launcher retains a
  verified device/page through browser teardown as a precaution against an idle
  lifetime gap. Root cause remains a hypothesis; failures are never retried or
  hidden. All six unchanged GPU suites subsequently pass in one run (91.2s,
  /tmp/native-default-gpu-retained.log), including caustics and normal maps.
- Objective complete; SPEC0270 is Verified. Independent source conformance and
  lifetime-amendment reviews found no blockers. Final npm run check passes803
  tests/9 existing optional skips, type/lint/specs/trace/build; all five new IDs
  covered with no orphan tags (/tmp/native-default-complete-check.log).
  Full native UI/export suite passes25/25, no skips,227.1s
  (/tmp/native-default-webapp-final.log); six GPU suites pass91.2s
  (/tmp/native-default-gpu-retained.log). Four native CLI checks pass
  (/tmp/native-default-cli.log and-cli-recheck.log), wrapper build and7adapter
  tests pass; explicit software STL/PNG smoke passes (-software.log).
- Next: use the shared default harness for normal rendering work. Keep explicit
  software mode for portable reference coverage. No open implementation blocker;
  monitor native driver availability if the earlier lifetime error recurs.
- Renderer/public API and app renderer controls are unchanged. No legacy edits.
  .git remains empty/read-only, so no local commit is possible.

### Previous work — native Chrome feasibility evaluation (2026-11-29)

- Objective complete: isolated spike under spikes/native-chrome-evaluation/;
  production harness/defaults untouched. README/report +results.json record methods,
  comparison, compatibility work and limitations. No new requirements/sourceAPI.
- WSL PowerShell interop and Playwright1.60 CDP localhost connection work. Chrome158
  default selects IntelUHD630 even with high-performance requestAdapter hint.
  --force-high-performance-gpu selects native NVIDIA1050TiMax-Q/pascal (fallbackfalse),
  confirmed again on the actual production GPUDevice. No SwiftShader native flags,
  no OS/personal-profile changes. Isolated headless browser profiles all cleaned.
- Representative production renders:96² shadows16samples,64spheres+maps/photons16,
  metallic tendrils+maps/photons8, eight interactions and16384photons/.2/depth4.
  All nonempty, exact repeat captures within each backend AND across fresh browser
  runs; camera/resize retain photon cache. Native webapp128/8 metallic scene passes:
  18052targets/1758deposits/30normal clusters/.43MiB, no page errors,3.8swall.
- Initial matched warm capture wall native/software: shadows11.5/1005.1ms;
  spheres81.4/5611.9ms; tendrils83.3/5347.9ms. Exploratory, versions158vs148 differ;
  later CPU-check-contended timings excluded. No universal speed/FPS claim.
- Native physical probes pass: point/rectangle flux0.0657%error,1..4chains/Fresnel/
  depth5 cutoff, actual GPU negative-cell/index vsflat, trace-loop zero-cache
  replacement/unsupported/later diffuse/camera-prefix preservation. Existing browser
  fixture clients reused. Subsequently all6 existing production GPU suites passed
  unchanged on confirmedNVIDIA via evaluation-only ESM launch-helper redirect
  (114.8s total,/tmp/native-eval-full-gpu.log), requiring owned-profile cleanup.
  Full UI/export suite was not run natively.
- Compatibility: Buffer file upload, routes, screenshots and download events work.
  Native downloads explicitly saved inside owned Windows profile; actual bytes
  verified through/mnt/c. Playwright artifact .path still points to Linux, requiring
  a GUID/basename path adapter for readFile(await download.path()) tests or Windows
  Node. Corrected Linux default-download control's reported path is readable.
- Cross-driver images close but not identical: mean RGB byte errors.018/.130/.195,
  rare maxima16/96/255. Sphere deposits2264NVIDIA/2171SwiftShader; tendrils1758/1759,
  repeatable per backend. Investigate native assertions against physical oracles;
  don't assume cross-GPU pixel hashes or weaken tests. See report for raw paths.
- npm run check passes793tests/9optional skips, type/lint/specs/trace/build
  (/tmp/native-eval-final-check.log). Report artifacts: /tmp/modeler-native-chrome-evaluation,
  -probes and-final-evaluation; cleanup JSON confirms Windows profiles removed.
- Next optional task: specify/implement a shared native CDP harness option +export
  path resolver, assert selected GPU, run full native UI/export suite before
  defaulting all local tests; the six GPU suites already pass. Keep software fallback/reference. No remaining evaluation blocker.
- .git remains empty/read-only; no local commit possible. No legacy edits.

### Previous work — metallic tendrils studio sample (2026-11-29)

- Objective complete. Added webapp/public/samples/trace-metallic-tendrils.mdg and
  selector entry. Pure silver metal tendrils, mirror floor and rear wall, tiled
  diffuse side cards/floor, two finite LIGHTs, static authored camera. Existing
  tendrils growth/profile copied unchanged; original animated green sample intact.
  Preview scale0.25/minsize0.075, measuredmetal18048/planes4/diffuse482 triangles,
  bounds[-1.4434,.0331,-1.9086]..[1.4128,3.9399,2.0249]; allstaticbone0.
- SPEC0260 sample acceptance amendment independently reviewed by
  metallic_sample_review and self-approved under ADR0009 before tests/code.
  Existing RND-R070/073 scope, no new IDs/engine behavior. Test Plan names CPU
  material/bounds witness and wrapper GPU sample case. Scene lighting adjusted
  above direct frame after image inspection; reflected light glints remain.
- Tests: missing-file CPU case failed before sample existed; final7wrapper CPU
  cases pass (/tmp/metallic-cpu.log). Required GPU case passes29.2s/no skips,
  128²/8samples/maps8/eight interactions/16384photons/radius.2/depth4, ordinary
  recovery; /tmp/metallic-browser-final.log.30normal clusters,18052targets,
  1759deposits, about0.43MiB photon cache; final bake2.15ssoftware diagnostic only.
  Inspected /tmp/metallic-tendrils-photons.png and -ordinary.png. README documents
  sample/configuration/preview density. No noise/speed/exact-spike-parity claim.
- Full npm run check passes793tests/9optional skips, build/type/lint/specs/trace
  (/tmp/metallic-check.log); wrapper build passes /tmp/metallic-build.log. Final
  independent source conformance found no blockers; execution/image evidence done.
- Next: owner evaluates sample with ordinary/targeted/photon modes and preferred
  quality. Higher density/richer studio layouts are optional future work; no open
  implementation blocker. Default quality/mode settings are retained on load.
- .git metadata remains empty/read-only: no local commit possible. No legacy edits.

### Previous work — caustic photon mapping (2026-11-29)

- SPEC0260 independently reviewed by photon_review, self-approved under ADR0009
  before implementation; RND-R069..073, now Verified after final GPU
  regressions and independent conformance signoff. PublicAPI/0190/0250 cross-references;
  requirement/task/test plan plans/0260-photon-mapping.md.
- New photon-data.ts: area-CDF posed primitive targeting, no64target truncation,
  identical CPU eligibility lookup for bake/ordinary suppression, deterministic
  bucket/cell/launch order and cone radius gather.2R cells with exact integer
  bounds; independent flat oracle. Explicit pure ideal mirrors only: nontransmissive
  metallicity1 OR reflectivity1/metallicity0. Fractional metals remain ordinary.
- New photon-shaders.ts + photons.ts: shared production intersections/Fresnel,
  point/finite multi-LIGHT area-weighted launches, private fixed48byte slots,
  <=4096 fenced threads/batch, GPU readback and CPU hash index, up to4specular
  reflections before first diffuse deposit. Main shader gathers at first diffuse
  contribution before optional normal-map termination, including mirror prefixes;
  replaces covered finite-LIGHT paths even if cache is empty, preserves unsupported,
  longer/later-diffuse/camera-only paths. Main reuses binding10, <=8storagebindings.
- Backend immutable photonMapping options/defaultoff, getPhotonMappingStats(),
  pending-progress barrier, world-key reuse for camera/size, geometry/pose/light
  invalidation. Bake jobs own geometry/frame GPU snapshots before yielding;
  captures pin old jobs. Only current job publishes; superseded unobserved work
  stops at fences. Capture-after-upload starts preparation even without render.
  Error scopes/compilation info, coded async failures, atomic publication/cleanup.
- Webapp Mirror light adds Photon mapping; controls photon budget/radius/depth,
  preparation indicator and final targets/deposits/memory/time. Targeted candidate/
  broad suppression controls disabled because these are alternative estimators.
  Existing defaults/samples retained. README/API docs explain smoothing/leakage,
  pure-mirror scope and capture/cache behavior.
- Source review fixes before final validation: sphere front-face rejection and
  actual f32CDF probabilities; bake/ordinary membership unified for tiny BALLs/
  transmissive/mixed mirrors; capture-after-upload; scratch write failure cleanup.
  Latest photon_review finds no remaining source/conformance blocker.
- Evidence: CPU7 photon cases pass (plus existing normal/target unit suites).
  Full final npm run check793tests/9optional skips, 33specs/328IDs/322covered
  (remaining6Draft), builds/type/lint/trace pass /tmp/photon-final-check.log.
  Tagged actual GPU photon case passes52.5s /tmp/photon-canonical-gpu.log;
  /tmp/photon-gpu.log has detailed oracle/probe results. Independent rectangle
  flux error0.066%, finite-emitter integral error0.354%. Actual GPU checks cover
  main consumption, deterministic capture, material/throughput/kernel/depth,
  camera/size reuse, light/pose/upload invalidation, frozen old-light capture,
  obsolete-job cancellation/disposal,1..4chains/Fresnel/depth5 rejection and
  actual trace-loop zero replacement/unsupported/later-diffuse/pure-mirror prefix.
- Final wrapper64sphere combined test passes31.1s/no skips
  (/tmp/photon-final-web-test.log),58normal clusters,64targets,2171deposits from
 16384launches, about0.39MiB photon cache. /tmp/photon-spheres-web.png inspected:
  light glints remain, smoothing/noise still visible; no firefly-free/speed claim.
  Wrapper build/six adapter tests pass /tmp/photon-{final-web-build,adapter}.log.
- Final /tmp/photon-all-gpu.log: all6 tracer GPU suites pass/no skips,273.9s
  total; baseline46.8s/materials40.9s/lights46.7s/maps49.9s/targets59.3s/photons30.3s.
  Photon case also checks actual GPU negative-cell/hash/depth/normal/plane gather
  against an independent flat oracle. photon_review final signoff: ready Verified,
  no blockers. SPEC0260 status/changelog and TRACEABILITY updated accordingly.
- Objective complete. Next: owner evaluates photon radius/budget/depth on64balls
  or authored ideal-mirror meshes. Optional future work: partial-mirror forwarding,
  view-gather caching, more hardware/quality measurements. No unresolved blocker;
  no default transport change and no unbiased/firefly-free/speed claim.
- .git is empty/read-only here: no git status/commit available. No legacy edits.

### Previous work —64 mirror-sphere sample and assessment (2026-11-29)

- SPEC0250 comparison amendment independently reviewed by sphere_scene_review,
  self-approved under ADR0009 before sample/diagnostic implementation. Existing
  RND-R066..068 scope; no new engine behavior, APIs or requirement IDs.
- Added webapp/public/samples/trace-mirror-spheres-64.mdg and sample selector entry:
  exact spike8×8 centers/radius0.22/spacing0.57/z+0.35/camera/room colors, explicit
  mirrors and finite radius0.5 LIGHT. Flat room tiled at0.5 (same bounds), because
  original4triangles shared unsupported BALL leaves and produced zero maps.
  Tiled room has58 clusters/134 occupied bins; all64 spheres are registry targets.
- New wrapper browser test covers combined maps8/interactions8/candidates8/both
  flags, positive clusters and64targets. Initial missing-sample test failed as
  expected before implementation. First render wait hit default30s during shared
  software-GPU load; the new test now allows180s completion within300s overall.
- Reproducible webapp/test/mirror-spheres-assessment.mjs reads private float
  accumulation using diagnostic COPY_SRC only; no shader/API changes. Matched
 128²/64samples/maps8/eight interactions, ordinary vs replacement vs broad
  suppression,1candidate (production default), isolated seeds0/1 and full seed0.
  Records mean,p99,p99.9,max,counts>1/10/100 and PNGs to /tmp/mirror-spheres-assessment.
  Earlier8candidate diagnostic was stopped for software cost; spec records plan
  adjustment before code, fixed candidates across targeted arms. No speed claim.
- Verification already passed: full npm run check786tests/8optional skips,
  type/lint/specs/traceability/library builds (/tmp/spheres-check.log); wrapper
  build (/tmp/spheres-build.log) and6adapter tests (/tmp/spheres-adapter.log).
- Completed9 matched captures (/tmp/spheres-assessment.log; process exit0):
  indirect seed-mean p99.9 ordinary/replacement/suppression .900805/.589106/.267659;
  mean luminance .0340566/.0340414/.0295355; worst1.10867/1.05416/.491259.
  Suppression loses11.5–15.0% indirect mean per seed; no tested indirect pixel>10.
  Fullseed0 all modes retain28pixels>10, peak23.4383; full-minus-indirect residual
  differs by at most2.73e-7 per pixel. Viewed ordinary/replacement/suppression PNGs.
  README documents methods/table/bias. sphere_scene_review independently confirmed
  all9rows and per-pixel subtraction; no blockers.
- Final standalone wrapper GPU case passes43.1s, no skips
  (/tmp/spheres-web-test.log), inspected /tmp/mirror-spheres-64-web.png. Setup
  seeds quality controls before loading to avoid redundant backend construction;
  existing generic wrapper test still covers events. Final specs32/323IDs and
  traceability pass (/tmp/spheres-{specs,trace}-final.log); no new orphan IDs.
- Objective complete. Next: owner compares the sample and judges brightness vs
  outliers; hardware/more seeds/high-sample reference or registry>64 are future
  work, not implied results. No unresolved implementation question. Modes/defaults
  unchanged; choose settings explicitly. Measured candidates1, UI validation8;
  do not describe the measurement table as eight-candidate evidence.
- Repo metadata .git is empty/read-only in this environment, so git status/commit
  unavailable. Preserve unrelated workspace content and never edit legacy.

### Previous work — reflection targets/replacement/suppression (2026-11-29)

- SPEC0250 authored/independently reviewed and approved before code under ADR0009,
  now Verified after reflection_targets_review conformance. RND-R065..068.
  PublicAPI/0190/0240 specs cross-reference independent reflectionSampling options.
  No DSL/IR/material syntax change or edit to existing bundled scenes.
- New reflection-targets.ts builds a deterministic64-target registry: explicit
  reflective t0 triangle plane groups and static native BALLs. Coplanar membership
  uses per-primitive lookup (not broad ID ranges); rank sum(area*maxF0), then first
  primitive. Canonical normal ties x/y/z; posed coordinate tolerance. World pose
  math shared through triangleGeometry in scene.ts/normal-maps.ts.
- Review caught conservative cancellation-padding tolerance inflation: refit now
  optionally reports unpadded posed extent (including BALL bounds), keeping actual
  BVH padding unchanged. Target prep reuses that extent; affine-cancellation
  regression preserves two small planes despite large intermediate terms.
- reflection-target-shaders.ts ports spike convex sphere solver/Jacobian and adds
  plane virtual-emitter connections. Uses physical receiverD and actual mirrorF,
  uniform target/light selection compensation, average over0/1/2/4/8 attempted
  slots, no retry-until-success. Both legs validate actual geometry/emitters.
  Review fixed connectionMirror to take proposal's exact origin; actual GPU
  wrong-geometric-hemisphere/self-crossing probe covers it.
- Shared ordinary/target Fresnel, reflection direction and emitterSphere/info
  helpers avoid divergent shading. Before optional normal-map termination, add
  separate reflected-light term; caches never bake radiance. Last-diffuse mirror
  depth resets on every diffuse scatter, preserving camera mirror prefixes.
- Targeted replacement suppresses ordinary finite-LIGHT one-mirror hits only for
  supported registered pairs; optional suppressUntargeted/suppressChains default
  true in targeted mode and deliberately remove unhandled/chained energy. Camera
  mirror views and material-geometry emission stay unchanged. Candidates0 disables
  all targeting/suppression and registry allocation. Point/tiny LIGHT and general
  curved-mesh/multi-mirror connections are not supplied.
- Registry uses owned binding10, minimal dummy when off; normals binding9 plus
  ordinary buffers total8 storage bindings (WebGPU guaranteed minimum). Optional
  caches staged atomically for pose/upload and privately copied by capture;
  frame-only light/camera/sample changes reuse. getIndirectLightingStats now adds
  reflectionTargets/CacheBytes/PreparationMs/Builds diagnostics.
- Webapp adds Mirror light Ordinary/Targeted replacement, Candidates0/1/2/4/8,
  Suppress untargeted/chains, Interactions3/4/6/8 and completion-only target stats.
  New trace-mirror-targets.mdg has two planar panels and metallic BALL (3targets),
  plus diffuse floor/box and spherical LIGHT. Initial malformed copied header
  was caught by review and corrected; SSR compile returns no diagnostics and
  registry3 before browser validation. README files document bias/limits.
- Focused evidence:17 CPU tests pass (/tmp/reflection-target-unit.log: targets5,
  normal5, baseline7). Canonical tagged actual GPU suite passes58.8s
  (/tmp/reflection-target-canonical-gpu.log), including main path target signals,
  planar123/sphere31/prefix230 in initial probe, budget0 ordinary equality,
  multiple-light PDF compensation, visibility, pose/reuse/capture/rejection,
  covered/untargeted/chains gates, actual diffuse->two mirrors->LIGHT suppression,
  exact-origin crossing regression, and combined normal+target mode.
- New focused wrapper integration passes57.3s (/tmp/reflection-target-web-browser.log):
  registry3, budget options, suppression toggles, interactions, cache combination
  and recovery to ordinary. Inspected /tmp/reflection-target-web.png at128/8.
  Core typecheck/lint/library build, wrapper build/six adapter checks and spec/
  traceability pass. Full npm run check/all test suites intentionally omitted
  per owner; do not imply full-suite evidence for this delivery. No assertions,
  traceability or existing-test thresholds weakened (new GPU/UI cases allow300s).
- Preserve other dirty/untracked work. No legacy edits, commits or pushes.
  Next: owner compares targeted lighting/energy loss; multi-target selection
  distributions, curved-mesh or chained connections remain future experiments.

### Previous work — BVH normal-map indirect lighting (2026-11-28)

- SPEC0240 approved before code under ADR-0009, now Verified after independent
  normal_map_production_review; RND-R060..064. PublicAPI/0190 cross-reference new
  immutable indirectLighting options and typed getIndirectLightingStats().
  Defaults remain stochastic; supplied object requires mode. Resolution4/8 for
  bvh-normal-maps only; isolate bool available in either mode.
- New src/render/pathtracer/normal-maps.ts: CPU posed triangle geometry/material
  summaries, disjoint highest homogeneous BVH frontier <=64 primitives, sorted
  IDs, two antipodal pyramid maps, area-weighted normal/color and dark bin area.
  Per-node ranges avoid O(NlogN) ID lists. Native BALLs, nonzero reflection/metal/
  transmission and emissive materials fall back; legacy or explicit r0 qualify.
  Explicit r0 secondary summary is deliberately Lambertian (grazing Fresnel omitted).
- One fixed80*N byte cache payload (64MiB cap) permits stable pose capacities.
  Light/camera/seed/sample/capture changes never bake lighting or rebuild cache.
  Geometry/material/pose changes rebuild; pose allocates replacement bounds/maps/
  target and installs atomically. Capture owns private CPU-data copies/GPU buffers.
  Auto-layout requires statically accessed binding9 even when overridefalse, so
  default target binds a minimal144-byte dummy (documented spec amendment before
  resource fix); real cache is opt-in. No import from spike into src.
- Shared WGSL lightVisible reused by direct lighting/cache. At eligible exact hit
  immediately after diffuse scatter, normalize sum(C*q*c)/(pi*sum(A*q)), runtime
  point/spherical lights and full original visibility at exact y, throughput once,
  terminate. Valid black stays black; invalid Z/unsupported/after-mirror fallback.
  Isolation suppresses primary lighting/emission/environment until diffuse
  continuation; pure stochastic shading remains default.
- Webapp Indirect mode, Normal grid4/8, Indirect only checkbox, completion-only
  cache preparation/memory/cluster readout. New trace-normal-maps.mdg explicitly
  sets reflectivity0; existing explicit materials' default~.04 otherwise fall
  back. Updated README docs and old stale tracer controls help text. No previous
  bundled source edited; new comparison source only.
- CPU normal-map tests5 pass: options, area/color and black/opposed bins, posed
  area/zero slot, r0/reflective/emissive eligibility, subdivision-invariant unequal
  mass [A4,C1,0,3], >64 bounded frontier and mixed leaves.
- Actual GPU weighted scene passes (/tmp/normal-production-gpu-weighted.log):
  flat-grey receiver throughput vs exact reference,4/8 cache reuse/pose rebuild,
  rejection preservation/in-flight capture, mirror fallback, isolation; unequal
  red/blue source areas prove main cache is consumed via known1:3 RGB ratio and
  >10pixels different from exact sampling. Actual cachedLighting probe passes
  separately (/tmp/normal-production-probe.log): black-valid w1, Z0 fallback w0,
  RGB .25/.5/.75 without extra source albedo. The same probe is now appended to
  the canonical optional GPU script; old weighted run preceded that append.
- Independent conformance review found no code blockers; initially required a
  main-render consumption witness, now resolved by weighted fixture and CPU/probe
  evidence. Wrapper new integration test passes (/tmp/normal-production-web-browser.log):
  both grids/isolation on boxes, full tendrils and recovery to stochastic. Inspected
  /tmp/normal-production-boxes-8.png and /tmp/normal-production-tendrils.png.
  Tendrils128/8 wall13.386s (source load/compile/refinement), CPU preparation1.639s,
  cache34.72MiB,8192clusters on WSL software-WebGPU. Tiny8x8/16sample weighted probe
  captures maps4/8=.772/.560s vs stochastic=.233/.087s; no speed/noise win claimed.
- Final validation: npm run check passes781 tests/seven optional browser cases
  skipped (/tmp/normal-production-final-check.log), including type/lint/specs/
  traceability/build; all five CPU normal-map tests pass. Full canonical tagged
  normal-map GPU test including appended edge probes passes92.1s
  (/tmp/normal-production-canonical-gpu.log). All three prior actual GPU suites
  pass (/tmp/normal-production-regressions.log): capture/bones/progression,
  Fresnel/mirror/BALL, spherical lights. Default wrapper scene/orbit/PNG/STL/raster
  recovery passes (/tmp/normal-production-web-regression.log); new maps controls/
  boxes/tendrils comparison and six adapter cases pass; wrapper build passes.
  Reviewed images; no quality or performance advantage claimed from8-sample
  screenshots/software timings. Independent conformance blocker resolved by
  weighted main-path witness; SPEC0240 Verified. Final metadata lint/traceability
  passes after status update. Prefer sequential GPU/full-check runs for timings:
  concurrent software compiler/CPU tests made regressions much slower (one old
  case164.7s); no timeout thresholds or assertions were weakened.
- Preserve dirty/untracked work. No legacy edits, commits or pushes. No glossy
  shading, mirror normal bins, photon cache, suppression or denoising added.
  Next: owner compares mode quality/performance; reflective-bin targeting and
  compact storage are future experiments, not implicit work remaining.

### Previous work — scale-based spherical lights (2026-11-28)

- SPEC-0230 approved before code under ADR-0009, now Verified after independent
  spherical_light_review; RND-R056..059. Related0030/0100/0115/0130/0190/0220
  specs cross-reference the extension. No new DSL directive or backend option.
- Optional radius on IR Light and RenderLight (host omission means point).
  Evaluator emits abs(target.scale), retained animation samples abs(frame.scale).
  Shared IR/frame validation rejects malformed/negative radius; frame snapshots
  preserve it. Path tracer additionally caps radius at1e6. Raster snapshots accept
  radius while existing shaders ignore size. Rule pruning unchanged.
- GPU light positions reuse spare .w for radius: uniform/storage size unchanged.
  Each eligible hit samples visible solid angle once per light with dimensions
  5+2j/6+2j (mirror branch stays4). Power preserved at4*pi*I; Le=I/(pi*r²).
  Positive radii<=1e-4 use point approximation. Radius part of frame key/capture.
- Nearest emitter competes with geometry and camera far clipping. Primary or last
  delta event adds outward Le; immediate diffuse emitter hit terminates with no
  added emission, avoiding double counting. Geometry and other emitter spheres
  occlude direct shadow rays; target sphere excluded. Outward-only interior exit
  contributes zero, nearest equal-light hit follows array order, geometry wins ties.
- Added tagged radius tests, updated existing exact light-record expectations to
  include resolved radius (23 lighting/API cases pass). Retained regression now
  spies evaluator and proves no calls on seek while matching reference radius.
- Full npm run check passes (/tmp/lights-check.log):776 tests, six optional browser
  tests skipped; lint/specs/traceability/build pass. Added expanded GPU script
  scripts/spherical-lights-browser.mjs called by tagged optional browser test;
  standalone actual GPU run passes (/tmp/lights-gpu.log), including numeric cone
  vector, visibility/ties/interior/tiny radius, mirrored light, soft penumbra
  0->134, fixed power, other-emitter shadow, exact1-vs3-hit diffuse accounting,
  radius reset/capture isolation, determinism and invalid radii. Initial penumbra
  fixture included indirect fill; corrected fixture to direct-only assertions.
- Independent conformance review found no implementation blockers and cleared
  expanded passing GPU evidence. Wrapper build/six adapter cases pass.
- Final verification complete: /tmp/lights-gpu-regressions.log both existing
  GPU suites pass (capture/refit/progression + material Fresnel/mirror/BALL);
  /tmp/lights-web-browser.log all five required-WebGPU wrapper cases pass, no
  skips, including comparison scene/orbit/exports/recovery, sphere colors and
  tendrils preview/physical toggles. Inspected updated material comparison image
  /tmp/modeler-trace-materials.mdg.png; eight-sample image has expected indirect
  noise, including finite-light mirror paths. No suppression/denoising enabled.
  SPEC0230 Verified; final spec/traceability/typecheck pass after metadata update.
- README files document spherical DSL lights, point approximation and raster
  behavior. No bundled .mdg source edits, legacy edits, commits or pushes.
  Preserve all existing dirty/untracked work. Next: owner evaluates spherical
  lighting; material glossiness/rough reflection remains the next planned milestone.

### Previous work — production material reflection (2026-11-28)

- SPEC-0220 authored before code, independently reviewed and self-approved under
  ADR-0009, now Verified. RND-R053..055 cover Fresnel mixture, bounded mirror paths
  and compact material packing. Cross-references in0190/0200/0100 supersede initial
  reflection/metallicity deferral; no public option or DSL changes.
- GPU material records still eight floats: spare w lanes hold reflectivity and
  metallicity. Triangle/BALL material lookup shares Fresnel energy split:
  f0=mix(r,baseColor,m), F=Schlick(f0,view cosine), D=(1-m)*(1-F)*baseColor.
  Direct point illumination uses D/pi; path continuation samples a single mirror
  or diffuse lobe with compensated throughput. No added continuation ray per hit.
- Conformance review caught initial q=maxF losing nonzero diffuse at saturated
  mixed-metal endpoints. Fixed spec-first with maxF/(maxF+maxD) and interior clamp
  when both lobes nonzero, exact pure-lobe endpoints. Actual GPU regression covers
  saturated colors, q0/1, branch weights, grazing response, back-facing triangle,
  emissive reflection, two-mirror chain, budget cutoff, analytic colored-metal
  sphere, deterministic repeat capture and legacy Lambertian environment response.
- Wrapper adds trace-materials.mdg and selector entry: low-reflectivity dielectric,
  partial mirror, mirror and gold metal on colored floor with large emissive cards.
  README files document sharp reflection, point lights' zero visible area, three
  webapp surface interactions and deferred glossiness/transmission/rough shading.
- Evidence: full npm run check passes (/tmp/reflection-check.log): 773 passed,
  five optional browser tests skipped; 310 requirements, no new untested IDs or
  orphan tags. Required GPU run passes all ten focused pathtracer cases, no skips
  (/tmp/reflection-gpu-full.log), including existing capture/refit/progression tests.
  Wrapper build, scoped Biome and six adapter cases pass. Four existing webapp
  ray-tracing cases pass in /tmp/reflection-web-browser.log; first case initially
  loaded stale dist, then exposed invalid sample sx/sy notation. Corrected to
  valid uniform scale, checked compile without diagnostics, rebuilt and reran
  scene/orbit/export/recovery case successfully (/tmp/reflection-web-scene.log).
  Inspected /tmp/modeler-trace-materials.mdg.png at128/8 (expected sampling noise).
- No biased suppression/denoising or spike estimators promoted; no legacy changes,
  commits or pushes. Preserve existing dirty/untracked work. Next: owner evaluates
  comparison scene; follow-up is specifying glossiness/rough reflection, then
  profiling/noise improvements before transmission/refraction.

### Previous work — legacy distant-light compatibility (2026-11-28)

- Wrapper-only fix. tendrils.mdg authors a camera-following light roughly 400
  units from the model at power 1. Raster shaders ignore distance attenuation;
  the physical tracer makes this nearly black. No engine or sample edits needed.
- Default Lighting / Preview compatible adapts authored powers for legacy-only
  geometry by pi * squared distance to geometry bounds center, capped to tracer
  light limits with chroma preserved. Explicit-material scenes retain authored
  powers. Existing absent-lightrule studio fallback stays intact; explicit empty
  lightrule stays empty. Scene intensities opts out of both adaptations.
- Store source frames separately so toggling lighting never compounds powers,
  preserves camera, and restarts refinement. Bounds/material detection happens
  only at tracer upload; no additional raster upload work.
- Evidence: wrapper build/typecheck and scoped Biome pass; all six pure adapter
  cases pass (/tmp/tendrils-light-unit.log). All five focused required-WebGPU
  browser cases pass, no skips (/tmp/tendrils-light-browser.log), covering prior
  material samples/orbit/exports/recovery, sphere/primitives, and full tendrils
  with physical opt-out and deterministic restoration. Visually inspected
  /tmp/trace-tendrils-lit.png at 128 resolution / 8 samples.
- README documents the approximate compatibility policy and physical opt-out.
  No engine/full-suite rerun, commits or pushes; existing dirty work preserved.
  Next: owner compares tendrils in npm run dev using Preview compatible.

### Previous work — legacy trace-preview lighting and hue (2026-11-28)

- Wrapper-only adapter in webapp/src/tracer-adapter.ts. sphere.mdg has no lights;
  raster sample shaders inject studio lights but tracer previously had none.
  Added tracing-appropriate studio point lights only without an authored
  lightrule. Public parser detects the directive at compile, not during playback;
  explicit empty light rules (emissive room) still suppress fallback lighting.
- Raster legacy u hue/H direct-RGB convention now applied to uploaded legacy
  vertex colors and analytic BALL color metadata. Explicit material triangles
  bypass tint; engine RGBA/weight arrays, material tables and STL stay unchanged.
  Per-vertex approximation is documented for gradients; solid primitive groups
  match authored hue. Lighting, highlights and tone mapping can still differ.
- Added @modeler/language alias and four pure adapter checks, included through
  npm run test:tracer-adapter in wrapper npm test. Unit tests use Vite SSR loader
  and direct node:test execution (no Node TS flags/new dependencies required).
- Wrapper build/typecheck/Biome pass. Four adapter cases pass. Required-WebGPU
  focused browser run /tmp/trace-colors-browser.log passes all four trace cases:
  existing material scenes, orbit/exports/startup/recovery plus lit legacy sphere
  and green primitives. Inspected /tmp/trace-legacy-sphere.png and
  /tmp/trace-legacy-primitives.png. No engine changes or full suite rerun.
- Existing dirty work preserved; no commit/push. Next: owner compares visuals;
  remaining brightness/specular differences reflect different lighting models.

### Previous work — webapp ray-tracing integration (2026-11-28)

- Wrapper-only change under webapp/, outside library spec lifecycle as documented
  in wrapper README. No engine/shader behavior changed. Backend selector now has
  Ray tracing (WebGPU), URL backend=pathtracer and optional sample=filename.
  Wrapper forwards getCapabilities so MATERIAL data is admitted correctly.
- Three new self-contained samples: trace-shadows.mdg (colored boxes/BALL/contact
  shadows), trace-emission.mdg (colored room lit by an emissive ceiling, no point
  lights), trace-balls.mdg (six static analytic diffuse BALLs on a floor).
  Bundled trace samples auto-select pathtracer; custom files retain chosen backend.
  Point-light powers account for inverse-square tracing. Fixed room transforms
  to translate before scaling so floor/walls/ceiling form the intended enclosure.
- Resolution128..1024 controls square backing buffer/PNG independently of CSS/DPR;
  samples8..256 configures preview and capture. Sample changes recreate backend
  and reset view; resolution/orbit reset refinement. Completed-sample progress
  polls250ms, text writes only on changes, generation-guarded and cancelled on
  switching/unload. Current baseColor/emission-only shading disclosed in UI/docs.
- Focused real-WebGPU wrapper test passes with Playwright's installed Chromium:
  material compilation, all scenes nonempty, mouse orbit changes image, progress,
  128px PNG, nonempty STL and explicit raster recovery. Failure/URL preservation
  test passes. Snap Chromium produced black screenshots/private download paths;
  installed Playwright Chromium works; no product workaround added for Snap.
- Wrapper build passes. Full18-case browser run with required WebGPU passed17
  cases; the narrow-screen visibility regression was then fixed by the compact
  selector label, wrapped header and hidden redundant mobile status. Final layout
  recheck passes across viewport/DPR matrix (/tmp/webapp-tracer-layout-fixed.log).
  The other17 cases, including all three trace tests, pass in
  /tmp/webapp-tracer-final-tests.log; all three trace cases also pass in focused
  /tmp/webapp-tracer-final-focused.log. Full suite was not repeated after the final
  presentation-only label fix. No skips in these WebGPU-required runs.
- Verified screenshots/exports and inspected scene images. CPU compiled all scenes
  with material tables and native BALL counts1/1/6. Custom-file loading doesn't
  auto-switch solely because a filename starts with trace-. README documents URL,
  controls, material limits and test browser setup. No engine code/spec changes;
  existing dirty work preserved; no commit/push.

### Previous work — verified production diffuse path tracer (2026-11-28)

- SPEC-0190 authoritative production amendment Verified; ADR0017 Accepted.
  Existing historical proposals/experimental notes are superseded where they
  conflict with the baseline. Companion0100/0130/0200 updated before implementation.
- New ./render createWebGPUPathTracerBackend factory under src/render/pathtracer/
  (backend/types/scene/bvh/shaders). Async ready injection, webgpu/path-traced,
  shadows/progressive options, default64 preview/capture, three interactions,
  configured seed/exposure/environment, injected scheduler and getProgress.
  Reuses existing frame/geometry validation/snapshots and presentation shader.
- Stackless BVH, exact static bone-zero BALLs replacing fallback ranges; triangle
  vertices/normals transformed on GPU, CPU bounds refit without evaluator/source
  geometry regeneration. Native BALL requires identity slot0; hosts needing
  other BALL transforms can submit fallback-only triangle geometry. Affine bones,
  bounded arithmetic and normalized finite invertible projection enforced.
- Material table baseColor/two-sided emission shaded; remaining properties kept
  but deliberately not shaded yet. Generic weights preserved, not interpreted in
  this profile. Point-light Lambertian direct/indirect paths, optional shadows,
  constant environment, exponential/sRGB output, opaque alpha. Mirror/photon/
  hemisphere estimators remain in spike; raster defaults unchanged. No webapp UI
  backend selector was requested or added.
- Progress counts completed GPU work; obsolete revision callbacks ignored.
  Captures own scene/target resources, yield every16 samples, snapshot frame and
  preserve preview; disposal/loss cancels/rejects safely. Shared ignored invalid
  resize and pre-upload frame semantics preserved; equal inputs reuse topology.
- PASS /tmp/production-tracer-verified.log actual Chromium/SwiftShader: hash golden
  vectors, red triangle/green BALL, GPU bone translation, indirect bounce1black/
  bounce2red, direct shadows on/off, progress/reuse, capture replacement/history,
  dispose-at-yield, tiny triangle, pre-upload frame, stale callback and resize.
  Not a hardware performance benchmark. Tests use existing spike browser harness
  only as development tooling; production src has no spike imports.
- Independent spec/conformance review PASS; seven CPU tests pass. Final npm run
  check PASS /tmp/production-tracer-final-check.log: 199 files/772 tests passed,
  four optional integrations skipped. Production GPU integration explicitly run
  separately. Type/lint/spec/traceability/ES+UMD+declaration builds all pass.
- Existing dirty/untracked work preserved; no legacy edit, commit or push.
  Next: optional webapp selection/integration, native GPU profiling, shading of
  remaining material properties, then selective production estimator migration.

### Previous work — verified material authoring and transport (2026-11-28)

- SPEC-0200 Verified, all MAT-R001–016 covered by 21 new tests. Independent spec
  review and conformance review PASS. Companion contracts 0010/0030/0040/0050/
  0100/0130/0160 updated first. ADR-0018 retained. Scope: no shading implementation.
- MATERIAL blocks accept basecolor/glossiness/reflectivity/metallicity/transmission/
  ior/emission and numeric parameters. Absolute inherited/scoped assignments;
  first-sample live RGB fallback, IOR-derived reflectivity unless overridden.
  Existing RGBA/weights unchanged. Public MaterialPatch/SurfaceMaterial types.
  MATERIAL declaration name reserved. AST material node lowers to existing IR
  command kind + optional patch field; IR version1 unchanged, validators updated.
- Geometry exact-interns resolved f64 records (finite f32 conversion required),
  triangle Uint32 IDs with legacy sentinel0xffffffff; no table for legacy-only
  output. First logical sample determines material before winding/packing.
  BALL native/fallback IDs agree; lines/blends/isosurface/profile sides/caps carry
  materials. Static materials survive retained BALL animation without reupload.
- Shared table validation/snapshots detect reused mutations, invalid IDs/records,
  bidirectional BALL range mismatch. Optional supportedMaterialModels capability;
  old/undescribed/current built-ins reject valid explicit materials with RND-E006
  before upload. Malformed direct-upload data uses RND-E008. CPU-first compiled
  state/STL remains available. Material-only changes participate in input equality.
- Track/profile material authoring and ignored nested command-body constructs
  reject MAT-E004; no silent material animation. Textures/relative arithmetic and
  shading stay deferred. Current spike is injected through Modeler and therefore
  also rejects newly authored explicit materials until it declares support.
- Full npm run check PASS /tmp/material-full-check.log: 198 test files/765 tests
  passed, three optional browser tests skipped. Typecheck, Biome, spec lint,
  traceability, ES/UMD/declaration builds pass. Focused 21 tests independently
  rerun by reviewer. Metadata/traceability regenerated after Verified status.
- Existing dirty/untracked work preserved. No legacy edits or commit/push. The
  pre-existing mirrors-diagnostics JSON artifact was formatter-only normalized
  to satisfy full lint; parsed JSON equality checked against saved original.
- Next: separate renderer shading specification/integration for surface-v1;
  preserve energy/path-partition semantics when supporting partial/glossy mirrors.

### Previous work — accepted material architecture decision (2026-11-28)

- ADR-0018 Accepted by owner: shared scene material table, one material reference
  per triangle, immutable first logical vertex sample before winding/reordering.
  Exact-equal records may share entries; deterministic construction, no approximate
  merging. Legacy RGBA/weights unchanged; future textures may vary shading while
  material reference remains uniform. Concrete layouts/generated sample ordering
  remain follow-ups; no material implementation or final property-model approval.
- Updated Draft SPEC-0200, removing proposed per-vertex material interpolation;
  added MAT-R015/016 with acceptance criteria/planned tagged tests and Changelog.
  Spec lint passes (28 specs, 307 IDs); whitespace checks pass. Documentation-only:
  no runtime/tests changed or full suite run. Existing dirty work preserved.

### Previous work — untargeted single-mirror light suppression (2026-11-28)

- Owner-authorized spike note appended to docs/chained-mirror-light.md before
  code. New default-off suppressUntargetedMirrors checkbox, distinct from existing
  suppressMirrorChains. Effective only in non-additive normal-guided strategies.
  Drops ordinary emitter hits after exactly one post-diffuse mirror, independent
  of target coverage/success/budget; supported targeted lighting unchanged.
  Camera-only, environment, diffuse-surface and chained paths unchanged. Enable
  both flags to discard both ordinary single-mirror and chained emitter hits.
  This loses energy for unregistered spheres; it does not expand target coverage.
- Boolean validation, UI enable/disable/state, pipeline key/override wired; no
  extra rays/storage/cache rebuild. Spike typecheck/Biome pass, no full suite.
- PASS96 controlled cases across original/bounded loops in
  /tmp/mirror-suppression-check.log: unsupported control, untargeted suppression,
  zero-budget suppression and existing chain suppression. App64-BALL64x48/N32/B3/radius.5:
  ordinary isolated RGB52.1778 →0 with new checkbox; off restores exact pixels.
  Targeted N8 RGB7.60695 stays byte-identical. UI click/default and invalid boolean
  rejection pass. Focused browser check complete; no full suite.
- Preserve other dirty/untracked work. No production/legacy edit, commit or push.

### Previous work — planar + analytic BALL specular connections (2026-11-28)

- Design docs/specular-connections.md written before implementation. New opt-in
  guidedEstimator=connections shares planar replacement, diagnostics, proposal
  PDF/failed-sample normalization and path-family suppression. Default Additive
  unchanged. Native BALL permits Additive/connections; planar control still
  rejected. Eight typed targets in existing direction.w storage; no new buffer.
- Planes use existing virtual-light helper. Exterior convex BALL connections use
  24-step visible-arc bisection + three tangent Newton refinements; uniform emitter
  surface sampling and analytic curvature Jacobian convert area to receiver solid
  angle. Solve/Jacobian and visibility share the offset receiver. Exact first-hit
  ID, reflection alignment, emitter facing and both segment visibility required.
  Point/overlapping emitters, excess targets and curved meshes retain ordinary
  paths. Single post-diffuse mirror scope; optional chain suppression remains lossy.
- Focused GPU math: axial Jacobian1/289, finite differences within .01%, reflection
  residual1.1e-6, inside/opposite endpoints rejected. Seven directed visibility
  cases pass (visible, wrong target, two blockers, point/overlap emitter, backface).
  Planar app results bit-identical; eight native BALL scene finite. CPU typed target
  IDs/cap/preserved normals pass. tsc/Biome pass; no full suite. Logs under
  /tmp/specular-connection-{check,regression}.log and /tmp/specular-visibility.log.
- Final energy check PASS: BALL64x48/B3/radius.5, targeted1024/seed17 RGB37.9398
  versus ordinary four seeds17–20/N1024 mean37.5291 (ratio1.01094; references
  37.9167,39.3908,37.6075,35.2015). Ordinary matching isolated term0 under
  replacement; budget0 beauty exactly equals one-bounce reference. Early energy
  deficit was largely valid connections rejected by trig/ray-origin numerical
  error, corrected by common offset origin and Newton refinement. Final regression
  includes seven visibility/radiometric cases plus exact planar/eight-BALL app.
  These runs use SwiftShader, not native performance measurements.
- Preserve pre-existing dirty/untracked work. No production/legacy edits, spec
  status changes, commit or push. Next: owner evaluates sphere strategy at budget1
  or2 with existing targeted/ordinary diagnostics; curved triangle meshes and
  mirror chains require further estimators.

### Previous work — analytic BALL additive normal guides (2026-11-28)

- Owner-requested isolated design docs/analytic-ball-normal-guides.md precedes
  code. Additive strategy available on native scenes; planar replacement explicitly
  rejected/disabled. UI chooses additive when entering guide mode on BALL input.
  Diffuse normal-map and other unsupported native modes stay rejected.
- Analytic mirror tag3 source gets one dedicated summary cluster and lookup entry;
  tag2 diffuse balls excluded. 4096 deterministic antipodal equal-area directions
  accumulate total4*pi*r² and oriented normal moments. Triangle summaries coexist.
  Bounds/source IDs preserved; float/oct payload reused. No proxy/fallback triangles
  traced, GPU intersection/radial normal path unchanged, no lighting bake.
- PASS /tmp/normal-ball-check.log: app budget0 exact one-bounce reference, budget8
  nonzero deterministic output, 4/8 grids, all storage representations, cache reuse,
  API/UI planar-strategy restriction. Summary/config3248B. Existing native GPU
  probes30cases per loop including both traversal strategies pass. CPU area/r²,
  antipodes, mixed lookup IDs, diffuse exclusion, memory guard, material/triangle
  histogram checks pass. Spike tsc/Biome/whitespace pass; no full suite.
- /tmp/normal-ball-regression.log records bounded-loop native app and focused
  triangle-guide checks. No native timing/curved-estimator correctness claim:
  hit-centred proxy planes still approximate curved geometry; ordinary fireflies
  remain possible. Existing dirty work preserved; no engine/legacy/DSL/spec status,
  commit or push changes. Next: owner compares additive sphere diagnostics.

### Previous work — optional chained-light suppression (2026-11-28)

- Added suppressMirrorChains boolean/defaultfalse and checkbox in normal-guided
  Replacement mode. Mode-restricted override SUPPRESS_MIRROR_CHAINS drops ordinary
  emitter radiance after mirrorDepth>=2 since diffuse; no extra rays/storage/cache
  rebuild. Camera prefixes don't count. Camera-only, single-mirror, environment
  and paths ending at diffuse geometry preserve existing handling. Flag independent
  of candidate success/budget (including0), deliberately loses energy.
- New owner-authorized docs/chained-mirror-light.md precedes implementation:
  explicit suppression scope and future bounded planar sequence estimator, known
  length/sequence PDFs, virtual emitter order, all-segment validation and eventual
  family partition. Future chained replacement remains proposed, not implemented.
- /tmp/tendrils-chain-suppression.log: preview64x48/N64/B8/radius.5/seed17,
  previously3 events in3 pixels →0 with flag; isolated retained chain energy0.
  UI/cache/boolean validation and disabling restores exact3 events. Browser
  diagnostic interception broadens classification only; renderer files are normal.
- PASS36 controlled cases in /tmp/mirror-chain-suppression-fixtures.log: off on
  original loop, on for both loops, preserving camera-only/single-mirror terms. Persisted replacement runner now includes suppressed
  variant and UI/validation checks. Typecheck/Biome/whitespace and link checks;
  no full suite/native benchmark/commit/push. Preserve pre-existing dirty work.
- Next: owner tests checkbox; future mirror-sequence estimator must restore
  discarded light with known selection probabilities, not success-based fallback.

### Previous diagnosis — retained multi-mirror light (2026-11-28)

- Preview64x48/N64/B3 vsB8/radius.5/seed17/replacementK1/two supported planes.
  Browser-intercepted ordinary diagnostic condition mirrorDepth>1; production
  suppression remains depth==1. AtB3 zero events, atB8 three events/three bright
  pixels; isolated luminance sum1.9291, peaks.6782/.6412/.6097 near rows32–34.
- Evidence /tmp/tendrils-long-mirrors.json and /tmp/diagnose-tendrils-long-mirrors.mjs.
  No renderer changes/testsuite run; design note records result. One-mirror public
  diagnostic excludes these retained paths. Camera-prefix mirrors alone are not
  the issue: prefix→diffuse→one mirror→light is covered with enough interactions.
- Next: discuss/plan ordered-pair replacement with known selection probability and
  three-segment validation; preserve unsupported longer chains. No pair estimator
  implemented or independently approved by this diagnosis. Dirty tree preserved;
  no library/legacy/DSL changes, commit or push.

### Previous work — planar replacement control (2026-11-28)

- Added opt-in guidedEstimator replacement (UI Mirror lighting strategy →
  Replacement · planar control); additive stays default. At every eligible diffuse
  receiver, choose supported group uniformly1/M, reuse shared planarLightSample,
  multiply byM/K and include failed attempts in denominator. No seed-hit trigger,
  area/proximity/bin ranking. Budgets1/2/4/8 now sample repeatedly within groups.
- CPU reuses planarMirrors, <=64mirrortriangles, up to8groups; grouping overflow
  unsupported. Store planes/count in unused normalConfig direction.w lanes, no
  new buffer/ABI size. Mode-specific cache key; light/budget edits reuse summary.
  Existing bin controls/balance disabled in replacement. Table .xyz remains intact.
- Suppression fixed by membership/budget/radius and exactly one mirror since
  diffuse, independent of target success. Camera-only, unsupported, environment,
  other diffuse and longer mirror paths retained. Ordinary diagnostics show only
  retained one-mirror energy/events. Default denoise/diagnostic restrictions stay.
- PASS /tmp/mirror-replacement-check.log app/reference: two supported panels,
  covered ordinary zero, budget0 exact, K4 new proposals/reuses summary, point
  fallback and UI. Shared all-group planar referenceRGB56.1382; K1=56.4098,
  K4=56.6273, ratio1.00871 at64x48/N128/B3/radius.5/seed17.
- PASS /tmp/mirror-replacement-partition.log: 12cases*3variants*2loops=72 controlled
  GPU checks, forced target failure still suppresses, unsupported falls back,
  full-energy residual retains camera-only and longer chains (not shown in
  one-mirror diagnostic). Combined runner now includes these fixtures.
- PASS /tmp/mirror-replacement-regression.log baseline84cases/loop +diagnostics
  lifecycle/denoise/source accounting and same default hash9993c97d... . CPU table,
  strategy, preserved normal lanes/IDs, tsc/Biome/whitespace pass. No full suite.
- Matched128x96/N128/B3/radius.5 shows mirror speckles removed with global luminance
  ratio1.000041. Comparison docs/analysis/mirror-replacement-2026-11-28.png inspected;
  raw arrays in /tmp/mirror-replacement-analysis. Software GPU, no native timing
  or arbitrary-curved-mirror correctness claim. New control deliberately planar.
- No library/legacy/DSL/spec-status changes, commits or pushes; preserve dirty tree.
  Next: owner compares opt-in replacement, then consider general proposal densities
  for non-planar geometry. No required implementation work pending.

### Previous analysis — colored-boxes mirror lighting (2026-11-28)

- Matched 128x96/128samples/B3/radius.5/balance.5/map8x8/extent.4, seed17:
  frequency, isolatedO/T, beauty0/1; seed18 isolatedO/T; seed17 target budget8.
  Camera fixed, shadow rays/denoiseoff/reference caustics. No renderer changes.
- 572 ordinary events in507pixels vs52,229 targeted in2668pixels;506 shared.
  Targeted source smooth, ordinary source sparse bright specks. Linear luminance
  O66.2642/T11.9840; seed18 O69.5994/T11.8588. Targeted/ordinary energy18.09%
  (17.55% two seeds). Added fullimage energy.584%, reflection ROI2.602%.
- Original outliers remain. Examplepixel119,59: ordinary.4111(2hits), target.0120
  (30hits), beauty.5086→.5206. Budget8 bit-identical to1 (one eligible bin/panel).
  Isolated target equals beauty1-beauty0 within3.13e-7. Source seed-change RMS
  normalized to pair-mean RMS: O1.688/T.201, diagnostic only, not error proof.
- Saved docs/analysis/mirrors-diagnostics-2026-11-28.{png,json}; comparison inspected,
  same exposure×16 on isolated fields and frequency gain×8 explicitly labelled.
  README/design note record findings. Raw arrays/scripts under /tmp/mirror-scene-
  analysis and /tmp/analyze-colored-mirrors.mjs. All arrays finite, settings matched,
  frequency bounded, energy identity and hashes checked. git diff whitespace pass.
- Conclusion: finding directions now works; conditional weighting/overlap remains.
  Do not simply remove ordinary term or globally scale guide; use existing planar
  virtual-light estimator as next reference. Low-resolution two-seed/software-GPU
  analysis, not converged ground truth or native performance evidence. No testsuite,
  source/DSL/spec-status/legacy changes, commits or pushes for this analysis.

### Previous work — reflected-light pixel views (2026-11-28)

- Added normal-guide-only Mirror diagnostic view (Render default, Hit frequency,
  Hit overlay, Isolated reflected light) and source (Both default, Ordinary,
  Targeted). User-authorized design amendment precedes code. mirror-diagnostic
  source wrapper tracks ordinary/targeted events and energy in private variables;
  MIRROR_VIEW=0 specialization removes bookkeeping in normal rendering.
- Classifies diffuse→one mirror→emitter only, excluding camera-only and longer
  post-diffuse mirror chains. Targeted frequency is visible>0 boolean per image
  sample, irrespective of candidate count. Red=ordinary, green=targeted, yellow
  both across accumulated samples. Overlay=.25*beauty+.75*frequency; isolation
  selects existing energy without reweighting. Guide remains additive/biased.
- Reuses accumulation/preview schedule; no extra rays, buffers, atomics or timing
  readbacks. Frequency presentation flag in final uniform slot .z bypasses HDR
  tone mapping but retains sRGB encoding; other views use original display curve.
  Switching views/sources restarts seeded sampling and reuses summaries. UI turns
  denoise off for diagnostics; API rejects incompatible denoise atomically.
  Diagnostic settings are ignored outside normal-guided. Return to Render reuses
  source-independent normal pipeline; all default render modes remain available.
- PASS /tmp/mirror-diagnostic-check.log: 84 actual GPU cases per loop, controlled
  exact-energy one-/two-mirror and camera-only paths, all views/sources, frequency
  cap and overlay; offscreen display [208,129,0] beauty vs [255,137,0] frequency.
  App isolated-source additivity, targeted=beauty budget delta, ordinary budget
  independence, frequency/no-diffuse fallback, cache reuse, UI/validation/denoise,
  unchanged return-to-render hash pass. Scene64x48/32samples/radius1/seed17:
  ordinary113 hit samples, targeted3202 hit samples; cache/config2352B unchanged.
- PASS /tmp/mirror-diagnostic-regression.log: old normal-map66cases/loop, cleanup
  and cache preservation. CPU enum validation, spike tsc, focused Biome and diff
  whitespace pass. Full suite/native timing intentionally not run. Existing dirty
  work preserved; no public API/DSL/spec-status/legacy changes, commit or push.
- Next: owner uses frequency/isolated views to inspect fireflies; event counts do
  not establish correct energy or solve overlapping estimators. No new work pending.

### Previous work — expanded mirror candidate caps (2026-11-28)

- Added budgets4/8 to UI and validation, retaining default1 and choices0/1/2.
  Expanded shader ranked buffer to eight entries, bounded insertion with stable
  ties; validates at most requested candidate count, including failures. No
  repeated samples within a bin. Maximum extra traversals8/16 for caps4/8.
- Design amended before code; CPU accepted-budget checks, GPU ranked-eight and
  synthetic eight-eligible-bin blocked attempts test the increased capacity.
  App lifecycle exercises UI4/8 and summary reuse. Existing area-weighted normal,
  scoring/visibility and attempted-count normalization remain.
- PASS /tmp/normal-guided-budgets-check.log:135 cases/loop for0/1/2/4/8,
  all three storage forms, actual attempts at caps4/8, UI and summary reuse,
  existing reference fingerprints and scene smoke. Final stable insertion shift
  checked at budgets1/8 (54cases/loop) in /tmp/normal-guided-budgets-ranking.log,
  including equal-score order after a higher candidate arrives and top8-of9.
- CPU budget validation, spike tsc, focused Biome and whitespace pass. No full
  suite/native benchmark. Preserve dirty tree; no commit/push/reset.

### Previous work — area-weighted mirror-bin normals (2026-11-27)

- Design amendment precedes code, owner-authorized spike only. CPU mirror summaries
  accumulate area*(geometricUnitNormal+1)/2 per oriented bin instead of unused tint;
  opposite sides negate normals. Dense/float retain moments; guide-only compact
  normal24 uses signed oct12+12 in the same payload, sentinel 0x800800 for zero.
  Coordinate axes exact; normalize moment at runtime, degenerate bin-centre fallback.
  Diffuse RGB/radiance semantics unchanged. No source geometry, DSL, engine specs
  or ray-cap/cutoff changes. Actual mirror tint still comes from validated hit.
- PASS /tmp/normal-guided-moments-check.log: 81 cases per WGSL loop (162 total),
  default-radius.5 lifecycle/scene renders, all storage formats, altered guide
  moments vs actual normals, caps/blockers, zero-budget reference, cache/UI/denoise.
  Exact planar representation hashes agree across formats. CPU unequal-area 1:3,
  antipodes, tint independence, original bins, oct axes/sentinel and 1,000-direction
  precision sweep pass; worst angle .05463deg. Spike tsc/Biome/whitespace pass.
- /tmp/normal-guided-moments-acceptance.jsonl default scene64x48/32samples/B3/radius.5:
  10,835 seeds, 3,581 attempts, 3,317 visible emitter hits. Matches exact-plane
  control; old bin-centre mode had zero/2,947. Colored boxes addedRGBsum10.92444;
  tendrils preview18392triangles/radius.5 adds5.00886 at8samples. Software GPU only;
  extra light is still additive/biased, original fireflies remain possible.
- Packed entry stays8bytes; cache/config sizes stay2352B boxes and75792B preview.
  No lighting bake or new GPU readbacks. Focused original diffuse-map regression
  recorded in /tmp/normal-guided-moments-regression.log. Full suite/native timing
  intentionally not run. No commit/push/reset; preserve prior dirty work.
- Next: owner compares visible result on native GPU. Correct estimator/path
  partitioning remains separate from this direction-preservation experiment.

### Previous diagnosis — ineffective default mirror candidates (2026-11-27)

- Owner saw little change vs no extra rays. Diagnostic-only browser shader
  interception counted stages, with no renderer/source changes. Mirrors scene,
  64x48/32samples/B3/radius.5/budget1: 10,835 mirror seeds, 2,947 attempts, 2,713
  actual mirror hits, ZERO emitter intersections. Distance gate rejected only
  548/4,884 candidates reaching it (11.2%). Occlusion is not the final rejection.
- 8x8 bin centres differ by 8.13deg from the scene's axis-aligned normals; 4x4
  differs by18.43deg. Aim uses quantized plane, validation uses actual normal.
  Exact seed-plane-normal control with all other settings/gates unchanged:
  3,581 attempts, 3,317 visible emitter hits. This establishes a planar normal
  mismatch, not a reason to loosen actual reflection/visibility validation.
- /tmp/normal-guided-diagnosis.jsonl, /tmp/normal-guided-exact-control.jsonl and
  /tmp/diagnose-normal-guided.mjs; recorded in design note. Earlier radius1
  nonzero smoke test was insufficient evidence of effectiveness at default .5.
  Balance/budget2 cannot help a cluster with only one receiver-facing normal bin.
- Next: discuss preserving actual (e.g. area-weighted) normals inside bins; this
  revises owner's earlier fixed-bin-normal choice. No renderer change made.
  Software-GPU counts only; no full suite, native benchmark, commit or push.

### Previous work — area/proximity candidate balance (2026-11-27)

- Owner requested adjustable bin balance. Added guidedBalance in [0,1], default
  .5, with UI options 0/.25/.5/.75/1. Streaming top-two selection replaces fixed
  eligible-bin order; stable ties and unchanged budget (failed attempts consume).
- Score mixes A/maxArea with 1/(1+distance/sqrt(maxArea/pi)); eligibility cutoff
  stays unchanged. Common proximity scale keeps the proximity ranking independent
  of per-bin area. Two bounded cheap scans; no extra validation traversals, sort,
  spatial records or runtime counters.
- Balance stored in guided-only config.more.z as f32 bits, updated via four-byte
  uniform write. No cache invalidation or pipeline specialization. Baked mode's
  original integer light-sample meaning is unchanged. Additive bias/noise remains.
- Verification in /tmp/normal-guided-balance-check.log; CPU balance validation,
  144 GPU cases plus lifecycle/scene smoke. /tmp/normal-guided-balance-ranking.log
  separately verifies all three uniform values and stable top-two selection on
  both loops (144 cases). Spike typecheck, focused Biome and whitespace pass.
  No full suite/native benchmark.
  Next: compare acceptance at balance extremes on native GPU; preserve dirty tree.

### Previous work — bounded normal-guided mirrors (2026-11-27)

- Added opt-in indirectMode normal-guided and guidedBudget 0/1/2, default 1.
  Design updated before code with owner authorization, concrete weighting and
  checks. Shader proposes planes from mirror-only BVH area bins, samples virtual
  sphere using shared light sampler, checks distance <= sqrt(A/pi), then traces
  actual geometry and actual geometric-normal reflection. Failed attempts consume
  the cap; at most two full-scene traversals per candidate. No sorting or retries.
- Captures pre-diffuse receiver/throughput; adds BSDF*cos*tint*virtual Le/PDF mean
  over attempted candidates including failures. Omits seed/bin selection density
  and overlaps ordinary mirror light: deliberate additive bias, not firefly cure.
  Changed initial configured-budget denominator after testing showed unused slots
  dimmed one-candidate clusters. Proposal records rationale before code revision.
- Reuses NormalMaps ownership/cache/compact decoder; mirror filtering excludes
  diffuse triangles in source nodes. Leaf fallback includes large panels and single
  mirror triangles, without geometry subdivision or a separate BVH. No light bake.
  Existing diffuse summaries/default path pipeline remain unchanged. UI restricts
  mode to BVH/shadow rays/reference caustics and gathering; denoise supported.
- PASS /tmp/normal-guided-final.log: 72 actual-WGSL cases per original/bounded loop
  (144 total) across all storage formats; blockers on both segments, normal
  mismatch, finite emitter/receiver weighting, failures cap, budget/bounce/point
  fallbacks. App lifecycle checks budget-zero exact equivalence, determinism,
  representation equality, light/sample/budget cache reuse, atomic validation,
  batching, UI and denoise. Two scene smoke renders add nonzero guide lighting.
- PASS /tmp/normal-guided-regression.log: old normal-map 66 cases/loop, resource
  cleanup, baked/material lifecycle and original default image hash preserved.
  Focused spike tsc, Biome, CPU normal data/material/storage/guide checks and
  git diff whitespace pass. Full suite intentionally not run for this spike.
- Tendrils smoke: 64x48, 8 samples, 18,392 triangles, two clusters/four panel
  triangles, 75,792-byte summary/config; extra contribution is small. SwiftShader
  evidence only: native performance, full-detail quality and firefly improvement
  not established. Headless compositor screenshot was black despite finite,
  nonzero radiance readback; do not present it as a verified visual artifact.
- Next: owner compares opt-in mode with budget 0/1 on native GPU; inspect candidate
  acceptance/quantized-normal sensitivity before more work. Preserve dirty tree;
  production specs/DSL/legacy untouched. No commit/push/reset.

### Previous work — normal-guided specular proposal (2026-11-27)

- Added spikes/webgpu-pathtracer/docs/bvh-normal-guided-specular-proposals.md
  and a spike README link. Defines notation, virtual emitter/plane intersection,
  area-derived proximity heuristic, finite-emitter proposals and actual-geometry
  validation. Explicitly separates proposed mirror summaries from current code.
- Owner feedback now explicitly accepts a biased rendering prototype without a
  full PDF derivation. Documents energy/overlap caveats and bounded fixed-order
  candidate selection; ranking only becomes useful when allocating limited rays.
  Existing pyramid normals and hit-centred planes selected; curved refinements
  deferred. Focused planar comparisons replace broad scene/mode sweeps.
- Next: select small ray budget, threshold and biased accumulation rule if
  implementing the experiment. Renderer, formal
  specs and tests unchanged. Markdown links/fences and git diff whitespace checked;
  no GPU/full-suite runs for documentation. Existing dirty work preserved; no
  commit/push/reset.

### Previous work — mirror-normal design follow-up (2026-11-27)

- Added proposed mirror extension near the top of the existing normal-distribution
  design note and linked it from the spike README. Defines A/R/diffuse-colour/
  mirror-tint sums, exact fully reflective R=A, specular directional evaluation,
  fractional emitter coverage and unknown intra-bin normal distribution.
- Records planar exact-normal preservation, filtering/visibility bias, positive
  emitter-radius initial scope, mirror-only clusters, geometry/material-only prep,
  unchanged render sample control and future storage implications. Explicitly
  separates one-mirror emitter paths from residual exact transport to avoid
  double counting or dropping environment/longer chains. Proposed only; no source,
  formal spec status, DSL or tests changed. Documentation links/whitespace checked.
- Next: owner review and a separate implementation scope/path-partition design if
  proceeding. Preserve prior dirty work; no commit/push/reset. No GPU/full-suite
  runs for this documentation-only edit.

### Previous work — runtime-lit material normals (2026-11-26)

- Added normalMapLighting material/baked, default material inside opt-in normal
  mode. Source CPU histogram C=sumA*clamped materialColour and A, orientedgeonormal
  bins/antipodal sides, constant/in-range colour subdivision tests. Material builder
  returns persistent prefix only, no side/range/lighting bake buffers. Four fixed
  barycentric material samples, no lighting. Configbit256 preserved by allformats.
- Runtime exact-hit normalMapAtSurface samples spherical light once using existing
  pixel/image-sample/bounce dims4/5, filters C by view/light cosine, uses actualhit
  shadowoffset/fullBVH visibility and E/PDF/PI, throughput once. Denominator guard
  precedes valid-black path. Mirror/delta/near/unmapped/direct behavior preserved;
  materialmode stillone-diffuse-interreflection approximation with shared local
  light/visibility. No mirrorfirefly claim. Baked comparison retainedexplicitly.
- Geometry/mode/grid/extent control materialcache key; light/seed/shadows/image
  samples/angle/baked-budget changes reuse it. Runtime sample1..1024 unchanged,
  no frozen lightdirections/radiance/secondaryshadows. CPUcanonical aliases material
  histogram (canonicalExtraCpuBytes0); datareadback counter delta0. No source/reduce
  GPUdispatches. UI disables baked-budget inmaterial and explains render sampling.
- Independent spec/static conformance approved. /tmp/normal-material-native.json
  PASS66cases/loop +newmateriallifecycle; /tmp/normal-material-check.log PASSsame
  plusoldbakedlifecycle/defaultfingerprint. Analytic point-hit/RGB-light lighting, per-bin cos,
  colour/PI/throughput, actualshadow/disabledshadow, stochastic samplechanges,
  denominator/emitter edgecases and sparseformats. Lightedits reuse, mode/gridgeo
  invalidate, denoise/cachedprimary/camera/resolution anduploadcancellation pass.
- Fixed GPUfixtures to pack only canonical prefix, not transient bake storage,
  matching the strict normal-storage layout contract. No weakening of guard.
- /tmp/normal-material-benchmark.json nativePascal256x192fullplanarmirrorscene,
  2seeds/64,256,1024samples vs noisyindependent1024onebounce. Material CPU+upload
  .34–.76s,firstcompile1.03s separately; bakedsource30.22–32.85s. Reused buildMs
  is historical on same-grid rebake; do not add it twice. Material8 GPU .451/1.998/
  8.290s,onebounce .313/1.446/6.311s,baked8 .349/1.570/7.145s. No throughputgain:
  runtime lighting intentionally moves work to eachimage sample.
- Material8 rRMSE1.9505→1.0528→.6624 and tails239/211→3/2→0/0 as budgets rise;
  controls have samecounts, so convergence works without a separate mirror-firefly
  fix. Threshold4xrefp99 is not all-visible-noise classification. Meanbrightness
  ~.5%lowerthanonebounce atmatchedbudgets. Imagesinspected,1024lessgrainbutresidual
  glints/patternsremain. Bias/limitedtwoseed/noisyreference caveats inREADME.
- Materialhist canonicalCPU7.22/22.69MiB shares geometry backing, GPU3.03/3.32MiB
  cache andnewprep scratch4/8. No source side/range/lighting scratch. Old benchmark
  helpers now explicitly select baked comparison. New benchmark exposes sample
  controls and reuse assertions; no frozen radiance/secondaryshadow snapshots.
- Final focused checks PASS: spike typecheck, Biome186, speclint28/305, purematerial/
  area/storage, oldsummary/denoise/chunks anddiffcheck. Native+software66cases/loop
  andmaterial/bakedlifecycle PASS; cachedprimary witness uses active.8angle. Docs
  distinguishmaterialcolour frombakedradiance. Fullsuite omittedperowner.
- Preserve existing dirtywork; no commit/push/reset or core/API/productionstatus
  changes. Fullsuite intentionally omittedperowner; relevant spikechecks only.

### Previous work — compact normal-map storage (2026-11-26)

- Added normalMapStorage dense/float/rgb8 control, default rgb8 inside the existing
  opt-in normal-maps mode. Path-tracer defaults and source lighting algorithm stay
  unchanged. Sparse float records20B; RGB8 records8B (RGB bytes+normal-bin ID and
  exact f32 area).16Bcluster descriptors store entry offset/count,total area,HDR
  scale. Preserve dark positive-area bins, ascending order and shared directions.
- Bake/reduce stayf32. Read dense result once to CPUcanonical snapshot, packselected
  representation and retain oneGPUcache. Format switches reuse lighting and only
  repack/upload, no source rebake/datareadback. Distinct lighting/storage reuse,
  occupancy/CPUcanonical bytes/repack timings/datareadbacks stats. Source versions,
  camera and invalidation semantics retained. Added profileNormalMaps diagnostic
  API for coherent/random accepted queries with consumed output and timestamps.
- Spec notes preceded code, independently reviewed. RGB8 encodes meanF/A using
  S=maxmean f32, sqrtcompanding and255steps; decode reconstructsF witharea. Reject
  nonfinite/negative occupiedradiance or overflowedscale. Input/layout/budget checks,
  old+staging+readback+new representation peak256MiB, device binding limits. Added
  encompassing install finally to restore ready/idle and free buffers on warm
  allocation failure/cancel while preserving old complete GPU/CPU cache.
- /tmp/normal-storage-benchmark.json nativeNVIDIAPascal256x192/256samples,6rotating
  format rounds, identicalcanonical bake oncepergrid.8gridGPUcache22.695→4.961
  sparsefloat→3.317MiBrgb8 (~85%smaller). Avg13.59/128binsoccupied;4grid10.07/32.
  Isolated524288lookups:8random59.343→8.815→3.768ms (15.7xrgb8);coherent2.687→
  .786→.721ms. Fulltransport1291.551→1270.710→1273.561ms (~1.4%RGB8gain),4grid
  whole differenceswithinnoise. Floatimage exactonthistestedGPU;RGB8rawindirect
  rRMSE9.74e-6/9.54e-6 (about.001%)vsdense,meanbias<.00004%. No newfireflyclaim.
- Densebake still29–30s/~24sGPU. Hostcanonical snapshots add7.22/22.69MiB (4/8),
  andRGB8repackmedian20/42msCPU. Main benefit isGPUstorage/lookup, notwhole-source
  speed or all-memory reduction. Syntheticlookup measures combine memory/loop
  savings; do not label them physicalDRAMbandwidth measurements.
- /tmp/normal-storage-native.json and /tmp/normal-storage-final-check.log PASS
 42cases/loop pluslifecycle: sparsefloat/rgb8weighted/constant/black decoding,
  HDR/area purechecks, source bake/exactnearest/delta/throughput, warmformat failure/
  cancel preservescache+phase, storageUI no-rebake, RGB8denoise/cachedshadows,
  profilerchecksum, invalidsettings/nativeBALL, oldbaseline andsource-disposal.
- Final focusedchecks PASS: spiketypecheck, Biome183files, speclint28/305, diff
  and relevantpure normal/storage/summary/denoise/chunk checks. No fullsuiteperowner, no newIDs/core/
  API/productionstatus changes. README/design notes nowcontainmethods/results.
- Next: ownerevaluate storagecontrol. Sourceprebake is stilldominant; any source
  representative-sampling optimization requires a new experiment. Preserve all
  pre-existing dirtywork; no commit/push/reset.

### Previous work — normal-distribution diffuse cache (2026-11-26)

- Added opt-in normal-maps indirect mode, four quality controls, CPU disjoint BVH
  frontier, antipodal 4x4/8x8 maps with integrated A + RGB F, GPU deterministic source
  bake/reduction, compact transactional cache and one-bounce terminal hook. Exact
  nearest hits/PDF/throughput remain shared; delta events/mixed/near/inside/unmapped
  hits fall back. Native BALL and combined photon/planar estimators reject. Defaults
  unchanged; no core/API/new IDs or production status changes.
- Four source positions per triangle side use original interpolated normals/albedo,
  existing spherical emitter/shadows and fixed primitive/position/side/seed indexing;
  image/camera bits removed. Source-light budgets1/4/16(default4). Frontier selects
  highest diffuse2..64tri node within extent.2/.4(default)/.8/1.6; angular limits
  .2/.4/.8(default). Boxes needs1.6 (unsplit .9–1.4 faces); default zero-map fallback
  is intentional. Dense tendrils maps about455k triangles/10.5k clusters at.4.
- One packed storage cache fits base6+denoise1+normal1 binding budget. u32 lanes
  retain sentinel metadata bits; float areas/RGB use explicit bitcasts. Peakpacked
  old+newfull+newcompact cap256MiB/device binding limits, uniforms separate. Source
  dispatch64side entries, reduction4096cells; shared bounded chunk scheduler, no
  float atomics. Full staged buffers disposed on failure/cancel, committed cache
  replaced only after completion. Camera/angle/samples reuse lighting; seed/light/
  shadow/budget/source edits invalidate. Exposes memory/dispatch/readback/bake stats.
- Design doc updated to record owner authorization/choices; SPEC0190 spike notes
  preceded code and independent review approved amended deterministic frontier,
  camera-independent bake, peak budget and scoped subdivision criteria. Reviewer
  final static conformance approved; no correctness blockers.
- /tmp/normal-final.json native NVIDIA Pascal PASS both28case actual-WGSL variants
  plus UI/cache/invalid-settings/camera/resolution/active mapped denoise/cachedshadow/
  unchanged baseline/nativeBALL/in-flight cancellation. Actual mapped-light hash
  differs from matched one-bounce; Boxes1.6 maps3clusters22tris. Fixtures cover
  weighted constant RGB, analytic source bake, throughput once, nearest blocker,
  delta-event exact fallback, allocation failure preserves committed cache.
- /tmp/normal-map-final-check.log SwiftShader PASS28cases/loop plus lifecycle,
  including area scaling and original baseline fingerprint. Native final repeats
  the same fixtures and active mapped denoise; no uncaptured validation errors.
- /tmp/normal-benchmark.json native NVIDIA Pascal128x96 exploratory comparison,
  64samples/two seeds vs noisy1024sample matching one-bounce, raw stable diffuse
  records (filter output unused). Dense diffuse/mirror scenes map10565clusters /
  455037triangles. Nonmirror rRMSE .11445→.11216(4)/.11223(8), meanbias about-.83/
  -.87%. Planarmirror rRMSE2.03851→2.03828; outliers50/58 unchanged bothgrids,
  maxima1.1936→1.1921;2176–2188stablepixels changed so cacheactuallyused.
  Reflective tendrils:0clusters/0changedpixels, identical tails, exactfallback.
  Conclusion: limited diffuse error improvement, no meaningful mirrorfirefly fix.
- Dense bake29–30s wall/~24–25sGPU plusCPU build .5–1.8s/firstcompile. Persistent
  cache7.22/22.70MiB (4/8); new stagedscratch47.37/93.80MiB; packed old/new overlap
  reached116.49MiB. Source-warm timings too variable/limited for speedupclaim;
  bake dominates single render. Rawtotal/indirect PNGs inspected and nearidentical
  mirror specks remain. README/design notes record metrics/reference/bias/costs.
- Final focused checks PASS: spike typecheck, Biome180files, speclint28/305,
  diffcheck, normaldata/area/limits, olddiffusesummary, denoisesource and chunkchecks.
  No newIDs/API/core/production-status changes; nofullsuiteperowner.
- Test harness note: old polling cancellation check could miss phase handoff and
  was superseded/aborted in its own isolated Chrome profile. Current test intercepts
  source queue submission and disposes via microtask, restores prototype in finally.
- Next: owner evaluate optionalmode. Before extending this, separately measure/
  address mirror-mediated transport rather than increasing normal-map resolution.
  Preprocessing representative sampling is another possible future cost experiment,
  not implemented. No commits/push/reset; preserve all prior dirty work.

### Previous work — hemisphere command chunks (2026-11-25)

- Added default-on hemisphereBatching checkbox, serial adaptive1..8dispatch chunks,
  starting1per phase and targeting20ms. Existing per-dispatch query/triangle caps
  and shaders unchanged. Unique aligned parameter slots; ordered atlas render/reduce;
  sum separate timestamp intervals, one completion/read per chunk, no reads profiling
  off. Yield/check revision each enabled chunk; off retains16dispatch yield cadence.
- Source and geometry caches ignore scheduling; view key includes flag for explicit
  A/B view rebake. Source/map dispatch/submission/readback stats separate; existing
  completedBatches remains logical dispatches. Fixed partial atlas allocation cleanup
  (destroy color when subsequent depth allocation throws). No core/API/new IDs.
- Owner-authorized SPEC0190 spike notes preceded code and independent review approved.
  Native /tmp/chunks-check.json PASS14profile/projection/visibility combinations,
  cold/warm source/view hashes, actual submissions/reads, UI/invalid/sample/isolate,
  partial dimensions/cancellation cleanup. /tmp/chunks-fixture.json PASS both-loop
  radiometry and both allocation-failure regressions. Frozen pre-change snapshot
  /tmp/hemi-before-chunks.json vs current all7cold-source hashes exact:
  /tmp/chunks-{frozen,current}.json. Pure scheduler checks PASS ordering/alignment,
  BigInt timing intervals, bounded single-flight adaptation/cancellation.
- Native source-profile-on /tmp/chunks-source.json PASS25logical source dispatches,
  submits/reads25→9, exact hash. Independent final conformance approved no findings.
- Sequential native dense256x192,pyramid/coarse/B8/original normals,same65536photons,
 3warm rebakes: ray8wall profilingoff2.901→.592s,on3.125→.691s;ray16off2.997→.981s,
  on3.788→1.127s. Profiled rayGPU.314→.312s/.781→.776s; submits/reads768→97.
  Raster wall off3.783→2.746s/4.925→2.918s,on3.549→2.435s/3.722→2.504s.
  RasterGPU increased18–19%, so improvement is wall/host overhead, not kernel speed.
  All paired hashes exact; no concurrent GPU verification. Artifacts
  /tmp/chunks-benchmark.json profile:false rows ONLY; initial timing=off session
  had no device timestamps, discard its profile:true rows. Corrected timestamp-on
  /tmp/chunks-benchmark-profile.json PASS and helper now rejects missing reads.
- Final focused checks PASS: spike typecheck, Biome172files, spec lint28/305,
  git diff --check and pure scheduler checks. Full library suite intentionally not
  run per owner. Production SPEC0190 stays Draft; no new requirement IDs/status.
- Next: owner evaluate default-on batching in normal browser/hardware. Retain
  current lighting/geometry approximations; further kernel changes need a new scope.
- Prior PreparingWebGPU follow-up: owner supplied file://wsl.localhost/.../main.ts
  dynamic import error. Use HTTP dev URL http://localhost:5175/spikes/webgpu-pathtracer/.
  Earlier inline bootstrap/startup diagnostics remain; file URLs cannot serve Vite TS.
- Preserve all pre-existing dirty work; no commit/push/reset. No full suite per owner.

### Previous work — BVH-ray hemisphere visibility (2026-11-25)

- Owner authorized ray queries instead of triangle projection. Added internal
  hemisphereVisibility raster/rays(default raster), UI Pyramid visibility. Initial
  rays requirespyramid8/16; otherUIprojectionsrestore raster,invalidAPIrejects.
  NoClipfeaturedevicesfallbacktopyramid/rays whenselectinghemisphere; no raster
  graphics/atlas createdinraymode. Existing raster/defaults/modules unchanged.
- SPEC0190 notes precededimplementation; independent spec/staticconformance approved.
  New hemisphere-rays.wgsl one64lane workgroup/receiver, fixed-weight quadrature,
  deterministic shared reduction(no atomics), barriersoutsidevalid/lanepredicates.
  Nearestprimaryray usesexistingpatchBVH,EPSradialnear,1e-6edgeallowance. Same
  pyramidbasis/table,normal-side4EPSorigin,missENV,cachedside/material/sourcebanks.
  Checked shader hooks cloneclosest/color andsharedphoton/isolate finalization,
  leaving oldshaderstrings unchanged. Secondary primaryhit reusedifsameorigin,
  otherwiseexistinghelper; samebudget/tint/emitterexclude, no newlightpathclasses.
- Raycompute cachelazyphotonbool,groupno texture,4096Buniformsamepyramidtable,
  no color/depth atlas. Source/BVH retainedacrossvisibility,viewkeyincludesrayonly;
  samples/isolate reuseview. Outputstill32B/pixel; warm8scratch81920Bless. Capture
  andfourcamera-center sharingunchanged; BALLstillselectedgeometrytessellation.
- Initial4096querycap caused16x163072submits at256 vs768raster,raywall11.56sBoxes/
  12.62stendrils. Measuredthenamendedbeforecode: querytiers16384<=20kpatches,
  4096<=200k,512above,max64receivers. CPUhelperthresholdchecksPASS,16now64receivers/
  batchand768submits. Kernelunchanged,all8savedPNGsbitexactafterbatchchange.
- NativeNVIDIAPascal256x192/B8/isolate/16samples,originalnormalssampling4,3warm
  rebakes,no concurrentverification: Boxes source28 GPU raster/rays8=.222/.080s,
  16=.354/.214; wall3.024/2.924 and2.982/2.846. Densecoarseplanarmirrors+65536same
  photons GPU8=2.263/.418s,16=2.316/.965; wall4.160/2.907 and4.338/3.188. Limited
  adaptermedians,wait/readbackoverheaddominateswall,notuniversal/whole-rendercost.
  Artifacts /tmp/hemi-ray-benchmark.json(+PNGlabels),initial -before-batching.json.
- RayvsprojectionisolatedRGBdifference(notgroundtrutherror): Boxes8/.90%,16/.28%;
  dense1.18%/.60%;zerobrightoutliers. Inspectednear-identicalimages;source/angular/
  contactartifactsremain. Raysavoidclipping/seamguardbutfiniteintersectionprecision,
  lowquadratureandcachedsource-lightingbiaspersist. No fullsource-denseGPUbenchmark.
- /tmp/hemi-ray-final.{json,log} PASSbothloopsray64cases(environment,nearest,side,
  samplealignedsharededge/overdispatch,floor/near,material/secondary,budget/photon/
  map-only/invalidreceiver);oldraster72/6/12/14/bounds/source2/normal3/cleanup both.
  Finalupdated-batchinglifecycle PASSlazy/noatlas/memory/cachereuse/deterministic
  restore/UIinvalid+switch/source28/secondary/photon/activebakedispose. Featureoff
  /tmp/hemi-ray-noclip.{json,log} PASSfallback/rejectraster/graphics[],beforebatch
  tuning; kernelunchanged. Original62cases retained /tmp/hemi-ray-fixtures.json.
- /tmp/hemi-ray-legacy-{frozen,current}.json exactoldmoduleSHA andRGBhashescube/fish.
  GPUtimingsvariedevenidenticalcode(cube2.75->3.76s,fish1.75->1.62s); no causal
  oldmodespeedclaim. Dual-servernavigationharnesstimeoutresolvedbyseparatesequential
  processes; onlypassedartifactsusedforevidence. No GPUload fromotherchecks.
- Focused Biome168/CPUgrid+batches/source/spec28/305/diffcheck pass; finaltypecheck
  confirmedatclosure. No fullsuiteperowner; no core/API/newIDs/statuspromotion.
  Spec0190remainsDraft. Allpreexistingdirtyworkpreserved,no commit/push/reset.
  Nextowner-directed: tryrayvisibility; do not automaticallystartlightinginterpolation
  orchangeprojectiondefault. Profilingwaits/sourcecachequalityarestillseparatecosts.

### Previous work — source hemisphere geometry (2026-11-24)

- Owner requested actual source geometry. Added Indirect geometry source option;
  skipsBVHcollapse/subdivision, preserves source positions/winding/material and
  averagedvertexcolor. Flat cachedlighting remains; originalnormalssamples optional.
  BALL exception fixed224triangle tessellation, noextrasubdivision. UIlabels exception
  anddisablesextent; extentcanonicalized0in sourcegeometrykey, so view/source caches
  ignoreextent. Projection/mapresolution/defaults unchanged. SPEC0190 precededcode;
  independent spec/staticconformance review. No core/API/newIDs/productionstatus.
- Sourcebuilder skipsunusedsummaryarrays/calculation. Existingproxycap200k unchanged;
  rendererpassesactual minGPUbufferlimits/240 capacityonlysource. Earlyinputcheck and
  peremitguard(forBALLexpansion), no silenttruncation. Source-onlybatch limits target
  5m submittedvertices (cube15,pyr12,fish6 pertriangle), min1receiver; verydensefull
  source remains optin/expensive, notbenchmarkedonGPU. Oldshaders/batchingunchanged.
- source-geometry-check PASS exactvtx/winding, varyingvertexRGBaveragebothmaterials,
  flatnormals, nocolllapse/split,extentindependence,cancel,trianglecap,BALL224 +223cap
  rejection. Existinghemisphere-data-check PASS clustering/subdivision/BALL/cancel.
  Native /tmp/source-geometry.{json,log} PASS Boxes28source/diffusetriangles across
  cube/fisheye/bounds/pyramid, finitepositiveisolateRGB,source/detailviewreuse,
  disabledsourceextent, restoresmedium6784patches andenabledextent. Initialnative
  test B4invalid was correctedB8, no implementation issue. No fulldensesourceGPUrun.
- Focused lint166/typecheck/spec28/305/diffcheckPASS. Independent conformance
  approved. Preserveallprior dirtywork; no commit/push/reset. No fullsuite
  perowner. Nextowner-directed evaluate Source triangles and cachedlighting tradeoff.

### Previous work — pyramidal hemisphere experiment (2026-11-24)

- Owner authorized upper-octahedron alternative with performance emphasis. Added
  projection “Pyramid · weighted hemisphere” / pyramid,8x8 or16x16. Four hardware-
  clipped sign sectors share full square;3vertices/triangle,4instances/receiver;
  implicit EPS/w depth. No quad/per-cell triangle tests or curve tessellation.
  Fixed22.5deg tangentbasis consistent in projection/secondary reconstruction.
- SPEC0190 experimental notes preceded code; independent spec/static conformance
  approved. Shared hemisphere-projection.ts has projection union and CPU4096B
  uniform grid:64/256unitdirections, weights z/|q|^4 normalizedPI,textureY inverted.
  Midpointquadrature,not unbiased. Table scratch allocatedonlypyramid anddestroyed
  aftermap; no per-pixel/cache/storage-binding expansion. Old WGSL file unchanged.
- New hemisphere-pyramid.wgsl appendedonlypyramidmodules. Checked hook replaces
  integrationloop only, reusing exact photon/isolate/budget finalization and cached
  patchcolor fragment. Oldfragmentparams extra.y0 disablescirclemask forpyramid;
  newreducer reads square directly. Graphics/reducer variants lazy/cache separate;
  reducer keyedby photonbool, graphics reusedacrossphoton/isolate. Source/view keys
  existingprojectioninvalidation. NativeBALL supported,sceneselectresetsindirect
  mode, so explicitly selecthemisphere afterswitching asusual. Defaultsunchanged.
- Native directedtests bothloops PASS72radiometry(incl24pyramid photon/budgets),
  6legacyraster,12conservative,14pyramidfloor/near/behind/seam/two-color/depth,
  source2/originalnormal3/bounds/clipping/allocation. CPU analyticgridPASS mapping,
  normalization,symmetry,floorhalf,cosinemoment. /tmp/pyramid-fixtures.{json,log}.
- Numericalfinding: sectorseams crosssamplecenters;1e-4*w overlapleftcracks;1e-3*w
  passesordinary8/16fixtures. z/near staystrict; guard is angularapproximation.
  Retainedextremescale diagnostics(finite output,notvisibilityguarantees): rawplane
  extent1000/floorheight.001 yields+4.9%/-12.6%floorlight at8/16;extent100/near1e-7
  leaks. Runtime diffuseproxies subdividedmaxedge.6; do not claim arbitraryscale
  precision. SpecandREADMEdocumentlimitation; existingcoveragecases unchanged.
- NativeNVIDIA Pascal256x192/B8/16spp,2warmbakes/case; no concurrentverification.
  Fulltendrils+planarmirrors GPUmapseconds straight8=1.866,cube8=3.192,bounds8=3.174,
  pyramid8=2.421,pyramid16=2.339; walls4.288/5.090/5.357/5.068/4.619. Pyramid is
  slowerstraight, fastercube/boundsdense;16slightlyfaster8isvariance,notadvantage.
  BoxesGPU.847/1.749/1.266/1.295/1.503; pyramid8 slightlyslowerbounds8here.
  /tmp/pyramid-quality.{json,log}, full/isolatePNGsprefix. Coldphasesrecordedseparate.
- QualityboxesRMSE4.894/4.712/4.609/4.706/4.566%against1024spppaths. Denseuses
  same65536photoncache inreference/maps; globalerrors~.387%, brightemitterweights
  metric strongly. Zerooutliersall. Inspectedimages:floorbaseimprovedvsstraight,
  broadangular/contactartifacts andbrightnessdeficitremain. Defaultstraight8kept.
- Nativefrozen/currentregression /tmp/pyramid-regression.{json,log}: oldGPUmodule
  hashes andRGBSHAexactidentical. IdenticalshaderGPUtimingsstillvaried(cube4.76->
  2.99s,fish2.12->1.59s), notanoptimizationclaim. Moduleidentitydemonstratesnewshader
  codeexcludedfromoldpaths; descriptorsshowlazynewselection. Old source preserved.
- /tmp/pyramid-lifecycle.{json,log} PASSsecondary48withrotatedbasis,graphicslazy1old
  then1pyramid,source/viewreuse,isolate/photon/secondary/mapsize,BALL,extra4096Bpeak,
  unchanged393216Bview at128x96,zero retainedscratch,activebakedisposal. Typecheck,
  Biome164files,speclint28/305,diffcheckPASS. No fullsuiteperowner. No core/API/newIDs
  orproductionstatuschange;spec0190Draft. Preserveallprior dirtywork; no commit/push/
  reset. Nextowner-directed assessnewoptionalprojection/scale limits; do not start
  additionaloptimization automatically or infer universalperformance superiority.

### Previous work — hemisphere performance isolation (2026-11-24)

- Owner reported old hemisphere modes slower after conservative coverage change.
  Found eager compilation of both graphics variants and runtime coverage branches
  in shared legacy vertex/fragment code. SPEC0190 experimental notes preceded fix;
  independent spec and static conformance review approved. HEMI_COVERAGE overrides
  both graphics stages: false for cube/straight, true for coverage. Old fragment
  implicit depth unchanged. Graphics variants compiled lazily/cached by bool,
  independently of photon/isolate compute variants; cache cleared on disposal.
  Shared compute/source/view keys, defaults, geometry and transport unchanged.
- Added hemisphere-isolation-client.mjs: audits actual GPUDevice pipeline
  descriptors/counts, projection/photon/isolate graphics reuse, source-warm view
  rebakes, sample/view reuse and exact radiance hashes. Legacy fixture stages now
  explicitfalse, coverage explicittrue. Existing expected coverage/depth unchanged.
- Native sequential3way diagnostic frozen prior/coverage-stripped/fixed: all hashes
  identical per projection across4rebakes, sourcewarm, viewnotreused. Fixed counts
  exactlyone old compile first, coverage onlyonselect; photon/isolate toggles no
  duplicategraphics. /tmp/hemi-isolation-native.{json,log}. Wallmedians cube4.92->4.22s,
  fisheye3.82->3.18s; strippedbaseline noisy/slower so no general speedup assertion.
- Native reverseorder timestamp run fixedthenprior,2warm rebakes/projection:
  GPUmap cube2.895->2.435s(-15.9%), fisheye1.905->1.420s(-25.4%); exacthashes also
  match profiledoff. /tmp/hemi-isolation-gpu.{json,log}. Single adapter/run, host/
  driver variance; compile duration also varied, testedcounts are reliable gate.
  No other verification ran concurrently with either performance experiment.
- Native focused specialization fixtures PASS bothloops:48reducer/6legacyraster/
  12coverage/bounds/2source/3normal/cleanup/clipping each. Coverage lifecycle PASS
  projection/source reuse, sample/view reuse, invalidreject and activebakedisposal.
  /tmp/modeler-isolation-verify.{json,log}. Typecheck, Biome161files, spec28/305 and
  diffcheck PASS. Independent final conformance approved; focused suite only.
  No fullsuite per owner; no core/API/newIDs/production status change. All prior
  dirtywork preserved; no commit/push/reset. Nextowner-directed: assess their scene
  after reload; cached sample accumulation was not changed by this isolation fix.

### Previous work — conservative fisheye coverage (2026-11-24)

- Owner authorized avoiding straight fisheye triangle footprint loss without curve
  tessellation. Added optional projection “Fisheye · conservative coverage” /
  fisheye-bounds. Straight fisheye8 default and cube preserved. Sphere direction-cone
  bounds form one quad/triangle/receiver, one-cell padding; inside-sphere full disk,
  behind-sphere cull. Fragment reconstructs cosine-disk direction, tests that one
  triangle, writes exact radial reverse depth. No scene traversal per cell. Source
  lighting, source geometry, map cache layout, isolate/budget/photon rules unchanged.
- SPEC0190 experimental notes preceded code; independent coverage review approved.
  Separate fragment pipeline preserves original modes’ implicit depth/early tests.
  Refactored shared triangle helper; native GPU exposed one missing shared-edge
  cell in unchanged depth fixture. Local coverage alone allows1e-6 barycentric
  tolerance, BVH/secondary passes0. Native fixture now passes exact expectations.
- GPU fixtures:48reducer/6oldraster/12coverage cases, conservative GPU bounds,
  2source/3normal/clipping/allocation. Floor heights.001/.05/.5 restore26/52cells at8
  and104/208at16. Native /tmp/modeler-coverage-verify.{json,log} PASS incl full dense
  tendrils-mirrors128x96 finitepositiveRGB, threeprojections/source reuse, sample/view
  reuse, unknownprojection rejection, activeview disposal and zero retained scratch.
- Native dense455052source triangles ->6214diffuse patches+4mirror proxies: coverage
  setup3.687s vsstraight1.065s, single-run. Coverage improves projection correctness
  but wider quad overdraw/local intersections cost substantially more on dense scene.
- Native boxes256x192/16spp/B8 fixedcamera: inspected isolated images show brighter
  lower-box contribution closer to cube; structured artifacts/contact bias remain.
  Quality comparison /tmp/modeler-coverage-quality.{json,log}, PNGs sameprefix.
  README records measured timings/RMSE, limitations and comparison instructions.
- Both software loop modes pass final coverage fixtures, log
  /tmp/coverage-final-gpu.log. Secondary48cases PASS native
  /tmp/modeler-coverage-secondary.{json,log}; additional software secondary rerun
  timed out at browser startup under concurrent verification, before assertions.
  Earlier software secondary48PASS remains /tmp/coverage-secondary.log.
  Independent final conformance review approves local
  roundoff guard and native fixtures/cache/disposal. Spike lint/typecheck/spec-lint/
  diffcheck pass; no fullsuite per owner.
  Production spec0190 remains Draft, no core/API/newIDs. All preexisting dirtywork
  preserved, including unrelated nativeBALL/core/spec/tests/usermisc. No commit,
  push/reset; overlapping dirty prerequisites make isolation unsafe. Next owner-
  directed: assess coverage quality versus cost; do not claim all darkening fixed.

### Previous work — hemisphere map isolate view (2026-11-24)

- Owner requested isolate view for map-light contribution. Added hemisphereIsolate
  checkbox, defaultoff, enabled onlyfor hemisphere-maps. Shows integrated mapRGB
  after receiveralbedo/PI and camera-prefix throughput/tint, excluding directlight,
  environment/emitter camera images and separate receiver photoncaustics. Includes
  sourcepatch illumination (including sourcephotons) and enabled planar secondary.
  Missing/invalid/depthmismatched/budget-ineligible paths black. Raw disk visualization
  is not this mode. Four actual cameraAA rays and center-map sharing unchanged.
- SPEC0190 notes preceded code; independent spec/conformance approved. Store original
  combined irradiance firstpixelbank and map-only irradiance secondbank, captured
  before adding receiver photons. Initialize secondbankzero per receiver;32B/pixel
  total now, no extra binding. Source/view keys exclude isolate; render pipeline
  variants compiled/cached perbool and clearedondispose. Source/full output unchanged.
- GPU knowncontributionfixtures16cases PASS full/mapRGB,albedo,prefix tint,env/mirror
  env/visibleemitterblack,missing/nonzeromismatch/budget. Existing hemispherebothloops
  48reducercases now assertsecondbank map-onlyexcludesphoton +zero invalid/budget,
  with6raster,2oldsource,3originalnormal,clipping,allocationcleanup PASS. Logs
  /tmp/hemi-isolate-{gpu-final,regression-final}.log. Native65x49 fisheye/cube isolate,
 32Boddindexing,finite/nonzeroRGB,subset fullchannels,cachereuse and exactfullpixel
  restoration PASS /tmp/modeler-isolate-verify.{json,log}; nativeanalytic run12cases
  predates extra4software emitter/mismatch cases. Latestnative recheckexcludesalpha
  frompositiveRGBassertion; itslogendsPASS. No fullsuiteperownerpreference.
- Typecheck/Biome159files/spec28/305/diffcheckPASS. READMEcurrentmemory32B updated,
  operationalusage and exclusionsemantics documented. Scene-maps/hemisphere browser
  bytechecks updated16->32; receiver48B guardstilldominates. No core/DSL/API/IDs or
  production status changes. Preserveallpreexistingdirtywork,no commit/push/reset.
- Next owner-directed: useisolate to inspectdarkregions/coarse selfocclusion. Isolate
  doesn'trepairlighting; it separatescachecontribution fromdirect/receivercaustics.

### Previous work — original-surface normal lighting (2026-11-24)

- Owner authorized trying original/interpolated normals on unchanged coarse map
  geometry. Added hemisphereOriginalNormals boolean/checkbox, defaultoff, four
  original-surface source samples instead of one proxycentroid. This is cached
  patch-lighting variant, not per-receiver normal G-buffer. SPEC0190 experimental
  notes preceded code, independent spec/conformance review. No core/API/IDs/status.
- Proxy topology/positions/color remain unchanged. Collapsed diffuse clusters use
  deterministic equal-areaCDF four originaltrianglecentroids with normalized
  interpolatedoriginalnormals. Single/subdivided patches use four interior bary
  points and interpolated normals;BALL samples project toanalytic sphere. Shade
  each sample individually then averageRGB. Original geom normals handle shadows;
  shadingnormalfallbackgeom/hemispherealignment. Two-sided orientation aligned to
  requestedproxyside; averagedalbedo retained. This is angular/areaapprox, no energy
  conservation equivalence. CDFscan yields every4096nodes and checksrevision.
- Source lighting and view rebuild on toggle; camera/projection/map/samples reuse
  source afterbake. ExtraGPU sampledata temporary using lightingreceiverbinding1;
  capture stillusespixelreceiverbuffer, no extraGPUbindings/normalmaps. CPU sample
  table retainedwithgeometrycut. Originaloffdefault andotherexperiments unchanged.
- CPU original-normals-check PASS unchangedproxies,4*.25weights,real provenance,
  deterministicCDF,unit/interpolated/zerofallback/BALLradialnormals andCDFcancel.
  Actual GPU sameposition/flatcos1/tilt.5/mixed.75 (notnormalizedmeannormal.866) and
  backsidezero PASS bothloops, plus existing48reducer/raster/source/clip/alloc cases.
  Evidence /tmp/original-normals-gpu-final.log; sourceCases metadata counts old2,
  originalNormalCases3 addedafterthatlog without behaviorchange. Native source/view
  invalidation/cache reuse,unchangedcounts,exactoffpixels andactivebakedisposalPASS
  /tmp/modeler-original-verify.{json,log}.Typecheck/Biome156/spec28/305/diffcheckPASS.
  Fullsuite excludedperowner. Prior geometry/secondaryCPU checks remain valid.
- Nativefull diffuse tendrils+planarmirrors256x192,16spp/B8,fisheye16/coarse,
  65kphotons/radius.2,secondaryoff: proxymean.2902416 ->original.2899651,
  reference1024sppmean.300296. RMSE.7318%->.7405%,outliers0both. Sourcewall.80->2.47s;
  visuallysubtle andslightlydarker, notbrightnessrecovery. Cubeoriginalmean.291709/
  error.7301% butprojectionchanged. Allsingle-run timingsvariable. Originalstays
  off; thisdoesn'truleoutbetterorientationaggregation orpertexel normalshading.
  Metrics /tmp/modeler-original-quality.json; inspected -proxy/-original.png.
- READMEusage/method/limitations/negativefinding recorded. Preserve allpreexisting
  dirtycore/nativeBALL/spec/tests/usermisc; no commit/push/reset. Nextowner-directed,
  investigatecoarsevisibility/sourceangularaggregation ormatchedpathscope; don't
  claim normal hypothesis disproven by limited4sample implementation.

### Previous work — optional planar secondary diffuse light (2026-11-24)

- Owner authorized recovering hemisphere-map mirror-reflected cached diffuse/env
  light. Added default-off hemisphereMirrors checkbox, supported planar-panel scenes
  without reflective tendrils; requires mesh-photons, resets on scene change. Native
  BALL mirrors/secondmirror stay black in this pass. Spec notes preceded code;
  independent spec/conformance review approved. Spike-only,no core/API/new IDs.
- Mark finite panel proxy corners using plane+triangle-containment tests/tint. Pack
  proxy BVHnodes/indices into one extra buffer sharing patch lighting (<=8storage).
  Raster negative-alpha mask identifies marked mirror cells; reducer traces proxy
  firstleg, one planar reflection, then cached outgoing diffuse patch RGB or ENV.
  Tint once. Reflected emitter before target is excluded (even zero photon estimate),
  emitter behind diffuse target does not suppress target. B>=d+3; sourcebankmaxB-d-4.
  Camera/full shadow/photon geometry unchanged. Geometry/normal/coverage/source-cache
  approximations remain; no stochastic diffuse continuation or second mirror.
- Toggle changes viewkey only, source/tree retained; samples reuse view. Tree counted
  in sourceBytes and secondaryBytes. Review caught/fixed tree retained-buffer cleanup
  exclusion. Tree survives prepared views and is destroyed on dispose; scratchclean.
- CPU secondary-data-check PASS finite metadata/tint/coplanar outside/tree layout;
  GPU secondary-fixtures48cases PASS prefix depths0/2,budgets2/3/5/8,tint/sourcebanks,
  finite miss,env,secondmirror,emitter before/behind receiver target. Existing
  hemisphere bothloops48reducer/raster/power/clip/allocationcleanupPASS. Evidence
  /tmp/secondary-fixtures-final.log,/tmp/secondary-base-gpu.log. Native48fixtures,
  toggle source reuse/view invalidation,sample reuse,exactoffpixels and active
  disposal/treebytes0 PASS /tmp/modeler-secondary-verify.{json,log}.
- Native NVIDIA diffusefulltendrils+planarmirrors256x192,16spp/B8,fisheye16/coarse,
  65kphotons/radius.2: offmean.2902416,on.2905334,reference1024sppmean.300296;
  relativeRGBRMSE.7318%->.7295%,outliers0both. Only~3%of missingmeanenergy recovered.
  Mapwall3.56s->9.46s;single-run timingsvariable. Cubeonmean.292316,error.7327%,
  but projection alsochanged. Inspected /tmp/modeler-secondary-quality-{base,
  secondary}.png; metrics corresponding.json/log. Visualgain subtle,notnewdefault.
- READMEusage/limitations/resultsupdated. Spike typecheck/Biome154files/spec28/305/
  diffcheckPASS; fullsuiteexcludedperowner. Next owner-directed; this targeted
  missingclass doesn'texplainmajority remainingdarkening. Preserve existingdirty
  core/nativeBALL/spec/tests/user misc; no commit/push/reset.

### Previous work — hemisphere maps across all built-in scenes (2026-11-24)

- Owner requested other scenes. Removed hemisphere-only BALL/dense diffuse20k
  guards; kept other experimental mode restrictions. Indirect builder now supports
  homogeneous diffuse BVH clusters with area-weighted RGB/coherent patches or box
  fallback, never mixing diffuse/mirror. NativeBALLs get deterministic8x16 outward
  proxy spheres (224nondegenerate triangles before diffuse subdivision), bypass
  collapse. Camera/shadow/photon analytic BALLs and fullgeometry remain unchanged.
- UI enables maps across all17scenes, auto-selects Mesh photons for mirrors OR
  mirrorBALLs, paths for ordinary diffuse. Scene changes still restore references.
  One pixel-frequency map and existing photon/budget/cancellation caches preserved;
  BALL construction yields/checks revision every4balls.200kproxy/device caps remain.
- SPEC0190 experimental notes preceded code; independent spec/conformance approved.
  No core/DSL/API/IDs/production status changes. CPUchecks PASS inclcolor weighting,
  no material merge, BALL radius/center/color,224count,outward normals,cluster bounds,
  prior determinism/cancel. Native NVIDIA fisheye8x8/64x48 rendered finite nonzero
  images for all17scenes, verifies controls/auto mode,16Bpixelcache andscratchcleanup.
  Full diffuse tendrils455048source ->6214diffuse patches;64BALL mirror crowd uses
  14336mirror proxy triangles. Evidence /tmp/modeler-scene-maps.json and native.log;
  scene-maps-client.mjs reproduces browsermatrix. Typecheck/lint/spec/diff checks
  pass; no fullsuite perowner. Geometry/color/area proxy biases documented; no new
  performance/accuracy claim from finite-render smoke matrix.
- Native helper files from prior sessions absent; recreated isolated temporary
  Chrome profile/CDP+Vite helper in/tmp, cleanupfinally completed. No unrelated
  browser touched. Preserve preexistingdirty core/nativeBALL/spec/test/user misc.
  No commit/push/reset. Next owner-directed, e.g. quality comparisons on diffuse
  scenes; existing outputs deliberately approximate coarse diffuse geometry.

### Previous work — pixel-frequency hemisphere maps (2026-11-23)

- Owner requested no subpixel diffuse maps. Cube/fisheye now capture one pixel-center
  receiver and share its cached indirect irradiance across four actual camera rays.
  Camera direct lighting, geometry and mirror AA retain their own rays. CacheRGB+w
  depth+1 (zero invalid),16B/pixel, receiver scratch48B/pixel; camera-prefix depth
  mismatch skips indirect to preserve budget. Same-depth surface edges can leak/
  darken and center misses omit indirect; no stochastic fallback or neighbor sharing.
- SPEC0190 notes preceded code, independent review approved. Spike only, no new IDs/
  core/API or production status. Checked center-camera helper separate from four-ray
  render helper; pixel-only lookup. One capture layer,total=width*height. Source
  lighting cache unchanged. Device preflights/cleanup fixture updated192->48.
- CPU pixel-map-check hooks PASS; GPU bothloops48projection/photon/present/missing
  receiver radiometry+explicitdepth markers,6raster budget,2sourcepower,clipwitness
  and allocation cleanup PASS. Native fixture/cache reuse/cancellation and full
  reflective scene rendering PASS. Artifacts /tmp/modeler-pixel-map-{fixtures,
  browser,benchmark}.json, gpu-final.log,native.log. Typecheck/Biome148files,
  spec lint28/305,diffcheck PASS. No fullsuite per owner preference.
- Native128x96 full scene map batches768->192,cache786432->196608bytes. Map setup
  cube8/16 2.09/2.08s,fisheye8/16 1.55/5.50s. Timingsvariable,no fixedspeedfactor
  claim. Outliers0allcases;fisheye16mean.32331 vsprevious.32516 (~.57%lower),
  finitepathreference.34944; additional pixel-frequency bias documented. README
  currentbehavior updated; older four-map measurements labeled historical.
- Existing dirty core/spec/nativeBALL/user misc preserved. No commit/push/reset.
  Next owner-directed; pixel-frequency approximation is intentional, no subpixel
  map fallback introduced. Prior per-hit/fisheye lifecycle remains unchanged.

### Previous work — direct fisheye projection (2026-11-23)

- Owner explicitly accepts straight projected triangle edges and one total8x8/16x16
  hemisphere map, no adaptive subdivision. Added hemisphereProjection cube/fisheye,
  selector, cube default/control. Experimental SPEC-0190 notes precede code;
  independent spec/conformance review approved. Production Draft, no IDs/core/API.
- Fisheye clips local triangle to z>=.0001 before normalization, emits <=2triangle
  fan with straight disk edges; approximate interpolated near/max(distance,near)
  radial reverse-Z. Out-of-disk discard; direct cosine-disk reduction. One tile per
  receiver in8x8tile atlas vscube20x16, fivefold fewer scratch texels. Source lighting/
  photons shared; projection invalidates only view. Same four camera positions,
  photon budgets/path partition, bounded batches/cancellation as previous work.
- Focused software GPU fixtures PASS bothloops:32projection/photon radiometry/bank
  cases, fisheye all-behind/one/two crossings/through-origin finite vertex witnesses,
  existing6raster/source-budget,2source-lighting and allocation cleanup. Native
  fixtures PASS (16reducer cases predating expansion, plusfisheyewitnesses); native
  actual raster/full455056triangle scene8/16map benchmark verifies finite output,
  unchanged source cache acrossprojection/sizes and warm-view sample reuse. Logs
  /tmp/modeler-fisheye-check-final.log, native.log and fixtures/benchmark.json.
- Native NVIDIA Pascal128x96,16spp/B8/seed0: cube8map13.06s wall/11.25sGPU,
  cube16 32.65/30.63s;fisheye8 14.52/11.29s, fisheye16 6.19/3.56s. Timingsvariable,
  no consistent speedclaim (8didn'timprove). Mean16fish.32516 vscube.32837 (~1%
  lower),finite1024sppreference.34944. RMSE1.23%vs1.17%;outliers0both. Warm64spp
  257ms. Accepted straight coverage/depth errors may miss disk center for large
  enclosing triangles; sourcecache/physical fullray geometry unchanged.
- Spike typecheck/Biome147files/spec lint28specs305IDs/diffcheck pass. Fullsuite
  skipped per owner; oldcube analytic controls retained. README documents usage,
  approximation and comparison. Next owner-directed, possibly repeat timings or
  inspect coverage; no tessellation silently added against owner preference.
- Files changed hemisphere.wgsl/hemispheres.ts/main/index plusGPUfixtures,
  fisheye-client.mjs anddocs. Preserve all prior dirty work; no commit/push/reset.

### Previous work — per-hit hemisphere raster maps (2026-11-23)

- Owner authorized replacing expensive stochastic diffuse continuation with coarse
  per-pixel hemisphere maps and exploring geometry/lighting simplification. Added
  optional hemisphere-maps indirect mode, default paths unchanged. SPEC-0190
  experimental notes preceded code and received independent spec/conformance review;
  production remains Draft, no new requirement IDs/core/DSL/API changes. Full
  library suite intentionally excluded per owner; legacy and shadow atlas untouched.
- New hemisphere-data.ts/source.ts/hemisphere.wgsl/hemispheres.ts plus CPU, actual
  GPU fixtures and browser/benchmark clients. Full original geometry/BVH handles
  camera/mirror/shadow/photon intersections. Indirect-only cut collapses mirror-
  homogeneous clusters by largest AABB edge (.4/.2) into boxes or oriented rectangles
  for normal coherence >=.9. Mixed-material nodes descend. Diffuse source surfaces
  split to max edge .6/.3, cache flat-normal centroid lighting separately per side:
  16 fixed light strata with full-BVH visibility, optional photon depth banks.
- Each first diffuse receiver (including camera mirror prefix) rasterizes five
  8/16-pixel cube faces in batches <=64, using hardware clip-distances and reverse-Z.
  Integrate cosine-projected disk as PI*meanRGB, then receiver albedo/PI. Four fixed
  2x2 camera positions match mesh reference. Persist only64B/pixel integrated RGB;
  no stochastic diffuse fallback, no retained per-pixel hemisphere textures.
  Receiver photons and photon-lit diffuse source patches represent disjoint path
  classes; mirror proxy fragments black. Budget filters receiver banks B-d-2 and
  source banks B-d-3. Further diffuse and mirror-reflected diffuse/environment paths
  inside maps omitted initially. Finite quadrature/proxies/photon kernel are biased.
- Controls: Indirect lighting -> Hemisphere maps; UI selects Mesh photons on mirror
  scenes, shadow rays, denoise off. Recommended full reflective preset,128x96,
  16x16,Oriented patches,Coarse.4,8interactions,65kphotons/radius.2. API callers
  explicitly select mode pair. Photon gathering controls disabled (maps own view
  cache); unsupported caustic/shadow choices disabled. NativeBALL, dense nonreflective
  meshes>20k, other/isolated caustic modes, denoise excluded. Device-limit receiver
  scratch rejects before resolution/settings mutation; scene change restores paths.
- Source lighting reuses across camera/resolution/budget/map-size edits; view rebuilds
  for those. Samples-only reuses both. Geometry/light/shadows/seed/photon generation/
  simplification rebuild source. CPU hierarchy/subdivision yields and cancellation
  checks bounded by processed counts. GPU fenced batches check revisions, no partial
  source/view publish; scratch cleaned on cancellation, device rejection, disposal.
  Stats report source/map CPU/GPU/wall, reuse, triangles/memory, setup phase/batches;
  DOM profiling updates only after completion. Source world cache uses existing
  photons.worldState() helper; generic photon gather/reference logic unchanged.
- Focused CPU PASS: hemisphere-data-check material separation, real coherent mirror
  2patch vs12bounds, opposed-normal fallback, bounds, subdivision, determinism and
  initial/mid-subdivision cancellation; old photon-data-check PASS. Actual GPU PASS
  both original/bounded loops in software Chromium and native NVIDIA:16 constant-HDR/
  receiver-bank budget cases,6 real depth-occlusion/source-bank cases,2 cached direct
  power/side cases, plus later-allocation rejection cleans earlier buffers. Final
  software log /tmp/modeler-hemi-check-final.log. Native fixtures artifact
  /tmp/modeler-hemi-native-fixtures.json. Independent conformance approved after
  allocation/yield fixes, conditioned on cleanup fixture which now passes.
- Native original/bounded browser checks PASS: finite output, defaults/control guards,
  samples/world/view reuse, map/budget/camera invalidation, source-mode change,
  active map cancellation with no partial publication, exact reference pixel
  restoration after exit, active disposal. Evidence
  /tmp/modeler-hemi-native-{checks,bounded-checks,disposal,bounded-disposal}.json,
  /tmp/modeler-hemi-native-{final,verify}.log. Last verify rerun checks final UI scene
  reset/guards and completed-phase telemetry fix; log ends PASS.
- Native Chrome157/NVIDIA Pascal, full455056triangles,128x96,16spp/B8 against
  independentseed1024spp finite reference: path outliers108/130, photon59/58,
  coarse16 maps0/0. RelativeRGB RMSE6.12/6.92% ->3.79/3.49% ->1.17/1.15%.
  Map mean .32837/.32858 vs reference .34944 (~6% darker). Report omitted-path,
  geometry/lighting approximation and photon bias, not unbiased firefly elimination.
  Medium recovered little mean (.32883) for far greater cost;8map mean .32789/error
  1.20%. Coarse boxes nearly same quality. Full455056 ->4608diffuse+3245mirrorproxy
  triangles (bounds3485); medium18432+9336. Source1.80MiB/view.75MiB; conservative
  setup allocation estimate6.36MiB includes buffers becoming caches. Coarse setup/
  render5.8–11.2s; medium19.5s; reused64spp249ms. Projection dominates GPU cost,
  8map saved little. No end-to-end speed claim. Bench
  /tmp/modeler-hemi-native-benchmark.json; inspected /tmp/modeler-hemi-native.png.
- Giant eye-plane-crossing triangle fixture exposed SwiftShader side-face clipping
  sensitivity; native passed the original stress case. Bounded complete-plane quads
  pass on both. Documented adapter limitation; no general cross-adapter pixel parity
  claim. Full shadow geometry and scene mirror panels remain exact on native.
- Spike typecheck, Biome146files, spec lint28specs305IDs and whitespace checks pass;
  trace.wgsl byte-identical to /tmp/modeler-hemisphere-baseline. Full suite skipped
  per owner. Next owner-directed: recover omitted reflected-diffuse/multi-bounce
  energy, or reduce redundant projection through culling/spatial reuse; don't claim
  finer geometry alone resolves ~6% mean deficit. README documents usage/evidence.
- Preserve extensive pre-existing dirty core/nativeBALL/spec/tests and user
  misc/diagram-atlas.md. Task baseline /tmp/modeler-hemisphere-baseline. No commits,
  push/reset/history changes; prerequisites overlap earlier uncommitted work. Owned
  native Chrome profiles/Vite clean up in helper finally blocks. Broad software
  scene smoke was stopped for cost; analytic software checks and native full-scene
  checks are the verification evidence, not an uncompleted software render.

### Previous work — scalable mesh photons with up to four reflections (2026-11-23)

- Owner authorized the next photon experiment for full reflective tendrils and
  planar mirrors. New Mesh reference/cache and isolated modes support every
  nondegenerate reflective triangle/native mirror BALL, up to 1,000,000 targets;
  full scene uses all 455,048 mirror targets. Old photon modes retain their cap.
  Default path tracing, geometry, materials, legacy engine and atlas are unchanged.
- SPEC-0190 experimental notes preceded implementation. Typed importance/uniform
  CDF with float32 interval probabilities and GPU binary search avoids per-target
  JS objects/linear GPU selection. CPU construction yields/cancels between chunks;
  GPU bake fences every 1,024 launches. Retain the completed target table across
  seed/photon-budget/gather-radius/index changes; geometry/light/radius invalidate.
- World bake follows at most four consecutive ideal mirrors, multiplies each tint
  once, deposits at first diffuse receiver, normalizes all four depth banks by
  total launches. One buffer/binding, unchanged record size. Per-ray gather filters
  depths by remaining camera budget. First-diffuse substitution suppresses exactly
  the matching emitter paths; later diffuse and longer mirror chains stay traced.
  Cached fixed 2×2 view remains 64 bytes/pixel and includes budget in its mesh key.
- Focused CPU distribution/depth-bank tests PASS, including >1M actual rejection,
  tiny/unequal weights, overlap, initial/mid-build cancellation. Directed actual GPU
  energy/tint fixtures for 1–4 mirrors, depth-5 rejection, binary boundaries and
  path-class/prefix/budget cases PASS. Earlier complete original/bounded browser
  checks PASS, including index equivalence, cache reuse/invalidation and lifecycle.
  Final software rerun reached both directed-fixture passes before its session
  ended; do not claim that rerun completed. Final native retained-target run PASS:
  new fixtures/browser checks, legacy photon energy/gather regression and active
  bake replacement/disposal. Native checks verify target reuse after index edits.
  Evidence /tmp/modeler-mesh-photon-{data,check,disposal}.log,
  /tmp/modeler-mesh-photon-native-{fixtures,checks,legacy,disposal}.json and
  /tmp/modeler-mesh-photon-native-final.log. Spike typecheck, Biome (139 files),
  spec lint (28 specs/305 IDs) and whitespace passed; full library suite excluded
  per owner preference. Independent design/implementation review completed before
  the final target-retention amendment; that small amendment is self-reviewed.
- Native NVIDIA Pascal/Chrome157, full256×192,16samples/8surfaces/denoiseoff:
  outliers411/457→228/226 and relativeRGB RMSE5.72/6.16%→3.48/3.37% using65k,
  radius.2 versus independentseed1024spp finite reference. 262k offered little
  extra improvement. Isolated caustic mean1.5–3% lower at.2, .06–1.6% lower at.1;
  spatialRMSE72–82% remains. Global energy agreement does not prove local accuracy.
  Photon bias, finite reference noise, later diffuse/long-chain fireflies persist.
- Target table6.94MiB; initial CPU build2.42s final run (earlier1.8s), subsequent
  retained builds0–.1ms. World65k~.53–.59MiB, gathered view3MiB. Full setup/render
  with retained targets~1.01–1.15s versus noisy paths~.17–.19s at16spp: quality
  experiment, no overall speedup claim. Native benchmark/isolated evidence:
  /tmp/modeler-mesh-photon-native-{benchmark,caustics}.json; inspected images
  /tmp/modeler-mesh-photon-mesh-{paths,photons}.png.
- Usage: Reflective tendrils full detail + planar mirrors; Mirror caustics → Mesh
  1–4 reflection photon cache; gathering Cached fixed2×2; 8surfaces,65k,radius.2.
  User now asks about remaining fireflies and suspects diffuse sampling. Next
  advice should distinguish later-diffuse/long-chain stochastic paths from photon
  density noise; diagnose contributions before adding regularization or extending
  gathering beyond the first diffuse hit. No new experiment authorized yet.
- Preserve extensive pre-existing dirty core/nativeBALL/spec/test work and user
  misc/diagram-atlas.md. No commit/push/reset; task baseline remains
  /tmp/modeler-mesh-photon-baseline. Native helpers use temporary owned Chrome
  profiles/Vite and clean up. New mesh-photon-* modules/checks plus shared photon
  transport/cache/view/UI/docs changes; no new production requirements or APIs.

### Previous work — reflective tendrils with planar mirrors (2026-11-22)

- Owner requested reflective planar mirrors and reflective tendrils scene. Added
  tendrils-reflective[-preview] presets using existing tendril geometry and static
  studio/panels, no BALL. Silvery perfect mirror(.95RGB) on only the source-model
  triangle prefix; floor/back panels remain mirrors, studio surfaces diffuse.
  Full455,044 model mirrors+4panel mirrors+8diffuse studio triangles=455,056total;
  preview18,384+4+8=18,396. Original geometry/alpha/weights/normals/bones unchanged.
- Initial native snapshot reflected mostly dark environment. Spec amended before
  adding two ordinary diffuse side cards only to these scenes for contrast.
  prepareStudio optional sideCards=false preserves original room prefix/default
  outputs, normalization and camera target. No emission/shader/BSDF change.
  Reflection remains faceted using existing geometric face normals; no gloss or
  smooth-curvature claim. Mirror pixels remain excluded from diffuse denoising.
- Scene entry selects paths/rays/8surfaces/indexed, synchronizes controls. Paths/
  one-bounce, planar virtual-light/reference and unified stochastic reference views
  supported. All estimated photons disabled/rejected due256target cap; no partial
  mesh sampling. Map/proxy/probe modes disabled/rejected atomically. Ordinary
  capabilities restore on exit. Panel solver groups only final4panel triangles
  via validated firstTriangle suffix, retaining absolute indices and all model
  triangles in full BVH. Default planar grouping remains unchanged.
- SPEC-0190 experimental notes preceded code; independent design/code/card amendment
  conformance approved. Spike-only,production remains Draft; no requirement IDs,
  library/core/DSL/public API/shader changes. Legacy/atlas/user misc untouched.
  No full library suite per owner. Preserve extensive dirty core/nativeBALL work.
- CPU tests PASS: reflective-model-data-check.ts packed-range/RGB/material isolation,
  unchanged source/attributes/studio/panels, bounds, analytic prefix rejection with
  no partial mutation; old planar-data-check.ts default grouping/caps. Spike tsc,
  Biome132files,spec lint28specs305IDs and whitespace checks pass. Trace WGSL
  byte-identical to task baseline. Final side-card browser checks PASS both
  original/bounded loops,including unchanged default-studio prefixes/card colors.
- Final side-card preview original/bounded GPU tests PASS:205 primary mirror model
  pixels,guideRGB.95/excludeddenoise,per-hit/cached panel difference0,counts/defaults,
  atomic unsupported-mode guards,orbit,budget,scene reset/restored controls. Log
  /tmp/modeler-reflective-tendrils-check.log. Final native side-card preview/full/panel checks PASS:
  /tmp/modeler-reflective-tendrils-native-{checks,full,planar}.json and native.log.
  Native full256x192/64samples/8surfaces/path tracing rendered finite nonzero data;
  inspected /tmp/modeler-reflective-tendrils-full.png shows chrome/faceted branches
  and floor/back reflections with clearer side-card contrast. Strong fireflies
  remain on diffuse walls/floor and in reflections; no noise-reduction claim.
- Usage: Reflective tendrils full detail+planar mirrors (or preview); path tracing,
  8interactions automatically selected. Planar cached virtual light optional for
  the2panels only; cannot cache the dense reflective tendril mesh with current
  photon sampler. Next owner-directed; mesh-target sampling or smooth/rough mirror
  materials would be separate experiments/specifications, not silently added.
- Changes left uncommitted because overlapping core/nativeBALL prerequisites
  predate task. Baseline /tmp/modeler-reflective-tendrils-baseline. Do not bundle
  others' work or push/reset. Native helpers use owned isolated Chrome profiles/
  Vite and clean up. New files: scene-materials.ts,reflective-model-data-check.ts,
  reflective-tendrils-{check,client}.mjs; existing scene/controller/planar-range/docs
  amended. Full suite intentionally skipped.

### Previous work — unified planar/spherical photons (2026-11-22)

- Owner authorized trying photon estimation for planar mirrors. Added opt-in
  All mirrors photon/full-path and isolated contribution modes, preserving old
  sphere-only photon and planar virtual-light controls; default paths unchanged.
  Full/preview tendrils-mixed presets compose native mirror BALL plus existing
  floor/back finite mirror panels. BALL appended before panels preserves ranges,
  tags and counts (full455,052 mesh triangles+1analytic BALL,preview18,392+1).
- SPEC-0190 experimental notes amended first; independent design/code conformance
  approved. Spike-only, production Draft, no IDs/core/DSL/public API changes.
  Legacy/atlas/user misc files untouched. Focused checks only per owner; no full
  library suite. Preserve extensive pre-existing dirty core/nativeBALL work.
- Uniform-area barycentric planar targets convert areaPDF to directionalPDF via
  A*abs(n·-direction)/distance²; old sphere cone sampler retained. One normalized
  shared target distribution (90%importance+10%uniform;all-edge-on uniform fallback),
  total launch budget and world index. Finite triangle overlap guard, degenerate
  rejection,256 total target cap. Each panel contributes2 triangle targets; each
  ball1. No renormalization by accepted deposits; target first-hit visibility,
  finite-emitter/point limit,tint,emitter stop and immediate-diffuse deposition.
- Unified substitution only first diffuse->one tag1/tag3 mirror->emitter after any
  ideal camera prefix; exact stochastic class suppression including zero cache,
  correct albedo/pi/prefix tint/budget. Longer lighting chains and later diffuse
  remain traced. Same first-diffuse traversal and fenced64x8x4 gathered view,
  64B/pixel,<=8 storage buffers. Scope in world key invalidates gathered version.
  All unified modes use fixed2x2 camera,per-hit/cached controls retained. UI supports
  planar-only/mixed scenes and reports target kinds/only active estimator stats.
- CPU targets/geometry checks PASS: normalizedCDF,degenerate/edge-on/overlap/caps,
  composited material tags/fallback suppression,old sphere/index checks. Actual
  native energy fixtures PASS (point finite-panel solid angle,finite emitter,
  reversed/subdivided panels,first/second blocker,second mirror rejection,edge-on).
  Directed native tests PASS both light-side shapes through planar/BALL prefixes,
  tint,budget,zero,emitter stop,later diffuse and longer-mirror preservation.
- Native browser PASS planar-only and mixedpreview: decomposition max6.5e-7,
  flat/indexed<4.8e-8,cached/per-hit prefixes1/3/5 exact; scope invalidation,
  budget1,reuse,denoise,one-bounce,odd65x49/14tiles,cancel/scene reset. Artifacts
  /tmp/modeler-unified-photon-native-{fixtures,classes,checks}.json.
- Original/bounded old sphere gather regression PASS (energy,index/cell boundaries,
  gather/profile and cache lifecycle) /tmp/modeler-unified-photon-gather-regression.log.
  New software original/bounded unified check PASS (8energy+16directed cases per
  loop; planar-only/mixed browser decomposition/index/gather/reuse/lifecycle).
  /tmp/modeler-unified-photon-check.log. Existing planar native regression PASS:
  original/bounded directed fixtures,full browser checks,cancellation/disposal;
  /tmp/modeler-unified-photon-native-planar-regression.{json,log}. Redundant slow
  software planar run ended143 without a result and was superseded by the native
  equivalent (not claimed PASS).
  Spike tsc/Biome128files/spec lint28specs305IDs and
  whitespace PASS. New test harness uses standard180s startup timeout; concurrent
  software adapters initially exceeded30s. One test-only missing surface-budget
  reset between scenes fixed. No renderer defect discovered by those setup failures.
- Native Chrome157/NVIDIA Pascal,256x192,16samples/8surfaces,denoiseoff,independent
  1024sample fixed-camera reference: mixed outliers199/189->87/82 and fullrelative
  RGB RMSE3.850/3.713%->2.075/2.011%,65k launches/radius0.1,seeds0/1. Planar-only
  photons70/69outliers vs193/189paths and71/69virtual;fullRMSE1.81/1.83% photons
  vs1.79/1.80%virtual. Finite reference; threshold>4x reference and excess>0.5.
- Critical limitation: planar-only photon isolated mean .003864/.003979 vs64-stratum
  virtual reference .005946 (~33-35% reflected-energy deficit).262k photons still
  ~33-34% deficit;radius0.2 ~41-43%. Isolated spatialRMSE78-79%->67% with262k.
  Persistent deficit suggests radius/surface-filtering bias on thin/curved receivers,
  not merely sparse launches. Global image/outlier gains do not imply local physical
  accuracy. Keep virtual solver as stronger planar reference. No unbiased/speed claim.
- Warm shaders,mixed65k/radius.1 world278-378mswall/9.9-12.1msGPU; view613-701mswall/
  26.3-33.2msGPU,96tiles/3MiB. Reused64samples1.06s,both caches reused. Cold compile
  extra. Metrics /tmp/modeler-unified-photon-native-benchmark.json; inspected images
  /tmp/modeler-unified-photon-tendrils-{mirrors,mixed}-unified-{paths,photons}.png.
  Raw benchmark includes retained inactive estimator snapshots; only active modes'
  costs apply. Reporting helper now nulls inactive metrics; GPU results unchanged.
- Usage: Tendrils full detail+planar&spherical mirrors; All mirrors photon cache;
  Cached fixed2x2 gathering;8surfaces;65k/radius.1 initial. Planar virtual and old
  sphere-only estimates remain separate selectable controls, not summed on top.
  Next owner-directed: surface-aware/adaptive gather or hybrid planar virtual+
  spherical photons to address bias; multi-mirror light transport separate scope.
- Repo left uncommitted: overlapping uncommitted core/nativeBALL prerequisites
  predate task; don't bundle others' work or push/reset. Baseline spike files
  /tmp/modeler-unified-photon-baseline. Native helpers use owned temporary Chrome
  profiles/Vite and clean up; no personal browser affected.

### Previous work — tendrils with a spherical mirror (2026-11-22)

- Owner accepted next experiment: diffuse tendrils with one native spherical
  mirror, diffuse floor/back wall, no planar panels. Added tendrils-ball and
  tendrils-ball-preview scene presets. Shared geometry builder constructs BALL;
  append after studio normalization preserves original scale/camera target and
  fallback metadata ranges. Final ball center[1.65,0.85,0.8],radius0.85 places it
  beside/behind growth, with tendrils visible in its reflection. Static bone zero.
- SPEC-0190 experimental notes amended before code; independent design and code
  conformance approved. Spike-only exception, production remains Draft; no new
  requirement IDs/core/DSL/public API changes. No full library suite per owner.
  Preserve legacy/atlas/user misc files and pre-existing dirty work.
- Spherical photon mode now replaces first diffuse->one analytic mirror BALL->
  emitter after any ideal camera-side mirror prefix (previously primary only).
  Add only when bounce+2<budget; apply receiver albedo/pi and prefix throughput
  once; suppress exact matching stochastic emitter hit even with zero estimate.
  Direct/ordinary sharp reflections, later diffuse and longer light-side mirror
  paths remain traced. Reuses first-diffuse.wgsl for camera capture, including
  emitter stop and8-surface bound. Denoise transforms transport before helpers.
- PhotonGatherCache now uses existing generic view cache with64x8x4 tiled capture,
  fenced submissions/revision checks/complete-only publication. Same64B/pixel,
  3MiB at256x192,<=8 storage bindings with denoise. World cache remains camera
  independent; view/world keys/lifecycle/profiling unchanged. Gather-only profiler
  intentionally still profiles primary surfaces, excluding prefix traversal.
- Focused checks PASS: new CPU append test (metadata,input preservation,fallback
  suppression); eight directed actual WGSL cases (diffuse, planar/BALL prefixes,
  tint,budget,zero estimate,emitter stop,later diffuse,longer mirror preservation),
  both original/bounded loops. New scene path-class decomposition and same-pattern
  per-hit/cached equality at1/2/3/5/8 samples, odd65x49/14tiles,denoise,reuse; all
  differences zero. Native NVIDIA browser check also exact. Logs
  /tmp/modeler-tendrils-ball-check.log and native-{fixtures,checks}.json.
- Regressions PASS: existing photon-check (energy,decomposition,determinism,
  invalidation,multi-sphere,lifecycle), photon-gather-check (indexed/flat,cache,
  profiler,cancel/dispose), ball-check (analytic + original ray/circular hashes).
  CPU photon/index checks, spike tsc, Biome122files,spec lint28specs/305IDs and
  whitespace pass. Logs /tmp/modeler-tendrils-ball-{photon-regression,gather,
  ball-regression,types,biome,spec}.log. No full suite.
- Final native Chrome157/NVIDIA Pascal comparison: full455,048 mesh triangles+
  one analytic BALL,256x192,16samples/8surfaces,denoiseoff,independent-seed321
  1024sample fixed-camera reference. Paths outliers19/14 ->cached3/2; full RGB
  relative RMSE21.835/18.810% ->6.098/5.150%,seeds0/1,65,536 launches,radius0.1.
  Outlier=luminance>4x reference and excess>0.5. Mean isolated caustics
  .000508/.000505 vsreference.000511, but spatial isolated relativeRMSE~97%:
  finite rare-event reference remains noisy; mean agreement does not prove local
  accuracy or unbiased lighting. Inspected final snapshots preserve tendrils in
  spherical reflection and remove most speckles; ordinary diffuse grain remains.
- Radius0.2/262,144 launches had marginal quality changes in this comparison.
  Warm shaders,new65k world cache150-231mswall/12.6-14.8msGPU; first view473-521ms
  wall/19.6-19.8msGPU,96tiles/3MiB. Cold compilation adds cost. Reused64samples
  783ms,world/view both reused. No net speed claim. Final metrics
  /tmp/modeler-tendrils-ball-native-benchmark.json; inspected final images
  /tmp/modeler-tendrils-ball-{paths,photons}.png. Preliminary forward-sphere
  metrics superseded; use final scene only.
- Current usage: Tendrils full detail+spherical mirror, Photon cache approximate,
  Cached fixed2x2 gathering,8 surfaces,65,536 launches,radius0.1 for sharper detail;
  paths remain default. Larger0.2radius smooths/blurs,more photons cost setup.
  Existing normal/plane filters do not test receiver connectivity or visibility;
  thin/disconnected branches can lose energy or leak. Remaining path classes can
  still produce fireflies. No net speed/unbiased-lighting claim.
- Repo left uncommitted because overlapping uncommitted core/nativeBALL
  prerequisites predate this task. Baseline spike snapshot
  /tmp/modeler-tendrils-ball-baseline. Do not bundle others' work or push/reset.
  Native helpers use only owned temporary Chrome profiles/Vite and clean up.
  Next owner-directed; consider receiver-aware density/radius after inspecting
  thin-branch bias, or later diffuse/multiple mirror paths as separate experiments.

### Previous work — tendrils planar reflected light (2026-11-22)

- Owner authorized choosing next experiment, planar initially and eventual curved
  mirrors. Implemented opt-in planar virtual-light sampling and cached lighting
  at first diffuse hit after ideal camera mirror prefix. SPEC-0190 experimental
  notes amended before code; independent design/conformance approved after fixes.
  Production stays Draft, no new IDs/core/DSL/public API changes. No full library
  suite per owner's spike workflow. Legacy/atlas/user misc files untouched.
- Select Tendrils · full detail + mirrors, Mirror caustics→Planar · cached virtual
  light, initial4 light strata. Surface budget8 includes reflected lighting seen
  through camera mirrors;3 applies to directly visible diffuse receivers. New
  reduced-detail tendrils mirror preset emits18,392 triangles for software checks.
  Per-hit and same-fixed-camera path-reference/isolated modes retained. Default
  paths unchanged; planar scene changes reset the active mode to paths.
- Exact replaced class: first diffuse after any ideal camera prefix ->one supported
  planar mirror->emitter. Cache unattenuated E; apply receiver albedo/pi and traced
  prefix throughput once. Suppress matching stochastic emitter term, even at zero
  cache estimate. Eligibility bounce+2<budget; later diffuse/longer mirror-light
  chains/direct/ordinary sharp reflections preserved. Up to8 camera surfaces;
  emitter before diffuse terminates prefix. BALL camera-prefix fixture passes;
  illumination solver remains planar (no curved virtual-light assumption).
- planar-sample.wgsl shares virtual connection with old probe bake: reflected
  receiver, real sphere-light cone, finite footprint and both BVH segments, mirror
  tint. New solver always respects transport blockers; probe caller keeps its old
  shadow-switch convention. Point/tiny virtual-light transport exists where random
  emitter-hit reference cannot discover a delta source. Per-pixel/camera/plane/
  seed Cranley-rotated4/16/64 strata independent of diffuse sample count; initial4.
- planarMirrors extracts contiguous coplanar equal-material ranges, max32groups.
  All3 vertices must agree with plane; red shallow-bend regression then fix.
  Probe grouping and shader connection math factored/shared without changing its
  old64-stratum/grazing logic or fingerprint85750b45... . Denoise instrumentation
  applies only to transport before appending helpers (initial duplicate-hook
  issue found/repaired before final tests).
- ViewIrradianceCache generic class in view-irradiance-cache.ts now owns camera
  storage/lifecycle and injected source/constants/entry. PhotonGatherCache is its
  unchanged-profile wrapper. Planar tiled64×8 pixels×4 camera strata, one fenced
  submission/tile and revision checks; immutable local uniforms across tiles,
  publish only complete views. 64B/pixel (3MiB256×192,12MiB512×384), binding7,
  <=8 storage buffers with denoise/device limits checked. Camera/size/geometry/
  light/radius/seed/strata invalidate; samples/bounces/denoise/integrator reuse.
  Budget1 skips expensive capture; readback rejects inactive budget. Optional
  profiling entry avoids advertising an unsupported planar gather profiler.
- Direct per-hit virtual comparisons guarded to<=128×96 and<=16strata to avoid
  a full-frame dense-BVH watchdog bypass. High res/64strata require tiled cache.
  Configure/resize reject before mutation, controls disable invalid choices.
  Isolated views disable denoise. GPU setup/builds/bytes/tiles/reuse report on
  completion; no per-sample measurement DOM updates.
- Focused checks PASS: planar-data-check.ts grouping/noncontiguous/tint/bent/33group
  limit; planar-check.mjs original/bounded:12 actual WGSL cases (analytic point
  flux,2 blockers, footprint/backface/grazing, direct/prefix tint, budget/prefix
  emitter termination and BALL prefix), path-class decomposition, same-camera
  prefixes1/2/3/5, budget1, denoise, odd65×49/14tiles, cache reuse/invalidation,
  atomic controls/resize, preview scene, active-tile cancellation/disposal.
  /tmp/modeler-planar-browser-final.log and native equivalents
  /tmp/modeler-planar-native-{checks.log,final-checks.json}. Independent reviewer
  found no remaining blockers. CPU data checks for photons/index also pass.
- Regressions PASS: old surface-probe17GPU energy/lookup/projection cases, control/
  lifecycle original/bounded/hash85750... (/tmp/modeler-planar-probe-final.log);
  photon-gather-check (generic cache extraction), ball-check including old ray/
  circular hashes (/tmp/modeler-planar-{photon-gather-regression,ball-regression}.log).
  Spike tsc, Biome116files, spec lint, whitespace checks pass. No full suite.
- Native Chrome157/NVIDIA Pascal, full tendrils256×192,16diffuse samples/8 surfaces,
  denoise off, independent-seed1024 fixed-camera reference: path outliers193/189
  ->cached71/69; relative RGB RMSE3.84/3.78% ->1.79/1.80%. Threshold=luminance>4×ref
  and excess>0.5. Finite reference, not ground truth; remaining paths still noisy.
  Four/16/64 strata same outlier counts, nearly identical error. Warm seed1 wall
  capture0.604/1.051/3.195s, GPU0.177/0.668/2.734s,96 submissions at256×192.
  First4-stratum cold setup3.65s, shader compilation is substantial. Hence4default.
  Sampling timings varied strongly (roughly10–135ms/sample in different phases),
  no net speed/FPS claim. Warm reused64spp was0.89s. Cache3MiB at256×192.
- Full tendrils per-hit/cached pixels identical at128×96/4strata. Inspected native
  snapshots show fewer wall/branch/mirror-view speckles; remaining stochastic
  contributions unchanged. Artifacts /tmp/modeler-planar-native-benchmark.json,
  /tmp/modeler-planar-planar-{paths,cached}.png; helpers
  /tmp/modeler-planar-native*.py/ps1 used only owned temporary Chrome profiles and
  Vite server, cleaned. Budget sweep metrics in benchmark JSON, two seeds.
- Next owner-directed. Curved/spherical light solver can reuse shared first-diffuse
  prefix and generic cache (e.g.photon receiver query), but current spherical photon
  mode intentionally keeps its old primary-diffuse-only scope/fingerprints. Other
  candidates: later diffuse/multiple-mirror light paths, view-preparation/queue
  overhead, more camera strata; separate future scopes. Do not expand silently.
- Preserve dirty core/spec/test/nativeBALL/photon work. Baseline touched spike files
  /tmp/modeler-planar-baseline. Changes left uncommitted because overlapping
  uncommitted core/native-BALL prerequisites predate task; do not bundle others'
  work or push/reset. No legacy edits/atlas resumption.

### Previous work — photon gather performance (2026-11-22)

- Owner authorized profiling/index/cached-gather experiment. SPEC-0190 isolated
  notes amended first; independent design/conformance review approved after
  fixing profiling query endpoint and rejecting inactive gathered-view reads.
  Spike only, no core/DSL/public API edits or new requirement IDs; production
  SPEC-0190 stays Draft. No full library suite per owner's spike workflow.
- New Photon gathering choices: indexed per hit(default), flat per-hit reference,
  fixed2×2 per-hit control and cached fixed2×2. Index groups photons contiguously
  by exact cell inside each hash bucket; skip unrelated groups and reject radius
  squared/normal before sqrt. Assigned integer cells/shared f32 inverse retained.
  Summation reordering changes at most tiny rounding; estimator is unchanged.
- Cached mode computes RGB irradiance for four fixed primary camera positions
  once/view, then cycles sampleIndex%4, exactly one path/pixel/sample. Primary
  mirrors/background/direct/other paths still trace. Fixed per-hit control and
  full path reference also use the fixed pattern when selected, so comparisons
  isolate reuse from sampling. No interpolation between surfaces. Partial
  sample counts are prefix averages; more lighting samples add no camera points.
- PhotonGatherCache in photon-gather.ts owns view buffers, pipeline/group cache,
  capture/profiling/readback/lifecycle. Reuses existing binding7 for vec4×4/pixel,
  64 bytes/pixel:12 MiB at512×384,48 MiB at1024×768. <=8 storage buffers with
  denoise; device limits checked. World photons remain camera-independent.
  Camera/size/world photon version invalidate gathered values; samples/bounces/
  denoise/paths-vs-one-bounce reuse. Revision checks before publication and active
  capture cancellation/disposal tested. Readback only allowed in active cached
  photon modes. Main trace groups bind the correct view without per-batch rebuild.
- window.spike.profilePhotonGather() awaits idle, snapshots uniforms, captures
  primary hits once, then times8 gather-only passes using separate scratch.
  It never writes live accumulation. GpuTimer resolveBatch takes LAST sample:
  endpoint7/target8 is required (initial0/8 returned no timings; regression fixed).
  Native supported timestamps asserted non-null; unsupported query-off stays null.
  Final DOM report adds view bytes/builds/GPU setup/reuse only on completion.
- Focused tests PASS: photon-data-check.ts, photon-gather-data-check.ts,
  photon-gather-check.mjs original/bounded with forced-collision/±1.4 boundary
  fixtures, flat/indexed and direct/cached same-camera comparisons, prefix1/2/3/5/8,
  budget1, one-path counts, denoise,65×49 sizing, view/world invalidation and reuse,
  inactive readback rejection, profile image isolation, active capture cancellation
  and disposal. Native same cases both loops: /tmp/modeler-gather-native-checks.log
  and /tmp/modeler-gather-native-final-checks.json. Software final log:
  /tmp/modeler-gather-browser-verified.log. Independent reviewer found no blockers.
- Existing photon-check.mjs PASS with new indexed default, including energy,
  replaced-path decomposition, old cache lifecycle/disposal; ball-check.mjs PASS
  native BALL and original ray/circular fingerprints. Logs
  /tmp/modeler-gather-{photon-regression,ball-regression}.log. Spike tsc, Biome
  (107 files), CPU data checks, spec lint and whitespace checks pass.
- Native Chrome157/NVIDIA Pascal,256×192,65k photons,16 samples: flat/indexed/
  cached GPU ms/sample single-ball3.28/2.43/0.72;8-ball2.90/2.10/0.61. Same-fixed-
  camera direct controls2.16/1.95, so actual reuse about3×. Paired alternating
  64-ball warm64-sample runs: flat1.89–2.31, indexed1.61–2.16, cached0.76–1.13;
  fixed controls1.60–2.28. One short64-ball run unstable, hence repeated warm
  comparisons rather than universal claims. Cached2–3× faster vs same-pattern
  direct; camera setup cost/memory amortization must be included for view changes.
- Raw native cached/fixed images identical for1/8/64, flat/indexed max difference
  <=1.2e-7/channel. Single-ball16spp vs independent1024spp random reference:
  relative RGB RMSE13.14% both random modes,7.27% both fixed modes (stratification
  difference, not proof of asymptotic aliasing quality). Cached screenshot
  inspected: sphere silhouette/glint/reflection present; primary sampling remains
  limited to four strata. Results /tmp/modeler-gather-native-{benchmark,repeated}.json,
  PNGs /tmp/modeler-gather-{reference,indexed,fixed,cached}.png; only owned temporary
  Vite/Chrome profiles used and cleaned. Helpers /tmp/modeler-gather-native*.py/ps1.
- Next owner-directed. Consider more camera patterns/sample budgets or world-space
  irradiance interpolation if fixed4 AA is limiting; improve photon bake/readback
  separately. Keep reference and same-pattern controls. Do not expand path class,
  revive atlas or change core without spec scope.
- Preserve pre-existing dirty core/spec/test and native BALL/photon work; baseline
  current touched spike files before gather work: /tmp/modeler-photon-gather-baseline.
  User misc/diagram-atlas.md untouched. Left uncommitted because changes overlap
  uncommitted core/native-BALL dependencies; no push/reset/history changes.

### Previous work — shared photon caustics (2026-11-22)

- Owner authorized optional photon-caustics experiment and many-sphere scaling.
  Spike-only implementation; SPEC-0190 isolated-proof-of-concept notes amended
  before code, independent design/conformance review approved. Production spec
  remains Draft, SPEC-0210 stays Verified, no new IDs/core/public API changes.
- New Mirror caustics control: paths(default), photon cache, isolated path and
  isolated photon caustics. Start65,536 launches/radius0.2, optional16,384/262,144
  and radii0.1/0.4; programmatic integer budgets1..262144. New8/64 mirror-ball
  presets, existing single-ball fixture preserved. Supports shadow rays and
  paths/one-bounce, denoise in combined view; isolated views require denoise off.
- Exact replaced path class: camera->primary diffuse->one tag3 analytic mirror
  BALL->emitter. Add gathered contribution only for surface budget>=3, suppress
  matching stochastic emitter hits even if cache estimate0. Preserve direct,
  other indirect, primary mirrors and longer mirror chains. No sphere->sphere
  photon chains yet. Direct-shadow toggle does not remove transport blockers.
- GPU bake uses shared sphere/BVH intersection and fixed deterministic slots,
  <=4096 launches/submission. Uniform emitter area, importance-mixed positive
  target CDF and uniform solid-angle cone; correct Le*cos/(PDF*N) flux with
  mirror tint. Selected target must be first hit, partitioning overlapping cones.
  Radius<=EPSILON point convention; overlapping light/target and >256 targets
  rejected. All launches (including rejects) normalize energy.
- GPU deposits read back once/chunk, CPU deterministic hash/sort, compact shared
  GPU cache.48-byte records, <=32768 hash buckets, no per-pixel/per-ball maps.
  Normalized disk kernel, radius/normal/tangent-plane filtering. Stored assigned
  cell coordinates + shared f32 inverse multiplier avoid CPU/GPU boundary loss;
  ±1.4 regression failed before fix then CPU and actual GPU pass. Cache radius
  biases/blurs; no between-receiver visibility check, possible light leakage.
- Camera/resolution/samples/bounces/denoise reuse cache; geometry/light/light
  radius/seed/shadow flag/budget/gather radius invalidate. Revision-safe final
  publication, cancelled scratch freed; disposal during active GPU bake tested.
  Stats separate emitted/deposits/targets, memory, bake GPU, readback incl.GPU
  wait, CPU index, setup/compile and cache reuse. DOM only on completion.
- Focused verification PASS: photon-data-check.ts; photon-check.mjs both loops,
  five energy fixtures (point/finite/tiny/blocker/overlapping), hash collision/
  kernel/plane/normal and ±boundary gathering, class decomposition error3.8e-7,
  budget1 unchanged, repeated build image deterministic, cache reuse/invalidation,
  replacement/disposal/denoise,8/64 scenes. Independent reviewer approved after
  cell mismatch fixed. Logs /tmp/modeler-photon-{browser-complete,native-checks}.log
  and /tmp/modeler-photon-native-final-checks.json. Native same tests both loops.
- Existing ball-check.mjs PASS analytic fixtures/mirror lifecycle/default ray
  and circular hashes; /tmp/modeler-photon-ball-regression.log. Spike tsc and
  Biome(102 files), spec lint and diff whitespace PASS. No complete library suite
  per owner's spike workflow; no src/test edits in this experiment.
- Native Chrome157/NVIDIA Pascal256×192,16 samples/3 interactions, denoise off,
  independent-seed1024-sample reference: outliers142→2 and132→0; whole RGB
  relative RMSE15.78→8.66%,15.05→8.88%. Outlier=luminance>4×ref AND excess>0.5.
  Whole mean0.20136ref vs0.20138/0.20147cache; isolated caustic mean0.004027ref
  vs0.004032/0.004086. Finite-reference diagnostic, not ground truth. Maximum
  whole-image positive error unchanged (primary reflections/other paths retained).
  Inspected screenshots show wall/floor/red-box caustic speckles removed.
- Quality tradeoff: ~0.43→2.2 ms/sample transport GPU(~5×), plus one-time
  bake/readback/index. Default cache~0.61 MiB +~0.38 MiB GPU scratch; CPU launch
  slots3 MiB plus indexing temporaries. Shared16k-total and2048-per-ball1/8/64
  scaling measured;64-ball131072-launch cache~1.06 MiB. Bake GPU cheap relative
  to readback/CPU setup; gather is the main runtime cost. No universal speed/
  equal-time claim. Results /tmp/modeler-photon-native-benchmark.json; images
  /tmp/modeler-photon-{paths,photons,path-only,photon-only}.png. Native helper
  /tmp/modeler-photon-native-{checks-run.py,checks.ps1,run.py,ps1}; only owned
  temporary Chrome profiles/Vite servers used and cleaned.
- Next owner-directed. Possible followups: cache/interpolate gathered irradiance
  or a gather pass independent of diffuse samples, improve boundary/visibility
  bias, progressive photon refinement or multi-mirror chains. Do not silently
  expand the currently isolated path class.
- Preserve dirty core/spec/test tree from prior work and native BALL changes,
  plus user misc/diagram-atlas.md. No legacy edits or atlas resumption. Baseline
  four spike files before photon implementation: /tmp/modeler-photon-baseline.
  Changes left uncommitted because overlapping uncommitted core/native-BALL
  dependencies predate this experiment; do not bundle unrelated work or push.

### Previous work — native BALL (2026-11-22)

- Owner chose BALL and authorized implementation. SPEC-0210 extends core DSL,
  evaluated IR, geometry/backend metadata, retained animation and export; related
  language/IR/geometry/API/backend/animation/export specs amended first. Independent
  spec and conformance reviewer found no remaining blockers after corrections.
- BALL is radius1, current center and abs(uniform scale); valid zero emits nothing.
  Case-insensitive rule names reserved; explicit isosurface BALL continues to
  shadow built-in for existing fixtures. SPHERE remains user-definable. Legacy
  modeler/ untouched. Generic color/weight/bone attributes retain existing meaning.
- GeometryBuffers.primitives optionally carries pre-bone BallPrimitive center,
  radius, attributes, bone and fallback range. Deterministic 16×32 outward closed
  unit mesh has 960 triangles; raster/STL render it once. Native consumers replace
  its range once. Root/render type exports added. Metadata validated/deep-copied
  including sparse-list/tuple rejection and equal-upload comparison. Malformed
  shared metadata uses existing RND-E008, not context-creation RND-E001.
- Eligible positive uniform/rigid BALL leaves use retained bones. Zero-crossing
  scale tracks fall back to evaluated geometry. Export bake strips analytic
  metadata because arbitrary host matrices can make ellipsoids; STL recomputes
  normals from posed vertices. No retained geometry rebuild added.
- Spike consumes static bone-zero BALL as one tagged triangle-buffer slot and
  exact sphere bounds in the shared BVH. Stable analytic roots, radial normals,
  deterministic nearest/tie hits and any-hit visibility share the existing trace
  loop/storage ABI; fallback intervals never traced twice. Mixed triangle scenes
  retain their original bytes/fingerprints. prepareStudio and mirror panels retain
  metadata; studio transforms centers/radii consistently.
- New presets BALL · analytic mirror sphere and BALL · diffuse sphere (red box,
  floor/back wall). Mirror assignment private to preset, no material DSL added.
  Native balls explicitly restrict to shadow rays + paths/one-bounce + denoise;
  map/proxy/probe options disabled/rejected. Curved mirrors are not representable
  by existing planar virtual-emitter probes; shape-aware cache work is future.
  Scene selection chooses rays/paths; same-scene resize preserves supported settings.
- SPEC-0210 Verified. Final npm run check PASS, 744 tests plus three pre-existing
  opt-in browser guards skipped; typecheck, Biome, spec lint, traceability and
  ESM/UMD/declaration builds pass. All ten BALL IDs covered, no orphan tags.
  /tmp/modeler-ball-full-final.log. Spike tsc and Biome (98 files) PASS.
- Core tests: test/conformance/balls has 11 tagged tests for all ten new stable
  requirement IDs, including numeric roots, topology, metadata, IR collisions,
  retained/reference poses, fallback animation and STL deterministic seek.
  Sparse metadata regression failed before Array.from fix. Initial core red log
  /tmp/modeler-ball-core-red.log; focused final /tmp/modeler-ball-core-final.log.
- Focused ball-check.mjs PASS on SwiftShader original/bounded loops: 15 directed
  WGSL cases × BVH/brute per loop, mirror/diffuse scenes, denoise, mode rejection,
  resize preservation, default ray/circular fingerprints and mirror fixtures.
  Final log /tmp/modeler-ball-browser-final.log. Spike tsc/Biome pass.
- Native Chrome157 / NVIDIA Pascal PASS same directed/scene/control checks for
  both loop variants. Inspected 256×192 / 128-sample / 8-interaction mirror-ball
  screenshot; smooth silhouette/reflection/emitter and shadow visible, residual
  sampling grain expected. /tmp/modeler-ball-native-result.json,
  /tmp/modeler-ball-native-final.log, /tmp/modeler-ball-native.png. No performance
  claim. Only owned temporary browser profiles/Vite server started and cleaned.
- Repository caution: core/spec/test tree was substantially dirty before this
  task, including retained animation/camera/profile work. Preserve it and user
  spikes/webgpu-pathtracer/misc/diagram-atlas.md. Pre-BALL-code snapshot is
  /tmp/modeler-ball-baseline (spec planning had already begun). Changes left
  uncommitted to avoid bundling overlapping pre-existing work; no push/reset.
- Next work owner-directed. Optional future scope: sphere-aware cached shadows/
  diffuse probes, material specification or analytic non-similarity transforms.
  Current native spike remains static; production ray-tracer SPEC-0190 stays Draft.

### Previous surface-probe work and owner-directed workflow (2026-11-22)

- Completed owner-authorized surface-probe irradiance experiment, spike only.
  Independent spec/conformance reviews approve after mirror-group and grazing
  energy fixes. Production SPEC-0190 remains Draft, no new requirement IDs or
  public-library API/dependency changes. Atlas/legacy files untouched.
- Select Surface probes · cached one-bounce; new Probe test · floor + mirrors
  scene. Probe budgets 64/256/1024, initial 64 based on native evidence; simplify
  checkbox retains full-geometry reference. Paths remains unchanged default.
- Area-stratified deterministic world-space probes, 64 bytes each plus bounded
  grid/mirror metadata. Receiver-dependent nonoverlapping BVH cuts keep exact
  near/large/incoherent/mirror geometry and approximate small coherent clusters.
  One shared one-bounce transport loop; misses fall back to one-bounce rays.
- Five temporary 16×16 hardware RGBA32F/depth faces reduce into a 16×16 cosine-disk
  RGB map then irradiance; no persistent directional maps. Fragments shade actual
  nearest geometry with four sphere-light samples/full-BVH shadows. Cached mirror
  cells use 64 explicit virtual-sphere strata with finite mirror footprint and
  two-segment visibility. All-cell deposits preserve grazing sub-cell energy.
  Point emitter convention preserved. No random rare-hit emitter discovery here.
- Cache replaces primary diffuse indirect contribution; receiver albedo applies
  after irradiance interpolation. Direct lighting, exact primary-mirror reference
  paths and budget 1 behavior preserved. Cached mirror-reflected environment,
  diffuse objects and multiple-mirror paths omitted. Fixed density/interpolation
  can blur or leak light; fine/missing probes and primary reflections stay noisy.
- Cache reuses camera/resolution/samples/bounces/denoise; invalidates geometry,
  world lighting/radius/seed/shadow flags, budget/cut. Revision-safe partial-bake
  cancellation; scratch explicitly freed. <=8 storage buffers including denoise.
  Stats surfaceProbes separate CPU/compile/wall/GPU last-bake costs, selected
  triangles, persistent bytes, scratch peak, reuse/builds. DOM reports on completion.
- CPU checks pass placement/grid bounds/empty/far-near cuts/interleaved A-B-A
  mirror materials (only contiguous matching groups merge). Existing proxy and
  one-bounce generated WGSL compared byte-identical to prior HEAD after factoring
  oneBounceSource. Default ray fingerprint unchanged. Spec-first/checks-first red
  evidence at /tmp/pathtracer-surface-probe-red.log. Initial WGSL active keyword
  renamed; empty proxy buffer minimum 16 fixed before final checks.
- Final surface-probe-check.mjs PASS: 17 actual GPU cases (nine bake energy/shadow/
  finite-mirror/point/grazing, six lookup RGB/normal/plane/radius/unpublished/empty,
  two real hardware enclosure projection/shading). Browser cache/control/denoise/
  circular, actual primary mirrors, budget 1, atomic settings, original/bounded
  hash 85750b45..., cancellation/disposal during partial bake pass. Spike tsc,
  Biome 90 files, source/loop checks and spec lint PASS. No full suite per owner.
- Native Chrome 157 / NVIDIA Pascal, 256×192/16 samples/3 interactions/rays versus
  independent 512-sample one-bounce reference, two seeds, denoise off: full mirror
  tendrils outliers 103→43 and 89→35; whole RGB RMSE 6.70→6.27%, 6.55→6.16%.
  Outlier means luminance >4× reference AND excess >0.5. Finite-reference diagnostic,
  not ground truth; maximum positive error unchanged. Simple scene 225→3 / 193→0.
  Inspected screenshots confirm floor/wall speckles reduced, remaining fine/exact
  reflection/fallback grain. No equal-time quality or net speed claim.
- 64-probe tendrils: 7,392 bytes persistent GPU, 4,476,528 bytes peak scratch (includes
  proxies/index stream; maps alone 29 KiB); bake 0.91–1.39 s wall / 196–212 ms GPU,
  CPU 0.56–1.02 s; cold pipelines ~0.9 s. Warm 16-sample transport 41–45 ms GPU for both
  rays/cache. Reused 64-sample frame 193 ms wall without rebuild. Budget 256 cache
  26,640 bytes, bake 3.65 s, RMSE 6.29%, 45 outliers (no improvement), so default 64.
  Full-cut 64 quality effectively identical; 27.0M selected triangles versus 5.5M
  simplified, 1.95 s wall / 289 ms GPU. Selected counts exclude five-face multiplier.
  CPU BVH selection/build is the main measured next optimization opportunity.
- GPU scratch freed after bake; original CPU geometry/BVH references shared with
  existing experiment. CPU proxy vertices/node lookup retain ~3.6 MiB extra on full
  tendrils, plus temporary summary-build allocations. No per-pixel probe map cost.
- Evidence: /tmp/pathtracer-surface-probe-{final,native,default}.log,
  /tmp/modeler-surface-probe-{native,default}-result.json and
  /tmp/modeler-surface-probe-{one-bounce,surface-probes}.png. Helpers reusable in
  spike; artifacts temporary. Owned native profiles/browser/server jobs cleaned up.
  Next work owner-directed; keep opt-in and preserve approximation/reference modes.
  Stage explicit task files only; preserve unrelated dirty core/spec/test and
  user misc/diagram-atlas.md. Local verified checkpoint only; never push/reset.

### Previous diffuse denoising experiment (preserve)

- Owner authorized optional diffuse denoising experiment after review of newly
  added third-party GI/Three.js sources. Implemented only in pathtracer spike,
  with prior SPEC-0190 experimental notes and independent plan/conformance review.
  Production specs remain Draft; no requirement IDs, dependencies or atlas work.
- New checkbox: Denoise diffuse · experimental (`denoise: boolean`, default false).
  Source-checked optional instrumentation preserves shared transport and raw sums,
  separating first-surface direct from indirect contribution. Deferred map traces
  already exclude primary direct light; map combine stays unchanged. Primary
  mirrors/background/direct-only paths bypass; deeper exact mirrors retain their
  transport but may contribute to filtered primary-diffuse illumination.
- denoise-source.ts/denoise-record.wgsl record 64 bytes/pixel: indirect sums plus
  first-primary position/triangle, normal, albedo and sticky eligibility. Reject
  any sample crossing triangles, normal dot <0.95, albedo difference >0.01 or
  miss/mirror. This is intentionally conservative on fine tessellation.
- denoise.wgsl uses one 25-tap binomial 5x5 spatial pass at existing preview cadence.
  Demodulate albedo, reject plane/normal boundaries, weight normal^32, normalize,
  remodulate and replace only indirect RGB in raw mean. Separate 16-byte output;
  no temporal history. Direct/primary mirrors stay sharp; fireflies may broaden
  into blobs and indirect detail can soften. Keep optional, retain raw reference.
- denoise.ts owns lazy optional buffers/pipelines and a separate GPU timer.
  Base ABI unchanged; optional group1 + proxy group2 meets eight-storage baseline.
  Resources persist across setting changes, resize recreates at next enabled use,
  disposal frees them. Revision guards prevent stale compilation/readback/report.
  Filtering GPU time, dispatches, preparation and bytes are separate stats; no hot
  measurement DOM updates. 80 bytes/pixel: 15 MiB at 512×384, 60 MiB at 1024×768.
- Spike API: readRadiance() remains raw; readRadiance(true) returns filtered means
  and rejects disabled denoising. readDenoiseGuides() optionally reads auxiliary
  records after completion for coverage measurement; stale/incomplete reads reject.

### Diffuse denoise evidence and remaining cautions

- Tests first: missing source module and missing UI control failed, then implemented.
  First actual trace compile found reserved WGSL word coherent, renamed compatible.
  Sixteen actual-GPU synthetic filter/record cases pass: constant/direct preservation,
  flat variance reduction, demodulation/black albedo, plane/normal/rejected edges,
  sticky mixed hits, resets and camera sample weights. Native fixtures pass too.
- Original browser matrix passes: old ray fingerprint, default lazy allocation,
  enabled/disabled raw identity, three indirect modes x rays/circular shadows,
  filtered batching/repeat, direct-only and primary-mirror bypass, atomic settings,
  camera/scene/resize invalidation. Boxes 64×48 / 4 samples: 2,382/3,072 eligible.
- Dedicated spike typecheck, Biome (81 files), source/loop checks and spec lint pass.
  No full repository suite per owner. Final denoise-check.mjs PASS: original and
  bounded filtered hashes identical (368aa3a3...), 1,497 actual primary mirror
  pixels unchanged, timestamps-off cold replacement and disposal pass. Multi-page
  software-GPU initialization timed out once; sequential page disposal fixed the
  harness without shader/oracle changes. All owned browser/server jobs completed.
- Native Chrome 157, warm 384×288 / 16 samples / 3 interactions / rays, two seeds/reversed order,
  separate 256-sample finite reference: full tendrils RMSE 5.61–5.63% raw to 3.46–3.47%
  filtered, 90.3% eligible. Mirrors 5.61–7.26% to 5.15–6.93%, 39.3% eligible; explicitly
  verified 45,917/45,953 primary mirror pixels unchanged. Whole-image errors are not
  converged truth/indirect-only variance. Filter 9–10 ms GPU over 5 previews(full),
  2.1–2.95 ms over 3/4(mirrors); memory 8.44 MiB. End-to-end full 267–275 ms raw versus
  277–290 ms filtered. No traversal speedup claim. Cold deferred compilation ~3.6 s.
- Visually inspected separate circular 16-sample mirror pair: smoother diffuse grain,
  bright speckles become wider patches, primary reflections/fine geometry stay noisy.
  No temporal history, probe caching, voxelization or firefly treatment added.
- Reproducible helper denoise-benchmark.mjs. Temporary evidence:
  /tmp/pathtracer-denoise-{source-red,browser-red,first,second,final,native}.log,
  /tmp/modeler-denoise-native-result.json and /tmp/modeler-denoise-{false,true}.png.
  Native temporary server/browser/profile cleaned up together; preserve user dev
  servers and unrelated dirty core/spec/test/TRACEABILITY/misc/diagram-atlas.md.
- Next work owner-directed: assess filter at desired resolution/samples, perhaps
  improve guides/firefly control before temporal reuse. Do not promote defaults.
  Stage explicit experiment files only; local verified checkpoint, never push.

### Previous BVH diffuse proxy experiment (preserve)

- Completed owner-authorized BVH diffuse illumination experiment. New Indirect
  lighting selector: paths (unchanged default), one-bounce (exact-ray reference),
  bvh-proxies (approximate one-bounce). Proxy angle 0.05/0.1/0.2/0.4 (default 0.2),
  cached light samples 1/4/16 (default 4). Use 3/8 interactions and compare the two
  one-bounce modes at equal budgets; they are not equivalent to longer full paths.
- Result: working approximation with no reliable speed or grain reduction yet.
  Keep opt-in; do not promote defaults or imply quality/speed gains. No atlas,
  photon mapping, refraction or production backend/material work in this run.
  Production SPEC-0190/0200 remain Draft; no new production requirement IDs.

### BVH diffuse implementation and evidence

- diffuse-summary.ts lazily builds five vec4s/node: actual representative centroid/
  ID, area, normalized weighted normal/coherence, mean centroid-clamped albedo,
  front/back outgoing RGB, count/eligibility. Only 8–64 triangle clusters with
  coherence >= 0.9, no mirrors/degenerates qualify. Preserves BVH/triangle inputs.
- bvh-diffuse.ts owns retained packed geometry/BVH CPU references, lazy summary
  buffer/pipelines, separate light-preparation uniform/timer and revision-safe
  cache. Geometry/light/radius/seed/shadows/shadow traversal/light budget invalidate;
  camera/diffuse samples/interaction budget/proxy angle retain lighting. Geometry
  replacement/disposal destroys old buffers/cache. No proxy GPU buffer/pipeline
  allocated by default paths; CPU source references are retained even in paths.
- diffuse-source.ts uses three unique checked hooks in shared transport, adding
  one-bounce stopping and proxy lookup only after diffuse events. Exact camera/
  mirror continuations stay on existing closest-hit code. diffuse-proxy.wgsl
  chooses nearest accepted representative-plane proxy/exact hit; coverage derives
  projected surface/box area and is clamped. Ancestors/descendants are not summed.
  Partial proxy returns cached outgoing RGB plus uncovered environment; explicitly
  biased, can leak light/lose detail, does not reconstruct farther visibility.
- trace.wgsl factors existing arithmetic into shared directLighting without
  changing default results. Base compute layouts/atlas files untouched; optional
  pipelines add only their own group2 summary binding, and work with existing
  deferred-primary angular/circular groups. No duplicate transport loop.
- Tests-first evidence: missing indirect control/module red checks, then CPU
  albedo regression reproduced raw [2,-1,.5] before clamp [1,0,.5] correction. A GPU
  test readback initially lacked COPY_SRC (fixed in fixture only, not runtime).
- Final diffuse-summary-check.ts, loop-source-check.ts, dedicated spike tsc/Biome
  and spec lint PASS. Eight actual-WGSL cases in original/bounded modes pass on
  SwiftShader AND native NVIDIA Pascal. Witnesses: partial coverage ~0.25 with zero
  triangle tests, angle-zero/near-field exact fallback, front/back RGB, nearer and
  equal-depth exact hits, mirror exclusion and primary/mirror query guards. Real
  shade pass returns analytic front [.5,.5,.5]/back [0,0,0]. Native loop output exact.
- diffuse-proxy-check.mjs PASS: unchanged original ray hash, default lazy GPU
  allocation, finite/repeatable optional modes, batching, cache key changes/reuse,
  angle/sample/orbit reuse, validation atomicity, angular/circular primary paths,
  scene replacement and cold cancellation/disposal without timestamps. Shared
  mirror-check.mjs PASS both loop modes, 40 mirror transport probes, old ray/
  circular/mirror fingerprints and mirror cache/lifecycle checks unchanged.

### Native comparison and limitations

- Chrome 157.0.8103.79 / NVIDIA Pascal; 384×288 / 64 samples / 3 interactions / shadow
  rays / 4 representative-light samples per side. Warm pipelines, full-resolution
  conditioning seed 12346 excluded, matched seeds 0/1 with reversed order, no
  concurrent verification. Compare against one-bounce reference, not full paths.
- At angle 0.2: tendrils reference 339–379 ms GPU versus proxies 332–345 ms; mirror
  tendrils reference 334–489 ms versus proxies 340–408 ms. Variation precludes a
  consistent speedup claim. Two seeds only; no statistical performance guarantee.
  Whole-image relative RGB RMSE 0.62–0.63% / 0.21–0.24% respectively, about 0.2–0.8%
  across angles 0.1–0.4. These are finite-sample, direct-light-dominated image errors,
  not converged indirect-only ground truth or a noise metric. Visually inspected
  128-sample mirror pair looks close; no clear grain improvement established.
- Full tendrils has 54,693 eligible nodes (mirrors 54,692). About 22.05 MiB GPU summary
  storage and 73.05 MiB retained CPU source; summary build 0.59–0.66 s per geometry,
  cached lighting refresh 30–40 ms GPU. Cold compilation/setup adds latency. Existing
  summary buffers remain allocated across mode changes until scene/disposal.
- Evidence: /tmp/pathtracer-diffuse-proxy-{red,first,complete,native-final,mirror-regression}.log,
  /tmp/pathtracer-diffuse-{summary-red,albedo-red}.log,
  /tmp/modeler-diffuse-proxy-native-result.json and
  /tmp/modeler-diffuse-{one-bounce,bvh-proxies}.png. Artifacts temporary.
  Reusable native timing helper: diffuse-proxy-benchmark.mjs.
- Independent spec and conformance reviews approve after albedo fix. Owner's
  focused-spike workflow retained: no full repository suite/atlas regression.
  Next work owner-directed; investigate proxy acceptance/cost or a better light/
  coverage representation before claiming improvement. Preserve exact references.
- Temporary native browser/profiles/server cleaned up together. Preserve unrelated
  dirty core/spec/test/TRACEABILITY work and user misc/diagram-atlas.md. Stage
  explicit experiment files only; no push/reset/history rewrite. Local checkpoint
  records significant verified experiment changes.

### Previous tendrils mirror preset (preserve)

- Added `tendrils-mirrors`: “Tendrils · full detail + mirrors”, also selectable
  by ?scene=tendrils-mirrors. Reuses the exact full tendrils source and normalized
  studio, then appends four mirror triangles (455,052 total). Floor panel lies
  at y=-0.005, rear panel is 0.015 units in front of the computed studio wall.
- ScenePreset metadata now drives mirror assignment and the initial camera orbit.
  New view uses orbit(0.08,0.045), approximately 14.4 degrees sideways/8.1 upward.
  A shared reset helper starts neutral then applies the preset once, for initial
  selection, Reset view and API reset. Same-scene resize does not reapply it.
  Original scenes have no camera offset and retain their layouts/packing.
- appendMirrorPanels shares allocation, copying, tagging and packing for boxes
  and studio layouts. prepareStudio exposes its computed wall coordinate; no
  renderer/shader transport or public library changes. Perfect-mirror scope and
  deferred material/photon/refraction work remain as recorded below.
- Tests first: new preset check failed Unknown scene; CPU studio placement check
  failed before implementation. Final mirror-geometry-check.ts, dedicated spike
  tsc/Biome and spec lint PASS. Focused tendrils-mirrors-check.mjs PASS on
  SwiftShader: 455,052 triangles/four mirrors, finite output, reset after user
  orbit reproduces preset hash, resize65→64 reproduces hash without geometry/BVH
  rebuild, source identity, unchanged boxes mirror hash and no tags in boxes.
- Native Chrome157.0.8103.79/NVIDIA Pascal renders the full scene at384×288 with
  128 samples/3 interactions. Screenshot visually inspected: clear floor/rear
  reflections and slightly higher side angle. No performance claim or denoising.
- Independent spec/conformance reviews approve. SPEC-0190 experiment notes precede
  code; production specs remain Draft. Atlas parked. Full repository suite and
  unrelated GPU matrices intentionally skipped under the owner's spike workflow.
- Evidence: /tmp/pathtracer-tendrils-mirrors-{red,first,native}.log,
  /tmp/pathtracer-tendrils-panels-red.log,
  /tmp/modeler-tendrils-mirrors-native-result.json and
  /tmp/modeler-tendrils-mirrors-native.png. Temporary native browser/server cleaned
  up together. Reproduce only the relevant focused preset check for scene edits.
- Next work owner-directed. Preserve unrelated dirty core/spec/test files and
  user misc/diagram-atlas.md. Stage explicit task files only; no push/reset or
  history rewrite. Significant verified scene change committed locally.

### Previous mirror milestone and workflow (preserve)

- Owner-authorized perfect-mirror spike milestone complete. Select
  “Mirrors · colored boxes” or ?scene=mirrors. It reuses the boxes source and
  appends floor/wall panels (4 mirror triangles, 32 total). Choose 3 or 8 surface
  interactions; at 1 interaction mirrors are black. Perfect, opaque, two-sided,
  flat geometric reflection with 0.95 linear RGB reflectance. Glossiness,
  specularity/metallicity controls, Fresnel, refraction and material DSL deferred.
- Runtime changes only in spikes/webgpu-pathtracer. SPEC-0190 experiment notes
  precede code and record independent spec/conformance approval. SPEC-0190 and
  SPEC-0200 production profiles remain Draft. No new production requirement IDs.
- Latest owner workflow still applies: no automatic full repository suite for
  spike-only edits. Use focused tsc/Biome, relevant CPU/GPU and source checks,
  plus spec lint. Broaden only for shared-library work, promotion or unresolved
  findings. No full repository suite or atlas regression run for this milestone.

### Mirror implementation and evidence

- mirror-geometry.ts appends panels and centralizes private triangle packing.
  Source position/normal/RGBA/weight/bone channels remain intact. Explicit tag
  0/1 occupies packed normal.w padding; cached primary tag uses albedo.w padding.
  No new GPU buffers/bindings or material ABI. Original triangles/IDs/BVH stay.
- trace.wgsl sampleSurface selects existing diffuse or delta mirror scattering.
  A mirror skips Lambertian light/shadow work and samples one continuation in
  the shared transport loop. After a mirror event, the spherical emitter is
  intersected before farther geometry, using I/(pi*r^2). Inside exits terminate
  dark. Radius<=EPSILON(0.0001) is point-like for reflected visibility only;
  stable direct sampling remains unchanged. Environment/reflection offsets and
  accumulation use existing mechanisms. Previous diffuse light behavior remains.
- Angular/circular map guards reject mirror receivers with zero cached diffuse
  RGB/candidates while retaining valid captured mirror hits for transport.
  Mirror geometry still occludes other receivers. Atlas inherits the shared
  frame guard only; its optimization/workflow remains parked.
- Tests-first evidence: mirror-geometry CPU check initially failed missing module;
  browser baseline fingerprints matched, then failed missing scene. Tiny-emitter
  review finding reproduced with 1e-20 radius before the EPSILON policy/guard.
- Final mirror-geometry-check.ts and loop-source-check.ts PASS, as do dedicated
  spike tsc/Biome and spec lint. No traversal rewrite changed (nine targets).
- mirror-check.mjs PASS on SwiftShader: original/bounded mode, exact old boxes
  ray/circular hashes, deterministic batching/BVH-brute mirror image, 1,466
  reflected pixels, three zero-RGB/zero-candidate receiver witnesses per angular/
  circular path, cache reuse, orbit/scene resource retention and scene round trip.
  Replacement/disposal also pass with and without timestamp support.
- mirror-fixtures.ts probes the actual transport with test-only private counters:
  20 directed cases per loop mode on BOTH SwiftShader and native NVIDIA Pascal
  (Chrome157.0.8103.79). Includes oblique/front/back reflection, two-mirror RGB
  throughput, environment, diffuse target, emitter, nearer blocker, inside exit,
  interaction cutoff and tiny-radius fallback. Native loop output matches exactly.
- Native 384×288 / 256 samples / 3 interactions demo screenshot visually inspected;
  floor/wall reflect colored boxes and spherical light. Longer/indirect paths can
  be noisy; no denoising, clamping or artificial roughness added. No mirror
  performance improvement claimed. Independent final conformance: no blockers.
- Reproduce relevant check only: npx tsx spikes/webgpu-pathtracer/mirror-geometry-check.ts
  or node spikes/webgpu-pathtracer/mirror-check.mjs. Evidence is temporary:
  /tmp/pathtracer-mirror-{red,first,final,tiny-red,native-final}.log,
  /tmp/modeler-mirror-native-result.json and /tmp/modeler-mirror-native.png.
  Two intermediate native launches lost their external test server and timed
  out; final paired server/native process completed successfully and cleaned up.
- Next work owner-directed. Reflection/refraction/glossy material extensions need
  recorded decisions/spec notes first. Earlier shadow-caching scope question was
  superseded by mirror work; no secondary shadow cache/controls implemented.

### Retained circular defaults and repository cautions

- Previous circular optimization a74cf27: SAH BVH / 32-triangle teams are spike
  defaults. ?bvh=median and team8 preserve references; 8/16/32/64 remain selectable.
  Overall Shadow rays, original loop mode and 8×8 map default unchanged.
  Low-level buildBvh default stays median for fixtures. Native full-tendrils
  512×384 medians: setup8.158→5.616s, projection6.784→4.614s, cached diffuse
  1.182→0.596s; images/masks exact. Cold SAH build7.49s versus median1.80s and
  +0.82MiB nodes documented. AABB depth/frustum/hybrid culling prototypes discarded.
- Keep optional loops=bounded from842383e after mixed timings. Keep optional
  2×2 packet frontiers frome7aeb86; earlier eight-lane version ~40% slower.
  No universal GPU subgroup or performance guarantee. See spike README for data.
- Atlas84c28bc remains parked with unresolved SwiftShader hardware-clip near-apex
  4×4/hit1/cell7 mismatch (actual28528,0 / expected28656,0); native passed192cases.
  No oracle weakening or fix claim; compute clipping stays its default.
- Owned native Chrome/profiles and temporary Vite server cleaned up. /tmp evidence
  is ephemeral. Preserve extensive unrelated dirty core/spec/test work and
  TRACEABILITY.md. Stage explicit mirror task files only; user untracked
  misc/diagram-atlas.md remains untouched. No legacy/raytracer/webapp/third-party/
  dependency/control-plane changes, no push/reset/history rewrite. Local commit
  checkpoints significant verified spike work.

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
