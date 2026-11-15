---
id: SPEC-0035
title: AST-to-IR Scene Lowering
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0035 — AST-to-IR Scene Lowering

## Summary

Defines how a parsed `.mdg` `Program` (`SPEC-0010`) is lowered into a validated
`Document`/`SceneDef` (`SPEC-0030`). This is the missing bridge between the
language front-end and the evaluator/renderer: the parser never constructs IR,
and the evaluator consumes only `SceneDef`.

## Motivation

`SPEC-0010` stops at the AST and `SPEC-0030` defines the IR, but nothing states
how directives, defaults, spans, uniforms, and isosurfaces become `SceneDef`
fields. Without an explicit lowering contract, `.mdg` source cannot reach the
evaluator or exporters, and source provenance would be invented ad hoc.

The legacy parser writes directives directly into global variables while parsing
(`../modeler/src/CFDGParser.pas`). v2 keeps parsing pure and makes lowering a
separate, testable step.

## Goals and Non-goals

**Goals**

- One deterministic, total lowering from a structurally valid `Program` to a
  validated `Document`.
- Explicit settings defaults/override rules and source-table construction.
- Structured transforms, commands, uniforms, and isosurfaces preserved without
  loss or reordering.
- Diagnostics as values; lowering never throws for valid AST input.

**Non-goals**

- Parsing or tokenizing (owned by `LANG`).
- Evaluation (`EVAL`), geometry (`GEO`), rendering (`RND`), export (`EXP`), or
  the public `compile` API (`API`).
- Parameter/preset/module semantics (`PRE`, ADR-0008); lowering does not
  synthesize `paramValues`.
- Animation, shader source, or expression evaluation.

## Terminology

| Term | Meaning |
| --- | --- |
| Lowering | Pure transformation from `Program + source` to a `LowerResult` containing a `Document` or diagnostics. |
| Source table | The single `SourceTableEntry` backing all `SourceRef`s. |
| Override | A repeated directive whose last occurrence wins for a scalar setting. |
| Canonical radians | Rotation values already converted by the parser using the active angle mode. |

## Requirements

- **IR-R011** (MUST) Lowering MUST transform a `LANG` `Program` and its source
  text into a `Document` with `irVersion` `1`. It MUST be pure and deterministic,
  MUST NOT mutate its inputs, and for any AST value that satisfies the
  TypeScript `Program` types MUST return diagnostics as values rather than
  throwing. Structurally unrepresentable directive, uniform, or node-shape
  values that the types permit but a parser cannot produce (for example an empty
  `uniform` value list or a wrong directive value kind) MUST produce `IR-E002`.
  Invalid source spans are owned by `IR-R018` (`IR-E005`) and non-finite numeric
  fields by `IR-R019` (`IR-E003`).
- **IR-R012** (MUST) Lowering MUST emit one IR `Rule` (`kind: 'rule'`) per AST
  `rule` in declaration order, preserving `name`, `weight`, the body's item
  order, and source provenance. Duplicate rule names MUST remain separate
  entries.
- **IR-R013** (MUST) Lowering MUST emit one IR `Selector` (`kind: 'selector'`)
  per AST `selector` in declaration order, preserving `name`, `strategy`, and
  `arg`.
- **IR-R014** (MUST) Lowering MUST map program directives to `Settings` with the
  documented defaults and override rule: absent optional fields are `null` and
  `center` is `false`; a repeated scalar directive's last occurrence wins;
  `angle` copies its identifier to `angleMode` verbatim (no alias
  normalization); `center` maps to `true`; a three-number `background` gains an
  alpha of `1` while a four-number background is copied unchanged; and a
  finite `cellsize` that is not positive MUST produce `IR-E002`.
