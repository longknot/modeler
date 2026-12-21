---
id: SPEC-0730
title: Webapp Scene Assets and Save Scene
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-21
---

# SPEC-0730 — Webapp Scene Assets and Save Scene

## Summary

Add an Assets workspace pane for named fonts and environment maps, a read-only
manifest preview, and Save scene in the existing actions menu.

## Motivation

The owner accepted moving misplaced font controls into scene asset management and
saving updated manifests. Runtime-only hardcoded font bindings are not portable.

## Goals and Non-goals

Goals: scene-owned resources, preview/application, portable save/reopen, exclusive
Assets/Editor/Gallery/none panes and preservation of current manifest metadata.
Non-goals: repository writes, ZIP/external-file export, thumbnail generation/editing,
other metadata form fields, texture rendering, authentication or backend service.

## Terminology

Working manifest is the accepted scene's editable in-memory metadata/resources.
Portable scene is a .scene.json whose source/resources use embedded data URIs.

## Requirements

- **RND-R160** (MUST) Assets MUST be a selectable/deselectable workspace pane alongside Editor/Gallery, contain the relocated font controls, named font binding, editable title/description, environment controls and resource inventory, and preserve Gallery-first startup, preview layout and keyboard/touch access.
- **RND-R161** (MUST) Accepted scenes MUST own a working manifest; bundled scene manifests and imported scene JSON MUST load source/fonts/environment atomically, retaining metadata/thumbnail/presets, isolating resources between scenes and rejecting invalid or stale asynchronous loads without replacing the accepted scene.
- **RND-R162** (MUST) Users MUST add/replace/remove named font assets and select/add/remove an HDR environment, with changes reflected in the working manifest, read-only preview and rendering; malformed resources MUST retain prior accepted assets and errors MUST be visible.
- **RND-R163** (MUST) Save scene in the actions menu MUST download a validated self-contained .scene.json containing current MDG source and all referenced resources, preserving metadata/render configuration; reopening it MUST restore asset bindings and environment, without backend/repository writes.

## Grammar and Interface

SPEC-0960 adds audio assets, track editing and portable audio to the Assets panel.

No library API/schema changes. Assets uses local Codicon package (U+EB29), with
existing explicit Assets accessible name, pressed state, tooltip and text fallback.
Title is a text input and description a multiline textarea at the top of Assets.
Both update working metadata on input without compilation, preserve exact Unicode/
whitespace including empty strings, refresh on scene change and survive save/reopen.
Metadata edits increment the asset generation so pending saves/resource preparations
cannot overwrite them. Existing source and render state remain unchanged. Reuse SceneManifest/parseSceneManifest/loadScene/
loadSceneEnvironment/loadSceneResource. Add #show-assets/#assets-pane, font binding
name default local-font, resources inventory, environment file/select/intensity/
rotation inputs and readonly manifest JSON. Keep existing font picker IDs. Open .mdg
also accepts .scene.json/.json. Save scene is a native menuitem using existing menu
keyboard/focus rules; unlike geometry export it may save edited/uncompiled source.

## Semantics

All selectable samples load their companion manifests (or their existing scene JSON).
Font demos declare local-font resources in their own manifests instead of hardcoded
sample-name font loading. Plain MDG files start a minimal manifest and clear previous
scene assets. Relative resource/source URLs resolve against the manifest URL; local
JSON with unresolved required paths reports an error (use embedded scenes to reopen).
The resource/source preparation succeeds before acceptance; load generations prevent
late requests from overwriting newer documents. Failed load leaves editor and assets
available, restores source editing, reports Load failed and preserves prior manifest.

On short landscape screens with all workspace panes hidden, retain a minimum240px
preview row so the scene cannot collapse to zero height.

Assets replaces the font disclosure in Editor. Its toggle follows existing exclusive
pane semantics, with aria-pressed/controls and visible text label. Existing font
choices and native file picker remain; editable binding name is used as the resource
key consumed by GLYPH. Inventory shows resource names/kinds without rendering raw
base64. Removing resources also removes direct thumbnail/environment references;
remaining dangling preset references reject validation rather than corrupting state.
Audio recordings stay lazy during open even if their external bytes are missing.
Explicit Add and Replace decode the proposed audio before committing. Invalid
replacement preserves the prior asset. Save requires readable audio bytes.
All asset changes validate changed resource bytes and manifest before acceptance; late font
or environment requests are canceled by newer asset/document operations. Source edits
during asset preparation cancel acceptance to avoid overwriting newer work. Valid
asset updates preserve source/pane/camera DOM; environment changes use existing backend
recreation and select WebGPU when currently WebGL2. Fonts recompile through existing
font API. Discrete/render errors remain visible; asset changes do not rewrite MDG.

Manifest preview includes current source reference as a data URI (may display embedded
bytes) and accepted resources; it refreshes on source/assets/environment settings.
The resource inventory provides a concise readable overview. Assets exposes intensity
and rotation in degrees, stores manifest rotation in radians and reflects existing
renderer environment controls. Existing trace/environment controls remain usable.

Save snapshots the current source, working manifest/base URL and document generation,
embeds each resource via existing bounded loaders, validates and downloads scene JSON.
Source is UTF8/base64, fonts/HDR/images are binary/base64. No external references remain.
Enforce existing16MiB decoded resource limits and a64MiB aggregate saved/imported JSON
limit; report failure without partial download. Edited/invalid MDG may be saved for
later editing; manifest/resources must be valid. Saves do not modify current state or
compile. Scene changes during save cancel it. Generated filename ends .scene.json.

