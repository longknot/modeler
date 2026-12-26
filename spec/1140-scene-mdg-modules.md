---
id: SPEC-1140
title: MDG modules in scene manifests
status: Verified
owners: [core]
created: 2026-12-26
updated: 2026-12-26
---

# SPEC-1140 — MDG modules in scene manifests

## Summary

SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

A scene keeps one editable root source. Named MDG resources supply additional
models through the existing MDG import declaration and synchronous resolver.

## Motivation

An author can maintain a tree, building or character in another file, import
it once, and place its rules many times, including shared geometry.

## Goals and Non-goals

Support external and embedded modules in the scene loader, playground editor
and portable saves. Independent scene graphs, automatic placement,
nested scene manifests, a multi-file text editor and changes to standalone
custom presentation players are outside this work.

## Terminology

A module key is the exact resource name. Its URI locates the bytes independently
of that name. Reachable means transitively imported from the editable root.

## Requirements

- **API-R057** (MUST) Version 1 MUST accept named mdg resources under SPEC-0610 and prepare their UTF-8 sources atomically as specified below.
- **API-R058** (MUST) Loaded scenes containing MDG resources MUST provide a synchronous snapshot resolver compatible with SPEC-0025 and public compilation APIs.
- **RND-R223** (MUST) The playground editor and gallery compilation checks MUST bind the accepted scene's resolver, including on recompilation and portable reopen, without leaking modules between documents.
- **RND-R224** (MUST) Playground Assets MUST support MDG files with the existing named asset workflow and a copyable import reference.
- **RND-R225** (MUST) Playground dependency discovery MUST include reachable parsed modules for asset usage, material texture preparation and authored light detection.
- **API-R059** (MUST) Scene loading MUST restrict params maps to MDG resources and expose snapshots through the resolver.
- **MOD-R005** (MUST) Module parameters MUST bind as validated local defaults before explicit caller overrides according to the precedence below.
- **RND-R226** (MUST) Playground controls MUST reflect module defaults and Save scene MUST persist applied overrides under the owning MDG resource.

## Grammar and Interface

Extend SceneResource.kind with 'mdg' and LoadedScene with
`readonly resolver?: ModuleResolver` on ./scene. ModuleResolver is the existing
public interface with `resolve(spec: string): string | undefined`. Add optional
`resolveParams?(spec: string): Readonly<Record<string, ParamValue>> | undefined`.
SceneResource gains `readonly params?: Readonly<Record<string, ParamValue>>`.
Each params key is nonempty and values are finite JSON numbers, booleans or
strings. An empty map is valid. Only kind mdg accepts the field.

```json
{"version":1,"source":"garden.mdg","resources":{"tree":{"kind":"mdg","uri":"parts/tree.mdg","params":{"Height":3}}}}
```

```mdg
import "tree"
startshape GARDEN
rule GARDEN { TREE {} TREE { x 4 } }
```

## Semantics

Validate resource names and URIs like fonts. Format remains mesh-only. Prepare
the root first, then fonts, meshes and MDG resources in own-key order, including
unused modules. Apply SPEC-0610's URI rules, 16 MiB per file, snapshots, byte
copying and fatal UTF-8 decoding. Empty source is valid at loading time.
Keep other resources lazy. Preserve the root string. Omit resolver when no
MDG resources exist. Otherwise resolve exact case-sensitive MDG keys, including
prototype-like names. Return undefined for every other string. No network,
path interpretation, text substitution or fallback during resolution. Changes
to a manifest or later loads cannot change an existing resolver's answers.

Import declarations remain explicit. Loading does not compile. Imports retain
all SPEC-0025 semantics including transitive lookup in one map, flat declarations,
source identities, directives and rule groups. No implicit placement or rewriting
of startshape. Authors should keep scene directives in the root. Repeating rule
calls is independent of importing the module once.

For a loaded resolver, resolveParams returns a frozen per-module map if
configured, otherwise undefined. An imported module may set only its own
directly declared parameters. Validate declarations and global name uniqueness
first, then bind each imported unit's configured values using SPEC-0025
type, enum and range validation even when explicit overrides are present.
Unimported resources have schema and byte checks only. These values become
the effective defaultValue for getParams and binding, including live defaults.
Explicit options.params or setParams take precedence. Clearing overrides and
recompiling restores scene defaults. getParamValues retains its API meaning
of staged overrides. After alias qualification, flat global naming, presets and parameter restrictions
continue to apply. No MDG source or declared parameter types are rewritten.

