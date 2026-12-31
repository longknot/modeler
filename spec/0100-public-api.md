---
id: SPEC-0100
title: Public API
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-31
---

# SPEC-0100 — Public API

## Summary

[SPEC-1440](1440-compiled-model.md) adds the root compileModel
factory, borrowed definition handles, detached samples and independently
attached views. Its API-R080 through API-R095 govern that addition, including
the camera control helpers accepting AttachedView. Track implementation
status in SPEC-1440. The existing factories and package subpaths stay unchanged.

SPEC-1430 extends both headless compilers with optional
`captureProjectionTargets` names and a success-only `projectionTargets`
map of isolated time-zero geometry. Ordinary visible calls stay independent.

SPEC-1450 adds optional alignNormal to the projection record in the AST
and SceneDef v1. The wrapped MDG form uses the geometricNormal of the
same surface hit available to the host.

SPEC-1420 adds indexed surface projection to MDG compilation. It uses existing geometry resources and adds no JavaScript methods.

[SPEC-1410](1410-surface-queries.md) adds createSurfaceIndex and root
types SurfaceIndex, SurfaceHit, RaycastHit, RaycastOptions and ClosestPointOptions
for static world-space triangle queries using SPEC-0920 snapshots.

SPEC-1400 adds the heightmap resource kind and optional LoadedScene.heightMaps
to the scene entry point. The root API continues to accept decoded maps.

SPEC-1390 adds root HeightMap and HeightMaps types and optional heightMaps
to both view factories and headless geometry compilation. VERTEX and BALL consume
named CPU samples when the host supplies heightMaps. No image decoding or color texture binding is implied.

SPEC-1370 adds setProjection and the root ProjectionOptions type. It extends
the SPEC-1070 host FOV lifetime to perspective clipping distances.

SPEC-1360 adds CameraInput and CameraPose to root exports. It extends
API-R018 and API-R021 with a per-view absolute camera override, including
interaction precedence, reset and the effective world pose query.

SPEC-1300 extends ModelerView with project, screenRay, unprojectToPlane and
setUniforms. ModelerOptions and AsyncModelerOptions accept uniforms. Export
ScreenPoint, ScreenRay, WorldPlane and ShaderUniforms under that contract.

SPEC-1270 adds SolidKernel, ManifoldLoader, solidKernel, loadManifold, view.compileAsync and compileGeometryAsync to the public API.

SPEC-1260 adds SolidExpression and the solidSource Boolean operand to language. Runtime method signatures stay unchanged.

SPEC-1190 exports BooleanExpression, BooleanCall and BooleanOperand from language and extends TopLevel. Runtime signatures are unchanged.

SPEC-1180 — Expose ProfileExpression in the language TopLevel union. Keep the existing line command and runtime interfaces.

SPEC-1170 — Expose TrackOperand and optional TrackExpression.links. Guide modifiers are optional in IR v1.

SPEC-1160 — Expose TrackExpression in the language AST and TopLevel union. Runtime APIs are unchanged.

SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

SPEC-1140 adds optional resolver-provided parameter defaults. Validate each map against its declaring module and apply it before explicit overrides.

SPEC-1140 extends scene resources with mdg and LoadedScene with an optional resolver.

SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

SPEC-1070 and SPEC-1080 — Expose camera controls, live values, field of view and custom surface functions.

[SPEC-1060](1060-live-pose-parameters.md) — Expose optional live metadata and atomic setLiveParams updates at the current time.

SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.

[SPEC-1030](1030-track-resampling.md) — Expose optional RuleIterator.intervals in the AST and SceneDef v1. Runtime method signatures stay unchanged.

[SPEC-1020](1020-local-sampling.md) — Expose optional Rule.cyclic and command sample metadata in AST and SceneDef v1. Runtime method signatures stay unchanged.

[SPEC-1010](1010-bezier-profiles.md) — Expose optional Command.bezier in the language AST and CommandInvocation.bezier in SceneDef v1. Runtime method signatures stay unchanged.

SPEC-0990 supersedes conflicting preview restrictions. Both built-in raster backends accept materialPreview with images. Root factories accept images and async views enable studio lighting for them. Direct image-only profiles remain available.

SPEC-0980 amendment supersedes conflicting defaults below. Add createModelerAsync, AsyncModelerOptions, AsyncModelerView and optional ModelerOptions.materialPreview. Synchronous createModeler retains WebGL2.

SPEC-0930 adds optional `WebGL2BackendOptions.images?: TextureImages`.
Pass the image table to `createWebGL2Backend` to opt into the
`phong-basecolor` profile. SPEC-0940 provides local spherical UVs in
`weights.xy` on textured BALL meshes.

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

SPEC-0420 extends this contract with right-drag pan and optional CameraView.pan.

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

[SPEC-0160](0160-retained-animation-and-bones.md) defines retained animation:
compiled state may hold bind geometry and sampled bone palettes. Eligible
playback/capture retains uploaded geometry; STL exports the current posed mesh.
The retained-plan amendments are implemented and Verified with SPEC-0160.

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
- Editor playback UI beyond the `ModelerView` timeline surface.
- Parameter declaration syntax itself; the grammar and semantics live in
  `spec/0025`.
- Host light configuration, automatic render loops, and automatic canvas sizing;
  scene lights are defined by `spec/0115`, camera/orbit behavior lives in
  `spec/0110`, and `ModelerView.resize` only updates the camera aspect and
  forwards an explicit host size to an injected backend (`RND-R005`).

## Terminology

| Term | Meaning |
| --- | --- |
| View | A `ModelerView` bound to a canvas or an injected backend. |
| Host canvas | The object supplied as `options.element` when no backend is injected. |
| Injected backend | A caller-supplied `RenderBackend` used instead of creating a WebGL2 backend. |
| Compile | Parse + lower + static evaluate + build geometry for a source string. |
| Compiled state | The most recent successful scene and `GeometryBuffers`. |

SPEC0590 supersedes all fixed32/31-slot limits and fixed uniform-array shader
ABI statements below: BONE_CAP is65,536, actual maxBones is advertised by each
backend (identity included), and unspecified custom capacity defaults32. Built-in
and override shaders follow the explicit texture/storage ABI in SPEC0590.
All geometry/animation semantics and non-capacity safeguards remain unchanged.

## Requirements

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **API-R033** (MUST) The library package identity MUST be `@longknot/modeler` in package.json and both root-name fields of package-lock.json. README installation guidance and root/subpath import examples MUST use this scoped identity. The checkout directory name and UMD global `Modeler` remain independent of the npm identity. This rename does not change version, publication privacy, exports or runtime behavior.

- **API-R001** (MUST) The package MUST export a `VERSION` string matching package.json.version and package-lock.json.version and package-lock.json.packages[""].version. Release version changes MUST keep these four values synchronized.
- **API-R002** (MUST) `createModeler(options)` MUST return a `ModelerView` bound
  to a host canvas or an injected `RenderBackend`, with an explicit idempotent
  `dispose()`.
- **API-R003** (MUST) The API MUST expose `getParams()`, `getPresets()`,
  `getParamValues()`, and `setParams(params)` with typed metadata and values.
- **API-R004** (MUST) The API MUST expose `play()`, `pause()`, `seek(t)`,
  `onProgress(cb)`, `exportSTL()`, and `exportPNG(w, h)`. Playback MUST use the
  deterministic timeline of `spec/0070`, evaluate or sample its retained plan at the
  current `t`, update geometry according to API-R022, and render when the backend is available.
  Export behavior is defined by API-R014/R015.
