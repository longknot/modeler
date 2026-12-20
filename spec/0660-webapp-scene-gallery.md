---
id: SPEC-0660
title: Searchable Webapp Scene Gallery
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-20
---

# SPEC-0660 — Searchable Webapp Scene Gallery

## Summary

A searchable thumbnail library occupies the webapp's source column instead of the
editor. Scene-level manifest metadata describes each bundled sample; image resources
may be embedded data URIs or external files, using the existing resource loader.

## Motivation

The long sample selector is hard to browse. Users need visual discovery while the
active model stays visible and their current edits survive changing workspace panes.

## Goals and Non-goals

Goals: all existing selectable samples discoverable, actual rendered thumbnails,
search/category filtering, accessible exclusive editor/gallery panes, unchanged
preview and loading semantics. Non-goals: uploads/import UI, remote catalogues,
autosave, editable metadata, favorites or gallery thumbnails generated at runtime.

## Terminology

Catalog is a checked-in ordered list of bundled sample IDs and manifest URLs.
Entry is validated scene metadata plus its sample ID; selecting it uses the same
sample-loading action as the existing selector. Thumbnail is a static model render.

## Requirements

- **API-R032** (MUST) SceneManifest MUST accept optional scene-level title, description, tags and thumbnail metadata, validate/snapshot them without I/O, and require thumbnail references to name image resources.
- **RND-R139** (MUST) The gallery MUST list every existing selectable bundled sample exactly once with its manifest title, category, description and actual rendered thumbnail, without compiling sample models or loading their source/font/environment resources merely to browse.
- **RND-R140** (MUST) Gallery search and category filters MUST deterministically narrow entries, expose result counts and an empty state, and preserve filter state across pane switches.
- **RND-R141** (MUST) The webapp MUST provide mutually exclusive Editor/Gallery pane selection, retain preview-only hiding, and preserve document/editor/preview/control state when only pane visibility changes.
- **RND-R142** (MUST) Opening a gallery entry MUST use the existing versioned sample load/compile flow, synchronize selector/URL/active-card state, and retain prior accepted source/preview on load failure or stale completion.
- **RND-R143** (MUST) Gallery controls/cards MUST support keyboard use and responsive layouts, and metadata/thumbnail failures MUST remain visible and recoverable without disabling the editor or other valid entries.

## Grammar and Interface

SceneManifest adds readonly optional title:string, description:string,
tags:readonly string[], thumbnail:{readonly resource:string; readonly alt?:string}.
Same resource/alt validation as ScenePreset; reject unknown thumbnail fields,
non-array tags, non-string or whitespace-only tags with API-E006. Empty tag arrays
and empty title/description strings remain valid metadata. Existing v1 manifests,
presets and all lazy-loading semantics remain compatible; no new public function.

Bundled gallery.json retains version 1 and adds indexed: true. Each entry has
sample, manifest, title, description, tags, alt and thumbnail (relative
./thumbnails/<SHA256 of WebP bytes>.webp, lowercase hex). Category derives
from sample. Catalogs without the flag keep the legacy sample/manifest pair.
Sample IDs retain existing selector/query values. Manifests use relative source and
image resources (including embedded data:image/png;base64 thumbnails). All current
sample IDs are centralized in one host module. Flat historical trace-* IDs resolve
to the existing pathtracer folder in both selector and gallery, preserving URLs.

## Semantics

Gallery membership is editorial content under SPEC-0830. Previously retired
samples, including Human Dancer, need no permanent negative inventory assertion.
Adding, editing or removing entries requires coherent registry/catalog/provenance
and dependencies, not preservation of historical artwork or category counts.
RND-R139 continues to audit every currently selectable sample. Browser UI
witnesses use an isolated fixture catalog; production integrity checks use the
actual registry.

SPEC0700 permits icon-only visual labels for these native actions while retaining
Editor/Gallery accessible names, descriptive tooltips and pressed/hidden semantics.
Text remains the fallback if the local font cannot load.