- **IR-R015** (MUST) Lowering MUST preserve transforms (`kind: 'transform'`) and
  command invocations (`kind: 'command'`) in source order at every nesting
  level: transform `key`, `value`, and `unit` are copied unchanged (the value is
  already canonical radians; no second unit conversion occurs), and command
  `name` and optional nested body are preserved (built-in names are uppercased
  by the parser; declared isosurface invocation names and rule references keep
  their source spelling). Rule references are ordinary `kind: 'command'` items;
  lowering does not resolve them.
- **IR-R016** (MUST) Lowering MUST convert each `uniform` directive into a
  `UniformDef` in declaration order: `name[index]` sets `index`, a plain name
  sets `index: null`, and the remaining numeric values populate `values`.
- **IR-R017** (MUST) Lowering MUST convert each isosurface definition
  (`kind: 'isosurface'`) preserving its name and property order, axis-range
  (`kind: 'axis-range'`) `axis`/`min`/`max`/`resolution`, and
  `{function ...}` expression trees (`kind: 'function'`) by copying every
  `ExprNode` field exactly except `span` (`kind`, `value`, `name`, `operator`,
  `operand`, `left`, `right`, and `args`).
- **IR-R018** (MUST) Lowering MUST produce exactly one `sources` entry
  `{ id: 0, uri, length: source.length, hash }`, where `uri` and `hash` default
  to `null` and may be supplied by the caller, and MUST attach `SourceRef`s
  derived from AST spans to rules, selectors, shapes, transforms, commands,
  uniforms, and isosurfaces. A span outside `[0, source.length]` or with a
  `line`/`column` below `1` MUST yield `IR-E005`; refs are never clamped or
  silently dropped.
- **IR-R019** (MUST) Lowering MUST return a `Document` that passes
  `validateDocument`. If the constructed document is invalid (for example a
  non-positive isosurface resolution or a non-finite numeric value in a
  hand-built AST), lowering MUST return the validation diagnostics with their
  paths and MUST NOT return a document.

## Grammar and Interface

```ts
import type { Program } from './ast.js';
import type { Document, IrDiagnostic } from '../ir/index.js';

export interface LowerOptions {
  /** Source URI stored in the sources table; defaults to null. */
  readonly uri?: string | null;
  /** Optional content hash stored in the sources table; defaults to null. */
  readonly hash?: string | null;
}

export type LowerResult =
  | {
      readonly ok: true;
      readonly document: Document;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly document: null;
      readonly diagnostics: readonly IrDiagnostic[];
    };

export function lowerProgram(
  program: Program,
  source: string,
  options?: LowerOptions,
): LowerResult;
```

`IrDiagnostic` is `{ code, message, path }` as defined by `SPEC-0030`.
`source.length` is measured in JavaScript UTF-16 code units.

## Semantics

- **Order.** Rules, selectors, uniforms, isosurfaces, and shape items retain AST
  declaration order. No sorting or deduplication occurs.
- **Settings defaults.** `angleMode` defaults to `degrees`. Every nullable
  setting (`startshape`, `minsize`, `duration`, `background`, `hashsize`,
  `cellsize`, `normal`, `linerule`, `camerarule`, `evalmode`, `wrapmode`) is
  `null` when no directive is present, and `center` is `false`.
- **Directive mapping.** Every recognized directive maps as follows; `uniform`
  is handled by `IR-R016` and `selector`/`isosurface` are separate AST nodes.

  | Directive | Settings field | Value |
  | --- | --- | --- |
  | `angle` | `angleMode` | identifier copied verbatim (default `degrees`) |
  | `startshape` | `startshape` | identifier |
  | `minsize` | `minsize` | finite number |
  | `duration` | `duration` | finite number |
  | `background` | `background` | `Vec4` (3 numbers gain alpha `1`) |
  | `hashsize` | `hashsize` | integer |
  | `cellsize` | `cellsize` | positive finite number |
  | `center` | `center` | `true` |
  | `normal` | `normal` | `Vec3` |
  | `linerule` | `linerule` | identifier |
  | `camerarule` | `camerarule` | identifier |
  | `evalmode` | `evalmode` | `bfs` or `dfs` |
  | `wrapmode` | `wrapmode` | `none`, `repeat`, or `clamp` |