- **API-R005** (MUST) Calling any method other than `dispose()` after
  `dispose()` MUST throw (or for compileAsync, reject with) `ModelerError` `API-E001`; method-specific argument or
  state errors MUST NOT take precedence over `API-E001`.
- **API-R006** (SHOULD) The API SHOULD be ESM-first with declaration files and no
  CommonJS-only entry points.
- **API-R007** (MUST) `getParams()` MUST return a new array of metadata from the
  most recent successful compile (empty before the first successful compile or
  after a failure clearing state), and `getPresets()` MUST return a new object mapping
  preset names to their values from the same compile. `setParams()` MUST accept
  and store a detached copy of a params map, and `getParamValues()` MUST return a
  detached copy of that stored map, including quaternion arrays. `setParams()` MUST NOT re-evaluate or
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
  reference-equivalent evaluation (static `t = 0`, stored params, deterministic
  seeded RNG) and dependency-plan construction under SPEC-0160 →
  `buildGeometry(stream, { isosurfaces: scene.settings.isosurfaces })`, store
  the resulting scene and buffers as the compiled state, and, when the backend
  is available, upload them once and render exactly one frame using the camera
  `viewProjection`/`cameraPosition` defined by `spec/0110` and the current pose
  palette (identity bone zero, plus eligible render bindings under SPEC-0160).
  For bone plans the build stream contains fixed local/bind frames; otherwise
  it contains reference world frames. Isosurface extraction uses the fixed `isoValue = 0` defined by
  `GEO-R009`. Stage diagnostics MUST be returned as `ok: false` with their
  original codes and messages.
- **API-R014** (MUST) `exportSTL()` MUST export the current world-posed compiled geometry using
  `EXP` binary STL semantics. When there is no compiled state it MUST throw
  `API-E004`. A failed `compile` is defined as one that returns `ok: false`; it
  MUST clear the compiled state. An invalid `compile` argument is not a failed
  compile and MUST throw while leaving previous compiled state unchanged.
  After CPU stages succeed, a backend
  `RenderError` MUST propagate while retaining the newly committed scene,
  animation plan, buffers and time-zero state; GPU failure MUST NOT discard a
  valid CPU model. Only invalid arguments preserve the previous compile.
- **API-R015** (MUST) `exportPNG(width, height)` MUST render the compiled state
  with the backend using the camera (`spec/0110`) and an aspect of
  `width / height`, then encode the captured pixels using `EXP` PNG semantics.
  Retained-plan capture MUST reuse the accepted mesh without `upload`; its
  frame MUST include the current bone palette, camera and lights.
  When there is no compiled state or the backend is unavailable it MUST throw
  `API-E004` synchronously. Invalid dimensions, capture failure, and encoding
  failure MUST be reported as `ExportError` `EXP-E002`/`EXP-E004` (rejection of
  the returned promise after the synchronous precondition checks).
- **API-R016** (MUST) The package MUST expose exactly the public subpaths `.`
  (full API), `./language` (pure `LANG`/`EXPR` front-end), and `./render`
  (WebGL2 backend), and `./fonts` (optional local font loader, SPEC-0310), and `./scene` (optional scene manifests, SPEC-0610); no editor subpath or CommonJS-only entry point MUST exist.
  The root MUST re-export `ExportError` (from `EXP`) and `RenderError` (from
  `RND`) so callers can use `instanceof` without a separate entry point.
- **API-R017** (MUST) `ModelerOptions` MAY include a `ModuleResolver` used to
  resolve `import "spec"` declarations during `compile`. A missing resolver or an
  unresolved module MUST be returned as a `MOD-E001` compile diagnostic, not
  thrown. The resolver is invoked only by lowering; the public API MUST NOT read
  the filesystem or network.
- **API-R018** (MUST) `ModelerView` MUST expose `getCamera()`, `orbit(dx, dy)`,
  `pan(dx, dy)`, `zoom(delta)`, `resetCamera()`, and `resize(width, height, dpr?)` with the
  semantics of `spec/0110`, and the root export MUST expose `CameraView`,
  `OrbitControlsOptions`, `CameraError`, and `attachOrbitControls`.
  `getCamera`/`orbit`/`pan`/`zoom`/`resetCamera`/`resize` after `dispose` throw
  `API-E001`; `attachOrbitControls` with a non-canvas element throws `CAM-E001`.
- **API-R019** (MUST) `ModelerOptions` MAY include an injected
  `Scheduler` (`spec/0070`). Without one, the view uses a host scheduler based
  on `performance.now()`/`requestAnimationFrame` when available, falling back to
  `Date.now()`/`setTimeout` in non-browser hosts. `onProgress`
  callbacks are emitted on playback ticks and `seek`, and the returned function
  unsubscribes. `seek` and `pause` before a successful compile are no-ops;
  `play` requires a compiled scene with a positive `duration` and otherwise
  throws `API-E004`.
- **API-R020** (MUST) When the compiled scene has a `lightrule`, the view MUST
  evaluate its light list for the current `t` and pass it as `RenderFrame.lights`
  for on-screen rendering and `exportPNG`. The light list MUST be refreshed on
  compile, `seek`, and playback ticks. `exportSTL` MUST remain light-independent.
- **API-R021** (MUST) When the compiled scene has a `camerarule`, the view MUST
  use the evaluated scene camera pose for `viewProjection` and
  `cameraPosition` on compile, camera re-render, `seek`, playback ticks, and
  `exportPNG`. When a `cameratarget` is present, the resolved look-at
  orientation and target MUST supply the authored pose/pivot for SPEC-0170
  host-interaction composition. Without a camera rule it MUST continue to
  use the host `CameraView`. The host camera methods and `getCamera` MUST retain
  their host contracts as extended by SPEC-0180. `exportSTL` MUST remain
  camera-independent.
- **API-R022** (MUST) Within one successful compile, retained uniform/bone
  plans MUST follow SPEC-0160's zero-geometry-work/zero-upload rules. Dynamic
  plans MUST
  reuse the previous `GeometryBuffers` without invoking `buildGeometry` when
  all geometry inputs are unchanged. Geometry inputs are the evaluated command
  stream excluding only its top-level `camera` and `lights` fields; they include
  default and named line profiles. Numeric equality MUST distinguish signed
  zero. Dynamic-path re-uploads on reuse MUST use the same buffer object.
  A change to any geometry input MUST rebuild
  geometry before rendering or exporting it. Camera and light state MUST still
  refresh on every evaluation. Each `compile` MUST build fresh geometry, even
  when its emitted commands match a previous compile (isosurface definitions and
  lowered parameters may differ). Reuse MUST be scoped to one view and MUST NOT
  change diagnostics or backend availability behavior. Dynamic geometry/export
  bytes remain unchanged; posed retained output obeys SPEC-0160's reference
  tolerances and deterministic within-plan byte requirements.

- **API-R054** (MUST) Every view MUST coalesce ordinary redraws across nested update scopes as defined under Update batching.
- **API-R055** (MUST) Every view MUST expose a synchronous exception-safe batch wrapper with the lifecycle and failure behavior below.
- **API-R056** (MUST) Batched live poses and seeks MUST preserve ordered logical state and share a retained sample for consecutive live edits and the following seek or pose read as specified below.

## Grammar and Interface

SPEC-1060 extends live values with normalized XYZW tuples for programmatic
rotation parameters. TypeScript users performing arithmetic on arbitrary
live values must narrow them to numbers. Numeric patches remain valid.

[SPEC-1320](1320-named-invocations.md) extends this contract. The exported Anchor type describes a detached world pose. Both view factories support getAnchor and getAnchors.

Under SPEC-0970, ./language exports MaterialDeclaration as a TopLevel alternative. Material has an optional reference. Named materials lower to the existing anonymous patch representation.

