---
id: SPEC-0010
title: Language Grammar
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-30
---

# SPEC-0010 — Language Grammar

## Summary

SPEC-1190 adds contextual variadic planar operations to one-line profile bindings.

SPEC-1180 — Add profile bindings and inline profile selectors.

SPEC-1170 — Extend track_rhs with nested stages and connect calls.

SPEC-1160 — Add one-line named track expressions.

SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

SPEC-1070 — Accept fov as a single numeric directive in degrees.

[SPEC-1060](1060-live-pose-parameters.md) — Allow the contextual live modifier after param.

[SPEC-1030](1030-track-resampling.md) — Allow resample(PATH, intervals) as an iterator operand, including inside a component selector.

[SPEC-1020](1020-local-sampling.md) — Extend rule references with sample calls and rule headers with cyclic.

[SPEC-1010](1010-bezier-profiles.md) — Extend command with the BEZIERTO production and exact rule shadowing.

SPEC0470 adds optional edgecollapse true for local-event bevel meshes. Omission retains this contract; the plaque now demonstrates the event-aware mode.

SPEC0460 adds optional experimental miterlimit in permissive mode; omission preserves this contract. The earlier limit1.1 plaque variant remains separately tested.

SPEC-0450 adds explicit `permissive true` for intentionally invalid derived bevels; omitted/false preserve this strict contract. The earlier permissive .02 and strict .001/.02 plaque witnesses remain separately tested.

SPEC-0430 extends this contract with optional BEVEL metadata and convex profile bevels. Zero-length beveled segments reject GEO-E005 rather than being skipped; SPEC-0440 adds topology-preserving compound bevel support.

Defines the tokenizer, parser, and AST for the `.mdg` modeling language: program
directives, rule definitions (including iterator clauses), transforms, repeat
expressions, selectors, commands, and expression bodies. Expressions are
specified separately in `spec/0015-expression-language.md`.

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
  (namespace/function declarations, legacy aliases, and additional
  directives/transforms). Iterator clauses and repeat expressions are in scope.

## Terminology

| Term | Meaning |
| --- | --- |
| Program | Top-level `.mdg` unit: directives + rule declarations. |
| Rule | Named production with optional weight and a shape body. |
| Shape | A rule/command body: transforms, repeats, and command invocations. |
| Iterator clause | A `: NAME` (attach) or `* NAME` (iterate) clause on a rule header. |
| Repeat expression | `[count][/total] * {transforms} target` static expansion. |
| Selector | Rule that chooses among alternatives by a strategy. |
| Transform | A frame modifier (`x`, `rx`, `s`, `R`, `u`, …) with a value. |
| Span | Source range `{ start, end, line, column }`. |
| Diagnostic | A coded error with message and span. |
| Fixture | A small, purpose-built `.mdg` file used by tests. |
| Deferred | Recognized syntax intentionally not accepted by the v1 parser. |

## Requirements

- **LANG-R033** (MUST) The parser MUST accept the scene directive `rigidchecks = "rigidchecks" ("strict" | "relaxed")` as a directive AST node. A missing same-line value, number or unknown identifier MUST produce LANG-E013.

Native BALL is extended by [SPEC-0210](0210-analytic-ball.md): the built-in
command, evaluated ball variant, optional analytic geometry metadata and portable
fallback/retained-animation semantics supplement the contracts below.

- **LANG-R001** (MUST) The tokenizer MUST classify identifiers, numbers,
  strings, punctuation, and directives, MUST recognize and skip line and block
  comments, and MUST record line and column for every token.
- **LANG-R002** (MUST) The parser MUST produce an AST with source spans for every
  node and MUST reject malformed input with a coded error from the failing layer
  (`LANG-E###`, or `EXPR-E###` for expression bodies).
- **LANG-R003** (MUST) The parser MUST parse rule definitions including zero or
  more iterator clauses, an optional weight, an optional `fps` rate, and nested
  shapes. Iterator clause names are preserved case-sensitively.
- **LANG-R004** (MUST) The parser MUST parse selector declarations and the v1
  program directives (`angle`, `startshape`, `minsize`, `duration`, `fps`, `fov`,
  `maxiter`, `rigidchecks`, `background`, `hashsize`, `cellsize`, `center`, `normal`,
  `linerule`, `camerarule`, `cameratarget`, `lightrule`, `evalmode`,
  `wrapmode`, `uniform`, `selector`, `isosurface`).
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
  `LANG-E015`, except for procedural rules shadowing profile commands including BEZIERTO
  under SPEC-1010.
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
- **LANG-R018** (MUST) The parser MUST accept a repeat expression as a shape
  item: an optional count, an optional `/total`, `*`, a brace- or
  bracket-delimited transform list, and a target. At least one of count/total
  MUST be present. `[` marks an include-zero repeat and `{` does not. The target
  MAY be a drawable command, rule reference, isosurface invocation, shape block,
  or another repeat expression. Counts and totals MAY be `$name` references.