Gallery is initially selected on every fresh load and reload, including direct
sample/backend links. The startup HTML already hides Source and marks Gallery
pressed; initialization starts metadata loading once without requiring a click.
Initial sample/backend compilation remains unchanged and independent of gallery
metadata success. Metadata failure keeps Gallery Retry and Editor available. Two native buttons labelled
Editor and Gallery expose aria-pressed and control their corresponding sections.
At most one pane is visible. Clicking the selected Editor or Gallery button
clears selection and hides both panes, giving Preview the whole main layout.
Clicking an unselected button selects its pane and hides the other. The three
states are Editor, Gallery and none; both buttons have aria-pressed=false in none,
and only the visible pane's button is pressed otherwise. Labels stay Editor and
Gallery, and aria-controls continues to reference each respective pane. Native
Enter/Space activation follows the same transitions and keeps focus on the activated
button. Remove the separate hide/show control entirely. Hidden sections leave the Tab order. The existing editor instance is never reconstructed.
Changing pane/filter does not compile, pause/seek, replace canvas/backend, mutate
source/history/parameters or change fonts/environment/disclosure settings.

Gallery loads metadata once on first use; a failed catalog request exposes Retry.
For indexed catalogs RND-R139 requires searchable ordered cards from that one
request, without waiting for images or fetching any browsing manifests. Use
fixed-size placeholders. Start loading WebPs only as cards approach the scroll
viewport (one row or about 200 CSS pixels ahead, including after filtering).
Keep the existing byte checks, error/retry and disposal behavior. Validate
metadata types and constrain preview paths to the hash pattern. Invalid
thumbnail paths keep usable cards and expose retry without fetching them.
The independent startup preview and explicit sample opens still use manifests.
For legacy catalogs manifest requests use bounded concurrency (at most6). Invalid/duplicate/unrecognized
catalog entries or manifests are reported and omitted; valid siblings remain usable.
First valid occurrence of a sample ID wins; invalid entries do not reserve IDs.
Manifest failure permits Retry, which replaces metadata without duplicating cards.
Catalog order is preserved regardless of completion order. Browsing fetches only
catalog/manifests/thumbnails; the independent initial preview still loads its own
selected source/dependencies through the existing startup flow. Thumbnail decoding occurs through browser images,
not geometry; source/HDR/fonts are fetched only on explicit sample selection.

Search trims/lowercases input and splits on whitespace. Each token must occur in
combined title, description, tags, category or sample ID. Category is the sample's
first directory, or Basics for root samples, except trace-* belongs to Path tracing
and environments belongs to Environment. Category equality and token matching
combine; All categories resets only category. Empty queries match all. Count is
shown as matching/total. Clear search resets query; filters survive editor/hide/show.

Missing/empty/whitespace-only titles fall back to a humanized sample filename;
missing descriptions become an empty description, missing tags become empty tags.
Missing thumbnails show a labelled unavailable preview. All remain valid entries.

Cards are native buttons with textContent metadata, category label and image;
click/Enter/Space opens the sample while leaving Gallery visible for browsing.
Current accepted bundled sample is marked aria-current=true; editing/custom files
clear it. Accepted sample ID is separate from pending selection. During loading,
selector shows the requested ID; URL and current-card remain the last accepted ID.
On successful source acceptance all three show the new ID. On failure selector
returns to the accepted ID and URL/card remain unchanged; stale completion changes
none. Editing clears accepted ID, selector and current-card (including undo back
to compiled text); URL intentionally retains the original sample as provenance.
A successfully opened custom file clears all three, including URL sample query.
Only successful source acceptance changes current marking to a new sample. Source compilation errors follow
the existing last-successful-preview behavior. Ordinary samples clear environment;
environment demos retain existing backend selection/settings rules.

Every thumbnail is loaded through loadSceneResource (including external URLs),
with existing16MiB byte limit. External PNG/JPEG/WebP/GIF type is detected by byte
signature; unsupported or undecodable bytes show unavailable preview.
Thumbnails resolve only http(s), blob or data:image/(png|jpeg|webp|gif) URIs; other
schemes/formats show a labelled unavailable preview. Missing/failed image keeps the
card usable. Embedded images use loadSceneResource to enforce existing byte/data
validation and object URLs are revoked when metadata is replaced or page disposed.
No metadata is inserted as HTML. Search has a visible label, count uses polite
status, cards have model-specific accessible names, loading/errors have visible
status, Retry is a native button. Card grids scroll within the source-column area;
mobile retains existing stacked preview and no horizontal page overflow.

Thumbnails are generated offline from the actual engine at t=0 using deterministic
sample settings, saved into the manifest image resource as data PNG (external image
resources remain supported). A regeneration script and per-entry source/dependency hashes plus
render settings provenance file accompany assets; CPU checks detect source/hash,
missing/invalid manifest or empty/non-PNG thumbnail drift. No external image service.

