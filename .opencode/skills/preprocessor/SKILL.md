---
name: preprocessor
description: Historical legacy .mdg preprocessor directives, superseded by semantic parameters/modules (ADR-0008). Use only when studying legacy behavior, not for new work.
---

# Preprocessor

**Superseded (ADR-0008).** Do not implement this area. The text preprocessor is
replaced by semantic parameters, presets, and modules in
`spec/0025-parameters-and-modules.md`. `@` directives remain rejected
(`LANG-E006`). This skill is retained only for studying legacy behavior.

## Historical reference

Read `spec/0020-preprocessor.md` for the retired design. Use the read-only
`../modeler/` checkout when investigating actual Pascal behavior. Distinguish
historical proposals from observed behavior in parity notes.

## Current development

- Check `test/conformance/language/deferred-directives.test.ts` and SPEC-0010
  for directive rejection.
- Use the `parameters-and-modules` skill for declarations, presets and imports.
- Keep new fixtures isolated. Never add a text expansion pass or reactivate
  superseded PRE requirements as part of parity work.
