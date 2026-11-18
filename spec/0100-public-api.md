---
id: SPEC-0100
title: Public API
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-11-18
---

# SPEC-0100 — Public API

## Summary

Defines the library's public surface: version export, the `createModeler` factory
and lifecycle, parameter/preset access, the synchronous compile pipeline, and
export methods.

[SPEC-0130](0130-rendering-backend-contract.md) defines optional backend
capability discovery and the shared conformance boundary, exported by `./render`.
Existing six-method backend
injection, synchronous `createModeler`/`compile`, GLSL convenience options, and
default WebGL2 construction remain unchanged. Future asynchronous backend
factories prepare ready instances before injection; WebGPU/mode-specific
factory signatures require their own approved specs.

## Motivation

Legacy exposes `window.Modeler.createView(element)` plus a `View` object. We keep
the capability while making the API typed, ESM-first, and host-agnostic. The
public API is the only supported bridge between `.mdg` source and the
evaluator/geometry/renderer/export modules.

## Goals and Non-goals

**Goals**

- A small, typed, stable public API.
- Explicit lifecycle and disposal.
- Compile, static evaluation, geometry, and export accessible without the demo
  GUI.
- Headless/testable construction through an injected render backend.
- Typed parameter/preset metadata and module resolution through the public API
  (`spec/0025-parameters-and-modules.md`).
- A view-only orbit camera and an optional pointer/wheel controls helper
  (`spec/0110-camera-and-interaction.md`).

**Non-goals**

- The editor/demo application UI (separate package, later).
- Framework bindings (React/Vue) in v1.
- Animation/playback (deferred with `ANIM`, `spec/0070-animation.md`).
- Parameter declaration syntax itself; the grammar and semantics live in
  `spec/0025`.
- Light configuration, automatic render loops, and automatic canvas sizing in
  v1; camera/orbit behavior lives in `spec/0110`, and `ModelerView.resize` only
  updates the camera aspect and forwards an explicit host size to an injected
  backend (`RND-R005`).

## Terminology

| Term | Meaning |
| --- | --- |
| View | A `ModelerView` bound to a canvas or an injected backend. |
| Host canvas | The object supplied as `options.element` when no backend is injected. |
| Injected backend | A caller-supplied `RenderBackend` used instead of creating a WebGL2 backend. |
| Compile | Parse + lower + static evaluate + build geometry for a source string. |
| Compiled state | The most recent successful scene and `GeometryBuffers`. |

## Requirements

- **API-R001** (MUST) The package MUST export a `VERSION` string.
- **API-R002** (MUST) `createModeler(options)` MUST return a `ModelerView` bound
  to a host canvas or an injected `RenderBackend`, with an explicit idempotent
  `dispose()`.
- **API-R003** (MUST) The API MUST expose `getParams()`, `getPresets()`,
  `getParamValues()`, and `setParams(params)` with typed metadata and values.
- **API-R004** (MUST) The API MUST expose `play()`, `pause()`, `seek(t)`,
  `onProgress(cb)`, `exportSTL()`, and `exportPNG(w, h)`. In v1 the four playback
  methods MUST throw `API-E003`; export behavior is defined by API-R014/R015.
- **API-R005** (MUST) Calling any method other than `dispose()` after
  `dispose()` MUST throw `ModelerError` `API-E001`; method-specific argument or
  state errors MUST NOT take precedence over `API-E001`.
- **API-R006** (SHOULD) The API SHOULD be ESM-first with declaration files and no
  CommonJS-only entry points.
- **API-R007** (MUST) `getParams()` MUST return a new array of metadata from the
  most recent successful compile (empty before the first successful compile or
  after a failed compile), and `getPresets()` MUST return a new object mapping
  preset names to their values from the same compile. `setParams()` MUST accept
  and store a shallow copy of a params map, and `getParamValues()` MUST return a
  shallow copy of that stored map. `setParams()` MUST NOT re-evaluate or
  invalidate compiled state; callers recompile to apply new values.
