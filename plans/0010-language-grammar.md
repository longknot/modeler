# Plan — SPEC-0010 (Language Grammar) + SPEC-0015 (Expressions)

Status: implemented (pending independent verification). Specs:
`0010-language-grammar.md` and `0015-expression-language.md` (Implemented).

## Scope

Implement the pure `src/language/` layer: shared tokenizer, expression parser and
evaluator, recursive-descent grammar parser, AST, diagnostics. No preprocessor,
no IR lowering, no rendering.

## Requirement → task → test

| Requirement | Task | Test |
| --- | --- | --- |
| LANG-R001 | tokenizer + spans | `test/conformance/language/tokenizer.test.ts` |
| LANG-R002 | parser diagnostics + spans | `test/conformance/language/parser-errors.test.ts` |
| LANG-R003 | rule parsing (weight, shapes) | `test/conformance/language/rules.test.ts` |
| LANG-R004 | directive/selector/isosurface parsing | `test/conformance/language/directives.test.ts` |
| LANG-R005 | expression-body parsing | `test/conformance/language/expression-bodies.test.ts` |
| LANG-R006 | `@` directive rejection | `test/conformance/language/deferred-directives.test.ts` |
| LANG-R007 | transform keys/defaults/units/array refs | `test/conformance/language/transforms.test.ts` |
| LANG-R008 | value diagnostics (no throw) | `test/conformance/language/diagnostics.test.ts` |
| LANG-R009 | strict v1 scope | `test/conformance/language/v1-scope.test.ts` |
| LANG-R010 | comments + lexical forms | `test/conformance/language/lexical.test.ts` |
| LANG-R011 | case-sensitivity rules | `test/conformance/language/case-sensitivity.test.ts` |
| LANG-R012 | deferred constructs rejected | `test/conformance/language/deferred-grammar.test.ts` |
| EXPR-R001 | numeric literals | `test/conformance/expressions/lexing.test.ts` |
| EXPR-R002 | operators + precedence | `test/conformance/expressions/operators.test.ts` |
| EXPR-R003 | variables | `test/conformance/expressions/variables.test.ts` |
| EXPR-R004 | whitelist + arity | `test/conformance/expressions/functions.test.ts` |
| EXPR-R005 | pure deterministic eval | `test/conformance/expressions/evaluation.test.ts` |
| EXPR-R006 | expression diagnostics | `test/conformance/expressions/diagnostics.test.ts` |
| EXPR-R007 | shared tokenizer/spans | `test/conformance/expressions/token-stream.test.ts` |

## Ordered tasks

1. Add `LANG-E013` (directive value/arity) and `LANG-E014` (unexpected/missing
   token) to the spec registry.
2. `src/language/token.ts`, `diagnostics.ts`, `units.ts`, `ast.ts`.
3. `src/language/lexer.ts` (comments, identifiers, numbers, strings, directives,
   punctuation, spans).
4. `src/language/expression.ts` (Pratt parser + evaluator; shares tokens).
5. `src/language/parser.ts` (program, rules, shapes, transforms, commands,
   selectors, directives, isosurfaces; deferred-construct rejection).
6. `src/language/index.ts` exports.
7. Test helper + the 19 test files above.
8. `npm run typecheck`, `lint`, `test`, `lint:specs`, `traceability`, `check`.

## Key implementation decisions

- Single token stream for grammar and expressions (ADR-0004).
- Diagnostics are returned as values; internal `ParseFailure` is caught at the
  public boundary (`parse`, `parseExpression` never throw for bad source).
- Directives are line-terminated: values must be on the directive's line.
- Commands case-insensitive; directives/strategies/units lowercase and
  case-sensitive; transform keys case-sensitive.
- Rotation transforms resolve to radians using the current angle mode (default
  `degrees`), set by `angle`.
- Deferred constructs fail with `LANG-E009` (`@` → `LANG-E006`).
- Nesting cap: 256 brace-delimited blocks.

## Definition of Done

- All 19 requirement tests tagged `[AREA-RNNN]` and passing.
- `npm run check` passes; traceability shows 19 covered.
- Specs remain `Approved`; no behavior outside them.
