---
id: SPEC-0025
title: Parameters, Presets, and Modules
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0025 — Parameters, Presets, and Modules

## Summary

Replaces the text preprocessor with semantic features: typed parameter
declarations, typed presets, and a resolver-backed module system. Parameter
values are bound as data; source text is never rewritten.

## Motivation

The legacy preprocessor is a mini-C++ preprocessor mixing metadata, conditional
compilation, and text substitution. ADR-0008 selects semantic parameters and
modules instead, preserving spans, determinism, and tooling. This spec owns that
replacement; `spec/0020-preprocessor.md` is `Superseded`.

## Goals and Non-goals

**Goals**

- Typed parameter declarations (`int`, `float`, `bool`, `enum`) with defaults,
  ranges, and enum items.
- Presets as validated parameter-value sets.
- Deterministic, resolver-backed module imports with cycle detection and source
  spans.
- Parameter values bound as typed data, never by textual substitution.
- Metadata suitable for the editor's parameter/preset controls.

**Non-goals**

- Textual `$param` substitution, `@define`, `@ifdef`, or `@macro`/`@expand`.
- General compile-time conditionals in v1 (use boolean parameters and runtime
  rule/selector logic).
- Inline shader declarations (host override remains; see `0060`).
- Legacy `.mdg` corpus compatibility; an optional compatibility CLI may be built
  separately later.
- Network/filesystem access inside the core (the resolver is injected).

## Terminology

| Term | Meaning |
| --- | --- |
| Parameter | A typed, named value declared by a program. |
| Preset | A named set of parameter assignments. |
| Binding | Applying typed values to a lowered program for evaluation. |
| Resolver | Injected function mapping a module spec to source text. |
| Module | A source unit resolved through the resolver. |

## Requirements

- **PARAM-R001** (MUST) Parameter declarations MUST support `int`, `float`,
  `bool`, and `enum`. Numeric declarations MAY specify a min/max range; enum
  declarations MUST list items; defaults MUST match the declared type.
- **PARAM-R002** (MUST) Presets MUST be named sets of parameter assignments;
  each assignment MUST target a declared parameter and validate against its
  declaration.
- **PARAM-R003** (MUST) Parameter values MUST be bound as typed data during
  lowering/evaluation. Binding MUST NOT rewrite source text.
- **PARAM-R004** (MUST) Missing values MUST use declared defaults; unknown
  parameters, type mismatches, and out-of-range values MUST produce coded
  `PARAM-E###` diagnostics.
- **PARAM-R005** (MUST) Parameter and preset metadata MUST be exposed through
  the public API (`getParams`/`getPresets`) for editor controls.
- **MOD-R001** (MUST) Modules MUST be resolved through an injected resolver; the
  core MUST NOT read the filesystem or network directly.
- **MOD-R002** (MUST) Import cycles MUST be detected and reported with
  `MOD-E###` diagnostics.
- **MOD-R003** (MUST) Each resolved module MUST have a source identity, and
  spans MUST reference the correct source in the `sources` table.
- **MOD-R004** (MUST) Module resolution and definition ordering MUST be
  deterministic for identical input sources and resolver behavior.

## Grammar and Interface

Provisional v1 syntax (the final spelling is an open question; adopting it
requires amending `spec/0010-language-grammar.md`):

```ebnf
program      = { import | param | preset | rule | selector | directive | isosurface } ;
import       = "import" , string ;
param        = "param" , param_type , ident , "=" , literal , [ range ] , [ enum_items ] ;
param_type   = "int" | "float" | "bool" | "enum" ;
range        = "[" , number , "," , number , "]" ;
enum_items   = "{" , ident , { "," , ident } , "}" ;
preset       = "preset" , ident , "{" , { ident , "=" , literal } , "}" ;
literal      = number | "true" | "false" | ident ;
```

```ts
export interface ParamDef {
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum';
  readonly defaultValue: number | boolean | string;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
  readonly source?: SourceRef;
}

export interface PresetDef {
  readonly name: string;
  readonly values: Readonly<Record<string, number | boolean | string>>;
  readonly source?: SourceRef;
}

export interface ModuleResolver {
  resolve(spec: string): string | undefined;
}
```

`import` names are opaque to the core and interpreted only by the resolver.

## Semantics

