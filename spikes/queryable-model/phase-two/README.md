# One linkage, two views

**One compiled program can serve independent views and track queries.**
The views share the lowered program and static projection targets. Each
view evaluates the scene for its own animation plan, checks its own bone
limit and uploads its own geometry. Each host track lookup starts with
fresh selectors. This separation is what keeps a read from changing
the animation.

## Try it

From the library root with dependencies installed, run the following.

```sh
node spikes/queryable-model/phase-two/build.mjs
node spikes/queryable-model/phase-two/check.mjs
node spikes/queryable-model/phase-two/browser.mjs
```

Open [dist/demo.html](dist/demo.html) after building. The generated file
works offline and needs two WebGL2 contexts. The last check uses Playwright
Chromium with SwiftShader. Only the source and tests are tracked.

Drag **Time** to 0.500 s in view A. The orange driver crosses the horizontal
guide. The blue slider moves left to keep the rod at length 1. Turn the
camera or change **Lift** to move the green ball. View B keeps its own
settings. The spheres are MDG geometry. JavaScript projects the two track
samples into the view and draws the gold rod over them using SVG. The
white dots should stay on their joints.

## What the experiment established

1. **Timed queries solve a constraint at the requested instant.** In
   [the fixture](linkage.mjs), the driver travels from Y = −0.8 to +0.8
   in one second. The first intersection along the guide has X = −0.6
   at both keys. Interpolating those results would leave X = −0.6 at
   the midpoint, shortening the rod by 40%. Sampling the driver first
   and solving the connection gives X = −1 at the midpoint. Across
   201 shuffled times from 0 to 2 s, maximum length error was
   3.33 × 10⁻¹⁶. Both queried points matched the independently sampled
   view anchors within 10⁻⁵.
2. **A definition has no occurrence history.** An isolated sequential
   selector chose X = 1. An earlier scene consumer advanced that selector,
   so the scene's guide anchor was at X = 2. Reading the definition
   before or after a sample left the sample unchanged. A qualified,
   unused resampling alias remained available after lowering, with a
   single module resolution across both attachments and host reads.
3. **Sharing has a specific boundary.** Two views and the host reused one
   static mesh and index. The test backends each received one upload.
   A third backend with room for one bone failed with ANIM-E005 and
   was disposed. Changing one camera, time and live value left the peer's
   anchors, camera, live values and submitted frames unchanged.
   In Chromium, the peer was positioned only once. Forcing both canvases
   to redraw left the peer's PNG identical, and seeking back restored
   both PNGs byte for byte. This checks rendering correctness. It does
   not measure GPU memory or imply shared GPU buffers.

## Host contract under test

The generated ES module exports `compileModel`. A successful compile
returns `{ ok: true, model }`. Lookups and attachment return
`{ ok: true, value }` or `{ ok: false, diagnostics }`.

```js
// With a successfully compiled fixture and two canvas elements
const slider = model.track('SLIDER').value;
const front = model.attach({ element: canvasA }).value;
const side = model.attach({ element: canvasB }).value;
front.seek(0.5);
side.seek(0.25);
const point = slider.sampleTime(0.5).position; // [-1, 0, 0]
const screen = front.project(point);
front.dispose();
side.dispose();
model.dispose();
```

- `keys()` returns detached resolved frames, including a closing key.
  `closestPoint(center)` and `firstIntersection(center, radius)` search
  that ordered polyline. A valid miss returns `null`.
- `sampleTime(seconds)` uses the engine's timed sampler. A failed
  connection throws ANIM-E008. Invalid inputs throw API-E004.
  An empty definition has no keys and returns `null` for valid reads.
- The model owns cached tracks and surfaces until disposal. Close all
  views first. A premature disposal throws API-E004 and leaves the model
  usable. Existing handles expire on disposal. Detached copies survive.

## What would need to change for production

[build.mjs](build.mjs) exposes private engine operations in a throwaway
bundle by applying guarded text substitutions in memory. Rebuild after
source changes. These hooks depend on source layout and bypass TypeScript
access checks. A production design would need typed interfaces for three
operations.

- Preserve qualified track operands as private lowering metadata beside
  the validated scene, including bindings that disappear from the IR.
- Collect a named track in a fresh evaluation context using the same
  sampler and connection solver as the scene. Keep a separate cache
  for isolated definitions.
- Prepare a view from a lowered scene and a shared projection resolver,
  leaving backend admission, animation state and uploads with the view.

The [experiment plan](SPEC.md) limits this probe to synchronous native
geometry, explicit seeks, seed zero and model defaults for definition
reads. No changes to the production API, serialized scene, MDG language
or `captureProjectionTargets`. The latter still reports only reached
targets. Memory release helpers remain optional future work.
