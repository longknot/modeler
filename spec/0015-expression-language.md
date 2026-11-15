---
id: SPEC-0015
title: Expression Language
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0015 — Expression Language

## Summary

Defines the small, sandboxed arithmetic expression sublanguage used in
`{function ...}` bodies (isosurfaces and future expression slots): numeric
literals, variables `x`/`y`/`z`, arithmetic operators, and a whitelisted function
set.

## Motivation

Legacy evaluates user expressions per grid sample with an embedded C-like parser.
We isolate a small, total arithmetic language with a fixed whitelist so
expressions are deterministic, serializable, and safe to evaluate.

## Goals and Non-goals

**Goals**

- A small, total arithmetic expression language with documented precedence.
- A fixed identifier/function whitelist; unknown names are errors.
- Deterministic IEEE-754 evaluation, source spans, and coded errors.
- An AST that can be stored in the IR (no compiled functions in the IR).

**Non-goals**

- Statements, assignment, control flow, closures, or user-defined functions.
- Strings, booleans, arrays, objects, or comparison/logical/conditional operators.
- Mathematical constants `pi`/`e` in v1 (use literals such as `acos(-1)` or
  `exp(1)`; revisit later).
- General JavaScript/Python compatibility.
- The time variable `t` in v1 (deferred with `ANIM`, ADR-0005).

## Terminology

| Term | Meaning |
| --- | --- |
| Expression | An arithmetic AST over `x`, `y`, `z` and constants. |
| Environment | The values bound to `x`, `y`, `z` at evaluation time. |
| Whitelist | The closed set of allowed variables and functions. |
| Primitive | A literal, variable, call, or parenthesised expression. |

## Requirements

- **EXPR-R001** (MUST) The parser MUST accept integer, decimal (including a
  leading dot), and exponent numeric literals.
- **EXPR-R002** (MUST) The parser MUST support unary `+`/`-`, binary `+`, `-`,
  `*`, `/`, `%`, right-associative exponent `^`, and parentheses, with the
  precedence and associativity defined below.
- **EXPR-R003** (MUST) The evaluator MUST support exactly the variables `x`, `y`,
  and `z`; any other bare identifier MUST produce `EXPR-E002`.
- **EXPR-R004** (MUST) The evaluator MUST support exactly the whitelisted
  functions `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `exp`, `log`,
  `sqrt`, `abs`, `pow`, `min`, `max`, `floor`, `ceil` with the fixed arities in
  the table below; unknown functions MUST produce `EXPR-E002` and wrong arity
  `EXPR-E003`.
- **EXPR-R005** (MUST) Evaluation MUST be pure and deterministic: it MUST NOT
  read globals, perform I/O, use randomness, or depend on wall-clock time, and
  MUST return an IEEE-754 double.
- **EXPR-R006** (MUST) `parseExpression` MUST return diagnostics as values with
  spans and stable `EXPR-E###` codes; it MUST NOT throw for malformed source.
- **EXPR-R007** (SHOULD) The expression parser SHOULD share the tokenizer with
  the grammar parser (ADR-0004) and preserve source spans on every node.

## Grammar and Interface

```ebnf
expression     = additive ;
additive       = multiplicative , { ( "+" | "-" ) , multiplicative } ;
multiplicative = unary , { ( "*" | "/" | "%" ) , unary } ;
unary          = ( "+" | "-" ) , unary | power ;
power          = primary , [ "^" , unary ] ;   (* right-associative *)
primary        = number | variable | call | "(" , expression , ")" ;
call           = function , "(" , [ expression , { "," , expression } ] , ")" ;
variable       = "x" | "y" | "z" ;
function       = whitelist ;
```

### Precedence (highest to lowest)

| Level | Operators | Associativity |
| --- | --- | --- |
| 1 | calls, parentheses | — |
| 2 | `^` | right |
| 3 | unary `+`, `-` | right |
| 4 | `*`, `/`, `%` | left |
| 5 | `+`, `-` | left |

`^` binds tighter than unary `-`, so `-2^2 = -(2^2)`; the right operand of `^`
is a unary expression, so `2^-3` is valid.

Consequences: `-2^2` parses as `-(2^2) = -4`; `2^3^2 = 2^(3^2) = 512`;
`(-2)^2 = 4`.

### Function arity (v1)

| Function(s) | Arity |
| --- | --- |
| `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `exp`, `log`, `sqrt`, `abs`, `floor`, `ceil` | 1 |
| `atan2`, `pow`, `min`, `max` | 2 |

`min`/`max` are binary in v1; variadic forms are deferred. `atan2(y, x)` matches
`Math.atan2` argument order.

### Lexical forms

Expressions use the shared tokenizer (`spec/0010`): numeric literals per its
`numeric` rule, with unary `+`/`-` handled by the grammar, and `//` plus
`/* ... */` comments. Identifiers other than `x`, `y`, `z`, and the whitelisted
function names are errors. `pi` and `e` are not identifiers in v1.

```ts
export interface ExpressionSpan {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

export interface ExprDiagnostic {
  readonly code: string; // e.g. "EXPR-E002"
  readonly message: string;
  readonly span: ExpressionSpan;
}

export type ExprNode = /* discriminated union: number | variable | unary | binary | call */;

export type ExpressionResult =
  | { readonly ok: true; readonly ast: ExprNode; readonly diagnostics: [] }
  | { readonly ok: false; readonly ast: null; readonly diagnostics: ExprDiagnostic[] };

export function parseExpression(source: string): ExpressionResult;

export interface Environment {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function evaluateExpression(ast: ExprNode, env: Environment): number;
```

## Semantics