- **API-R008** (MUST) `compile(source)` MUST be synchronous and MUST return a
  `CompileResult` with diagnostics; malformed user source MUST NOT throw.
- **API-R009** (MUST) `createModeler` MUST be synchronous; construction,
  lifecycle, compile argument, and params misuse MUST throw a typed
  `ModelerError` with an `API-E###` code, and `dispose()` MUST be idempotent and
  MUST NOT throw. Export dimension/capture/encoding failures are `ExportError`
  values (API-R015), not `ModelerError`.
- **API-R010** (MUST) Importing the library MUST have no DOM/WebGL side effects.
  With an injected backend, view construction and rendering MUST NOT access
  DOM/WebGL. DOM/WebGL access is permitted only for view creation without an
  injected backend and for the `EXP` PNG encoding fallbacks (`OffscreenCanvas`
  or a 2D canvas) explicitly invoked through `exportPNG` (`spec/0090`).
- **API-R011** (MUST) The editor MUST NOT be part of the library package; any
  editor MUST be a separate wrapper application/package consuming the public API
  (ADR-0007).
- **API-R012** (MUST) `ModelerOptions` MAY include an injected `RenderBackend`.
  When a valid backend is supplied, `createModeler` MUST NOT read the host
  element or access DOM/WebGL APIs, and MUST use the injected backend for all
  rendering and capture.
- **API-R013** (MUST) A successful `compile` MUST run `parse` → `lowerProgram` →
  `evaluate` (static `t = 0`, stored params, deterministic seeded RNG) →
  `buildGeometry(stream, { isosurfaces: scene.settings.isosurfaces })`, store
  the resulting scene and buffers as the compiled state, and, when the backend
  is available, upload them once and render exactly one frame using the camera
  `viewProjection`/`cameraPosition` defined by `spec/0110` and an identity bone
  matrix. Isosurface extraction uses the fixed `isoValue = 0` defined by
  `GEO-R009`. Stage diagnostics MUST be returned as `ok: false` with their
  original codes and messages.
- **API-R014** (MUST) `exportSTL()` MUST export the compiled geometry using
  `EXP` binary STL semantics. When there is no compiled state it MUST throw
  `API-E004`. A failed `compile` is defined as one that returns `ok: false`; it
  MUST clear the compiled state. An invalid `compile` argument or a backend
  `RenderError` during compilation is not a failed compile and leaves the
  previous compiled state unchanged.
- **API-R015** (MUST) `exportPNG(width, height)` MUST render the compiled state
  with the backend using the camera (`spec/0110`) and an aspect of
  `width / height`, then encode the captured pixels using `EXP` PNG semantics.
  When there is no compiled state or the backend is unavailable it MUST throw
  `API-E004` synchronously. Invalid dimensions, capture failure, and encoding
  failure MUST be reported as `ExportError` `EXP-E002`/`EXP-E004` (rejection of
  the returned promise after the synchronous precondition checks).
- **API-R016** (MUST) The package MUST expose exactly the public subpaths `.`
  (full API), `./language` (pure `LANG`/`EXPR` front-end), and `./render`
  (WebGL2 backend); no editor subpath or CommonJS-only entry point MUST exist.
  The root MUST re-export `ExportError` (from `EXP`) and `RenderError` (from
  `RND`) so callers can use `instanceof` without a separate entry point.
- **API-R017** (MUST) `ModelerOptions` MAY include a `ModuleResolver` used to
  resolve `import "spec"` declarations during `compile`. A missing resolver or an
  unresolved module MUST be returned as a `MOD-E001` compile diagnostic, not
  thrown. The resolver is invoked only by lowering; the public API MUST NOT read
  the filesystem or network.