- **Overrides.** Directives are applied in source order, so the last `angle`,
  `startshape`, `background`, `minsize`, `duration`, `hashsize`, `cellsize`,
  `normal`, `linerule`, `camerarule`, `evalmode`, or `wrapmode` wins. `center`
  is idempotent. `uniform` and `isosurface` accumulate rather than override.
- **Background.** `background` accepts three or four numeric components (the
  parser enforces the count and does not require ordering). Three values lower
  to a `Vec4` with alpha `1`; four values are copied unchanged.
- **Transforms.** The AST already stores rotation values converted with the
  angle mode and unit in effect at that position. Lowering copies `value` and
  the explicit suffix in `unit` (or `null`); it does not apply the final
  `angleMode` again and does not normalize `unit` aliases. `SPEC-0040` treats
  the IR value as canonical radians and the unit as provenance. Only rotation
  keys (`rx`, `ry`, `rz`) carry a unit; other transforms keep `unit: null`.
- **Commands.** The parser stores built-in command names uppercased and
  declared isosurface invocation names verbatim. Lowering copies them,
  including nested bodies for commands that accept a shape.
- **Uniforms.** The first directive value must be an `identifier` or an
  `arrayref`; all following values must be numbers. A directive not satisfying
  this is `IR-E002`. A uniform's `source` is its directive span. The IR has no
  numeric-count cap, so lowering does not re-impose the parser's 1–4 limit on a
  hand-built AST.
- **Directive values beyond the IR.** Lowering copies `angle` identifiers
  verbatim and does not re-validate the unit set (the parser enforces
  `ANGLE_UNITS`). Non-finite numeric fields are left to IR validation
  (`IR-E003`); only representable-but-invalid values such as a non-positive
  `cellsize` are rejected by lowering as `IR-E002`.
- **Isosurfaces.** Axis ranges and function expressions are copied field by
  field. Spans are dropped from IR expressions because IR expressions have no
  source fields.
- **Source table.** `source.length` is the exact length of the supplied source
  string. The source text itself is not embedded in the IR. Callers may pass a
  URI and content hash; both default to `null`.
- **Source references.** Every attached ref uses `sourceId: 0` and the AST
  span's `start`, `end`, `line`, and `column`. `end` is exclusive and must not
  exceed `source.length`; no ref is synthesized where the AST has no span.
  Invalid spans are reported by `validateDocument` as `IR-E005`; they are never
  clamped or dropped.
- **Params.** Lowering does not read or create `paramValues`; parameter metadata
  is deferred (`PRE`, ADR-0005). Callers may add provenance later.
- **Purity and determinism.** Lowering reads only its arguments, creates fresh
  objects, and produces structurally equal `Document`s for equal inputs.
- **Validation.** Lowering builds the document and runs `validateDocument`
  before returning it. A validation failure becomes a value result; lowering
  never throws for any TypeScript-valid `Program`.

## IR Mapping

Produces the `Document`/`SceneDef` defined by `SPEC-0030`: rules, selectors,
settings, sources, uniforms, and isosurfaces. It does not produce
`CommandStream`; that is `EVAL`'s output.

| AST | IR |
| --- | --- |
| `Program.statements` rules | `SceneDef.rules[]` — `{ kind: 'rule', name, weight, body, source? }` |
| `Program.statements` selectors | `SceneDef.selectors[]` — `{ kind: 'selector', name, strategy, arg, source? }` |
| `Directive` | `Settings` fields |
| `Directive('uniform')` | `Settings.uniforms[]` — `{ name, index, values, source? }` |
| `Isosurface` | `Settings.isosurfaces[]` — `{ kind: 'isosurface', name, properties, source? }` |
| `Shape` | `{ kind: 'shape', items, source? }` |
| `Transform` | `{ kind: 'transform', key, value, unit, source? }` |
| `Command` | `{ kind: 'command', name, body, source? }` |
| `AxisRange` | `{ kind: 'axis-range', axis, min, max, resolution }` |
| `FunctionProperty` | `{ kind: 'function', expression }` |
| AST `Span` | `SourceRef` backed by `sources[0]` |

