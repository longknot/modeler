# modeler-v2

A specification-driven rebuild of the `modeler.js` 3D modeling language as a
modern JavaScript/TypeScript library (WebGL2).

The legacy implementation in `../modeler/` is a **read-only reference**. The new
implementation lives here. Specs in [`spec/`](./spec) are the source of truth;
code exists to satisfy approved specs.

## Status

Scaffold. No engine behavior is implemented yet. The first milestone is
[`spec/0010-language-grammar.md`](./spec/0010-language-grammar.md).

Scope decisions (ADR-0003): we target the `.mdg` **grammar**, not the legacy
corpus. Existing models are reference-only; tests use purpose-built fixtures. The
text preprocessor is **superseded** (ADR-0008); semantic parameters, presets,
and modules are specified in `spec/0025-parameters-and-modules.md` (Draft).

v1 engine scope (ADR-0005): the evaluator is static at `t = 0`; transforms live
in the IR; parameter metadata and animation are `Deferred`.

Renderer/API scope (ADR-0006/0007): WebGL2 only, 32 bones, non-indexed geometry,
built-in shaders with host override. The editor is a separate wrapper
application, not part of the library package.

The [Rendering Backend Contract](spec/0130-rendering-backend-contract.md) and
[ADR-0014](adr/0014-multiple-rendering-backends.md) separate technology from mode.
WebGL2 implements the described raster profile. Existing injected backends may
keep the six-method interface; capability discovery is optional for those hosts.
WebGPU raster is available through the explicit asynchronous factory below.
Shadows, ambient occlusion, and ray tracing remain future effects.

```ts
import { createWebGL2Backend } from 'modeler-v2/render';

const backend = createWebGL2Backend(canvas, {
  mode: 'raster', features: [], shaderLanguage: 'glsl-es-300',
});
backend.getCapabilities(); // webgl2, raster, no optional effects
// Pass the ready instance to createModeler({ element: canvas, backend }).
```

Unsupported explicit modes/effects/languages throw `RND-E006`. Shared input and
resize failures use `RND-E008`; existing shader, bone, and capture codes remain.
Run the real WebGL2 contract integration after `npm run build`:
`npm run test:render-contract` (or opt into the tagged Vitest case using
`MODELER_RENDER_BROWSER=1`).
The default test run explicitly skips this browser integration; a passing real
browser run is required before marking the renderer verified.

To use WebGPU, choose a fresh canvas before creating the modeler:

```ts
import { createModeler } from 'modeler-v2';
import { createWebGPUBackend } from 'modeler-v2/render';

const backend = await createWebGPUBackend(canvas);
const view = createModeler({ element: canvas, backend });
```

The factory prepares its owned device and WGSL pipelines before resolving.
`WebGPUBackendOptions.shader` accepts WGSL using the ABI in
[SPEC-0140](spec/0140-renderer-webgpu.md); GLSL overrides remain WebGL2-specific.
Backend selection is explicit. Device loss requires host replacement; the
backend reports unavailable. WebGL2 remains the default. Concrete backends live
in `src/render/webgl2.ts` and `src/render/webgpu.ts`; `index.ts` exports the API.
After building, `npm run test:webgpu` runs real WebGPU conformance (explicit
SKIP if no browser/adapter). `MODELER_WEBGPU_BROWSER=1` enables its Vitest case.

## Principles

- **Spec before code.** Only `Approved` requirements may be implemented.
- **Traceability.** Every requirement (`AREA-RNNN`) has at least one test titled
  `[AREA-RNNN] ...`.
- **Determinism.** Seeded RNG and `seek()` reproduce identical output.
- **Pure core.** No `Math.random()`, no direct DOM/GL/IO in engine modules;
  host adapters own those.

## Layout

```
spec/        Specifications (source of truth) + generated TRACEABILITY.md
adr/         Architecture Decision Records
src/         Library source (language, ir, evaluator, geometry, render, ...)
test/        Conformance tests, fixtures, parity
scripts/     spec-lint, traceability, parity harness
```

## Commands

```sh
npm install
npm run dev            # vite dev server
npm run typecheck      # tsc --noEmit
npm run lint           # biome check
npm run lint:specs     # validate spec structure/metadata
npm run traceability   # coverage report; fails on gaps
npm test               # vitest
npm run build          # vite library build + .d.ts
npm run check          # typecheck + lint + specs + traceability + test
npm run parity         # legacy parity harness (stub)
```

## Workflow

`/spec-new` → `/spec-review` → approve → `/plan` → `/implement` → `/verify`.
See `../AGENTS.md` for the full contract.

## License

MPL-2.0. See [LICENSE](./LICENSE).
