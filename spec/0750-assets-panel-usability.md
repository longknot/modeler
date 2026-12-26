---
id: SPEC-0750
title: Assets Panel Usability
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-26
---

# SPEC-0750 — Assets Panel Usability

## Summary

SPEC-1140 extends playground dependency discovery to reachable scene MDG modules.

Make multiple named scene resources discoverable with grouped lists, explicit add/
replace, previews, usage/copy helpers, safe removal and a visible portable save.

## Motivation

Owner accepted the usability review: multiple fonts work but the single binding
field and immediate replacement obscure resource identity and persistence.

## Goals and Non-goals

Goals: fonts/images/HDR managed consistently with current scene preparation and
portable export. Non-goals: source rewriting/renaming, bulk import, storage/backend,
new schema, live editable font specimens or new renderer behavior.

## Terminology

Staged resource is a selected file/bundled font not yet applied. Replace mode
selects an existing resource identity. Usage is conservative parsed root-AST font/
texture references and manifest thumbnail/active/preset environment references.

## Requirements

- **RND-R168** (MUST) Assets MUST group named resources beside font/image/environment import controls and require explicit Add or Replace before committing selected files/styles; Add MUST reject name collisions and Replace MUST preserve selected name/kind with a visible cancel action.
- **RND-R169** (MUST) Resource rows MUST expose bounded on-demand previews/metadata and conservative usage information; removal of known referenced resources MUST be blocked with a clear reason except for explicit atomic shader detachment and removal under SPEC-0950 or audio detachment and removal under SPEC-0960, and invalid-source usage MUST be marked unknown rather than unused.
- **RND-R170** (MUST) Font/image rows MUST expose safely escaped copyable DSL snippets and environment rows MUST expose a copyable manifest reference, without rewriting source or allowing resource names/URLs/metadata to inject markup.
- **RND-R171** (MUST) Assets MUST explain in-memory edits and provide a visible Save scene action sharing the existing portable save/cancellation path; new controls MUST support keyboard/touch/responsive layouts and retain multiple fonts/images/environments across save/reopen with stale operation isolation.

## Grammar and Interface

No schema/library/DSL change. Keep existing input IDs. Rename Binding name to
Resource name. Separate Add font/image/environment and Replace actions; file/style
selection stages only. Named HDR import replaces hardcoded SceneEnvironment choice.
Each section has a list, empty state and resource count. Rows show name, format/
source when known, usage, Preview disclosure, Copy reference, Replace and Remove.
Main Assets header includes Save scene; Actions menu retains Save scene. Scene
metadata uses a collapsible Scene details section. Copy reveals its readonly
reference text on demand so resource rows remain compact.

## Semantics

Add requires trimmed nonempty <=256 name, no own-property collision across kinds,
and a staged source. Selecting Replace locks name, clears staged source, labels
commit Replace <kind>, and announces the target; Cancel returns to Add. Defaults
suggest unused names after successful commit/document changes. Multiple fonts are
added sequentially; same-name replacement requires selecting that row's Replace.
Bundled font selection and local files use the same staged operation. Data decode/
validation occurs on explicit commit, with existing16MiB resource/image/HDR bounds.
Adding an HDR activates that name with default intensity1/rotation0; replacing the
active HDR preserves its intensity/rotation. Replacing an inactive HDR preserves
the active environment. A newer selection/name/mode/source/document/metadata edit invalidates pending writes;
a superseded request cannot clear a newer selection or announce stale completion.
Global asset concurrency remains last-operation-wins, never merging stale manifests.

Preview disclosure fetches through bounded resource loader only when opened. Font
preview validates bytes and uses FontFace with generated internal family name and
fixed specimen, releases installed face on rerender/close/dispose. PNG/JPEG preview
uses bounded existing opaque decoder, displays thumbnail/dimensions/encoded bytes;
unsupported/unpreviewable images show a local unavailable message, never invalidate
accepted resources. HDR preview validates bounded RGBE and displays dimensions/bytes
(no HDR thumbnail required). Preview completion is ignored if row/source changed;
no external URL is assigned directly to an image or CSS. Temporary buffers/bitmaps/
font faces are released. Source filename is shown when known this session or from
external URI; embedded preexisting resources are honestly labelled Embedded.

Usage collects every literal GLYPH/GLYPHS font and MATERIAL texture anywhere in a
valid root AST, including unreachable/overridden references. Include thumbnail,
active environment and named preset references. Invalid root source marks DSL usage
unknown. SPEC-1140 covers MDG module discovery. Except for the combined detach and remove actions for shaders and audio, known referenced removal is disabled
and explains what must be edited/detached. Unknown usage permits removal with an
explicit warning; manifest preset safety remains enforced by existing validation.
Environment None detaches without deleting. Conservative references never claim full
module analysis. Usage refreshes after source edits, without recompilation.

Copy quotes DSL strings by escaping only backslash and the double quote; all
other characters (including literal newline/tab/Unicode) remain literal, matching
the current lexer. Do not use JSON escapes for DSL strings. Canonical snippets
GLYPHS("name", "Text", .002), MATERIAL { texture "name" }, and environment
{"resource":"name"}. Show selectable readonly text alongside Copy so denied or
unavailable clipboard still permits manual copying; report success/failure locally.
DOM uses textContent/value. Preview has no effect on main rendered scene.

Save scene button delegates existing portable snapshot/generation logic, including
edited/invalid source semantics and menu keyboard behavior. Persistent panel note:
changes are in this scene in memory; Save scene downloads a portable file and does
not write to the original file. Metadata still updates immediately; no second Apply
for title/description. Existing Gallery-first/Editor/Gallery/Assets/none preserved.

