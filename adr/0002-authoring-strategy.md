# 0002 — Keep the `.mdg` DSL over a shared IR, add a TS builder later

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0010-language-grammar.md`, `spec/0030-ir.md`

## Context

The legacy `.mdg` format is really three languages: a preprocessor, a
rule/shape/turtle language, and embedded expressions/GLSL. Existing models use
it heavily, and it keeps content as sandboxable data rather than executable
code. A pure TypeScript object API would be simpler but would discard all
existing models and change the security posture.

## Decision

Keep the `.mdg` DSL as the primary authoring front-end. Define a shared,
versioned IR (`spec/0030-ir.md`) from day one. The `.mdg` compiler lowers to the
IR, and a future TypeScript builder will target the same IR. The renderer and
evaluator consume only the IR.

Per sub-language policy:

- **Keep** the rule/shape/turtle language and transforms.
- **Simplify** the preprocessor; prefer real module imports over `@macro`.
- **Treat inline GLSL** as an advanced, optional feature rather than the default.

## Alternatives considered

- **TypeScript API only.** Lost all `.mdg` content and sandboxing; rejected.
- **DSL only, no IR.** Simpler initially but blocks future front-ends and couples
  the engine to the parser. Rejected.
- **Build both front-ends immediately.** More work before validation; deferred
  the TS builder until the IR is proven.

## Consequences

**Positive**

- Preserves existing models and content safety.
- Enables programmatic/visual front-ends without engine changes.
- Keeps concise generative idioms (weights, recursion, hashing).

**Negative**

- Must rebuild a non-trivial parser and maintain three sub-languages initially.
- IR design risk before the evaluator is fully understood.

## Follow-ups

- Freeze the EBNF in `spec/0010-language-grammar.md`.
- Decide the preprocessor simplification in `spec/0020-preprocessor.md`.
- Revisit a TypeScript builder after the IR round-trips real models.