- **API-R018** (MUST) `ModelerView` MUST expose `getCamera()`, `orbit(dx, dy)`,
  `zoom(delta)`, `resetCamera()`, and `resize(width, height, dpr?)` with the
  semantics of `spec/0110`, and the root export MUST expose `CameraView`,
  `OrbitControlsOptions`, `CameraError`, and `attachOrbitControls`.
  `getCamera`/`orbit`/`zoom`/`resetCamera`/`resize` after `dispose` throw
  `API-E001`; `attachOrbitControls` with a non-canvas element throws `CAM-E001`.

## Grammar and Interface

```ts
import type { RenderBackend } from '../render/index.js';

export { ExportError } from '../export/index.js';
export { RenderError } from '../render/index.js';

export const VERSION: string;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export type ParamValue = number | boolean | string;
export type Params = Readonly<Record<string, ParamValue>>;

export type Vec3 = readonly [number, number, number];

export interface CameraView {
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly target: Vec3;
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}

export interface OrbitControlsOptions {
  readonly orbitSensitivity?: number;
  readonly zoomSensitivity?: number;
  readonly minDistance?: number;
  readonly maxDistance?: number;
}

export class CameraError extends Error {
  readonly code: string; // "CAM-E001"
}

export function attachOrbitControls(
  view: ModelerView,
  canvas: HTMLCanvasElement,
  options?: OrbitControlsOptions,
): () => void;

/** Injected by the host; the core never reads files or the network. */
export interface ModuleResolver {
  resolve(spec: string): string | undefined;
}

export interface ModelerOptions {
  /** Required when `backend` is omitted; never read when `backend` is set. */
  readonly element?: HTMLElement;
  readonly params?: Params;
  readonly shaders?: ShaderSources;
  readonly backend?: RenderBackend;
  readonly resolver?: ModuleResolver;
}

export interface ParamMetadata {
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum';
  readonly defaultValue: ParamValue;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
}

export interface Diagnostic {
  readonly code: string;
  readonly message: string;
}

export type CompileResult =
  | { readonly ok: true; readonly diagnostics: [] }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };

export class ModelerError extends Error {
  readonly code: string; // "API-E001" … "API-E005"
}

export interface ModelerView {
  compile(source: string): CompileResult;
  play(): void;
  pause(): void;
  seek(t: number): void;
  onProgress(cb: (current: number, total: number) => void): () => void;
  getParams(): readonly ParamMetadata[];
  getPresets(): Readonly<Record<string, Params>>;
  getParamValues(): Params;
  setParams(params: Params): void;
  getCamera(): CameraView;
  orbit(dx: number, dy: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  resize(width: number, height: number, dpr?: number): void;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}

export function createModeler(options: ModelerOptions): ModelerView;
```

## Semantics

### Construction, host canvas, and lifecycle

- `createModeler` is synchronous and validates `options` as a non-null object.
- If `options.backend` is present it MUST satisfy the `RenderBackend` shape
  (`resize`, `upload`, `render`, `isAvailable`, `capturePixels`, `dispose` as
  functions); otherwise construction throws `API-E004`. With an injected backend
  the host element is not read; `options.shaders` is ignored.
- Without an injected backend, `options.element` is required and MUST provide the
  renderer's canvas usage contract: function `getContext`,
  `addEventListener`, `removeEventListener`, and numeric `width`/`height`.
  Missing or non-conforming host input is `API-E002`; `options.shaders` is
  forwarded to `createWebGL2Backend`. Failure to create the backend is wrapped as
  `API-E005` (the message includes the underlying renderer code).
- `createModeler` does not call `backend.resize` automatically. `resize(width,
  height, dpr?)` is an explicit host call that updates the camera aspect
  (`spec/0110`), forwards the size to the backend, and re-renders compiled
  geometry. Non-finite or non-positive dimensions are ignored.
- `options.params` initializes the stored params map with the same validation as
  `setParams`; invalid params are `API-E004`.
- `options.resolver` MUST, when present, provide a `resolve(spec)` function;
  otherwise construction throws `API-E004`. The resolver is forwarded to
  lowering for `import` declarations (`API-R017`, `spec/0025`).