- **LANG-R019** (MUST) The parser MUST accept zero or more iterator clauses
  between a rule name and its optional weight: `: NAME` attaches a transform
  track and `* NAME` iterates a transform track. Names are preserved
  case-sensitively and are not resolved by the parser.
- **LANG-R020** (MUST) The parser MUST accept `fps RATE` as a top-level scene
  directive and after a rule's optional weight. `RATE` is a number or `$name`
  reference. `fps` MUST NOT be accepted as a shape transform or command; such
  use is `LANG-E009`.
- **LANG-R021** (MUST) The parser MUST accept `maxiter COUNT` as a top-level
  scene directive. `COUNT` is an integer or `$name` reference.

## Grammar and Interface

SPEC-1060 adds the complete single-line declaration `param live quaternion Name`
and contextual shape transform `q $Name`. Existing rule calls named q remain valid.

[SPEC-1320](1320-named-invocations.md) extends this contract. A spatial invocation can take a quoted label in square brackets before its transform body. Uppercase ANCHOR with a label is a standalone placement.

SPEC-0970 extends the top-level and shape grammar. MATERIAL is case-insensitive.

```ebnf
material_declaration = MATERIAL, identifier, [":", identifier], block ;
material_item = MATERIAL, (block | identifier, [block]) ;
```

The block uses the material properties of SPEC-0200 and SPEC-0740.

SPEC-0890. A named iterator may have contextual `: connect(guide, radius)` suffixes.

SPEC-0910 extends iterator operands with five contextual component selectors.

SPEC-0900 permits the one-argument form `: connect(guide)` for closest-point projection.

SPEC-0880. A single optional `~` punctuation token between an iterator operator and its name requests pose inversion.

SPEC-0870 adds optional `readonly splineTimes?: readonly number[]` to spline Rules in AST and SceneDef. Timed FRAME poses are independent within these rules. Their expansion produces ordinary constant-rate samples for the existing runtime and API.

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
import       = "import" , string , [ "as" , alias ] , newline ;
alias = ( letter | "_" ) , { letter | digit | "_" } ;
param        = "param" , [ "live" ] , param_type , ident , "=" , literal ,
               [ "[" , signed , "," , signed , "]" ] ,
               [ "{" , ident , { "," , ident } , "}" ] ;
param_type   = "int" | "float" | "bool" | "enum" ;
preset       = "preset" , ident , "{" ,
               [ assignment , { "," , assignment } , [ "," ] ] , "}" ;
assignment   = ident , "=" , literal ;
literal      = signed | "true" | "false" | ident ;
signed       = [ "+" | "-" ] , number ;
rule         = spline_rule | ordinary_rule | shared_rule | track_binding | profile_binding | boolean_binding ;
boolean_binding = "rule", ident, "=", boolean_call, newline ;
boolean_call = op, "(", operand, ",", operand, { ",", operand }, ")" ;
op = "union" | "intersect" | "difference" | "xor" ;
operand = ident | profile_call | boolean_call ;
profile_binding = "rule", ident, "=", profile_call, newline ;
track_binding = "rule", ident, "=", track_rhs, newline ;
track_rhs = [ "~" ], ( stage_path | component, "(", stage_path, ")" ) ;
stage_path = base | "resample", "(", base, ",", numeric_value, ")" ;
base = ident | "connect", "(", track_rhs, ",", track_rhs, [ ",", numeric_value ], ")" ;
shared_rule  = "rule" , ident , ( "shared" , [ "rigid" ] | "rigid" , "shared" ) , shape ;
spline_rule  = "rule" , ident , [ "fps" , numeric_value ] , [ "cyclic" ] , "spline" , "{", timed_frame, timed_frame, { timed_frame }, "}" ;
timed_frame  = "FRAME", "(", signed, ")", "{", { transform }, "}" ;
ordinary_rule = "rule" , ident , { iterator_clause } , [ numeric_value ] ,
               [ "fps" , numeric_value ] , [ "cyclic" ] , [ "rigid" | "dynamic" ] , shape ;
