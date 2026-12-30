---
id: SPEC-0610
title: Scene Manifests and Resource Loading
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-30
---

# SPEC-0610 — Scene Manifests and Resource Loading

## Summary

SPEC-1140 extends scene resources with mdg and LoadedScene with an optional resolver.

Optional `./scene` entry point associates model source, fonts, environment images
and preset thumbnails through a versioned JSON manifest and replaceable byte loader.

## Motivation

Named resources should travel with a scene, with external and embedded data URIs
sharing one representation. Existing Modeler compilation remains synchronous.

## Goals and Non-goals

Goals: validated metadata without GPU/I/O, relative URI resolution, embedded data,
async source/font preparation, lazy images and documented host integration.
Non-goals of this base layer: renderer environment-map shading, editor UI, archives, module resolution,
preset parameter duplication, image/HDR decoding or automatic scene activation.
SPEC-0620 adds a separate explicit HDR environment preparation helper; loadScene
and loadSceneResource retain their existing lazy/opaque environment behavior.

## Terminology

Manifest is JSON metadata. Resource is a named typed URI. Prepared scene contains
source and decoded fonts. Loader maps an absolute URI to bytes.

## Requirements

- **API-R025** (MUST) `parseSceneManifest` MUST validate and snapshot version1 JSON, typed resources and preset metadata, returning diagnostics for invalid input without I/O.
- **API-R026** (MUST) `loadSceneResource` MUST decode data URIs locally and resolve other URIs against the optional absolute manifest URL before calling an injected loader; failures MUST return diagnostics.
- **API-R027** (MUST) `loadScene` MUST prepare UTF-8 source and all named fonts atomically, exposing fonts compatible with ModelerOptions.fonts and leaving images/environment resources lazy.
- **API-R028** (MUST) Preset thumbnails and scene/preset environment references MUST resolve to image and environment resource kinds respectively; metadata inspection MUST require no resource loading.
- **API-R029** (MUST) `./scene` MUST expose the manifest functions/types and explicit `fetchSceneResource` browser adapter without adding root exports or implicit network I/O.

## Grammar and Interface

SPEC-0960 extends version 1 with audio resources and optional root audio tracks. loadScene leaves recordings lazy.

Version 1 additionally permits shader resources and render.shaders groups at root and preset level. See SPEC-0950.

```ts
interface SceneResource { readonly kind: 'font'|'image'|'environment'|'shader'|'mesh'|'audio'|'mdg'|'heightmap'; readonly format?: MeshFormat; readonly params?: Readonly<Record<string, ParamValue>>; readonly uri: string }
interface SceneEnvironment { readonly resource: string; readonly intensity?: number; readonly rotation?: number }
interface SceneRender { readonly environment?: SceneEnvironment; readonly shaders?: SceneShaderReferences }
interface ScenePreset {
  readonly title?: string; readonly description?: string;
  readonly thumbnail?: { readonly resource: string; readonly alt?: string };
  readonly render?: SceneRender;
}
interface SceneManifest {
  readonly audio?: SceneAudio;
  readonly version: 1; readonly source: string;
  readonly title?: string; readonly description?: string;
  readonly tags?: readonly string[];
  readonly thumbnail?: { readonly resource: string; readonly alt?: string };
  readonly resources?: Readonly<Record<string, SceneResource>>;
  readonly presets?: Readonly<Record<string, ScenePreset>>;
  readonly render?: SceneRender;
}
type SceneResourceLoader = (absoluteURI: string) => Promise<Uint8Array>;
interface SceneLoadOptions { readonly baseURL?: string; readonly load?: SceneResourceLoader }
interface SceneDiagnostic { readonly code: 'API-E006'|'API-E007'; readonly message: string }
type SceneResult<T> = { readonly ok:true; readonly value:T; readonly diagnostics:readonly [] }
  | { readonly ok:false; readonly value:null; readonly diagnostics:readonly SceneDiagnostic[] };
interface LoadedScene { readonly heightMaps?:HeightMaps; readonly resolver?:ModuleResolver; readonly manifest:SceneManifest; readonly source:string; readonly fonts:FontResources }
parseSceneManifest(json: string): SceneResult<SceneManifest>;
loadSceneResource(manifest:SceneManifest, name:string, options?:SceneLoadOptions): Promise<SceneResult<Uint8Array>>;
loadScene(manifest:SceneManifest, options?:SceneLoadOptions): Promise<SceneResult<LoadedScene>>;
fetchSceneResource(absoluteURI:string): Promise<Uint8Array>;
```

## Semantics

All objects reject unknown fields. Version is mandatory. Source and resource URIs
are nonempty strings. Names are nonempty; arbitrary JSON keys (including
`__proto__`) are ordinary own entries. Optional title/description/alt accept strings.
Environment intensity is finite >=0, default1; rotation is finite radians, default0;
omitted values remain omitted in metadata. References must exist as own entries.
Preset names link by convention to DSL presets; compilation remains responsible
for actual preset existence/parameter validation. Only named MDG resources carry parameter defaults under SPEC-1140.