## IR Mapping

Wrapper-only DOM/controllers and pure usage/reference helpers. Existing material,
font, environment and manifest APIs; no geometry/IR change.

## Errors and Edge Cases

Duplicate/cross-kind/special object-property names, canceled replacement, malformed
font/image/HDR, denied clipboard, preview errors, missing resources, stale selection/
document/decode, unknown DSL usage and short/narrow screens have explicit coverage.
No silent overwrite or source rewrite. Fonts remain independently bound by name.

## Acceptance Criteria

Given two font names, when user selects then Adds each, both appear in Fonts and
survive portable reopen; selecting a file alone changes neither manifest nor render.
Given an existing name, Add explains collision; row Replace locks identity and
changes only after commit, Cancel leaves bytes unchanged. Given two HDR names,
adding each preserves both resources and active selector can choose either.
Given referenced assets other than shaders and audio, Remove is disabled with reasons. An explicitly removed shader clears all dependent variants. Removing audio explicitly detaches only its tracks. An unused asset can be removed.
Given preview/copy, bounded metadata/specimen/thumbnail appears and snippets preserve
quoted names, without source changes. Given Assets Save, current scene roundtrips.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R168 | browser-harness/assets-usability.test.ts pure name/operation policy and native staged multi-font/HDR/add/replace/cancel |
| RND-R169 | same parsed usage/invalid source/presets, native protected removal/preview/dimensions/font cleanup |
| RND-R170 | same escaping, native clipboard/manual fallback/source preservation |
| RND-R171 | same native save/reopen/stale selection/phone and keyboard, existing Assets/texture/gallery regressions |

Full npm run check, wrapper build, native acceptance, independent conformance review,
inspected screenshots and handover precede Verified. Adapt earlier native tests to
explicit commits/protected removal while preserving their asset/renderer assertions.

## Parity Notes

No legacy changes. Supersedes SPEC0730/0740 immediate resource commits and permissive
known-used font removal UI; library removal helper remains available unchanged.

## Open Questions

None. Previews are on demand to avoid eagerly decoding unused image resources.

## Changelog

- 2026-12-26 — SPEC-1140 extends playground dependency discovery to reachable scene MDG modules.

- 2026-12-21 — SPEC-0960 adds explicit atomic detach and remove for referenced audio.

- 2026-12-21 — Approved under ADR-0009 after review. Retain the in-use guard for all existing resource kinds. SPEC-0950 permits an explicit combined detach and remove action for shaders only.

- 2026-12-05 — Proposed owner-approved Assets usability work; explicit identity,
  conservative usage/protected removal, bounded previews and portable persistence.

- 2026-12-05 — Review revision: lexer-compatible DSL quoting with literal control/Unicode characters and roundtrip witnesses; explicit HDR activation and preserved replacement settings.

- 2026-12-05 — Approved under ADR0009 after independent re-review and authoring self-review; identity, escaping, HDR activation, bounded previews and concurrency are explicit and tagged tests are planned.

- 2026-12-05 — Approved layout refinement under RND-R171 after native screenshot review: fixed header Save, collapsible scene details and copy-revealed reference fields keep small panels usable.

- 2026-12-05 — Implemented grouped staged forms, lazy previews, conservative usage/protected deletion, escaped references and shared visible save; focused CPU4pass and initial native acceptance pass. Review fixes add preset-thumbnail usage and prune/clear filename provenance; final regressions/full check pending.

- 2026-12-05 — Verified after independent conformance PASS, full check exit0
  (1170pass/33 optional skips;263 files pass/9 skip), wrapper/library builds,
  native multi-resource/keyboard/preview cancellation/protected preset thumbnail/
  clipboard fallback/portable save/mobile acceptance and font/texture/gallery
  regressions. Null-prototype portable dictionary preserves special resource names;
  accepted-document identity isolates imports from canceled load attempts. Public
  HTML/JS/CSS/catalog match final build; desktop/mobile screenshots inspected.
  All four new IDs covered; six preexisting uncovered requirements unchanged.


### OBJ/STL mesh assets — SPEC0760

SPEC0760 extends the approved contract with literal MESH("name") placements and
serializable mesh frame/reference commands, bounded copied MeshData resources via
ModelerOptions.meshes/GeometryOptions.meshes, and root mesh parser/snapshot/types.
Mesh scenes use reference evaluation rather than retained plans. Geometry inherits
existing transforms/bones/colors/materials and renderer capability rules. Scene
resources add kind mesh with explicit obj/stl format; loadScene optionally returns
meshes and eagerly validates declared meshes. Assets supports explicit mesh imports,
previews, usage/copied references and portable saves. Old unmeshed records/behavior
remain unchanged. See0760 for bounds, diagnostics and precise import semantics.

- 2026-12-05 — SPEC0760 companion amendment precedes mesh implementation; no legacy
  changes or unrelated library/renderer API expansion.

- 2026-12-05 — Approved lifecycle clarification under ADR0009 after independent review: on accepted source/document changes, refresh Assets and reset its forms before starting compilation/material-image preparation or backend initialization. A refresh caused by that same accepted document must not invalidate its new async operation. Subsequent source/asset edits still cancel stale work. Existing RND-R166/MSH-R007 cover missing-resource diagnostics and lifecycle isolation; no new API or requirement IDs. Regression evidence exposed a missing-image error discarded by the trailing openSource refresh.