iterator_clause = ( ":" | "*" ) , [ "~" ] , operand , { link } ;
operand      = path_operand | component , "(" , path_operand , ")" ;
path_operand = ident | "resample", "(", ident, ",", numeric_value, ")" ;
component    = "rotation" | "position" | "scale" | "color" | "weight" ;
link         = ":" , "connect" , "(" , ident , [ "," , numeric_value ] , ")" ;
shape        = "{" , { shape_item } , "}" ;
shape_item   = transform | repeat | command | rule_ref ;
command      = bezierto | profile_command | ident , [ shape ] ;
bezierto     = "BEZIERTO", "(", pair, ",", pair, ",", pair, [ ",", numeric_value ], ")" ;
pair         = numeric_value, ",", numeric_value ;
profile_call = "profile", "(", ident, ")" ;
profile_selector = "(", ( ident | profile_call ), ")" ;
profile_command = ( "LINETO" | "ALINETO" ), [ profile_selector ], [ shape ] ;
sample_call  = "sample", "(", ident, ",", [ "reverse" ], numeric_value, ")", [ shape ] ;
rule_ref     = sample_call | ident , [ shape ] ;  (* resolved by the evaluator, EVAL-R011 *)
repeat       = [ numeric_value ] , [ "/" , numeric_value ] , "*" ,
               ( "{" , { transform } , "}" | "[" , { transform } , "]" ) ,
               repeat_target ;
repeat_target = shape | repeat | command | rule_ref ;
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
| `cameratarget` | one identifier |
| `cellsize` | one positive number |
| `center` | none |
| `duration` | one number |
| `fov` | one number or numeric reference in degrees, 1 through 179 |
| `fps` | one positive number |
| `rigidchecks` | `strict` or `relaxed` |
| `maxiter` | one positive integer |
| `evalmode` | `bfs` or `dfs` |
| `hashsize` | one integer |
| `linerule` | one identifier |
| `lightrule` | one identifier |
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

SPEC-1010 preserves the original spelling of BEZIERTO for exact rule shadowing.

