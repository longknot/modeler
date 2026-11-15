# 0007 — Public API semantics, packaging, targets, and editor separation

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0100-public-api.md`
- **Related ADRs:** `0002-authoring-strategy.md`,
  `0005-ir-shape-versioning-and-v1-engine-scope.md`

## Context

The legacy API is `window.Modeler.createView(element)` returning a `View` with
playback, params, and export methods. In v1, parameter metadata and animation are
deferred (ADR-0005). The library must be embeddable, safe to import, and must not
bundle the editor. The editor is a separate consumer, not part of the engine.

## Decision

1. **Synchronous construction.** `createModeler(options)` is synchronous and
   returns a `ModelerView`.
2. **Compilation returns diagnostics.** `compile(source)` is synchronous and
   returns `CompileResult { ok, diagnostics }`; malformed user source is reported
   as diagnostics, not thrown.
3. **Hybrid error model.** Lifecycle/usage misuse (missing host, post-dispose
   calls, invalid state) throws a typed `ModelerError` carrying an `API-E###`
   code. User-source errors are returned as diagnostics.
4. **Idempotent disposal.** `dispose()` is idempotent; post-dispose use throws
   `API-E001`.
5. **Playback is deferred.** `play`/`pause`/`seek`/`onProgress` exist per
   API-R004 but report unavailability or no-op in v1 until `ANIM` lands.
6. **Packaging.** One npm package with subpath exports: the root (`.`) for the
   full API, `./language` for the pure front-end (worker/SSR-safe), and
   `./render` for the WebGL2 backend. ESM + `.d.ts` are primary; a UMD bundle is
   kept as a secondary artifact for script-tag embedding.
7. **Targets and import safety.** Browser-first, but importing the package must
   have no DOM/WebGL side effects. DOM/WebGL access happens only when a view is
   created or a backend is injected, so the pure modules run in Node/workers.
8. **Editor separation.** The editor is **not part of the library**. It may be a
   separate wrapper application/package that consumes the public API; no editor
   code lives in `src/`. The editor stack (candidate: CodeMirror 6 + Lezer) is
   deferred (ADR-0004).
9. **No framework bindings** (React/Vue/etc.) in v1.

## Alternatives considered

- **Async `createModeler`:** complicates every consumer for no v1 benefit.
  Rejected.
- **Throw everywhere or `Result` everywhere:** worse ergonomics for either user
  source or programming errors. Rejected in favour of the hybrid model.
- **Monorepo now:** more overhead than needed for a single library package.
  Deferred.
- **Editor bundled in the library:** bloats the package and couples the engine to
  UI choices. Rejected.
- **ESM-only:** would drop existing script-tag embedding. Kept UMD as secondary.
- **Framework bindings in v1:** premature.

## Consequences

**Positive**

- Clear distinction between user errors (diagnostics) and programmer errors
  (typed exceptions).
- Import-safe pure modules; the editor can evolve independently.
- Small default package with explicit subpaths.

**Negative**

- Subpath exports and dual ESM/UMD outputs add build configuration.
- Playback methods exist but are inert in v1, which must be documented.
- The editor will live in a separate repository or app workspace.

## Follow-ups

- Add the `CompileResult`/`ModelerError` types to `spec/0100`.
- Define the editor wrapper app once the renderer milestone lands.
- Revisit subpath export boundaries if the package grows.