- `dispose()` disposes the owned WebGL2 backend or the injected backend exactly
  once, clears compiled state, catches any backend disposal error, and never
  throws. Every other method checks disposal first and throws `API-E001`.
- Invalid options, a non-object params map, a non-finite numeric param, or a
  non-string `compile` source is `API-E004`.

### Compilation and compiled state

- `compile(source)` is synchronous. For string input, parse, lowering,
  evaluator, and geometry diagnostics are returned as `ok: false`; no stage
  diagnostic is thrown.
- Lowering receives the stored params and the configured resolver, so module
  imports are resolved and parameter values are bound before evaluation. The
  fully bound parameter map is stored in `SceneDef.paramValues`; the declared
  parameter and preset metadata are kept alongside the compiled state.
- A successful compile evaluates at `t = 0` with the stored params and the
  documented deterministic RNG (seed `0`), builds non-indexed geometry buffers,
  and stores `{ scene, buffers }` as the compiled state. Repeating the same
  compile yields identical buffers.
- On success, if `backend.isAvailable()` is true, the view uploads the buffers
  once and renders exactly one frame from the current camera
  (`spec/0110`): `{ viewProjection, cameraPosition, bones: [identity4x4] }` and
  no `lights`. If the backend is unavailable, compilation still succeeds and no
  render occurs. Backend upload/render failures propagate as the renderer's
  coded `RenderError`; the compiled state remains stored.
- A failed compile (one that returns `ok: false`) clears the compiled state
  (scene and buffers) before returning diagnostics. An invalid/non-string
  argument throws `API-E004` and leaves the previous compiled state unchanged; a
  backend `RenderError` after a successful stage pipeline also leaves the
  compiled state stored.
- An empty string is not malformed syntax: parsing/lowering succeed and static
  evaluation fails with `EVAL-E001` (missing startshape), returned as
  `ok: false`.

### Deterministic RNG

- The view uses mulberry32 with a 32-bit state. `reset(seed)` sets
  `state = seed >>> 0`. Each `next()` performs, with 32-bit unsigned arithmetic:
  `state = state + 0x6D2B79F5`; `t = state`; `t = imul(t ^ (t >>> 15), t | 1)`;
  `t = t ^ (t + imul(t ^ (t >>> 7), t | 61))`; return
  `((t ^ (t >>> 14)) >>> 0) / 4294967296`. The result is in `[0, 1)`. Every
  compile resets the generator with seed `0`.

### Parameters and presets

- A successful compile records the declared `ParamDef`/`PresetDef` metadata
  produced by lowering. `getParams()` returns a new array of `ParamMetadata`
  projected from it (`name`, `type`, `defaultValue`, `min`, `max`, `items`);
  `getPresets()` returns a new object whose values are fresh shallow copies.
  Both are empty before the first successful compile and after a failed compile.
- `setParams` accepts a plain object whose values are finite numbers, booleans,
  or strings, and stores a shallow copy. `getParamValues` returns a shallow copy,
  so callers cannot mutate stored primitives. Invalid params throw `API-E004`.
- Parameter-value validation against declarations happens during lowering:
  unknown parameters (`PARAM-E003`), type mismatches, and out-of-range values
  (`PARAM-E002`) are returned as compile diagnostics, not thrown.
- `setParams` does not re-evaluate or invalidate compiled state; callers call
  `compile` again to apply new values. Selecting a preset means passing its
  `values` to `setParams` before compiling.
- `ParamMetadata` mirrors the `PARAM` declaration metadata projected from
  `spec/0025`; declarations themselves are not stored in the IR.

### Playback

- `play`, `pause`, `seek`, and `onProgress` throw `API-E003` in v1 because
  animation is `Deferred` (ADR-0005). After `dispose()` they throw `API-E001`
  instead. They are present so the surface is stable when `ANIM` lands.

### Camera

- Every view starts with the documented default camera from `spec/0110`
  (`yaw = 0`, `pitch = 0`, `distance = 10`, `target = [0, 0, 0]`, `fov = 40°`,
  `near = 0.01`, `far = 20000`).
