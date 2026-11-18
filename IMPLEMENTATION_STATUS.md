# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Current objective and status

- Completed the owner's request to record retained playback and hierarchical
  solar-system animation in a new specification. SPEC-0160 is Approved;
  ADR-0015 is Accepted after independent spec-reviewer PASS and ADR-0009
  self-review. This task changed documentation only; no engine implementation.
- ANIM-R010 through ANIM-R027 define uniform/bone/dynamic plan selection,
  no-mesh-work retained playback, independent invocation scopes, reference
  frame composition, profile/topology fallback, palette policy, deterministic
  seeking, posed exports, lifecycle and dual-backend solar acceptance.
- Logical scope nodes do not imply GPU slots. Palette entries belong to affine
  render bindings; identity zero leaves 31 nonidentity entries. Excess actual
  bindings fall back to CPU, preserving valid DSL scenes. Current quaternion
  interpolation is unchanged; replay reference scalar frame operations and
  retain the builder's existing final-boundary normalization.
- Next implementation step is explicitly gated: amend API-R013/R014/R015/R022
  and baseline animation prose first, then tagged tests and camera/light-only
  retained execution. Bone hierarchy and posed export follow. New spec includes
  the requirement/test map and phased implementation plan; implementation is
  not authorized or performed merely by recording this specification.

- Previous owner request: recommend smooth playback while preserving shape-driven
  animation. Recommendation is a compiled dependency plan with separate uniform,
  bone-transform, geometry-deformation and conservative topology-change paths.
  Implement camera/light-only caching first, then DSL bone bindings. No engine
  performance or bone-binding changes were made in this recommendation task.
- Added wrapper-only breathing-ring.mdg and sample-menu registration to demonstrate
  existing animated line-profile deformation: fixed centerline, radius .1 to .3
  and back over four seconds, 1,728 triangles throughout. Browser test on WebGL2
  and WebGPU checks changing STL/visible surface, exact full-cycle STL return and
  playback. See webapp README and test/browser.test.mjs. Wrapper is outside the
  engine's spec-driven package; no new library requirements were introduced.

- Latest read-only playback audit: confirmed the legacy renderer retains GPU
  vertex buffers after CreateBuffers.Completed and updates camera/bone matrices
  in Render (modeler/src/WebGLView.pas:808,935). This is the key architectural
  difference behind current choppy tendrils playback.
- The local modeler-v2-camera worktree is clean at117438a, branch spec/0110-camera;
  play/pause/seek remain deferred stubs there. It contains no newer playback
  optimization waiting to merge. Current main already has partial mesh reuse.
- Main evaluateAt still evaluates the entire static growth, generates a15.8MB
  JSON geometry key every tick, calls upload again, and compares84.6MB of
  unchanged vertex arrays. For this455,044-triangle camera/light-only scene,
  all measured geometry keys and owned snapshots remain identical.
- Local Node timings: evaluation66–119ms, JSON key220–229ms, buffer comparison
  58–86ms; seek with a dummy backend261–277ms. Chromium V8 profiling on software
  SwiftShader: geometry key53–66% of sampled time, buffer comparison17–23%.
  Profiles saved in /tmp/tendrils-{webgl2,webgpu}-playback.cpuprofile. These are
  diagnostic local timings, not a physical GPU/user-device FPS claim.
- Next performance task (not implemented): spec and implement time-dependency
  separation so camera/light-only ticks sample cached tracks/uniforms without
  regenerating geometry/profile streams, JSON fingerprints, or vertex scans.
  Preserve deterministic RNG/pass isolation and conservative fallback for
  time-dependent geometry/profiles; do not bypass public mutation detection by
  assuming object identity implies unchanged user arrays. No runtime change
  was made during this audit.

- Completed owner-authorized legacy tendrils fidelity correction after comparing
  root tendrils.png/tendrils2.png with the earlier wrapper sample.
