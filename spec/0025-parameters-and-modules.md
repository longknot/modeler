---
id: SPEC-0025
title: Parameters, Presets, and Modules
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-30
---

# SPEC-0025 — Parameters, Presets, and Modules

## Summary

SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

SPEC-1140 adds optional resolver-provided parameter defaults. Validate each map against its declaring module and apply it before explicit overrides.

SPEC-1070 — Bind lens operands and the single-frame camera exception to live parameters.

[SPEC-1060](1060-live-pose-parameters.md) — Extend numeric declarations with bounded live pose operands.

[SPEC-1030](1030-track-resampling.md) — Bind the interval count of resample as a numeric argument.

[SPEC-1010](1010-bezier-profiles.md) — Allow numeric parameter references in BEZIERTO coordinates and segment counts.

Replaces the text preprocessor with semantic features: typed parameter
declarations, typed presets, typed parameter references, and a resolver-backed
module system. Parameter values are bound as data during lowering; source text is
never rewritten.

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
- Typed parameter references in numeric value positions, resolved during
  lowering (never by textual substitution).
- Deterministic, resolver-backed module imports with cycle detection and source
  spans.
- Parameter values bound as typed data, never by textual substitution.
- Metadata suitable for the editor's parameter/preset controls.

**Non-goals**

- Textual `$param` substitution, `@define`, `@ifdef`, or `@macro`/`@expand`.
- General compile-time conditionals in v1 (use boolean parameters and runtime
  rule/selector logic).
- Parameter references in expression bodies or isosurface axis ranges in v1.
- Inline shader declarations (host override remains; see `0060`).
- Legacy `.mdg` corpus compatibility; an optional compatibility CLI may be built
  separately later.
- Network/filesystem access inside the core (the resolver is injected).

## Terminology

| Term | Meaning |
| --- | --- |
| Parameter | A typed, named value declared by a program. |
| Parameter reference | `$name` in a numeric value position; resolved to the bound value during lowering. |
| Preset | A named set of parameter assignments. |
| Binding | Applying typed values to a lowered program for evaluation. |
| Resolver | Injected function mapping a module spec to source text. |
| Module | A source unit resolved through the resolver. |
| Module spec | The opaque string in `import "spec"`; also the module identity. |

## Requirements

- **PARAM-R001** (MUST) Parameter declarations MUST support `int`, `float`,
  `bool`, and `enum`. Numeric declarations MAY specify a min/max range; enum
  declarations MUST list items; defaults MUST match the declared type.
- **PARAM-R002** (MUST) Presets MUST be named sets of parameter assignments;
  each assignment MUST target a declared parameter and validate against its
  declaration.
- **PARAM-R003** (MUST) Parameter values MUST be bound as typed data during
  lowering and MUST populate `SceneDef.paramValues`. Binding MUST NOT rewrite
  source text.
- **PARAM-R004** (MUST) Missing values MUST use declared defaults; unknown
  parameters, type mismatches, and out-of-range values MUST produce coded
  `PARAM-E###` diagnostics.
- **PARAM-R005** (MUST) Parameter and preset metadata MUST be exposed through
  the public API (`getParams`/`getPresets`) for editor controls.
- **PARAM-R006** (MUST) A parameter reference `$name` in a numeric value position
  (including BEZIERTO arguments, rule weights, transforms and numeric directives) MUST resolve to the
  bound numeric value during lowering. An undeclared reference MUST produce
  `PARAM-E003`; a non-numeric parameter in a numeric position MUST produce
  `PARAM-E002`.
- **MOD-R001** (MUST) Modules MUST be resolved through an injected resolver; the
  core MUST NOT read the filesystem or network directly.
- **MOD-R002** (MUST) Import cycles MUST be detected and reported with
  `MOD-E###` diagnostics.
- **MOD-R003** (MUST) Each resolved module MUST have a source identity, and
  spans MUST reference the correct source in the `sources` table.
- **MOD-R004** (MUST) Module resolution and definition ordering MUST be
  deterministic for identical input sources and resolver behavior.

## Grammar and Interface

SPEC-1060 adds live-only quaternion declarations with implicit identity,
no literal or bounds, qualified module binding and typed host overrides.
Scalar preset syntax is unchanged.

SPEC-0970 adds a global namespace of material declarations across expanded modules. Material property parameters use the same numeric bindings.

