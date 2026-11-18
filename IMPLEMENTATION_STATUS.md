# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Current objective and status

- Latest objective completed: comparable legacy-inspired tendrils webapp sample,
  authored as ../webapp/public/samples/tendrils.mdg and registered in SAMPLES.
  Original modeler/models/tendrils.mdg was read only and remains untouched.
- Seven original arm orientations, bounded tapering growth, weighted seeded side
  branches, closed/capped 12-point circular profile, green-to-warm color drift,
  a scene light and 16s/24fps full camera orbit. Bounded repeats replace legacy
  recursive termination/implicit spinning track and old shader uniforms.
- Sample geometry probe: 2,250 segments / 43 paths / 54,860 triangles, finite
  buffers and zero disconnected consecutive segments within a path. Main repeat
  transforms advance isolated STEP invocations; side branches use 55*{} LINETO
  because the drawable itself advances the local frame (avoid double stepping).
- New wrapper browser case checks both backends, filled opaque/framed preview
  and PNG, backend-independent seeded STL bytes, camera quarter turn/playback.
  Final REQUIRE_WEBGPU=1 npm test: all 12 cases pass, none skipped. Final library
  check with both real backend suites: all 668 tests / 186 files, builds/lint/
  specs/traceability pass; 231 IDs / 225 covered, six superseded. No engine/API
  changes or new requirement IDs. Inspected screenshots at
  /tmp/modeler-tendrils-webgl2.png and /tmp/modeler-tendrils-webgpu.png.
- Wrapper files for this task are outside the nested git repo: new sample,
  src/main.ts registration, README.md and test/browser.test.mjs. Wrapper remains
  outside the library specification-driven implementation flow.

- Previous objective completed: test WebGPU in the separate webapp. Added a
  Preview renderer selector and ?backend=webgpu deep link; matching studio WGSL
  shader; generation-safe async initialization and fresh canvas on switching.
  Source/parameter values persist; playback pauses and restarts at zero.
- Verified REQUIRE_WEBGPU=1 npm test in webapp: all 11 cases pass, none skipped.
  Sphere/ring/primitives have filled opaque preview/export surfaces, PNG/STL
  exports work, STL bytes agree across backends, and orbit playback/seek works.
  Failure/pending-switch cases preserve source and parameter count=4. Metadata
  controls disable during startup and reappear enabled after compilation.
  Independent wrapper conformance review PASS after closing that parameter race.
- Webapp changes are outside the nested git repo: index.html, src/main.ts,
  src/shaders-webgpu.ts, test/browser.test.mjs, README.md. The wrapper README
  explicitly keeps its UI outside the library spec-driven implementation flow;
  no library runtime/API/requirements were changed by this integration task.
- Final library check with both real backend suites: all 668 tests / 186 files
  pass; 231 IDs / 225 covered, six superseded. Real Chromium SwiftShader/Vulkan
  evidence, no physical GPU performance claim. Inspected WebGPU primitives
  screenshot at /tmp/modeler-webgpu-webapp.png.

- Completed: explicit WebGPU raster backend (SPEC-0140, RND-R027–RND-R033) and
  owner-requested separation into src/render/webgl2.ts and webgpu.ts. index.ts
  is now a 22-line export facade. WebGL2 remains the default.
- SPEC-0140 Verified after independent spec/conformance reviewer PASS and
  ADR-0009 self-approval before implementation. SPEC-0130 clarified synchronous
  atomic errors versus deferred GPU validation/OOM (unavailable lifecycle).
- Explicit usage: await createWebGPUBackend(canvas), then pass the ready backend
  to synchronous createModeler({element:canvas,backend}). Use a fresh compatible
  canvas before a context is created. No automatic fallback. The separate webapp now offers explicit selection.

### Completed work and evidence

- Own adapter/device initialization, asynchronous WGSL pipeline creation,
  diagnostics, capability metadata, shared validated geometry/frame snapshots,
  uint16-to-uint32 bone transport, canonical clip-depth conversion, 32 bones,
  four lights, existing Phong/hue shading, and fixed custom WGSL ABI.
- Straight RGBA8/depth24plus offscreen geometry pipeline; separate fullscreen
  premultiplication pass to the canvas. Canvas texture allows COPY_SRC for
  native presentation observation. Offscreen captures remain straight RGBA8.