The render entry accepts `WebGPUBackendOptions.sampleCount?: 1 | 4` under
SPEC-0140. WebGPU raster preview and capture default to 4× MSAA. Set 1
to disable it. Other values reject with RND-E008 before acquiring a device.

The ./scene entry supports SceneAudioTrack, SceneAudio, optional SceneManifest.audio and audio resources under SPEC-0960.

RenderFrame.time adds optional playback seconds. The scene entry exports SceneShaderReferences, SceneShaders and loadSceneShaders with optional SceneRender.shaders and shader resources. See SPEC-0950.

SPEC-0920 adds root compileGeometry(source, options?), exportGLB(geometry), CompileGeometryOptions and CompileGeometryResult. It defines the snapshot and lifecycle rules for getGeometry and exportGLB.

`compileGeometry` returns `CompileGeometryResult` and `compileGeometryAsync` returns
`Promise<CompileGeometryResult>`. The `anchors` field has type `readonly Anchor[]`
on success and `null` on failure.
SPEC-0920 defines the shared sample. SPEC-1320 defines each detached pose.

SPEC-0890. Public AST and SceneDef RuleIterator gain optional connections. Missing intersections report ANIM-E008, including at seek time.

SPEC-0910 adds optional component to public AST and SceneDef v1 RuleIterator for rotation, position, scale, color or weight.

SPEC-0900 makes the connection radius optional in the public AST and SceneDef v1. Omission selects closest-point projection.

SPEC-0880. The public AST and SceneDef RuleIterator gain optional boolean `inverse`. Singular inverse track application reports ANIM-E007.

SPEC-0870 adds optional `readonly splineTimes?: readonly number[]` to spline Rules in AST and SceneDef. Timed FRAME poses are independent within these rules. Their expansion produces ordinary constant-rate samples for the existing runtime and API.

```ts
import type { RenderBackend } from '../render/index.js';

export { ExportError } from '../export/index.js';
export { RenderError } from '../render/index.js';

export const VERSION: string;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export type Quaternion = readonly [number, number, number, number];
export type LiveValue = number | Quaternion;
export type ParamValue = LiveValue | boolean | string;
export type Params = Readonly<Record<string, ParamValue>>;

export type Vec3 = readonly [number, number, number];

export interface CameraView {
  readonly rotation?: readonly [number, number, number, number];
  readonly pan?: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly target: Vec3;
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}

export interface OrbitControlsOptions {
  readonly invertY?: boolean;
  readonly orbitSensitivity?: number;
  readonly zoomSensitivity?: number;
  readonly minDistance?: number;
  readonly maxDistance?: number;
}

export class CameraError extends Error {
  readonly code: string; // "CAM-E001"
}

// FirstPersonControlsOptions is exported at the root and specified in SPEC-1070.
export function attachFirstPersonControls(
  view: ModelerView, canvas: HTMLCanvasElement, options?: FirstPersonControlsOptions
): () => void;

export function attachOrbitControls(
  view: ModelerView,
  canvas: HTMLCanvasElement,
  options?: OrbitControlsOptions,
): () => void;

/** Injected by the host; the core never reads files or the network. */
export interface ModuleResolver {
  resolve(spec: string): string | undefined;
  resolveParams?(spec: string): Readonly<Record<string, ParamValue>> | undefined;
}

export interface ModelerOptions {
  readonly uniforms?: ShaderUniforms; // SPEC-1300
  readonly planarReflection?: false | PlanarReflectionOptions; // root and render type exports per SPEC-1090
  readonly auxiliaryImages?: TextureImages;
  readonly postShader?: string; // AsyncModelerOptions uses {webgl2: string, webgpu: string}
  readonly surfaceShader?: string; // AsyncModelerOptions uses {webgl2: string, webgpu: string}
  /** Required when `backend` is omitted; never read when `backend` is set. */
  readonly element?: HTMLElement;
  readonly params?: Params;
  readonly shaders?: ShaderSources;
  readonly backend?: RenderBackend;
  readonly resolver?: ModuleResolver;
  readonly scheduler?: Scheduler;
}

export interface ParamMetadata {
  readonly live?: true;
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum' | 'quaternion';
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
  beginUpdate(): void;
  endUpdate(): void;
  batch<T>(callback: () => T): T;
  seek(t: number): void;
  onProgress(cb: (current: number, total: number) => void): () => void;
  getParams(): readonly ParamMetadata[];
  getPresets(): Readonly<Record<string, Params>>;
  getParamValues(): Params;
  setParams(params: Params): void;
  setLiveParams(patch: Readonly<Record<string, LiveValue>>): void;
  getLiveParams(): Readonly<Record<string, LiveValue>>;
  setFov(degrees: number): void;
  setProjection(options: ProjectionOptions): void;
  getCamera(): CameraView;
  setCamera(input: CameraInput): void;
  clearCamera(): void;
  getCameraPose(): CameraPose;
  project(point: Vec3): ScreenPoint | null;
  screenRay(x: number, y: number): ScreenRay;
  unprojectToPlane(x: number, y: number, plane: WorldPlane): Vec3 | null;
  setUniforms(patch: ShaderUniforms): void;
  orbit(dx: number, dy: number): void;
  pan(dx: number, dy: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  resize(width: number, height: number, dpr?: number): void;
  getAnchors(name?: string): readonly Anchor[];
  getAnchor(name: string, index?: number): Anchor | null;
  getGeometry(): GeometryBuffers;
  exportGLB(): Uint8Array;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}

export function createModeler(options: ModelerOptions): ModelerView;
```

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

SPEC-0180 makes optional CameraView.rotation authoritative after orbit input,
with deep-copied snapshots and legacy yaw/pitch fallback. Reset omits the
rotation tuple; current-view interaction has no pitch limit.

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
  documented deterministic RNG (seed `0`), records a private dependency plan,
  builds non-indexed world/bind geometry buffers as appropriate,
  and stores scene, buffers and current pose as compiled state. Repeating the same
  compile yields identical buffers.
- On success, if `backend.isAvailable()` is true, the view uploads the buffers
  once and renders exactly one frame from the current camera
  (`spec/0110` or a scene `camerarule` from `spec/0120`):
  `{ viewProjection, cameraPosition, bones: currentPalette }` and the evaluated
  scene lights (an empty list when the scene has no `lightrule`). If the backend is unavailable, compilation still succeeds and no
  render occurs. Backend upload/render failures propagate as the renderer's
  coded `RenderError`; the compiled state remains stored.
- A failed compile (one that returns `ok: false`) except SPEC-1270's
  API-E008 and API-E009 clears the compiled state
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
  projected from it (`name`, `type`, `defaultValue`, `min`, `max`, `items` and optional `live`).
  `getPresets()` returns a new object whose values are fresh shallow copies.
  Both are empty before the first successful compile and after a failure clearing state.
- `setParams` accepts a plain object whose values are finite numbers, booleans,
  strings or quaternion tuples as defined by SPEC-1060. Copy and normalize
  tuples on input. Return detached tuples in all getters, including metadata. Invalid params throw `API-E004`.
- Parameter-value validation against declarations happens during lowering:
  unknown parameters (`PARAM-E003`), type mismatches, and out-of-range values
  (`PARAM-E002`) are returned as compile diagnostics, not thrown.
- `setParams` does not re-evaluate or invalidate compiled state; callers call
  `compile` again to apply new values. Selecting a preset means passing its
  `values` to `setParams` before compiling.
- `setLiveParams` validates a partial map against compiled live declarations and
  submits the pose immediately. SPEC-1060 defines atomicity and interaction with
  staged overrides, playback and export.