SPEC-0890. A connect radius accepts a numeric parameter reference and is checked after binding.

Final v1 syntax (this grammar is mirrored in `spec/0010-language-grammar.md`):

```ebnf
program      = { top_level } ;
top_level    = import | param | preset | rule | selector | directive | isosurface ;
import       = "import" , string , [ "as" , alias ] , newline ;
alias = ( letter | "_" ) , { letter | digit | "_" } ;
param        = "param" , [ "live" ] , param_type , ident , "=" , literal ,
               [ "[" , signed , "," , signed , "]" ] ,
               [ "{" , ident , { "," , ident } , "}" ] , newline ;
param_type   = "int" | "float" | "bool" | "enum" ;
preset       = "preset" , ident , "{" ,
               [ assignment , { "," , assignment } , [ "," ] ] , "}" ;
assignment   = ident , "=" , literal ;
literal      = signed | "true" | "false" | ident ;
signed       = [ "+" | "-" ] , number ;
param_ref    = "$" , ident ;
```

A `$` is punctuation; `$name` is therefore the two tokens `$` and `name`.
Parameter references are unsigned: a sign in front of `$name` is `LANG-E014`.
References are accepted only where a numeric value is accepted in a rule weight,
a transform value, a numeric directive value, BEZIERTO arguments or another
position explicitly enabled by an extension specification. They are not
accepted in expression bodies (`EXPR-E001`), isosurface axis ranges
(`LANG-E013`), array indices, or identifier slots. A `$name` in a non-numeric
directive slot is `LANG-E013`; a resolved value that violates the directive's
integer or positivity constraint is also `LANG-E013`.

`import` and `param` are line-terminated: the import spec, or the parameter type,
name, default, and optional range/items, MUST all appear on the same line as the
keyword; a newline before the declaration is complete is `LANG-E014`, as are
tokens after the declaration on that line, except that strings remain
`LANG-E009` (`spec/0010`) and directives remain `LANG-E006`. An optional range or
item list is part of the declaration only when it starts on the same line; a
`[`/`{` on a following line begins a new top-level construct and is reported as
`LANG-E009` (unexpected token). `preset` is brace-delimited and does not require
a line terminator. Assignment separators are commas; one trailing comma before
`}` is allowed.

```ts
export type ParamValue = number | boolean | string | Quat;

export interface ParamDef {
  readonly live?: true;
  readonly name: string;
  readonly type: 'int' | 'float' | 'bool' | 'enum' | 'quaternion';
  readonly defaultValue: ParamValue;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
  readonly source?: SourceRef;
}

export interface PresetDef {
  readonly name: string;
  readonly values: Readonly<Record<string, ParamValue>>;
  readonly source?: SourceRef;
}

export interface ModuleResolver {
  resolve(spec: string): string | undefined;
  resolveParams?(spec: string): Readonly<Record<string, ParamValue>> | undefined;
}

export interface LowerOptions {
  readonly uri?: string | null;
  readonly hash?: string | null;
  readonly params?: Readonly<Record<string, ParamValue>>;
  readonly resolver?: ModuleResolver;
}
```

`import` names are opaque to the core and interpreted only by the resolver. They
are globally unique identifiers; relative spec resolution is not supported in
v1. A resolver that throws or returns a non-string value is treated as
`MOD-E001`. The resolver is supplied through `LowerOptions.resolver`
(`lowerProgram`) and `ModelerOptions.resolver` (public API; `spec/0100`,
`API-R017`). `LowerResult` and diagnostic shapes are owned by `spec/0035`
(`IR-R020`/`IR-R021`).

## Semantics

### Parameters and binding

- After SPEC-1150 qualification, declarations form one flat namespace across the main source and all imported
  modules. A duplicate parameter name is `PARAM-E001`.
- A numeric declaration (`int`/`float`) has a numeric default and an optional
  inclusive `[min, max]` range. `int` defaults and bounds are integers; `float`
  defaults and bounds are finite numbers. `min` greater than `max` is
  `PARAM-E001`; a default outside the range is `PARAM-E001`.
