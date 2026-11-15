---
id: SPEC-0020
title: Preprocessor
status: Superseded
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0020 — Preprocessor

## Summary

**Status: `Superseded` (ADR-0008).** The text preprocessor is not being ported.
Parameters, presets, and modules are replaced by semantic features specified in
`spec/0025-parameters-and-modules.md`. This spec is retained for historical
context only; `@` directives remain rejected (`LANG-E006`).

When implemented, it defines directive handling: conditionals, parameters,
presets, imports, macros, and inline shader blocks, producing expanded source
plus metadata for the GUI and renderer.

## Motivation

The legacy preprocessor (`../modeler/src/Preprocessor.pas`) mixes expansion,
parameter collection, and shader capture. We separate pure expansion from
metadata so both are testable. Sequencing it after the core avoids designing
macro semantics before the language is proven.

## Goals and Non-goals

**Goals**

- A pure `source + params -> source + metadata` transform.
- Deterministic, cycle-safe imports through an injected resolver.
- Stable parameter/preset metadata consumed by the public API.

**Non-goals**

- Implementing any directive in v1 (deferred; ADR-0003).
- Evaluating rules or rendering.
- A general-purpose macro language beyond what the spec permits.

## Terminology

| Term | Meaning |
| --- | --- |
| Directive | A line beginning with `@`, e.g. `@param`. |
| Metadata | `params`, `presets`, and shader blocks. |
| Resolver | Injected function mapping a module spec to source text. |

## Requirements

- **PRE-R001** (MUST) `@ifdef`, `@ifndef`, `@else`, `@endif` MUST nest correctly
  and remove inactive regions before parsing.
- **PRE-R002** (MUST) `@param` and `@preset` MUST populate typed metadata
  (`int`, `float`, `bool`, `enum`) with min/max/defaults.
- **PRE-R003** (MUST) `@import` MUST resolve through an injected resolver and
  MUST detect import cycles with a coded error.
- **PRE-R004** (SHOULD) `@macro`/`@expand` SHOULD be supported or explicitly
  dropped, with the decision recorded in Parity Notes.
- **PRE-R005** (MUST) `@fragmentshader`/`@vertexshader`/`@endshader` MUST capture
  shader source separately from the expanded program text.
- **PRE-R006** (MUST) Preprocessing the same input and params MUST yield
  byte-identical output and metadata.

## Grammar and Interface

```ts
export interface PreprocessInput {
  source: string;
  params?: Record<string, string | number | boolean>;
  resolve?: (spec: string) => string | undefined;
}
export interface PreprocessResult {
  code: string;
  params: ParamMetadata[];
  presets: Record<string, Record<string, string | number>>;
  shaders: ShaderBlock[];
}
export function preprocess(input: PreprocessInput): PreprocessResult;
```

## Semantics

- Conditions are evaluated against `@param`/`@define` names and provided params.
- Parameter defaults apply when a param is absent.
- Metadata order follows source order.

## IR Mapping

Metadata flows to the public API (`spec/0100-public-api.md`) and shader blocks to
the renderer (`spec/0060-renderer-webgl2.md`); expanded `code` flows to `LANG`.

## Errors and Edge Cases

- Unclosed conditional → `PRE-E001` with the opening location.
- Unknown condition name → `PRE-E002`.
- Import cycle → `PRE-E003` listing the cycle.
- Invalid param declaration → `PRE-E004`.

## Acceptance Criteria

```gherkin
Given nested @ifdef blocks with a false outer condition
When preprocess runs
Then the inner region is omitted and no directive text remains

Given an import cycle a -> b -> a
When preprocess runs
Then it returns PRE-E003 naming the cycle
```

## Test Plan

| Requirement | Test |
| --- | --- |
| PRE-R001 | `test/conformance/preprocessor/conditionals.test.ts` — `[PRE-R001] ...` |
| PRE-R002 | `test/conformance/preprocessor/params.test.ts` — `[PRE-R002] ...` |
| PRE-R003 | `test/conformance/preprocessor/imports.test.ts` — `[PRE-R003] ...` |
| PRE-R004 | `test/conformance/preprocessor/macros.test.ts` — `[PRE-R004] ...` |
| PRE-R005 | `test/conformance/preprocessor/shaders.test.ts` — `[PRE-R005] ...` |
| PRE-R006 | `test/conformance/preprocessor/determinism.test.ts` — `[PRE-R006] ...` |

## Parity Notes

This area is deferred (ADR-0003). When revived, `@macro`/`@expand` may be
simplified or dropped in favor of real module imports; any difference from
legacy is recorded here. Legacy preprocessor behavior is not a compatibility
target by default.

## Open Questions

- Should `@import` support URLs directly, or only via the resolver?
- Precedence between `@define` and `@param` when names collide.

## Changelog

- 2026-11-15 — Superseded by ADR-0008 and `spec/0025-parameters-and-modules.md`;
  not implemented.
- 2026-11-15 — Set to `Deferred`; postponed until after core milestones
  (ADR-0003).
- 2026-11-15 — Created.