- `ParamMetadata` mirrors the `PARAM` declaration metadata projected from
  `spec/0025`; declarations themselves are not stored in the IR.

### Update batching

These opt-in rules qualify immediate redraw and sampling requirements in this
spec and SPEC-1060/1070. Both factories return views with independent depth
starting at zero. beginUpdate increments it. endUpdate decrements it. Only
the transition to zero flushes pending work, synchronously. An empty scope
does nothing. Outside scopes all existing behavior remains immediate.

During a scope every operation that normally requests an ordinary render
marks the view dirty instead. This includes successful compilation, camera
and lens changes, valid resizes, live patches, uniform patches, seeks and playback ticks.
Preserve existing no-ops (including duplicate timeline seeks). No value
comparison beyond existing no-ops is required. Backend resize still runs at
the call. The outer flush submits at most one ordinary render with the final
state, exactly one if dirty with a compiled scene and available backend.
Defer ordinary uploads too, reusing unchanged buffers. Unavailable backends
retain logical changes for a later ordinary submission. Recompile supersedes
pending scene work. Clearing the compiled scene or disposing discards it.
Explicit PNG capture still submits its requested frame immediately. Its
asynchronous restoration follows ordinary redraw rules at restoration time.

Validation, logical changes, playback and progress notifications retain call
order. A bad patch leaves prior accepted changes intact. Fully retained
single-buffer scenes coalesce consecutive live patches into one sample of the
latest inputs at the next actual seek or tick, pan, project, screenRay,
unprojectToPlane, geometry read, export or outer flush, whichever comes first. Reuse that sample until inputs change.
Each time change samples in order, so a failed connect() or other invalid track
sample still throws at that call and cannot advance time or progress. A rejected
seek preserves prior accepted live edits for a later read, seek or flush.
Reads of live parameters, staged values and lens reflect accepted updates
immediately. Dynamic and multipart evaluation stays in order, deferring only
ordinary upload and render. Closing a scope consumes its dirty flag and
releases depth before submission. A flush failure propagates from endUpdate,
leaving accepted logical changes available for later redraw, without rollback.
Immediate submission failure rules outside scopes are unchanged.

batch validates a callable, begins one level, invokes the callback once
without arguments and ends its level in finally unless disposed. It returns
the callback result unchanged, including a promise (the scope ends before
awaiting). Callback exceptions propagate after flushing accepted updates.
If both callback and flush throw, normal finally semantics propagate the
flush error. Manual begin/end calls inside the callback must be balanced by
the caller. Disposal inside a callback discards pending work without an
implicit endUpdate on the disposed view.

### Playback

- A successful compile resets scene time to `0`. `seek(t)` validates that `t`
  is finite, clamps it to `[0, duration]` when a positive duration exists,
  samples its retained plan or re-evaluates the stored scene at `t`, reuses or rebuilds geometry according to
  API-R022, and re-renders when
  the backend is available. Seeking before a successful compile is a no-op.
- `play()` starts the injected/default scheduler timeline at the current `t`.
  Each tick samples/evaluates at the new `t`; reaching `duration` pauses. `pause()`
  stops future ticks without changing `t`. `play()` without a positive duration
  is `API-E004`.
- `onProgress(cb)` registers a callback receiving `(current, total)` in seconds
  and returns an idempotent unsubscribe function. Callbacks fire on `seek` and
  playback ticks, not on duplicate timestamps. Callback errors do not stop
  playback.
- Playback methods check disposal first (`API-E001`) and validate callbacks or
  time values as `API-E004`.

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

- `exportSTL` returns binary STL for the current world-posed compiled geometry,
  baking retained bone poses into temporary CPU positions under SPEC-0160,
  including an
  empty-scene 84-byte file when the scene emits no triangles (`EXP-R005`).
- `exportPNG` first checks disposal (`API-E001`) and compiled state/backend
  availability (`API-E004`) synchronously, then renders the compiled geometry
  with the current pose, camera and aspect `width / height`, and
  returns `exportPNG(backend, width, height)`. After the precondition checks, invalid
  dimensions, capture failure, and encoding failure reject the returned promise
  with `ExportError`; a renderer failure while preparing the frame propagates
  synchronously as `RenderError`. `RND-E005` from `capturePixels` is wrapped as
  `EXP-E004` by `EXP` (`EXP-R007`).
  Retained plans do not re-upload; dynamic plans may re-upload the current
  buffers. Geometry not yet accepted because the backend was unavailable at
  compile time must be uploaded once before its first available render/capture.
- `exportSTL`/`exportPNG` before a successful compile throw `API-E004`.

### Diagnostics and packaging

The package identity is `@longknot/modeler`. Local-checkout installation resolves
imports through that name; the directory can still be modeler-v2 or modeler.
Registry publication is a separate release operation.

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

Batch depth, pending redraw and retained pose invalidation belong to the
view. Scene IR, the timeline clock and the backend contract are unchanged.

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

An unmatched endUpdate or a non-callable batch argument throws API-E004
without changing depth. All three methods check disposal first (API-E001).

## Acceptance Criteria

```gherkin
Given a compiled static mesh and an animated camera or light rule
When seek or playback advances time without changing geometry inputs
Then buildGeometry is not called again, the previous buffers are reused,
and rendering receives the new camera and lights

Given a compiled animated mesh or animated default/named line profile
When seek changes its geometry inputs
Then fresh geometry is built and its buffers and STL match a fresh evaluation

Given a previously compiled isosurface
When compile changes its definition but keeps the same invocation commands
Then geometry is rebuilt from the new definition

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
and identity bone zero plus any current retained pose matrices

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

Given a library release
When its version values are inspected
Then runtime VERSION, package.json.version, package-lock.json.version and
package-lock.json.packages[""].version are equal

Given the library manifest, lockfile and README
When the package identity and consumer imports are inspected
Then package.json.name, package-lock.json.name and packages[""].name are
@longknot/modeler, and README root/subpath imports use that identity

Given the published package manifest
When exports are inspected
Then only root, ./language, and ./render subpaths exist, and no editor or
CommonJS-only entry point is present
```

- Given nested changes and an available backend, when the outer scope closes,
  then one final frame is submitted. Empty scopes produce none.
- Given a throwing callback, when batch exits, then accepted edits render and
  subsequent setters work immediately. Invalid calls leave depth intact.
- Given a retained view, when live changes are followed by one seek in a batch, then the
  final pose matches sequential updates with one sample absent intervening
  pose consumers. A mid-scope geometry read sees the latest pose.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R001 | `test/smoke.test.ts` — `[API-R001] ...` |
| API-R002 | `test/conformance/api/lifecycle.test.ts` — `[API-R002] ...` |
| API-R003 | `test/conformance/api/params.test.ts` — `[API-R003] ...` |
| API-R004 | `test/conformance/api/playback-export.test.ts` — `[API-R004] ...` |
| API-R005 | `test/conformance/api/post-dispose.test.ts` — `[API-R005] ...` |
| API-R033 | `test/conformance/api/esm.test.ts` — scoped manifest/lockfile identity and README import examples |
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
| API-R019 | `test/conformance/api/playback.test.ts` — `[API-R019] ...` |
| API-R020 | `test/conformance/api/lights.test.ts` — `[API-R020] ...` |
| API-R021 | `test/conformance/camera-rule/api.test.ts` — `[API-R021] ...` |
| API-R022 | `test/conformance/api/geometry-reuse.test.ts` — `[API-R022] ...` |

