---
id: SPEC-0100
title: Public API
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0100 — Public API

## Summary

Defines the library's public surface: version export, the `createModeler` factory
and lifecycle, parameter/preset access, and export methods.

## Motivation

Legacy exposes `window.Modeler.createView(element)` plus a `View` object. We keep
the capability while making the API typed, ESM-first, and host-agnostic.

## Goals and Non-goals

**Goals**

- A small, typed, stable public API.
- Explicit lifecycle and disposal.
- Parameters/presets and export accessible without the demo GUI.

**Non-goals**

- The editor/demo application UI (separate package, later).
- Framework bindings (React/Vue) in v1.

## Terminology

| Term | Meaning |
| --- | --- |
| Modeler | Root factory object. |
| View | A mounted instance bound to a canvas/element. |

## Requirements

- **API-R001** (MUST) The package MUST export a `VERSION` string.
- **API-R002** (MUST) `createModeler(options)` MUST return a `ModelerView` bound to
  a host element/canvas with an explicit `dispose()`.
- **API-R003** (MUST) The API MUST expose `getParams()`, `getPresets()`, and
  `setParams(params)` with typed metadata.
- **API-R004** (MUST) The API MUST expose `play()`, `pause()`, `seek(t)`,
  `onProgress(cb)`, `exportSTL()`, and `exportPNG(w, h)`.
- **API-R005** (MUST) Calling methods after `dispose()` MUST throw a typed error,
  not corrupt state.
- **API-R006** (SHOULD) The API SHOULD be ESM-first with declaration files and no
  CommonJS-only entry points.
- **API-R007** (MUST) In v1, `getParams()` and `getPresets()` MUST return empty
  metadata and `setParams()` MUST accept and store a params map; parameter and
  preset metadata is deferred with `PRE` (ADR-0005).
- **API-R008** (MUST) `compile(source)` MUST be synchronous and MUST return a
  `CompileResult` with diagnostics; it MUST NOT throw for malformed user source.
- **API-R009** (MUST) `createModeler` MUST be synchronous; lifecycle/usage misuse
  MUST throw a typed `ModelerError` with an `API-E###` code, and `dispose()` MUST
  be idempotent.
- **API-R010** (MUST) Importing the library MUST have no DOM/WebGL side effects;
  DOM/WebGL access MUST occur only when a view is created or a backend is
  injected.
- **API-R011** (MUST) The editor MUST NOT be part of the library package; any
  editor MUST be a separate wrapper application/package consuming the public API
  (ADR-0007).

## Grammar and Interface

```ts
export const VERSION: string;

export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export interface ModelerOptions {
  readonly element: HTMLElement;
  readonly source?: string;
  readonly params?: Record<string, unknown>;
  readonly shaders?: ShaderSources;
}

export interface Diagnostic {
  readonly code: string;
  readonly message: string;
}

export type CompileResult =
  | { readonly ok: true; readonly diagnostics: [] }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };

export class ModelerError extends Error {
  readonly code: string; // e.g. "API-E001"
}

export interface ModelerView {
  compile(source: string): CompileResult;
  play(): void;
  pause(): void;
  seek(t: number): void;
  onProgress(cb: (current: number, total: number) => void): () => void;
  getParams(): ParamMetadata[];
  getPresets(): Record<string, Record<string, unknown>>;
  setParams(params: Record<string, unknown>): void;
  exportSTL(): Uint8Array;
  exportPNG(width: number, height: number): Promise<Blob>;
  dispose(): void;
}

export function createModeler(options: ModelerOptions): ModelerView;
```

## Semantics

- `createModeler` and `compile` are synchronous.
- `compile` reports malformed user source as diagnostics; it does not throw.
- Lifecycle/usage misuse throws `ModelerError` (`API-E###`); `dispose()` is
  idempotent and post-dispose calls throw `API-E001`.
- `getParams()`/`getPresets()` return empty metadata in v1; `setParams()` stores
  the provided map (API-R007).
- Playback methods (`play`, `pause`, `seek`, `onProgress`) are deferred with
  `ANIM` (`spec/0070-animation.md`). They exist per API-R004 but report
  unavailability (`API-E003`) or no-op until ANIM lands (ADR-0005).
- Importing the package has no DOM/WebGL side effects; access happens only on view
  creation or backend injection.
- Packaging: one package with root, `./language` (pure, worker/SSR-safe), and
  `./render` (browser/GL) subpaths (ADR-0007).
- The editor is not part of the library; it is a separate wrapper application
  consuming this API (API-R011).

## IR Mapping

Feeds `.mdg` source through `PRE`/`LANG` into the IR; exposes `EVAL`/`RND`/`EXP`
capabilities. Its types mirror the area interfaces.

## Errors and Edge Cases

- Missing host element → `API-E002`.
- Invalid source → returned as `CompileResult` diagnostics (not thrown).
- Post-dispose use → `API-E001`.
- Deferred feature called in v1 (e.g. playback) → `API-E003` or documented no-op.
- Export before first compile → documented empty/error behavior.

## Acceptance Criteria

```gherkin
Given a valid host element
When createModeler is called and then disposed
Then dispose is idempotent and further calls throw API-E001

Given a scene with no preprocessor metadata
When getParams is called
Then an empty typed metadata list is returned

Given a params map
When setParams is called
Then the map is stored for subsequent evaluation

Given malformed source
When compile is called
Then it returns ok=false with diagnostics and does not throw

Given no DOM at import time
When the package is imported in Node
Then no DOM/WebGL access occurs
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

## Parity Notes

Legacy `View` methods are the reference; the new API adds `dispose()` and typed
metadata, which are intentional improvements.

## Open Questions

- Exact v1 behavior of playback methods while `ANIM` is deferred (`API-E003`
  versus no-op).
- Editor stack choice (deferred; candidate CodeMirror 6 + Lezer).
- Whether to expose subpath exports in the first published version.

## Changelog

- 2026-11-15 — Encoded ADR-0007: synchronous `compile` with diagnostics, hybrid
  typed-error model, import safety, subpath packaging, and editor separation.
- 2026-11-15 — Encoded ADR-0005: empty param/preset metadata in v1, playback
  deferred with `ANIM`.
- 2026-11-15 — Created.
