---
id: SPEC-0010
title: Language Grammar
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0010 — Language Grammar

## Summary

Defines the tokenizer, parser, and AST for the `.mdg` modeling language: program
directives, rule definitions, transforms, selectors, commands, and expression
bodies. Expressions are specified separately in `spec/0015-expression-language.md`.

## Motivation

The legacy grammar lives in `../modeler/src/CFDGParser.pas` (~3.3k lines) with
implicit behavior and weak diagnostics. We restate the grammar explicitly so it
can be tested independently of the renderer.

## Goals and Non-goals

**Goals**

- A precise lexical and syntactic grammar for the v1 subset.
- AST nodes with source spans and a small, stable set of error codes.
- Parse the `.mdg` grammar. Compatibility with the legacy corpus is **not** a
  goal; we author small, isolated `.mdg` fixtures per feature (ADR-0003).
- A documented v1 directive/command cut, transform table, and diagnostics model.

**Non-goals**

- Compiling or migrating the existing legacy `.mdg` corpus (ADR-0003).
- Preprocessor directives (`@...`); these are `Deferred` (ADR-0003).
- Directive expansion (`PRE`) and evaluation (`EVAL`).
- Inline GLSL semantics beyond capturing the text.
- The **deferred grammar constructs** listed under Grammar and Interface
  (iterator clauses, repeat expressions, namespace/function declarations, legacy
  aliases, and additional directives/transforms).

## Terminology

| Term | Meaning |
| --- | --- |
| Program | Top-level `.mdg` unit: directives + rule declarations. |
| Rule | Named production with optional weight and a shape body. |
| Shape | A rule/command body: transforms + command invocations. |
| Selector | Rule that chooses among alternatives by a strategy. |
| Transform | A frame modifier (`x`, `rx`, `s`, `R`, `u`, …) with a value. |
| Span | Source range `{ start, end, line, column }`. |
| Diagnostic | A coded error with message and span. |
| Fixture | A small, purpose-built `.mdg` file used by tests. |
| Deferred | Recognized syntax intentionally not accepted by the v1 parser. |

## Requirements

- **LANG-R001** (MUST) The tokenizer MUST classify identifiers, numbers,
  strings, punctuation, and directives, MUST recognize and skip line and block
  comments, and MUST record line and column for every token.
- **LANG-R002** (MUST) The parser MUST produce an AST with source spans for every
  node and MUST reject malformed input with a coded error from the failing layer
  (`LANG-E###`, or `EXPR-E###` for expression bodies).
- **LANG-R003** (MUST) The parser MUST parse rule definitions including optional
  weight and nested shapes. Rule iterator clauses are deferred.
- **LANG-R004** (MUST) The parser MUST parse selector declarations and the v1
  program directives (`angle`, `startshape`, `minsize`, `duration`,
  `background`, `hashsize`, `cellsize`, `center`, `normal`, `linerule`,
  `camerarule`, `evalmode`, `wrapmode`, `uniform`, `selector`, `isosurface`).
- **LANG-R005** (SHOULD) The parser SHOULD parse `{function ...}` bodies into the
  expression AST defined by `spec/0015-expression-language.md` instead of opaque
  text.
- **LANG-R006** (MUST) The lexer/parser MUST recognize `@`-prefixed preprocessor
  directives and reject them with `LANG-E006` ("preprocessor deferred") rather
  than silently skipping or misparsing them.
- **LANG-R007** (MUST) The parser MUST apply the documented transform keys and
  unit suffixes (including `name[index]` array references) as specified in this
  document. Transform defaults are applied during lowering, not by the parser.
- **LANG-R008** (MUST) `parse` MUST return diagnostics as values via
  `ParseResult` and MUST NOT throw for malformed source.
- **LANG-R009** (MUST) The parser MUST accept exactly the documented v1
  directive and selector sets and report anything else as `LANG-E009`. A shape
  item that is not a transform key, a declared `isosurface` name, or a built-in
  drawable is a **rule reference** (`LANG-R013`), not an unknown construct. A
  shape command MAY name an `isosurface` definition; that name is preserved
  case-sensitively in the AST. Because bare identifiers are rule references, a
  forward reference to a non-drawable isosurface name is parsed as a rule
  reference and still resolves by name at evaluation. Authors SHOULD declare
  isosurfaces before use; an isosurface whose name collides with a built-in
  drawable or transform key MUST be declared before use so its spelling is
  preserved.
