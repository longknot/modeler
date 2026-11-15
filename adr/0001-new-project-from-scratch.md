# 0001 — Rebuild from scratch as a TypeScript library

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0000-conventions.md`

## Context

The legacy implementation is Pascal compiled to JavaScript via pas2js. The
working tree is largely untracked, the build is non-reproducible, the app server
serves only one file, and the rendering stack targets WebGL1-era APIs. The
feature surface (DSL, evaluator, isosurfaces, marching cubes, animation, export)
is substantial and worth preserving, but the technology basis is outdated.

## Decision

Create a clean implementation in `modeler-v2/` using TypeScript, Vite (library
build), Vitest, Biome, and GitHub Actions, targeting WebGL2. Keep `modeler/`
read-only as a behavioral reference and parity fixture source. Adopt a
specification-driven process (`spec/`, requirement IDs, traceability) as the
source of truth.

## Alternatives considered

- **Port Pascal to TypeScript line-by-line.** Fastest parity, but carries legacy
  architecture, weak typing, and dead abstractions into the new code. Rejected.
- **Wrapper around three.js.** Fast visuals, but loses control over the custom
  bone/shader pipeline and DSL semantics. Rejected for v1.
- **Patch the legacy JS bundle.** Non-reproducible and unmaintainable. Rejected.

## Consequences

**Positive**

- Modern tooling, deterministic builds, typed public API, testability.
- Clear separation of language, evaluator, geometry, and renderer.
- Legacy retained for parity without being a maintenance burden.

**Negative**

- Significant upfront investment before feature parity.
- Two codebases coexist during migration.
- Requires new tooling discipline (specs, traceability) to stay honest.

## Follow-ups

- Establish the spec system and CI (this scaffold).
- Draft `spec/0010-language-grammar.md` as the first real milestone.
- Build a Playwright parity harness in phase 2.