`BALL`, `VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `MOVETO`, `ALINETO`, `AMOVETO`,
`LIGHT`, `CLOSE`, `CAP`, `BEZIERTO`, `FRAME`, `NEWLINE`, `PUSH`, `POP`, `RESET`, `HASH`,
`FACENORMALS`, `WORLDTRANSFORM`, `SQRDIR`, `DEBUG` (case-insensitive). A previously declared
isosurface name is also accepted as a command and is preserved
case-sensitively (`spec/0080`).

`LINETO` and `ALINETO` MAY carry an explicit line-profile selector written as
`(NAME)` or `(profile(NAME))` before an optional body (`SPEC-0126`). No other command accepts this
selector.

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

- `shape`/`path` aliases for `rule`; `cached rule`.
- `namespace` and `function` declarations; `program { ... }` shader blocks.
- Additional directives: `maxdepth`, `stacksize`, `buffersize`, `updatedelay`,
  `randseed`, `camerafov`, `cameranearplane`, `camerafarplane`, `cameramode`,
  `audiorule`, and the `weight`/`color`/`global` name-remapping directives.
- `uniform` rule/property reference form (only numeric vectors are in v1).
- Selector strategies `color`, `scale`, and `function`, and their arguments.
- Transform aliases/extras: `r`/`rotate`, `pitch`, `yaw`, `roll`, `flip`/`f`,
  `fx`, `fy`, `fz`, `down`, `up`, `left`, `right`, `rollleft`, `rollright`, `w`,
  and globals `i`/`j`/`k`/`l`. `fps` is a rule/scene attribute, not a transform.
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
  drawable (`spec/0040`, `EVAL-R009`). A `Command` AST node MAY carry
  `profile?: string` for the `LINETO`/`ALINETO` selector defined by
  `SPEC-0126`.
- A rule declaration whose name matches a built-in drawable
  case-insensitively is `LANG-E015` unless the profile command permits
  exact procedural rule shadowing as in SPEC-1010. Track bindings never shadow built-ins.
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
| `LANG-E011` | Duplicate selector or singleton directive declaration |
| `LANG-E012` | Invalid numeric literal |
| `LANG-E013` | Invalid directive/property value or arity |
| `LANG-E014` | Unexpected or missing token |
| `LANG-E015` | Rule name collides case-insensitively with a built-in drawable |
| `LANG-E016` | Invalid expression binding, composition or use (SPEC-1160, SPEC-1180) |

- Empty input is a valid empty program.
- Diagnostics carry a `Span`; multiple diagnostics MAY be returned for one parse.
- `LINETO()` and an unterminated profile selector are `LANG-E014`; a profile
  selector on any other command or rule reference is `LANG-E009`.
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
- A non-positive or non-integer `maxiter` value, or a non-positive `fps` value,
  is `LANG-E013`. Repeat counts/totals are validated during lowering
  (`spec/0035`); invalid counts/totals are lowering diagnostics.
- `fps` used in a shape body is `LANG-E009` because it is a rule/scene
  attribute, not a transform.

## Acceptance Criteria

Given `rigidchecks relaxed` or `rigidchecks strict`, parsing produces the named identifier. Given `rigidchecks off`, parsing fails with LANG-E013 at the value.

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

Given `8/8*[rz 360] VERTEX{x 1}`
When it is parsed
Then the repeat node records 8 iterations, a divisor of 8, include-zero, the
transform list, and the `VERTEX` target

Given `rule spiralring * ringpath : firstspiral { SLINETO }`
When it is parsed
Then the rule records an iterate clause for `ringpath` and an attach clause for
`firstspiral`, in source order

Given `fps 24` and `rule R fps 30 { VERTEX }`
When they are parsed
Then both rates are recorded; `rule R { fps 30 }` is `LANG-E009`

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

LANG-R033 — `test/conformance/language/rigidchecks.test.ts` covers both modes and bad values.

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
| LANG-R018 | `test/conformance/language/repeats.test.ts` — `[LANG-R018] ...` |
| LANG-R019 | `test/conformance/language/iterators.test.ts` — `[LANG-R019] ...` |
| LANG-R020 | `test/conformance/language/track-rate.test.ts` — `[LANG-R020] ...` |
| LANG-R021 | `test/conformance/language/track-rate.test.ts` — `[LANG-R021] ...` |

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

The legacy grammar supports substantially more than v1: additional directives,
selector strategies, transform aliases, and namespace/function declarations. All
remaining extras are listed under **Deferred grammar (not v1)**. Rule iterator
clauses and repeat expressions are now in scope. Unlike legacy, `fps` is a
per-track constant rate (`LANG-R020`), not an accumulating transform.

The legacy tokenizer is permissive in places (e.g. implicit defaults). The new
grammar documents each default explicitly; divergences are recorded here when
discovered.

## Open Questions

- When (if ever) to add `namespace`/`function` declarations and the
  `shape`/`path` aliases.
- Whether the `uniform` rule/property reference form is needed.
- Whether strings should be accepted in any v1 grammar position.

### Surface material authoring and transport

SPEC-0200 adds the case-insensitive reserved MATERIAL shape item with named
properties and numeric parameter references. Its grammar, MAT diagnostics and
context rules are defined there; RGBA/weight transforms are unchanged.

## Changelog

- 2026-12-30 — Align with SPEC-1060 live quaternion parameters for externally driven rigid rotations.

- 2026-12-29 — Cross-reference SPEC-1320 named spatial invocations.

- 2026-12-27 — SPEC-1190 adds contextual variadic planar operations to one-line profile bindings.

- 2026-12-27 — SPEC-1180 — Add profile bindings and inline profile selectors.

- 2026-12-27 — SPEC-1170 — Extend track_rhs with nested stages and connect calls.

- 2026-12-27 — SPEC-1160 — Add one-line named track expressions.

- 2026-12-26 — SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

- 2026-12-26 — SPEC-1130 adds the contextual shared rule modifier for invariant local geometry.

- 2026-12-25 — SPEC-1070 — Accept fov as a single numeric directive in degrees.

- 2026-12-25 — SPEC-1060. Allow the contextual live modifier after param.

- 2026-12-23 — SPEC-1030. Allow resample(PATH, intervals) as an iterator operand, including inside a component selector.

- 2026-12-23 — SPEC-1020. Extend rule references with sample calls and rule headers with cyclic.

- 2026-12-22 — SPEC-1010. Extend command with the BEZIERTO production and exact rule shadowing.

- 2026-12-21 — Add top-level material declarations and named shape uses under SPEC-0970.

- 2026-12-18 — Support component selection on iterator operands under SPEC-0910.

- 2026-12-18 — Extend connections with closest-point projection under SPEC-0900.

- 2026-12-17 — Extend track composition with distance constraints under SPEC-0890.

- 2026-12-17 — Extend track composition with inverse clauses under SPEC-0880.

- 2026-12-17 — Extend rules with optional timed spline tracks under SPEC-0870, keeping ordinary FRAME and playback unchanged.

- 2026-12-15 — Implemented and verified the rigidchecks amendment with tagged conformance tests, Node 24 library checks and WebGL2 pose captures.

- 2026-12-15 — Amendment approved under ADR-0009 after self-review and independent review. Define explicit scene consent for relaxing swept triangle checks.

- 2026-11-28 — Recorded SPEC-0200 material authoring/storage integration; shading
  remains a separate delivery. Existing material-free semantics are preserved.

- 2026-11-22 — Extend with native BALL under SPEC-0210, preserving existing
  non-BALL layouts/behavior and raster/STL fallback compatibility.

- 2026-11-17 — Verified after implementing the `SPEC-0126` multiple line-profile amendments.

- 2026-11-17 — Defined `profile_command` case handling and rejected selectors on declared isosurfaces.

- 2026-11-16 — Added the dedicated `profile_command` production and AST
  `Command.profile` for `LINETO(NAME)` / `ALINETO(NAME)` selectors from
  `SPEC-0126`; status moved to `In review` until implementation.

- 2026-11-16 — Documented the `LINETO(NAME)` / `ALINETO(NAME)` profile selector
  syntax from `SPEC-0126`.

- 2026-11-15 — Added `CLOSE` and `CAP` as profile-marker commands for
  `SPEC-0125`. They are inert in ordinary geometry/light/camera execution.

- 2026-11-15 — Added `cameratarget` as a program directive for scene-camera
  look-at targets. Verified with tagged camera-target tests; `npm run check` is
  green.

- 2026-11-15 — Added `lightrule` as a program directive and `LIGHT` as a built-in
  command for `SPEC-0115` rule-defined lights. Verified with tagged lighting
  tests; `npm run check` is green.

- 2026-11-15 — Un-deferred legacy iteration: added `LANG-R018` (repeat
  expressions), `LANG-R019` (iterator clauses), `LANG-R020` (`fps`) and
  `LANG-R021` (`maxiter`). `LANG-R003`/`R004` now include these constructs;
  `fps` is a rule/scene attribute, not a transform. Verified with tagged
  `LANG-R018`–`LANG-R021` parser tests and the iteration/track end-to-end
  suites; `npm run check` is green.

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


## Compound profile extension (SPEC-0300)

[SPEC-0300](0300-compound-line-profiles.md) adds scoped CONTOUR bodies and optional
LineProfile.contours: readonly { points: readonly LineProfilePoint[]; closed: boolean }[].
When present, legacy points is empty and closed is false; cap is profile-wide.
Single-contour streams and existing profile selection remain unchanged.

Changelog: 2026-11-29 — Approved additive compound-profile extension under ADR-0009;
SPEC-0300 owns its grammar, validation, evaluation and geometry requirements.


## Font profile resources (SPEC-0310)

[SPEC-0310](0310-font-profile-resources.md) adds GLYPHS string arguments and host
font resources. Evaluated outlines use the same compound-profile representation.
For empty glyph-only output it normalizes CAP to false, overriding the empty
compound CAP error. Previous profile syntax and contour semantics remain valid.

Changelog: 2026-11-29 — Approved additive font integration under ADR-0009.

## Two rail profile syntax

Approved [SPEC-0330](0330-two-rail-profiles.md) adds scoped RAILWARP and
UVRECT commands, metadata and planar profile deformation. Existing GLYPHS,
contour and additive attribute behavior outside that scope remains unchanged.

Changelog: 2026-11-30 — Approved additive SPEC-0330 integration under ADR-0009.

## Explicit continuation amendment

Approved SPEC0350 adds optional continuation:boolean on Command/Repeat metadata
and backslash prefix syntax. It overrides unconditional call isolation only by
explicit adoption of preceding exit state; BFS chains execute locally in DFS.

Changelog: 2026-11-30 — Approved additive continuation contract under ADR-0009.

- 2026-12-02 — Approved SPEC-0430 extension under ADR-0009 after self-review, including the zero-length bevel exception and optional metadata.

- 2026-12-02 — SPEC0440 compound bevel extension approved under ADR-0009 after self-review and Verified after independent review, numeric/font/browser witnesses and full909-test pass. Existing syntax/metadata unchanged; compound rejection superseded for safe topology-preserving offsets.

- 2026-12-03 — Approved SPEC0450 optional permissive extension under ADR-0009 after self-review, following explicit owner request; strict requirements remain for omitted/false.

- 2026-12-03 — SPEC0450 optional permissive extension Implemented and Verified after independent reviews, strict regressions, full913-test pass and actual .02 plaque/browser artifacts witness.

- 2026-12-03 — Approved SPEC0460 clipped-join extension under ADR-0009 after self-review.

- 2026-12-03 — SPEC0460 optional miterlimit extension Implemented and Verified after independent reviews, full check917pass plus final hole regression/typecheck/lint and browser comparison.

- 2026-12-03 — Approved SPEC0470 edge-collapse MVP under ADR-0009 after self-review; previous mode fixtures remain separately tested.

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