- **LANG-R010** (MUST) The lexer MUST support `//` line comments, `/* ... */`
  block comments, and the documented identifier and numeric literal forms.
- **LANG-R011** (MUST) Case sensitivity MUST be as documented: built-in
  drawable command names are case-insensitive; declared isosurface invocation
  names are case-sensitive; directive keywords, selector strategies, mode
  values, and unit names are lowercase and case-sensitive; transform keys and
  identifiers are case-sensitive.
- **LANG-R012** (MUST) Deferred grammar constructs MUST be rejected with
  `LANG-E009` (or `LANG-E006` for `@` directives) rather than misparsed.
- **LANG-R013** (MUST) The parser MUST accept a rule reference (`ident [ shape
  ]`) as a shape item when the identifier is not a transform key, a declared
  `isosurface` name, or a built-in drawable. Rule references MAY refer forward
  to rules declared later in the program and MAY be recursive. The parser MUST
  preserve the reference name verbatim (case-sensitively) in the AST.
- **LANG-R014** (MUST) Built-in drawable names remain case-insensitive and rule
  names are case-sensitive. A rule declaration whose name collides
  case-insensitively with a built-in drawable MUST be rejected with
  `LANG-E015`.
- **LANG-R015** (MUST) The parser MUST accept an unknown rule reference (a name
  with no matching declaration anywhere in the program); resolution is deferred
  to the evaluator, which reports `EVAL-E006`. An unknown bare identifier in a
  shape MUST NOT produce `LANG-E009`.
- **LANG-R016** (MUST) The parser MUST accept multiple rule declarations with the
  same name; they form one rule group in declaration order for the evaluator
  (`spec/0040`, `EVAL-R002`). Duplicate selector names remain `LANG-E011`.
- **LANG-R017** (MUST) The parser MUST accept top-level `import "spec"`,
  `param`, and `preset` declarations as specified by
  `spec/0025-parameters-and-modules.md`, and MUST accept a `$name` parameter
  reference where a rule weight, transform value, or numeric directive value is
  accepted. `$` is punctuation. Parameter declarations and references are not
  deferred constructs in v1.

## Grammar and Interface

### Lexical grammar

```ebnf
comment      = "//" , { any-char-except-newline } , newline
             | "/*" , { any-character } , "*/" ;
ident        = ( letter | "_" ) , { letter | digit | "_" | "." } ;
numeric      = digit , { digit } , [ "." , { digit } ] , [ exponent ]
             | "." , digit , { digit } , [ exponent ] ;
exponent     = ( "e" | "E" ) , [ "+" | "-" ] , digit , { digit } ;
number       = numeric ;
string       = '"' , { character } , '"'
             | "'" , { character } , "'" ;
param_ref    = "$" , ident ;
```

`$` is punctuation; `param_ref` therefore consists of a `$` token followed by an
identifier token. Parameter-reference semantics are defined by `spec/0025`.

Identifiers may contain `.` (legacy namespace separator); namespace resolution is
deferred, so a dotted name is treated as a single identifier. A numeric literal
carries no sign; `+`/`-` are separate punctuation tokens consumed by the grammar
positions that accept signed values.

Case handling:

- Built-in drawable command names are case-insensitive (the parser stores them
  uppercased). Declared isosurface invocation names and rule references are
  case-sensitive and preserved verbatim.
- Directive keywords, selector strategies, `evalmode`/`wrapmode` values, and unit
  names are lowercase and case-sensitive.
- Transform keys are case-sensitive: `R`/`G`/`B`/`A` are colour channels,
  `u`/`v`/`H`/`L` are weight components, while `rx`/`ry`/`rz` are rotations.

### Syntactic grammar (v1)