| Requirement | Test in test/conformance/api/batch.test.ts |
| --- | --- |
| API-R054 | `[API-R054] coalesces nested redraws and final uploads` |
| API-R055 | `[API-R055] balances callback scopes and preserves exceptions` |
| API-R056 | `[API-R056] shares a retained sample across live changes and seeks` |

## Parity Notes

Batching is a host API addition with no legacy grammar equivalent.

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
- Whether to add zoom-to-cursor, arcball, or `setCamera` (deferred in
  `spec/0110`).

### Surface material authoring and transport

SPEC-1350 adds the root Displacement type, MaterialPatch.displacement as an
optional Partial<Displacement> and SurfaceMaterial.displacement as an optional
complete Displacement. These CPU settings are available on geometry snapshots.
No height data is loaded or applied to vertices in this stage.

SPEC-0200 adds exported SurfaceMaterial and MaterialPatch types, optional
GeometryBuffers.materials/materialIds, Frame.material and BallPrimitive.materialId.
BackendCapabilities.supportedMaterialModels is optional for backward compatibility.
Modeler preflights explicit material support before upload (RND-E006), retaining
the established CPU-first compiled/export state. No built-in shading profile is added.

### Production diffuse path-tracer admission

SPEC-0190's owner-approved initial diffuse profile accepts valid surface-v1
records and evaluates baseColor/emission. Other property shading is explicitly
postponed, not rejected, per the owner's 2026-11-28 decision. This documented
approximation is limited to that tracer. The new ./render factory exports
WebGPUPathTracerOptions, PathTracerProgress and WebGPUPathTracerBackend. Its
projection/bone/native-BALL restrictions do not narrow either raster backend.

SPEC-0220 extends this profile with intrinsic ideal reflection and metallicity.
Glossiness and transmission shading remain postponed; factory options are unchanged.

## Changelog

- 2026-12-31 — Record the optional SPEC-1450 placement flag. The existing
  JavaScript methods and hit records remain unchanged.

- 2026-12-31 — Implemented the SPEC-1440 root factory, handles, sample
  and view types. The control helpers now also accept attached views.

- 2026-12-31 — Cross-reference the planned compiled-model extension under
  SPEC-1440. Its requirements and verification are tracked separately.

- 2026-12-30 — Specify opt-in reuse of reached projection geometry under SPEC-1430.

- 2026-12-30 — Recorded SPEC-1420 projection target semantics for compilation.
- 2026-12-30 — Verified headless anchors with npm run check and npm run test:package, including installed ESM, strict TypeScript and both browser scripts.

- 2026-12-30 — Implemented API-R076 and API-R077 in the shared sampler and public result type. Independent conformance review and targeted tests passed.

- 2026-12-30 — Approved after independent and self-review under ADR-0009. Expose the same paired geometry and anchor result for both public entry points.

- 2026-12-30 — Proposed the anchors field on both branches of CompileGeometryResult under SPEC-0920.

- 2026-12-30 — Approved the SPEC-1410 root additions under ADR-0009 after independent and self-review. The index needs no view lifecycle changes.

- 2026-12-30 — SPEC-1410 adds a standalone surface index for picking and proximity queries.

- 2026-12-30 — Approved SPEC-1400 after independent and self-review under ADR-0009 to reuse the existing HeightMaps type.

- 2026-12-30 — Approved the opt-in SPEC-1390 heightMaps option after independent and self-review under ADR-0009. Omission preserves metadata-only callers.

- 2026-12-30 — Approved host perspective settings under SPEC-1370 after independent and self-review under ADR-0009 to share lens updates across both view factories.

- 2026-12-30 — Approved programmatic camera methods and root types under SPEC-1360 after independent and self-review under ADR-0009 to support direct host control.

- 2026-12-30 — Align with SPEC-1060 live quaternion parameters for externally driven rigid rotations.

- 2026-12-30 — Document optional CPU displacement metadata under SPEC-1350.

- 2026-12-29 — SPEC-1320 adds exported Anchor and named world pose queries.

- 2026-12-28 — Added the SPEC-1300 camera query and shader input surface to the public contract.

- 2026-12-28 — SPEC-1270 adds SolidKernel, ManifoldLoader, solidKernel, loadManifold, view.compileAsync and compileGeometryAsync to the public API.

- 2026-12-27 — SPEC-1190 exports BooleanExpression, BooleanCall and BooleanOperand from language and extends TopLevel. Runtime signatures are unchanged.

- 2026-12-27 — SPEC-1180 — Expose ProfileExpression in the language TopLevel union. Keep the existing line command and runtime interfaces.

- 2026-12-27 — SPEC-1170 — Expose TrackOperand and optional TrackExpression.links. Guide modifiers are optional in IR v1.

- 2026-12-27 — SPEC-1160 — Expose TrackExpression in the language AST and TopLevel union. Runtime APIs are unchanged.

- 2026-12-26 — SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

- 2026-12-26 — SPEC-1140 adds optional MDG resource loading, an optional resolver on LoadedScene and per-module parameter defaults.

- 2026-12-26 — Verified API-R054 through API-R056 with 10 focused tests, the library check (1,267 passed, 21 skipped), independent conformance review and browser render counts during manual and guided movement.

- 2026-12-26 — Implemented API-R054 through API-R056 with scoped view updates and ten conformance tests. Independent conformance review passed after the invalid-seek regression fix.

- 2026-12-26 — Approved API-R056 clarification under ADR-0009 after review identified time-dependent failures under ANIM-R063. Keep every timeline sample observable while coalescing preceding live edits into it.

- 2026-12-26 — Approved API-R054 through API-R056 under ADR-0009 after independent review and checklist self-review. Explicit scopes preserve the immediate API while allowing hosts to avoid duplicate camera and timeline submissions in a single display frame.

- 2026-12-25 — SPEC-1090 adds optional planarReflection, postShader and auxiliaryImages on the native raster paths, including capture. The raw override and generic features contracts remain unchanged.

- 2026-12-25 — SPEC-1070 and SPEC-1080 — Expose camera controls, live values, field of view and custom surface functions.

- 2026-12-25 — SPEC-1060. Expose optional live metadata and atomic setLiveParams updates at the current time.

- 2026-12-23 — SPEC-1030. Expose optional RuleIterator.intervals in the AST and SceneDef v1. Runtime method signatures stay unchanged.

- 2026-12-23 — SPEC-1020. Expose optional Rule.cyclic and command sample metadata in AST and SceneDef v1. Runtime method signatures stay unchanged.

- 2026-12-22 — SPEC-1010. Expose optional Command.bezier in the language AST and CommandInvocation.bezier in SceneDef v1. Runtime method signatures stay unchanged.

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-21 — SPEC-0990 adds opt-in studio lighting for textured materials without changing existing image-only calls.

- 2026-12-21 — SPEC-0980. Add createModelerAsync, AsyncModelerOptions, AsyncModelerView and optional ModelerOptions.materialPreview. Synchronous createModeler retains WebGL2.

- 2026-12-21 — Expose MaterialDeclaration in the language entry and optional Material.reference under SPEC-0970.

- 2026-12-21 — Expose the raster sample count in WebGPUBackendOptions under SPEC-0140 to allow single-sample rendering alongside the 4× default.

- 2026-12-21 — Extend the scene contract for synchronized audio under SPEC-0960.

- 2026-12-21 — Clarified the additive shader contract in SPEC-0950.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-12-19 — Added the headless geometry and GLB surface specified by SPEC-0920.

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-18 — Extend connections with closest-point projection under SPEC-0900.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-12-17 — Extend track composition with inverse clauses under SPEC-0880.

- 2026-12-17 — Extend rules with optional timed spline tracks under SPEC-0870, keeping ordinary FRAME and playback unchanged.