- Synchronous upload/render/resize; atomic known-limit/allocation rejection;
  async GPU errors mark unavailable. Explicit replacement required after loss.
- Capture submits before first await, maps a padded readback buffer, removes
  256-byte row padding, and preserves invocation-time pixels during subsequent
  geometry/frame/size replacement. Disposal/loss/errors reject RND-E005 and
  release all owned resources; device destruction is idempotent.
- Official @webgpu/types dev dependency supplies source types; public factory
  declarations expose only shared/backend option types. No browser/device
  access on import. Default root bundle remains WebGL2.
- 17 new CPU tests plus real WebGPU browser fixture (adapted shared raster
  fixture) cover options, failures, diagnostics, injection, validation, value
  reuse, frame snapshots, sizing, capture, disposal, loss and uncaptured errors.
- Final MODELER_RENDER_BROWSER=1 MODELER_WEBGPU_BROWSER=1 npm run check PASS:
  all 668 tests / 186 files; typecheck, lint, spec lint, traceability and ESM/UMD
  builds/declarations pass. 231 requirements / 225 covered; six superseded,
  no uncovered active requirements. Webapp npm test: nine browser tests pass.
- Real WebGPU Chromium google/swiftshader PASS: orientation/depth/winding,
  normals/lights/weights, matrices, opaque/fractional alpha, straight capture,
  native premultiplied presentation, concurrent replacements, empty geometry,
  invalid WGSL RND-E002. Physical GPU performance has not been measured.
- Browser commands after build: npm run test:webgpu and test:render-contract.
  CPU CI explicitly skips integrations unless MODELER_WEBGPU_BROWSER=1 and/or
  MODELER_RENDER_BROWSER=1. Browser/adapter absence explicitly SKIPs standalone
  runner; opt-in Vitest requires actual PASS. Chromium WebGPU software test
  flags: enable-unsafe-webgpu, use-vulkan=swiftshader, enable-features=Vulkan,
  disable-vulkan-surface. Browser helper accepts extra flags per caller.

### Earlier work to preserve

- SPEC-0060 and SPEC-0130 Verified shared WebGL2 raster contract. Capabilities,
  fixed GLSL override ABI, accepted snapshots, atomic sizing and safe capture.
  Context-loss handler releases stale handles before restoration; never delete
  previous-generation handles against the restored context (INVALID_OPERATION).
- Static camera/light-only playback reuses complete geometry inputs per compile
  under API-R022, preserving signed zero. Compiles always rebuild and camera/
  light state always refreshes. Shared backend upload compares owned values,
  not object identity. Do not regress determinism or selector pass isolation.
- Iteration, animation, rule lights, scene cameras/targets, linerule and named
  profiles remain Verified. Preserve independent per-t profile templates,
  cap path ids/winding/self-intersection/mixed-profile rules, auxiliary-pass
  inertness, track cycle/depth/maxiter guards, and no implicit DSL t.
- Webapp primitives.mdg has five solids on silvery disc and 12s/24fps camera
  orbit. Wrapper shader alpha is clamp(1+color.a), preventing clear interiors.
- Prior detailed semantics live in specs and ADR-0010 through ADR-0013.

### Next task / open questions

- Current objective complete. Shadows, ambient occlusion, ray tracing and
  progressive refinement need separate approved specs; both current backends
  honestly advertise empty optional feature sets. The webapp selector is implemented; WebGL2 remains its default.
- Other candidates: physical GPU performance/visual testing, scene camera fov
  and host-orbit precedence, independent track sampling, P3 parity harness.
- No blocking questions. No claims of hardware ray tracing or automatic recovery.

### Repo state and cautions

- Branch main; backend checkpoint 40aeaf7 (WebGPU), wrapper evidence 9e94ca5;
  previous ff7d32c (WebGL2).
  Latest wrapper verification is recorded in this handover; UI files live outside
  this nested repository. Never push or rewrite.
- Large earlier verified animation/camera/light/profile changes were already
  dirty/untracked. Preserve them and exclude from the backend checkpoint.
  Root webapp/.opencode are outside the nested modeler-v2 git repository.
- modeler/ and loop control-plane files remain read-only. Background loop still
  stopped at iteration 12. Re-read specs/tests/git rather than trusting this map.