Resource identity: same-name same-kind additions replace bytes and preserve name
references. Cross-kind collisions reject. Editing the font-name field chooses a
binding for the next operation, not a rename. None detaches the active environment
without deleting its resource. Delete removes direct thumbnail/active environment
references; preset references reject validation until detached separately.

Preparation eagerly validates source UTF8, fonts and active HDR; images/inactive HDR
remain lazy opaque bytes under existing APIs. Save embeds every declared resource,
including unused resources and presets, with bounded byte loading; it does not
promise image decoding. The64MiB limit counts UTF8 serialized JSON bytes, enforced
before parsing imported files and before downloading exported JSON.

Preparation success commits manifest/fonts/environment even if MDG compilation or
backend rendering then fails: the new scene remains editable, diagnostics appear,
and the existing renderer's last-preview/unavailable behavior applies. Resource or
manifest preparation failure never commits. New asset/document operations and source
or environment-setting edits cancel pending asset/save acceptance. Only the newest
Save operation may download; cancellation reports status without partial downloads.

## IR Mapping

Wrapper-only scene document state and existing scene/font/environment APIs. No IR,
renderer shader or language changes.

## Errors and Edge Cases

Missing resource, invalid font/HDR/JSON, dangling references and failed fetches report
errors without accepting partial state. Data URI and relative URI inputs retain the
existing loader rules. Empty scenes/assets are supported. Empty font names rejected.
No automatic repository writes or silent persistence promises. Historical thumbnails
are preserved as assets, not regenerated. Concurrent operations use generation guards.

## Acceptance Criteria

Given fresh startup, Gallery is selected; Assets toggles exclusively and hides on
second activation. Editor no longer contains font controls. Given font/environment
changes, preview/resources/manifest agree. Given invalid/stale input, accepted state
is retained. Given a bundled font demo, its manifest supplies its binding. Given Save
scene after source/assets edits, a portable download reopens with identical source,
metadata and font/environment bindings; no runtime source-name special case is needed.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R160 | browser-harness/scene-assets.test.ts gated native pane/focus/responsive/font relocation |
| RND-R161 | same CPU portable preparation/resource isolation and native sample/import/error/stale operations |
| RND-R162 | same native named font replacement/removal, invalid retention, HDR/settings/manifest preview |
| RND-R163 | same CPU embedding/validation and native actual download/reopen edited source, fonts/environment/metadata |

Tests first, wrapper build, targeted native acceptance plus gallery/source/menu
regressions, full npm run check and independent conformance review precede Verified.
Update font-demo manifest provenance hashes only when actual source/dependencies change;
existing thumbnail images remain historical. Record handover and public-build evidence.

## Parity Notes

No legacy changes. Existing local-font MDG references remain valid. Assets replaces
the font disclosure; existing Editor/Gallery/none and rendering defaults remain.

## Open Questions

None. First version exports embedded scenes; relative external-file/ZIP export and
thumbnail authoring remain future scope.

## Changelog

- 2026-12-21 — Extend the scene contract for synchronized audio under SPEC-0960.

- 2026-12-05 — Proposed owner-approved Assets panel and Save scene workflow using
  existing manifest/resource APIs, portable embedding and atomic scene preparation.

- 2026-12-05 — Review revisions define resource identity/removal, resource commit versus render failure, eager/lazy validation, all-resource portability, exact byte limits and cancellation of concurrent saves.

- 2026-12-05 — Approved under ADR0009 after independent re-review and self-review of authoring checklist; resource/commit/portability/concurrency decisions explicit.

- 2026-12-05 — Adapted visibility regression exposed zero-height preview in short landscape with all panes hidden; specified minimum240px scene row before layout fix, retaining the existing assertion.

- 2026-12-05 — Implemented Assets workspace, named font/HDR resources and inventory,
  live readonly manifest, general manifest loading and portable Save scene/reopen.
  Font demo manifests now declare their binding. Invalid/stale resources retain
  accepted state; resource acceptance remains independent of MDG compilation success.
- 2026-12-05 — Verified: full core check1157pass/31optional skips, final typecheck,
  wrapper build, CPU5pass plus native roundtrip/races/gallery3pass. Existing menu/
  gallery and adapted font/ray visibility regressions pass; short-layout height fixed
  without weakening assertions. Independent conformance PASS; public build inspected.

- 2026-12-05 — Approved metadata/icon amendment under ADR0009 after self-review: owner requested editable title/description; package glyph distinguishes scene assets from Gallery. Existing tagged native save/reopen test extends metadata and stale-save coverage.

- 2026-12-05 — Metadata/icon amendment Verified: package glyph is present in the
  pinned font; title/description hydrate on load and update without compile; native
  empty/Unicode/multiline/save/reopen/zero-upload/save-cancellation cases pass2/2.
  Full core check and wrapper build pass, public assets match; independent review
  found no source blockers. Earlier native navigation overlapped build and was rerun.

### Material base-color textures — 2026-12-05

SPEC0740 adds optional material texture/UV/sampler fields, WebGPU options.images
with copied RGBA8 TextureImage records, render snapshot/mip helpers and optional
BackendCapabilities.supportedMaterialTextures boolean. The opt-in images profile
uses mapped surface shading even without an environment, with the same limits.
Other backends reject textures. Assets supports PNG/JPEG and portable dependencies.
Existing non-opt-in behavior and material records remain unchanged. MATERIAL gains
texture STRING, uvscale numeric numeric, uvoffset numeric numeric, wrap STRING and
filter STRING. Empty texture clears inherited mapping. See0740 for exact semantics.

- 2026-12-05 — SPEC0750 approved UI amendment supersedes immediate import commits with explicit staged Add/Replace, protects known referenced resources from UI removal, and provides grouped previews/reference helpers and a visible shared Save scene. Existing library APIs remain unchanged.