- 2026-11-29 — Approved SPEC0260 photonMapping API/cross-reference after independent review; alternative to targeted reflection replacement, compatible with diffuse maps.

- 2026-11-29 — SPEC-0250 specifies optional reflection targets/replacement and
  biased suppression; keeps existing defaults and adds focused verification.

- 2026-11-28 — Specify optional SPEC-0240 normal-map lighting options/stats;
  preserve default transport and factory signature compatibility.

- 2026-11-28 — SPEC-0230 extends light records/evaluation/transport with scale-based
  radius; previous point-only assumptions are superseded for the path tracer.

- 2026-11-28 — Specify intrinsic material reflection milestone via SPEC-0220;
  no public signature change.

- 2026-11-28 — Integrated SPEC-0190 production diffuse tracer factory/profile,
  accepting material data while postponing non-diffuse property shading per owner.

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-18 — SPEC-0180 and companion amendments Implemented and Verified
  after independent conformance-reviewer PASS. Current-view quaternion
  accumulation replaces absolute angle reconstruction and removes pole clamps;
  shared host/scene composition preserves target pivots, zoom, reset and invertY.
  Eleven new tagged tests include noncommuting inputs, repeated poles, 5000
  mixed drags, snapshots, legacy state, invalid/sparse quaternions and extreme
  finite inputs. Full check with all three real-browser suites passes 736 tests /
  192 files; traceability has 263 IDs / 257 covered, six superseded and no active
  gaps or orphan tags. All 15 wrapper browser cases pass with WebGPU required,
  including mixed-order drags and repeated turns on both backends. Circularity
  tests now explicitly select sphere.mdg, preserving the current sample order.

- 2026-11-18 — Approved SPEC-0180 and companion amendments under ADR-0009
  after independent spec-reviewer approval and self-review of quaternion order,
  poles, API compatibility, modulo units, snapshots, errors and tagged tests.
  The owner explicitly requested current-view accumulation and no pitch limit.
  Old clamping assumptions are intentionally replaced, not retained implicitly.

- 2026-11-18 — Reopened for SPEC-0180's owner-requested quaternion accumulation
  and unlimited vertical rotation. Optional CameraView.rotation is authoritative;
  old angle fields are wrapped counters after interaction. Default/reset shape,
  zoom, invertY, geometry and track interpolation stay unchanged. Changes are
  reviewed/approved before implementation.

- 2026-11-18 — SPEC-0170 and companion changes Implemented and Verified after
  independent conformance review PASS. Shared sceneCameraFrame composes orbit
  and relative zoom with the current authored camera/target; neutral frames,
  roll, host state and geometry remain intact. Controls-only invertY reverses
  vertical dragging in the webapp without changing default/direct orbit or
  horizontal input. Reset works at current time and on an edited-source preview.
  Full check with all three real-browser suites passes 725 tests / 191 files;
  all eight new CAM-R026–R033 requirements are covered. Traceability: 259 IDs /
  253 covered, six superseded, no uncovered active IDs or orphan tags. All 15
  webapp browser cases pass with WebGPU required, including real mouse, wheel,
  reset, PNG/STL invariance and backend control teardown. An obsolete reference
  to removed shapes.mdg in the loading test now uses sphere.mdg, keeping every
  loading/repeated-file/failure-recovery assertion.

- 2026-11-18 — SPEC-0170/CAM-R033 extends the already exported
  OrbitControlsOptions with optional boolean invertY, default false. No new
  exports/methods; direct orbit semantics stay unchanged. The wrapper opts in
  to reverse vertical dragging as requested by the owner.

- 2026-11-18 — Approved the SPEC-0170 interaction contract/companion changes
  under ADR-0009 after independent spec-reviewer approval and self-review of
  structure, stable IDs, deterministic quaternion composition, neutral-frame
  compatibility, lifecycle, error handling, acceptance cases and tagged tests.
  The owner requested mouse rotation around the look-at target; no API/IR
  additions are required. Implementation follows this approval.

- 2026-11-18 — API-R021 companion amendment for SPEC-0170: scene camera/target
  supply the base pose and pivot for existing manual orbit/zoom. Public host
  state/signatures remain unchanged. Reopened for review before implementation.

- 2026-11-18 — Retained-plan amendments Implemented and Verified with SPEC-0160
  after independent conformance review PASS: full check passes 712 tests /
  190 files, including all three real-browser integration suites. API-R013/R014/
  R015/R022 cover bind geometry, pose palettes, current-pose STL, capture without
  redundant uploads, dynamic fallback and deferred first upload after unavailable
  compilation. CPU-first recompile/render-error recovery has explicit regression
  coverage. The obsolete PNG re-upload assertion now checks zero uploads under
  the approved retained contract; all other existing expectations remain intact.

- 2026-11-18 — Clarified API-R014's pre-existing contradictory backend-error
  sentence after independent spec review approved the CPU-first contract.
  Successful CPU stages commit the new model before optional GPU submission;
  backend RenderError retains that new CPU state. Invalid arguments retain the
  previous state; CPU diagnostics clear it. This preserves established
  Compilation semantics and the unchanged compile-pipeline regression test,
  keeping exports usable during device failure. ADR-0015 records the rationale;
  new recompile/error/recovery coverage strengthens the contract.

- 2026-11-18 — Approved companion amendments for owner-authorized SPEC-0160
  implementation: API-R004/R013/R014/R015/R022 now permit retained plans,
  bind-space buffers, current pose palettes, posed STL and zero-upload capture.
  Reopened from Verified to Approved until the amended behavior is implemented
  and tested. Sampling, dynamic fallback, low-level formats and public exports
  remain unchanged. Approval under ADR-0009 after independent review and
  self-review of the retained-animation contract; see SPEC-0160.

- 2026-11-18 — Linked the planned SPEC-0160 extension and identified the
  companion API amendments required before implementation. Existing API
  requirements and their current Verified behavior remain unchanged.

- 2026-11-18 — Added explicit asynchronous createWebGPUBackend and WGSL options
  through ./render under SPEC-0140. Await the ready backend before injection;
  the root API stays synchronous and defaults to WebGL2.

- 2026-11-18 — Adopted SPEC-0130 for the default WebGL2 backend. Legacy
  six-method injection, synchronous modeler creation, GLSL overrides, PNG
  wrapping, and CPU geometry/STL behavior are preserved; capability discovery
  is optional for existing injected backends.

- 2026-11-18 — Linked Draft `SPEC-0130` and proposed ADR-0014: preserve the
  synchronous API, six-method legacy injection, and default WebGL2 path while
  specifying a future common backend/capability boundary. No new API method or
  backend factory is claimed implemented by this documentation change.

- 2026-11-17 — Implemented and verified `API-R022`: the API retains geometry
  for camera/light-only time changes, with complete input comparison and
  signed-zero preservation. Eight tagged regression tests, independent
  conformance-reviewer approval, the full `npm run check`, and nine webapp
  browser tests pass. The primitives sample now has a 12-second camera orbit;
  measured Chromium seek cost fell from roughly one second to 7–62 ms.

- 2026-11-17 — Approved under ADR-0009 after the spec-authoring self-review
  checklist and independent spec-reviewer approval: define per-compile geometry reuse for
  camera/light-only playback (`API-R022`) and amend `API-R004` accordingly.
  Repeated isosurface extraction made the primitives camera orbit take about
  one second per frame; unchanged geometry can be reused while preserving
  evaluation, rendering, invalidation, and export semantics. Signed-zero,
  profile changes, fresh compiles, and view isolation are explicit to prevent
  stale geometry; the original verified requirements remain in force.

