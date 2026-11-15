# 0003 — Grammar compatibility scope and preprocessor deferral

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0010-language-grammar.md`,
  `spec/0020-preprocessor.md`

## Context

The legacy corpus (`../modeler/models/*.mdg`) uses the full stack: preprocessor
directives, macros, conditionals, imports, inline shaders, and a broad set of
drawables. Migrating and compiling that corpus is a large, open-ended
compatibility target that would slow down the core language and evaluator.

We still want the DSL to be a real `.mdg` grammar — not an unrelated format —
and we want representative tests. But we do not need to preserve every legacy
file verbatim.

## Decision

1. **The DSL must parse `.mdg` grammars.** The syntax, rule/shape model,
   transforms, selectors, and draw commands remain `.mdg`-shaped.
2. **The legacy corpus is not a compatibility target.** Compiling or migrating
   all existing `.mdg` files is explicitly out of scope.
3. **Fixtures are first-class and isolated.** We author small, purpose-built
   `.mdg` files (inspired by the legacy models) to test each feature as it is
   added. Legacy copies are kept only as reference material.
4. **The preprocessor is deferred.** `@param`, `@preset`, `@ifdef`, `@ifndef`,
   `@else`, `@endif`, `@import`, `@macro`, `@expand`, and inline shader blocks
   are postponed until after the core language/evaluator/renderer path is
   working. v1 consumes preprocessor-free `.mdg` sources.

## Alternatives considered

- **Full legacy compatibility first.** Maximizes reuse but couples the rewrite to
  the most incidental, least valuable legacy features. Rejected.
- **Drop the `.mdg` grammar entirely.** Faster engine work but discards the
  language identity and the concise generative idioms. Rejected in ADR-0002.
- **Keep the preprocessor in v1.** Adds a second front-end and macro semantics
  before the core is proven. Rejected for sequencing reasons.

## Consequences

**Positive**

- Smaller, sharper v1 scope; features land with focused fixtures.
- No obligation to reproduce legacy quirks or corpus edge cases.
- Preprocessor can be designed later with better information.

**Negative**

- Some legacy models will not run until/unless support is added.
- Fixtures must be authored and maintained deliberately.
- `spec/0020-preprocessor.md` stays parked and may drift from legacy semantics.

## Follow-ups

- Author the first isolated fixtures alongside `spec/0010-language-grammar.md`.
- Preprocessor deferral was later resolved by ADR-0008: the text preprocessor is
  superseded by semantic parameters and modules (`spec/0025-parameters-and-modules.md`).
- If a legacy feature proves necessary, add a requirement to the relevant area
  spec rather than porting the corpus.