- Parameters are declarations, not text substitutions. The same source with
  different bound values produces different lowered/evaluated output without
  rewriting the source.
- Defaults apply when a value is not supplied. Validation occurs before
  lowering/evaluation.
- Presets are metadata; selecting one supplies parameter values.
- Modules resolve through the injected resolver. The core detects cycles,
  assigns source identities, and flattens definitions while preserving
  `SourceRef`s.
- Boolean parameters plus rule/selector logic replace `@ifdef`. There is no
  general compile-time conditional in v1.
- `@`-prefixed directives remain rejected (`LANG-E006`) until/unless
  `spec/0010` explicitly adds a declaration syntax.
- Shader source is host-provided (built-in defaults or override); inline shader
  declarations are out of scope here.

## IR Mapping

- `ParamDef`/`PresetDef` are front-end metadata exposed through the public API;
  they are not IR semantics.
- Bound values populate `SceneDef.paramValues` (`spec/0030`).
- Each module adds a `SourceTableEntry`; definition nodes carry `SourceRef`s into
  the correct source.
- Imported rules/selectors/isosurfaces are flattened into `SceneDef` with their
  original spans.

## Errors and Edge Cases

- Invalid parameter declaration → `PARAM-E001`.
- Invalid default, type mismatch, or out-of-range value → `PARAM-E002`.
- Unknown parameter or missing required value → `PARAM-E003`.
- Invalid preset (unknown parameter, type mismatch, duplicate assignment) →
  `PARAM-E004`.
- Unresolved module (including no resolver) → `MOD-E001`.
- Import cycle → `MOD-E002`.
- Duplicate module/source identity → `MOD-E003`.
- `@` directives → `LANG-E006` (unchanged).

## Acceptance Criteria

```gherkin
Given a program declaring int, float, bool, and enum parameters
When parameter metadata is read
Then typed declarations with defaults and constraints are returned

Given a parameter with a min/max range
When an out-of-range value is bound
Then a PARAM-E002 diagnostic is returned

Given a preset assigning valid values
When the preset is selected
Then the bound values match the preset

Given an import resolved by the injected resolver
When the program is lowered
Then definitions carry source refs into the imported source

Given an import cycle
When modules are resolved
Then a MOD-E002 diagnostic is returned

Given identical sources and resolver behavior
When resolution runs twice
Then definition order and metadata are identical
```

## Test Plan

| Requirement | Test |
| --- | --- |
| PARAM-R001 | `test/conformance/params/declarations.test.ts` — `[PARAM-R001] ...` |
| PARAM-R002 | `test/conformance/params/presets.test.ts` — `[PARAM-R002] ...` |
| PARAM-R003 | `test/conformance/params/binding.test.ts` — `[PARAM-R003] ...` |
| PARAM-R004 | `test/conformance/params/validation.test.ts` — `[PARAM-R004] ...` |
| PARAM-R005 | `test/conformance/params/api.test.ts` — `[PARAM-R005] ...` |
| MOD-R001 | `test/conformance/modules/resolver.test.ts` — `[MOD-R001] ...` |
| MOD-R002 | `test/conformance/modules/cycles.test.ts` — `[MOD-R002] ...` |
| MOD-R003 | `test/conformance/modules/sources.test.ts` — `[MOD-R003] ...` |
| MOD-R004 | `test/conformance/modules/determinism.test.ts` — `[MOD-R004] ...` |

## Parity Notes

This intentionally replaces the legacy textual model. `$param` substitution,
`@define`, `@ifdef`, `@macro`, and `@expand` are **not** supported. Parameter and
preset semantics change from text substitution to typed binding. `@` directives
remain rejected. If legacy `.mdg` content becomes important, a separate
compatibility preprocessor/CLI may desugar it into this semantic form
(ADR-0008); it must not enter the core.

## Open Questions

- Final syntax: `param`/`preset` keywords versus reusing `@param`/`@preset`
  spelling as typed declarations.
- Whether presets may also be supplied through sidecar manifests.
- Module namespace/visibility semantics and duplicate-definition rules.
- Whether a narrow compile-time conditional is ever needed.
- Whether inline shader declarations belong in `0060` or a separate spec.
- How bound parameters flow through the public API (`compile` options versus
  `setParams`).

## Changelog

- 2026-11-15 — Created; replaces the text preprocessor per ADR-0008.