- 2026-11-15 — Extended `API-R021` to scene-camera targets and resolved
  look-at orientation. Verified with tagged camera-target/API tests;
  `npm run check` is green.

- 2026-11-15 — Added `API-R021` for scene `camerarule` pose rendering while
  retaining host `CameraView` semantics. Verified with tagged camera-rule/API
  tests; `npm run check` is green.

- 2026-11-15 — Added `API-R020` for scene light evaluation and
  `RenderFrame.lights`; scene lights are now supported while host light
  configuration remains out of scope. Verified with tagged API lighting tests;
  `npm run check` is green.

- 2026-11-15 — Implemented playback: `API-R004` no longer throws `API-E003`;
  added `API-R019` for the injected/default scheduler, `seek`, progress
  callbacks, and re-evaluation at `t`. Verified with tagged API playback tests;
  `npm run check` is green.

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

### Scale-based spherical light extension (2026-11-28)

SPEC-0230 supersedes earlier point-only/finite-light deferrals: IR Light and
RenderLight add optional readonly radius:number (missing means0); DSL LIGHT
resolves abs(accumulated scale). Retained playback preserves radius. Raster
backends accept radius and retain point-light shading; the production tracer
samples spherical lights and shows them on primary/delta paths. Existing rule
pruning and bundled scene sources are unchanged.

### Optional BVH normal-map indirect lighting (2026-11-28)

SPEC-0240 adds immutable indirectLighting options, exported
PathTracerIndirectLightingOptions/PathTracerIndirectLightingStats types and
getIndirectLightingStats() on the production tracer. Its opt-in terminal
cluster approximation supersedes exact secondary shading only for eligible
diffuse hits; default stochastic transport is unchanged.

### Optional targeted reflection replacement (2026-11-29)

SPEC-0250 adds reflectionSampling options and PathTracerReflectionSamplingOptions
through ./render, independently of diffuse indirectLighting. It adds registry
counts/bytes/preparation/builds to getIndirectLightingStats(). A separately
estimated reflected-LIGHT connection term precedes an eligible normal-map
terminal estimate; ordinary is still default. Optional broad post-diffuse
suppression deliberately removes unhandled/chained energy.

### Optional photon mapping (2026-11-29)

SPEC-0260 adds optional photonMapping, exported PathTracerPhotonMappingOptions/Stats
and getPhotonMappingStats() to ./render. It is independent of diffuse maps and
mutually exclusive with targeted reflection replacement. Existing modes/defaults
remain unchanged; SPEC-0260 defines caustic replacement and cache lifecycle.

### Glossiness extension (2026-11-29)

SPEC0290 supersedes the ideal-only glossiness deferral for production tracing:
glossiness1 remains ideal, lower values use single-scattering GGX. Ideal-only
photon/target caches and terminal explicit-material normal maps require gloss1.
No new library API or DSL property is added. Existing authored mirror fixtures
explicitly use1; material default0.5 is unchanged and now produces rough reflection.

- 2026-11-29 — Cross-reference approved SPEC0290 glossiness and cache semantics.


## Compound profile extension (SPEC-0300)

[SPEC-0300](0300-compound-line-profiles.md) adds scoped CONTOUR bodies and optional
LineProfile.contours: readonly { points: readonly LineProfilePoint[]; closed: boolean }[].
When present, legacy points is empty and closed is false; cap is profile-wide.
Single-contour streams and existing profile selection remain unchanged.

Changelog: 2026-11-29 — Approved additive compound-profile extension under ADR-0009;
SPEC-0300 owns its grammar, validation, evaluation and geometry requirements.


## Local font resources (SPEC-0310)

ModelerOptions.fonts optionally supplies FontResources. Each compile snapshots
its name-to-resource map for later sampling. The separate ./fonts entry exports
loadFont(ArrayBuffer), returning a result with FontResource or GEO-E005 diagnostic.
See [SPEC-0310](0310-font-profile-resources.md) for format/layout/limit semantics.

Changelog: 2026-11-29 — Approved optional local font API under ADR-0009.

Changelog: 2026-11-29 — Amended API-R016 to include the approved SPEC-0310
./fonts entry. The explicit export-list test is updated to retain exactness.


### Native color tint amendment (2026-11-29)

Approved SPEC0320 supersedes built-in u-driven hue and wrapper H lighting-switch
interpretation. H/L use native hue turns/signed HSL lightness after attribute
interpolation; zero is identity, u/v do not tint, and explicit material baseColor/
emission remain unchanged. This intentionally changes native legacy appearance;
no public API/geometry/IR or custom shader ABI change. Lighting contracts remain
separate. Changelog:2026-11-29 — Added owner-authorized SPEC0320 cross-reference.

## Two rail profile metadata

Approved SPEC-0330 adds optional CommandInvocation rails:{lower:string,upper:string}
and uvrect:readonly[number,number,number,number]. No new exports.

Changelog: 2026-11-30 — Approved additive two-rail metadata under ADR-0009.

## Additive line endpoint correction

Approved SPEC0340 EVAL-R025 restores ALINETO accumulation across emitted segments.
Compile/seek preserve deterministic CPU evaluation for additive paths; signatures
are unchanged. See SPEC0340 for local-frame versus emitted-endpoint semantics.

Changelog: 2026-11-30 — Approved necessary knots additive-line behavior fix.

## Explicit continuation amendment

Approved SPEC0350 adds optional continuation:boolean on Command/Repeat metadata
and backslash prefix syntax. It overrides unconditional call isolation only by
explicit adoption of preceding exit state; BFS chains execute locally in DFS.

Changelog: 2026-11-30 — Approved additive continuation contract under ADR-0009.


## Smooth transmission amendment

SPEC-0370 supersedes opaque transmission for supported smooth nonmetal glass in
ordinary path tracing and alongside opaque targeted replacement (SPEC0370 RND-R103).
Existing DSL/API remain; photon/BVH-map glass combinations
reject RND-E006. Opaque and raster behavior remain unchanged.

Changelog: 2026-12-01 — Approved SPEC-0370 cross-reference before implementation.


### Fresnel suppression option amendment (2026-12-01)

SPEC0370 RND-R104 adds WebGPUPathTracerOptions.suppressFresnel?:boolean, default
false, validated before platform acquisition. True uses opaque F0 independent of
angle and glass F=0 except TIR, retaining refraction directions and authored mirror
strength. Preview, capture, targeted weighting and photon baking use the same option.

Changelog: 2026-12-01 — Approved owner-authorized RND-R104 public option, reviewed
with SPEC0370 before implementation. No DSL or raster API change.

- 2026-12-02 — Approved SPEC-0420 pan extension under ADR-0009 after self-review; existing orbit/zoom contracts retained.

- 2026-12-02 — SPEC-0420 pan amendment Implemented and Verified after independent reviews; full check897pass/19existing skips and actual webapp right-drag/PNG/reset regression pass.

## Edge-collapse profile metadata

Approved SPEC0470 adds optional boolean `bevel.edgecollapse` to existing command
and line-profile metadata. No new API methods or package exports. True selects
local-event bevel construction with the admission rules in SPEC0470; absent or
false preserves the existing modes.

Changelog: 2026-12-03 — Cross-reference SPEC0470 additive bevel metadata under
ADR-0009; independent specification review approved the bounded engine MVP.

## Rule animation mode foundation

SPEC0550 adds optional rigid/dynamic rule metadata and a rigid root default.
Dynamic geometry owners preserve animated-profile CPU deformation. Untagged or
explicit rigid owners consuming known varying profiles return ANIM-E003;
profile-only tagging is insufficient. Other conservative eligibility fallbacks
remain. This supersedes unconditional unannotated profile-deformation acceptance.