Public async operations revalidate/snapshot the manifest before awaiting anything.
Load options are snapshotted before the first await. Resource bytes are copied from loader output. Each source/resource has a16MiB
byte limit; empty bytes are allowed at loading level, subject to decoder validation.
Data URIs use case-insensitive `data:`, optional media type/parameters and optional
final `;base64`. Base64 must be canonical padded RFC4648 (empty allowed); percent
payloads decode `%HH` as bytes and unescaped ASCII literally (`+` stays plus).
Malformed escapes, non-ASCII raw payload and malformed base64 fail. Media type
is descriptive; resource kind selects decoding. Ordinary image resources stay opaque. SPEC-1400 defines scalar PNG decoding for heightmap resources.

External URIs use URL resolution, so baseURL identifies the manifest file,
not its directory. No base is needed for absolute URIs or data URIs. Relative
URIs without a base fail. Any non-data scheme is delegated to the explicit loader.
An unknown resource name is API-E006. Missing external loader is API-E007.
No caching or global state: each call loads independently. loadScene visits source
then fonts, meshes, height maps and MDG resources in own-key order, returning no partial scene on failure. UTF-8 source
uses fatal decoding. Images/thumbnails/environment bytes are only loaded explicitly.
Font failures are mapped to API-E007 with the resource name. Data and loader errors
are values; the explicit fetch adapter rejects on HTTP/network failures, which the
scene functions convert into diagnostics. Adapter has no side effects until called.

## IR Mapping

No IR or DSL change. Loaded source feeds view.compile; fonts feed createModeler.
Manifest preset/render metadata is consumed by host UI; no implicit selection.

## Errors and Edge Cases

API-E006: malformed JSON/schema/reference; API-E007: URI/loader/decode/size failure.
No dependency is loaded after schema failure. No retained accepted scene is mutated.
Host owns cancellation, caching, credentials, activation and GPU lifetime.

## Acceptance Criteria

Given external source/font and embedded thumbnail, when parsed, no loader runs.
Given a manifest URL, when prepared, relative source/font URIs resolve beside it
and the resulting fonts work with existing text generation.
Given data resources, when loaded, decoded bytes match base64/percent content.
Given a missing thumbnail reference or wrong kind, parsing returns API-E006.
Given failed source/font loading, preparation returns API-E007 and no partial value.

## Test Plan

All in `test/conformance/scene/manifest.test.ts`:

| Requirement | Test evidence |
| --- | --- |
| API-R025 | schema/version/unknown fields/snapshot/hostile keys |
| API-R026 | URI resolution, byte decoding, copy/limits/loader failures |
| API-R027 | source/font integration, lazy images, UTF8/font failures |
| API-R028 | thumbnail/environment reference kinds, metadata-only inspection |
| API-R029 | subpath packaging, explicit fetch adapter success/failure |

Implementation plan: failing tagged tests; parser/types; byte resolver/adapter;
source/font preparation; subpath packaging and usage example; full check and
independent conformance review.

## Parity Notes

New optional packaging layer; legacy remains untouched. Existing bare .mdg loading
and synchronous compilation are unchanged.

## Open Questions

Archives remain future work. SPEC-1140 covers named MDG modules.

## Changelog

- 2026-12-30 — Approved the additive SPEC-1400 resource kind under ADR-0009 after independent and self-review to distinguish numerical heights from lazy color images.

- 2026-12-26 — SPEC-1140 adds optional MDG resource loading, an optional resolver on LoadedScene and per-module parameter defaults.

- 2026-12-21 — Extend the scene contract for synchronized audio under SPEC-0960.

- 2026-12-21 — Clarified the additive shader contract in SPEC-0950.

- 2026-12-05 — SPEC0660 adds scene-level gallery title/description/tags/thumbnail
  metadata with existing image-resource references; API-R032 defines validation.

- 2026-12-05 — Clarified additive SPEC-0620 environment preparation helper while
  preserving base scene loading and metadata inspection semantics.

- 2026-12-05 — Drafted owner-requested initial manifest/resource delivery with
  unified data URIs, fonts and lazy preset thumbnails.

- 2026-12-05 — Approved under ADR-0009 after authoring checklist self-review and
  independent manifest_review. Resolved error-code collision, public subpath
  admission, unknown-name/missing-loader semantics and async option snapshots.
  Bounded optional API, deterministic preparation and requirement-to-test plan
  are explicit and testable.

- 2026-12-05 — Implemented and Verified after independent manifest_review
  conformance PASS, including strict kind-enum regression. Nine focused tests pass.
  Full npm run check exits0 (/tmp/scene-final-check.log):1113 tests pass,20
  existing optional skips;250 passing files/seven skipped. Typecheck, lint, spec
  lint, traceability, ESM/UMD/declarations pass; built ./scene entry imports and
  prepares embedded source in Node. All five new requirements covered. No GPU
  verification required for this resource-only layer.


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