- A `bool` declaration has a `true`/`false` default and no range or items.
- An `enum` declaration has an identifier default and a non-empty, duplicate-free
  item list; the default MUST be one of the items. An absent or empty item list,
  a duplicate item, or a default not in the list is `PARAM-E001`. A range on a
  `bool`/`enum`, or items on an `int`/`float`, is `PARAM-E001`.
- Parameter declarations are validated before any binding.
- Binding starts from the declared defaults in declaration order and applies the
  supplied value map. Supplying a key with no declaration is `PARAM-E003`.
  Values are typed: `int` requires a finite integer, `float` a finite number,
  `bool` a boolean, and `enum` one of the declared item strings; a mismatch is
  `PARAM-E002`, and a numeric value outside the declared range is `PARAM-E002`.
- `SceneDef.paramValues` contains the fully bound map (defaults plus supplied
  values) for reproducibility. Parameter metadata itself is front-end data and
  is not stored in the IR.
- A parameter reference resolves against the fully bound map during lowering.
  The source text is never rewritten. A `$name` that is not declared is
  `PARAM-E003`; a `bool`/`enum` reference in a numeric position is `PARAM-E002`.

### Presets

- Qualified presets form one flat namespace across all sources; a duplicate preset name is
  `PARAM-E004`.
- Each assignment targets a declared parameter and is validated with the same
  rules as bound values. Unknown parameters, type mismatches, out-of-range
  values, and duplicate assignments are `PARAM-E004`.
- Presets are metadata. Selecting a preset means passing its `values` to
  `setParams` (public API) or the lowerer's `params` option; there is no separate
  selection API in v1.
- Sidecar preset manifests are out of scope in v1.

### Modules

- `import "spec"` is a top-level declaration. The core calls
  `resolver.resolve(spec)`; a missing resolver, an `undefined` result, a
  non-string result, or a resolver that throws is `MOD-E001`.
- Module identity is the spec string, which is globally unique and opaque;
  relative spec resolution is not supported. The main source has no module
  identity, so importing a spec is always a distinct module even when its source
  text equals the main source.
- While a spec is being resolved, importing it again is a cycle (`MOD-E002`),
  including self-import. Importing a spec that has already completed resolution
  elsewhere in the graph is a duplicate identity (`MOD-E003`). Diamonds are not
  deduplicated because each spec may contribute at most one source entry and one
  set of definitions; this keeps source ids and definition order unambiguous.
- Resolved modules are flattened at the import position in depth-first source
  order. Imported rules, selectors, isosurfaces, parameters, presets, and
  directives participate exactly as if written at that position; rule names may
  duplicate (rule groups, `LANG-R016`).
- Qualified selector names share one flat namespace; a duplicate across modules is
  `LANG-E011`. Isosurface names may duplicate (last declaration wins, as within
  one source).
- The main source is source id `0` with the `lowerProgram` `uri`/`hash`.
  Imported modules receive ids `1..n` in pre-order resolution order (a module's
  id is assigned when its import is expanded, before its own imports), with
  `uri` equal to their spec and `hash: null`. Definitions keep `SourceRef`s into
  their own source. Imported-module parse failures retain their `LANG-E###`
  codes and carry the imported `sourceId`.
- Each module source is parsed independently. A cross-module isosurface name is
  therefore not recognized as an isosurface invocation unless it was declared
  earlier in the same module; it is parsed as a rule reference and resolves by
  name at evaluation (`LANG-R009`). Authors SHOULD declare isosurfaces before
  use within the module that invokes them. Likewise, parse-time state such as
  the `angle` mode is module-local: a directive in one module does not change
  how rotation literals in another module are parsed, even though the module's
  definitions are flattened at the import position.

### Other semantics

- Boolean parameters plus rule/selector logic replace `@ifdef`. There is no
  general compile-time conditional in v1.
- `@`-prefixed directives remain rejected (`LANG-E006`).
- Shader source is host-provided (built-in defaults or override); inline shader
  declarations are out of scope here.

## IR Mapping

- `ParamDef`/`PresetDef` are front-end metadata returned alongside the lowered
  `Document`; they are not IR semantics.
- Bound values populate `SceneDef.paramValues` (`spec/0030`, `IR-R009`).
- Each module adds a `SourceTableEntry`; definition nodes carry `SourceRef`s into
  the correct source (`IR-R007`).
- Imported rules/selectors/isosurfaces are flattened into `SceneDef` with their
  original spans and source ids.