```ebnf
program      = { top_level } ;
top_level    = import | param | preset | rule | selector | directive | isosurface ;
import       = "import" , string , newline ;
param        = "param" , param_type , ident , "=" , literal ,
               [ "[" , signed , "," , signed , "]" ] ,
               [ "{" , ident , { "," , ident } , "}" ] ;
param_type   = "int" | "float" | "bool" | "enum" ;
preset       = "preset" , ident , "{" ,
               [ assignment , { "," , assignment } , [ "," ] ] , "}" ;
assignment   = ident , "=" , literal ;
literal      = signed | "true" | "false" | ident ;
signed       = [ "+" | "-" ] , number ;
rule         = "rule" , ident , [ numeric_value ] , shape ;
shape        = "{" , { transform | command | rule_ref } , "}" ;
command      = ident , [ shape ] ;  (* built-in drawable or declared isosurface *)
rule_ref     = ident , [ shape ] ;  (* resolved by the evaluator, EVAL-R011 *)
transform    = transform_key , numeric_value , [ unit ] ;
selector     = "selector" , ident , strategy , [ ident ] , newline ;
directive    = directive_key , { value } , newline ;
isosurface   = "isosurface" , ident , "{" , { iso_property } , "}" ;
iso_property = ( "x" | "y" | "z" | "xyz" ) , number , number , integer
             | "function" , "{" , expression , "}" ;
value        = numeric_value | ident | arrayref ;
numeric_value = signed | param_ref ;
arrayref     = ident , "[" , integer , "]" ;
strategy     = "sequential" | "weight" | "depth" | "hash" | "autohash" ;
```

`expression` is defined by `spec/0015-expression-language.md`.

Directives are line-terminated. Rule, selector, and isosurface bodies are
brace-delimited; newlines inside them are whitespace.

### Directive arity (v1)

| Directive | Values |
| --- | --- |
| `angle` | one unit name (`degrees`, `radians`, …) |
| `background` | 3 or 4 numbers (alpha defaults to `1` during lowering) |
| `camerarule` | one identifier |
| `cellsize` | one positive number |
| `center` | none |
| `duration` | one number |
| `evalmode` | `bfs` or `dfs` |
| `hashsize` | one integer |
| `linerule` | one identifier |
| `minsize` | one number |
| `normal` | 3 numbers |
| `startshape` | one identifier |
| `uniform` | `name[index]?` then 1–4 numbers |
| `wrapmode` | `none`, `repeat`, or `clamp` |

`selector` and `isosurface` are separate productions (see the table below and the
syntactic grammar).

### Selector strategies (v1)

| Strategy | Argument |
| --- | --- |
| `sequential` | none |
| `weight` | optional identifier |
| `depth` | none |
| `hash` | none |
| `autohash` | none |

Other legacy strategies (`color`, `scale`, `function`) are deferred.

### Transform keys (v1)

| Key | Meaning | Default | Value |
| --- | --- | --- | --- |
| `x`, `y`, `z` | translate | `0` | number |
| `rx`, `ry`, `rz` | rotate | `0` | angle (unit applies) |
| `s` | uniform scale | `1` | number |
| `R`, `G`, `B`, `A` | colour channels | `0` | number |
| `u`, `v`, `H`, `L` | weight components | `0` | number |

Values are numeric literals or `$name` parameter references (not expressions) in
v1; references are resolved during lowering (`spec/0025`, `PARAM-R006`). A unit
suffix is accepted
only on rotation keys (`rx`/`ry`/`rz`); a unit after any other key is a deferred
or unknown construct (`LANG-E009`). The angle mode defaults to `degrees` and may
be changed by the `angle` directive.

### Angle units (v1)

| Unit(s) | Conversion to radians |
| --- | --- |
| `d`, `degrees` | `x * pi / 180` |
| `a`, `arcdegrees` | `x / 100 * pi / 180` |
| `r`, `radians` | `x` |
| `i`, `inverse` | `1 / x` |
| `o`, `orbits`, `periods`, `revolutions` | `x * 2 * pi` |
| `f`, `frequency` | `(2 * pi) / x` |
| `t`, `tangent` | `atan(x)` |
| `c` | `acos(1 / x)` |
| `s` | `asin(1 / x)` |

