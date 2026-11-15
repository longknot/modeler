# 0004 — Hand-written parser implementation strategy

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0010-language-grammar.md`, `spec/0030-ir.md`
- **Related ADRs:** `0002-authoring-strategy.md`,
  `0003-grammar-scope-and-preprocessor-deferral.md`

## Context

We need to parse the `.mdg` grammar (ADR-0003: the grammar yes, the legacy corpus
no; the preprocessor is deferred). `spec/0010-language-grammar.md` requires:

- source spans on every AST node and stable `LANG-E###` error codes;
- discriminated-union AST types under TypeScript strict mode;
- determinism and a pure, DOM/GL-free language layer;
- good diagnostics, since the language is authored by hand.

The grammar is small, line/block-oriented, and LL-friendly: program directives,
`rule NAME [weight] [*] { ... }`, transforms with units, selectors, commands, and
one C-like expression sublanguage. Only the expression part is non-trivial.

We evaluated parser generators, combinators, and toolkits (`chevrotain`,
`peggy`, `ohm-js`, `nearley` + `moo`, `parsimmon`, `arcsecond`, `antlr4ts`,
`lezer`, `tree-sitter`) and expression-only helpers (`jsep`).

## Decision

1. **Hand-write the tokenizer** as a small streaming lexer producing tokens with
   `kind`, text/value, and `{ start, end, line, column }` spans.
2. **Hand-write a recursive-descent parser** for the program/rule/transform/
   selector/command grammar.
3. **Hand-write a Pratt (precedence-climbing) expression parser** that shares the
   same token stream; no re-lexing, no second grammar.
4. **Zero runtime dependencies** in `src/language/`. Errors are returned as values
   with spans and `LANG-E###` codes, not thrown strings.
5. **`fast-check` is a dev-only dependency** for property tests (added when parser
   implementation starts), alongside golden AST snapshots and error-code tests.
6. **Editor-grade incremental parsing is out of scope.** Lezer or tree-sitter may
   be introduced later for the editor milestone, isolated from the core parser;
   the evaluator must never depend on them.

## Alternatives considered

- **`chevrotain`** — strongest diagnostics and error recovery, but ~1.2 MB, a
  runtime dependency, and considerably more machinery than this grammar needs.
  Revisit only if error recovery or parse performance becomes a hard requirement.
- **`peggy`** — pleasant PEG grammar, emits a zero-runtime-dependency parser.
  Weaker span/error quality and harder grammar debugging. A viable fallback if we
  later prefer a declarative grammar file.
- **`ohm-js`** — expressive grammars and good errors, but heavy (~2.1 MB) and a
  runtime dependency. Not warranted.
- **`nearley` + `moo`** — flexible Earley parsing, but overkill for an LL-friendly
  grammar, with poorer error UX and less active maintenance.
- **`parsimmon` / `arcsecond`** — ergonomic combinators, but slower and awkward
  for precise spans and contextual errors.
- **`antlr4ts`** — heavy (~3 MB), `0.5.0-alpha`, external toolchain. Rejected.
- **`lezer` / `tree-sitter`** — excellent for editor incrementality and
  highlighting, but unnecessary for evaluation. Deferred to the editor milestone.
- **`jsep`** — tiny expression parser, but our own Pratt parser keeps the
  whitelist, spans, and evaluator boundary under direct control.

## Consequences

**Positive**

- Full control over spans, error codes, and AST shape, matching the spec.
- No runtime dependency; small bundle; embeddable library.
- One token stream for grammar and expressions; lower complexity overall.
- Deterministic, pure, and easy to unit/property test.
- Expression sandboxing (whitelisted identifiers/functions) stays under our
  control for the isosurface evaluator.

**Negative**

- We own lexer/parser code and its maintenance.
- No generated grammar artifact; the EBNF in `spec/0010` remains the source of
  truth and must stay in sync.
- Risk of subtle parsing bugs; mitigated by golden AST snapshots, error/span
  tests, `fast-check` properties, and spec/conformance review.
- If the grammar grows substantially, we may need to revisit (amend or supersede
  this ADR) with `peggy` or `chevrotain`.

## Follow-ups

- Add `fast-check` as a dev dependency when parser work begins.
- Document the expression precedence table in `spec/0010-language-grammar.md`.
- Implement under `src/language/` per the `language-grammar` skill, TDD with
  `[LANG-RNNN]` tests.
- Keep Lezer/tree-sitter out of `src/language/`; introduce them only in the
  editor milestone if needed.