- `getCamera()` returns a fresh copy. `orbit`, `zoom`, and `resetCamera` update
  only view state and request one re-render of the already uploaded compiled
  geometry when the backend is available. They never re-evaluate the scene,
  rebuild geometry, or alter STL output (`CAM-R001`).
- `resize(width, height, dpr?)` sets the projection aspect and forwards the size
  to `backend.resize`. With no injected backend the frame reads the host
  canvas backing size instead. Aspect changes never change `yaw`/`pitch`/
  `distance` (`CAM-R007`).
- Camera methods do not add DOM listeners; pointer/wheel behavior is opt-in via
  `attachOrbitControls` (`CAM-R008`). All camera methods check disposal first
  and throw `API-E001`.

### Export

- `exportSTL` returns binary STL for the compiled geometry, including an
  empty-scene 84-byte file when the scene emits no triangles (`EXP-R005`).
- `exportPNG` first checks disposal (`API-E001`) and compiled state/backend
  availability (`API-E004`) synchronously, then re-uploads and renders the
  compiled geometry with the current camera and aspect `width / height`, and
  returns `exportPNG(backend, width, height)`. After the precondition checks, invalid
  dimensions, capture failure, and encoding failure reject the returned promise
  with `ExportError`; a renderer failure while preparing the frame propagates
  synchronously as `RenderError`. `RND-E005` from `capturePixels` is wrapped as
  `EXP-E004` by `EXP` (`EXP-R007`).
- `exportSTL`/`exportPNG` before a successful compile throw `API-E004`.

### Diagnostics and packaging

- `Diagnostic` carries only `code` and `message` in v1; the projection is lossy
  and drops source spans, IR paths, evaluator rule names, and geometry command
  indices. Codes are the originating area codes, including `LANG-E###`,
  `EXPR-E###`, `PARAM-E###`, `MOD-E###`, `IR-E###`, `EVAL-E###`, `ISO-E###`, and
  `GEO-E###`.
- One package with root `.`, `./language` (pure, worker/SSR-safe), and
  `./render` (browser/GL) subpath exports (ADR-0007). ESM plus declaration files
  are primary; a UMD root bundle may remain a secondary artifact. `./language`
  exports the language/expression public API; `./render` exports the backend
  contract and factory.
- Importing the package has no DOM/WebGL side effects. With an injected backend,
  construction and rendering are DOM/WebGL-free; `exportPNG` may use the `EXP`
  encoding fallbacks (OffscreenCanvas/2D canvas) when they exist.
- The editor is not part of the library; it is a separate wrapper application
  consuming this API (API-R011).

## IR Mapping

Feeds `.mdg` source through `LANG` (`parse`) and `IR` (`lowerProgram`) into a
`Document`/`SceneDef`, then through `EVAL` (`evaluate`), `GEO`
(`buildGeometry`), `RND` (backend `upload`/`render`), and `EXP`
(`exportSTL`/`exportPNG`). Public types mirror the area interfaces;
`ParamMetadata` stands in for `PARAM` metadata until `spec/0025` is implemented.

## Errors and Edge Cases

| Code | Condition |
| --- | --- |
| `API-E001` | Any method other than `dispose()` called after disposal. |
| `API-E002` | Missing or non-conforming host canvas when no backend is injected. |
| `API-E003` | Deferred v1 feature: `play`, `pause`, `seek`, `onProgress`. |
| `API-E004` | Invalid options/params/source argument, invalid injected backend, or export before a successful compile / unavailable backend. |
| `API-E005` | Failure to create the WebGL2 backend. |

Error precedence:

1. Disposed → `API-E001`.
2. Invalid argument/options/backend → `API-E004` (or `API-E002` for a missing or
   non-conforming host canvas when no backend is injected).