`s` is both a transform key (scale) and the `asin` unit. Disambiguation: a
candidate unit that is also a v1 transform key is treated as a unit only when it
is not immediately followed by a numeric value; otherwise it starts a new
transform. So `rz 90 s 2` is a rotation followed by a scale, while `rz 90 s` is a
rotation whose unit is `s`.

### Commands (v1)

`VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `MOVETO`, `ALINETO`, `AMOVETO`,
`FRAME`, `NEWLINE`, `PUSH`, `POP`, `RESET`, `HASH`, `FACENORMALS`,
`WORLDTRANSFORM`, `SQRDIR`, `DEBUG` (case-insensitive). A previously declared
isosurface name is also accepted as a command and is preserved
case-sensitively (`spec/0080`).

### Rule references (v1)

A shape item is classified in this order:

1. A v1 transform key (case-sensitive) starts a transform.
2. A previously declared `isosurface` name (case-sensitive) starts an
   isosurface invocation.
3. A built-in drawable name (case-insensitive) starts a drawable command.
4. Any other identifier starts a **rule reference**, preserving its spelling.
   Resolution happens during evaluation: an exact rule-group name selects that
   rule; otherwise the evaluator reports `EVAL-E006` (`spec/0040`). Forward and
   recursive references are allowed because the parser does not resolve names.

An identifier immediately after a rotation value is consumed as an angle unit
only when it is a recognized unit name; otherwise it begins the next shape item
(typically a rule reference). After a non-rotation transform value, a recognized
angle unit is rejected as `LANG-E009` because units apply only to rotations.

### Deferred grammar (not v1)

The following are recognized legacy constructs that v1 rejects with `LANG-E009`
(or `LANG-E006` for `@` directives):

- Rule iterator clauses: `rule NAME (: NAME | * NAME)* [weight] { ... }`.
- Repeat expressions: `count/total * [ transforms ] command`.
- `shape`/`path` aliases for `rule`; `cached rule`.
- `namespace` and `function` declarations; `program { ... }` shader blocks.
- Additional directives: `maxdepth`, `maxiter`, `fps`, `stacksize`,
  `buffersize`, `updatedelay`, `randseed`, `camerafov`, `cameranearplane`,
  `camerafarplane`, `cameramode`, `audiorule`, and the `weight`/`color`/`global`
  name-remapping directives.
- `uniform` rule/property reference form (only numeric vectors are in v1).
- Selector strategies `color`, `scale`, and `function`, and their arguments.
- Transform aliases/extras: `r`/`rotate`, `pitch`, `yaw`, `roll`, `flip`/`f`,
  `fx`, `fy`, `fz`, `down`, `up`, `left`, `right`, `rollleft`, `rollright`, `w`,
  `fps`, and globals `i`/`j`/`k`/`l`.
- Strings in grammar positions other than the module spec of `import` (the
  tokenizer classifies them, but the rest of the v1 grammar does not accept
  them).
- `@` directives (`LANG-E006`).

### Parse interface

```ts
export interface Span {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

export interface Diagnostic {
  readonly code: string; // e.g. "LANG-E004"
  readonly message: string;
  readonly span: Span;
}

export type ParseResult =
  | { readonly ok: true; readonly ast: Program; readonly diagnostics: [] }
  | { readonly ok: false; readonly ast: null; readonly diagnostics: Diagnostic[] };

export function parse(source: string): ParseResult;
```

Implementation strategy (ADR-0004): a hand-written streaming tokenizer, a
recursive-descent parser, and a Pratt expression parser that shares the same
token stream. `src/language/` has no runtime parser dependency.

## Semantics

- Whitespace and both comment forms are insignificant except as token separators
  and for span tracking.
- Directives are line-terminated; newlines inside brace-delimited blocks are
  whitespace.
- Rule weight defaults to `1`.
- Transforms apply to the current frame in source order.
- The angle mode defaults to `degrees` and is set by the `angle` directive.
- The parser is pure and synchronous; it performs no I/O and no preprocessing.
- Nesting of brace-delimited blocks is capped at **256**; deeper input is
  `LANG-E005`.
- Deferred constructs are rejected with `LANG-E009`; they are never silently
  ignored.
- Rule names and selector names are separate namespaces: duplicate rule names
  are permitted and form a rule group in declaration order; duplicate selector
  names are `LANG-E011`; a rule and a selector may share a name.
- Rule references are stored as ordinary `Command` AST nodes with the source
  spelling preserved; lowering preserves them as command invocations and the
  evaluator decides whether the name is a rule group, an isosurface, or a
  drawable (`spec/0040`, `EVAL-R009`).
- A rule declaration whose name matches a built-in drawable
  case-insensitively is `LANG-E015`; this prevents the drawable from shadowing
  the rule at every invocation site.
- Unknown rule references are accepted by the parser and fail at evaluation
  with `EVAL-E006`; they are never a parser error.

## IR Mapping

The AST is lowered to the IR (`spec/0030-ir.md`) by later stages; the parser
never constructs IR. Expression ASTs follow `spec/0015-expression-language.md`
and are attached to `isosurface`/`function` nodes.

## Errors and Edge Cases

`parse` never throws for malformed source; it returns `ok: false` with one or
more diagnostics. Frozen `LANG` range: `LANG-E001`–`LANG-E099`.

| Code | Meaning |
| --- | --- |
| `LANG-E001` | Unterminated block |
| `LANG-E002` | Unterminated string |
| `LANG-E003` | Unterminated comment |
| `LANG-E004` | Trailing tokens after a complete program |
| `LANG-E005` | Nesting depth exceeded (limit 256) |
| `LANG-E006` | Preprocessor directive not supported (deferred) |
| `LANG-E007` | Invalid transform unit (reserved; unknown identifiers are rule references in v1) |
| `LANG-E008` | Invalid transform key or value arity |
| `LANG-E009` | Unknown or deferred construct in the v1 scope |
| `LANG-E010` | Invalid array index |
| `LANG-E011` | Duplicate selector declaration |
| `LANG-E012` | Invalid numeric literal |
| `LANG-E013` | Invalid directive/property value or arity |
| `LANG-E014` | Unexpected or missing token |
| `LANG-E015` | Rule name collides case-insensitively with a built-in drawable |

- Empty input is a valid empty program.
- Diagnostics carry a `Span`; multiple diagnostics MAY be returned for one parse.
- Trailing non-string tokens on a directive's line are `LANG-E013`; trailing
  non-string tokens on a selector's line are `LANG-E014`.
- A string token in a `.mdg` grammar position outside expression bodies
  (including a trailing token) is deferred: `LANG-E009`. Inside `{function ...}`
  bodies the expression language governs, so strings produce `EXPR-E001`.
- Isosurface axis properties require three numeric values; a missing value is
  `LANG-E013`.
- Isosurface resolution must be an integer (`LANG-E013`); zero or negative
  resolutions are not a parser concern. A `.mdg`/`SceneDef` resolution that is
  non-positive is rejected during IR lowering/validation as `IR-E002`
  (`SPEC-0035`); `ISO-E003` applies only to a direct `ScalarField`/
  marching-cubes input (`SPEC-0080`).

## Acceptance Criteria

```gherkin
Given a rule with a weight
When it is parsed
Then the AST rule node exposes the weight and an empty shape or its contents

Given `// line` and `/* block */` comments
When a program is parsed
Then the comments are ignored and spans still reference the original source

Given an unterminated rule block
When parse runs
Then it returns ok=false with a LANG-E001 diagnostic and a span

Given a transform `rz 90`
When it is parsed
Then the rotation is 90 degrees converted to radians

Given the command `Vertex`
When it is parsed
Then it is accepted as `VERTEX` (command names are case-insensitive)

Given `rule TREE { TREE { LINETO } }` or `rule Alpha { Beta } rule Beta { }`
When it is parsed
Then the nested identifiers are accepted as rule references, preserving case

Given `rule lineto { }`
When it is parsed
Then it returns a `LANG-E015` diagnostic (drawable-name collision)

Given `rule R { missing }`
When it is parsed
Then parsing succeeds and the evaluator reports `EVAL-E006`

Given two rules named `TREE`
When they are parsed
Then both declarations are preserved in order as one rule group

Given the transform `R 0.5`
When it is parsed
Then it sets the red channel (transform keys are case-sensitive)

Given a source beginning with `@param`
When parse runs
Then it returns a LANG-E006 diagnostic

Given `rule R : bone { }` or `8/8*[rz 360] VERTEX{}`
When parse runs
Then it returns a LANG-E009 diagnostic (deferred construct)

Given 257 nested blocks
When parse runs
Then it returns a LANG-E005 diagnostic
```

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R001 | `test/conformance/language/tokenizer.test.ts` — `[LANG-R001] ...` |
| LANG-R002 | `test/conformance/language/parser-errors.test.ts` — `[LANG-R002] ...` |
| LANG-R003 | `test/conformance/language/rules.test.ts` — `[LANG-R003] ...` |
| LANG-R004 | `test/conformance/language/directives.test.ts` — `[LANG-R004] ...` |
| LANG-R005 | `test/conformance/language/expression-bodies.test.ts` — `[LANG-R005] ...` |
| LANG-R006 | `test/conformance/language/deferred-directives.test.ts` — `[LANG-R006] ...` |
| LANG-R007 | `test/conformance/language/transforms.test.ts` — `[LANG-R007] ...` |
| LANG-R008 | `test/conformance/language/diagnostics.test.ts` — `[LANG-R008] ...` |
| LANG-R009 | `test/conformance/language/v1-scope.test.ts` — `[LANG-R009] ...` |
| LANG-R010 | `test/conformance/language/lexical.test.ts` — `[LANG-R010] ...` |
| LANG-R011 | `test/conformance/language/case-sensitivity.test.ts` — `[LANG-R011] ...` |
| LANG-R012 | `test/conformance/language/deferred-grammar.test.ts` — `[LANG-R012] ...` |
| LANG-R013 | `test/conformance/language/rule-references.test.ts` — `[LANG-R013] ...` |
| LANG-R014 | `test/conformance/language/rule-references.test.ts` — `[LANG-R014] ...` |
| LANG-R015 | `test/conformance/language/rule-references.test.ts` — `[LANG-R015] ...` |
| LANG-R016 | `test/conformance/language/rules.test.ts` — `[LANG-R016] ...` |
| LANG-R017 | `test/conformance/language/params-syntax.test.ts` — `[LANG-R017] ...` |

**Fixture convention.** Fixtures live in
`test/fixtures/models/<area>-<feature>.mdg` (e.g. `lang-rule-weights.mdg`). One
feature per fixture, minimal size, no `@` directives or deferred constructs in v1
fixtures, and each fixture is referenced by at least one Test Plan row. Current
fixtures: `lang-rule-weights.mdg`, `lang-transforms.mdg`, `lang-directives.mdg`,
`lang-rule-references.mdg`; `test/conformance/language/fixtures.test.ts` parses
them and stores golden AST snapshots under
`test/conformance/language/__snapshots__/`.

## Parity Notes

**Compatibility scope (ADR-0003).** The DSL must parse `.mdg` grammars, but it
is not required to compile every legacy `.mdg` file, and no migration is planned.
Legacy models under `../modeler/models/` (copied to
`test/fixtures/reference/legacy-models/`) are reference material only. Tests use
purpose-built, isolated fixtures in `test/fixtures/models/`.

The preprocessor is deferred; the raw parser consumes preprocessor-free source.

The legacy grammar supports substantially more than v1: rule iterator clauses
(`rule NAME : bone`, `rule NAME * bone`), repeat expressions
(`count/total * [ transforms ] command`), additional directives, selector
strategies, transform aliases, and namespace/function declarations. All are
listed under **Deferred grammar (not v1)** and are intentional scope decisions.

The legacy tokenizer is permissive in places (e.g. implicit defaults). The new
grammar documents each default explicitly; divergences are recorded here when
discovered.

## Open Questions

- When (if ever) to add rule iterator clauses and repeat expressions.
- When (if ever) to add `namespace`/`function` declarations and the
  `shape`/`path` aliases.
- Whether the `uniform` rule/property reference form is needed.
- Whether strings should be accepted in any v1 grammar position.

## Changelog

- 2026-11-15 — Added `LANG-R017`: top-level `import`/`param`/`preset`
  declarations and `$name` parameter references, mirroring `SPEC-0025`.
  Parameter declarations/references are no longer deferred; strings remain
  rejected except for the `import` module spec.
- 2026-11-15 — Verified: rule references (`LANG-R013`–`LANG-R016`), the
  `LANG-E015` collision check, and duplicate-rule groups are implemented.
  Parser tests (`rule-references.test.ts`, `rules.test.ts`), the
  `lang-rule-references.mdg` fixture, evaluator rule-invocation tests, and
  `npm run check` provide the evidence.
- 2026-11-15 — Amended for rule references (`LANG-R013`–`LANG-R015`, `LANG-E015`)
  and updated `LANG-R009`: shape identifiers that are not transform keys,
  declared isosurfaces, or built-in drawables are rule references resolved by
  the evaluator. Unknown identifiers after a rotation are no longer `LANG-E007`;
  a recognized angle unit after a non-rotation value remains `LANG-E009`.
  Approved under ADR-0009 after self-review: the grammar, precedence,
  case-sensitivity, forward/recursive references, and error ownership are
  explicit and testable; tagged parser and evaluator tests plus a fixture are
  planned. Also permits duplicate rule names as rule groups (`LANG-R016`),
  resolving the prior conflict with `SPEC-0040`/`SPEC-0035`; duplicate selector
  names remain `LANG-E011`. Status returns to `Verified` after implementation
  evidence lands.
- 2026-11-15 — Clarified the isosurface resolution boundary: non-positive
  `.mdg`/`SceneDef` resolutions are `IR-E002` during lowering/validation, and
  `ISO-E003` is scoped to direct scalar-field/marching-cubes input. No parser
  behavior change.
- 2026-11-15 — Verified: independent conformance review passed; three fixtures +
  golden AST snapshots provide language-level end-to-end evidence.
- 2026-11-15 — Verification fixes round 3: `uniform` value tails route
  sign-prefixed `@`/strings correctly; trailing-sign lookahead in line-end
  checks; clarified delegated `EXPR-E###` diagnostics, expression-body strings,
  and rule/selector namespaces.
- 2026-11-15 — Verification fixes round 2: strings in all grammar positions
  (including array indices and sign-prefixed values) → `LANG-E009`; `@` in those
  positions → `LANG-E006`; transform defaults moved to lowering; unsigned
  numeric tokens documented; isosurface property arity → `LANG-E013`.
- 2026-11-15 — Verification fixes: documented `s` unit/key disambiguation;
  clarified error ownership (`E013` directive/
  property values, `E014` selector trailing tokens, `ISO-E003` for resolutions),
  units on rotations only, and alpha defaulting at lowering; added fixture and
  golden-snapshot evidence.
- 2026-11-15 — Implemented: tokenizer, expression parser, grammar parser, AST,
  and tagged conformance tests in `src/language/`.
- 2026-11-15 — Added `LANG-E013` (directive value/arity) and `LANG-E014`
  (unexpected/missing token) for implementation.
- 2026-11-15 — Approved.
- 2026-11-15 — Review pass: resolved open questions, added lexical grammar and
  case-sensitivity rules, fixed rule header (removed the incorrect `*` recursion
  marker), added directive-arity and selector tables, defined the 256-block
  nesting cap, and listed all deferred grammar constructs (`LANG-R010`–`R012`).
- 2026-11-15 — Encoded decisions #1–#5: expression spec extracted, transform
  table and units, v1 directive/command cut, value-based diagnostics registry,
  fixture convention.
- 2026-11-15 — Recorded the hand-written parser strategy (ADR-0004).
- 2026-11-15 — Scope decision: legacy corpus is not a compatibility target;
  fixtures are isolated; preprocessor deferred (ADR-0003).
- 2026-11-15 — Allowed previously declared isosurface names as shape commands
  (preserved case-sensitively) for `SPEC-0080`; clarified that only built-in
  drawable names are case-insensitive.
- 2026-11-15 — Created.