- Numbers are IEEE-754 doubles. `^` and `pow` use `Math.pow` semantics.
- `%` uses JavaScript remainder semantics (sign of the dividend).
- `log` is the natural logarithm; `atan2(y, x)` matches `Math.atan2`.
- Division by zero and overflow yield `Infinity`/`NaN` per IEEE-754; the
  expression evaluator does not throw. Consumers (e.g. isosurfaces) decide how to
  treat non-finite results (`spec/0080-isosurfaces.md`).
- Whitespace, `//` line comments, and `/* ... */` block comments are
  insignificant.
- Evaluation is a pure function of the AST and the environment.
- Expression nesting is capped at 256 across parenthesized, unary, power, and
  call nesting; deeper input returns `EXPR-E007` rather than overflowing the call
  stack. Flat binary chains (`1+1+…`) are not counted by this cap; the evaluator
  processes them iteratively, so long flat chains do not overflow the call stack.
- `t` is not a v1 variable; time-dependent expressions are deferred with `ANIM`
  (ADR-0005).
- `pi` and `e` are not defined; they produce `EXPR-E002`. Use numeric literals or
  expressions such as `acos(-1)` / `exp(1)`.
- `min`/`max` accept exactly two arguments in v1; other arities are `EXPR-E003`.
- `%` and `^` are part of v1; comparison, logical, and conditional operators are
  not.

## IR Mapping

The expression AST is embedded in the IR as structured nodes (never compiled
functions), satisfying `IR-R001`. The isosurface evaluator (`spec/0080`) supplies
the environment per grid sample. Transform values are numeric literals, not
expressions, in v1 (`spec/0010`).

## Errors and Edge Cases

`parseExpression` never throws for malformed source. Frozen `EXPR` range:
`EXPR-E001`–`EXPR-E099`.

| Code | Meaning |
| --- | --- |
| `EXPR-E001` | Unexpected token |
| `EXPR-E002` | Unknown identifier or function |
| `EXPR-E003` | Wrong function arity |
| `EXPR-E004` | Invalid numeric literal |
| `EXPR-E005` | Trailing tokens after a complete expression |
| `EXPR-E006` | Empty expression |
| `EXPR-E007` | Expression nesting depth exceeded (limit 256) |

- Empty/whitespace-only input → `EXPR-E006`.
- Evaluation of a well-formed AST never fails; non-finite results are values.

## Acceptance Criteria

```gherkin
Given the expression "1 + 2 * 3"
When it is evaluated
Then the result is 7

Given the expression "2 ^ 3 ^ 2"
When it is evaluated
Then the result is 512

Given the expression "-2 ^ 2"
When it is evaluated
Then the result is -4

Given the expression "sqrt(x*x + y*y + z*z)" at x=1, y=2, z=2
When it is evaluated
Then the result is 3

Given the expression "foo(x)"
When parseExpression runs
Then it returns ok=false with EXPR-E002

Given the expression "pow(x)"
When parseExpression runs
Then it returns ok=false with EXPR-E003

Given the expression "pi"
When parseExpression runs
Then it returns ok=false with EXPR-E002

Given the expression "min(1, 2, 3)"
When parseExpression runs
Then it returns ok=false with EXPR-E003
```

## Test Plan

| Requirement | Test |
| --- | --- |
| EXPR-R001 | `test/conformance/expressions/lexing.test.ts` — `[EXPR-R001] ...` |
| EXPR-R002 | `test/conformance/expressions/operators.test.ts` — `[EXPR-R002] ...` |
| EXPR-R003 | `test/conformance/expressions/variables.test.ts` — `[EXPR-R003] ...` |
| EXPR-R004 | `test/conformance/expressions/functions.test.ts` — `[EXPR-R004] ...` |
| EXPR-R005 | `test/conformance/expressions/evaluation.test.ts` — `[EXPR-R005] ...` |
| EXPR-R006 | `test/conformance/expressions/diagnostics.test.ts` — `[EXPR-R006] ...` |
| EXPR-R007 | `test/conformance/expressions/token-stream.test.ts` — `[EXPR-R007] ...` |

## Parity Notes

Legacy supports a broader expression surface (including constructs outside this
arithmetic subset). Adopting a closed arithmetic language with a whitelist is an
intentional divergence for sandboxing and determinism.

Parity validation of function semantics (notably `log`, `atan2`, and `%`) is
**pending**: the parity harness is a phase-2 stub (`scripts/parity.ts`). No
divergences are known yet; record any discovered differences here when parity
work begins.

## Open Questions

- Whether to add `pi`/`e` constants in a later revision.
- Whether `min`/`max` should become variadic in a later revision.
- Whether comparison/logical operators will ever be needed (e.g. for
  conditionals).

## Changelog

- 2026-11-15 — Verified: independent conformance review passed; isosurface
  function-body parsing plus fixtures/golden AST snapshots provide end-to-end
  evidence.
- 2026-11-15 — Verification fixes round 2: iterative evaluation for long flat
  binary chains; added precedence, boundary, whitelist, and `EXPR-E004` tests.
- 2026-11-15 — Verification fixes: corrected the precedence table (`^` above
  unary), documented the flat-chain caveat and pending parity validation, and
  expanded test coverage.
- 2026-11-15 — Verification fixes: added `EXPR-E007` and a 256-level nesting cap
  covering parentheses, unary, power, and calls; removed reliance on stack
  overflow.
- 2026-11-15 — Implemented: shared-token expression parser and evaluator with
  tagged conformance and property tests.
- 2026-11-15 — Approved.
- 2026-11-15 — Review pass: resolved open questions (no `pi`/`e`, binary
  `min`/`max`, `%` and `^` stay, no comparison/logical operators), added the
  function-arity table and lexical notes.
- 2026-11-15 — Recorded that `t` is deferred with `ANIM` (ADR-0005).
- 2026-11-15 — Created (decision #1: dedicated expression spec with a closed
  arithmetic language and whitelist).