3. Deferred playback → `API-E003`.
4. No compiled state / unavailable backend for export → `API-E004`.
5. `ExportError` for dimensions/capture/encoding; `RenderError` for backend
   upload/render.

Other edge cases:

- Invalid user source → returned as `CompileResult` diagnostics (not thrown).
- `dispose()` never throws and is idempotent, even if the backend's `dispose()`
  throws.
- Export before first compile → `API-E004`, never a partial file.
- `ExportError`/`RenderError` from export internals are not converted to
  `ModelerError`.
- `attachOrbitControls` with a non-canvas element → `CameraError` `CAM-E001`
  (`spec/0110`); it is independent of the view lifecycle.

## Acceptance Criteria

```gherkin
Given a valid host canvas and no injected backend
When createModeler is called, compiled, and disposed
Then the view exposes the documented methods, dispose is idempotent, and further
calls throw API-E001

Given a missing or non-canvas host element and no injected backend
When createModeler is called
Then it throws ModelerError API-E002

Given an injected RenderBackend
When createModeler is called in Node without DOM globals
Then no DOM/WebGL access occurs and the injected backend is used

Given an invalid injected backend
When createModeler is called
Then it throws ModelerError API-E004

Given a view with no successful compile
When getParams and getPresets are called
Then an empty typed metadata list and an empty object are returned

Given source declaring parameters and presets
When compile succeeds
Then getParams and getPresets expose the declarations and fresh copies

Given a params map with primitive values
When setParams is called
Then getParamValues returns an equal copy and mutating it does not change the view

Given source with an import and a configured resolver
When compile runs
Then lowering resolves the import through the resolver

Given source with an import and no resolver
When compile runs
Then it returns ok=false with MOD-E001 and does not throw

Given a params map containing an object, array, or NaN number
When setParams is called
Then it throws ModelerError API-E004

Given malformed source or malformed expression syntax
When compile is called
Then it returns ok=false with original area diagnostics and does not throw

Given an empty source string
When compile is called
Then it returns ok=false with EVAL-E001 and no compiled state

Given valid source that emits triangles and an available backend
When compile is called
Then the backend receives one upload and one render with the default camera frame
and an identity bone matrix

Given valid source that emits triangles
When compile then exportSTL are called
Then the STL has the documented binary layout for the compiled geometry

Given valid source and a backend
When compile then exportPNG(2, 2) are called
Then the backend captures at 2x2 and a PNG Blob is returned

Given no successful compile
When exportSTL or exportPNG is called
Then ModelerError API-E004 is thrown synchronously

Given invalid exportPNG dimensions and a compiled state
When exportPNG(0, 1) is awaited
Then the returned promise rejects with ExportError EXP-E002

Given disposed state
When play, seek, exportSTL, or exportPNG is called
Then ModelerError API-E001 is thrown synchronously rather than API-E003/API-E004

Given an exported ExportError or RenderError from the root module
When an instance is checked with instanceof
Then the root class is the same exported class

Given deferred playback methods on an active view
When play, pause, seek, or onProgress is called
Then ModelerError API-E003 is thrown

Given source that defines and invokes an isosurface
When compile runs
Then the compiled geometry contains the extracted triangles

Given source whose isosurface field samples a non-finite value
When compile runs
Then it returns ok: false with an ISO-E004 diagnostic

Given a compiled scene
When orbit, zoom, resetCamera, or resize is called
Then the backend receives one camera frame and the STL bytes are unchanged

Given an injected backend and a non-default camera
When exportPNG(2, 1) runs
Then the rendered viewProjection uses the camera and a 2:1 aspect

Given no DOM at import time
When the package is imported in Node
Then no DOM/WebGL access occurs

Given the published package manifest
When exports are inspected
Then only root, ./language, and ./render subpaths exist, and no editor or
CommonJS-only entry point is present
```

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R001 | `test/smoke.test.ts` — `[API-R001] ...` |
| API-R002 | `test/conformance/api/lifecycle.test.ts` — `[API-R002] ...` |
| API-R003 | `test/conformance/api/params.test.ts` — `[API-R003] ...` |
| API-R004 | `test/conformance/api/playback-export.test.ts` — `[API-R004] ...` |
| API-R005 | `test/conformance/api/post-dispose.test.ts` — `[API-R005] ...` |
| API-R006 | `test/conformance/api/esm.test.ts` — `[API-R006] ...` |
| API-R007 | `test/conformance/api/params-v1.test.ts` — `[API-R007] ...` |
| API-R008 | `test/conformance/api/compile-result.test.ts` — `[API-R008] ...` |
| API-R009 | `test/conformance/api/errors.test.ts` — `[API-R009] ...` |
| API-R010 | `test/conformance/api/import-safety.test.ts` — `[API-R010] ...` |
| API-R011 | `test/conformance/api/no-editor.test.ts` — `[API-R011] ...` |
| API-R012 | `test/conformance/api/backend-injection.test.ts` — `[API-R012] ...` |
| API-R013 | `test/conformance/api/compile-pipeline.test.ts` — `[API-R013] ...`; `test/conformance/api/isosurfaces.test.ts` — `[API-R013] compiles isosurface commands into geometry and projects ISO-E004` |
| API-R014 | `test/conformance/api/export-stl.test.ts` — `[API-R014] ...` |
| API-R015 | `test/conformance/api/export-png.test.ts` — `[API-R015] ...` |
| API-R016 | `test/conformance/api/subpaths.test.ts` — `[API-R016] ...` |
| API-R017 | `test/conformance/api/resolver.test.ts` — `[API-R017] ...` |
| API-R018 | `test/conformance/camera/state.test.ts` — `[API-R018] ...`; `test/conformance/camera/controls.test.ts` — `[API-R018] ...` |