- Lowering binds numeric operands or quaternion tuples. SPEC-1060 retains
  live binding metadata alongside initial values.

## Errors and Edge Cases

- Invalid parameter declaration (duplicate name, illegal range/items, invalid
  default, absent/empty/duplicate enum item list) → `PARAM-E001`.
- Bound value or numeric-reference type mismatch, or out-of-range value →
  `PARAM-E002`.
- Unknown parameter in a value map or an undeclared `$name` reference →
  `PARAM-E003`.
- Invalid preset (duplicate preset name, unknown parameter, type mismatch,
  out-of-range value, duplicate assignment) → `PARAM-E004`.
- Unresolved module (no resolver, `undefined`, non-string, or a throwing
  resolver) → `MOD-E001`.
- Import cycle, including self-import → `MOD-E002`.
- Duplicate module identity (re-import after completed resolution) → `MOD-E003`.
- Malformed parameter/preset/import syntax → `LANG-E013` (value/arity) or
  `LANG-E014` (missing token/trailing token). A `$name` in a non-numeric
  directive slot, or a resolved value violating a directive's integer/positive
  constraint, → `LANG-E013`. A `$name` in an expression body → `EXPR-E001`.
- Imported-module parse failures retain their `LANG-E###` code and the imported
  `sourceId`.
- `@` directives → `LANG-E006` (unchanged).

## Acceptance Criteria

```gherkin
Given `param int count = 2 [1, 8]` and `param enum color = red { red, blue }`
When the program is lowered
Then params contains count (int, default 2, min 1, max 8) and color (enum,
default red, items red/blue)

Given a duplicate parameter name, an empty enum item list, or a bad default
When the program is lowered
Then a PARAM-E001 diagnostic is returned

Given a parameter with a min/max range
When an out-of-range value is bound through LowerOptions.params
Then a PARAM-E002 diagnostic is returned

Given a bound value of the wrong type or an unknown parameter name
When the program is lowered
Then PARAM-E002 or PARAM-E003 is returned

Given `param float size = 1` and no supplied value
When the program is lowered
Then SceneDef.paramValues is `{ size: 1 }`

Given `param float size = 1` and `preset big { size = 4 }`
When `setParams(preset.values)` is followed by compile
Then SceneDef.paramValues.size is 4 and getPresets exposes big with size 4

Given an invalid preset (unknown parameter, duplicate assignment, type mismatch,
or out-of-range value)
When the program is lowered
Then a PARAM-E004 diagnostic is returned

Given `rule R { x $size }` and a bound float parameter size
When the program is lowered
Then the transform value is the bound number and the source text is unchanged

Given `rule R { x $missing }` or a bool/enum parameter in a numeric position
When the program is lowered
Then PARAM-E003 or PARAM-E002 is returned

Given an import resolved by the injected resolver
When the program is lowered
Then definitions carry source refs with the imported sourceId

Given no resolver, an undefined/non-string resolver result, or a throwing resolver
When an import is lowered
Then a MOD-E001 diagnostic is returned

Given a self-import or a two-node import cycle
When modules are resolved
Then a MOD-E002 diagnostic is returned

Given a diamond import or a repeated import after completed resolution
When modules are resolved
Then a MOD-E003 diagnostic is returned

Given identical sources and resolver behavior
When resolution runs twice
Then definition order, metadata, and source ids are identical

Given a source with parameter and preset declarations
When it is compiled through the public API
Then getParams and getPresets expose the declarations and fresh copies
```

## Test Plan

| Requirement | Test |
| --- | --- |
| PARAM-R001 | `test/conformance/params/declarations.test.ts` — `[PARAM-R001] ...` |
| PARAM-R002 | `test/conformance/params/presets.test.ts` — `[PARAM-R002] ...` |
| PARAM-R003 | `test/conformance/params/binding.test.ts` — `[PARAM-R003] ...` |
| PARAM-R004 | `test/conformance/params/validation.test.ts` — `[PARAM-R004] ...` |
| PARAM-R005 | `test/conformance/params/api.test.ts` — `[PARAM-R005] ...` |
| PARAM-R006 | `test/conformance/params/references.test.ts` — `[PARAM-R006] ...` |
| MOD-R001 | `test/conformance/modules/resolver.test.ts` — `[MOD-R001] ...` |
| MOD-R002 | `test/conformance/modules/cycles.test.ts` — `[MOD-R002] ...` |
| MOD-R003 | `test/conformance/modules/sources.test.ts` — `[MOD-R003] ...` |
| MOD-R004 | `test/conformance/modules/determinism.test.ts` — `[MOD-R004] ...` |