- 2026-12-04 — SPEC0550 approved foundation: rule-header mode after fps,
  optional animationMode in AST/IR, inherited dynamic/explicit rigid reset,
  whole-scene CPU routing and animated-profile consumer diagnostics. Existing
  API signatures/IR version unchanged; broader rigid mesh retention deferred.


SPEC0560 extends retained execution to fixed triangle and profiled-extrusion
translation groups with occurrence-based bindings and unchanged public ABI.
Varying group rotation/scale and quantized edge-collapse bevels remain CPU cases;
existing retained leaf rotation/scaling is unchanged.

- 2026-12-04 — SPEC0560 bounded translation-group extension specified before
  implementation; preserve all-time reference equivalence and32-slot budget.

SPEC0570 defines unit orientation and shortest-path SLERP with independent scale.
External finite nonunit frame tuples normalize on consumption without mutation;
IR validation/serialization remain structural. Invalid norm<=1e-12/nonfinite
orientation uses GEO-E003 in geometry, CAM-E002 at camera boundaries, ANIM-E004
inside frame/track evaluation. Geometry ingestion normalizes once; unchanged
Frame/CameraPose tuple layouts and irVersion.

- 2026-12-04 — SPEC0570 semantics specified before implementation; unit rotations,
  explicit scale, shortest-path sampling and consistent orientation diagnostics.


SPEC0580 extends SPEC0560 eligibility to unit-quaternion rotation with constant
track scales/attributes. Its root-local orientation is identity, fixed root scale
is baked once, and group bones carry absolute rotation/translation with scale1.
SPEC0560's rotation fallback is superseded; scale/attribute/dynamic/topology/
numeric/palette exclusions remain. No public layout or renderer ABI changes.

- 2026-12-04 — SPEC0580 rotational-retention extension specified before code;
  explicit local/world factorization and strengthened generated-geometry margins.

- 2026-12-04 — SPEC0590 scalable table/capacity amendment specified before code;
  Uint16 geometry ceiling, backend negotiation, updated shader ABI and snapshots.

## Scene manifests (SPEC-0610)

SPEC-0650 extends WebGPUBackendOptions with optional environmentMap: EnvironmentMap.
It selects the built-in mapped raster profile, accepts surface-v1, and is
incompatible with a custom shader. The no-map profile remains unchanged.

The optional ./scene entry exports parseSceneManifest, loadSceneResource, loadScene,
fetchSceneResource and their public types as specified in SPEC-0610. Root exports
remain unchanged. Loading prepares source and fonts for the existing API; it does
not compile, activate, choose presets or interpret environment images through loadScene.
SPEC-0620 adds decodeRadianceHDR and the explicit loadSceneEnvironment helper,
SceneEnvironmentLoadOptions and shared EnvironmentImage/EnvironmentMap types on
./scene; ./render exports those image/map types and accepts environmentMap on
WebGPUPathTracerOptions. These additions do not add root exports. API-E006
is manifest schema/reference failure; API-E007 is scene resource loading/decoding
failure.

Changelog: 2026-12-05 — SPEC-0610 adds optional scene packaging entry and allocates
API-E006/API-E007 before implementation; API-R016 packaging list extended.

Changelog: 2026-12-05 — SPEC-0620 adds explicit HDR environment preparation and
the path-tracer EnvironmentMap option/types before implementation.

Changelog: 2026-12-05 — SPEC-0650 adds the WebGPU raster environmentMap option
before implementation; no root exports or additional subpaths.

SPEC-0660 extends SceneManifest metadata with optional title, description, tags and
scene-level thumbnail (image resource reference/alt); no new exports or root API.
Changelog: 2026-12-05 — Additive scene gallery metadata contract (API-R032).

### Material base-color textures — 2026-12-05

SPEC0740 adds optional material texture/UV/sampler fields, WebGPU options.images
with copied RGBA8 TextureImage records, render snapshot/mip helpers and optional
BackendCapabilities.supportedMaterialTextures boolean. The opt-in images profile
uses mapped surface shading even without an environment, with the same limits.
Other backends reject textures. Assets supports PNG/JPEG and portable dependencies.
Existing non-opt-in behavior and material records remain unchanged. MATERIAL gains
texture STRING, uvscale numeric numeric, uvoffset numeric numeric, wrap STRING and
filter STRING. Empty texture clears inherited mapping. See0740 for exact semantics.


### OBJ/STL mesh assets — SPEC0760

SPEC0760 extends the approved contract with literal MESH("name") placements and
serializable mesh frame/reference commands, bounded copied MeshData resources via
ModelerOptions.meshes/GeometryOptions.meshes, and root mesh parser/snapshot/types.
Mesh scenes use reference evaluation rather than retained plans. Geometry inherits
existing transforms/bones/colors/materials and renderer capability rules. Scene
resources add kind mesh with explicit obj/stl format; loadScene optionally returns
meshes and eagerly validates declared meshes. Assets supports explicit mesh imports,
previews, usage/copied references and portable saves. Old unmeshed records/behavior
remain unchanged. See0760 for bounds, diagnostics and precise import semantics.

- 2026-12-05 — SPEC0760 companion amendment precedes mesh implementation; no legacy
  changes or unrelated library/renderer API expansion.

- 2026-12-10 — Scoped identity amendment approved under ADR-0009 after authoring/spec checklist self-review: owner registered the longknot npm scope and requested @longknot/modeler. API-R033 covers manifest/lockfile/consumer documentation consistency; no publication, privacy/version/export or runtime changes. Independent review precedes implementation.

- 2026-12-10 — Independent spec-reviewer approved API-R033 without blockers; added explicit manifest/lockfile/README acceptance criteria. Tagged test failed for the old modeler-v2 identity before renaming.

- 2026-12-10 — Scoped identity amendment Implemented then Verified: tagged packaging regression red before rename, focused2pass, independent conformance review found no gaps, full Node24.24.0 npm run check exit0 (1030pass17existing optional skips, types/lint/spec/trace/ES+UMD/declarations green). Built root and all four public subpaths import by @longknot/modeler; npm pack --dry-run reports longknot-modeler-0.1.0.tgz. Manifest/lockfile differ only in name; version0.1.0, private:true, exports and dependency graph are preserved. No registry publication or remote writes.

- 2026-12-10 — Approved API-R001 version-consistency amendment under ADR-0009 after authoring/spec checklist self-review: owner requested release version0.1.1; runtime VERSION and manifest/lockfile root versions must agree. Identity, dependencies and privacy remain independent. Existing smoke test will verify synchronization; full check/build and independent review precede Verified.

- 2026-12-10 — Independent spec-reviewer approved version synchronization without blockers; explicit lockfile paths and acceptance example added. Tagged smoke test catches deliberately mismatched runtime/package versions before all four values are updated to0.1.1.

- 2026-12-10 — Version0.1.1 amendment Implemented then Verified: focused smoke passes after recorded mismatch failure; independent conformance review found no gaps; full Node24.24.0 npm run check exit0 (1030pass17existing optional skips, types/lint/spec/trace/ES+UMD/declarations green). Built ESM VERSION and UMD Modeler.VERSION both report0.1.1. No dependency, identity, privacy, tagging or publication changes.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.
- 2026-12-25 — SPEC-1050 adds optional shadows to root and raster options, ShadowOptions to root and render exports and render.shadows to SceneRender. This dedicated raster setting is an exception to the omitted features rule of SPEC-0130. The generic features array and disabled feature lists retain their previous contract.
- 2026-12-27 — Documented the SPEC-1260 language type additions.
