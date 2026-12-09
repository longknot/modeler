# Texture mapping spike

Initial, isolated implementation of local base-color image sampling using the
existing `u/v` weight channels. This is a standalone experiment, **not a texture
feature in the production webapp, DSL or path tracer**. No engine source changed.

## Run

From modeler-v2 (with its dependencies installed):

```sh
cd spikes/texture-mapping
npm run dev
```

Open http://127.0.0.1:5177. No additional dependencies, network image service or
uploads. Production bundle: `npm run build`. CPU tests: `npm test`. Native
Chrome/NVIDIA tests: `npm run test:browser` (same harness as the core).

## Try

- The reference quad maps U left→right and V bottom→top. Top is red/green;
  bottom is blue/yellow. Inspect the complete source below the viewer.
- Choose **Swept profile**: U advances around its section, V along the path.
  The final profile vertex repeats the first position with U=1, preserving the
  texture seam instead of interpolating U backwards from .75 to 0.
- Open a local PNG/JPEG; invalid images retain the accepted texture. Encoded limit
  16MiB; decoded limit 4096 per dimension /16 million pixels. Re-selecting the same
  file works. Latest selection or reference reset wins over earlier async decoding.
- Adjust independent scale/offset, repeat/clamp and nearest/linear filtering.
  Formula: `uv = weights.xy * scale + offset`, then sampler wrapping/filtering.
- Textured hue defaults off. Enable it explicitly to combine the old hue effect
  with the texture. Disable texture to get the exact original raster hue behavior;
  the textured-hue checkbox has no effect on that legacy branch.
- Drag/scroll to orbit/zoom. **Save scene PNG** exports only the scene at768×768.

## Rendering and ownership

Uses the actual engine's geometry, camera, custom-GLSL backend interface and scene
PNG export. Per-fragment sampling reads interpolated weights; there is no CPU
baking of vertex colors. Input sRGB RGB is decoded by SRGB8_ALPHA8 sampling,
multiplied by linear vertex RGB, lit in linear space and encoded to sRGB for
textured output. Legacy output remains unchanged. Texture alpha is ignored.
Top-first decoded image rows are explicitly flipped on upload. New textures are
accepted atomically, old handles deleted, accepted CPU bytes retained for context
restore, and all resources/listeners released on disposal.

This public-backend wrapper draws twice to bind/configure its added uniforms;
that is a prototype compromise, **not a production performance measurement**.
There are no mipmaps yet, so receding/fine patterns can alias. Browser decoding
is bounded after decode; production should investigate header checks/worker decode
for large compressed files. No guarantee of identical image bytes across GPUs.

## Scope and next implementation

One image applies scene-wide. No named material slots, MATERIAL syntax changes,
texture persistence, automatic UV generation, analytic BALL wrapping, surface
normal maps, WebGPU raster or path tracing. BALL currently repeats its frame
weights at every mesh vertex, so it needs generated spherical coordinates later.

Production promotion should specify named immutable image resources and texture
material records; explicit hue selection; backend capabilities/admission;
UV transport and sphere mapping; filtering/mip selection; compile/capture/context
lifecycles; and textured BVH/photon cache behavior. Existing generic weights and
old scenes must remain compatible. TEX-S001..006 are spike-local requirements;
they do not allocate production traceability IDs. SPEC.md and PLAN.md record
review and test targets. See results.json for actual verification evidence.

Native tint compatibility (SPEC0320): texture-off now follows the native H/L
shader. This isolated custom-shader experiment retains its explicit optional
u-palette multiplication only while texture is enabled; production renderers
interpret H/L as color and leave u/v independent. This is not production material
or texture authoring syntax.