- SPEC-0150 Verified: EVAL-R019 scaled local movement/track composition and
  EVAL-R020 size-based invocation pruning. SPEC-0040/0070 amended first; approval
  recorded under ADR-0009 after independent spec review. Independent conformance
  review PASS; no existing test expectations were weakened or changed.
- Current source and spec amendments remain in the working tree, interleaved
  with the earlier verified/uncommitted iteration, animation, light, camera and
  profile implementation. Do not stage entire evaluator/spec files merely to
  checkpoint this task; that would include unrelated baseline work.

### Completed work and evidence

- SPEC-0160 and ADR-0015 independent specification review PASS, no unresolved
  blockers. Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1 npm run check
  passes: 686 tests / 187 files plus type/lint/specs/traceability/build. Log:
  /tmp/retained-animation-spec-check.log. 251 requirement IDs / 227 covered;
  18 newly Approved requirements await implementation tests, six superseded.
  No orphan tags or uncovered Implemented/Verified requirements. Existing
  SPEC-0070/0100 receive only planned-extension links; their Verified runtime
  requirements have not been changed. No runtime or legacy files changed.

- Breathing-ring wrapper demo verification: REQUIRE_WEBGPU=1 npm test passed
  all 13 browser cases with zero skips, including actual WebGL2/WebGPU rendering,
  stable triangle count with changing vertex data, deterministic cycle return
  and playback. Thin/thick WebGPU screenshots inspected directly. Full library
  MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1 npm run check also passed:
  686 tests / 187 files, specs/lint/types/traceability and build checks green.
  Logs: /tmp/breathing-full-browser.log and /tmp/breathing-full-check.log.

- src/evaluator/frame.ts translates by rotate(orientation, scale * offset),
  preserving signed scale and source order. src/evaluator/index.ts composes
  sampled track offsets with caller scale before sampled scale multiplication.
  Both attach(:) and iterate(*) clauses are covered.
- Positive minsize prunes known ordinary geometry/light rule calls at
  abs(scale)<=cutoff after local body transforms, before RNG/depth/frontier
  effects. Null/zero disables cutoff. Negative/nonfinite values return EVAL008.
  Profiles and track collection (including camera/target) remain exempt;
  unknown names still fail and live branches retain hard depth/stack guards.
- 18 new tests in test/conformance/evaluator/scaled-growth.test.ts cover axes,
  signed/zero scale, ordering, both track clauses, DFS/BFS, equality, RNG,
  guards, invalid input, light pruning and auxiliary exemptions.
- Full MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1 npm run check PASS:
  all 686 tests / 187 files; typecheck, lint, specs, traceability, ESM/UMD build
  and declarations pass. 233 requirement IDs / 227 covered; six superseded,
  no uncovered active IDs or orphan tags. SPEC-0150 status subsequently Verified;
  spec lint/traceability regenerated successfully.
- Webapp sample now restores original ARM weights98/2/3, recursive ARM/RARM
  branching, all seven arm orientations, RARM rotations180/120/60/-120/-60,
  radius-one/eight-point profile, .99 taper, red increment .0075, minsize .02.
  Current seed: 27,829 segments / 455,044 triangles (about 85 MB vertex data).
  This is substantially heavier than the earlier finite one-level approximation.
- Wrapper-only H1 material selects direct RGB (no hue multiplication), white
  Phong highlights with power40, using explicit scene lights. GLSL/WGSL agree.
  Other samples keep their existing studio material. No library renderer API,
  shader defaults or DSL material directives were changed.
- Camera orbit remains16s/24fps with385 frames. Radius40 avoids clipping; LIGHTS
  attaches CAMERA and offsets local z-360, keeping white light at radius400
  behind the camera. This closes the dark-backside issue found during review.
- Primitive sample local lengths adjusted for corrected scale: disc uses local
  depth1/14 at scale.28 for world.02; cylinder uses2.5 at scale.052 for world.13.