Full and selected generation also produce the complete index and separate
192×192 WebP derivatives from the embedded PNGs. Index-only regeneration
preserves all scene files byte for byte. Reuse unchanged derivatives across
selected updates. Audit metadata, source PNG hashes and WebP content hashes.
Given a cold indexed gallery with delayed images, all cards must be searchable
before image completion, distant images must wait until approached, and a
failed image must recover on Retry without opening a scene.

## IR Mapping

Metadata remains in ./scene and wrapper state; geometry/IR schema is unchanged.
Entry activation flows through existing loadSample/openSource compilation.

Under RND-R140 and RND-R143, keep search and categories above the independently
scrolling grid. Use one horizontally scrollable row of single-select radio chips
with a visible checked state and keyboard focus. All is initially selected and
clears only category. Follow with unique categories in catalog order. Touch,
horizontal gestures and vertical wheel input scroll the strip. Only consume
vertical wheel input when the strip can move in that direction. Previous and
next controls appear on overflow and disable at their respective ends. Scrolling
alone preserves selection. Selection, resizing and reopening reveal the checked
chip without scrolling the document. Preserve the selected category on retry
if still present. Given an overflowing row, when a user navigates by keyboard,
pointer or touch, selection filters immediately and the page stays within its
width. Test these behaviors in the playground scene gallery browser suite.

## Errors and Edge Cases

API-E006 for invalid metadata, API-E007 for image resource loading errors. Gallery
errors remain local to the gallery. If all entries fail, display zero results plus
error/retry. Slow metadata cannot replace source or start compilation. Detached
pages must not accept late metadata or retain object URLs. Full catalog Retry may
refetch valid metadata; source/preview state remains untouched. Broken thumbnail
must not remove the entry. No online/network availability guarantee for external images.

## Acceptance Criteria

Given existing and extended manifests, when parsing metadata, then valid embedded/
external thumbnails and tags are snapshotted without I/O and malformed types/kinds fail.
Given a fresh page or reload (including direct sample/backend links), then Gallery
is visible, Source is hidden, Gallery is pressed, Editor is unpressed and no separate hide control exists;
the initial preview still compiles and Editor can reveal its source.
Given Gallery is opened, when search/category change, then all-and-only matching
cards appear in stable order, with accurate count and a usable empty state.
Given Editor or Gallery is selected, when its button is activated again, then neither
button is pressed, both panes are hidden and Preview fills the main layout; activating
either button restores its pane. These transitions work with pointer, Enter and Space.
Given edited source, an animated model or collapsed controls, when panes hide/switch,
then the same editor/canvas/backend/state remain and the preview keeps running.
Given a card opens, when loading succeeds, fails or races another selection, then
only the accepted latest source changes selection/current status and preview follows
existing compile rules. Environment and font examples remain functional.
Given metadata errors, missing images, keyboard/mobile use, then valid cards/editor
remain usable, errors have retry/fallback, and focus/overflow follow the semantics.

## Test Plan

| Requirement | Test |
| --- | --- |
| API-R032 | test/conformance/scene/gallery.test.ts and ../modeler-playground/test/conformance/scene/gallery.test.ts — metadata valid/invalid/reference/no-I/O and embedded/external resource tests |
| RND-R139 | same — catalog/asset/provenance coverage; native webapp gallery test witnesses browse-only fetches and real decoded previews |
| RND-R140 | same host-helper tests plus native search/category/count/empty/persistence test |
| RND-R141 | native webapp gallery visibility test — editor undo/state/preview identity/playback/disclosure/hidden focus |
| RND-R142 | native webapp gallery activation test — plain/font/environment, selection/URL, failures and delayed races |
| RND-R143 | helper and native gallery tests — malformed catalog/manifests, retry, missing image, safe text, keyboard and desktop/mobile |

Native tests live in modeler-playground/test/browser.test.mjs with a tagged conditional Vitest
witness in gallery.test.ts. Full core npm run check, wrapper build, relevant native
regressions, independent conformance review and screenshot inspection precede Verified.

## Parity Notes

No legacy changes. Gallery is wrapper-only; scene-level metadata extends SPEC0610
v1 additively. SPEC0620/0630/0650 source/environment behavior remains authoritative.

