# 0008 — Replace the text preprocessor with semantic parameters and modules

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core
- **Related specs:** `spec/0020-preprocessor.md` (Superseded),
  `spec/0025-parameters-and-modules.md`, `spec/0010-language-grammar.md`
- **Related ADRs:** `0002-authoring-strategy.md`,
  `0003-grammar-scope-and-preprocessor-deferral.md`,
  `0005-ir-shape-versioning-and-v1-engine-scope.md`

## Context

The legacy preprocessor is a mini-C++ preprocessor mixing three concerns:

1. metadata (`@param`, `@preset`);
2. conditional compilation (`@define`, `@ifdef`, `@else`, `@endif`);
3. code generation/composition (`@import`, `@macro`/`@expand`, inline shaders).

Its textual `$param` substitution obscures semantics, makes source spans and
diagnostics unreliable, lets values change the grammar, and adds a third
language to maintain. ADR-0003 deferred it; the legacy corpus is not a
compatibility target. We now choose the replacement strategy.

## Decision

Adopt **semantic parameters and modules**; do **not** port a text preprocessor.

1. **No text preprocessor.** `@` directives remain rejected (`LANG-E006`).
2. **Typed parameters.** Parameters are declared with types (`int`, `float`,
   `bool`, `enum`), defaults, ranges, and enum items. Values are bound as typed
   data during lowering/evaluation; the source text is never rewritten.
3. **Typed presets.** Presets are named parameter-value sets, validated against
   their declarations.
4. **Semantic modules.** Imports are resolved through an injected resolver with
   cycle detection, source identity, and spans. No text inclusion.
5. **No compile-time conditionals in v1.** Replace `@ifdef` use with boolean
   parameters and runtime rule/selector logic. A narrow, separately specified
   compile-time construct may be added only if a real need emerges.
6. **Drop macros.** `@macro`/`@expand` are not carried forward. Programmatic
   generation belongs to the future TypeScript builder/IR, or to a real language
   feature if justified.
7. **Shaders are not preprocessor directives.** Keep built-in shaders with a
   host GLSL override (ADR-0006). Any inline shader declaration is a language
   feature for a future spec, not a preprocessor.
8. **Supersede SPEC-0020.** `0020-preprocessor.md` becomes `Superseded`;
   `0025-parameters-and-modules.md` owns parameters, presets, and modules.
9. **Optional legacy compatibility later.** If legacy `.mdg` content becomes
   important, implement a separate compatibility preprocessor/CLI that desugars
   into the semantic form. It must not enter the core library.

## Alternatives considered

- **Full legacy preprocessor.** Maximum content compatibility, but keeps the
  mini-CPP, textual injection, poor spans/tooling, and a third language.
  Rejected.
- **Minimal preprocessor** (params/presets, `@ifdef`, `@import`, no macros).
  Smaller, but still text substitution and conditional-compilation semantics.
  Rejected in favour of semantic features.
- **No parameters/modules at all.** Smallest core, but loses self-contained
  `.mdg` content and presets. Rejected.
- **Hybrid now.** Semantic core plus a legacy compatibility front-end. Deferred;
  build only if legacy content demand appears.

## Consequences

**Positive**

- One front-end language; no hidden grammar-changing substitution.
- Reliable spans/diagnostics across parameters and modules.
- Typed, validated parameter values; deterministic module resolution.
- Cleaner path to editor tooling and the TypeScript builder/IR.

**Negative**

- Diverges from legacy `.mdg` (`@macro`, `@expand`, `@ifdef`, `$param` textual
  substitution are not supported).
- Requires grammar additions (parameter/preset/module syntax) and a resolver
  interface.
- Legacy compatibility, if ever needed, requires a separate front-end.

## Follow-ups

- Draft, review, and approve `0025-parameters-and-modules.md`.
- Amend `0010-language-grammar.md` for the approved parameter/preset/module
  syntax; keep all other `@` directives rejected.
- Add `PARAM`/`MOD` areas, requirements, and conformance tests.
- Update the `preprocessor` skill to historical status and add a
  `parameters-and-modules` skill.
- Revisit a legacy compatibility CLI only if required.
