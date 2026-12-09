# 0013 — Explicit per-command line-profile selection

- **Status:** Accepted
- **Date:** 2026-11-16
- **Deciders:** owner, core
- **Related specs:** `spec/0125-linerule.md`, `spec/0010-language-grammar.md`,
  `spec/0030-ir.md`, `spec/0040-evaluator.md`, future multiple-profile spec
- **Related ADRs:** `0010-pass-local-evaluation-state.md`

## Context

`SPEC-0125` currently supports one global `linerule` and one optional
`CommandStream.lineProfile`. The legacy implementation also allowed a drawable
command to carry a rule name, for example `LINETO PROFILE { ... }`, so different
segments could use different profiles.

A bare identifier after a drawable is ambiguous in v2: `LINETO PROFILE { ... }`
can already be read as `LINETO` followed by a separate rule reference
`PROFILE { ... }`. Reusing that form would make the grammar dependent on
declaration order or require lookahead into rule semantics.

## Decision

1. **Use an explicit parenthesized profile selector** on profile-capable
   segment commands:

   ```mdg
   LINETO(PROFILE) { ... }
   ALINETO(ROUND_PROFILE) { ... }
   ```

2. **The selector is a rule name**, not an expression. It is matched
   case-sensitively against rule groups after lowering.

3. **The global `linerule NAME` remains the default.** An unqualified `LINETO`
   uses the global profile when one is declared, otherwise fixed-width quad
   geometry is retained.

4. **An explicit selector overrides the global default** for that segment only.
   It does not change the scene-wide `linerule`.

5. **Multiple distinct profiles may be referenced in one scene.** Evaluation
   count, ordering, IR representation, path behavior, and cap ownership are
   requirements for a follow-up spec, not this ADR.

6. **Initial scope is `LINETO` and `ALINETO`.** `SLINETO`, `BLENDTO`, and
   `AMOVETO` retain their existing behavior until profile alignment for them is
   specified.

7. **Malformed empty selectors such as `LINETO()` are rejected** by the grammar.
   Parenthesized selectors use token boundaries, so whitespace around the
   parentheses and name is insignificant.

## Alternatives considered

- **Legacy bare identifier: `LINETO PROFILE { ... }`.** Closest to the original
  syntax, but ambiguous with a following rule reference in v2. Rejected.
- **A scoped block: `linerule PROFILE { ... }`.** Suggests lexical scoping and
  changes the established global-directive meaning. Rejected.
- **Multiple global `linerule` directives.** Ambiguous (last-wins or a list),
  and cannot select profiles per segment. Rejected.
- **Profile selected only by path id.** Requires an extra path-to-profile
  directive and makes single-segment overrides awkward. Rejected.

## Consequences

**Positive**

- Profile choice is unambiguous at the drawable site.
- The global `linerule` remains a simple default.
- Different segments can use different closed/open/capped profiles.
- The syntax leaves room for future `SLINETO`/`BLENDTO` support.

**Negative**

- The grammar, AST, lowering, IR, and evaluator need additive profile fields.
- Path and cap semantics across profile changes need an explicit spec.
- `CommandStream.lineProfile` must be generalized or accompanied by a profile
  map while preserving current behavior.

## Follow-ups

- Draft and approve a follow-up spec covering `LANG`, `IR`, `EVAL`, and `GEO`
  requirements, errors, and tagged tests.
- Decide whether a path may change profiles between segments and whether caps
  are suppressed or owned by a single profile.
- Decide the additive IR shape: for example `lineProfiles` plus
  `segment.profile`, or an equivalent map.
- Keep `LINETO`/`ALINETO` as the initial implementation scope.