## Open Questions

None for this delivery. User libraries, presets as cards and persistent preferences
can build on this metadata later.

## Changelog

- 2026-12-20 — Gallery maintenance under RND-R139 and RND-R176. Move Earth
  and Moon with its maps to Nature. Register The Harmonic Garden in Nature
  and The Mechanical Weaver in Mechanical. The existing live registry tests
  cover all three scenes without changing gallery behavior.

- 2026-12-13 — Owner-requested asset maintenance under existing RND-R139: register
  city/bus-on-road.mdg, city/skyscraper-city.mdg and city/train-on-track.mdg,
  generate their companion manifests with actual rendered thumbnails, and refresh
  rollercoaster.mdg's thumbnail/provenance for the owner's current source. Existing
  gallery manifest/PNG/source-hash checks cover the expanded selectable list;
  requirements and rendering semantics are unchanged.

- 2026-12-13 — Generated and visually inspected all four requested 192x192 PNGs;
  updated rollercoaster's description for the current Skyline Express source.
  Final gallery checks validate all129 entries and current source provenance;
  production build, four tracer-adapter tests and the full library check pass.
  Full webapp check reports five existing source-related failures: four old
  modular-rollercoaster assertions conflict with the owner's replacement source,
  and the Bones inventory rejects the owner's untracked 11-railway.mdg. Tests
  and source files remain unchanged by this asset maintenance.

- 2026-12-05 — SPEC0700 companion: visual Codicon labels retain existing action
  names/semantics and text fallback; no pane/editor behavior changes.

- 2026-12-05 — Deselectable-pane amendment Verified after independent conformance
  PASS,12 native browser cases with zero skips, screenshot inspection and full
  npm run check (1145 passing,27 optional skips;258 files/eight skipped; static/spec/
  trace/ESM/UMD/types builds pass). Two test workers retain existing assertions and
  timeouts. Wrapper build and public share checks pass; all existing coverage retained.
- 2026-12-05 — Implemented Editor/Gallery/none with one nullable pane state; removed
  the separate button/handler/hidden flag/CSS selector. Updated existing native
  preservation checks, added keyboard/pointer/responsive transition matrix, and
  included it in the gated gallery witness. Red proves old control existed before
  implementation; no model, engine or API changes.

- 2026-12-05 — Deselectable-pane amendment Approved under ADR0009 after checklist
  self-review and independent environment_review approval. Owner explicitly chose
  three-state native toggles, with Gallery-first startup retained.

- 2026-12-05 — Proposed owner-requested RND-R141 amendment: make Editor/Gallery
  buttons toggle selection off, remove the separate hide/show button, and preserve
  Gallery-first startup, focus, state and responsive preview-only behavior.

- 2026-12-05 — Gallery-default amendment Verified after independent conformance
  PASS, full npm run check (1145 passing,27 optional skips;258 files/eight skips;
  all static/spec/trace and ESM/UMD/types builds pass), wrapper build and native
  startup/gallery/editor/font/unavailable-backend checks. Full check uses two test
  workers to avoid shared-host contention, retaining all assertions/timeouts.
  Final startup witness covers JS-disabled HTML, reload/direct/legacy/backend links,
  decoded thumbnails, correct selection and metadata-failure recovery. Public share
  and all114 catalog entries verified. Existing unrelated full-wrapper blockers remain.
- 2026-12-05 — Implemented Gallery-first HTML/ARIA and runtime initialization;
  updated editor-specific test arrangements and startup docs. Aligned11 stale
  catalog/provenance IDs with existing canonical pathtracer sample IDs, and
  normalized legacy startup queries/default ray-tracer selection without changing
  model sources or image bytes. Tagged startup test failed before implementation.

- 2026-12-05 — Gallery-default amendment Approved under ADR0009 after checklist
  self-review and independent environment_review approval; owner explicitly requested
  this startup choice. Initial-preview fetches are separate from metadata browsing.

- 2026-12-05 — Owner-requested RND-R141 startup amendment: default to Gallery on
  fresh loads/reloads/direct links, with consistent HTML/ARIA and automatic metadata
  loading; preserve the initial preview, editor switching and failure recovery.