## Parity Notes

Legacy `View` methods are the reference. Intentional v1 divergences:

- `dispose()`, typed diagnostics, injected-backend construction, and a
  synchronous compile/evaluate/geometry pipeline are new.
- Playback methods throw `API-E003` rather than driving a global timer; this is
  the recorded interpretation of ADR-0005/0007's "unavailability or no-op".
- `exportSTL` returns `Uint8Array` (legacy downloads a file) and `exportPNG`
  returns a `Promise<Blob>` (legacy returns a data URL), per `spec/0090`.
- The public API owns view-only camera state (`spec/0110`). Light configuration
  and automatic canvas sizing remain host/deferred concerns; `resize` is an
  explicit host call.

## Open Questions

- Editor stack choice (deferred; candidate CodeMirror 6 + Lezer).
- Whether a future release should expose light configuration or an automatic
  render loop once `ANIM` lands.
- Whether to add pan, zoom-to-cursor, arcball, or `setCamera` (deferred in
  `spec/0110`).

## Changelog

- 2026-11-18 — Added explicit asynchronous createWebGPUBackend and WGSL options
  through ./render under SPEC-0140. Await the ready backend before injection;
  the root API stays synchronous and defaults to WebGL2.

- 2026-11-18 — Adopted SPEC-0130 for the default WebGL2 backend. Legacy
  six-method injection, synchronous modeler creation, GLSL overrides, PNG
  wrapping, and CPU geometry/STL behavior are preserved; capability discovery
  is optional for existing injected backends.

- 2026-11-15 — Re-verified after implementing `SPEC-0110`: `API-R018` has
  tagged camera tests, `API-R013`/`API-R015` assert the camera frame, and the
  camera defaults in this spec now match `0110` (`near = 0.01`,
  `far = 20000`). Independent `conformance-reviewer` returned PASS.
- 2026-11-15 — Integrated `SPEC-0110`: added `API-R018` and the `CameraView`,
  `OrbitControlsOptions`, `CameraError`, and `attachOrbitControls` surface;
  `ModelerView` gains `getCamera`/`orbit`/`zoom`/`resetCamera`/`resize`.
  `API-R013` and `API-R015` now render the camera frame (with `exportPNG` using
  the requested aspect) instead of an identity frame. Demoted to `Approved`
  while `API-R018`'s tagged tests are written; the acceptance criterion that
  still mentioned identity matrices was corrected to the camera frame. Approved
  under ADR-0009 with the `0110` amendment.

