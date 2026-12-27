---
id: SPEC-1150
title: Optional MDG import namespaces
status: Verified
owners: [core]
created: 2026-12-26
updated: 2026-12-27
---

# SPEC-1150 — Optional MDG import namespaces

## Summary

SPEC-1180 — Qualify profile bindings and their source references in the declaring scope.

SPEC-1170 — Qualify nested track operands, guides, counts and radii at their declarations.

SPEC-1160 — Qualify track bindings, their sources and interval parameters within the declaring module.

An optional import alias isolates model definitions. Qualified names travel
through binding, evaluation, controls and scene persistence.

## Motivation

Two models can each declare TREE, Height and Bark, including two configurations
of the same source. Their authors need no coordination of internal names.

## Goals and Non-goals

Support aliases, qualified references, configuration and parameter groups.
No export lists, source rewriting, implicit imports, independent timelines,
per-placement overrides, cross-module geometry sharing or renderer changes.

## Terminology

A scope is the ordered path of enclosing aliases. The empty path is the root.
A qualified name joins scope and original spelling with a single dot.

## Requirements

- **LANG-R037** (MUST) Parse the optional same-line alias and preserve import spans and existing dotted identifiers.
- **MOD-R006** (MUST) Expand flat and aliased imports deterministically with scope isolation, collision checks and source identities as specified below.
- **MOD-R007** (MUST) Bind local declarations and references to qualified names while preserving built-ins, resources and root scene control.
- **MOD-R008** (MUST) Bind resource settings by local name and expose independent qualified parameters, live values and presets, including for different keys using the same URI.
- **RND-R227** (MUST) Playground parameter controls MUST group qualified bindings by scope with local labels and fully qualified identities.
- **RND-R228** (MUST) Playground saves and manifest previews MUST write qualified overrides to their owner's local keys and restore them on reopen.

## Grammar and Interface

```ebnf
import = "import" , string , [ "as" , alias ] , newline ;
alias = ( letter | "_" ) , { letter | digit | "_" } ;
```

ASCII letters. Lowercase as is contextual. Add optional readonly alias?: string
on Import, absent on flat imports. The span ends with the alias if present.
Use existing identifier syntax for references such as Young.TREE,
$Young.Height and Young.Detail.Leaf. Resource names remain opaque strings.

## Semantics

SPEC-0025 ordering, one import per resource key across the graph, cycle
detection and source table are unchanged. Use distinct keys, possibly with
identical URIs, to configure the same file twice. Importing the same
transitive key twice remains MOD-E003. Each alias opens a new
child scope. Flat imports share the importing scope. An alias must be unique
within its parent across all flat imports. Reserve its exact name and its
dot prefix against declarations in that scope regardless of order. Existing
dotted identifiers otherwise retain their spelling. Aliases are case sensitive.
Prefix references relative to the declaring scope, including through nested
aliases. There is no implicit lookup into parents or siblings. All declarations
are visible to callers by qualified name. Local alternatives still form rule
groups. Keep original spans, source IDs, import specs and AST data intact.

Qualify rules, selectors and their target names, isosurfaces, material names
and parents, parameter declarations, presets and their assignment targets.
Qualify all rule calls including sample, iterators, connections, rails and
line profiles, material references and every parameter operand. Keep literal
enum choices, selector strategy and optional weight argument, transform keys,
expression variables, mesh and font keys and texture strings unchanged.
Match exact local rule and isosurface names before built-in commands. Reject
an otherwise built-in command that would accidentally bind to a root user
definition. Keep the ordinary missing-reference behavior of each binding kind.

Only root-scope directives configure scene settings, including startshape,
uniforms, lights, camera and timeline. A root directive may reference a
qualified member. In an aliased scope retain parser-local angle interpretation
and bind the last local linerule as an explicit profile on otherwise unqualified
built-in LINETO and ALINETO calls without a profile in that scope. Without a
local profile these calls retain normal root fallback. Other imported scene
directives in an alias are parsed but contribute no scene settings.

Validate module configuration against direct declarations only. Use local keys
in SceneResource.params and resolveParams, qualified keys in lowered values,
parameter metadata, presets, options.params, setParams and live operations.
Preserve SPEC-1140 precedence and source snapshots.

In the playground group controls when at least one parameter belongs to an
alias. List root parameters under Scene first if present, then alias paths
in first-parameter order, retaining the existing within-group parameter order.
Use initially open, keyboard-toggleable groups. Preserve the existing flat UI
when no parameters are aliased. Identify groups from real import scopes,
including flat imports nested inside aliases, never by splitting arbitrary
dotted parameter names. Use qualified control names and accessible labels.
Keep the existing single preset selector with qualified preset names.
Follow the same scopes for asset and light discovery. Ignore lightrule
directives outside the root scope for preview light detection.
On portable save map each successfully applied override back to the original
resource key and local declaration, preserving other defaults and files.

## IR Mapping

Reuse existing string fields and version 1. A local rule called TREE inside
Oak becomes Oak.TREE. SourceRef still points to the original declaration.
Qualified definitions remain distinct including shared rules.

## Errors and Edge Cases

Malformed alias syntax, including dotted or multiline aliases, gives LANG-E014.
Use MOD-E004 for conflicting aliases, declarations under a reserved prefix or
accidental root command capture, naming the conflict. Keep MOD-E001 through
MOD-E003 and ordinary parser, parameter, evaluator and material errors.
Unknown parameter overrides remain PARAM-E003. No implicit filesystem access.

## Acceptance Criteria

- Given import "a" as A, when parsed, then the import carries alias A.
- Given two configurations of one file, when compiled, then their same-named
  rules and parameters have independent identities and settings.
- Given an imported camera and startshape, when composing a scene, then the
  root's settings win regardless of import order.
- Given two Height controls, when one changes and the scene is saved and
  reopened, then only its owning resource gets that local override.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| LANG-R037 | test/conformance/modules/namespaces.test.ts — syntax and spans |
| MOD-R006 | test/conformance/modules/namespaces.test.ts — flat and nested imports, collisions, provenance |
| MOD-R007 | test/conformance/modules/namespaces.test.ts — scoped declarations, built-ins and directives |
| MOD-R008 | test/conformance/modules/namespaces.test.ts — repeated URI, static and live settings, presets |
| RND-R227 | playground test/conformance/scene/namespaces.test.ts — grouping and labels, browser check |
| RND-R228 | playground test/conformance/scene/namespaces.test.ts — independent settings, portable round trip |

## Parity Notes

Optional syntax extends MDG. The existing flat import path remains compatible.

## Open Questions

Explicit exports and sharing geometry across namespaces remain separate work.

## Changelog

- 2026-12-27 — SPEC-1180 — Qualify profile bindings and their source references in the declaring scope.

- 2026-12-27 — SPEC-1170 — Qualify nested track operands, guides, counts and radii at their declarations.

- 2026-12-27 — SPEC-1160 — Qualify track bindings, their sources and interval parameters within the declaring module.

- 2026-12-27 — Verified in both full check suites and Chromium. Independent edits survived save and reopen. Embedded UMD and external ESM results matched.

- 2026-12-27 — Implemented after independent conformance review. Six library tests and three playground tests cover the new requirements.

- 2026-12-26 — Approved under ADR-0009 after independent and checklist review. Lexical qualification preserves flat import behavior and the existing renderer and IR contracts.

- 2026-12-26 — Proposed lexical import aliases and independent model configurations.
