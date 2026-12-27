---
name: language-grammar
description: Work on the .mdg tokenizer, parser, and AST. Use when implementing or changing grammar, rules, transforms, selectors, expression syntax, AST nodes, or parser error messages.
---

# Language grammar

Owns `src/language/` and `spec/0010-language-grammar.md`.

**Compatibility scope (ADR-0003).** Target the `.mdg` grammar, not the legacy
corpus. Do not try to compile every file in `../modeler/models/`; author small,
isolated fixtures in `test/fixtures/models/`. The text preprocessor is
superseded (ADR-0008): `@...` directives are rejected (`LANG-E006`), and
parameters/presets/modules are semantic features in
`spec/0025-parameters-and-modules.md`.

Expressions are specified separately in `spec/0015-expression-language.md`; the
parser should parse `{function ...}` bodies into that AST using the same token
stream. Parse errors are returned as values with `LANG-E###` or `EXPR-E###` diagnostics.

SPEC-0890. Lowercase `: connect(guide, radius)` is a contextual suffix on an
existing iterator. Preserve its span and order, resolve parameter radii during
lowering and reject negative lengths.

SPEC-0900. For `: connect(guide)` omit radius from the AST and IR. A comma requires a numeric value. Preserve explicit zero.

SPEC-0910. Allow rotation(T), position(T), scale(T), color(T) and weight(T) as contextual iterator operands after optional ~. Preserve bare identifiers. Store the selector in component and the source identifier in name.

SPEC-1010 adds BEZIERTO for profiles. Preserve command spelling for exact
rule shadowing. Keep six numeric arguments plus an optional segment count
with spans. Bind parameters during lowering.

SPEC-1020. Parse contextual sample(NAME, [reverse] numeric_value) as a rule command with sample metadata. Preserve its span and allow cyclic after fps, before spline or animation mode.

SPEC-1030. Allow resample(PATH, count) directly or inside one component selector. Preserve the count span and require a positive safe integer after numeric parameter binding.

SPEC-1060. Parse contextual `live` after `param`. A rotation followed by `s $Size` starts a scale transform at `s`.

SPEC-1070. Parse fov as one numeric operand at scene scope. Validate the value and any live range in degrees regardless of angle mode.

SPEC-1130. Parse lowercase `shared` in the rule header only. It implies
`rigid` and allows explicit `rigid` in either order. Preserve ordinary
identifiers named shared. Reject weights, iterators and timing modifiers.

SPEC-1150. Parse lowercase `as` contextually after an import string. Keep
the optional simple alias in the import AST and span. Preserve dotted
identifiers and parameter references for semantic binding.

SPEC-1160. Parse one-line track declarations as TrackExpression.
Keep binding and track spans.
Chained names lower to existing iterator operands in resample, component,
inverse order. Preserve existing inline syntax.

SPEC-1170. Parse nested operations in one-line track declarations.
Each connect has a driver, guide and optional radius. Preserve the spans
of driver and guide names, numeric operands and links. Keep inline
iterator grammar separate. Use MAX_TRACK_LINKS for nesting.

SPEC-1180. Parse `rule NAME = profile(OUTLINE)` as ProfileExpression with
its source span. Inline `LINETO(profile(OUTLINE))` and ALINETO reduce to
ordinary selectors. Bare aliases inherit their kind during binding.

SPEC-1190. Parse union, intersect, difference and xor as contextual
calls in one-line profile bindings. Require two or more operands and
at most 64 nested operations. Bare operands reference profile bindings.

SPEC-1260. Bind solid(RULE) and bare solid names in the same expression
grammar. Infer each Boolean domain from its operands. Solid union,
intersect and difference are binary. Reject mixed domains and solid xor.

## Approach

- Grammar is specified in EBNF in the spec **before** code. The spec is the
  authority; the Pascal parser is only a reference.
- Pipeline: `source -> tokenizer -> parser -> AST`; parameters/presets/modules
  are parsed as declarations, not expanded textually.
- Hand-written recursive-descent parser with explicit precedence climbing for
  expressions. No parser generator unless the spec justifies it.
- Every AST node has a `kind` discriminant and precise source spans
  (`{ start, end, line, column }`) for diagnostics.

## Conventions

- Pure functions; the parser never touches DOM, WebGL, or globals.
- No `any`. Model the AST as discriminated unions; exhaustively switch on `kind`.
- Use `diagnostic.span.line`, `diagnostic.span.column` and a stable code. Never
  throw bare strings.
- The lexer scans source sequentially and returns tokens and diagnostics.

## Tests

- Golden AST tests: parse fixture -> snapshot the normalized AST.
- Error tests assert error code + location.
- Tag titles with `[LANG-RNNN]`.
- Keep fixtures in `test/fixtures/language/`.

## Checklist

- [ ] Grammar change reflected in spec EBNF + changelog.
- [ ] AST types updated, exhaustive switches compile.
- [ ] Snapshot + error tests added and tagged.
- [ ] No DOM/GL imports in `src/language/`.