Every IR `kind` discriminant in the table is required by `validateDocument`;
`SPEC-0030` defines the node shapes and `src/ir/validate.ts` enforces them.

## Errors and Edge Cases

- An invalid constructed document returns the `validateDocument` diagnostics:
  `IR-E002` for invalid shapes/values (including non-positive isosurface
  resolution), `IR-E003` for non-finite numeric fields, and `IR-E005` for
  invalid source references. `path` identifies the offending IR field.
- Non-positive isosurface resolution is detected by IR validation of
  `SceneDef.settings.isosurfaces` (`IR-E002`). `ISO-E003` applies to a direct
  `ScalarField`/marching-cubes input (`SPEC-0080`), not to lowering.
- An unrepresentable AST value (for example a `uniform` with no name or no
  numeric values, or a directive whose value kinds do not match its name) is
  `IR-E002` with a path and no document.
- Empty input lowers to an empty `rules`/`selectors` list, `uniforms` and
  `isosurfaces` empty, default settings, and one source entry.
- A `Program` with no rules is not a lowering error; `EVAL` reports the missing
  startshape rule as `EVAL-E001`.
- Lowering a document with `source.length === 0` yields a source entry of length
  `0`; AST spans on an empty program are not attached.
- Duplicate rules and selectors are preserved; duplicate detection remains a
  `LANG` concern (`LANG-E011`).

## Acceptance Criteria

```gherkin
Given a parsed program with rules and selectors
When lowerProgram runs
Then the document contains one IR rule and selector per AST entry in order
And duplicate rule names remain separate entries

Given the same program and source
When lowerProgram runs twice
Then both documents are structurally equal and the inputs are unchanged

Given a program with no directives
When it is lowered
Then nullable settings are null, center is false, and angleMode is degrees

Given a program with three background values and another with four
When they are lowered
Then the three-value background gains alpha 1 and the four-value one is unchanged

Given repeated angle and minsize directives
When it is lowered
Then the last value of each appears in settings

Given a transform `rz 90` under `angle degrees`
When it is lowered
Then its IR value is pi/2 radians and unit is null

Given a transform `rz 90 r`
When it is lowered
Then its IR value is 90 and unit is 'r'

Given a command with a nested shape
When it is lowered
Then the nested transform and command order is preserved

Given `uniform lightPos[0] 1 2 3` and a plain-name uniform
When it is lowered
Then the indexed uniform has index 0 and the plain one has index null

Given an isosurface with an axis range and a function expression
When it is lowered
Then the IR preserves the range and expression structure without spans

Given spans for rules and commands and options uri/hash
When it is lowered
Then sources has exactly one entry with id 0 and the supplied uri/hash
And all SourceRefs use sourceId 0 and validateDocument succeeds

Given a span beyond the supplied source
When it is lowered
Then it returns IR-E005 and no document

Given a hand-built AST with a non-positive isosurface resolution
When it is lowered
Then it returns IR-E002 and no document
```

## Test Plan