`test/conformance/language/params-syntax.test.ts` covers the grammar additions
tagged `[LANG-R017]`.

## Parity Notes

This intentionally replaces the legacy textual model. `$param` **textual
substitution**, `@define`, `@ifdef`, `@macro`, and `@expand` are **not**
supported. Typed `$name` references are lowered to values, not text. Parameter
and preset semantics change from text substitution to typed binding. `@`
directives remain rejected. The legacy `@param` spelling is not accepted. Legacy
`@import` performed text inclusion; v1 imports are semantic, globally unique,
cycle-checked, and duplicate-checked, with no relative-spec resolution.
`import`, `param`, and `preset` are reserved top-level keywords. If legacy
`.mdg` content becomes important, a separate compatibility preprocessor/CLI may
desugar it into this semantic form (ADR-0008); it must not enter the core.

## Open Questions

- Whether a narrow compile-time conditional is ever needed.
- Whether inline shader declarations belong in `0060` or a separate spec.
- Whether parameter references should extend to expression bodies and isosurface
  axis ranges in a later version.

## Changelog

- 2026-12-30 — Align with SPEC-1060 live quaternion parameters for externally driven rigid rotations.

- 2026-12-26 — SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

- 2026-12-26 — SPEC-1140 adds optional per-module parameter defaults to scene MDG resources and resolver binding.

- 2026-12-25 — SPEC-1070 — Bind lens operands and the single-frame camera exception to live parameters.

- 2026-12-25 — SPEC-1060. Extend numeric declarations with bounded live pose operands.

- 2026-12-23 — SPEC-1030. Bind the interval count of resample as a numeric argument.

- 2026-12-22 — SPEC-1010. Allow numeric parameter references in BEZIERTO coordinates and segment counts.

- 2026-12-21 — Bind the shared material namespace after module expansion under SPEC-0970.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-11-15 — Created; replaces the text preprocessor per ADR-0008.
- 2026-11-15 — Resolved the approval-blocking questions and approved under
  ADR-0009 after self-review against the `spec-authoring` checklist: final
  `param`/`preset`/`import` keyword syntax; typed `$name` references in numeric
  positions (`PARAM-R006`); flat parameter/preset/selector namespaces with
  duplicate rules; module identity = resolver spec with cycle (`MOD-E002`) and
  duplicate-identity (`MOD-E003`) rules; depth-first flattening and source ids;
  binding supplied through `LowerOptions.params`/`ModelerOptions.params` and the
  resolver through `LowerOptions.resolver`/`ModelerOptions.resolver`
  (`API-R017`); sidecar presets and expression/axis references deferred. Added
  the concrete error mapping, acceptance criteria, and test plan.
- 2026-11-15 — Addressed independent review findings: made `param` declarations
  line-terminated (range/items must be on the declaration line); restricted
  `$name` slots and assigned `LANG-E013`/`EXPR-E001` for misuse; defined
  non-string/throwing resolver behavior; made module specs globally unique with
  no relative resolution; specified pre-order source ids, main-source identity,
  and diamond `MOD-E003` rationale; added imported-parse diagnostic retention;
  rewrote acceptance criteria to be falsifiable and cover every error code.
- 2026-11-15 — Clarified conformance-review edge cases: trailing strings after an
  `import` remain `LANG-E009` (rather than `LANG-E014`) and directives remain
  `LANG-E006`; optional range/items on a following line are not part of the
  declaration (`LANG-E009` for the stray token); parse-time state such as
  `angle` is module-local. Added `API-R007` metadata-lifecycle coverage and
  `LANG-R017` next-line range/item tests.
- 2026-11-15 — Verified under ADR-0009 after independent conformance review of
  `PARAM-R001`–`R006`, `MOD-R001`–`R004`, `LANG-R017`, `API-R007`, and
  `API-R017`; all tagged tests pass and `npm run check` is green (109 files /
  420 tests, 127 requirements / 116 covered). `0025` implementation and tests
  committed with the handover update.
