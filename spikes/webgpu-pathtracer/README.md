# Diffuse WebGPU tracing experiment

Throwaway proof of concept related to Draft SPEC-0190 and SPEC-0200. It is not
an approved/production backend or evidence of full specification conformance.
All experimental code stays here; the library and webapp do not import it.

From `modeler-v2/`, run:

```sh
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175/spikes/webgpu-pathtracer/` in a
WebGPU-capable browser. Drag/scroll uses the existing quaternion camera controls.
Use the controls to compare one surface interaction (direct lighting) with
three (diffuse indirect light), toggle hard shadows and restart sampling.

The scene is compiled by the existing modeler through an injected experimental
adapter. It emits 28 static triangles. Each compute invocation traces a pixel
sample through the triangle list. Samples accumulate in linear RGB; exponential
exposure and the piecewise sRGB transfer are applied only for display. A seeded
integer sampler depends on pixel/sample/bounce/dimension, not callback timing.
Only one sample is in flight; changing the view/settings restarts accumulation.
Camera movement retains the triangle buffer.

`sampleDiffuse` is a deliberately small scattering boundary returning direction,
path weight, probability density and event type. Surface records retain original
geometric normal and front-facing classification separately from the oriented
shading normal. These preserve useful extension points for reflection/refraction;
neither effect is implemented here.

The experiment uses raw DSL RGB as diffuse albedo and one authored point light
with inverse-square falloff, plus an explicit fixed dim environment. It does not
apply the raster hue/Phong profile or implement the proposed MATERIAL syntax.
It is a lighting experiment, not an image-parity test.

## Verification

With existing library and wrapper dependencies installed:

```sh
npx tsc -p spikes/webgpu-pathtracer/tsconfig.json
node spikes/webgpu-pathtracer/check.mjs
```

The browser check reuses the wrapper's installed Playwright and library Vite;
no new dependency is added. It requires a real WebGPU implementation, fails if
initialization is unavailable and exercises actual compute/render/readback.
It launches Chromium with a software adapter for portable correctness evidence,
not physical GPU performance. CHROME_PATH can select a browser executable.
Screenshot output: `/tmp/modeler-pathtracer-spike.png`.

2026-11-19 evidence: strict spike typecheck and all nine browser check groups
pass on Chromium/SwiftShader, including actual compute output and GPU readback.
The full library check also passes (733 tests, three explicit browser-suite
skips). With the fixed 16-sample, seed 7 fixture, summed linear RGB was 6053.37 for
direct shadowed lighting, 6189.72 without shadows and 7186.17 with three surface
interactions. These are experiment diagnostics, not approved image oracles or
cross-device numeric promises. Orbit/reset and sampling changes retain one
geometry upload. The screenshot was inspected for scene visibility and layout.

## Limits and questions to measure next

- Brute-force intersection is intentionally limited to this tiny scene; a BVH
  is needed before attempting tendrils or representative large meshes.
- No retained-bone animation/refit, dynamic topology, material system, glass,
  area-light sampling, denoising, production capture, recovery or resize API.
- Only bone-zero static geometry and the first authored point light are used;
  dimensions are fixed per load (`?width=128`, integer 64..512).
- The asynchronous readback hook is for sequential experiment checks, not the
  concurrent snapshot-safe capture required by SPEC-0130.
- Elapsed times include scheduling, submission/fences and the chosen browser
  adapter. They are not isolated GPU timings or an interactive FPS promise.
- The single-kernel transport loop is a starting experiment, not a decision
  against staged/wavefront processing. Compare alternatives after BVH work.

Do not promote this code into src/. Record findings, settle the production
specification decisions, and implement through the approved tagged-test workflow.