| Requirement | Test |
| --- | --- |
| IR-R011 | `test/conformance/ir/lowering.test.ts` — `[IR-R011] lowers deterministically without mutating inputs`; `[IR-R011] lowers the language directives fixture end-to-end` |
| IR-R012 | `test/conformance/ir/lowering.test.ts` — `[IR-R012] preserves rules, order, weights, and duplicates` |
| IR-R013 | `test/conformance/ir/lowering.test.ts` — `[IR-R013] preserves selectors in declaration order` |
| IR-R014 | `test/conformance/ir/lowering.test.ts` — `[IR-R014] applies documented defaults when there are no directives`; `[IR-R014] maps directives and lets the last scalar occurrence win`; `[IR-R014] copies a four-number background unchanged`; `[IR-R014] preserves angle identifiers verbatim and rejects non-positive cellsize` |
| IR-R015 | `test/conformance/ir/lowering.test.ts` — `[IR-R015] preserves transforms and nested commands` |
| IR-R016 | `test/conformance/ir/lowering.test.ts` — `[IR-R016] lowers indexed and plain uniforms in declaration order` |
| IR-R017 | `test/conformance/ir/lowering.test.ts` — `[IR-R017] lowers isosurface ranges and expressions without spans` |
| IR-R018 | `test/conformance/ir/lowering.test.ts` — `[IR-R018] builds the source table and valid source refs`; `[IR-R018] attaches refs to selectors, uniforms, and isosurfaces`; `[IR-R018] defaults uri and hash to null and handles empty source`; `[IR-R018] rejects spans outside the supplied source`; `[IR-R018] rejects source refs with an invalid line or column` |
| IR-R019 | `test/conformance/ir/lowering.test.ts` — `[IR-R019] validates the document and rejects invalid AST values`; `[IR-R019] returns IR-E002 for an unrepresentable uniform AST` |

## Parity Notes

- Legacy mutates global parser state per directive; v2 returns an explicit
  `Settings` object. This is an intentional architectural divergence.
- Legacy `background` always reads four values; v1 accepts three and defaults
  alpha to `1` during lowering (`SPEC-0010`).
- Legacy applies `angle` globally at parse time; v2 lowerings copy
  parser-canonicalized radians, so the final `angleMode` is provenance for
  transforms but remains in `Settings`.
- Legacy `minsize`/`maxdepth`/`stacksize` are globals; v1 stores `minsize` in
  `Settings` and defers evaluator limits to `EvalOptions` (`SPEC-0040`).

## Open Questions

- Whether a future editor should supply a required content hash for staleness
  checks (`SPEC-0030` also leaves `SourceTableEntry.hash` optional).
- Whether lowering should ever populate `paramValues` from parameter metadata
  once `PRE` returns (currently no; callers supply provenance).

## Changelog

- 2026-11-15 — Clarified `IR-R015`: parsed rule references are ordinary command
  invocations preserved verbatim; resolution stays in the evaluator
  (`SPEC-0010` `LANG-R013`, `SPEC-0040` `EVAL-R011`). No behavior change.
- 2026-11-15 — Clarified that built-in command names arrive uppercased while
  declared isosurface invocation names keep their source spelling (`SPEC-0080`).
- 2026-11-15 — Verified: `src/language/lower.ts` implements IR-R011–IR-R019;
  `test/conformance/ir/lowering.test.ts` (18 tagged tests) covers determinism,
  rules/selectors, directive defaults/overrides, transforms/commands, uniforms,
  isosurface expressions, sources/refs, and invalid-AST diagnostics. Independent
  `conformance-reviewer` returned PASS after the cellsize-positivity fix.
  `npm run check` green (261 tests, 70 files).
- 2026-11-15 — Conformance fix: `IR-R014` explicitly rejects a finite
  non-positive `cellsize` as `IR-E002` (the parser already enforces positivity);
  clarified that lowering copies `angle` verbatim and does not re-impose the
  parser's uniform numeric cap; Test Plan rows now name the actual tests.
- 2026-11-15 — Approved (ADR-0009 self-review + independent `spec-reviewer`
  PASS): explicit IR `kind` discriminants, directive/settings table, override
  semantics, transform unit/radian rules, source-table/ref bounds, and
  `IR-E002`/`IR-E003`/`IR-E005` ownership resolved. Aligned `SPEC-0030`'s
  interface snippet and the `ISO-E003` boundary in `SPEC-0010`/`SPEC-0080`.
- 2026-11-15 — Created to define the missing AST-to-IR path required before the
  public `compile` API and end-to-end `.mdg` evaluation.
