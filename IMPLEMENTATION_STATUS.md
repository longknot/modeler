# Implementation Status

> Durable handover for fresh sessions. Treat this as a map, not ground truth:
> verify specs, source, tests and git before acting.

## Handover

### Current completed work and owner-directed workflow (2026-11-22)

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