- 2026-12-05 — Verified after independent conformance PASS, revised desktop/phone
  screenshot inspection, full npm run check (1133 passing, 27 optional native skips;
  255 passing files/eight skipped; static/spec/trace and ESM/UMD/types builds pass),
  wrapper production build and 12 native browser regressions with zero skips.
  All111 public manifest thumbnails verified through the existing share. The prior
  full-wrapper tracer-adapter sample-path blocker and historical native WebGPU
  fixture limitations remain separate; neither is claimed passing.
- 2026-12-05 — Implemented after tagged CPU red tests: additive metadata schema,
  lazy bounded gallery loader, token/category filters, exclusive workspace panes,
  accepted selection/race handling, recoverable previews and lifecycle cleanup.
  Generated all111 actual192PNG previews with source/dependency provenance. Moved
  sample registration into sample-library.ts and updated existing registration
  assertions to that module, retaining query-flow and geometry checks. Historical
  flat trace IDs now resolve to their existing pathtracer source folder.

- 2026-12-05 — Approved under ADR0009 after author checklist self-review and
  independent spec-review approval. Resolved accepted/pending selection states,
  metadata fallbacks, resource limits/lifetime and companion editor contract.

- 2026-12-05 — Proposed owner-requested searchable thumbnail gallery, scene metadata
  and exclusive editor/gallery workspace panes; existing preview-only mode retained.

- 2026-12-05 — Verification maintenance: align the generated gallery index with the current selectable list, which no longer includes animation.mdg. Preserve that source/manifest and use its native file-open path for playback regression tests; RND-R139 catalog equality remains unchanged.

- 2026-12-05 — SPEC0730 adds exclusive Assets/Editor/Gallery/none selection, relocates font disclosure controls into Assets and adds Save scene to the action menu. Gallery-first and existing action IDs retained.

- 2026-12-05 — Synchronize gallery index with owner-updated selectable list excluding glyph-profile.mdg; retain model/manifest/provenance and RND-R139 equality assertions.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-09 — Owner-approved Human Dancer retirement follows deletion commit7e52ccd: reconcile selectable/catalog/provenance membership, remove its generator and retired tests, and preserve the active Skirt Dancer vertex comparison using a captured six-pose witness. RND-R139 gallery evidence explicitly checks absence; no active geometry/animation thresholds or native gates are weakened.

- 2026-12-09 — Retirement amendment approved under ADR-0009 after explicit owner instruction, independent spec review and authoring self-review. Stable retired IDs/ownership remain; no active Skirt Dancer thresholds, geometry assertions, animation or native gates change. Independent review confirmed the historical source SHA; six captured counts are29688 at0,.5,2,4,6,8.

- 2026-12-09 — Retirement reconciliation Verified after independent conformance PASS, focused gallery/Skirt regressions and full playground check191pass17existingoptional skips plus four tracer-adapter cases. Gallery ships126valid entries and excludes Human Dancer; all Skirt assertions and historical29688-vertex comparator limits remain. Full library gate passes and combined traceability covers532active of541IDs with nineSuperseded exemptions.

- 2026-12-14 — Owner approved SPEC-0830 gallery lifecycle: remove permanent historical inventory/absence checks, retain per-selectable manifest/thumbnail/source/dependency provenance and validate the current registry. Browser behavior uses stable fixture assets.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.

- 2026-12-16 — Approved RND-R139/143 under ADR-0009 after self-review and independent approval of the cold-load amendment. Separate browsing metadata and lazy WebPs from portable scene manifests. Preserve legacy catalogs and validation. Plan and tests for RND-R139 cover generator output and hashes in scene/gallery.test.ts, then ordered lazy browsing and RND-R143 retry in browser.test.mjs.

- 2026-12-16 — Implemented and verified RND-R139 and RND-R143 in playground 66e089e after independent conformance review. All 141 hashed WebPs decoded at 192×192. Six gallery and pane browser tests passed, including delayed previews, filtering and retry. Both Pages mounts passed. Both repository checks and workspace traceability passed. No public engine changes.

- 2026-12-16 — Approved under ADR-0009 after self-review and independent spec review. Use horizontal category chips under RND-R140 and RND-R143 to make categories discoverable while preserving thumbnail space.

- 2026-12-16 — Implemented and verified RND-R140 and RND-R143 in playground 977f879. Independent conformance review passed after reserving space for cards on short screens. All seven gallery and pane browser cases passed, including keyboard, wheel, touch, retry, resize and reopening. Playground checks and workspace traceability passed.