- REQUIRE_WEBGPU=1 webapp npm test PASS: all12 cases, zero skips, after headlight
  and radius40 corrections. New tendrils case verifies opaque/framed PNG, actual
  preview, backend-independent STL, quarter-turn seek/playback and visibility/
  framing at8/12/16 seconds. An added warm+green pixel assertion is checked in
  the targeted tendrils rerun. Screenshots: /tmp/modeler-tendrils-webgl2.png,
  /tmp/modeler-tendrils-webgpu.png and per-backend -8/-12/-16 variants.
- Reference images inspected directly. Current render has compact tightening
  spirals, repeated smaller branches and green/gold/orange surfaces. The seeded
  RNG differs intentionally from legacy, so exact random branch placement and
  screenshot pixel identity are not claimed. modeler/ remains untouched.

### Earlier verified work to preserve

- WebGPU backend SPEC-0140 and shared backend SPEC-0130 Verified; WebGL2 remains
  default. Concrete backends in webgl2.ts/webgpu.ts, index.ts export facade.
  WebGPU async factory prepares an owned ready device before synchronous
  createModeler injection. No automatic fallback/recovery, no optional effects.
- Webapp Preview selector/?backend=webgpu, generation-safe async startup/fresh
  canvas, matching GLSL/WGSL studio shaders and source/parameter preservation.
  Metadata controls disable during initialization; stale success disposes its
  backend and stale failure cannot overwrite current state.
- Static camera/light-only playback reuses geometry within a successful compile
  under API-R022. Preserve complete geometry key/signed zero, fresh compiles,
  camera/light refresh, and accepted-value validation rather than identity.
- Preserve per-pass RNG/selector isolation, deterministic seek, repeat/divisor
  behavior, track cycle/depth/maxiter guards, and no implicit DSL t.
- Named profiles remain independent per-t templates with explicit selectors;
  preserve path ids, cap winding/self-intersection/mixed-profile rules.
- Scene camera pose/target resolution and roll are Verified. Fov and host-orbit
  precedence require a later approved amendment.

### Next task / open questions

- SPEC-0160 is the approved next-work contract. Preserve its full-time
  eligibility and no-grammar/no-key/no-scan/no-upload acceptance criteria.
  Camera/light caching comes first and requires no tendrils scene changes.
  Solar fixtures must show two planetary orbits, nested satellite orbits and
  observable axial spin, including fractional-time non-unit quaternion cases.
  Existing breathing-ring deformation remains a CPU fallback regression.

- Proposed performance specification: eligible camera/light/bone ticks perform
  no grammar expansion, JSON geometry fingerprinting, vertex-array comparisons,
  or mesh uploads. Retain a reference CPU fallback and deterministic seek/export.
  Bone eligibility must account for animated minsize pruning, position-dependent
  selection, profile/color changes, invocation context and the 32-bone budget.
  Posed STL export needs explicit matrix baking when GPU bones drive animation.

- Objective complete. Owner can inspect tendrils.mdg in either webapp backend.
  Potential follow-up: performance of the heavier recursive mesh; physical GPU
  measurements; optional effects (shadows/AO), WebGPU tracing/progressive modes,
  camera fov/host interaction or the still-stub P3 parity harness.
- Compatibility correction is global: sources relying on unscaled movement
  need local dimensions adjusted. No compatibility flag was introduced; see
  SPEC-0150 and README. Root API signatures and IR shape are unchanged.

### Repo state and cautions

- Branch main; earlier checkpoint52871e0 records sample evidence.
  Backend checkpoint40aeaf7, wrapper evidence9e94ca5. Never push/rewrite history.
- Existing large verified core changes were already dirty/untracked; keep them.
  New SPEC-0150 and scaled-growth tests plus evaluator/spec amendments are part
  of this task's verified working tree, not a clean isolated source commit.
- Wrapper files are outside the nested git repo: tendrils/primitives samples,
  shaders.ts/shaders-webgpu.ts, README and browser tests. Root is not a git repo.
- Legacy modeler/ and loop control-plane files remain read-only. Background
  loop is stopped at12. Verify claims against specs/tests/git on resumption.
