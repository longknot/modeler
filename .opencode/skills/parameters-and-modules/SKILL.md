---
name: parameters-and-modules
description: Work on typed parameters, presets, and module resolution. Use when implementing param/preset declarations, parameter binding, validation, injected module resolvers, import cycles, or cross-module source spans.
---

# Parameters and modules

Covers `src/language/params.ts`, `src/language/lower.ts` and
`spec/0025-parameters-and-modules.md`.

SPEC-0025 is Verified. Maintain semantic binding and injected module resolution
under ADR-0008. The legacy text preprocessor is superseded.

SPEC-1060. Bounded live numeric declarations keep a binding on rigid transform operands. Keep the current pose separate from staged compile overrides and validate each patch against compiled live definitions.

SPEC-1070. The live camera accepts pose operands in one untargeted frame. Validate the entire live fov range in degrees. getLiveParams reads compiled defaults and patches independently of staged values.

SPEC-1140. Resolve named MDG resources through the prepared scene resolver.
Bind resolveParams settings to each imported source's own declarations after
checking uniqueness of qualified names. Validate scene defaults before caller overrides.
Keep module source, source IDs, import order and staged override semantics intact.

SPEC-1150. Flat imports share the current scope. An alias introduces a child
scope. Bind references in `src/language/namespaces.ts` using the source ID.
Keep resource settings local and runtime keys qualified. Preserve the
one-import-per-key rule even when different keys resolve to one URI.

SPEC-1160. Qualify track bindings, their sources and count parameters
in the declaring scope. Validate counts there even for unused bindings.

SPEC-1170. Qualify both sides of connected expressions and every radius
and count. Traverse named dependencies iteratively, including guide edges.

SPEC-1180. Qualify profile bindings and sources before resolving aliases.
Resolve local linerule defaults and qualified selectors to the same source.

SPEC-1190. Qualify Boolean leaves in the declaring module. Resolve
forward aliases and mixed dependencies before validating operand kinds.

## Principles

- **No text substitution.** Values are typed data bound during
  lowering/evaluation; source text is never rewritten.
- **Declarations, not directives.** Parameters/presets are parsed language
  declarations; `@` directives stay rejected (`LANG-E006`).
- **Injected resolver.** Modules resolve through a `ModuleResolver`; the core
  never reads filesystem/network. Detect cycles and duplicates.
- **Provenance.** Each module gets a `SourceTableEntry`; imported definitions
  keep `SourceRef`s into the correct source.
- **Determinism.** Same sources + resolver behavior => same metadata, order, and
  output.
- **Validation up front.** Type mismatches, ranges, unknown params, and invalid
  presets produce `PARAM-E###`/`MOD-E###` diagnostics.

## Workflow

1. Check SPEC-0025 and amend SPEC-0010 first if changing grammar.
2. Add failing tests tagged `[PARAM-RNNN]`/`[MOD-RNNN]` first.
3. Implement declarations, binding, presets, resolver, and validation.
4. Check metadata via `getParams()` and `getPresets()` and bound values via
   `getParamValues()` and `SceneDef.paramValues`.
5. Run `npm run check` and `npm run traceability`.

## Checklist

- [ ] No textual substitution or grammar-changing values.
- [ ] Resolver injected; cycles/duplicates reported.
- [ ] Spans reference the correct module source.
- [ ] Invalid values produce typed diagnostics.
- [ ] Determinism test present.