The playground accepts the resolver with the prepared document, replacing it
on asset changes or document switches and clearing it on standalone MDG loads.
Retain existing asynchronous acceptance guards. Portable scene export embeds
all MDG resources with unchanged keys and the current root using SPEC-0730.
Editor and gallery checks pass the resolver at compile time. Plain MDG export
remains root only. The Assets panel offers add, same-key replacement, removal,
byte size and a text-only preview of at most 4096 decoded characters. Use
existing file and resource limits and quote import keys per SPEC-0750.
Invalid UTF-8 fails before asset acceptance. Invalid grammar remains editable
through root edits or module replacement.

For editor discovery parse the root and follow import statements recursively
by exact key, visiting each imported key at most once including cycles. Collect
import keys as usage and apply existing AST scans to all successfully parsed
reachable units. Keep conservative removal protection for known references.
If a unit is missing or malformed, mark usage unknown, retain known references,
and leave compiler errors to compile. As in SPEC-0740 skip texture decoding on
incomplete source. For complete graphs sort and deduplicate texture references
across the graph before applying existing image limits. Unimported modules
do not affect these scans. Honor a lightrule directive in any parsed unit.

On Save scene and in its manifest preview, merge successfully applied control
overrides for imported declarations into the owning resource's params.
Include live edits and leave untouched defaults implicit. Preserve other resource settings including unimported
ones. Preserve the existing manifest on incomplete or uncompiled source.
Root parameter serialization is unchanged. Replacing MDG bytes under the
same key retains configured params. This feature does not introduce multiple
parameter sets for one imported module.

## IR Mapping

No new grammar or IR fields. Pass the prepared resolver to createModeler,
createModelerAsync or compileGeometry. Source IDs follow import order.

## Errors and Edge Cases

API-E006 for schema violations. API-E007 with the resource name for MDG byte,
URI or decode failure. No partial scene. Missing and non-MDG imports, cycles
and repeated imports retain MOD-E001, MOD-E002 and MOD-E003 respectively at
compile time. Syntax errors retain language diagnostics.

Reject malformed params or a wrong resource kind with API-E006. During
compilation a thrown resolveParams or non-object result other than undefined
(including null or arrays) produces MOD-E001. Unknown/nonlocal keys produce
PARAM-E003, mistyped or out-of-range values PARAM-E002, and duplicate
declarations PARAM-E001. Include the module key in module binding errors.

## Acceptance Criteria

- Given a relative module and an embedded dependency, when loaded and compiled,
  then the root can call their rules and only declared external bytes are read.
- Given invalid module bytes, when loaded, then preparation fails atomically.
- Given a portable scene, when reopened offline, then the current root can
  compile against its original named dependencies.
- Given nested imports, when inspecting Assets, then imported models and their
  dependencies are marked used and unreachable textures remain lazy.
- Given an imported Height default of 1 and resource Height 3, when compiling
  with Height 5, then the effective default is 3 and the model uses 5.
- Given edited imported parameters, when a scene is saved and reopened, then
  the new values are applied to that resource without altering its source.

## Test Plan

| Requirement | Test evidence |
| --- | --- |
| API-R057 | test/conformance/scene/modules.test.ts — schema, URI order, invalid bytes |
| API-R058 | test/conformance/scene/modules.test.ts — snapshots, nested compilation, module errors |
| RND-R223 | playground test/conformance/scene/modules.test.ts — portable round trip and document switch |
| RND-R224 | playground test/conformance/scene/modules.test.ts — asset controls, quoting and replacement |
| RND-R225 | playground test/conformance/scene/modules.test.ts — nested usage, light and image discovery, cycles |
| API-R059 | test/conformance/scene/modules.test.ts — typed manifest maps, isolation |
| MOD-R005 | test/conformance/scene/modules.test.ts — local ownership, validation, precedence and live defaults |
| RND-R226 | playground test/conformance/scene/modules.test.ts — saved control values by resource |

## Parity Notes

An opt-in extension to version 1. No legacy text preprocessor is involved.

## Open Questions

SPEC-1150 introduces namespaces. Independent timelines are separate work.

## Changelog

- 2026-12-26 — SPEC-1150 adds optional import aliases. Flat imports share their enclosing scope. Aliased members use qualified names in bindings and local keys in resource settings.

- 2026-12-26 — Verified with both full checks and Chromium. Nested controls, saving and reopening, standalone isolation and model asset controls passed.

- 2026-12-26 — Implemented named module loading, parameter binding, playground assets and portable overrides. Independent conformance review and focused tests passed.

- 2026-12-26 — Reapproved under ADR-0009 after independent and checklist review. Typed defaults use module ownership and preserve explicit caller priority.

- 2026-12-26 — Reopened for review to add user-requested module parameters and portable overrides.

- 2026-12-26 — Approved under ADR-0009 after independent and checklist review. Existing import semantics keep explicit model placement and source diagnostics across files.

- 2026-12-26 — Proposed named MDG resources using the existing module resolver.