- 2026-11-15 — Integrated `SPEC-0025`: `API-R007` now exposes parameter/preset
  metadata from the last successful compile and clears it on failure; compile
  forwards stored params and an injected resolver to lowering; added
  `ModuleResolver` and `ModelerOptions.resolver`; added `API-R017`; documented
  `PARAM-E###`/`MOD-E###` diagnostics. Approved under ADR-0009 with the `0025`
  amendments.
- 2026-11-15 — `API-R013` now calls
  `buildGeometry(stream, { isosurfaces })` and uses the `isoValue = 0` defined
  by `GEO-R009`; `ISO-E###` is included in the projected diagnostic-code set.
  Required by `SPEC-0080`.
- 2026-11-15 — Implemented and Verified: `src/api/` implements the factory,
  lifecycle, typed errors, mulberry32 seed-0 compile pipeline, params surface,
  and STL/PNG export; root/`./language`/`./render` packaging builds. 45 tagged
  API tests; `npm run check` passes (306 tests / 85 files) and now includes the
  library build. Independent `conformance-reviewer` returned PASS after the
  API-E005 code-inclusion and coverage fixes; API-R001–R016 are covered by
  traceability.
- 2026-11-15 — Clarified API-R010 after conformance review: EXP's PNG encoding
  fallbacks may touch a canvas during an explicit `exportPNG` call, while
  injected-backend construction/rendering stay DOM/WebGL-free.
- 2026-11-15 — Approved (ADR-0009 self-review + independent `spec-reviewer`
  PASS after three review rounds). Rationale: the v1 public API is now
  unambiguous and testable end-to-end — construction (canvas or injected
  backend), idempotent disposal, typed error precedence, empty PARAM metadata
  with observable stored params, synchronous parse→lower→evaluate→geometry
  compilation with a specified mulberry32 seed-0 RNG and identity render frame,
  STL/PNG export state rules, root/`./language`/`./render` packaging, and
  lossy-but-documented diagnostics. Open questions are limited to deferred
  editor/ANIM work.
- 2026-11-15 — Third review revision: made `exportPNG` precondition failures
  synchronous throws (dimensions/capture/encoding reject the promise), scoped
  `API-R009` away from export errors, defined "failed compile" as `ok: false`,
  and required the root to re-export `ExportError`/`RenderError`.
- 2026-11-15 — Second review revision: removed the unspecified `source` option;
  made `element` optional with injected-backend validation; defined the canvas
  contract, argument/params domain (`ParamValue`), error precedence, compile
  state transitions, exact identity render frame, mulberry32 RNG, `exportPNG`
  sync-throw vs promise-rejection boundary, lossy `Diagnostic` projection,
  injected-backend disposal safety, empty-source behavior, and added API-R016 for
  the root/`./language`/`./render` subpaths.
- 2026-11-15 — Resolved the v1 open questions and prepared for approval: playback
  methods throw `API-E003`; `ModelerOptions.backend` enables headless/injected
  backends without DOM/WebGL; compile is specified as parse→lower→evaluate→
  geometry with deterministic seed `0`; export-before-compile is `API-E004`;
  `getParamValues()` makes stored params observable; added `API-R012`–`API-R015`
  (backend injection, compile pipeline, STL/PNG export), the `ParamMetadata`
  shape, packaging/import-safety acceptance criteria, and the error-code table.
- 2026-11-15 — Encoded ADR-0007: synchronous `compile` with diagnostics, hybrid
  typed-error model, import safety, subpath packaging, and editor separation.
- 2026-11-15 — Encoded ADR-0005: empty param/preset metadata in v1, playback
  deferred with `ANIM`.
- 2026-11-15 — Created.
